/**
 * Site configuration Block Studio reads. Everything is optional:
 *  - the `block-studio` sheet in the site config: limits, required fields and hints,
 *    item names, variants and icons, per block;
 *  - the "Blocks" library row (the same one Block Inspector uses): its `options`
 *    sheet defines block options and its block pages give variants and field names;
 *  - the "Icons" library row: the site's icon list for the icon picker.
 */

import { exampleFields, optionKey, toClass } from './model.js';
import {
  parseHtml, blockElements, classesOf, cleanBlock,
} from './live.js';

export const DA_ADMIN = 'https://admin.da.live';
const DA_HOSTS = /^https:\/\/(admin|content)\.da\.live\//;

/** fetch() that sends the IMS token to da.live only, never to other hosts. */
export function makeFetcher(getToken, fetchImpl = fetch) {
  return (url, opts = {}) => {
    const token = getToken?.();
    const headers = { ...(opts.headers || {}) };
    if (token && DA_HOSTS.test(url)) headers.Authorization = `Bearer ${token}`;
    return fetchImpl(url, { ...opts, headers });
  };
}

/** Rows of one sheet from a DA sheet or multi-sheet JSON. */
export function sheetRows(json, name) {
  if (!json) return [];
  if (json[name]?.data) return json[name].data;
  if (Array.isArray(json.data) && (json[':sheetname'] === name || (!name && !json[':names']))) return json.data;
  return [];
}

const truthy = (value) => /^(yes|y|true|1|x|required)$/i.test(String(value ?? '').trim());
const blockKey = (value) => {
  const key = String(value ?? '').trim().toLowerCase();
  return key === '*' || key === 'all' || !key ? 'all' : toClass(key);
};
const lower = (row) => Object.fromEntries(Object.entries(row || {})
  .map(([key, value]) => [key.toLowerCase().trim(), typeof value === 'string' ? value.trim() : value]));

/** `Label=value|Label 2=value-2` (or a comma list) to [{title, value}]. */
export function parseValues(text) {
  const raw = String(text ?? '').trim();
  if (!raw) return [];
  const parts = raw.includes('|') ? raw.split('|') : raw.split(',');
  return parts.map((entry) => {
    const at = entry.indexOf('=');
    const title = (at >= 0 ? entry.slice(0, at) : entry).trim();
    const value = (at >= 0 ? entry.slice(at + 1) : entry).trim();
    return { title, value: value || title };
  }).filter((entry) => entry.title);
}

const titleCase = (text) => String(text || '').replace(/[-_]+/g, ' ').replace(/^\w/, (c) => c.toUpperCase());
const list = (text) => String(text ?? '').split(',').map((part) => part.trim()).filter(Boolean);

/** Reads the `block-studio` sheet rows. */
export function parseRules(rows) {
  return (rows || []).map(lower).filter((row) => row.field).map((row) => ({
    block: blockKey(row.block),
    field: toClass(row.field),
    label: row.label || '',
    max: Number.parseInt(row.max, 10) || 0,
    required: truthy(row.required),
    hint: row.hint || '',
    values: row.values || '',
  }));
}

/**
 * Who may change field names and limits from the panel: the `editors` row of the
 * `block-studio` sheet (block `*`), a comma list of emails and `@domain` entries.
 * Empty when there is no row, which leaves it to DA permissions alone.
 */
export function namingEditors(rules) {
  return (rules || []).filter((row) => row.field === 'editors' && row.block === 'all')
    .flatMap((row) => list(row.values || row.label)).map((entry) => entry.toLowerCase());
}

/** The Help link from the `docs-url` row (block `*`), or '' when unset or not https. */
export function docsUrl(rules) {
  const row = (rules || []).find((r) => r.field === 'docs-url' && r.block === 'all');
  const url = String(row?.values || row?.label || '').trim();
  return /^https:\/\//i.test(url) ? url : '';
}

/** Whether `email` is on the `editors` list; anyone is when the list is empty. */
export function canEditNames(editors, email) {
  if (!editors?.length) return true;
  const who = String(email || '').trim().toLowerCase();
  if (!who.includes('@')) return false;
  return editors.some((entry) => (entry.startsWith('@') ? who.endsWith(entry) : who === entry));
}

export const IMS_PROFILE = 'https://ims-na1.adobelogin.com/ims/profile/v1';

