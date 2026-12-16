# Experience Workspace extensions

Six extensions for [Experience Workspace](https://www.aem.live/docs/ew/) (EW) on AEM Edge Delivery Services, with Document Authoring (da.live). Each one has its own README with a demo, install steps, worker setup, security notes and troubleshooting.

| Extension | What it does | Third party | Docs | Try it |
| --- | --- | --- | --- | --- |
| **ShareReady** | See how a page will look when it's shared on Google, LinkedIn, Facebook, X, WhatsApp, Slack and Teams, fix it in one click, then publish, refresh Facebook's cache, ping IndexNow and post to Slack in one step. | Meta Graph API, IndexNow, Slack | [tools/shareready](tools/shareready#readme) | [Panel demo](https://main--ew-shareready--vipult2022.aem.live/tools/shareready.html?demo) |
| **ReviewLoop for Jira** | Send only what changed on a page to Jira for legal, brand or copy review, see the reviewer's status and comments next to the page, resubmit only the delta, and publish once it's approved. | Jira Cloud | [tools/reviewloop](tools/reviewloop#readme) | [Panel demo](https://main--ew-shareready--vipult2022.aem.page/tools/reviewloop/panel.html?demo=1) |
| **Airtable** | Insert records from any Airtable base into a page as a table, cards, an accordion or text, with photos copied into the site. Each author can use their own read-only token, or the team can share one through a worker. | Airtable | [tools/airtable](tools/airtable#readme) | [Panel demo](https://main--ew-shareready--vipult2022.aem.page/tools/airtable.html?demo=1) |
| **Notion** | Turn a Notion brief or draft into a page: browse the team's Notion databases next to the page, then insert a page at the cursor or create a new page from it, with headings, lists, tables, toggles, images and metadata kept, and the new page's link written back to Notion. | Notion | [tools/notion](tools/notion#readme) | [Panel demo](https://main--ew-shareready--vipult2022.aem.page/tools/notion.html?demo=1) |
| **Figma handoff** | Send a design from Figma to the author who builds it: the author opens it next to the page, builds it with the EW assistant using the site's blocks and the exact copy, checks that nothing from the design is missing, and marks it built for the designer to see in Figma. | Figma (plugin) | [tools/figma](tools/figma#readme) | [Panel demo](https://main--ew-shareready--vipult2022.aem.page/tools/figma.html?demo=1) |
| **Block Studio** | Edit any block as a simple form with no setup: fields, items, block options, variants and icons are detected automatically, checks run as you type, and the EW assistant can shorten, rewrite, translate or fill the whole block from a one-line brief. | GitHub (site icons) | [tools/blockstudio](tools/blockstudio#readme) | [Panel demo](https://main--ew-shareready--vipult2022.aem.page/tools/blockstudio.html?demo=1) |

The **Try it** demos use sample data and need no sign-in. To use an extension on your own site, host your own copy as each README's Install section describes; the demo copies are for evaluation only.

All are plain JavaScript, HTML and CSS with no build step. Each extension is self-contained in its own folder. The five integrations each have an optional or required Cloudflare Worker that keeps third-party secrets out of the browser and checks the author's Adobe sign-in. Block Studio needs no worker.

## Repository layout

| Path | What it is |
| --- | --- |
| `tools/shareready.html`, `tools/shareready/` | ShareReady panel, Publish & Share dialog, library, demo and docs |
| `worker/`, `test/` | ShareReady worker and tests |
| `tools/reviewloop/` | ReviewLoop panel, dialogs, library, demo, worker (`worker/`) and tests (`test/`) |
| `tools/airtable.html`, `tools/airtable/` | Airtable panel, library, demo, worker (`worker/`) and tests (`test/`) |
| `tools/notion.html`, `tools/notion/` | Notion panel, library, demo, worker (`worker/`) and tests (`test/`) |
| `tools/figma.html`, `tools/figma/` | Figma panel, Figma plugin (`plugin/`), library, demo, worker (`worker/`) and tests (`test/`) |
| `tools/blockstudio.html`, `tools/blockstudio/` | Block Studio panel, library (`lib/`), demo and tests (`test/`) |
| `blocks/table/`, `blocks/accordion/` | Blocks the Airtable and Notion panels insert (Cards and Columns are the boilerplate's) |
| `9ff637071dbd6a45cea0841507f0d2db.txt` | IndexNow key for the demo site |
| everything else | The demo site, based on the [AEM boilerplate](https://github.com/adobe/aem-boilerplate) |

## Development

```sh
npm install
npm test                  # all extensions' unit tests
npm run lint              # ESLint (airbnb) + Stylelint
npx -y @adobe/aem-cli up  # local code with previewed content on localhost:3000
```

Add `?ref=local` to the EW URL to load the extensions from `localhost:3000`. The demo site's content comes from `https://content.da.live/vipult2022/ew-shareready/`. Files in `.hlxignore` (workers, tests, docs and Markdown) aren't served.

## License

[Apache License 2.0](LICENSE). Northwind Bank is a fictional brand used for the demo content.
