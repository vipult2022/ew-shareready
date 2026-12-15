# ReviewLoop for Jira

**Send only what changed on a page to Jira for legal, brand or copy review, see the reviewer's verdict and comments next to the page, and publish once it's approved, all without leaving Experience Workspace.**

ReviewLoop is an Experience Workspace (EW) extension for AEM Edge Delivery Services. An author picks **Request review** from the Prepare menu. ReviewLoop compares the draft with the live page and opens a Jira issue that holds only the changes, each with before and after and the removed words struck through, plus a checklist, a due date, an assignee and links back to the page. The reviewer works in Jira as usual. The ReviewLoop panel in EW shows their status and comments next to the page and points at the text each comment quotes. When the author makes the fix and sends it back, the reviewer gets *only the changes since the last round*. **Publish (reviewed)** then checks the approval, publishes the page, and closes the Jira issue with a link to the live page.



https://github.com/user-attachments/assets/621f4787-b844-43c7-bf3e-fb0925e5c864



![Request review dialog for the Spring Savings page: eight changes since live with removed words struck through, the Legal review type assigned to Arjun Mehta, a due date, a note, the Legal checklist and a summary of what Jira will get](docs/request.png)

<table>
  <tr>
    <td width="33%"><img src="docs/panel-changes.png" alt="ReviewLoop panel: NWB-42 changes requested; Arjun Mehta's comment quotes a sentence and the panel shows it is at the top of the page"></td>
    <td width="33%"><img src="docs/panel-resubmit.png" alt="ReviewLoop panel after the fix: the quoted text is no longer on the page, and only the one change since round 1 is ready to send back"></td>
    <td width="33%"><img src="docs/panel-approved.png" alt="ReviewLoop panel: NWB-42 approved in round 2, ready to publish, with the comment thread"></td>
  </tr>
  <tr>
    <td align="center"><b>1. Feedback</b>: the reviewer's comment, located on the page</td>
    <td align="center"><b>2. Resubmit</b>: only the change since round 1</td>
    <td align="center"><b>3. Approved</b>: ready to publish</td>
  </tr>
</table>

![Publish (reviewed) dialog: approved, nothing changed since, the list of what goes live and a Publish button that closes NWB-42 with a link to the live page](docs/publish.png)