/** The signed-in person's email from IMS, or '' when it can't be read. */
export async function imsEmail(token, fetchImpl = fetch) {
  if (!token) return '';
  try {
    const resp = await fetchImpl(IMS_PROFILE, { headers: { Authorization: `Bearer ${token}` } });
    if (!resp.ok) return '';
    const profile = await resp.json();
    return String(profile.email || '').trim().toLowerCase();
  } catch {
    return '';
  }
}

/**
 * The rules that apply to one block, with block rows overriding `all` rows.
 * `schema` adds the block library's typed options (`optionDefs`), the `fields` sheet
 * (`itemFields`) and the example's `field-rules` table (`fieldRules`), so a new block is
 * configured without changing Block Studio. The `field-rules` table beats `all` rows
 * and the `fields` sheet; the block's own rows in the rules sheet still win.
 * Block options come only from the library's `options` sheet (`optionDefs`).
 */
export function blockRules(rules, name, schema = {}) {
  const key = toClass(name);
  const fields = new Map();
  const result = {
    fields, items: null, variants: [], noun: '', icons: [], values: new Map(),
  };
  const merge = (row) => {
    if (row.field === 'items') {
      result.items = /^all$/i.test(row.values) ? 'all' : list(row.values).map(optionKey);
      if (row.label) result.noun = row.label;
    } else if (row.field === 'variants') result.variants = list(row.values).map(toClass);
    else if (row.field === 'icons') result.icons = list(row.values).map(toClass);
    else if (!['editors', 'options', 'docs-url'].includes(row.field)) {
      const set = Object.fromEntries(Object.entries(row).filter(([k, v]) => v && k !== 'values'));
      fields.set(row.field, { ...(fields.get(row.field) || {}), ...set });
    }
  };
  (rules || []).filter((row) => row.block === 'all').forEach(merge);
  (schema?.fieldRules || []).forEach(merge);
  (rules || []).filter((row) => row.block === key).forEach(merge);
  // byBlock already merged the `all` definitions into each block's own.
  const defs = schema?.optionDefs?.get?.(key) || schema?.optionDefs?.get?.('all') || new Map();
  result.optionDefs = defs;
  result.optionSheet = !!schema?.optionDefs?.size;
  defs.forEach((def, optKey) => result.values.set(optKey, def.values));
  result.imageKeys = new Set([...defs.values()].filter((def) => def.type === 'image').map((def) => def.key));
  result.multi = !!schema?.multiBlocks?.has?.(key);
  result.itemFields = schema?.itemFields?.get?.(key) || [];
  result.itemFields.forEach((def) => {
    const slug = toClass(def.label);
    const set = Object.fromEntries(Object.entries({
      label: def.label, required: def.required, max: def.max, hint: def.hint,
    }).filter(([, v]) => v));
    // The rules sheet's row for the field wins, then this sheet, then the rule for its type.
    fields.set(slug, { ...(fields.get(def.type) || {}), ...set, ...(fields.get(slug) || {}) });
  });
  result.knownKeys = new Set(defs.keys());
  return result;
}

/**
 * The rule for a field, by its label ("primary-button") or base label, then the name it
 * would have had automatically (`auto`), then its type. A rule found by its automatic
 * name or type still sets limits for a field the block library renamed, but not its label.
 */
export function fieldRule(rules, label, type, auto = label) {
  if (!rules) return {};
  const find = (text) => {
    const slug = toClass(text);
    return slug ? rules.fields.get(slug) || rules.fields.get(slug.replace(/-\d+$/, '')) : null;
  };
  const { label: _, ...rule } = find(label) || (auto !== label && find(auto))
    || rules.fields.get(type) || {};
  return rule;
}

export const OPTION_TYPES = ['select', 'text', 'image', 'toggle'];
export const FIELD_TYPES = ['image', 'text', 'heading', 'button', 'icon'];

const optionValues = (text) => parseValues(String(text ?? '').includes('|') || !String(text ?? '').includes(',')
  ? text : String(text).replaceAll(',', '|'));

/** Groups rows by the blocks they name; `all` entries fill in every other block. */
function byBlock(rows, read) {
  const map = new Map();
  (rows || []).map(lower).forEach((row) => {
    const entry = read(row);
    if (!entry) return;
    list(row.blocks).forEach((name) => {
      const key = blockKey(name);
      if (!map.has(key)) map.set(key, new Map());
      map.get(key).set(entry[0], entry[1]);
    });
  });
  const all = map.get('all');
  if (all) {
    map.forEach((opts, name) => {
      if (name === 'all') return;
      all.forEach((value, key) => { if (!opts.has(key)) opts.set(key, value); });
    });
  }
  return map;
}

