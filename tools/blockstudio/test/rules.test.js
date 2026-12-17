import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DOMParser } from 'linkedom';
import { parseHtml, blockElements } from '../lib/live.js';
import { parseBlock, layout } from '../lib/model.js';
import {
  checkBlock, counter, linkIssue, altIssue, imageIssue, limitFor, healthText,
} from '../lib/check.js';
import {
  parseRules, blockRules, parseValues, blocksLibraryUrls, makeFetcher,
  loadSiteSettings, parseLibraryIcons, fieldRule, sheetRows, libraryVariants, parseOptionDefs,
  parseItemFields,
  libraryBlock, exampleFieldsFor, withLibraryFields, parseMultiBlocks, exampleRulesFor,
  namingEditors, canEditNames, imsEmail, IMS_PROFILE, docsUrl,
} from '../lib/rules.js';
import { fieldPrompt, altPrompt, briefPrompt } from '../lib/ai.js';
import {
  libraryBlockNames, addChoices, pickSample, blockTable, tableBlock, addedBlock,
} from '../lib/insert.js';

const CARDS = `<main><div><div class="cards">
  <div><div><picture><img src="./media_1.jpg" alt="IMG_2041.jpg"></picture></div><div><h3>Savings that grow with you, every single month, with no fees and no minimum balance required</h3><p><a href="#">Open</a></p></div></div>
  <div><div><picture><img src="./media_2.jpg" alt=""></picture></div><div><h3></h3><p><a href="https://main--site--org.aem.page/loans">Loans</a></p><p>See <a href="http://localhost:3000/x">this</a>.</p></div></div>
  <div><div>theme</div><div>neon</div></div>
</div></div></main>`;

const RULES_SHEET = [
  {
    block: 'cards', field: 'theme', label: 'Theme', values: 'Light surface=surface-light|Dark surface=surface-dark', required: 'yes',
  },
  { block: 'cards', field: 'heading', max: '50' },
  { block: '', field: 'description', required: 'yes' },
  { block: 'cards', field: 'items', label: 'Offer' },
  { block: 'carousel', field: 'options', values: 'theme, autoplay' },
];

const OPTION_DEFS = parseOptionDefs([{ blocks: 'cards', key: 'theme', values: 'Light surface=surface-light|Dark surface=surface-dark' }]);

const setup = (rulesRows = RULES_SHEET) => {
  const doc = parseHtml(CARDS, DOMParser);
  const rules = blockRules(parseRules(rulesRows), 'cards', { optionDefs: OPTION_DEFS });
  const model = parseBlock(blockElements(doc)[0], {
    knownKeys: rules.knownKeys, items: rules.items, noun: rules.noun,
  });
  return {
    doc, rules, model, view: layout(model, doc),
  };
};

test('rules: block rows override "all" rows; options come only from the options sheet', () => {
  const { rules, model } = setup();
  assert.equal(model.noun, 'Offer');
  assert.deepEqual(rules.values.get('theme').map((v) => v.value), ['surface-light', 'surface-dark']);
  assert.ok(rules.knownKeys.has('theme'));
  assert.equal(fieldRule(rules, 'Heading', 'heading').max, 50);
  assert.equal(fieldRule(rules, 'Description 2', 'text').required, true);
  const sheetOnly = blockRules(parseRules(RULES_SHEET), 'cards');
  assert.deepEqual([sheetOnly.knownKeys.size, sheetOnly.values.size], [0, 0], 'block-studio rows define no options');
  assert.equal(blockRules(parseRules(RULES_SHEET), 'carousel').knownKeys.size, 0, 'nor does its options row');
  assert.deepEqual(parseValues('Light, Dark'), [{ title: 'Light', value: 'Light' }, { title: 'Dark', value: 'Dark' }]);
});

