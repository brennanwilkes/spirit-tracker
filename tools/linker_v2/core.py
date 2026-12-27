"""Linker v2: every feature of the final stage, in one place. The trainer and the scrape both import this file, so they cannot drift apart.

A new listing ("anchor") is compared with all its candidate GROUPS at once. One row = (anchor, candidate group). Rows come from the pairs that
pairs.mjs found (anchor, member of a group), scored by two first-stage tree models; the row keeps its best pair.

Pieces: Listings (what is known per listing), Rows (pairs -> group rows + first-stage scores), Evidence (all features; the word tables are fitted
on training rows and stored with the model), Trees (a stored tree model, predicted with numpy so that no pickle depends on a library version).
"""

import collections
import json
import re
import unicodedata
from urllib.parse import urlparse

import numpy as np
import scipy.sparse as sp

USE_LOGIT = -7.0  # a group whose best pair scores below this never reaches the final stage
READER_TOP = 12  # the title reader scores this many groups per anchor


def logit(p):
    p = np.clip(p, 1e-6, 1 - 1e-6)
    return np.log(p / (1 - p))


# ---------------------------------------------------------------- stored tree models


class Trees:
    """Binary HistGradientBoosting models (one per seed, probabilities averaged) as plain arrays."""

    F = ("feature", "threshold", "missing_left", "left", "right", "leaf", "value")

    def __init__(self, arrays):
        self.a = arrays

    @classmethod
    def from_sklearn(cls, models):
        cols = {k: [] for k in cls.F}
        root, model, base, n = [], [], [], 0
        for m, h in enumerate(models):
            base.append(float(np.ravel(h._baseline_prediction)[0]))
            for (tree,) in h._predictors:
                nd = tree.nodes
                if nd["is_categorical"].any():
                    raise ValueError("categorical splits are not supported")
                root.append(n)
                model.append(m)
                cols["feature"].append(nd["feature_idx"].astype(np.int32))
                cols["threshold"].append(nd["num_threshold"].astype(np.float64))
                cols["missing_left"].append(nd["missing_go_to_left"].astype(bool))
                cols["left"].append(nd["left"].astype(np.int32) + n)
                cols["right"].append(nd["right"].astype(np.int32) + n)
                cols["leaf"].append(nd["is_leaf"].astype(bool))
                cols["value"].append(nd["value"].astype(np.float64))
                n += len(nd)
        out = {k: np.concatenate(v) for k, v in cols.items()}
        return cls({**out, "root": np.array(root), "model": np.array(model), "base": np.array(base)})

    def predict(self, Z, chunk=20000):
        a = self.a
        n_models = len(a["base"])
        out = np.zeros(len(Z))
        for c in range(0, len(Z), chunk):
            z = np.asarray(Z[c : c + chunk], np.float64)
            r = np.arange(len(z))
            raw = np.tile(a["base"], (len(z), 1))
            for root, m in zip(a["root"], a["model"]):
                node = np.full(len(z), root)
                live = r
                while len(live):
                    nd = node[live]
                    live = live[~a["leaf"][nd]]
                    if not len(live):
                        break
                    nd = node[live]
                    x = z[live, a["feature"][nd]]
                    left = np.where(np.isnan(x), a["missing_left"][nd], x <= a["threshold"][nd])
                    node[live] = np.where(left, a["left"][nd], a["right"][nd])
                raw[:, m] += a["value"][node]
            out[c : c + chunk] = (1 / (1 + np.exp(-raw))).sum(1) / n_models
        return out


# ---------------------------------------------------------------- reading titles

STOP = set("the of and de du la le el a an in with by from & year years yr yrs yo y o old aged ml l cl abv alc vol bottle btl whisky whiskey whiskies".split())
SYN = {"whiskey": "whisky", "annv": "anniversary", "anniv": "anniversary", "ltd": "limited", "lmtd": "limited", "ed": "edition", "edn": "edition", "cs": "caskstrength", "sgl": "single", "str": "strength", "irsh": "irish", "wsky": "whisky"}


def title_words(t):
    """Title -> set of words; ages, vintages and other numbers are typed (age:12, vint:2013, num:3)."""
    t = unicodedata.normalize("NFKD", t.lower()).encode("ascii", "ignore").decode().replace("'", "")
    o = set()
    t = re.sub(r"\b\d+(\.\d+)?\s*(ml|cl|l|lt|ltr|litres?|liters?)\b", " ", t)
    t = re.sub(r"\b\d\d(\.\d+)?\s*(%|abv|proof)(\s*(abv|alc|vol))*", " #abv ", t)
    t = re.sub(r"cask\s+(strength|strenth)", "caskstrength", t)
    for m in re.finditer(r"\b(\d{1,2})\s*-?\s*(yo|yrs?|years?|y\.?o|y)\b", t):
        o.add("age:" + m[1])
    t = re.sub(r"\b(\d{1,2})\s*-?\s*(yo|yrs?|years?|y\.?o|y)\b", " ", t)
    for m in re.finditer(r"\b(19[4-9]\d|20[0-2]\d)\b", t):
        o.add("vint:" + m[1])
    t = re.sub(r"\b(19[4-9]\d|20[0-2]\d)\b", " ", t)
    for w in re.findall(r"#abv|[a-z0-9.]+", t):
        w = w.strip(".")
        w = SYN.get(w, w)
        if not w or w in STOP:
            continue
        o.add("num:" + w if re.fullmatch(r"[\d.]+", w) else w)
    return o


