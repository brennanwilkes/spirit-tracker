"""The hand-run retrain, one step at a time (README.md has the whole recipe). python retrain.py <step> <work> <cleaned index.json> <model folder>

first    both first-stage models: out-of-fold scores for the later steps, and the models fitted on everything
folds    the five out-of-fold title readers -> <work>/reader_f0..4 (about 45 minutes each; or point READERS at existing ones, "<path>_f")
read     their scores for every pair the final stage looks at
report   the fair test of the final stage, before anything is exported
final    the final stage and the word tables, fitted on everything
reader   the title reader that ships, trained on everything
READER_TEACHER = optional .npz {anchor sku, candidate sku, logit} with a bigger reader's out-of-fold scores. THREADS, WORKERS, SEEDS.
"""

import json
import os
import sys
import time

import numpy as np

import core
import data
import reader
import train
import train_reader

THREADS = int(os.environ.get("THREADS", "10"))
WORKERS = int(os.environ.get("WORKERS", "2"))
SEEDS = int(os.environ.get("SEEDS", "3"))
BAR = 0.95


class Job:
    def __init__(self, work, index, model):
        self.work, self.model = work, model
        os.makedirs(model, exist_ok=True)
        D = self.D = data.Work(work, index, model)
        if not D.anchors["training"]:
            raise ValueError("this work folder was made for a scrape; run pairs.mjs texts without --since")
        P = D.pairs
        self.label = np.array([p["l"] for p in P])
        self.no_train = np.array([p.get("nt", 0) for p in P])
        self.d, self.e = np.array([p["d"] for p in P]), np.array([p["e"] for p in P])
        self.y = (self.label == "p").astype(int)

    def path(self, n):
        return f"{self.work}/{n}"

    def rows(self):
        D = self.D
        self.R = core.Rows(D.L, D.I, D.J, D.X, D.embed, np.load(self.path("oof_rank.npy")), np.load(self.path("oof_first.npy")))
        self.ry, self.keep = self.y[self.R.top], self.no_train[self.R.top] == 0
        self.fa = np.array([train.fold_of(D.L.canon[a]) for a in self.R.a])
        self.fb = np.array([train.fold_of(D.L.canon[b]) for b in self.R.b])

    def first(self):
        D = self.D
        keep, w = train.first_rows(self.label, self.d, self.e, self.no_train)
        fold = np.array([train.fold_of(c) for c in D.L.canon])
        fi, fj = fold[D.I], fold[D.J]
        for name, X in (("rank", D.X[:, : D.n_live]), ("first", D.X)):
            p = np.zeros(len(X))
            for k in range(train.FOLDS):
                tr, te = keep & (fi != k) & (fj != k), fi == k
                p[te] = train.first_model().fit(X[tr], self.y[tr], sample_weight=w[tr]).predict_proba(X[te])[:, 1]
            np.save(self.path(f"oof_{name}.npy"), p)
            np.savez_compressed(f"{self.model}/{name}.npz", **train.first_full(X, self.y, keep, w).a)
            print(f"{name}: matches {p[self.y == 1].mean():.3f}, others {p[self.y == 0].mean():.4f}", flush=True)

    def teacher(self):
        f = os.environ.get("READER_TEACHER")
        if not f:
            return None
        z = np.load(f)
        s = dict(zip(zip(z["a"].tolist(), z["b"].tolist()), z["logit"].tolist()))
        T, L = self.D.texts, self.D.L
        out = np.full(self.R.n, np.nan)
        for r in range(self.R.n):
            a = T[self.R.a[r]]["sku"]
            v = [s[(a, T[m]["sku"])] for m in L.members[L.canon[self.R.b[r]]] if (a, T[m]["sku"]) in s]
            if v:
                out[r] = max(v)
        print(f"teacher covers {np.isfinite(out[self.R.rank < 8]).mean():.1%} of the pairs", flush=True)
        return out

    def folds(self):
        self.rows()
        for k in range(train.FOLDS):
            out = self.path(f"reader_f{k}")
            if not os.path.exists(f"{out}/config.json"):
                train_reader.train(self.D.L, self.R, self.ry, self.keep & (self.fa != k) & (self.fb != k), out, seed=k, teacher=self.teacher(), threads=THREADS)

    def reader(self):
        self.rows()
        train_reader.train(self.D.L, self.R, self.ry, self.keep, f"{self.model}/reader", seed=9, teacher=self.teacher(), threads=THREADS)

    def read(self):
        self.rows()
        prefix = os.environ.get("READERS", self.path("reader_f"))
        text, s = core.ReaderText(self.D.L), np.full(self.R.n, np.nan)
        for k in range(train.FOLDS):
            r, t = np.flatnonzero(self.R.to_read & (self.fa == k)), time.time()
            s[r] = reader.score(f"{prefix}{k}", self.D.L, self.R, r, THREADS, text=text, bf16=True)[r]
            print(f"part {k}: {len(r)} pairs, {len(r) / (time.time() - t):.0f} a second", flush=True)
        np.save(self.path("oof_reader.npy"), s)

    def stage(self):
        self.rows()
        return train.Final(self.D.L, self.R, core.Evidence(self.D.L, self.R), self.ry, self.keep, np.load(self.path("oof_reader.npy")))

    def report(self):
        s = self.stage().out_of_fold(WORKERS, SEEDS)
        np.save(self.path("oof_final.npy"), s)
        D = self.D
        drop, mates = train.fair_test(D.L, D.I, D.J, self.label, self.no_train)
        score, ok = train.picks(D.L, self.R, s, self.ry, drop)
        train.report("whole catalog", score, ok, np.unique(self.R.a), mates, BAR)

    def final(self):
        trees, words = self.stage().full(SEEDS)
        np.savez_compressed(f"{self.model}/final.npz", **trees.a)
        json.dump(words, open(f"{self.model}/words.json", "w"))
        json.dump({"bar": BAR, "listings": self.D.L.N, "trained": time.strftime("%Y-%m-%d")}, open(f"{self.model}/meta.json", "w"))


if __name__ == "__main__":
    step, work, index, model = sys.argv[1:5]
    if step not in ("first", "folds", "read", "report", "final", "reader"):
        sys.exit(__doc__)
    t = time.time()
    getattr(Job(work, index, model), step)()
    print(f"{step} done in {time.time() - t:.0f}s")
