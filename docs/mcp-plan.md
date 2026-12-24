# MCP server + D1: build plan

**Written:** 2026-12-23. **Position (2026-12-24):** phase 0 passed and is cleaned up. Phase 1 is live (API commit `a22b365`): all 8 accounts'
lists are in D1 and matched KV exactly on 2026-12-24; its site files are pushed. Phase 2 is live (API commit `92584b0`, reading tools
only). First real connection (Claude Code) and all seven tools checked
on live data 2026-12-24. Owner wants one screen only: the site's `#/connect` page now asks nothing. Phase 3 (editing) switched on
the same day. A real edit + undo and an alert rule create / change / off / delete passed live. Left: the worker's CPU figures,
a first connection from claude.ai.

**Background and evidence:** `docs/mcp-feasibility.md`. Code lives in two repos: `spirit-tracker` (site, data build) and
`spirit-tracker-api` (workers).

**Owner decisions (2026-12-23)**
- For a few friends, but done properly: each person signs in with their Spirit Tracker account and approves on a consent page.
- Cloudflare **Free plan only**. If something does not fit, it gets smaller or is dropped.
- Personal Cloudflare account only. The owner runs every `wrangler` command and every deploy.

## 0. Build progress (2026-12-24)

| Piece | Files | State |
|---|---|---|
| `market.bin` | site repo: `tools/lib/market_bin.mjs`, `tools/build_public_api.mjs` | built from real data (3.06 MB) and self-checked against the product files |
| Phase 0 test worker | API repo: `cpu-test/` | **PASSED on Cloudflare 2026-12-24:** 1,020 of 1,020 calls answered; CPU P50 1 ms, P90 7 ms, P99 14 ms, slowest 21 ms, 4 of 106 logged calls over 10 ms. The rate limiter works on Free but counts loosely (once 12 of 12 passed a limit of 5) |
| Phase 1 D1 | API: `migrations/0001_user_bottles.sql`, `src/bottles.ts`, `src/index.ts`, `src/oauth.ts`, `src/types.ts`, `src/storage.ts`; site: `viz/app/cloud.js`, `shortlist_page.js`, `item_page.js` | `scripts/check_bottles_store.mjs` and `scripts/check_api_bottles.mjs` pass; site pages seen at iPhone width with a stand-in API |
| Phase 1 rollout scripts | API: `scripts/lib_remote.mjs`, `check_bottles.mjs`, `bottles_to_kv.mjs`, `bottles_from_kv.mjs` | syntax-checked only (they need the real account) |
| Phase 2 worker | API: `src/mcp/` (`index`, `context`, `protocol`, `market`, `products`, `bottles_view`, `rules`, `pages`, `tools_read`), `src/ticket.ts`, `POST /connect/ticket` in `src/index.ts`, `wrangler.mcp.jsonc`, `deploy.yml` | `scripts/check_mcp.mjs <site-dir>` passes; a real Claude connection is untested |
| Phase 3 tools | API: `src/mcp/tools_write.ts`, `Market.closest` | `scripts/check_mcp.mjs` passes. Offered only when `WRITE_TOOLS` is `"on"` in `wrangler.mcp.jsonc` |
| Phase 2 site | `viz/app/connect_page.js`, `viz/app/connect_page/{pending,mcp,connected_apps}.js`, route in `main.js`, `goAfterLogin` in `auth_page.js`, "Connected apps" in `settings_page.js`, `getConnectTicket` in `cloud.js` | connect, login and return, list and Disconnect seen at iPhone width with a stand-in API |

Measured: 7 KV writes per connection, 2 per renewal. The worker is 83 KB compressed.

**Independent review (2026-12-24)** found no way to connect a person to the wrong account remotely. Fixed, each with a test unless noted:
- Returning to the new worker after a rollback hid edits made in between: `scripts/bottles_from_kv.mjs` (the script itself needs the real account, untested).
- Two edits of one bottle at the same moment could lose one: only the fields asked for are written, and undo checks and writes in one statement.
- One account could use up the day's D1 writes: 5,000 bottles per request, 10,000 per person per day, site and MCP together.
- A disconnected app could keep working while KV caught up: `disconnected_app` in D1, checked on every tool call and renewal.
- The connect page could name one account and link another after a switch in a second tab (no test).
- One address could use up everyone's daily sign-ins: 30 per address per day (no test).
- One unreadable shortlist could stop all alert emails (no test).