def size_ml(t):
    t = str(t or "")
    m = re.search(r"(\d+(?:\.\d+)?)\s*(ml|cl|l|lt|ltr|litres?|liters?)\b", t, re.I)
    if not m:
        return None
    v = float(m[1]) * {"m": 1, "c": 10, "l": 1000}[m[2][0].lower()]
    return 700.0 if 690 <= v <= 760 else v if 20 <= v <= 6000 else None


def abv_text(t):
    t = str(t or "")
    m = re.search(r"(\d\d(?:\.\d+)?)\s*%\s*(?:abv|alc|vol|a\.b\.v)", t, re.I) or re.search(r"(?:abv|alc(?:ohol)?\.?(?: by vol\w*)?|bottled at|strength(?: of)?)\W{0,4}(\d\d(?:\.\d+)?)\s*%", t, re.I)
    v = float(m[1]) if m else None
    if v is None:
        m = re.search(r"(\d{2,3}(?:\.\d)?)\s*proof", t, re.I)
        v = float(m[1]) / 2 if m else None
    return v if v and 35 <= v <= 75 else None


def abv_any(t):
    """ABV of a title or url name: the strict reading, else any plain percentage from 35 to 75."""
    v = abv_text(t)
    if v:
        return v
    m = re.search(r"(\d\d(?:\.\d+)?)\s*%", t)
    return float(m[1]) if m and 35 <= float(m[1]) <= 75 else None


def url_name(u):
    s = re.sub(r"\.(html?|aspx|php)$", "", (u or "").split("?")[0].split("#")[0].rstrip("/").split("/")[-1].lower())
    s = re.sub(r"^\d{5,}-", "", s)
    s = re.sub(r"(-(id)?\d{4,})+$", lambda m: m[0] if re.fullmatch(r"-(19[4-9]\d|20[0-2]\d)", m[0]) else "", s)
    s = re.sub(r"-(copy|copy-of|[1-9])$", "", s)
    if len(re.findall(r"[a-z]{3,}", s)) < 2:
        return ""
    s = re.sub(r"\b(\d)-(\d{1,3})-?(l|lt|ltr|litres?|liters?)\b", r"\1.\2l", s)
    s = re.sub(r"\b([3-7]\d)-(\d{1,2})(-(abv|alc|vol|percent))?(?=-|$)", r"\1.\2%", s)
    s = re.sub(r"\b([3-7]\d)-(abv|alc|vol|percent)\b", r"\1% abv", s)
    return s.replace("-", " ")


PCT = re.compile(r"(?<![\d.])(\d{2}(?:[.,]\d{1,2})?)\s*(?:%|abv\b|alc)|\babv\s*:?\s*(\d{2}(?:[.,]\d{1,2})?)", re.I)
BARE = re.compile(r"(?<![\d.$])([4-7]\d[.,]\d{1,2})(?![\d.]|\s*(?:ml|cl|l\b|yr|yo|year))", re.I)
PROOF = re.compile(r"(?<![\d.#])(\d{2,3}(?:[.,]\d{1,2})?)\s*(?:°\s*)?(?:u\.?s\.?\s*)?-?proof\b|\bproof\s*:?\s*(1\d{2}(?:[.,]\d{1,2})?|[89]\d(?:[.,]\d{1,2})?)(?![\d.]|\s*(?:ml|cl|l\b|yr|yo|year))", re.I)
SIZE = re.compile(r"(?<![\d.])(\d+(?:[.,]\d+)?)\s*(ml|cl|l|lt|ltr|lit(?:re|er)s?)\b", re.I)
PACK = re.compile(r"gift|flask|tumbler|\bvap\b|w/|\bpack\b|glass(?:es)?\b|\bset\b|\bbox(?:ed)? set|\bcombo\b|bundle|\bmug|\btin\b", re.I)
LIMITED = re.compile(r"\blimited\b|\bspecial\b|\banniv|\banv\b|\bcommittee\b|\bexclusive\b|\bcollector|\bcommemorat|\ble\b|\bfestive\b|\bholiday\b", re.I)
MINI = re.compile(r"\bmini(?:ature)?s?\b", re.I)
MICKEY = re.compile(r"\bmickey\b", re.I)
ORDINALS = {"first": 1, "second": 2, "third": 3, "fourth": 4, "fifth": 5, "sixth": 6, "seventh": 7, "eighth": 8, "ninth": 9, "tenth": 10}
ROMAN = {"i": 1, "ii": 2, "iii": 3, "iv": 4, "v": 5, "vi": 6, "vii": 7, "viii": 8, "ix": 9, "x": 10, "xi": 11, "xii": 12, "xiii": 13, "xiv": 14}
ROMAN_ANY = re.compile(r"\b(ii|iii|iv|vi|vii|viii|ix|xi|xii|xiii|xiv)\b")
ROMAN_END = re.compile(r"(?<!\d\s)\b(i|v|x)\b\s*(?:[-,(|]?\s*(?:\d+(?:[.,]\d+)?\s*(?:ml|cl|l|%).*)?)$")
SMWS = re.compile(r"(?:smws|malt whisky society)\D{0,12}\b((?:[a-z]{1,2})?\d{1,3})\b(?!\s*(?:y|%|ml))|(?<![\d.])((?:[a-z]{1,2})?\d{1,3})\.\d{1,3}(?![\d%]|\s*(?:%|ml|cl|l\b|abv))")
NUMBERED = re.compile(
    r"(?:\b|(?=#))(batch|release|rel|cask|barrel|series|serie|edition|act|chapter|volume|vol|part|book|no|#)\s*[.:#]*\s*(?:no\.?\s*|#\s*)?([a-z]?\d{1,6}[a-z]?|[ivx]{1,5})\b(?![.,]\d|\s*(?:%|ml\b|cl\b|l\b|lt\b|ltr\b|lit|abv|alc|°|proof|yrs?\b|yo\b|y\.o|years?))"
)