test('rules: reads Block Inspector options sheets and library URLs', () => {
  const lib = parseOptionDefs([
    { blocks: 'all', key: 'Spacing', values: 'Small=s|Large=l' },
    { blocks: 'Cards, carousel', key: 'theme', values: 'Light=surface-light' },
  ]);
  assert.deepEqual([...lib.get('cards').keys()].sort(), ['spacing', 'theme']);
  const rules = blockRules([], 'columns', { optionDefs: lib });
  assert.deepEqual(rules.values.get('spacing').map((v) => v.value), ['s', 'l']);
  assert.deepEqual(blocksLibraryUrls([{ title: 'Blocks', path: '/docs/library/blocks.json, https://x.test/b.json' }], { org: 'o', site: 's', ref: 'local' }), [
    'https://main--s--o.aem.live/docs/library/blocks.json', 'https://x.test/b.json',
  ]);
  assert.deepEqual(sheetRows({ ':names': ['library'], library: { data: [{ a: 1 }] } }, 'library'), [{ a: 1 }]);
});

test('rules: the IMS token only goes to da.live and missing config is not an error', async () => {
  const calls = [];
  const fake = async (url, opts) => {
    calls.push([url, opts.headers.Authorization]);
    if (url.endsWith('/config/o/s')) {
      return new Response(JSON.stringify({
        ':names': ['library', 'block-studio'],
        library: { data: [{ title: 'Blocks', path: 'https://content.da.live/o/s/library/blocks.json, /blocks.json' }] },
        'block-studio': { data: [{ block: 'cards', field: 'heading', max: '40' }] },
      }));
    }
    if (url.startsWith('https://content.da.live/') && !opts.headers.Authorization) {
      return new Response('', { status: 401 });
    }
    if (url.endsWith('/library/blocks/table')) {
      return new Response('<div><div class="table no-header"><div><div>a</div></div></div></div>');
    }
    if (url.endsWith('/blocks.json')) {
      return new Response(JSON.stringify({
        ':names': ['blocks', 'options'],
        blocks: { data: [{ name: 'Cards', path: 'https://main--s--o.aem.page/docs/cards' }] },
        options: { data: [{ blocks: 'cards', key: 'theme', values: 'Light=l' }] },
      }));
    }
    return new Response('', { status: 404 });
  };
  const fetcher = makeFetcher(() => 'TOKEN', fake);
  const settings = await loadSiteSettings(fetcher, { org: 'o', site: 's' });
  assert.equal(settings.rules[0].max, 40);
  assert.equal(settings.optionDefs.get('cards').get('theme').values[0].value, 'l');
  assert.deepEqual(settings.libraryBlocks.map((b) => b.name), ['Cards', 'Cards']);
  assert.equal(settings.libraryIndex, 'https://content.da.live/o/s/library/blocks.json', 'the first index is the one Block Studio adds to');
  const tables = [{ name: 'Table', path: 'https://content.da.live/o/s/library/blocks/table' }];
  assert.deepEqual((await libraryVariants(tables, 'table', fetcher, DOMParser)).map((v) => v.value), ['no-header']);
  assert.ok(calls.some(([url]) => url.startsWith('https://content.da.live/')));
  calls.forEach(([url, auth]) => assert.equal(auth, url.includes('.da.live/') ? 'Bearer TOKEN' : undefined, url));
  const empty = await loadSiteSettings(makeFetcher(() => '', async () => { throw new Error('offline'); }), { org: 'o', site: 's' });
  assert.deepEqual([empty.rules, empty.loaded], [[], false]);
});

test('rules: the site icon list comes from EW\'s Icons library when there is one', async () => {
  const ctx = { org: 'o', site: 's', ref: 'feature' };
  assert.deepEqual(parseLibraryIcons([
    { key: 'Lock', value: 'Padlock', icon: 'https://content.da.live/o/s/icons/lock.svg' },
    { key: 'piggy', icon: '/icons/piggy.svg' },
    { key: 'lock' },
    { key: '', icon: '/icons/none.svg' },
    { key: 'home', icon: 'data:image/svg+xml,x' },
  ], ctx), [
    { name: 'lock', url: 'https://content.da.live/o/s/icons/lock.svg' },
    { name: 'piggy', url: 'https://feature--s--o.aem.live/icons/piggy.svg' },
    { name: 'home', url: '' },
  ]);
  const site = { library: { data: [{ title: 'Icons', path: '/docs/library/icons.json' }] } };
  const fake = async (url) => {
    if (url === 'https://admin.da.live/config/o/s') return new Response(JSON.stringify(site));
    if (url === 'https://main--s--o.aem.live/docs/library/icons.json') {
      return new Response(JSON.stringify({ data: [{ key: 'phone', icon: '/icons/phone.svg' }] }));
    }
    return new Response('', { status: 404 });
  };
  const settings = await loadSiteSettings(makeFetcher(() => '', fake), { org: 'o', site: 's' });
  assert.deepEqual(settings.libraryIcons, [{ name: 'phone', url: 'https://main--s--o.aem.live/icons/phone.svg' }]);
  const none = await loadSiteSettings(makeFetcher(() => '', async () => new Response('', { status: 404 })), { org: 'o', site: 's' });
  assert.equal(none.libraryIcons, null, 'no Icons library: the panel falls back to GitHub');
});

