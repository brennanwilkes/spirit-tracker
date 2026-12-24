# MCP server + account storage: feasibility

**Date:** 2026-12-23. **Status:** research done, nothing built.
**The build follows `docs/mcp-plan.md`**, which overrides this file where they differ: account sign-in with a consent page (no access
keys), Free plan only, D1 before the tools.
**Covers:** an MCP server (tools that Claude and other AI apps can call) for bottle search, shortlist and settings, and
whether the account data in `~/spirit-tracker-api` should move from KV to D1.

Tags: **measured** (run today), **docs** (Cloudflare / Claude documentation read today), **inferred** (reasoned, not tested).

## Verdict

| Question | Answer |
|---|---|
| Is an MCP feasible? | **Yes**, as a `/mcp` route in the existing worker, on the Free plan. Search already exists as `/v1/`. |
| Bulk shortlist edits? | **Already supported.** `POST /u/<id>/favourites` (also `score`, `sampled`) takes any number of bottles and costs one KV write. |
| Is the shortlist too big for KV? | **No.** The largest public list is 756 bottles in 7 KB. The KV limit is 25 MB per value. |
| Move to D1? | **Yes, for favourites, scores and tasted marks, before the MCP can write.** The reason is lost edits, not size. |
| What is tight? | **CPU**: 10 ms per request. Matching that list to the market needs a new, smaller lookup file. |

Order: read-only MCP, then D1, then MCP writes.

## 1. What the worker does today

- Each user has five KV values: `details` (settings and email rules), `favourites`, `sampled`, `score`, `stores`.
- Every edit reads the whole value, changes it and writes it all back (`src/index.ts` `handleAccountPost`).
- The site sends one request per tap: each star, score or tasted mark is one KV write.
- Settings are saved by `PUT details`, which replaces everything, including all email rules.

Largest public shortlist (**measured**): 756 favourites (740 different bottles after links), 719 scores, 263 tasted, 6 stores; 18.5 KB in
all. Merging an edit into 756 entries takes about 0.1 ms, and into 10,000 entries 1.7 ms (dev machine).

## 2. KV or D1

Free plan limits (**docs**):

| | KV | D1 |
|---|---|---|
| Writes per day, whole account | 1,000 | 100,000 rows |
| Reads per day | 100,000 | 5,000,000 rows |
| Same item | 1 write per second | no such limit |
| After a write | other locations can see the old value for 60 s or more | one database, transactions |
| Undo | none | restore to any minute of the last 7 days |

**The problem that matters: lost edits.** An edit starts from the copy KV returns, which can be a minute old. Claude's
calls and your phone probably reach different Cloudflare locations (**inferred**). So: the MCP adds 40 bottles, you star
one on your phone within the minute, the phone's request starts from the old list, and the 40 are gone. The same can
happen between two devices today, but bulk edits make each loss much larger.

**The daily limit.** 1,000 writes are shared by every user, plus logins through Google / GitHub and email links. One
evening of scoring a few hundred bottles uses a large share. Bulk edits are not the problem; single taps are.

Where each one is cheaper:

| Action | KV | D1 |
|---|---|---|
| One star or score | 1 of 1,000 | 1 of 100,000 |
| 500 bottles in one call | 1 of 1,000 | 500 of 100,000 |
| Load a 756-bottle list | 3 reads (3 requests) | ~800 of 5,000,000 rows (1 request) |

**Proposed table** (one row per bottle; no other index, because each index entry is another counted write):

```sql
CREATE TABLE user_bottles (
  user_id    TEXT NOT NULL,
  sku        TEXT NOT NULL,
  favourite  INTEGER NOT NULL DEFAULT 0,
  sampled    INTEGER NOT NULL DEFAULT 0,
  score      REAL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, sku)
) WITHOUT ROWID;
```

- A bulk edit is one statement over a JSON array (`json_each`), so it also stays inside the 50-queries-per-request limit.
- Logins, settings, stores and one-time tokens stay in KV: small and rarely written.
- Existing URLs and response shapes stay the same, because installed apps keep old code for a while. Add one combined
  "whole shortlist" read, which replaces three requests per page load.
- Move each user on first access: copy their KV values and a "moved" marker in one transaction. The KV copy stays as a
  backup, but it does not receive later edits, so going back to KV means exporting D1 first.

**Alternatives.** *Workers Paid* ($5 a month minimum) lifts the write and CPU limits with no code, but does not fix lost
edits. *A Durable Object per user* fixes them too, but is harder to query across users. *Staying on KV* is acceptable
only for a read-only MCP.

## 3. The MCP

### Tools

| Tool | Does | Needs |
|---|---|---|
| `search_bottles` | Words, type, store, city, price, size, rarity, new / dropped / restocked since | `/v1/products`, exists |
| `get_bottle` | One bottle: every store, price, link; price history on request | exists, plus the history file |
| `list_stores` | Stores, cities, your saved stores | exists |
| `get_shortlist` | Your bottles with score, tasted, best price, where in stock; filters and paging | new lookup file |
| `find_opportunities` | Shortlist and market: price drops, back in stock, only store left, new and rare | new lookup file |
| `plan_order` | One store and a budget: what else there is worth adding, ranked | new lookup file |
| `match_bottles` | Turns a pasted list of names into bottles, several candidates each | search, in bulk |
| `update_shortlist` | Up to 500 changes in one call: add, remove, score, tasted | D1 |
| `undo_last_change` | Reverses the last bulk change | D1, small change log |
| `get_settings` / `update_settings` | Saved stores, email rules, one rule at a time | new partial update |

