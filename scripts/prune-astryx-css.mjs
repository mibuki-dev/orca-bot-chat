// Drop rules in the precompiled Astryx layer whose class selectors never appear in the
// built web bundle. Other layers, element rules, @property and @keyframes are kept.
export function pruneAstryxCss(css, corpus) {
  const match = /@layer\s+astryx-base\s*\{/.exec(css);
  if (!match) return css;
  const open = match.index + match[0].length - 1;
  const close = findBlockEnd(css, open);
  if (close < 0) return css;
  const inner = css.slice(open + 1, close);
  return css.slice(0, open + 1) + pruneItems(inner, corpus) + css.slice(close);
}

function findBlockEnd(text, open) {
  let depth = 0;
  for (let i = open; i < text.length; i += 1) {
    const ch = text[i];
    if (ch === '\\') {
      i += 1;
    } else if (ch === '"' || ch === "'") {
      i = skipString(text, i);
    } else if (ch === '/' && text[i + 1] === '*') {
      const end = text.indexOf('*/', i + 2);
      i = end < 0 ? text.length : end + 1;
    } else if (ch === '{') {
      depth += 1;
    } else if (ch === '}') {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function skipString(text, start) {
  const quote = text[start];
  for (let i = start + 1; i < text.length; i += 1) {
    if (text[i] === '\\') i += 1;
    else if (text[i] === quote) return i;
  }
  return text.length;
}

function parseItems(text) {
  const items = [];
  let i = 0;
  while (i < text.length) {
    while (i < text.length && /\s/.test(text[i])) i += 1;
    if (i >= text.length) break;
    const start = i;
    if (text[i] === '@') {
      let j = i;
      while (j < text.length && text[j] !== '{' && text[j] !== ';') {
        if (text[j] === '"' || text[j] === "'") j = skipString(text, j);
        j += 1;
      }
      if (j >= text.length) {
        items.push({type: 'raw', text: text.slice(start)});
        break;
      }
      if (text[j] === ';') {
        items.push({type: 'stmt', text: text.slice(start, j + 1)});
        i = j + 1;
        continue;
      }
      const end = findBlockEnd(text, j);
      if (end < 0) {
        items.push({type: 'raw', text: text.slice(start)});
        break;
      }
      items.push({
        type: 'at',
        header: text.slice(start, j),
        inner: text.slice(j + 1, end),
        text: text.slice(start, end + 1),
      });
      i = end + 1;
    } else {
      let j = i;
      while (j < text.length && text[j] !== '{') {
        if (text[j] === '"' || text[j] === "'") j = skipString(text, j);
        else if (text[j] === '/' && text[j + 1] === '*') {
          const end = text.indexOf('*/', j + 2);
          j = end < 0 ? text.length : end + 1;
        }
        j += 1;
      }
      if (j >= text.length) {
        items.push({type: 'raw', text: text.slice(start)});
        break;
      }
      const end = findBlockEnd(text, j);
      if (end < 0) {
        items.push({type: 'raw', text: text.slice(start)});
        break;
      }
      items.push({
        type: 'rule',
        selector: text.slice(start, j).trim(),
        text: text.slice(start, end + 1),
      });
      i = end + 1;
    }
  }
  return items;
}

function classTokens(selector) {
  let cleaned = selector.replace(/\[[^\]]*\]/g, '');
  cleaned = cleaned.replace(/"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'/g, '');
  return [...cleaned.matchAll(/(?<![A-Za-z0-9_-])\.(-?[A-Za-z_][A-Za-z0-9_-]*)/g)].map((m) => m[1]);
}

function pruneItems(text, corpus) {
  let out = '';
  for (const item of parseItems(text)) {
    if (item.type === 'rule') {
      const classes = classTokens(item.selector);
      if (classes.length === 0 || classes.some((name) => corpus.includes(name))) out += item.text;
    } else if (item.type === 'stmt' || item.type === 'raw') {
      out += item.text;
    } else if (/^@(?:media|supports|container|starting-style|document)\b/i.test(item.header)) {
      const inner = pruneItems(item.inner, corpus);
      if (inner.trim() !== '') out += `${item.header.trim()}{${inner}}`;
    } else {
      out += item.text;
    }
  }
  return out;
}