test('checks: buttons, links, alt text, limits, empty fields and option values', () => {
  const { doc, rules, view } = setup();
  const issues = checkBlock(view, rules, doc);
  const text = issues.map((i) => `${i.level} ${i.where}: ${i.message}`);
  [
    'error Offer 1: Link has no link URL',
    'warn Offer 1: Heading is 92 characters (limit 50)',
    'warn Offer 1: Image has alt text that looks like a file name',
    'error Offer 2: Heading is empty',
    'warn Offer 2: Link links to a preview site (aem.page or aem.live). Use the live URL',
    'warn Offer 2: A link in description links to a local address (localhost)',
    'warn Offer 2: Image has no alt text',
    'warn Block options: theme “neon” is not one of the allowed values',
  ].forEach((line) => assert.ok(text.includes(line), `${line}\n${text.join('\n')}`));
  assert.ok(text.includes('error Offer 1: needs a description'), text.join('\n'));
  assert.equal(issues[0].level, 'error');
  assert.equal(issues.find((i) => i.message === 'Heading is empty').target, 'r1.1.0');
  assert.equal(healthText(issues), `${issues.length} issues`);
  assert.equal(healthText([]), 'No issues');
});

test('checks: an option row the options sheet does not define, and small helpers', () => {
  const doc = parseHtml('<main><div><div class="cards"><div><div><h3>One</h3><p>Hi</p></div></div><div><div><h3>Two</h3><p>Yo</p></div></div><div><div>colour</div><div>red</div></div></div></div></main>', DOMParser);
  const optionIssues = (schema) => {
    const rules = blockRules([], 'cards', schema);
    const model = parseBlock(blockElements(doc)[0], { knownKeys: rules.knownKeys });
    return checkBlock(layout(model, doc), rules, doc).map((i) => `${i.target} ${i.message}`);
  };
  assert.deepEqual(optionIssues({ optionDefs: OPTION_DEFS }), ['option:colour colour is not in the library\'s options sheet']);
  assert.deepEqual(optionIssues({}), [], 'a site with no options sheet gets no warning');
  assert.deepEqual(counter(62, 70), { length: 62, max: 70, state: 'ok' });
  assert.equal(counter(63, 70).state, 'near');
  assert.equal(counter(71, 70).state, 'over');
  assert.equal(limitFor({ label: 'Primary button', type: 'button' }, null), 25);
  assert.equal(linkIssue('/rates'), '');
  assert.equal(linkIssue('https://northwind.example/rates'), '');
  assert.match(linkIssue('http://northwind.example'), /https/);
  assert.equal(altIssue('Couple holding keys to a new home'), '');
  assert.match(altIssue('DSC0042'), /file name/);
  assert.match(imageIssue({ width: 320, height: 200 }), /small \(320×200\)/);
  assert.match(imageIssue({ width: 1200, height: 800, bytes: 8e6 }), /large file \(7\.6 MB\)/);
});