Known and left: reconnecting an app keeps the older connection until it is disconnected in Settings, because replacing it would also sign out the person's other
devices. The alert email run makes one D1 query per person with a shortlist rule (three on first use) and Free allows 50 per request (*docs*), so it needs
a change before about 45 such people.

**Deploy steps (owner)**
1. Phase 0 (DONE 2026-12-24): deploy `cpu-test/`, run `cpu-test/run.mjs`, read the CPU figures (§3), delete the worker. Do not commit `cpu-test/`.
2. Phase 1 (API DONE 2026-12-24, site files left): back up, `wrangler d1 create spirit-tracker-db`, paste the id into `wrangler.toml` and `wrangler.mcp.jsonc`, apply the migration, give the CI token D1
   edit rights, push the API repo, run `scripts/check_bottles.mjs`. Only then push the site changes that use `/bottles`.
3. Phase 2, if phase 0 passed: push `market.bin` (site) and wait for a deploy; create `OAUTH_KV`, paste its id, set the `CONNECT_SECRET` repo secret, push the API
   repo; then push the site's connect pages.
4. Phase 3: `WRITE_TOOLS` to `"on"`, push. People who connected before then must reconnect.

**Changes from the plan below:** clients are asked for all scopes at once (each a box the person can untick); a tool the person did not allow answers with
plain text; `match_bottles` needs only `read`; no stored copies of client documents (saves KV writes); `change_log.before` holds the state before and after.

**Local set-up:** staged site data in the scratchpad (`site/`, `dbst/`), rebuilt with `node tools/build_public_api.mjs <scratch>/site <scratch>/dbst/db`. The
phase 0 `wrangler dev` started by this build may still be running on port 8791 (stopping it by command is not allowed here).

**Tags:** *measured* = prototype on the dev machine with real data; *docs* = read in official documentation; *assumed* = checked in the phase named.

---

## 1. Shape

```
Claude ──► spirit-tracker-mcp (new worker)            spirit.codexwilkes.com (site)
             /mcp            tools                       #/connect   "Continue as you@…"
             /authorize      consent page ──────────►       │
             /connected      return point  ◄────────────────┘  one-minute ticket
             /oauth/token    tokens                          ▲
                │                                            │ POST /connect/ticket
                ├── D1  shortlists, change log  ◄──── spirit-tracker-api (existing worker)
                ├── KV  settings, stores (shared)
                ├── KV  OAUTH_KV (new, tokens only)
                └── market.bin (site file, rebuilt each deploy)
```

| Choice | Why |
|---|---|
| **Second worker, same repo** (`src/mcp/`, `wrangler.mcp.toml`) | The existing worker is also the scrape clock and the email sender. An MCP bug or a large library must not stop those. Shared code (validation, storage) is imported by both. |
| **Cloudflare's `workers-oauth-provider` 1.5** | It handles consent forgery, token rotation, revoking and Claude's client identity. No dependencies. We should not write this ourselves. |
| **The site is the login** | Friends sign in where they already do: password, Google or GitHub. No new Google / GitHub setup, and no password is typed on a new address. |
| **Only published-document clients (CIMD), no open registration** | Claude and Claude Code support it (*docs*). Open registration would let anyone write to our KV without signing in. |
| **D1 before the tools** | The shortlist tools would otherwise be written twice. |

Address people paste into Claude: `https://spirit-tracker-mcp.brennan-a53.workers.dev/mcp`. Claude Free allows one custom connector (*docs*).

---

## 2. Free plan budget

