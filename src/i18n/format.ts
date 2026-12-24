/**
 * Minimal ICU MessageFormat subset used by every translation:
 *   {0} / {name}                               plain substitution
 *   {0, select, she {…} he {…} other {…}}       chooses on the argument's raw (English) value
 *   {n, plural, one {…} few {…} other {…}}      Intl.PluralRules; `=0` exact matches; `#` is the number
 * Nesting is allowed inside branches.
 */
export interface Arg {
  /** Localized text shown to the player. */
  text: string;
  /** Language-neutral value used for select/plural (English rendering, ids, numbers). */
  raw: string;
}

type Piece = string | { name: string; type?: 'select' | 'plural'; branches?: Record<string, Piece[]> };

const cache = new Map<string, Piece[]>();

function parse(src: string): Piece[] {
  let i = 0;
  const readUntil = (stop: string): Piece[] => {
    const out: Piece[] = [];
    let text = '';
    while (i < src.length && !stop.includes(src[i]!)) {
      if (src[i] === '{') {
        if (text) out.push(text);
        text = '';
        out.push(readArg());
      } else {
        text += src[i++];
      }
    }
    if (text) out.push(text);
    return out;
  };
  const readArg = (): Piece => {
    i += 1; // {
    let head = '';
    while (i < src.length && src[i] !== '}' && src[i] !== ',') head += src[i++];
    const name = head.trim();
    if (src[i] === '}') {
      i += 1;
      return { name };
    }
    i += 1; // ,
    let type = '';
    while (i < src.length && src[i] !== ',' && src[i] !== '}') type += src[i++];
    if (src[i] === '}') {
      i += 1;
      return { name };
    }
    i += 1; // ,
    const branches: Record<string, Piece[]> = {};
    for (;;) {
      while (i < src.length && /\s/.test(src[i]!)) i += 1;
      if (i >= src.length || src[i] === '}') break;
      let key = '';
      while (i < src.length && src[i] !== '{' && !/\s/.test(src[i]!)) key += src[i++];
      while (i < src.length && /\s/.test(src[i]!)) i += 1;
      if (src[i] !== '{') break;
      i += 1;
      branches[key] = readUntil('}');
      i += 1; // }
    }
    i += 1; // closing }
    return { name, type: type.trim() === 'plural' ? 'plural' : 'select', branches };
  };
  return readUntil('');
}

const pluralRules = new Map<string, Intl.PluralRules>();

function pluralCategory(locale: string, n: number): string {
  let rules = pluralRules.get(locale);
  if (!rules) {
    rules = new Intl.PluralRules(locale);
    pluralRules.set(locale, rules);
  }
  return rules.select(n);
}

export function formatMessage(message: string, args: Record<string, Arg>, locale: string): string {
  let pieces = cache.get(message);
  if (!pieces) {
    pieces = parse(message);
    cache.set(message, pieces);
  }
  const run = (list: Piece[], hash?: string): string => {
    let out = '';
    for (const piece of list) {
      if (typeof piece === 'string') {
        out += hash !== undefined ? piece.replace(/#/g, hash) : piece;
        continue;
      }
      const arg = args[piece.name];
      if (!piece.type || !piece.branches) {
        out += arg ? arg.text : '';
        continue;
      }
      const raw = arg?.raw ?? '';
      if (piece.type === 'plural') {
        const n = Number(raw.replace(/[^\d.-]/g, ''));
        const branch = piece.branches[`=${n}`] ?? piece.branches[pluralCategory(locale, n)] ?? piece.branches.other ?? [];
        out += run(branch, arg?.text ?? raw);
      } else {
        const branch = piece.branches[raw] ?? piece.branches[raw.toLowerCase()] ?? piece.branches.other ?? [];
        out += run(branch, hash);
      }
    }
    return out;
  };
  return run(pieces);
}

/** Placeholder names used by a message, including those inside select/plural heads. */
export function placeholders(message: string): string[] {
  const names = new Set<string>();
  const walk = (list: Piece[]) => {
    for (const piece of list) {
      if (typeof piece === 'string') continue;
      names.add(piece.name);
      if (piece.branches) Object.values(piece.branches).forEach(walk);
    }
  };
  walk(parse(message));
  return [...names].sort();
}