def size_class(ml):
    return 750 if 690 <= ml <= 760 else round(ml / 50) * 50 if ml >= 100 else round(ml / 10) * 10


def title_facts(n):
    """Strength, size, packaging, and typed numbers (year, ordinal, batch / release, cask, SMWS code) stated in one title."""
    t = n.lower().replace("’", "'")
    abv, size, typed = set(), set(), set()
    for a, b in PCT.findall(t):
        abv.add(float((a or b).replace(",", ".")))
    abv |= {float(x.replace(",", ".")) for x in BARE.findall(t)}
    if not abv:  # British proof (Signatory's 100 Proof range) is x4/7 = 57.1%; American proof is half
        abv |= {round(float((a or b).replace(",", ".")) * (4 / 7 if "signatory" in t else 0.5), 2) for a, b in PROOF.findall(t)}
    abv = {x for x in abv if 35 <= x <= 80}
    for v, u in SIZE.findall(t):
        v = float(v.replace(",", "."))
        ml = v if u == "ml" else v * 10 if u == "cl" else v * 1000
        if 20 <= ml <= 6000:
            size.add(size_class(ml))
    if not size and MINI.search(t):
        size.add(50)
    if not size and MICKEY.search(t):
        size.add(400)
    if 350 in size or 400 in size:
        size |= {350, 400}
    for y in re.findall(r"(?<![\d.])((?:19[5-9]|20[0-3])\d)(?!\d|\s*ml)", t):
        typed.add(("year", int(y)))
    for o in re.findall(r"\b(\d{1,3})(?:st|nd|rd|th)\b(?!\s*fill)", t):
        typed.add(("ord", int(o)))
    for o in re.findall(r"\b(\d{1,3})(?:st|nd|rd|th)\s+(?:crop|edition|release|batch)", t):
        typed.add(("num", int(o)))
    for w, k in ORDINALS.items():
        numbered = re.search(rf"\b{w}\s+(?:crop|edition|release|batch)", t)
        if (re.search(rf"\b{w}\b(?!\s*fill)", t) and w != "first") or numbered:
            typed.add(("ord", k))
        if numbered:
            typed.add(("num", k))
    for k, v in NUMBERED.findall(t):
        cask = k in ("cask", "barrel")
        if v in ("700", "750", "1140", "1750") or (not cask and v.isdigit() and 1950 <= int(v) <= 2039):
            continue  # a bare size or a year, not an edition number
        typed.add((k if cask else "num", ROMAN.get(v, v if not v.isdigit() else int(v))))
    typed |= {("rom", ROMAN[x]) for x in ROMAN_ANY.findall(t) + ROMAN_END.findall(t)}
    if re.search(r"smws|malt whisky society", t):
        typed |= {("smws", x or z) for x, z in SMWS.findall(t)}
    return {"abv": abv, "size": size, "typed": typed, "pack": bool(PACK.search(t)), "lim": bool(LIMITED.search(t))}


# ---------------------------------------------------------------- the hand-checked word dictionary


class Dictionary:
    """words: list of {w: word, c: canonical spelling or "", r: role, d: 0..3 how strongly it separates products}."""

    ROLES = ("maker", "bottler", "store", "name", "cask", "type", "place", "desc", "pack", "junk")

    def __init__(self, words):
        self.d = {o["w"]: o for o in words}
        self.cls = {}
        for w, o in self.d.items():
            c = self.canon(w)
            if len(c) == 1:
                x = next(iter(c))
                if x != w:
                    self.cls.setdefault(x, (o["r"], o["d"]))
                else:
                    self.cls[x] = (o["r"], o["d"])

    def canon(self, w):
        if w not in self.d or not self.d[w]["c"]:
            return {w}
        o = set()
        for x in re.findall(r"[a-z0-9.]+", self.d[w]["c"].lower()):
            if x in STOP:
                continue
            x = SYN.get(x, x)
            o.add("num:" + x if re.fullmatch(r"[\d.]+", x) else x)
        return o or {w}

    def klass(self, w):
        return ("#" + w.split(":")[0], 9) if ":" in w else self.cls.get(w, ("?", 9))


def similar(w, words):
    """w and one of the words start alike (cask / casks, annivers / anniversary)."""
    return any(w != x and (w.startswith(x) or x.startswith(w)) and min(len(w), len(x)) >= 3 for x in words)


def one_typo(w, x):
    return abs(len(w) - len(x)) < 2 and len(w) > 4 and sum(1 for p, q in zip(w, x) if p != q) <= 2 and w[0] == x[0]


# ---------------------------------------------------------------- listings


PID = re.compile(r"/products?/(\d{4,})")


def url_key(u):
    p = urlparse(u or "")
    return p.netloc.replace("www.", "") + p.path.rstrip("/").lower()


