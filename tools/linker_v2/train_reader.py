"""Training the title reader. Titles are damaged the way stores damage them (short forms, typos, cut-off endings), at the same rate for matches and
non-matches, so that messiness is never itself a clue. A bigger model's out-of-fold scores can serve as a teacher (half the loss)."""

import os
import random
import re
import time

import numpy as np

import core

BASE = "cross-encoder/ms-marco-MiniLM-L-6-v2"
BATCH = 32
SHORT_FORMS = [("planteray", "plantation"), ("that boutique-y whisky company", "tbwc"), ("gordon & macphail", "g&m"), ("old malt cask", "omc"), ("signatory vintage", "signatory"), ("signatory", "sv"), ("johnnie walker", "jw"), ("bottled in bond", "bib"), ("cask strength", "cs"), ("douglas laing", "dl"), ("la maison du whisky", "lmdw"), ("spirits of french lick", "sofl"), ("year old", "yo"), ("year old", "yr"), ("single malt scotch whisky", ""), ("single malt", ""), ("strictly limited", "str ltd"), ("small batch", "sb")]


def damage(t, other, match):
    """Words that tell two different bottles apart are never removed."""
    if random.random() > 0.4:
        return t
    for a, b in random.sample(SHORT_FORMS, len(SHORT_FORMS)):
        if random.random() < 0.5:
            if a in t:
                t = t.replace(a, b)
            elif b and re.search(r"\b" + re.escape(b) + r"\b", t):
                t = re.sub(r"\b" + re.escape(b) + r"\b", a, t)
    w = t.split()
    r = random.random()
    if r < 0.3 and len(w) > 3:
        ok = [i for i, x in enumerate(w) if i > 0 and (match or x in other)]
        for i in sorted(random.sample(ok, min(len(ok), random.randint(1, 2))), reverse=True):
            del w[i]
        t = " ".join(w)
    elif r < 0.5 and len(t) > 34 and (match or t[30:] in other):
        t = t[: random.randint(26, 34)]
    elif r < 0.8 and w:
        i = random.randrange(len(w))
        x = w[i]
        if len(x) > 4 and not re.search(r"\d", x):
            j = random.randrange(1, len(x) - 1)
            w[i] = x[:j] + (x[j + 1 :] if random.random() < 0.5 else x[j + 1] + x[j] + x[j + 2 :])
            t = " ".join(w)
    return t