/**
 * The library's `options` sheet (Block Inspector's blocks | key | values), with Block
 * Studio's extra columns (EW ignores them): label | type | default
 * → Map(block → Map(key → definition)). Every definition is shown as a control, in sheet
 * order; these are the only options a block has.
 */
export function parseOptionDefs(rows) {
  return byBlock(rows, (row) => {
    if (!row.blocks || !row.key) return null;
    const values = optionValues(row.values);
    let type = String(row.type || '').toLowerCase();
    if (!OPTION_TYPES.includes(type)) type = values.length ? 'select' : '';
    if (!type) return null;
    const key = optionKey(row.key);
    return [key, {
      key,
      keyText: String(row.key).trim().toLowerCase(),
      label: row.label || '',
      type,
      default: String(row.default ?? '').trim(),
      values,
    }];
  });
}

/**
 * The `editor` sheet (Block Inspector's): block | property. `multi` marks a block whose
 * rows are repeating items (cards, accordion), so one `fields` label row names them all.
 * → Set of block names.
 */
export function parseMultiBlocks(rows) {
  return new Set((rows || []).filter((row) => /^multi$/i.test(String(row.property || '').trim()))
    .map((row) => toClass(String(row.block || '').replace(/\(.*\)/, ''))).filter(Boolean));
}

/**
 * The `fields` sheet: block | column | name | type | label | required | max | hint.
 * Describes the cells of each item of a repeating block (a card, a slide), so missing
 * fields can be added and named. → Map(block → [{c, name, type, label, …}]).
 */
export function parseItemFields(rows) {
  const map = new Map();
  (rows || []).map(lower).forEach((row) => {
    const type = String(row.type || '').toLowerCase();
    const column = Number.parseInt(row.column, 10);
    const name = row.block || row.blocks;
    if (!name || !FIELD_TYPES.includes(type) || !(column >= 1)) return;
    const label = row.label || titleCase(row.name || type);
    list(name).forEach((blockName) => {
      const key = blockKey(blockName);
      if (key === 'all') return;
      if (!map.has(key)) map.set(key, []);
      map.get(key).push({
        c: column - 1,
        name: toClass(row.name || label),
        type,
        label,
        required: truthy(row.required),
        max: Number.parseInt(row.max, 10) || 0,
        hint: row.hint || '',
      });
    });
  });
  return map;
}

const siteBase = ({ org, site, ref = 'main' }) => `https://${ref === 'local' ? 'main' : ref}--${site}--${org}.aem.live`;
const libraryName = (title) => String(title || '').trim().toLowerCase().replaceAll(' ', '-');

/** A row of the `library` sheet, by name as EW names it ("blocks"), resolved to absolute URLs. */
export function libraryUrls(libraryRows, name, context) {
  const { ref = 'main' } = context;
  const row = (libraryRows || []).map(lower).find((entry) => libraryName(entry.title) === name
    && (!entry.ref || entry.ref === 'main' || entry.ref === ref));
  if (!row?.path) return [];
  return list(row.path).map((path) => (path.startsWith('/') ? `${siteBase(context)}${path}` : path));
}

/** The "Blocks" row of the `library` sheet, resolved to absolute index URLs. */
export const blocksLibraryUrls = (libraryRows, context) => libraryUrls(libraryRows, 'blocks', context);

/**
 * EW's Icons library sheet (`key | value | icon`): the site's own icon list, with each
 * icon's SVG. → [{ name, url }]. Rows without a usable key are skipped.
 */