class Listings:
    """texts: [{sku, name, solo}] in catalog order; rows: index.json items; canon: group name per listing ("" = nameless, never a candidate);
    feed: {url: [size or None, abv or None]} from the stores' own product data. A new listing never has feed data in the scrape, so by default it
    is used for a listing only in its role as a member of a candidate group (anchor_feed=True gives it to both sides)."""

    def __init__(self, texts, rows, canon, dictionary, feed=None, anchor_feed=False):
        self.texts, self.canon, self.dic = texts, canon, dictionary
        N = self.N = len(texts)
        ix = {t["sku"]: k for k, t in enumerate(texts)}
        self.members = collections.defaultdict(list)
        for k in range(N):
            self.members[canon[k]].append(k)
        feed = feed or {}
        names = [set() for _ in range(N)]
        self.fact_titles = [dict() for _ in range(N)]
        size_t, abv_t, size_f, abv_f = ([[] for _ in range(N)] for _ in range(4))
        slugs, prices, owners = [set() for _ in range(N)], [[] for _ in range(N)], collections.defaultdict(set)
        for r in rows:
            if r["sku"] in ix:
                owners[(r["store"], url_name(r["url"]))].add(r["sku"])
        for r in rows:
            k = ix.get(r["sku"])
            if k is None:
                continue
            nm = r["name"]
            names[k].add(nm)
            self.fact_titles[k][nm] = 1
            st, at = size_ml(nm), abv_any(nm)
            fs, fa = feed.get(r["url"], (None, None))
            for lst, v in ((size_t, st), (abv_t, at), (size_f, st or fs), (abv_f, at or fa)):
                if v:
                    lst[k].append(v)
            s = url_name(r["url"])
            if s and len(owners[(r["store"], s)]) < 3:
                slugs[k].add(s)
            p = float(re.sub(r"[^\d.]", "", str(r["price"])) or 0)
            if p > 1:
                prices[k].append((r["store"], np.log(p)))
        self.names, self.slugs = names, slugs
        self.size_anchor, self.abv_anchor = (size_f, abv_f) if anchor_feed else (size_t, abv_t)
        self.size_group, self.abv_group = size_f, abv_f
        self.size_url = [[size_ml(s) for s in x if size_ml(s)] for x in slugs]
        self.abv_url = [[v for v in (abv_any(s) for s in x) if v] for x in slugs]
        self.title_tokens = [[title_words(x) for x in sorted({n.strip() for n in names[k]} or {texts[k]["name"]})] for k in range(N)]
        self.words = [set().union(*x) for x in self.title_tokens]
        self.url_words = [set().union(*[title_words(s) for s in x]) if x else set() for x in slugs]
        self.url_new = [self.url_words[k] - self.words[k] for k in range(N)]
        self.canon_titles = [[set().union(*[dictionary.canon(w) for w in t]) if t else set() for t in x] for x in self.title_tokens]
        self.canon_words = [set().union(*x) for x in self.canon_titles]
        self.distinct_titles = [list({frozenset(t) for t in x if t}) for x in self.canon_titles]
        self.facts = [[title_facts(n) for n in t] for t in self.fact_titles]
        self._prices(prices)

    def _prices(self, prices):
        """log prices with each store's usual markup taken off (its median distance from the other stores of a group)"""
        groups = collections.defaultdict(list)
        for k in range(self.N):
            for st, p in prices[k]:
                groups[self.canon[k]].append((k, st, p))
        dev = collections.defaultdict(list)
        for x in groups.values():
            if len({q[0] for q in x}) >= 3:
                for k, st, p in x:
                    dev[st].append(p - np.median([q[2] for q in x if q[0] != k]))
        self.markup = {st: float(np.median(v)) if len(v) >= 15 else 0.0 for st, v in dev.items()}
        self.price = [[p - self.markup.get(st, 0.0) for st, p in prices[k]] for k in range(self.N)]

    def mates(self, a, g):
        """members of group g other than the anchor itself"""
        return [m for m in self.members[g] if m != a]


# ---------------------------------------------------------------- pairs -> group rows


class Rows:
    """I, J: anchor and candidate listing of each pair; X: pair features (column 0.. = keys, then the reversed pair); p_rank, p_first: first-stage scores."""

    def __init__(self, L, I, J, X, embed_col, p_rank, p_first):
        self.I, self.J = I, J
        canon = np.array(L.canon, dtype=object)
        key = np.char.add(np.char.add(I.astype(str), "|"), canon[J].astype(str))
        self.key, self.inv = np.unique(key, return_inverse=True)
        n = self.n = len(self.key)
        o = np.lexsort((-p_first, self.inv))
        inv = self.inv[o]
        first = np.r_[True, inv[1:] != inv[:-1]]
        self.top = o[first]
        self.a, self.b = I[self.top], J[self.top]
        lo = logit(p_first)
        size = np.bincount(self.inv, minlength=n)
        best = lo[self.top]
        second = np.full(n, np.nan)
        q = np.arange(len(o)) - np.repeat(np.flatnonzero(first), size) == 1
        second[inv[q]] = lo[o][q]
        worst = np.full(n, 99.0)
        np.minimum.at(worst, self.inv, lo)
        strong = np.bincount(self.a, (best > 0) * 1.0, L.N)[self.a]
        self.use = best > USE_LOGIT
        T = X[self.top]
        self.base = [best, np.bincount(self.inv, lo, n) / size, second, worst, np.log1p(size), self.margin(best), self.margin(T[:, embed_col]), self.margin(T[:, 0]), strong, T]
        g = np.zeros(n)
        np.maximum.at(g, self.inv, p_rank)
        oo = np.lexsort((-g, self.a))
        st = np.flatnonzero(np.r_[True, self.a[oo][1:] != self.a[oo][:-1]])
        self.rank = np.zeros(n, int)
        self.rank[oo] = np.arange(n) - np.repeat(st, np.diff(np.r_[st, n]))
        self.p_rank = g
        self.to_read = self.use & (self.rank < READER_TOP)

    def margin(self, v, fill=-14.0):
        """lead over the anchor's best other group (best group) or distance behind the best (others)"""
        n = self.n
        v = np.where(np.isnan(v), fill, v)
        oo = np.lexsort((-v, self.a))
        g = self.a[oo]
        first = np.r_[True, g[1:] != g[:-1]]
        st = np.flatnonzero(first)
        cnt = np.diff(np.r_[st, n])
        b = np.repeat(v[oo][st], cnt)
        s = np.repeat(np.where(cnt > 1, v[oo][np.minimum(st + 1, n - 1)], fill), cnt)
        r = np.zeros(n)
        r[oo] = np.where(first, v[oo] - s, v[oo] - b)
        return r