test('ai: prompts name the block, item and field and ask for nothing else', () => {
  const block = { name: 'carousel', number: 2, lead: 'Savings that grow' };
  const prompt = fieldPrompt({
    action: 'shorten', block, where: 'Slide 1', label: 'Description', text: 'Earn "4.25%" APY on every dollar.', max: 120,
  });
  assert.match(prompt, /In the "carousel" block \(block 2 on the page, starting "Savings that grow"\), in Slide 1, change only the description/);
  assert.match(prompt, /currently reads: "Earn ”4\.25%” APY on every dollar\."/);
  assert.match(prompt, /at most 120 characters/);
  assert.match(prompt, /Do not change anything else/);
  assert.match(fieldPrompt({
    action: 'translate', block, label: 'Heading', text: 'Hi', language: 'French', max: 70,
  }), /Translate it to French\.\nKeep it within 70 characters\./);
  assert.match(altPrompt({ block, where: 'Slide 3', alt: '' }), /write new alt text for it\.\n/);
  assert.match(briefPrompt({
    block, brief: 'Spring savings push', noun: 'Slide', count: 3, options: ['theme'],
  }), /It has 3 slides.*settings rows \(theme\)/s);
  assert.throws(() => fieldPrompt({ action: 'nope', block, label: 'x' }));
});

test('config: typed options and the fields sheet configure a block without code', async () => {
  const optionRows = [
    {
      blocks: 'cards', key: 'Theme', values: 'Light=light|Dark=dark', label: 'Theme', type: 'select', default: 'light',
    },
    {
      blocks: 'cards', key: 'background', values: '', label: 'Block background', type: 'image',
    },
    { blocks: 'all', key: 'spacing', values: 'Small=s|Large=l' },
    { blocks: 'hero', key: 'notes', values: '' },
  ];
  const defs = parseOptionDefs(optionRows);
  assert.deepEqual([...defs.get('cards').keys()], ['theme', 'background', 'spacing']);
  const theme = defs.get('cards').get('theme');
  assert.deepEqual([theme.type, theme.default, theme.keyText, theme.values.map((v) => v.value)], ['select', 'light', 'theme', ['light', 'dark']]);
  assert.equal(defs.get('cards').get('spacing').type, 'select', 'values without a type are a select');
  assert.equal(defs.has('hero'), false, 'an untyped row with no values is skipped');

  const itemFields = parseItemFields([
    {
      block: 'cards', column: '2', name: 'title', type: 'heading', label: 'Card title', required: 'yes',
    },
    {
      block: 'cards', column: '2', name: 'body', type: 'text', max: '120',
    },
    {
      block: 'cards', column: '3', name: 'background', type: 'image', label: 'Card background',
    },
    { block: 'cards', column: '0', type: 'text' },
    { block: 'cards', column: '1', type: 'video' },
  ]);
  assert.deepEqual(itemFields.get('cards').map((f) => [f.c, f.type, f.label, f.required, f.max]), [
    [1, 'heading', 'Card title', true, 0], [1, 'text', 'Body', false, 120], [2, 'image', 'Card background', false, 0],
  ]);

  const rules = blockRules(parseRules(RULES_SHEET), 'Cards', { optionDefs: defs, itemFields });
  assert.deepEqual([...rules.imageKeys], ['background']);
  assert.ok(rules.knownKeys.has('background') && rules.knownKeys.has('spacing'));
  assert.equal(fieldRule(rules, 'Card title', 'heading').required, true);
  assert.equal(fieldRule(rules, 'Card title', 'heading').max, 50, 'the type rule still applies to a named field');
  assert.equal(fieldRule(rules, 'Body', 'text').max, 120);
  assert.equal(fieldRule(rules, 'Offer summary', 'text', 'Description').required, true, 'a renamed field keeps the rule for its automatic name');
  const labelled = blockRules(parseRules([{
    block: 'cards', field: 'heading', label: 'Headline', max: '60',
  }]), 'cards');
  assert.deepEqual([fieldRule(labelled, 'Heading', 'heading').label, fieldRule(labelled, 'Heading', 'heading').max], [undefined, 60], 'a rule sets limits, never a field\'s name');
  assert.equal(blockRules([], 'hero', { optionDefs: defs }).optionDefs.get('spacing').type, 'select');
});

