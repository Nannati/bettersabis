// A tiny HTML parser and DOM, just enough to run content.js's parsers in Node
// without extra dependencies. Supports: tag, .class, #id, [attr], [attr*="x"],
// descendant selectors, selector lists, closest(), textContent, getAttribute().

const VOID = new Set('area base br col embed hr img input link meta source track wbr'.split(' '));

class El {
  constructor(tag, attrs, parent) {
    this.tag = tag;
    this.attrs = attrs;
    this.parent = parent;
    this.children = [];
  }
}

function parse(html) {
  const root = new El('#root', {}, null);
  let cur = root;
  const re = /<!--[\s\S]*?-->|<!DOCTYPE[^>]*>|<(script|style)\b[^>]*>[\s\S]*?<\/\1>|<\/([a-zA-Z0-9]+)\s*>|<([a-zA-Z0-9]+)((?:\s+[^\s=>/]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?)*)\s*\/?>|([^<]+)/g;
  let m;
  while ((m = re.exec(html))) {
    if (m[2]) {
      const tag = m[2].toLowerCase();
      let n = cur;
      while (n && n.tag !== tag) n = n.parent;
      if (n && n.parent) cur = n.parent;
    } else if (m[3]) {
      const attrs = {};
      (m[4] || '').replace(/([^\s=>/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g, (_, k, a, b, c) => {
        attrs[k.toLowerCase()] = a ?? b ?? c ?? '';
      });
      const el = new El(m[3].toLowerCase(), attrs, cur);
      cur.children.push(el);
      if (!VOID.has(el.tag)) cur = el;
    } else if (m[5]) {
      cur.children.push({ text: m[5], parent: cur });
    }
  }
  return root;
}

const text = (n) => (n.text != null ? n.text.replace(/&amp;/g, '&') : n.children.map(text).join(''));

function matchSimple(el, sel) {
  const m = sel.match(/^([a-z0-9]*)((?:[.#][\w-]+)*)((?:\[[^\]]+\])*)$/i);
  if (!m) throw new Error(`Unsupported selector: ${sel}`);
  if (m[1] && el.tag !== m[1].toLowerCase()) return false;
  for (const p of m[2].match(/[.#][\w-]+/g) || []) {
    const ok = p[0] === '#'
      ? el.attrs.id === p.slice(1)
      : (el.attrs.class || '').split(/\s+/).includes(p.slice(1));
    if (!ok) return false;
  }
  for (const a of m[3].match(/\[[^\]]+\]/g) || []) {
    const q = a.match(/^\[([\w-]+)(?:(\*?=)"([^"]*)")?\]$/);
    const v = el.attrs[q[1]];
    if (v == null) return false;
    if (q[2] === '=' && v !== q[3]) return false;
    if (q[2] === '*=' && !v.includes(q[3])) return false;
  }
  return true;
}

function matches(el, selectorList) {
  return selectorList.split(',').some((s) => {
    const parts = s.trim().split(/\s+/);
    if (!matchSimple(el, parts.at(-1))) return false;
    let i = parts.length - 2;
    for (let n = el.parent; n && i >= 0; n = n.parent) {
      if (n.tag !== '#root' && matchSimple(n, parts[i])) i--;
    }
    return i < 0;
  });
}

function findAll(n, sel, out = []) {
  for (const c of n.children) {
    if (!c.tag) continue;
    if (matches(c, sel)) out.push(wrap(c));
    findAll(c, sel, out);
  }
  return out;
}

function wrap(n) {
  if (n.wrapper) return n.wrapper;
  n.wrapper = {
    get textContent() { return text(n); },
    get value() { return n.attrs.value; },
    getAttribute: (k) => n.attrs[k.toLowerCase()] ?? null,
    querySelectorAll: (s) => findAll(n, s),
    querySelector: (s) => findAll(n, s)[0] || null,
    getElementById: (id) => findAll(n, `#${id}`)[0] || null,
    closest: (s) => {
      for (let p = n; p && p.tag !== '#root'; p = p.parent) if (matches(p, s)) return wrap(p);
      return null;
    },
  };
  return n.wrapper;
}

export function parseDocument(html) {
  return wrap(parse(html));
}
