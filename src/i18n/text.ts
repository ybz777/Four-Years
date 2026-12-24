import catalog from './catalog/en.json';

/**
 * Language-neutral game text.
 *
 * Engine code wraps every player-facing string in `t`. Instead of English it returns a marked
 * reference — `OPEN id (SEP arg)* CLOSE` — that names a source pattern and carries the values
 * that were interpolated into it. Marked strings are stored in game state and saves as-is, so a
 * save never contains a language; the active locale is applied only when a string is rendered.
 * Arguments may themselves be marked strings (nesting), and marked strings can be concatenated
 * with plain text freely.
 */
export const OPEN = '\uE000';
export const SEP = '\uE001';
export const CLOSE = '\uE002';

const patterns = new Map<string, string>(Object.entries(catalog as Record<string, string>));

/** Stable 53-bit hash (cyrb53) of a source pattern, base 36. */
export function idOf(key: string): string {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < key.length; i += 1) {
    const ch = key.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

/** Source pattern for a template: static parts joined by `{0}`, `{1}`, … */
export function keyOf(strings: readonly string[]): string {
  let key = strings[0] ?? '';
  for (let i = 1; i < strings.length; i += 1) key += `{${i - 1}}${strings[i]}`;
  return key;
}

export function t(strings: TemplateStringsArray | string, ...values: unknown[]): string {
  const key = typeof strings === 'string' ? strings : keyOf(strings);
  const id = idOf(key);
  if (!patterns.has(id)) patterns.set(id, key);
  let out = OPEN + id;
  for (const value of values) out += SEP + String(value);
  return out + CLOSE;
}

/** Case transforms must not touch the markers, so they are themselves references. */
export const LOWER = '~l';
export const UPPER_FIRST = '~u';

/** Lowercase in English (a job title used mid-sentence); locales decide what lowercasing means. */
export function lower(text: string): string {
  return isMarked(text) ? OPEN + LOWER + SEP + text + CLOSE : text.toLowerCase();
}

export function upperFirst(text: string): string {
  return isMarked(text) ? OPEN + UPPER_FIRST + SEP + text + CLOSE : text.charAt(0).toUpperCase() + text.slice(1);
}

let reverse: Map<string, string> | null = null;

/**
 * Converts plain English from an older save into a marked reference when the exact text is a
 * known argument-free pattern, so it compares equal to freshly generated text and translates.
 */
export function remark(text: string): string {
  if (!text || isMarked(text)) return text;
  if (!reverse) {
    reverse = new Map();
    for (const [id, key] of patterns) if (!/\{\d+\}/.test(key)) reverse.set(key, id);
  }
  const id = reverse.get(text);
  return id ? OPEN + id + CLOSE : text;
}

export function patternFor(id: string): string | undefined {
  return patterns.get(id);
}

export function isMarked(text: string): boolean {
  return text.includes(OPEN);
}

export type Node = string | { id: string; args: Node[][] };

/** Parses a (possibly concatenated, possibly nested) marked string into plain runs and references. */
export function parse(text: string): Node[] {
  const nodes: Node[] = [];
  let i = 0;
  const readSegment = (): Node => {
    // text[i] === OPEN
    i += 1;
    let id = '';
    while (i < text.length && text[i] !== SEP && text[i] !== CLOSE) id += text[i++];
    const args: Node[][] = [];
    while (i < text.length && text[i] === SEP) {
      i += 1;
      const arg: Node[] = [];
      let plain = '';
      while (i < text.length && text[i] !== SEP && text[i] !== CLOSE) {
        if (text[i] === OPEN) {
          if (plain) arg.push(plain);
          plain = '';
          arg.push(readSegment());
        } else {
          plain += text[i++];
        }
      }
      if (plain) arg.push(plain);
      args.push(arg);
    }
    i += 1; // CLOSE
    return { id, args };
  };
  let plain = '';
  while (i < text.length) {
    if (text[i] === OPEN) {
      if (plain) nodes.push(plain);
      plain = '';
      nodes.push(readSegment());
    } else {
      plain += text[i++];
    }
  }
  if (plain) nodes.push(plain);
  return nodes;
}

function fill(pattern: string, args: string[]): string {
  return pattern.replace(/\{(\d+)\}/g, (match, n: string) => args[Number(n)] ?? match);
}

function renderNodes(nodes: Node[]): string {
  let out = '';
  for (const node of nodes) {
    if (typeof node === 'string') out += node;
    else if (node.id === LOWER) out += renderNodes(node.args[0] ?? []).toLowerCase();
    else if (node.id === UPPER_FIRST) out += upperFirst(renderNodes(node.args[0] ?? []));
    else out += fill(patterns.get(node.id) ?? '', node.args.map(renderNodes));
  }
  return out;
}

/** English rendering of a marked string (identical to the text before localization). */
export function en(text: string): string {
  if (!text || !text.includes(OPEN)) return text;
  return renderNodes(parse(text));
}
