// Forma flexionada → verbo, só para os verbos comuns em phrasal verbs e expressões.
const IRREGULAR = {
  be: 'am is are was were been being', beat: 'beaten', become: 'became', blow: 'blew blown', break: 'broke broken', bring: 'brought', build: 'built', burn: 'burnt',
  buy: 'bought', catch: 'caught', come: 'came', deal: 'dealt', do: 'did done does', draw: 'drew drawn', drink: 'drank drunk', drive: 'drove driven', eat: 'ate eaten',
  fall: 'fell fallen', feed: 'fed', feel: 'felt', fight: 'fought', find: 'found', fly: 'flew flown', freeze: 'froze frozen', get: 'got gotten', give: 'gave given',
  go: 'went gone goes', grow: 'grew grown', hang: 'hung', have: 'had has', hear: 'heard', hide: 'hid hidden', hold: 'held', keep: 'kept', know: 'knew known', lead: 'led',
  leave: 'left', let: '', lie: 'lying', light: 'lit', lose: 'lost', make: 'made', mean: 'meant', meet: 'met', pay: 'paid', put: '', cut: '', set: '', hit: '', shut: '',
  read: '', ride: 'rode ridden', ring: 'rang rung', rise: 'rose risen', run: 'ran', say: 'said', see: 'saw seen', sell: 'sold', send: 'sent', shake: 'shook shaken',
  sit: 'sat', sleep: 'slept', speak: 'spoke spoken', spend: 'spent', stand: 'stood', steal: 'stole stolen', stick: 'stuck', sweep: 'swept', take: 'took taken',
  teach: 'taught', tear: 'tore torn', tell: 'told', think: 'thought', throw: 'threw thrown', tie: 'tying', wake: 'woke woken', wear: 'wore worn', win: 'won', write: 'wrote written'
};
const REGULAR = ('act add aim answer ask back blend call calm carry check cheer chicken chill clean clear close cool count cover cross cry dress drop end face figure fill fit focus '
  + 'follow fool freak gear grab hand head help hook hurry iron jump kick kill knock last lay lean lock log look measure mess mix move narrow open opt pass pick play point pop pull '
  + 'push rack reach rely rip roll rule save settle show sign slip slow sort stay step stop sum switch talk team tone touch track trick try turn wait walk warm wash watch water wind wipe work wrap zip').split(' ');

const FORMS = new Map();
for (const v of [...Object.keys(IRREGULAR), ...REGULAR]) {
  const stem = v.replace(/e$/, ''), last = v.at(-1);
  const forms = [`${v}s`, `${v}es`, `${stem}ing`, `${stem}ed`, `${v}ing`, `${v}${last}ing`, `${v}${last}ed`];
  if (/[^aeiou]y$/.test(v)) forms.push(`${v.slice(0, -1)}ies`, `${v.slice(0, -1)}ied`);
  if (v === 'lay') forms.push('laid');
  if (v === 'show') forms.push('shown');
  for (const f of [...(IRREGULAR[v] || '').split(' '), ...forms]) if (f && !FORMS.has(f)) FORMS.set(f, v);
}

/** O verbo na forma básica, se for um dos conhecidos; senão, a própria palavra. */
export const baseVerb = word => (word in IRREGULAR || REGULAR.includes(word) ? word : FORMS.get(word) ?? word);
