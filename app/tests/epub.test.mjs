import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {strToU8, zipSync} from 'fflate';
import {openEpub} from '../src/epub/open.mjs';

const {window} = new JSDOM('');
globalThis.DOMParser = window.DOMParser;

const page = inner => `<?xml version="1.0"?><html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><head><title>t</title></head><body>${inner}</body></html>`;
const opf = (meta, spine = '<itemref idref="c1"/><itemref idref="c2"/>') => `<?xml version="1.0"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
<dc:identifier id="id">urn:uuid:12345678-1234-1234-1234-123456789012</dc:identifier><dc:language>en</dc:language>${meta}</metadata>
<manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
<item id="c1" href="c1.xhtml" media-type="application/xhtml+xml"/><item id="c2" href="c%202.xhtml" media-type="application/xhtml+xml"/>
<item id="cov" href="cover.jpg" media-type="image/jpeg" properties="cover-image"/></manifest><spine>${spine}</spine></package>`;

/** EPUB sintético; `extra` troca ou soma arquivos (null remove). */
function epub(extra = {}) {
  const files = {
    mimetype: 'application/epub+zip',
    'META-INF/container.xml': '<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/book.opf" media-type="application/oebps-package+xml"/></rootfiles></container>',
    'OEBPS/book.opf': opf('<dc:title>Test Book</dc:title><dc:creator>Jane Doe</dc:creator>'),
    'OEBPS/nav.xhtml': page('<nav epub:type="toc"><ol><li><a href="c1.xhtml">Chapter 1</a></li><li><a href="c%202.xhtml">Chapter 2</a></li></ol></nav>'),
    'OEBPS/c1.xhtml': page('<h1>Chapter 1</h1><p>First <i>one</i>.</p>'),
    'OEBPS/c 2.xhtml': page('<h1>Chapter 2</h1><p>Second.</p>'),
    'OEBPS/cover.jpg': new Uint8Array([255, 216, 255]),
    ...extra
  };
  return zipSync(Object.fromEntries(Object.entries(files).filter(([, v]) => v !== null).map(([k, v]) => [k, typeof v === 'string' ? strToU8(v) : v])));
}

test('lê título, autor, capítulos, sumário e capa', async () => {
  const b = await openEpub(epub());
  assert.equal(b.title, 'Test Book');
  assert.equal(b.author, 'Jane Doe');
  assert.deepEqual(b.parts.map(p => p.title), ['Chapter 1', 'Chapter 2']);
  assert.deepEqual(b.parts[0].paragraphs, ['Chapter 1', 'First one.']);
  assert.equal(b.toc.length, 2);
  assert.equal(b.cover.size, 3);
});

test('vários autores e sem título', async () => {
  const b = await openEpub(epub({'OEBPS/book.opf': opf('<dc:creator>Jane Doe</dc:creator><dc:creator>John Roe</dc:creator>')}));
  assert.equal(b.author, 'Jane Doe, John Roe');
  assert.equal(b.title, 'Livro sem título');
});

test('XHTML com &nbsp; ainda abre', async () => {
  const b = await openEpub(epub({'OEBPS/c1.xhtml': '<html xmlns="http://www.w3.org/1999/xhtml"><body><p>a&nbsp;b</p></body></html>'}));
  assert.deepEqual(b.parts[0].paragraphs, ['a b']);
});

test('página fora da sequência (linear="no") não entra', async () => {
  const b = await openEpub(epub({'OEBPS/book.opf': opf('<dc:title>T</dc:title>', '<itemref idref="c1"/><itemref idref="c2" linear="no"/>')}));
  assert.deepEqual(b.parts.map(p => p.title), ['Chapter 1']);
});

test('sem o arquivo da capa o livro abre mesmo assim', async () => {
  assert.equal((await openEpub(epub({'OEBPS/cover.jpg': null}))).cover, null);
});

const enc = alg => `<encryption xmlns="urn:oasis:names:tc:opendocument:xmlns:container" xmlns:e="http://www.w3.org/2001/04/xmlenc#"><e:EncryptedData><e:EncryptionMethod Algorithm="${alg}"/><e:CipherData><e:CipherReference URI="OEBPS/c1.xhtml"/></e:CipherData></e:EncryptedData></encryption>`;

test('DRM é recusado; fonte embaralhada não é DRM', async () => {
  await assert.rejects(openEpub(epub({'META-INF/encryption.xml': enc('http://www.w3.org/2001/04/xmlenc#aes128-cbc')})), /proteção \(DRM\)/);
  assert.equal((await openEpub(epub({'META-INF/encryption.xml': enc('http://www.idpf.org/2008/embedding')}))).title, 'Test Book');
});

test('arquivo que não é EPUB, ZIP qualquer e livro sem texto', async () => {
  await assert.rejects(openEpub(new Uint8Array([1, 2, 3])), /não é um EPUB válido/);
  await assert.rejects(openEpub(zipSync({'a.txt': strToU8('x')})), /não é um EPUB válido/);
  const empty = page('<img src="x.png"/>');
  await assert.rejects(openEpub(epub({'OEBPS/c1.xhtml': empty, 'OEBPS/c 2.xhtml': empty})), /não tem texto/);
});

test('capítulo malformado com tags autofechadas não some nem vaza formatação', async () => {
  for (const head of ['<title/>', '<script src="x.js"/>']) {
    const b = await openEpub(epub({'OEBPS/c1.xhtml': `<html xmlns="http://www.w3.org/1999/xhtml"><head>${head}</head><body><p><i/><a id="x"/>a&nbsp;b<br/>c</p></body></html>`}));
    assert.deepEqual(b.parts.map(p => p.title), ['Chapter 1', 'Chapter 2']);
    assert.deepEqual(b.parts[0].paragraphs, ['a b c']);
    assert.deepEqual(b.parts[0].format, []);
  }
});
