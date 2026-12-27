# Linker v2

Decides, for every new listing that nothing links yet, which existing product it is. It compares the listing with **all its candidate products at once**
instead of scoring one pair at a time. Runs in every scrape (`scripts/run_daily.sh`), no agent and no network involved.

## In the scrape

`run.sh <data worktree> <empty work folder> <out.json>`:

1. `clean_titles.py`: junk, split words and typos, with the catalog's own vocabulary. For the linker only; the site keeps the store's title.
2. `pairs.mjs`: anchors = listings first seen in the last 25 days that no link touches; up to 65 candidates each (shared words + embedding neighbours),
   with the live ranker's pair features (`tools/linker_ml/featurize.mjs`).
3. `score.py`: two first-stage tree models, then one row per candidate **product** with all the evidence (`core.py`), the title reader (`reader.py`, a
   MiniLM of ~91 MB) and the final tree model. It runs twice: the first scores (0.5 and up) place every new listing in its likely product, the second
   scores decide. Otherwise unlinked copies of one new bottle (a release that several stores list on the same day, a store launch) look like rival
   products to each other and stay under the bar.
4. `tools/auto_link_classify.mjs --v2 <out.json>` writes links at 0.95 or more (`source: "linker-v2"`), never joining groups an ignore keeps apart. The
   old ranker then only joins listings that already have links. If v2 fails, `run_daily.sh` warns and the old ranker does everything.

One rule on top: at 0.60 or more, a listing that states only a vintage and a product that states only an age are linked when vintage + age is a
plausible bottling year (`"rule": "vintage"`).

The model is Release `linker-v2-<VERSION>`, file `linker_v2.tar.gz`, restored by `cron_tracker.yaml`. Tree models are plain arrays (`.npz`), so no
library version can break them.

## Retraining

One heavy step at a time. `<snap>` = a folder like the data worktree (`data/`, `viz/data/index.json` with cleaned titles, `viz/data/gbt_model.json`).

```bash
export DATA_WORKTREE=<snap>
node pairs.mjs texts <work>                                   # every listing as if it had just arrived
python encode.py <work> ../linker_ml/out/model_ft full solo
node pairs.mjs pairs <work> 0 4 & ... 3 4                     # 4 parts at once
python encode.py <work> ../linker_ml/out/model_ft extra
python retrain.py first  <work> <snap>/viz/data/index.json <model>   # then: folds, read, report, final, reader
```

- `folds` trains the five out-of-fold title readers (the slow part). `READERS=<path>_f` reuses existing ones when the labels changed little.
- `report` prints the fair test. Do not ship when it is worse than the numbers of the current model.
- `<model>/dictionary.json` (word, canonical spelling, role, how strongly it separates products) is hand-checked data, not a training result: copy it from
  the current model. It does not have to keep up with new brands: without any table the Nov-Dec 2026 replay links 230 of 271 matches instead of 232.
- Ship: code on main, Release `linker-v2-<new VERSION>`, bump `VERSION`.

`core.py` is the single source of every feature, for training and for the scrape. Change it only together with a retrain.