Real numbers for that 756-bottle shortlist (**measured**, today's files):

- 599 bottles are in stock somewhere. 145 have a price drop in the last 7 days and 25 came back in stock.
- Most in stock per store: KWM 205, BSW 179, The Crown Cellars 155, Borderline 113, CLB 111. That is what `plan_order` uses.

`plan_order` limits: we hold no shipping costs, free-shipping thresholds or basket access. It can produce a list with
links and a pre-tax total, not place an order. Shipping rules would be a hand-kept list for the stores you use.

Ranking should reuse the site's own `computeScore` (score, tasted bonus, price penalty) so the two never disagree.

### CPU, the tight part

The Free plan stops a request at 10 ms if it goes over consistently. Dev machine, first run (**measured**):

| Work | ms |
|---|---|
| Parse the whisky lookup (1.25 MB) | 5.6 |
| Match 756 bottles to it | 3.1 |
| Parse one slim file for all types, in stock and sold out (1.2 MB) | 5.7 |
| Match 756 bottles to all 12,620 rows | 4.0 |
| Read the same slim data as binary | about 0.1 |

So the current files would use about 9 ms for whisky alone, before login checks. With a **binary slim file** (skus, store,
price, drop and restock dates, no search text) the whole market costs about 4 ms. `tools/build_public_api.mjs` can write it at deploy.
Cloudflare's CPUs may differ, so the first step is a test route whose CPU time you read on the dashboard.

Other details:
- 73 of the 756 favourites are stored under an old sku. Every tool must translate through `aliases`, as `canon_keys.js`
  does on the site, and clear the old keys on write.
- 4 of the 756 are in no public file, so report them as "not currently listed", never drop them.
- The official MCP library's CPU cost is not measured. The worker has no runtime dependencies today; if the library is
  too heavy, the few protocol messages we need can be handled by hand.

### Signing in

| Way | For | Effort |
|---|---|---|
| **Access key** made in Settings, pasted once into Claude | you and a few friends | small |
| **Sign-in page** (OAuth) through your existing login | the public | medium |

Claude's custom connectors accept a key in the `Authorization` header on every plan, including Free (**docs**), and so does
Claude Code. Start with keys: store only a hash, make each one read-only or read-write, and let it be cancelled. Do not reuse the
site's 30-day login token, which cannot be cancelled. ChatGPT's rules were not established.

OAuth later: Claude can identify itself by a published document instead of registering on each connection, which avoids
extra KV writes. Cloudflare publishes a library for the server side.

### Safety

- Bottle names come from store websites, so they are untrusted text shown to an AI that can also edit your list. Tools
  return them as plain data, and the write tools touch only the caller's own list.
- Removing more than about 20 bottles returns a preview first and needs a second call to confirm.
- No tool changes the email address or password, deletes the account, or makes a shortlist public.
- Settings edits change one rule at a time. Today's full replace could wipe every email rule by leaving one field out.

## 4. Plan

| Step | Content | Size |
|---|---|---|
| 0 | Read KV writes per day and worker CPU on the personal dashboard; deploy a CPU test route | tiny |
| 1 | Binary slim file; `/mcp` with the read-only tools; access keys | medium |
| 2 | D1 table, move on first access, combined shortlist read; the site switches to it | medium |
| 3 | `update_shortlist`, undo, `match_bottles`, settings edits | small to medium |
| 4 | Only if others want it: OAuth, shipping rules for `plan_order` | medium |

Step 2 is worth doing even without an MCP. Step 1 is useful even if nothing else follows.

**Stop or rethink if:** the test route is regularly over 10 ms on Cloudflare (then Workers Paid, or run the MCP on your own
computer, where there is no CPU limit and it calls the same API).

## 5. Not verified

- Actual KV writes per day and real CPU times: they are on the personal account's dashboard, which was not reachable.
- CPU on Cloudflare, for every figure in the table above.
- That Claude's calls and a phone hit different Cloudflare locations.
- That D1 counts one row per write for a `WITHOUT ROWID` table: check `meta.rows_written` in step 2.

## Sources

- [KV limits](https://developers.cloudflare.com/kv/platform/limits/), [how KV works](https://developers.cloudflare.com/kv/concepts/how-kv-works/)
- [D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/), [D1 limits](https://developers.cloudflare.com/d1/platform/limits/), [Time Travel](https://developers.cloudflare.com/d1/reference/time-travel/)
- [Workers limits](https://developers.cloudflare.com/workers/platform/limits/), [MCP on Workers](https://developers.cloudflare.com/agents/model-context-protocol/guides/remote-mcp-server/)
- [Claude connector sign-in](https://claude.com/docs/connectors/building/authentication), [custom connectors by plan](https://support.claude.com/en/articles/11175166)