test('config: library variants are the documented class combinations, with heading and description', async () => {
  const doc = `<div><h2>Horizontal</h2><div class="cards horizontal"><div><div>a</div></div></div>
    <div class="library-metadata"><div><div>description</div><div>Image beside the text.</div></div></div>
    <div class="cards icons compact"><div><div>b</div></div></div>
    <h3>Plain</h3><div class="cards"><div><div>c</div></div></div>
    <h3>Same, reordered</h3><div class="cards compact icons"><div><div>d</div></div></div></div>`;
  const fake = async (url) => new Response(url.endsWith('/da') ? `<body><header></header><main>${doc}</main></body>` : doc);
  const variants = await libraryVariants([{ name: 'Cards', path: 'https://x.test/cards' }], 'cards', fake, DOMParser);
  assert.deepEqual(variants, [
    { value: 'horizontal', title: 'Horizontal', description: 'Image beside the text.' },
    { value: 'icons compact', title: 'Icons, Compact', description: '' },
  ], 'one choice per combination; the default example and a reordered duplicate add none');
  const fromDa = await libraryVariants([{ name: 'Cards', path: 'https://content.da.live/o/s/da' }], 'cards', fake, DOMParser);
  assert.deepEqual(fromDa.map((v) => v.value), ['horizontal', 'icons compact'], 'a whole DA document');
});

test('config: the library-metadata fields table names an example\'s fields', async () => {
  const meta = (labels) => `<div class="library-metadata"><div><div>fields</div><div><table>
    <tr><td>Fields</td></tr><tr>${labels.map((cell) => `<td>${cell.map((l) => `<p>${l}</p>`).join('')}</td>`).join('')}</tr>
  </table></div></div></div>`;
  const doc = `<div><div class="accordion"><div><div>Q?</div><div><p>A.</p></div></div></div>${meta([['Question'], ['Answer']])}
    <h2>Steps</h2><div class="accordion steps"><div><div>Step</div><div><p>Do it.</p></div></div></div>${meta([['Step'], ['How']])}</div>`;
  const lib = await libraryBlock([{ name: 'Accordion', path: 'https://x.test/accordion' }], 'accordion', async () => new Response(doc), { Parser: DOMParser });
  assert.deepEqual(lib.variants.map((v) => v.value), ['steps']);
  assert.deepEqual(lib.examples.map((e) => [e.id, e.fields.map((f) => f.label)]), [['', ['Question', 'Answer']], ['steps', ['Step', 'How']]]);
  assert.deepEqual(exampleFieldsFor(lib.examples, ['steps']).map((f) => f.label), ['Step', 'How'], 'the example with the same classes');
  assert.deepEqual(exampleFieldsFor(lib.examples, ['wide']).map((f) => f.label), ['Question', 'Answer'], 'else the default example');
  assert.deepEqual(exampleFieldsFor([], ['wide']), []);
  const sheet = [{ c: 1, type: 'text', label: 'Reply' }];
  assert.deepEqual(withLibraryFields(sheet, exampleFieldsFor(lib.examples)).map((f) => f.label), ['Reply', 'Question'], 'the fields sheet wins per column');
});