- **Try it now, no setup:** [demo with sample data](#try-it) (evaluation only, no sign-in)
- **Third party:** Atlassian Jira Cloud (REST API v3)
- **Cost:** free. Jira Cloud Free (up to 10 users) and the Cloudflare Workers free tier are enough.

## Contents

- [Why](#why)
- [What it does](#what-it-does)
- [Try it](#try-it)
- [Install](#install)
- [Set up Jira](#set-up-jira)
- [Set up the worker](#set-up-the-worker)
- [Configuration](#configuration)
- [Security](#security)
- [How it works](#how-it-works)
- [Limits](#limits)
- [Troubleshooting](#troubleshooting)
- [Development](#development)
- [Marketplace listing](#marketplace-listing)

## Why

Regulated teams (banks, insurers, pharma) can't publish a rate, a claim or a disclaimer until legal or brand has signed it off. Today that review happens outside the editor:

- The author pastes a preview link into a Jira ticket or an email and writes "please review".
- The reviewer has to read the **whole page** and guess what changed since the version they last approved.
- Comments come back in Jira, so the author switches between tabs and hunts for the sentence each one is about.
- After the fix, the reviewer reads the whole page again, because nobody can tell them which lines changed in round 2.
- Nothing connects "approved" to "published", so pages go live with edits that were made *after* the approval.

ReviewLoop turns this into a loop inside EW: **request review → reviewer sees only the diff → author sees the verdict in place → resubmit only the delta → publish with the approval checked.**

## What it does

ReviewLoop adds three screens to EW. All of them are plain web pages loaded through the [DA SDK](https://www.aem.live/docs/ew/developing/apps-plugins).

### 1. Request review (Prepare menu)

Open the page in EW, then **⋯ (top right) › Request review**. The dialog shows:

- **The changes since live**, as cards: which block or section, what kind of change (text, heading, link, image, metadata, added, removed), and the edit with removed words struck through. A brand-new page is sent as "first version".
- **Review type** from your config (for example Legal, Brand, Copy). Each type has its own assignee, checklist and due date in working days.
- **Due date** and an optional **note for the reviewer**.
- **What Jira will get**, in plain words, before you send.

**Send to Jira** creates one issue in your project with:

- a summary such as *Legal review: /offers/summer-savings*,
- a description with a table of every change, before and after,
- the checklist for that review type,
- the assignee and due date,
- links to **Edit in Experience Workspace** and **Preview** (the dialog re-previews the page first, so the reviewer's link is current),
- the labels `reviewloop` and `rl-{hash of the page}`, and
- the issue moved to your "in review" status.

If the page already has an open review, the dialog switches to **Send back for review** for that issue instead of creating a second one.

### 2. ReviewLoop panel (Extensions menu)

Open **Extensions › ReviewLoop**. The panel sits next to the page and shows:

- **Status** of the page's review: *Not sent for review*, *In review*, *Changes requested*, *Approved* or *Done*, with the Jira key, assignee, round and due date, and a link to the issue.
- **Clear next step.** For example "Changes requested: edit the page, then send it back. The reviewer sees only what you changed." or "Approved: ready to publish. Maximus (Legal) approved round 2 of NWB-1, 5 min ago. Nothing changed since. Open the ⋯ menu (top right) › Publish (reviewed)."
- **The reviewer's comments.** When a comment quotes text from the page (`change “5.25% APY” to …`), ReviewLoop finds that text in the draft and shows where it is (*On the page: Hero › paragraph*), or *✓ The quoted text is no longer on the page* once it's fixed.
- **Changes since the last round**, and a **Send back for review** button with a note. Jira gets a comment with only those changes, and the issue moves back to "in review" as round N+1.
- **Approved, then edited.** If the page changes after approval, the panel says so and lists the unreviewed edits.

The panel reads the saved draft straight from Document Authoring, so an edit shows within seconds. It checks again every 15 seconds, whenever you come back to the tab, and when you press **↻**.

### 3. Publish (reviewed) (Prepare menu)

**⋯ › Publish (reviewed)** compares the draft with the approved round and the live page, then shows one of:

| Situation | What you see | Button |
| --- | --- | --- |
| Approved, nothing changed since | **Approved: ready to publish** | Publish |
| Approved, then edited | **Approved, then edited**, with the unreviewed changes | Publish anyway |
| Still in review or changes requested | **Not approved yet** | Publish anyway |
| Never sent for review | **Not reviewed** | Publish anyway |
| Draft matches live | **Nothing new to publish** | Publish |

With `require-approval` set to `true`, the **Publish anyway** cases are disabled ("Approval required").

Publishing calls the AEM Admin API (preview, then live) with your own sign-in. ReviewLoop then adds a comment to the Jira issue with the live URL (and, if you published without approval, says so), adds a **Live page** link, and moves the issue to Done.

### Closing in Jira counts as approval

Reviewers don't always use the "Approved" column. If they move the issue straight to **Done** (or any status in Jira's *Done* category) before ReviewLoop published the page, ReviewLoop treats it as approved: *"Maximus (Legal) approved round 1 by closing NWB-1 in Jira."* It only counts as **Done** once Publish (reviewed) has published the page.

## Try it

The demos use a sample Northwind Bank page (a fictional brand). They need no EW, sign-in, Jira or worker. Nothing is sent anywhere; the three screens share their demo state in your browser's local storage.

| Step | Demo | What to do |
| --- | --- | --- |
| 1 | [Request review](https://main--ew-shareready--vipult2022.aem.page/tools/reviewloop/request.html?demo=1) | See the changes to *Spring Savings* since live. Pick **Legal**, add a note, **Send to Jira**. |
| 2 | [Panel](https://main--ew-shareready--vipult2022.aem.page/tools/reviewloop/panel.html?demo=1) | The demo bar lets you play the reviewer, Arjun Mehta. Click **Request changes**: his comment quotes the APY sentence and the panel shows where it is on the page. |
| 3 | Panel | Click **Make the fix**. The comment shows *✓ The quoted text is no longer on the page*, and the panel lists only the fix "since round 1". **Send back for review**. |
| 4 | Panel | Click **Approve**. The panel says *Approved: ready to publish*. |
| 5 | [Publish (reviewed)](https://main--ew-shareready--vipult2022.aem.page/tools/reviewloop/publish.html?demo=1) | Shows the approval and **Publish**. Use **Reset** in the panel to start again. |

## Install

You need:

- an Edge Delivery Services site authored in Document Authoring (da.live) with Experience Workspace, and permission to edit the site config,
- a Jira Cloud site where you can create a project and an API token ([Set up Jira](#set-up-jira)),
- a free Cloudflare account for the worker that holds the Jira token ([Set up the worker](#set-up-the-worker)).

Unlike ShareReady's previews, ReviewLoop always needs the worker, because every screen talks to Jira. Setup takes about 20 minutes.

### Option A: host your own copy (recommended)

The screens work with your authors' Adobe sign-in (their IMS token), so run them from code your organisation controls and reviews. Copy this folder into your site's repository:

```text
tools/reviewloop/
```

The files are plain JavaScript, HTML and CSS with no build step and no dependencies. Add `tools/reviewloop/test/*`, `tools/reviewloop/worker/*` and `tools/reviewloop/docs/*` to `.hlxignore` so they aren't served.

Then open your site config at `https://da.live/config#/{org}/{site}/` and add the rows below. If a sheet doesn't exist yet, add it with the **+** button next to the sheet tabs.

**`library` sheet:** adds the panel to the Extensions menu.

| title | path | icon | experience |
| --- | --- | --- | --- |
| ReviewLoop | `https://main--{site}--{org}.aem.live/tools/reviewloop/panel.html` | `https://main--{site}--{org}.aem.live/tools/reviewloop/icon.svg` | `inline` |

**`prepare` sheet:** adds the two dialogs to the Prepare menu (the **⋯** button next to Publish).

| title | path | icon | experience |
| --- | --- | --- | --- |
| Request review | `https://main--{site}--{org}.aem.live/tools/reviewloop/request.html` | `https://main--{site}--{org}.aem.live/tools/reviewloop/icon.svg` | `fullsize-dialog` |
| Publish (reviewed) | `https://main--{site}--{org}.aem.live/tools/reviewloop/publish.html` | `https://main--{site}--{org}.aem.live/tools/reviewloop/icon.svg` | `fullsize-dialog` |

**`reviewloop` and `reviewloop-types` sheets:** point at your worker and describe your review types. See [Configuration](#configuration).

Save the config and reload EW. Open a page, then **Extensions › ReviewLoop**.

The screens run in your browser. They talk only to Adobe's APIs (with your own sign-in) and to the worker URL you configure.

### Option B: try the demo copy (evaluation only)

To try it on a test site before hosting it, point the rows at the demo copy instead. It is served from the author's demo site, can change without notice and receives the IMS token of whoever opens it, so don't use it with real authors or content.

| title | path | icon | experience |
| --- | --- | --- | --- |
| ReviewLoop | `https://main--ew-shareready--vipult2022.aem.page/tools/reviewloop/panel.html` | `https://main--ew-shareready--vipult2022.aem.page/tools/reviewloop/icon.svg` | `inline` |
| Request review | `https://main--ew-shareready--vipult2022.aem.page/tools/reviewloop/request.html` | `https://main--ew-shareready--vipult2022.aem.page/tools/reviewloop/icon.svg` | `fullsize-dialog` |
| Publish (reviewed) | `https://main--ew-shareready--vipult2022.aem.page/tools/reviewloop/publish.html` | `https://main--ew-shareready--vipult2022.aem.page/tools/reviewloop/icon.svg` | `fullsize-dialog` |

The first row goes in the `library` sheet, the other two in the `prepare` sheet.

## Set up Jira

1. **Create a project.** Any Jira Cloud project works; a Kanban (team-managed or company-managed) software project is the simplest. The demo uses project **NWB** ("Northwind Web").
2. **Give it four statuses**, one per ReviewLoop state. Columns can be called anything; what matters is the **status** each column maps to.

   | ReviewLoop state | Default status name | Demo board (built-in statuses) |
   | --- | --- | --- |
   | In review | `In review` | `In Progress` |
   | Changes requested | `Changes requested` | `Open` |
   | Approved | `Approved` | `Resolved` |
   | Done | `Done` | `Done` |

   If your statuses have other names, set the `JIRA_STATUS_*` variables on the worker. The workflow must allow moving between them (team-managed boards allow any move by default).
3. **Pick the account ReviewLoop acts as.** Issues are created, commented on and moved as this account. Use a shared or bot account in production, so reviews don't depend on one person. It needs permission to browse, create, edit, comment on, assign and transition issues in the project.
4. **Create an API token** for that account at https://id.atlassian.com/manage-profile/security/api-tokens. Keep it for the worker step; never put it in the site config or the browser.
5. **Invite your reviewers** to the project. The `assignee` in `reviewloop-types` is matched against their Jira display name or email.

## Set up the worker

The worker is a small Cloudflare Worker (`tools/reviewloop/worker/`) that holds the Jira token and checks every caller's Adobe sign-in. The free plan is plenty.

### 1. Get the code and sign in to Cloudflare

```sh
git clone https://github.com/vipult2022/ew-shareready.git
cd ew-shareready/tools/reviewloop/worker
npx -y wrangler login
```

### 2. Edit `wrangler.toml`

| Variable | Required | Example | Meaning |
| --- | --- | --- | --- |
| `ALLOWED_ORGS` | Yes | `my-org` or `my-org/my-site` | Comma-separated orgs or sites the worker reviews for. |
| `JIRA_BASE_URL` | Yes | `https://my-team.atlassian.net` | Your Jira Cloud site. |
| `JIRA_PROJECT` | Yes | `WEB` | The project key reviews go to. |
| `JIRA_ISSUE_TYPE` | No | `Task` (default) | Issue type for new reviews. |
| `JIRA_STATUS_REVIEW` | No | `In review` (default) | Status for "in review". |
| `JIRA_STATUS_CHANGES` | No | `Changes requested` (default) | Status for "changes requested". |
| `JIRA_STATUS_APPROVED` | No | `Approved` (default) | Status for "approved". |
| `JIRA_STATUS_DONE` | No | `Done` (default) | Status after publishing. |
| `ALLOWED_ORIGINS` | No | `https://da.live,https://*.da.live` | Browser origins that may call the worker. Default: `https://da.live`, `https://*.da.live`, `https://*.aem.page`, `https://*.aem.live`, `http://localhost:3000`. |

### 3. Add the secrets and deploy

```sh
npx wrangler secret put JIRA_EMAIL       # the Atlassian account the token belongs to
npx wrangler secret put JIRA_API_TOKEN   # the API token from Set up Jira
npx wrangler deploy
```

Wrangler prints the worker URL, for example `https://reviewloop.{your-subdomain}.workers.dev`. Check it:

```sh
curl https://reviewloop.{your-subdomain}.workers.dev/status
# {"ok":true,"name":"reviewloop","jira":{"site":"https://my-team.atlassian.net","project":"WEB","projectName":"Website"}}
```

If a status name doesn't exist in the project, `/status` lists it under `jira.missingStatuses`, along with the statuses that do exist.

### 4. Connect it to your site

Put the worker URL in the `worker-url` row of the `reviewloop` sheet (see below), save, and reload EW.

## Configuration

Two sheets in the site config (`https://da.live/config#/{org}/{site}/`). Jira itself (site, project, token, statuses) is configured only on the worker.

**`reviewloop` sheet** (columns `key`, `value`):

| key | value | Default | Meaning |
| --- | --- | --- | --- |
| `worker-url` | `https://reviewloop.{your-subdomain}.workers.dev` | none | Your worker. Required. |
| `docs-url` | `https://wiki.example.com/reviewloop` | none | Where the "How to set up the worker" link goes (https only). Without it the link is hidden. |
| `due-days` | `2` | `2` | Working days until a review is due, when a type doesn't set its own. |
| `require-approval` | `true` or `false` | `false` | `true` disables **Publish anyway** in Publish (reviewed). |

**`reviewloop-types` sheet** (one row per review type):

| type | assignee | checklist | due-days |
| --- | --- | --- | --- |
| Legal | Jane Doe | Rates, dates and claims are accurate; Required disclaimers are present | 2 |
| Brand | brand.team@example.com | Tone of voice; Imagery and alt text | 2 |
| Copy | | Spelling and grammar; Headings and links | 1 |

- `assignee` is a Jira display name or email. Leave it empty to leave the issue unassigned.
- `checklist` items are separated by `;` or new lines.
- Without this sheet, ReviewLoop offers Legal, Brand and Copy with no assignee.

When testing on `localhost`, add `?worker-url=…` to a dialog or panel URL to override the sheet. Elsewhere the URL is ignored: the screens send the author's IMS token to the worker, so a link must not choose it.

## Security

- **The Jira token stays on the server.** `JIRA_EMAIL` and `JIRA_API_TOKEN` live only in Cloudflare's encrypted secrets. The browser never sees them.
- **Every request is tied to an author.** The panel and dialogs send the author's Adobe IMS token, the same one EW uses. The worker checks it by reading the page through the Document Authoring API (`HEAD admin.da.live/source/{org}/{site}{path}.html`, or the newer AEM source API). If the author can't read the page, the worker refuses the request. The token is used only for that check and to show the author's name in Jira; the worker keeps a SHA-256 hash of it for five minutes to cache the result and rate-limit.
- **Only your sites.** `ALLOWED_ORGS` limits the worker to your orgs or sites. Page URLs (preview, live, edit) are built by the worker from the org, site and path, never taken from the browser.
- **One page, one issue.** Each issue is found by a label derived from a hash of `{org}/{site}{path}`, and every write checks that the issue belongs to the page in the request. Callers can't comment on or move other issues.
- **Only EW origins.** Browsers can call the worker only from `ALLOWED_ORIGINS`.
- **Bounded requests.** JSON only, at most 200 KB, Jira documents at most 32 KB, and 60 requests a minute per author.
- **Publishing uses the author's own rights.** Publish (reviewed) calls the AEM Admin API with the author's token. The worker can't publish anything.

## How it works

```mermaid
flowchart LR
  author(["Author in Experience Workspace"])
  reviewer(["Reviewer in Jira"])
  subgraph browser["In the browser (no secrets)"]
    panel["ReviewLoop panel"]
    request["Request review"]
    publish["Publish (reviewed)"]
  end
  subgraph adobe["Adobe"]
    da["Document Authoring<br/>draft source"]
    admin["AEM Admin API<br/>preview + publish"]
    live["Live site<br/>aem.live"]
  end
  worker["ReviewLoop worker<br/>Cloudflare, holds Jira token"]
  jira["Jira Cloud<br/>REST API v3"]

  author --> panel & request & publish
  panel & request & publish -- "read draft (IMS token)" --> da
  request & publish -- "preview / publish (IMS token)" --> admin
  panel & request & publish -- "IMS token" --> worker
  worker -- "can this token read the page?" --> da
  worker -- "live page" --> live
  worker -- "issues, comments, transitions, property" --> jira
  reviewer --> jira
```

### What "changed" means

1. **Draft:** the saved source of the page, read from `admin.da.live/source/{org}/{site}{path}.html` with the author's token. This is what the author just typed, without waiting for a preview.
2. **Live:** the worker fetches the published page (`{path}` on `aem.live`, cache-busted) and returns its `<main>` and `<head>`. Metadata such as Title, Description and Image is compared with the live `<head>` tags.
3. **Units:** both versions are split into comparable units (headings, paragraphs, list items, images, links, block cells, metadata rows), each with a location such as *Hero › heading* or *Metadata › Description*.
4. **Diff:** units are matched and compared word by word, giving the change cards and Jira tables with removed words struck through.

### Rounds

```mermaid
stateDiagram-v2
  [*] --> InReview: Request review (round 1)
  InReview --> ChangesRequested: reviewer
  ChangesRequested --> InReview: Send back for review (round N+1, only the delta)
  InReview --> Approved: reviewer approves, or closes the issue
  Approved --> Done: Publish (reviewed)
  Approved --> InReview: edited after approval, sent back
```

When a review is created or resubmitted, ReviewLoop stores a **snapshot** of the page's units in a Jira issue property called `reviewloop`, with the round number, review type and requester. The next round is diffed against that snapshot, so the reviewer sees only what changed since they last looked, and Publish (reviewed) can tell whether the draft still matches what was approved. The approval time comes from the issue's changelog.

### Worker API

| Route | Token | What it does |
| --- | --- | --- |
| `GET /status` | No | Jira site and project, and any missing statuses. |
| `POST /page` | Yes | The live page's `<main>` and `<head>` (`liveOnly`), or preview and live. |
| `POST /review/get` | Yes | The page's latest review: state, round, assignee, due date, comments, snapshot, approval. |
| `POST /review/create` | Yes | New issue with the changes since live. `409` if an open review exists. |
| `POST /review/resubmit` | Yes | Comment with the changes since the last round; back to "in review"; next round. |
| `POST /review/published` | Yes | Comment with the live URL, **Live page** link, issue to Done. |

### Files

| Path | What it is |
| --- | --- |
| `panel.html`, `panel.js` | Extensions panel: status, comments, changes since the last round, send back |
| `request.html`, `request.js` | Prepare dialog: changes since live, review type, send to Jira |
| `publish.html`, `publish.js` | Prepare dialog: approval check, publish, close the issue |
| `reviewloop.css`, `icon.svg` | Styles and icon shared by all three screens |
| `lib/session.js` | Starts a screen: DA SDK context and token, or the demo |
| `lib/config.js` | Reads the `reviewloop` and `reviewloop-types` sheets |
| `lib/page.js` | Reads the draft, re-previews, publishes, compares versions |
| `lib/blocks.js` | Splits a page into comparable units |
| `lib/diff.js` | Matches units and diffs them word by word |
| `lib/adf.js` | Builds Jira descriptions and comments (Atlassian Document Format) |
| `lib/comments.js` | Finds the text a reviewer quotes in the draft |
| `lib/requests.js` | Builds the create and resubmit payloads |
| `lib/api.js` | Worker client (reads retry once) and the demo API |
| `lib/view.js`, `lib/dom.js` | Status chips, change cards and DOM helpers |
| `demo/` | Northwind Bank sample versions for `?demo=1` |
| `worker/` | The Cloudflare Worker (`src/index.js` routes, `src/jira.js` Jira, `src/http.js` auth and CORS) |
| `test/` | Unit tests for the diff, ADF, client and worker |

## Limits

- **EW's own Publish button can't be blocked.** An extension can add menu items but can't disable EW's native **Publish**. `require-approval` only applies to Publish (reviewed). To *enforce* review, give authors the AEM `author` role (preview, no publish) in the site's access config, and let only approvers or a publishing service publish.
- **Images are matched by alt text against live.** The live page serves images from a media URL that differs from the draft's, so a swapped image with the *same* alt text isn't flagged against live. It is flagged against the review snapshot.
- **Comments in Jira, not in EW.** Authors read and act on comments in the panel; replies to the reviewer go in the **Send back** note or in Jira.
- **One open review per page.** A new review for a page starts once its last one is Done.
- **Jira Cloud only.** Jira Data Center isn't tested.
- **Assignee by name.** If the `assignee` doesn't match exactly one Jira user, the issue is created unassigned and the dialog says so.

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| ReviewLoop isn't in the Extensions menu, or the dialogs aren't in the **⋯** menu | Check the `library` and `prepare` rows, save the config and reload EW. |
| "ReviewLoop needs its worker" | Add `worker-url` to the `reviewloop` sheet. |
| "Could not reach the ReviewLoop worker" | Check `curl {worker-url}/status`. Reads retry once automatically; press **↻** to try again. |
| "The worker is not set up yet" | Set `ALLOWED_ORGS`, `JIRA_BASE_URL`, `JIRA_PROJECT` and both secrets, then deploy again. |
| "No transition to “In review”" | That status doesn't exist on the board or can't be reached. Check `jira.missingStatuses` in `/status` and set `JIRA_STATUS_*`. |
| "No Jira user called …" | Fix the `assignee` in `reviewloop-types`, or invite the reviewer to the project. |
| "NWB-1 is already open for this page" (409) | Use **Send back for review** in the panel, or finish the open review first. |
| "… may not call this worker" (403) | Add your editor's origin to `ALLOWED_ORIGINS`. |
| "This worker does not review pages from …" (403) | Add the org or site to `ALLOWED_ORGS` and deploy again. |
| "Your session expired" (401) | Reload EW to get a fresh sign-in. |
| Panel doesn't show an edit yet | EW saves a moment after you type. Wait a few seconds or press **↻**. |
| "The reviewer's preview link may show an older version" | Re-previewing failed. Preview the page from EW, then the link is current. |
| A new version of the extension isn't loading | Hard-refresh EW. After a push, code sync can take a minute. |
| Odd behaviour in the panel or dialogs | Turn off browser extensions that modify pages or headers (for example Grammarly) and reload. |

## Development

```sh
npm install
node --test tools/reviewloop/test/*.test.js   # diff, ADF, client and worker tests
npx eslint tools/reviewloop          # ESLint (airbnb)
npx -y @adobe/aem-cli up             # serves the repo on localhost:3000
```

- **Locally:** open http://localhost:3000/tools/reviewloop/panel.html?demo=1, `request.html?demo=1` and `publish.html?demo=1`.
- **Inside EW:** add `?ref=local` to the EW URL to load the extension from `localhost:3000`.
- **Run the worker locally:** `cd tools/reviewloop/worker && npx wrangler dev` (put the secrets in `.dev.vars`), then open the screen from `localhost:3000` (`aem up`) and add `?worker-url=http://localhost:8787`.

## Marketplace listing

| Field | Value |
| --- | --- |
| Title | ReviewLoop for Jira |
| Description | Send only what changed on a page to Jira for legal, brand or copy review. See the reviewer's status and comments next to the page, resubmit only the delta, and publish once it's approved. |
| Type | Plugin |
| Category | Extension |
| Status | Early Access |
| Owner | vipult2022 |
| Doc Url | https://github.com/vipult2022/ew-shareready/tree/main/tools/reviewloop#readme |
| Try Url | https://main--ew-shareready--vipult2022.aem.page/tools/reviewloop/panel.html?demo=1 |
| Logo | https://main--ew-shareready--vipult2022.aem.page/tools/reviewloop/icon.svg |

## License

[Apache License 2.0](../../LICENSE). Northwind Bank is a fictional brand used for the demo content.