export function parseLibraryIcons(rows, context) {
  const seen = new Set();
  return (rows || []).map(lower).reduce((acc, row) => {
    const name = toClass(row.key);
    if (!name || seen.has(name)) return acc;
    seen.add(name);
    const icon = String(row.icon || '');
    let url = '';
    if (/^https:\/\//.test(icon)) url = icon;
    else if (icon.startsWith('/')) url = `${siteBase(context)}${icon}`;
    acc.push({ name, url });
    return acc;
  }, []);
}

function firstSheet(json) {
  if (Array.isArray(json?.data)) return json.data;
  const name = json?.[':names']?.find((n) => !['options', 'editor', 'fields'].includes(n)) || json?.[':names']?.[0];
  return json?.[name]?.data || [];
}

async function getJson(fetcher, url) {
  try {
    const resp = await fetcher(url);
    if (!resp.ok) return null;
    return await resp.json();
  } catch {
    return null;
  }
}

/**
 * Loads the site's config. Missing sheets and network errors return empty settings,
 * so the panel always works with zero setup. The library index is read with the
 * same fetcher, so a DA-hosted library (content.da.live) gets the IMS token.
 */
export async function loadSiteSettings(fetcher, context, fetchImpl = fetcher) {
  const { org, site } = context;
  const [siteJson, orgJson] = await Promise.all([
    getJson(fetcher, `${DA_ADMIN}/config/${org}/${site}`),
    getJson(fetcher, `${DA_ADMIN}/config/${org}`),
  ]);
  const rules = [...sheetRows(orgJson, 'block-studio'), ...sheetRows(siteJson, 'block-studio')];
  const library = [...sheetRows(siteJson, 'library'), ...sheetRows(orgJson, 'library')];
  const indexUrls = blocksLibraryUrls(library, context);
  const iconUrls = libraryUrls(library, 'icons', context);
  const [indexes, iconSheets] = await Promise.all([indexUrls, iconUrls].map(async (urls) => (
    await Promise.all(urls.map((url) => getJson(fetchImpl, url)))).filter(Boolean)));
  const optionRows = indexes.flatMap((json) => json.options?.data || []);
  return {
    rules: parseRules(rules),
    optionDefs: parseOptionDefs(optionRows),
    itemFields: parseItemFields(indexes.flatMap((json) => json.fields?.data || [])),
    multiBlocks: parseMultiBlocks(indexes.flatMap((json) => json.editor?.data || [])),
    libraryBlocks: indexes.flatMap(firstSheet).map(lower).filter((row) => row.name && row.path),
    libraryIndex: indexUrls[0] || '',
    // null when the site has no Icons library, so the panel can fall back to other sources.
    libraryIcons: iconUrls.length
      ? parseLibraryIcons(iconSheets.flatMap(firstSheet), context) : null,
    loaded: !!siteJson,
  };
}

const isHeading = (el) => /^H[1-6]$/.test(el?.tagName || '');
const cellsOf = (row) => [...row.children].filter((cell) => /^(TD|TH|DIV)$/.test(cell.tagName));

/**
 * The `fields` value of `library-metadata` (Block Inspector's format): a table whose
 * "Fields" header row is followed by label rows that mirror the example's rows and
 * cells, with one paragraph per label. → label rows → cells → labels.
 */
function fieldLabelRows(value) {
  const table = value?.querySelector('table');
  const nested = value?.querySelector('div.fields');
  let rows = [];
  if (table) rows = [...table.querySelectorAll('tr')].map(cellsOf);
  else if (nested) rows = [...nested.children].map(cellsOf);
  if (rows[0]?.length === 1 && /^fields$/i.test(rows[0][0].textContent.trim())) rows = rows.slice(1);
  const labels = (cell) => (cell.children.length
    ? [...cell.children].map((el) => el.textContent.trim()) : [cell.textContent.trim()]);
  return rows.filter((cells) => cells.length).map((cells) => cells.map(labels));
}

const RULE_COLUMNS = ['field', 'max', 'required', 'hint'];

/**
 * The `field-rules` value of `library-metadata`: a table with a `Field | Max | Required |
 * Hint` header (any order; without one, columns are in that order) and a row per field,
 * named as the panel names it. → [{field (slug), max, required, hint}]
 */
export function fieldRuleRows(value) {
  const table = value?.querySelector('table');
  let rows = table ? [...table.querySelectorAll('tr')].map((row) => cellsOf(row)
    .map((cell) => cell.textContent.replace(/\s+/g, ' ').trim())) : [];
  if (rows[0]?.length === 1 && /^field[- ]?rules$/i.test(rows[0][0])) rows = rows.slice(1);
  let columns = RULE_COLUMNS;
  const head = (rows[0] || []).map((text) => text.toLowerCase());
  if (head.includes('field')) {
    columns = head;
    rows = rows.slice(1);
  }
  return rows.map((cells) => Object.fromEntries(columns.map((col, i) => [col, cells[i] || ''])))
    .filter((row) => toClass(row.field))
    .map((row) => ({
      field: toClass(row.field),
      max: Number.parseInt(row.max, 10) || 0,
      required: truthy(row.required),
      hint: row.hint || '',
    }));
}

/**
 * The `library-metadata` block after an example: key | value rows; `fields` and
 * `field-rules` are tables. EW reads only the keys it knows, so it ignores these.
 */
function exampleMeta(el) {
  let next = el.nextElementSibling;
  while (next && next.tagName !== 'DIV') next = next.nextElementSibling;
  if (!next || !classesOf(next).includes('library-metadata')) return {};
  const meta = {};
  [...next.children].forEach((row) => {
    const key = String(row.children[0]?.textContent || '').trim().toLowerCase();
    if (key === 'fields') meta.fields = fieldLabelRows(row.children[1]);
    else if (key === 'field-rules') meta.rules = fieldRuleRows(row.children[1]);
    else if (key) meta[key] = String(row.children[1]?.textContent || '').trim();
  });
  return meta;
}

/**
 * What the block library documents for a block. `variants` are the choices authors get,
 * as [{value, title, description}]: each example with classes after the block name is
 * one variant (`value` is those classes, such as "icons compact"), described by its
 * heading and `library-metadata` description. `examples` are the field names each
 * example's `library-metadata` `fields` table gives and the limits its `field-rules`
 * table sets, as [{id, fields, rules}] (`id` is the sorted classes, '' for the default).
 * `samples` are the first example of each variant, to add to a page: [{id, html, url}],
 * where `url` is the library page, for its relative image paths.
 * @param {object} [opts]
 * @param {typeof DOMParser} [opts.Parser]
 * @param {object} [opts.hints] the block's parse hints, so options are told apart the same way
 */
export async function libraryBlock(libraryBlocks, name, fetchImpl = fetch, opts = {}) {
  const { Parser = DOMParser, hints = {} } = opts;
  const key = toClass(name);
  const entries = (libraryBlocks || []).filter((row) => toClass(row.name) === key
    || toClass(row.name).replace(/s$/, '') === key.replace(/s$/, ''));
  const found = new Map();
  const examples = [];
  const samples = new Map();
  await Promise.all(entries.map(async (entry) => {
    try {
      const url = /\.(aem|hlx)\.(page|live)\//.test(entry.path) ? `${entry.path.replace(/\.html$/, '')}.plain.html` : entry.path;
      const resp = await fetchImpl(url);
      if (!resp.ok) return;
      // aem.page returns bare sections; content.da.live returns a whole document.
      const text = await resp.text();
      const doc = parseHtml(/<main[\s>]/i.test(text) ? text : `<main>${text}</main>`, Parser);
      blockElements(doc).forEach((el) => {
        const [blockName, ...classes] = classesOf(el);
        if (blockName !== key) return;
        const variants = [...new Set(classes)];
        // The same classes in another order are the same variant.
        const id = [...variants].sort().join(' ');
        const meta = exampleMeta(el);
        if (!samples.has(id)) {
          samples.set(id, { id, html: cleanBlock(el).outerHTML, url: resp.url || url });
        }
        if (meta.fields?.length || meta.rules?.length) {
          examples.push({
            id,
            fields: meta.fields?.length ? exampleFields(el, meta.fields, hints) : [],
            rules: meta.rules || [],
          });
        }
        if (!variants.length) return;
        const prev = el.previousElementSibling;
        const known = found.get(id);
        found.set(id, {
          value: known?.value || variants.join(' '),
          title: known?.title || (isHeading(prev) ? prev.textContent.trim() : '')
            || variants.map(titleCase).join(', '),
          description: known?.description || meta.description || '',
        });
      });
    } catch {
      // A missing example page only means fewer suggestions.
    }
  }));
  return { variants: [...found.values()], examples, samples: [...samples.values()] };
}

/** The variants the block library documents for a block (see `libraryBlock`). */
export async function libraryVariants(libraryBlocks, name, fetchImpl = fetch, Parser = DOMParser) {
  return (await libraryBlock(libraryBlocks, name, fetchImpl, { Parser })).variants;
}

/**
 * The field names for a block with these variants: from the example with the same
 * classes, else the default example, else the first example that names its fields.
 */
function exampleFor(examples, variants, part) {
  const found = (examples || []).filter((example) => example[part]?.length);
  const id = [...new Set(variants.map(toClass))].sort().join(' ');
  return found.find((example) => example.id === id)
    || found.find((example) => !example.id) || found[0];
}

export function exampleFieldsFor(examples, variants = []) {
  return exampleFor(examples, variants, 'fields')?.fields || [];
}

/** The `field-rules` for a block with these variants, matched like its field names. */
export function exampleRulesFor(examples, variants = []) {
  return exampleFor(examples, variants, 'rules')?.rules || [];
}

/** The `fields` sheet's columns win; the block library names the other columns. */
export function withLibraryFields(itemFields, libraryFields) {
  const columns = new Set((itemFields || []).map((def) => def.c));
  return [...(itemFields || []), ...(libraryFields || []).filter((def) => !columns.has(def.c))];
}