# ---------------------------------------------------------------- evidence


def _per_row(S, val, reduce_min):
    """sum (or the minimum with 0 for empty rows) of val over the stored entries of each row"""
    ptr = S.indptr
    f = np.minimum.reduceat if reduce_min else np.add.reduceat
    return f(np.r_[val, 0], np.minimum(ptr[:-1], len(val))) * (np.diff(ptr) > 0)


class Evidence:
    """All fixed features (self.fixed) plus the word matrices whose weights are learned: fit() counts them on training rows, encode() turns them into features."""

    def __init__(self, L, R):
        self.L, self.R = L, R
        self.rows = np.flatnonzero(R.use)
        self.by_anchor = collections.defaultdict(list)
        for r in self.rows:
            self.by_anchor[R.a[r]].append(r)
        self.group = [L.canon[b] for b in R.b]
        self._feed()
        self._words()
        self._url_price()
        self._dictionary()
        self._titles()
        self._facts()

    def _feed(self):
        L, R = self.L, self.R
        f = np.full((R.n, 6), np.nan)
        for r in self.rows:
            a, M = R.a[r], L.mates(R.a[r], self.group[r])
            sa, sb = L.size_anchor[a], [v for m in M for v in L.size_group[m]]
            aa, ab = L.abv_anchor[a], [v for m in M for v in L.abv_group[m]]
            f[r, 0], f[r, 3] = bool(sa) + 2 * bool(sb), bool(aa) + 2 * bool(ab)
            if sa and sb:
                f[r, 1], f[r, 2] = min(abs(np.log(x / y)) for x in sa for y in sb), np.mean([x == y for x in sa for y in sb])
            if aa and ab:
                f[r, 4], f[r, 5] = min(abs(x - y) for x in aa for y in ab), np.mean([abs(x - y) < 0.35 for x in aa for y in ab])
        self.feed = f

    def _words(self):
        """words only one side has; F also says whether a rival group holds the word this group lacks"""
        L, R = self.L, self.R
        cls = lambda w: w.split(":")[0] + ":" if ":" in w else w
        V, ra, ca, rb, cb, wb, plain = {}, [], [], [], [], [], collections.defaultdict(list)
        idx = lambda w: V.setdefault(w, len(V))
        F = np.zeros((R.n, 5))
        self.group_share = {}

        def share(g, a):
            T = [t for m in L.mates(a, g) for t in L.title_tokens[m]]
            k = collections.Counter(w for t in T for w in t)
            return {w: q / len(T) for w, q in k.items()}

        for r in self.rows:
            a = R.a[r]
            A, B = L.words[a], share(self.group[r], a)
            self.group_share[r] = set(B)
            un = [w for w in A if w not in B and not similar(w, B) and not any(one_typo(w, x) for x in B)]
            ub = [(w, q) for w, q in B.items() if q >= 0.5 and w not in A and not similar(w, A)]
            both = {cls(w) for w in un if ":" in w} & {cls(w) for w, _ in ub if ":" in w}
            for w in un:
                c = cls(w)
                ra.append(r)
                ca.append(idx(("conf " if c in both else "a " if ":" in w else "") + c))
                if ":" not in w:
                    plain[r].append(w)
            for w, q in ub:
                c = cls(w)
                rb.append(r)
                cb.append(idx(("conf " if c in both else "b " if ":" in w else "") + c))
                wb.append(q)
            F[r, :4] = [len(un), len(ub), len(both), len([w for w in A if w in B]) / max(1, len(A))]
        for rs in self.by_anchor.values():
            for r in rs[:40]:
                if plain[r]:
                    F[r, 4] = np.mean([any(x in self.group_share[q] for q in rs[:40] if q != r) for x in plain[r]])
        self.word_f, self.word_v = F, V
        self.word_a, self.word_b = self._pair(ra, ca, rb, cb, wb, len(V))

    def _pair(self, ra, ca, rb, cb, wb, m):
        A = sp.csr_matrix((np.ones(len(ra)), (ra, ca)), (self.R.n, m))
        A.data[:] = np.minimum(A.data, 1)
        return A, sp.csr_matrix((np.array(wb, float), (rb, cb)), (self.R.n, m))

    def _url_price(self):
        """words, size and strength from the product url; price against the group with store markups taken off"""
        L, R = self.L, self.R
        P, SZ, Q = np.full((R.n, 5), np.nan), np.full((R.n, 6), np.nan), np.zeros((R.n, 8))
        V, ra, ca, rb, cb = {}, [], [], [], []
        idx = lambda w: V.setdefault(w.split(":")[0] + ":" if ":" in w else w, len(V))
        kinds = lambda T: {w.split(":")[0]: w for w in sorted(T) if ":" in w}
        for r in self.rows:
            a = R.a[r]
            M = L.mates(a, self.group[r])
            pa, pb = L.price[a], [v for m in M for v in L.price[m]]
            if pa and pb:
                q = np.median(pa) - np.median(pb)
                P[r] = [q, abs(q), np.abs(np.median(pa) - np.array(pb)).min(), np.std(pb) if len(pb) > 1 else np.nan, abs(q) / (0.12 + np.std(pb))]
            sa, sb = L.size_url[a] + L.size_anchor[a], [v for m in M for v in L.size_url[m] + L.size_group[m]]
            aa, ab = L.abv_url[a] + L.abv_anchor[a], [v for m in M for v in L.abv_url[m] + L.abv_group[m]]
            SZ[r, 0], SZ[r, 3] = bool(sa) + 2 * bool(sb), bool(aa) + 2 * bool(ab)
            if sa and sb:
                SZ[r, 1], SZ[r, 2] = min(abs(np.log(x / z)) for x in sa for z in sb), np.mean([x == z for x in sa for z in sb])
            if aa and ab:
                SZ[r, 4], SZ[r, 5] = min(abs(x - z) for x in aa for z in ab), np.mean([abs(x - z) < 0.35 for x in aa for z in ab])
            B = set().union(*[L.words[m] for m in M]) if M else set()
            Bs = set().union(*[L.url_words[m] for m in M]) if M else set()
            A, Au = L.words[a], L.url_words[a]
            only = [w for w in L.url_new[a] if w not in B and w not in Bs and not similar(w, B | Bs)]
            shared = [w for w in L.url_new[a] if w in B]
            lacking = [w for w in A if w not in B and not similar(w, B)]
            in_url = [w for w in lacking if w in Bs]
            cnt = collections.Counter(w for m in M for w in L.url_words[m] - L.words[m])
            nb = sum(bool(L.url_words[m]) for m in M)
            other = [w for w, q in cnt.items() if q >= 0.5 * nb and w not in A and w not in B and w not in Au and not similar(w, A | Au)]
            x, z = kinds(Au), kinds(B | Bs)
            clash = sum(1 for c in x if c in z and x[c] not in B and x[c] not in Bs)
            Q[r] = [len(only), len(shared), len(in_url), len(lacking) - len(in_url), len(other), clash, bool(Au), nb]
            for w in only:
                ra.append(r)
                ca.append(idx(w))
            for w in other:
                rb.append(r)
                cb.append(idx(w))
        self.url_v = V
        self.url_a = sp.csr_matrix((np.ones(len(ra)), (ra, ca)), (R.n, len(V)))
        self.url_b = sp.csr_matrix((np.ones(len(rb)), (rb, cb)), (R.n, len(V)))
        rel = np.where(np.isnan(P[:, 1]), np.nan, R.margin(-P[:, 1], -9.0))
        self.size, self.url_f, self.price = SZ, Q, np.column_stack([P, rel])

    def _typo_same_role(self, w, T):
        k = self.L.dic.klass
        return any(one_typo(w, x) and k(w)[0] == k(x)[0] != "name" for x in T)

    def _dictionary(self):
        """as _words, on canonical words with their role (maker, cask, name ...) and how strongly they separate products"""
        L, R, k = self.L, self.R, self.L.dic.klass
        ck = lambda w: w.split(":")[0] + ":" if ":" in w else w
        V, VK, ra, ca, rb, cb, wb, un_ = {}, [], [], [], [], [], [], {}

        def idx(w, kl):
            if w not in V:
                V[w] = len(V)
                VK.append(kl)
            return V[w]

        G = np.zeros((R.n, 16))
        numbers = ("#num", "#age", "#vint")
        for r in self.rows:
            a = R.a[r]
            A = L.canon_words[a]
            T = [t for m in L.mates(a, self.group[r]) for t in L.canon_titles[m]]
            cnt = collections.Counter(w for t in T for w in t)
            B = {w: q / len(T) for w, q in cnt.items()}
            ua = [w for w in A if w not in B and not similar(w, B) and not self._typo_same_role(w, B)]
            ub = [(w, q) for w, q in B.items() if q >= 0.5 and w not in A and not similar(w, A) and not self._typo_same_role(w, A)]
            un_[r] = ua
            da, db = [k(w) for w in ua], [k(w) for w, _ in ub]
            xa, xb = [d for _, d in da if d < 9], [d for _, d in db if d < 9]
            role = lambda z, s: {q[0] for q in z if q[0] in s}
            both, num = role(da, Dictionary.ROLES) & role(db, Dictionary.ROLES), role(da, numbers) & role(db, numbers)
            G[r] = [min(xa, default=4), min(xb, default=4), sum(3 - d for d in xa), sum(3 - d for d in xb), sum(d == 0 for d in xa), sum(d == 0 for d in xb), len(ua), len(ub), "name" in both, "cask" in both, "maker" in both or "bottler" in both, "type" in both, len(num), len([w for w in A if w in B]) / max(1, len(A)), 0, len(both)]
            for w in ua:
                ra.append(r)
                ca.append(idx(("a " if ":" in w else "") + ck(w), k(w)))
            for w, q in ub:
                rb.append(r)
                cb.append(idx(("b " if ":" in w else "") + ck(w), k(w)))
                wb.append(q)
        for a, rs in self.by_anchor.items():
            S = {r: set().union(*[L.canon_words[m] for m in L.mates(a, self.group[r])]) for r in rs[:40]}
            for r in rs[:40]:
                w = [x for x in un_[r] if ":" not in x]
                if w:
                    G[r, 14] = np.mean([any(x in S[q] for q in S if q != r) for x in w])
        self.dic_f, self.dic_v, self.dic_k = G, V, ["%s|%s" % x for x in VK]
        self.dic_a, self.dic_b = self._pair(ra, ca, rb, cb, wb, len(V))

    def _titles(self):
        """the closest title of the group for each of the anchor's titles, not one title per product"""
        L, R = self.L, self.R
        T = np.zeros((R.n, 9))
        miss = lambda x, y: sum(1 for w in x if w not in y and not similar(w, y) and not self._typo_same_role(w, y))
        for r in self.rows:
            a = R.a[r]
            A, B = L.distinct_titles[a], list({t for m in L.mates(a, self.group[r]) for t in L.distinct_titles[m]})
            if not A or not B:
                T[r] = -1
                continue
            S, best, each = set(B), (-1, None, None), []
            for x in A:
                q = max(B, key=lambda y: (len(x & y) / len(x | y), sorted(y)))
                j = len(x & q) / len(x | q)
                each.append(j)
                if j > best[0]:
                    best = (j, x, q)
            j, x, q = best
            T[r] = [j, np.mean(each), min(each), miss(x, q), miss(q, x), any(x in S for x in A), np.mean([x in S for x in A]), len(A), len(B)]
        same = np.zeros((R.n, 1))
        for rs in self.by_anchor.values():
            same[rs] = sum(T[r, 5] for r in rs)
        self.titles = np.column_stack([T, R.margin(T[:, 0], -1.0), R.margin(T[:, 1], -1.0), same])

    def _facts(self):
        L, R = self.L, self.R
        F = np.zeros((R.n, 21), np.float32)
        share = lambda T, f: sum(f(x) for x in T) / len(T)
        for r in self.rows:
            A, B = L.facts[R.a[r]], [x for m in L.mates(R.a[r], self.group[r]) for x in L.facts[m]]
            if not A or not B:
                continue
            ab, bb = (set().union(*[x["abv"] for x in T]) for T in (A, B))
            d = min((abs(x - z) for x in ab for z in bb), default=-1.0)
            sa = set().union(*[x["size"] for x in A])
            sb = collections.Counter(z for x in B for z in x["size"])
            odd, common = bool(sa) and 750 not in sa, max(sb, key=sb.get) if sb else 750
            overlap = bool(sa & set(sb))
            pa, pb, la, lb = share(A, lambda x: x["pack"]), share(B, lambda x: x["pack"]), share(A, lambda x: x["lim"]), share(B, lambda x: x["lim"])
            ta, tb = (set().union(*[x["typed"] for x in T]) for T in (A, B))
            ka, kb = {k for k, _ in ta}, {k for k, _ in tb}
            clash = [k for k in ka & kb if not {v for q, v in ta if q == k} & {v for q, v in tb if q == k}]
            F[r] = [bool(ab and bb), d, d >= 0.3, odd, (sum(sb[z] for z in sa) / len(B)) if odd else 0, share(B, lambda x: not x["size"]), (not sa) and common != 750, overlap, bool(sa) and bool(sb) and not overlap, pa, pb, pa * (pb == 0), pb * (pa == 0), la, lb, la * (lb == 0), len(clash), len(ka - kb), len(kb - ka), "year" in clash, any(k in ("num", "ord", "cask", "barrel", "rom", "smws") for k in clash)]
        self.fact_f = F

    # ---- learned word weights

    def fit(self, train, y):
        """train: mask of rows to learn from. Returns plain counts per word, stored as JSON with the model."""
        q = train & self.R.use & (self.R.rank < 8)
        counts = lambda M, V: {w: [float(p), float(d)] for w, p, d in zip(V, np.asarray(M[q & (y == 1)].sum(0)).ravel(), np.asarray(M[q & (y == 0)].sum(0)).ravel()) if p or d}
        out = {"pi": float(y[q].mean()), "word_a": counts(self.word_a, self.word_v), "word_b": counts(self.word_b, self.word_v), "dic_a": counts(self.dic_a, self.dic_v), "dic_b": counts(self.dic_b, self.dic_v)}
        for s in "ab":
            k = collections.defaultdict(lambda: [0.0, 0.0])
            for w, i in self.dic_v.items():
                p, d = out["dic_" + s].get(w, (0.0, 0.0))
                k[self.dic_k[i]][0] += p
                k[self.dic_k[i]][1] += d
            out["class_" + s] = dict(k)
        return out

    def encode(self, tab, rows):
        """learned word features for these rows, in the column order of matrix()"""
        pi = tab["pi"]
        prior = np.log(pi / (1 - pi))
        get = lambda t, V: np.array([t.get(w, (0.0, 0.0)) for w in V], float).reshape(-1, 2)
        L4, E, D = [], [], []
        for s, M, U in (("a", self.word_a, self.url_a), ("b", self.word_b, self.url_b)):
            c = get(tab["word_" + s], self.word_v)
            lo = np.log((c[:, 0] + 4 * pi) / (c[:, 1] + 4 * (1 - pi))) - prior
            S = M[rows]
            val = lo[S.indices] * S.data
            E += [_per_row(S, val, True), _per_row(S, val, False), _per_row(S, (c.sum(1)[S.indices] < 2) * 1.0, False)]
            c = get(tab["word_" + s], self.url_v)
            lo = np.log((c[:, 0] + 4 * pi) / (c[:, 1] + 4 * (1 - pi))) - prior  # 0 for a word never seen
            S = U[rows]
            val = lo[S.indices]
            L4 += [_per_row(S, val, False), _per_row(S, val, True)]
        for s, M in (("a", self.dic_a), ("b", self.dic_b)):
            c = get(tab["dic_" + s], self.dic_v)
            k = np.array([tab["class_" + s].get(x, (0.0, 0.0)) for x in self.dic_k], float).reshape(-1, 2)
            pc = (k[:, 0] + 20 * pi) / (k.sum(1) + 20)
            pw = (c[:, 0] + 6 * pc) / (c.sum(1) + 6)
            lo = np.log(pw / (1 - pw)) - prior
            S = M[rows]
            g = np.arange(S.shape[0]).repeat(np.diff(S.indptr))
            v = lo[S.indices]
            mn, mx = np.zeros(S.shape[0]), np.full(S.shape[0], -9.0)
            np.minimum.at(mn, g, v)
            np.maximum.at(mx, g, v)
            D += [mn, np.bincount(g, v * S.data, S.shape[0]), mx]
        return np.column_stack(L4), np.column_stack(E), np.column_stack(D)

    def reader_cols(self, score):
        """score: the title reader's logit per row (NaN = not read)"""
        s = np.where(self.R.to_read, score, np.nan)
        return [s, self.R.margin(s)]

    def matrix(self, learned, reader=None):
        """learned: (L4, E, D) for ALL rows"""
        L4, E, D = learned
        return np.column_stack([*self.R.base, *(self.reader_cols(reader) if reader is not None else []), self.feed, self.size, self.url_f, self.price, L4, self.word_f, E, self.dic_f, D, self.titles, self.fact_f])