| Limit | Allowance | Use here |
|---|---|---|
| CPU | 10 ms per request | the main constraint, see below |
| Requests | 100,000 / day, both workers together | a few hundred per active person |
| KV writes | **1,000 / day, whole account** | about 8 per new connection, then about 2 per person per day (*assumed*, counted in phase 2) |
| D1 | 100,000 rows written, 5,000,000 read / day | 1 per changed bottle; ~800 read per full shortlist |
| D1 queries | 50 per request; one batch counts as one | at most 3 calls per tool |
| Outside fetches | 50 per request | 1 for `market.bin` + at most 20 for product details |

**CPU**, *measured* with a real 756-bottle shortlist and all 12,620 products:

| Work | First run | Warm |
|---|---|---|
| Today's JSON files: load and match | 9.7 ms | about 7.5 ms |
| `market.bin`: match the whole shortlist | 2 to 5 ms | 1.3 ms |
| `market.bin`: prepare text search | 1.3 ms | 0.6 ms |
| One search | 0.6 to 6 ms | 0.5 to 1 ms |
| 50 name searches | 26 ms | 24 ms, so `match_bottles` takes 10 names per call |

Not measured yet: the cost of the MCP and OAuth code itself, and all of this on Cloudflare. That is phase 0.

---

## 3. Phase 0: prove the CPU fits (gate)

1. Done 2026-12-23, from the owner's personal dashboard (`spirit-tracker-api`):

   | Figure | Reading |
   |---|---|
   | KV writes, December to date | 200, so about 9 a day of the 1,000 allowed |
   | KV reads, December to date | 8,040 |
   | Requests, all workers, that day | 227 of 100,000 |
   | CPU, longer window (3,560 calls, mostly API testing) | median 0.5 ms, P90 9.2 ms, P99 33 ms |
   | CPU, last 24 h (570 calls) | P99 43 ms |
   | Failed calls | 0 in both windows |

   So occasional calls well over 10 ms were not stopped. Cloudflare allows rare overruns but does not promise how many.
2. Build a throwaway worker with no account data: `market.bin` from a fixed URL, one tool that matches a fixed list of 756 skus,
   one search tool, and the OAuth library's token check with a made-up token.
3. Use a small hand-written MCP handler (`initialize`, `server/discover`, `tools/list`, `tools/call`, `ping`): less code to load, and
   one dependency fewer. Switch to `@modelcontextprotocol/server` only if real clients have trouble with it.
4. Owner deploys. We send about 200 calls, some after idle gaps, and the owner reads the CPU figures.
5. Add a rate-limit binding, to confirm that it works on Free (the docs do not say).