test('add a block: the library example goes in as a DA block table, with absolute URLs', async () => {
  const page = 'https://main--site--org.aem.page/docs/library/blocks/cards.plain.html';
  const doc = `<div><div class="cards" data-block-index="0"><div><div><picture><source srcset="./media_1.jpg"><img src="./media_1.jpg?width=750" alt="Keys" loading="lazy"></picture></div><div><h3 onclick="x()">Title</h3><p><a href="./more">More</a> <a href="/savings">Save</a></p></div></div></div>
    <h2>Icons</h2><div class="cards compact icons"><div><div>:lock:</div><div><p>Safe</p></div></div></div>
    <div class="cards icons compact"><div><div>a second copy</div></div></div></div>`;
  const lib = await libraryBlock([{ name: 'Cards', path: page }], 'cards', async () => new Response(doc), { Parser: DOMParser });
  assert.deepEqual(lib.samples.map((x) => x.id), ['', 'compact icons'], 'the first example of each variant');
  assert.deepEqual(addChoices(lib.samples, lib.variants), [{ value: '', title: 'Default' }, { value: 'compact icons', title: 'Icons' }]);
  assert.deepEqual(addChoices([{ id: 'icons' }], [{ value: 'icons', title: 'Icons' }, { value: 'wide', title: 'Wide' }]), [{ value: 'icons', title: 'Icons' }], 'only variants with an example, and no default without one');
  assert.equal(pickSample(lib.samples, 'icons compact').id, 'compact icons', 'classes in any order');
  assert.equal(pickSample(lib.samples, 'wide'), null);

  const table = blockTable(pickSample(lib.samples, '').html, lib.samples[0].url, DOMParser);
  assert.match(table, /^<table><tbody><tr><td colspan="2"><p>Cards<\/p><\/td><\/tr><tr><td>/);
  assert.match(table, /<img src="https:\/\/main--site--org\.aem\.page\/docs\/library\/blocks\/media_1\.jpg\?width=750" alt="Keys">/);
  assert.match(table, /href="https:\/\/main--site--org\.aem\.page\/docs\/library\/blocks\/more"/);
  assert.match(table, /href="\/savings"/, 'site links stay relative to the page\'s own site');
  assert.doesNotMatch(table, /source|onclick|data-|loading/);
  const icons = blockTable(lib.samples[1].html, page, DOMParser);
  assert.match(icons, /<p>Cards \(compact, icons\)<\/p>.*<td><p>:lock:<\/p><\/td>/, 'variants in the name row; bare text in a paragraph');
  assert.equal(tableBlock(icons, DOMParser), '<div class="cards compact icons"><div><div><p>:lock:</p></div><div><p>Safe</p></div></div></div>', 'and back, as DA stores it');
  assert.equal(blockTable('<p>not a block</p>', page, DOMParser), '');
  assert.equal(tableBlock('<p>no table</p>', DOMParser), '');
  assert.match(blockTable('<div class="hero-banner"><div><div>Hi</div></div></div>', page, DOMParser), /<p>Hero Banner<\/p>/);
});

test('add a block: the library\'s blocks once each, and the block that appeared', () => {
  assert.deepEqual(libraryBlockNames([{ name: 'Cards', path: 'a' }, { name: 'cards', path: 'b' }, { name: '' }, { name: 'Hero Banner' }]), [{ name: 'cards', title: 'Cards' }, { name: 'hero-banner', title: 'Hero Banner' }]);
  assert.deepEqual(libraryBlockNames(undefined), []);
  const before = [{ index: 0, name: 'hero', text: 'Hi' }, { index: 1, name: 'cards', text: 'Old' }];
  assert.equal(addedBlock(before, before, 'cards'), null, 'not there yet');
  const after = [before[0], { index: 1, name: 'cards', text: 'Card title' }, { index: 2, name: 'cards', text: 'Old' }];
  assert.equal(addedBlock(before, after, 'cards'), 1, 'inserted above an existing one');
  assert.equal(addedBlock(before, [...before, { index: 2, name: 'cards', text: 'Old' }], 'cards'), 2, 'a copy of the same text: the last one');
});

test('config: the library-metadata field-rules table sets limits, under the block\'s own rows', async () => {
  const doc = `<div><div class="accordion"><div><div>Q?</div><div><p>A.</p></div></div></div>
    <div class="library-metadata"><div><div>description</div><div>FAQs.</div></div><div><div>field-rules</div><div><table>
    <tr><td>Field rules</td></tr><tr><td>Hint</td><td>Field</td><td>Max</td></tr>
    <tr><td>Keep it short</td><td>Question</td><td>80</td></tr><tr><td></td><td>Answer</td><td>x</td></tr>
  </table></div></div></div>
    <div class="accordion steps"><div><div>Step</div><div><p>Do it.</p></div></div></div>
    <div class="library-metadata"><div><div>field-rules</div><div><table>
    <tr><td>Step</td><td>40</td><td>yes</td><td></td></tr>
  </table></div></div></div></div>`;
  const lib = await libraryBlock([{ name: 'Accordion', path: 'https://x.test/accordion' }], 'accordion', async () => new Response(doc), { Parser: DOMParser });
  assert.deepEqual(exampleRulesFor(lib.examples), [
    {
      field: 'question', max: 80, required: false, hint: 'Keep it short',
    },
    {
      field: 'answer', max: 0, required: false, hint: '',
    },
  ], 'columns by header, in any order');
  assert.deepEqual(exampleRulesFor(lib.examples, ['steps']), [{
    field: 'step', max: 40, required: true, hint: '',
  }], 'without a header: Field, Max, Required, Hint');
  assert.deepEqual(exampleFieldsFor(lib.examples), [], 'limits alone name nothing');
  const fieldRules = exampleRulesFor(lib.examples);
  const sheet = parseRules([
    {
      block: 'all', field: 'question', max: '200', required: 'yes',
    },
    { block: 'accordion', field: 'question', hint: 'Ask one thing' },
  ]);
  const rule = fieldRule(blockRules(sheet, 'accordion', { fieldRules }), 'Question', 'text');
  assert.equal(rule.max, 80, 'the library beats "all" rows');
  assert.equal(rule.required, true, 'what it leaves out still comes from them');
  assert.equal(rule.hint, 'Ask one thing', 'the block\'s own rows win');
  const itemFields = new Map([['accordion', [{
    c: 0, type: 'text', label: 'Question', max: 120,
  }]]]);
  assert.equal(fieldRule(blockRules([], 'accordion', { itemFields, fieldRules }), 'Question', 'text').max, 80, 'and the fields sheet');
});

