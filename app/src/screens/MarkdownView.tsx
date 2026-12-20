import type {ReactNode} from 'react';

type Inline = {t: 'text' | 'b' | 'i' | 'code'; v: string} | {t: 'br'};
type Block =
  | {type: 'heading'; level: 1 | 2 | 3; inline: Inline[]}
  | {type: 'para'; inline: Inline[]}
  | {type: 'quote'; lines: Inline[][]}
  | {type: 'list'; ordered: boolean; items: Inline[][]}
  | {type: 'table'; head: Inline[][]; rows: Inline[][][]}
  | {type: 'callout'; kind: 'warning' | 'deepdive'; blocks: Block[]}
  | {type: 'hr'};

function inline(parts: Inline[]): ReactNode[] {
  return parts.map((p, i) => {
    if (p.t === 'br') return <br key={i} />;
    if (p.t === 'b') return <strong key={i}>{p.v}</strong>;
    if (p.t === 'i') return <em key={i}>{p.v}</em>;
    if (p.t === 'code') return <code key={i}>{p.v}</code>;
    return <span key={i}>{p.v}</span>;
  });
}

function block(b: Block, i: number): ReactNode {
  switch (b.type) {
    case 'heading': return b.level === 1 ? <h3 key={i} className="md-h1">{inline(b.inline)}</h3> : <h4 key={i}>{inline(b.inline)}</h4>;
    case 'para': return <p key={i}>{inline(b.inline)}</p>;
    case 'quote': return <blockquote key={i}>{b.lines.map((l, k) => <p key={k}>{inline(l)}</p>)}</blockquote>;
    case 'list': {
      const items = b.items.map((it, k) => <li key={k}>{inline(it)}</li>);
      return b.ordered ? <ol key={i}>{items}</ol> : <ul key={i}>{items}</ul>;
    }
    case 'table': return (
      <div key={i} className="md-table">
        <table>
          <thead><tr>{b.head.map((c, k) => <th key={k}>{inline(c)}</th>)}</tr></thead>
          <tbody>{b.rows.map((r, k) => <tr key={k}>{r.map((c, j) => <td key={j}>{inline(c)}</td>)}</tr>)}</tbody>
        </table>
      </div>
    );
    case 'callout': return <div key={i} className={`notice md-callout ${b.kind}`}>{b.blocks.map(block)}</div>;
    case 'hr': return <hr key={i} />;
  }
}

/** Mostra os blocos de `parseMarkdown` só com elementos React (nunca HTML cru). */
export function MarkdownView({blocks}: {blocks: unknown[]}) {
  return <div className="md">{(blocks as Block[]).map(block)}</div>;
}