# ---------------------------------------------------------------- what the title reader sees


class ReaderText:
    MAX_TOKENS = 192

    def __init__(self, L):
        self.L = L
        wset = lambda t: frozenset(re.findall(r"[a-z]+|\d+(?:\.\d+)?", t))
        plain = lambda s: re.sub(r"\s+", " ", s).strip().lower()
        self.own = [plain(t["name"]) for t in L.texts]
        self.title = [self._title(k) for k in range(L.N)]
        mode, med = lambda v: int(max(sorted(set(v)), key=v.count)) if v else None, lambda v: round(float(np.median(v)), 1) if v else None
        self.info = []
        for k in range(L.N):
            nm = sorted({plain(x) for x in L.names[k]}, key=lambda x: (-len(x), x))[:10]
            url = []
            for x in sorted(L.slugs[k]):
                for w in x.split():
                    t = title_words(w)
                    if t and t <= L.url_new[k] and w not in url:
                        url.append(w)
            both = lambda s, a: (mode(s[k] + L.size_url[k]), med(a[k] + L.abv_url[k]))
            self.info.append({"n": nm, "u": url[:6], "anchor": both(L.size_anchor, L.abv_anchor), "group": both(L.size_group, L.abv_group), "p": round(float(np.median(L.price[k])), 3) if L.price[k] else None})
        self.sets = [[(x, wset(x)) for x in dict.fromkeys(self.info[k]["n"] + [self.title[k]])] for k in range(L.N)]

    def _title(self, k):
        nm = self.own[k]
        w = set(re.findall(r"\w+", nm))
        e = [x for x in self.L.texts[k]["solo"].split() if x not in w and not x.endswith("cat") and x not in ("size", "abv", "year", "old") and not x.isdigit()]
        return nm + (" (" + " ".join(e[:5]) + ")" if e else "")

    @staticmethod
    def _facts(s, a):
        return (f" | size {s}" if s else "") + (f" | abv {a:g}" if a else "")

    def anchor(self, a):
        r = self.info[a]
        more = [x for x in r["n"] if x != self.own[a]][:2]
        return " ; ".join([self.title[a]] + more) + (" | url " + " ".join(r["u"]) if r["u"] else "") + self._facts(*r["anchor"])

    def group(self, a, g):
        """the group's titles closest to the anchor's, then its longest different ones, with its size, strength and price ratio"""
        M = self.L.mates(a, g)
        P = list(dict(p for m in M for p in self.sets[m]).items())
        A = [w for _, w in self.sets[a]]
        P.sort(key=lambda p: -max(len(p[1] & w) / max(1, len(p[1] | w)) for w in A))
        o = P[:3] + sorted(P[3:], key=lambda p: -len(p[0]))[:2]
        med = lambda v: sorted(v)[len(v) // 2] if v else None
        info = [self.info[m] for m in M]
        t = " ; ".join(x[:90] for x, _ in o) + self._facts(med([i["group"][0] for i in info if i["group"][0]]), med([i["group"][1] for i in info if i["group"][1]]))
        price = [i["p"] for i in info if i["p"]]
        if self.info[a]["p"] and price:
            t += f" | price {np.exp(self.info[a]['p'] - med(price)):.1f}x"
        return t + f" | {len(M)} listings"


# ---------------------------------------------------------------- vintage-against-age rule

YEAR = re.compile(r"(?<![\d.])(19[4-9]\d|20[0-2]\d)(?!\d|\s*ml)", re.I)
AGE = re.compile(r"(?<![\d.])(\d{1,2})\s*[- ]?\s*(?:yrs?|years?|y\.?o\.?|ans)\b", re.I)


def vintage_fits(titles_a, titles_b, first_seen_year):
    """One side states only a vintage, the other only an age, and vintage + age is a bottling year from 3 before to 1 after the listing was first seen."""
    read = lambda T: ({int(x) for s in T for x in YEAR.findall(s)}, {int(x) for s in T for x in AGE.findall(s) if 3 <= int(x) <= 70})
    (va, ga), (vb, gb) = read(titles_a), read(titles_b)
    years = [v + g for v in va for g in gb if not vb and not ga] + [v + g for v in vb for g in ga if not va and not gb]
    return any(-3 <= y - first_seen_year <= 1 for y in years)


def read_jsonl(path):
    with open(path) as f:
        return [json.loads(x) for x in f if x.strip()]