**Pass:** no "exceeded CPU" errors, and P90 at or below 10 ms (today's API is at 9.2 ms). A P99 limit of 8 ms, as first written here,
is stricter than what already runs without errors. If it fails, stop: the fallback is an MCP that runs on each person's computer and calls the API. That needs no CPU from us.

---

## 4. Phase 1: shortlists to D1

Worth shipping by itself: it ends lost edits and the 1,000-a-day limit on stars and scores.

### 4.1 Tables (`migrations/0001_user_bottles.sql`)

```sql
CREATE TABLE user_bottles (
  user_id    TEXT NOT NULL,
  sku        TEXT NOT NULL,
  favourite  INTEGER NOT NULL DEFAULT 0 CHECK (favourite IN (0, 1)),
  sampled    INTEGER NOT NULL DEFAULT 0 CHECK (sampled IN (0, 1)),
  score      REAL,                      -- NULL = not scored; 0 is a real score
  updated_at INTEGER NOT NULL,          -- ms
  PRIMARY KEY (user_id, sku)
) WITHOUT ROWID;

CREATE TABLE user_state (               -- a row here = this user's KV lists were copied
  user_id     TEXT PRIMARY KEY,
  imported_at INTEGER NOT NULL
) WITHOUT ROWID;

CREATE TABLE change_log (               -- for undo; the last 20 per user are kept
  user_id    TEXT NOT NULL,
  changed_at INTEGER NOT NULL,
  change_id  TEXT NOT NULL,
  source     TEXT NOT NULL,             -- 'mcp'
  summary    TEXT NOT NULL,
  rows       INTEGER NOT NULL,
  before     TEXT NOT NULL,             -- JSON: each touched bottle's previous values
  undone_at  INTEGER,
  PRIMARY KEY (user_id, changed_at, change_id)
) WITHOUT ROWID;

CREATE TABLE daily_count (
  day  TEXT NOT NULL,
  name TEXT NOT NULL,
  n    INTEGER NOT NULL,
  PRIMARY KEY (day, name)
) WITHOUT ROWID;
```

No extra indexes: every index entry is another counted write, and every query starts from `user_id`. Scores are `REAL` because the API has
always accepted any number. Site-made edits are not logged for undo.

### 4.2 Code (`src/bottles.ts`, used by both workers)

- `applyChanges(userId, changes, at)`: one upsert over `json_each(?)`, so 500 bottles are one statement. It skips rows that
  would not change, and deletes rows left with no star, no tasted mark and no score. (`INSERT … SELECT … ON CONFLICT`
  needs a `WHERE true` in SQLite, or it does not parse.)
- `readBottles(userId)`: the whole list, one query.
- `ensureImported(userId)`: runs before every read or write. If there is no `user_state` row, it reads the three KV values and
  inserts them **and** the marker in one batch, with each insert conditional on the marker still being absent. Two requests
  at once therefore cannot import twice or bring back a bottle that was just removed.

### 4.3 Changes to `spirit-tracker-api`

| Where | Change |
|---|---|
| `GET` / `POST` / `PUT /u/<id>/favourites`, `sampled`, `score` | Same URLs and shapes, now on D1. Installed apps keep old code for a while. |
| `GET /u/<id>/bottles` (new) | All three lists in one request. Same public / private rule. |
| Email pack | **Shortlist rules must read D1**, importing users who were never opened. If this is missed, shortlist alerts stop without an error. |
| Sign-up, Google / GitHub first login | Write the `user_state` row instead of three empty KV values. |
| Error handling | Map D1's "exceeded … daily" errors to 429, so the site still shows its "saving is limited" message. |
| `deploy.yml` | The API token needs D1 permission (*assumed* missing). |

Site: `shortlist_page.js` and `item_page.js` read `/bottles` (three requests become one), and the limit message stops naming Key/Value.
Deploy the API first; the site follows on the next data build.

### 4.4 Rollout

1. Owner: back up with `scripts/kv_dump_user.sh`, for each user.
2. Owner: check the account with `wrangler whoami`, create the database, run the migration. `wrangler.toml` needs the D1 binding: I
   cannot read that file, so I will hand over the lines to paste.
3. Deploy at a quiet time. KV can serve a copy up to a minute old, so an edit made during the switch could be missed.
4. Run `scripts/check_bottles.mjs` (new): for each user, D1 must equal KV, except for later edits.
5. KV lists stay untouched for 30 days. Going back means running `scripts/bottles_to_kv.mjs` (new) first, because KV does not receive
   later edits.

**Done when:** all users match; two devices editing at once lose nothing; a shortlist alert email has arrived; the D1 dashboard shows one row
written per star (this confirms the counting assumption).

---

## 5. Phase 2: market file, sign-in, read-only tools

### 5.1 `market.bin` (`tools/build_public_api.mjs`)

One file for all types, in stock and sold out: 3.06 MB with names (*measured*).

- A JSON header (version, build time, stores, column positions), then plain number columns.
- Per product: type, stock, rarity, first seen, display name, and its position in the existing product files, so full details use the
  current byte-range reader.
- Per offer: store, price, size, drop day, restock or sold-out day.
- Every sku and alias as a sorted hash with its product. A list entry is found without splitting any text. The build picks a hash seed
  with no collisions, and fails if it finds none.
- Search text comes from the same `buildSearchText` the site uses.

The worker keeps it for 5 minutes, as it does today's lookup files. A build test compares it with the JSON files for every sku. `/v1/` keeps
its own files for now.

### 5.2 Sign-in and consent

1. Claude calls `/mcp` without a token, gets a 401, and finds the sign-in address from it.
2. **Consent page** (`/authorize`, on the MCP worker): the app's name and verified domain, where access is sent, and three tick boxes:

   | Scope | Text on the page | Default |
   |---|---|---|
   | `read` | See your shortlist, scores, saved stores and alert rules | always on |
   | `shortlist` | Add, remove and score bottles | ticked if asked for |
   | `settings` | Change saved stores and alert rules | ticked if asked for |

   A warning shows when access goes to an app on the person's own computer (Claude Code).
3. Allow → the site's new `#/connect` page: "Continue as **you@…**" or the normal login. It always needs a tap.
4. The site calls `POST /connect/ticket` with the person's session. The API returns a ticket: signed, valid 60 seconds, bound to this
   sign-in attempt.
5. Back on the worker (`/connected`), the library checks that it is the same browser, we check the ticket, and Claude gets its tokens.

Details that matter:
- The ticket is signed with a **new secret** (`CONNECT_SECRET`). Sharing `JWT_SECRET` would let the MCP worker create site logins.
- A link made by someone else fails at step 5, because the attempt is tied to the browser that started it.
- Google / GitHub login leaves the page, and today always returns to `#/`. `goAfterLogin` must return to `#/connect` when a connection is
  pending (kept in `sessionStorage`, dropped after 10 minutes).
- Only accounts with a verified email can connect.
- Access tokens last **24 hours**, not the default 1: each renewal costs about 2 KV writes. Refresh tokens last 30 days and slide with
  use, like the site's login.
- Everything a client sends (name, links) is escaped on the page.
- `wrangler.mcp.toml` needs the `global_fetch_strictly_public` flag for the client documents (*docs*).

**Connected apps** in Settings: each app, when it was connected, what it may do, and a Disconnect button. It takes effect at once: D1
records it, because KV is slow to update everywhere.

### 5.3 Read-only tools

Lists return at most 25 bottles and a total, with a short summary first. Prices are pre-tax, and results carry the data's time.

| Tool | Input | Notes |
|---|---|---|
| `search_bottles` | words, type, stock, stores / "my stores", region, city, price, size, rarity, new / dropped / restocked since, sort, page | Marks bottles already on your shortlist |
| `get_bottle` | sku, `history` yes / no | Every store with price and link |
| `list_stores` | region, city | Marks your saved stores |
| `get_shortlist` | filters as search, plus scored, tasted, minimum score; sort | Ranking uses the site's `computeScore`. Bottles in no current file are returned as "not listed now", never dropped |
| `find_opportunities` | days (7), stores, types, "shortlist only" or "whole market" | Groups: price drops, back in stock, only one store left, new and rare |
| `plan_order` | store, budget, bottles already chosen | What else that store has from your shortlist, ranked, with links and pre-tax total. No shipping costs or checkout |
| `get_settings` | – | Saved stores and alert rules in words. No email address |

`computeScore` lives in the site's code. Copy it to the worker, with a test that both give equal results.

**Done when:** claude.ai on a phone and Claude Code both connect, for a password account and a Google account; wrong browser, expired ticket and Deny are refused
cleanly; CPU still passes the phase 0 test; KV writes per connection are counted and written here.

---

## 6. Phase 3: tools that change things

| Tool | Input | Rules |
|---|---|---|
| `match_bottles` | up to 10 lines of text | Up to 3 candidates each, with size and price. Never picks by itself when unsure |
| `update_shortlist` | up to 500 changes: sku with any of `on_shortlist`, `tasted`, `score` (0 to 100, or null) | One write call. Reports changed, unchanged and unknown skus |
| `undo_change` | change id (default: the last one) | Restores only bottles not edited since, and lists the ones it skipped |
| `set_my_stores` | add / remove store ids | |
| `set_alert_rule` | one rule: create, change, switch on / off, delete | Never replaces the whole set. Same validation as the site |

- **Old skus:** a bottle can be stored under a sku that is no longer its main one (73 of the 756 are). Each change is written to the main sku and clears the group's old
  ones, as `canon_keys.js` does.
- **Preview:** removing more than 20 bottles returns a preview and a confirm code. The code is tied to that exact list and lasts 10 minutes.
- **Settings stay in KV**, so an edit on the site within the same minute can still be lost. This is acceptable for rarely changed settings; move them later if it ever happens.
- **Never offered:** changing email or password, deleting the account, making a shortlist public, sending email.
- **Store names are untrusted text.** Results return them as data fields, and the tool descriptions tell the model not to follow instructions in them.

**Done when:** a 300-bottle import, its undo, and a phone edit in between all end correctly; an app with only `read` is refused every change.

---

## 7. Limits and abuse

| What | Limit | How |
|---|---|---|
| Tool calls per person | 60 / minute (search 2 units, planning 3) | Rate-limit binding. Approximate, per Cloudflare location (*docs*) |
| Bottles changed per person, site and MCP together | 10,000 / day, 5,000 per request (500 per tool call) | Exact: `daily_count` in D1 |
| Sign-in attempts per address | 5 / minute, 30 / day | Rate-limit binding; `daily_count` |
| Sign-in attempts, everyone | 100 / day | Exact: `daily_count` in D1, checked **before** the library writes to KV |

The last one matters. Opening the consent page writes to KV before anyone signs in, and the 1,000 daily writes are shared with sign-up and login. Without a cap, a
stranger could block logins for the day. **The existing `/oauth/google/start` and `/oauth/github/start` have this gap today**; give them the same limits in phase 1.

Over a limit, a tool returns "try again in a minute" as normal text, so the model explains it instead of retrying.

---

## 8. Tests

- `scripts/check_bottles_store.mjs`: changes, import, undo and old skus against a local SQLite database.
- `scripts/check_mcp.mjs`: each tool against a local data build, compared with a plain filter over the full files (as `check_public_api.mjs` does).
- `tools/build_public_api.mjs`: fails the deploy if `market.bin` disagrees with the JSON files.
- Sign-in: scripted runs of the refusal cases in 5.2, against `wrangler dev`.
- By hand: the real connection from a phone.

## 9. Order and who does what

| Phase | Built in code | Owner |
|---|---|---|
| 0 | test worker | dashboard figures, deploy, read CPU |
| 1 | D1 code, API and site changes, scripts | backup, create database, migration, paste binding, deploy |
| 2 | market file, MCP worker, consent, `#/connect`, connected apps | create `OAUTH_KV`, add `CONNECT_SECRET` to both workers, deploy |
| 3 | changing tools, undo | deploy, invite friends |
| Docs | README, `CLAUDE.md`, a short "Connect Claude" help text in Settings | – |

In `deploy.yml` the MCP worker deploys **last**, so its failure cannot block the main worker or its secrets.

**Later, only if wanted:** hand-kept shipping rules for `plan_order`; notes on bottles; more than one list; other AI apps (their sign-in rules are not checked);
moving `/v1/` to `market.bin`.

## 10. Open risks

| Risk | Checked in | If it fails |
|---|---|---|
| CPU over 10 ms too often on Cloudflare | phase 0 | an MCP on each person's computer |
| Rate-limit binding not on Free | phase 0 | count in D1 |
| D1 counts more rows than expected | phase 1 | still about 50 times the KV allowance at 2 per edit |
| Claude's in-app browser loses the sign-in cookie | phase 2 | start the connection from claude.ai on the web |
| `workers.dev` address blocked somewhere | phase 2 | no fix without moving DNS, which the owner has ruled out |

## Sources

[OAuth library](https://github.com/cloudflare/workers-oauth-provider) ·
[Claude connector sign-in](https://claude.com/docs/connectors/building/authentication) ·
[custom connectors by plan](https://support.claude.com/en/articles/11175166) ·
[MCP on Workers](https://developers.cloudflare.com/agents/model-context-protocol/apis/handler-api/) ·
[rate limiting](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/) ·
[D1 limits](https://developers.cloudflare.com/d1/platform/limits/) ·
[KV pricing](https://developers.cloudflare.com/kv/platform/pricing/) ·
[Workers limits](https://developers.cloudflare.com/workers/platform/limits/)