test('config: the editor sheet marks repeating blocks as multi', () => {
  const multi = parseMultiBlocks([
    { block: 'Accordion', property: 'multi' }, { block: 'cards (dark)', property: ' Multi ' },
    { block: 'hero', property: 'other' }, { block: '', property: 'multi' },
  ]);
  assert.deepEqual([...multi], ['accordion', 'cards']);
  assert.equal(blockRules([], 'Accordion', { multiBlocks: multi }).multi, true);
  assert.equal(blockRules([], 'hero', { multiBlocks: multi }).multi, false);
});

test('config: the docs-url row sets the Help link, https only', () => {
  const rules = parseRules([
    { block: '*', field: 'docs-url', values: 'https://wiki.northwind.example/block-studio' },
    { block: 'cards', field: 'title', max: '60' },
  ]);
  assert.equal(docsUrl(rules), 'https://wiki.northwind.example/block-studio');
  assert.equal(blockRules(rules, 'cards').fields.has('docs-url'), false, 'not a field');
  assert.equal(docsUrl(parseRules([{ block: '*', field: 'docs-url', values: 'http://wiki.example/insecure' }])), '');
  assert.equal(docsUrl([]), '');
});

test('config: the editors row limits who can change field names', async () => {
  const rules = parseRules([
    { block: '*', field: 'editors', values: 'Ana@Northwind.example, @admins.northwind.example' },
    { block: 'cards', field: 'editors', values: 'ignored@northwind.example' },
    { block: 'cards', field: 'title', max: '60' },
  ]);
  const editors = namingEditors(rules);
  assert.deepEqual(editors, ['ana@northwind.example', '@admins.northwind.example']);
  assert.equal(blockRules(rules, 'cards').fields.has('editors'), false, 'not a field');

  assert.equal(canEditNames([], ''), true, 'no list: DA permissions decide');
  assert.equal(canEditNames(editors, 'ANA@northwind.example'), true);
  assert.equal(canEditNames(editors, 'lee@admins.northwind.example'), true, '@domain');
  assert.equal(canEditNames(editors, 'lee@northwind.example'), false);
  assert.equal(canEditNames(editors, 'lee@evil-admins.northwind.example.com'), false);
  assert.equal(canEditNames(editors, ''), false, 'unknown person: no');

  const calls = [];
  const ok = async (url, opts) => {
    calls.push([url, opts.headers.Authorization]);
    return { ok: true, json: async () => ({ email: ' Ana@Northwind.example ' }) };
  };
  assert.equal(await imsEmail('tok', ok), 'ana@northwind.example');
  assert.deepEqual(calls, [[IMS_PROFILE, 'Bearer tok']]);
  assert.equal(await imsEmail('', ok), '', 'no token, no call');
  assert.equal(calls.length, 1);
  assert.equal(await imsEmail('tok', async () => ({ ok: false })), '');
  assert.equal(await imsEmail('tok', async () => { throw new Error('offline'); }), '');
});
