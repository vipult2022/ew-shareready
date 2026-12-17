/**
 * Adding a block from the block library: the blocks authors can add, the library
 * example to start from, and that example as the table Document Authoring stores, which
 * is what EW inserts at the cursor. Pure functions, so they can be tested without EW.
 */

import { escapeHtml } from './dom.js';
import {
  parseHtml, blockElements, classesOf, cleanBlock, previewUrl,
} from './live.js';
import { toClass } from './model.js';
import { safeUrl } from './sanitize.js';

const UNSAFE = 'script, style, iframe, object, embed, link, meta, base, form, svg, math, template';

const titleCase = (text) => String(text || '').split(/[-_\s]+/).filter(Boolean)
  .map((word) => word[0].toUpperCase() + word.slice(1))
  .join(' ');

/**
 * The blocks the library documents, once each, in the library's order:
 * [{name (block class), title}]. Rows without a name are skipped.
 */
export function libraryBlockNames(libraryBlocks) {
  const seen = new Map();
  (libraryBlocks || []).forEach((row) => {
    const name = toClass(row?.name);
    if (name && !seen.has(name)) seen.set(name, { name, title: String(row.name).trim() });
  });
  return [...seen.values()];
}

const sortedId = (classes) => [...new Set(classes.map(toClass))].filter(Boolean).sort().join(' ');

/**
 * The library sample to insert for these variants (a space-separated class string):
 * the example with exactly those classes, else the default example when no variant is
 * asked for. Null when the library has no such example.
 */
export function pickSample(samples, variant = '') {
  const id = sortedId(String(variant || '').split(/\s+/));
  return (samples || []).find((sample) => sample.id === id) || null;
}

/** The variants authors can add: the default first (if the library has one), then each variant. */
export function addChoices(samples, variants = []) {
  const ids = new Set((samples || []).map((sample) => sample.id));
  const choices = ids.has('') ? [{ value: '', title: 'Default' }] : [];
  variants.forEach((v) => {
    if (!ids.has(sortedId(String(v.value).split(/\s+/)))) return;
    choices.push({ value: v.value, title: v.title || v.value });
  });
  return choices;
}

/** Makes links and images absolute and removes anything an editor would never keep. */
function cleanCell(cell, pageUrl) {
  cell.querySelectorAll(UNSAFE).forEach((node) => node.remove());
  cell.querySelectorAll('picture source').forEach((source) => source.remove());
  [...cell.querySelectorAll('*')].forEach((node) => {
    [...node.attributes].forEach(({ name }) => {
      if (name.startsWith('on') || name.startsWith('data-') || name === 'style') node.removeAttribute(name);
    });
  });
  cell.querySelectorAll('img').forEach((img) => {
    const src = safeUrl(previewUrl(img.getAttribute('src'), pageUrl));
    if (src) img.setAttribute('src', src);
    else img.remove();
    ['srcset', 'loading', 'width', 'height'].forEach((attr) => img.removeAttribute(attr));
  });
  cell.querySelectorAll('a[href]').forEach((a) => {
    const href = a.getAttribute('href');
    // Site-relative links stay relative so they point at the page's own site.
    const abs = href.startsWith('/') ? href : previewUrl(href, pageUrl);
    if (safeUrl(abs)) a.setAttribute('href', abs);
    else a.removeAttribute('href');
  });
  return cell;
}

/**
 * A block (EDS `div` markup, from the library page) as a Document Authoring block table:
 * the first row names the block and its variants, such as "Cards (icons, compact)", and
 * spans the widest row. Image and link URLs are made absolute against `pageUrl`, the
 * library page, so they still work on another page. '' when `html` holds no block.
 */
export function blockTable(html, pageUrl, Parser) {
  const [el] = blockElements(parseHtml(`<main><div>${html}</div></main>`, Parser));
  if (!el) return '';
  const block = cleanBlock(el);
  const [name, ...variants] = classesOf(block);
  const label = `${titleCase(name)}${variants.length ? ` (${variants.join(', ')})` : ''}`;
  const rows = [...block.children]
    .map((row) => [...row.children].map((cell) => cleanCell(cell, pageUrl)));
  const width = Math.max(1, ...rows.map((cells) => cells.length));
  const body = rows.filter((cells) => cells.length).map((cells) => `<tr>${cells.map((cell) => {
    const inner = cell.children.length ? cell.innerHTML.trim() : `<p>${escapeHtml(cell.textContent.trim())}</p>`;
    return `<td>${inner}</td>`;
  }).join('')}</tr>`).join('');
  return `<table><tbody><tr><td colspan="${width}"><p>${escapeHtml(label)}</p></td></tr>${body}</tbody></table>`;
}

/**
 * A DA block table as EDS `div` markup: the inverse of `blockTable`, which is how
 * Document Authoring turns the table into a block. '' when it isn't a block table.
 */
export function tableBlock(html, Parser) {
  const table = parseHtml(`<body>${html}</body>`, Parser).querySelector('table');
  const [head, ...rows] = table ? [...table.querySelectorAll('tr')] : [];
  const label = head?.textContent.replace(/\s+/g, ' ').trim() || '';
  const match = label.match(/^([^()]+?)\s*(?:\(([^)]*)\))?$/);
  const name = toClass(match?.[1]);
  if (!name) return '';
  const variants = String(match[2] || '').split(',').map(toClass).filter(Boolean);
  const cells = (row) => [...row.children].map((td) => `<div>${td.innerHTML.trim()}</div>`).join('');
  return `<div class="${[name, ...variants].join(' ')}">${rows.map((row) => `<div>${cells(row)}</div>`).join('')}</div>`;
}

/**
 * After an insert: the index of the first block named `name` that wasn't on the page
 * before (`before` and `after` are outlines), or null when none appeared yet.
 */
export function addedBlock(before, after, name) {
  const count = (list) => list.filter((b) => b.name === name).length;
  if (count(after) <= count(before)) return null;
  const old = before.filter((b) => b.name === name).map((b) => b.text);
  const fresh = after.filter((b) => b.name === name);
  const found = fresh.find((b, i) => b.text !== old[i]) || fresh[fresh.length - 1];
  return found.index;
}
