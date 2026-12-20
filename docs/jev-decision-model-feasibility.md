# Feasibility — Jev (TypeSafe "System One") for audit decision-making

**Status: assessment only, 2026-09-23.** Companion to `docs/audit-runbook.md` +
`docs/audit-full-library-plan.md`. This is the read on whether TypeSafe AI's Jev — a
"System One" decision model — can do (part of) the job the frontier agent currently does
in stage 2 of the link audit. Vendor claims are marked; everything else is our problem
geometry.

## The two direct questions

**Is it free?** No. There is no published free tier (as of 2026-09-23). Pricing is
input-only and cheap: **$0.042 per 1M input tokens** ($42/billion), **output tokens
free**. `typesafe.ai/pricing` is a 404; the Models page is the only pricing artefact.

**Can I just API it?** Yes. Early-access waitlist was dropped 2026-09-20. `POST
https://api.typesafe.ai/v1/systemone` with `Authorization: Bearer`, or the SDKs
(`typesafe-sdk` Python, `@typesafe-ai/sdk` JS; key via `TYPESAFE_API_KEY`). Also
available through OpenRouter, Vercel AI Gateway (`typesafe-ai/jev`), Cloudflare AI
**Gateway** (`typesafe/jev` — not Workers AI, which does not carry it), LangChain
(`langchain-typesafe`), APIMaster. Weights are not released — no self-host.

## What Jev is (the part that matters)

Not a chat model and not an agent. You send a **state** (text, JSON object, or array) plus
a map of **typed questions**; it returns schema-guaranteed, type-safe answers with
**calibrated probabilities and a confidence score** — in ~70–500 ms. Three primitives:

- **Choice** — pick from ≤ 255 options (probability per option + confidence).
- **Score** — rate a state against an ordered rubric (continuous score + distribution).
- **Noul** — yes/no; the probability that a statement is true.

It never generates free text (so nothing to parse/validate, and the vendor says the output
schema cannot have a type error). Trained with RLCD, fitted for calibrated-decisions tasks.
Jev 1.13, text-only, English. Limits (dynamic, launch-day snapshot): 64k tokens per
request, 32k for the state plus the longest question, 250k tokens/s, 1,200 req/min.
**No per-account fine-tuning or LoRA** — you cannot train it on our policy; it must be
expressed in the question/instruction text each call.

## The cost question is closed; the capability question is open

At $0.042/MTok the whole precision pass is pocket change:

| surface | size | tokens* | cost @ $0.042/M |
|---|---|---|---|
| Pilot eval set (622 labelled pairs + calibration slices) | ~600 KB | ~350K | ~$0.015 |
| One ≥ 0.99 group-major batch (276 groups, ~381 KB) | ~380 KB | ~220K | ~$0.009 |
| All 9 remaining batches (~5,632 edges) | ~3.4 MB | ~2M | **~$0.08** |

*≈1.7 B/token for dense JSON (their account of the audit's own metric). Even re-scoring
every edge at worst case leaves the whole pass under a dollar. So feasibility is **not**
cost — it is whether a general System One model can apply `data/sku_link_policy.md` to a
dense row accurately enough, and that is only answerable with a pilot.

## Fit against our problem geometry

**Good fit — the ≥ 0.99 pass is pure precision classification.** This slice asks one
closed question per edge ("is this pair the same product under the policy?"), which is
shaped exactly like a Noul/Choice. It does NOT need recall/discovery (funnels, orphans,
want-links do) — those stay with the frontier agent + search primitive. The group
slicer already ships every member listing, every edge, and the 41-col features, which is
already the state an agent reads; it becomes the Jev `state` with no extra plumbing.
Rows are small (~1 KB), so the 32k state cap is a non-issue per group.

**Design incompatibility (the reason it is a router, not a replacement):**

1. **No `why`.** The narrative is a deliverable — it is what lets a human verify a
   proposal and what feeds the next policy row (`docs/audit-full-library-plan.md`
   definition of done). Jev returns probabilities only. The frontier agent must still
   author the `why` for anything that is not a pure confirm, and the coverage contract
   (`decisions.jsonl`) stays agent-owned.
2. **Same epistemic trap as `prob`, inside the band.** The measured finding that kills
   the GBT as a verdict — "prob does not rank wrongness inside a band" (correct links at
   0.0005/0.002, wrongest at 0.0006; wrong links surviving at 0.9904/0.995) — applies
   equally to any row-content classifier. The transitive-bridge and edition classes
   survive high scores because the evidence lives in url slugs and price ladders, not the
   row. Calibrated confidence helps here only if you *route* on it (escalate the band),
   never if you *decide* on it.
3. **Collides with stated strategy — unless used as a decision-band router.** "Classical
   tools cut the search space, they do not make the decisions." A Jev pass that confirms
   pairs only outside a confidence band and escalates everything in the middle is the
   classical tool *shrinking the search space* again, at negligible cost; a Jev pass that
   issues verdicts is a mechanical decision-maker, which the plan explicitly rejects.
4. **No fine-tuning → the policy file must survive as prompt text.** The policy is
   executed by embedding its rules in instructions every call (bundles link to the rarer
   item; 700≡750 tolerated; IB = separate; `pol` conflicts override prob; gamble/gift set
   = separate; etc.). Fidelity of a general model carrying that rubric at 0.99 confidence
   is the actual unknown.

## Proposed pilot (cheap enough to run this week)

1. Build a gold set from existing labels: the 0.95–0.99 pilot's 622 pair verdicts + the
   calibration slices (wrong/right known, classes known).
2. Send each pair's compact row + the policy rules as `state`, ask a **Noul**
   (`same_product`) and a **Choice** (`error_class`: bridge / edition-batch-abv /
   gift-bundle / size / independent-bottler / correct).
3. Measure against the frontier-agent verdicts: wrong-edge recall, agreement on
   obvious-correct edges, and — the operational number — **what fraction of pairs land in
   the uncertain band** (that is the token saving available; the middle band is what must
   still reach the agent).
4. If agreement on "obviously correct" is high (>~95%) and wrong-edge recall at an
   acceptable precision is meaningfully above the GBT's, wire it as **stage 1.7**: Jev
   confirms the no-op majority, everything else flows unchanged to the existing ≥ 0.99
   agent prompts. If not, the pass stays all-frontier and the day spent is recoverable.

## Bottom line

- Cost: **yes** — fraction of a dollar for the entire remaining precision pass; no free
  tier, but "free" is academic at this price.
- API: **yes** — REST + SDKs + gateways, no waitlist, minutes to a key.
- Fit: **probably for the confirm-the-majority role; not for verdicts or discovery.**
  The ≥ 0.99 slice is the one place it is natural. It returns calibrated probabilities,
  not rationale, so it belongs in front of the agent as a decision-band router, with the
  uncertain band and every non-confirm going to the existing runbook/agent. The pilot
  decides whether stage 1.7 is real — cost of the pilot strongly suggests just running it.

Sources (all 2026-09-15..23): TypeSafe launch post; `learnjev.com/faq`; TypeSafe /
LangChain docs; APIMaster, Beri, Refix and GenAIWiki write-ups; `evals.typesafe.ai`.
Pricing and limits are launch-day values and are described by TypeSafe as potentially
dynamic — re-check the Models page before budgeting.