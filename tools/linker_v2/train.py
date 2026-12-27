"""Linker v2 trainer: first-stage models, word tables and the final stage. Everything is judged out of fold: a listing is scored by models that never
saw its group, and the word tables behind a training row never saw that row's group either. The steps are in retrain.py.
"""

import re
from concurrent.futures import ProcessPoolExecutor

import numpy as np
from sklearn.ensemble import HistGradientBoostingClassifier

import core

FOLDS = 5


def fold_of(name):
    h = 0x811C9DC5
    for c in str(name):
        h ^= ord(c) & 0xFF
        h = (h * 0x01000193) & 0xFFFFFFFF
    return (h % 1000) // 200


# ---------------------------------------------------------------- first stage: one pair at a time


def first_model(seed=0):
    return HistGradientBoostingClassifier(max_iter=600, max_leaf_nodes=24, max_depth=5, learning_rate=0.06, l2_regularization=1.0, min_samples_leaf=40, random_state=seed)


def first_rows(label, d, e, no_train):
    """hard pairs always, one easy pair in five at five times the weight; never a noTrain pair"""
    hard = (label != "u") | ((d >= 0) & (d < 8)) | ((e >= 0) & (e < 8))
    keep = (hard | (np.random.default_rng(0).random(len(label)) < 0.2)) & (no_train == 0)
    return keep, np.where(hard, 1.0, 5.0)


def first_full(X, y, keep, w):
    return core.Trees.from_sklearn([first_model().fit(X[keep], y[keep], sample_weight=w[keep])])


# ---------------------------------------------------------------- final stage


def final_models(Z, y, seeds):
    return [HistGradientBoostingClassifier(max_iter=350, max_leaf_nodes=16, learning_rate=0.05, l2_regularization=2.0, min_samples_leaf=40, random_state=s).fit(Z, y) for s in range(seeds)]


class Final:
    """E: core.Evidence of the replay; y, keep per row; canon folds of anchor and candidate."""

    def __init__(self, L, R, E, y, keep, logits):
        self.R, self.E, self.y, self.keep, self.logits = R, E, y, keep & R.use, logits
        self.fa = np.array([fold_of(L.canon[a]) for a in R.a])
        self.fb = np.array([fold_of(L.canon[b]) for b in R.b])

    def learned(self, train, test):
        """word-table features: training rows from tables that skip their own fold, test rows from tables of all training rows"""
        out = [np.zeros((self.R.n, k)) for k in (4, 6, 6)]
        parts = [(train & (self.fa != f) & (self.fb != f), np.flatnonzero(train & (self.fa == f))) for f in range(FOLDS)] + ([(train, test)] if len(test) else [])
        for t, rows in parts:
            if len(rows):
                for x, v in zip(out, self.E.encode(self.E.fit(t, self.y), rows)):
                    x[rows] = v
        return out

    def fold(self, k, seeds=3):
        train, test = self.keep & (self.fa != k) & (self.fb != k), np.flatnonzero((self.fa == k) & self.R.use)
        Z = self.E.matrix(self.learned(train, test), self.logits)
        s = np.mean([m.predict_proba(Z[test])[:, 1] for m in final_models(Z[train], self.y[train], seeds)], 0)
        return test, s

    def out_of_fold(self, workers=2, seeds=3):
        global _JOB
        _JOB = self
        s = np.zeros(self.R.n)
        with ProcessPoolExecutor(workers) as ex:
            for test, v in ex.map(_fold, [(k, seeds) for k in range(FOLDS)]):
                s[test] = v
        return s

    def full(self, seeds=3):
        """-> trees and word tables fitted on every row"""
        Z = self.E.matrix(self.learned(self.keep, np.zeros(0, int)), self.logits)
        return core.Trees.from_sklearn(final_models(Z[self.keep], self.y[self.keep], seeds)), self.E.fit(self.keep, self.y)


_JOB = None


def _fold(q):
    return _JOB.fold(*q)


# ---------------------------------------------------------------- fair test

BUNDLE = re.compile(r"\b(duo|trio|combo|bundle|gift\s*(set|pack|box|tin)|tasting\s*(set|kit)|sampler|advent|\d+\s*pk|\d+\s*pack|four pack|six pack|set\s+of|w/\s*glass(es)?|with\s+(\d+\s+)?glass(es)?|glasses)\b|\s\+\s|\b([2-9]|\d\d)\s*x\s*\d{2,4}\s*ml\b|\(case of \d+\)", re.I)


def fair_test(L, I, J, label, no_train):
    """drop: pairs a title-only linker cannot be judged on (noTrain groups, bundle <-> bottle policy links). mates: listings each anchor could be linked to."""
    bun = np.array([bool(BUNDLE.search(t["name"])) for t in L.texts])
    canon = np.array(L.canon, dtype=object)
    pair = lambda a, b: tuple(sorted((canon[a], canon[b])))
    nt = {pair(a, b) for a, b in zip(I[(no_train == 1) & (label != "p")], J[(no_train == 1) & (label != "p")])}
    drop = np.array([l != "p" and pair(a, b) in nt for a, b, l in zip(I, J, label)]) | ((label == "p") & ((no_train == 1) | (bun[I] != bun[J])))
    apart = set(zip(I[(no_train == 1) & (label == "p")], J[(no_train == 1) & (label == "p")]))
    mates = np.array([sum(1 for q in L.members[canon[k]] if q != k and bun[q] == bun[k] and (k, q) not in apart) if canon[k] else 0 for k in range(L.N)])
    return drop, mates


def picks(L, R, s, y, drop):
    """best group per anchor -> score and right / wrong per listing"""
    keep = np.bincount(R.inv, ~drop, R.n) > 0
    right = np.bincount(R.inv, ~drop & (y[R.inv] == 1), R.n) > 0
    score, ok = np.zeros(L.N), np.zeros(L.N, bool)
    for r in np.argsort(-s, kind="stable")[::-1]:
        if keep[r]:
            score[R.a[r]], ok[R.a[r]] = s[r], right[r]
    return score, ok


def report(name, score, ok, anchors, mates, bar=0.95):
    n = (mates[anchors] > 0).sum()
    s, c = score[anchors], ok[anchors] & (mates[anchors] > 0)
    o = np.argsort(-s)
    wrong, right = np.cumsum(~ok[anchors][o]), np.cumsum(c[o])
    at = {w: f"{100 * right[np.flatnonzero(wrong <= w)[-1]] / n:.1f}%" for w in (2, 5, 10, 25, 50, 100) if (wrong <= w).any()}
    hit = s >= bar
    print(f"{name:26s} of {n}: linked {100 * (hit & c).sum() / n:.1f}% wrong {(hit & ~ok[anchors]).sum()} | found with at most N wrong {at} | first choice right {100 * c.sum() / n:.1f}%", flush=True)
