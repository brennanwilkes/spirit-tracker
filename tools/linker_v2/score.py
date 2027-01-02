"""Linker v2 in the scrape: which group does each new listing belong to?

python score.py <work> <cleaned index.json> <model folder> <out.json> [threads]

Scores everything twice, the second time with every new listing placed in its likely group (provisional()).
Writes {"anchors": [sku judged], "links": [{from, to, score, rule?}], "near": [...]}. Every anchor gets at most one group: its best one, when the
score is at least the bar, or at least RULE_BAR when a vintage on one side fits an age on the other. tools/auto_link_classify.mjs writes the links.
"""

import collections
import json
import sys
import time

import numpy as np

import core
import data
import reader

RULE_BAR = 0.6
NEAR = 0.5
PROVISIONAL = 0.5


class Judge:
    """Scores every (new listing, candidate group) row for one way of grouping the catalog. Keeps the first-stage scores and the title reader's answers."""

    def __init__(self, D, model, threads):
        self.D, self.threads, self.reader = D, threads, f"{model}/reader"
        trees = {k: core.Trees(dict(np.load(f"{model}/{k}.npz"))) for k in ("rank", "first", "final")}
        self.first = trees["rank"].predict(D.X[:, : D.n_live]), trees["first"].predict(D.X)
        self.final, self.words, self.read = trees["final"], json.load(open(f"{model}/words.json")), {}

    def rows(self, L):
        """-> rows and their final scores"""
        D = self.D
        R = core.Rows(L, D.I, D.J, D.X, D.embed, *self.first)
        key = {r: (R.a[r], frozenset(L.mates(R.a[r], L.canon[R.b[r]]))) for r in np.flatnonzero(R.to_read)}
        todo = np.array([r for r, k in key.items() if k not in self.read], int)
        if len(todo):
            t = time.time()
            logits = reader.score(self.reader, L, R, todo, self.threads)
            self.read.update((key[r], logits[r]) for r in todo)
            print(f"[linker-v2] title reader: {len(todo)} pairs in {time.time() - t:.0f}s")
        logits = np.full(R.n, np.nan)
        for r, k in key.items():
            logits[r] = self.read[k]
        E = core.Evidence(L, R)
        use = np.flatnonzero(R.use)
        learned = [np.zeros((R.n, k)) for k in (4, 6, 6)]
        for x, v in zip(learned, E.encode(self.words, use)):
            x[use] = v
        p = np.zeros(R.n)
        p[use] = self.final.predict(E.matrix(learned, logits)[use])
        return R, p


def best_rows(D, L, R, p, ignored):
    """anchor -> its best row, leaving out groups with a listing it was ruled out for"""
    out_of = {(a, L.canon[j]) for a, j in ignored}
    best = {}
    for r in np.argsort(-p, kind="stable"):
        if R.use[r] and R.a[r] not in best and (R.a[r], L.canon[R.b[r]]) not in out_of:
            best[R.a[r]] = r
    return best


def provisional(D, R, p, best, ignored):
    """Group names with every new listing placed in its likely group. Several stores often add one new bottle in the same run; as long as nothing links
    the copies, each looks like a rival product to the others and none reaches the bar. In the training data copies are always grouped."""
    canon = list(D.L.canon)
    members = collections.defaultdict(set)
    for k, c in enumerate(canon):
        members[c].add(k)
    new = {canon[a] for a in D.anchors["anchors"]}
    apart = collections.defaultdict(set)
    for a, j in ignored:
        apart[a].add(j)
        apart[j].add(a)
    for a, r in sorted(best.items(), key=lambda x: -p[x[1]]):
        x, y = canon[a], canon[R.b[r]]
        if p[r] < PROVISIONAL or x == y or any(apart[m] & members[y] for m in members[x]):
            continue
        if x not in new:  # the older group keeps its name
            x, y = y, x
        for m in members[x]:
            canon[m] = y
        members[y] |= members.pop(x)
    return canon


def main():
    work, index, model, out = sys.argv[1:5]
    threads = int(sys.argv[5]) if len(sys.argv) > 5 else 4
    bar = json.load(open(f"{model}/meta.json"))["bar"]
    D = data.Work(work, index, model)
    new = set(D.anchors["anchors"])
    asked = set(D.anchors.get("asked", D.anchors["anchors"]))  # the fast lane asks about a few listings; the others are there to judge them by
    judged = [D.texts[i]["sku"] for i in D.anchors["anchors"] if i in asked]
    links, near = [], []
    if D.pairs:
        ignored = {(q["i"], q["j"]) for q in D.pairs if q.get("l") == "i"}
        J = Judge(D, model, threads)
        R, p = J.rows(D.L)
        L = D.listings(provisional(D, R, p, best_rows(D, D.L, R, p, ignored), ignored))
        R, p = J.rows(L)
        seen = collections.defaultdict(lambda: "9999")
        titles = collections.defaultdict(list)
        for r in D.rows:
            seen[r["sku"]] = min(seen[r["sku"]], (r.get("firstSeenAt") or "9999")[:4])
            titles[r["sku"]].append(r["name"])
        for a, r in best_rows(D, L, R, p, ignored).items():
            if a not in asked:
                continue
            sku, mates = D.texts[a]["sku"], L.mates(a, L.canon[R.b[r]])
            to = R.b[r] if R.b[r] not in new else next((m for m in mates if m not in new), R.b[r])
            rec = {"from": sku, "to": D.texts[to]["sku"], "score": round(float(p[r]), 4)}
            if p[r] < bar and p[r] >= RULE_BAR:
                if core.vintage_fits(titles[sku], [t for m in mates for t in titles[D.texts[m]["sku"]]], int(seen[sku])):
                    rec["rule"] = "vintage"
            if p[r] >= bar or "rule" in rec:
                links.append(rec)
            elif p[r] >= NEAR:
                near.append(rec)
    json.dump({"anchors": judged, "links": links, "near": near}, open(out, "w"))
    print(f"[linker-v2] {len(judged)} listings judged, {len(links)} to link, {len(near)} close")


if __name__ == "__main__":
    main()