class TrainText(core.ReaderText):
    """The same text as in the scrape, with parts left out at random."""

    def _some(self, f):
        return self._facts(f[0] if random.random() >= 0.25 else None, f[1] if random.random() >= 0.25 else None)

    def pair(self, a, g, match):
        B = self.group(a, g)
        r = self.info[a]
        t = damage(self.title[a], B, match)
        more = [x for x in r["n"] if x != self.own[a]][:2] if random.random() >= 0.4 else []
        url = r["u"] if random.random() < 0.7 else []
        return " ; ".join([t] + more) + (" | url " + " ".join(url) if url else "") + self._some(r["anchor"]), B

    def group(self, a, g):
        M = self.L.mates(a, g)
        P = list(dict(p for m in M for p in self.sets[m]).items())
        A = [w for _, w in self.sets[a]]
        if random.random() < 0.3:
            P = random.sample(P, max(1, len(P) // 2))
        P.sort(key=lambda p: -max(len(p[1] & w) / max(1, len(p[1] | w)) for w in A))
        o = [x[:90] for x, _ in P[:3] + sorted(P[3:], key=lambda p: -len(p[0]))[:2]]
        random.shuffle(o)
        med = lambda v: sorted(v)[len(v) // 2] if v else None
        info = [self.info[m] for m in M]
        t = " ; ".join(o) + self._some((med([i["group"][0] for i in info if i["group"][0]]), med([i["group"][1] for i in info if i["group"][1]])))
        price = [i["p"] for i in info if i["p"]]
        if self.info[a]["p"] and price and random.random() >= 0.2:
            t += f" | price {np.exp(self.info[a]['p'] - med(price)):.1f}x"
        return t + f" | {len(M)} listings"


def train(L, R, y, keep, out, seed=0, teacher=None, threads=10, epochs=2, base=BASE, log=print):
    """y, keep: per row of R. teacher: logit per row or NaN. Saves progress next to out every 50 steps and continues from it."""
    import torch
    from transformers import AutoModelForSequenceClassification, AutoTokenizer

    torch.set_num_threads(threads)
    torch.manual_seed(seed)
    text = TrainText(L)
    # every match, and only the look-alikes the first stage cannot already dismiss
    rows = np.flatnonzero(keep & ((y == 1) | ((R.rank < 4) & (R.p_rank >= 0.01))))
    size = np.array([len(text.title[a]) + len(text.title[b]) for a, b in zip(R.a, R.b)])
    T = AutoTokenizer.from_pretrained(base)
    M = AutoModelForSequenceClassification.from_pretrained(base, num_labels=1, ignore_mismatched_sizes=True)
    M.train()
    total = epochs * (len(rows) // BATCH)
    opt = torch.optim.AdamW(M.parameters(), lr=3e-5, weight_decay=0.01)
    sched = torch.optim.lr_scheduler.LambdaLR(opt, lambda s: min((s + 1) / (0.06 * total), max(0.02, (total - s) / (0.94 * total))))
    plan = []
    for e in range(epochs):
        rng = np.random.default_rng((seed, e))
        q = rng.permutation(rows)
        chunks = [c[np.argsort(size[c], kind="stable")] for c in np.array_split(q, max(1, len(q) // (BATCH * 40)))]
        b = [c[z : z + BATCH] for c in chunks for z in range(0, len(c), BATCH)]
        plan += [b[k] for k in rng.permutation(len(b))]
    save, start = out.rstrip("/") + ".progress.pt", 0
    sig = (base, len(rows), len(plan), seed, teacher is not None)
    if os.path.exists(save):
        c = torch.load(save, weights_only=False)
        if c["sig"] != sig:
            raise ValueError(f"{save} belongs to another run")
        M.load_state_dict(c["m"])
        opt.load_state_dict(c["o"])
        sched.load_state_dict(c["s"])
        start = c["step"]
        log(f"continuing at step {start}")
    log(f"{len(rows)} rows, {int(y[rows].sum())} matches, {len(plan)} steps")
    t0, run, bce = time.time(), 0.0, torch.nn.functional.binary_cross_entropy_with_logits
    for step in range(start, len(plan)):
        ix = plan[step]
        random.seed(f"{seed}/{step}")
        torch.manual_seed(seed * 1000003 + step)
        p = [text.pair(R.a[r], L.canon[R.b[r]], int(y[r])) for r in ix]
        x = T([a for a, _ in p], [b for _, b in p], padding=True, truncation=True, max_length=text.MAX_TOKENS, return_tensors="pt")
        with torch.autocast("cpu", dtype=torch.bfloat16):
            lo = M(**x).logits[:, 0].float()
        loss = bce(lo, torch.tensor(y[ix], dtype=torch.float32), pos_weight=torch.tensor(2.0))
        if teacher is not None:
            t = torch.tensor(teacher[ix], dtype=torch.float32)
            k = torch.isfinite(t)
            if k.any():
                loss = 0.5 * loss + 0.5 * bce(lo[k], torch.sigmoid(t[k]))
        loss.backward()
        torch.nn.utils.clip_grad_norm_(M.parameters(), 1.0)
        opt.step()
        sched.step()
        opt.zero_grad()
        run += float(loss.detach())
        if (step + 1) % 200 == 0:
            log(f" {step + 1}/{len(plan)} loss {run / 200:.4f} {time.time() - t0:.0f}s")
            run = 0.0
        if (step + 1) % 50 == 0:
            torch.save({"sig": sig, "m": M.state_dict(), "o": opt.state_dict(), "s": sched.state_dict(), "step": step + 1}, save + ".tmp")
            os.replace(save + ".tmp", save)
    M.save_pretrained(out)
    T.save_pretrained(out)
    if os.path.exists(save):
        os.remove(save)
