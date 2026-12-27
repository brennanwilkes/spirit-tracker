"""Clean store titles with the catalog's own vocabulary, for the linker only (the site keeps the store's title).

1. junk: "(6/Case)", "| 1 x 750ML", "*limit 1 per person*", "700M" cut short.
2. one spelling for split / joined words ("px xo" / "pxxo", "wood burns" / "woodburns"): the commoner one.
3. a rare word one letter away from a common one is corrected only when another listing has the common word next to one of the title's other uncommon
   words ("legaig castaway" -> ledaig).
"""

import collections
import re

JUNK = [
    (re.compile(r"\(\s*\d{1,2}\s*/\s*case\s*\)", re.I), ""),
    (re.compile(r"\*?\s*limit\s*(?:of\s*)?\d+\s*(?:per|/)\s*(?:person|customer|household|guest)\s*\*?", re.I), ""),
    (re.compile(r"\|\s*1\s*x\s*(?=\d)", re.I), " "),
    (re.compile(r"(?<!\d)(\d{3,4}) ?M(?=\s*$|\s*[)\]])"), r"\1ML"),
]
WORD = re.compile(r"[a-zà-ÿ]+", re.I)


def strip_junk(s):
    for r, t in JUNK:
        s = r.sub(t, s)
    return re.sub(r"\s+", " ", s).strip(" -–|")


def words(s):
    return [w.lower() for w in WORD.findall(re.sub(r"['’`]", "", s))]


def one_edit(a, b):
    """one letter changed, added or dropped, or two neighbours swapped"""
    if len(a) == len(b):
        d = [i for i in range(len(a)) if a[i] != b[i]]
        return len(d) == 1 or (len(d) == 2 and d[1] == d[0] + 1 and a[d[0]] == b[d[1]] and a[d[1]] == b[d[0]])
    s, l = (a, b) if len(a) < len(b) else (b, a)
    return any(l[:i] + l[i + 1 :] == s for i in range(len(l)))


class Cleaner:
    def __init__(self, names):
        titles = sorted({strip_junk(n) for n in names})
        toks = [words(s) for s in titles]
        uni, bi, where = collections.Counter(), collections.Counter(), collections.defaultdict(set)
        for k, t in enumerate(toks):
            for w in set(t):
                uni[w] += 1
                where[w].add(k)
            for p in set(zip(t, t[1:])):
                bi[p] += 1
        both = []
        for p, c in bi.items():
            j = p[0] + p[1]
            short = min(len(p[0]), len(p[1]))
            if short >= 2 and j not in ("inthe", "tothe") and ((uni[j] >= 2 and len(j) >= 4) or (uni[j] >= 1 and len(j) >= 7 and short >= 3)):
                both.append((p, c))
        self.join = {p for p, c in both if uni[p[0] + p[1]] >= c}
        self.split = {p[0] + p[1]: p for p, _ in sorted(both, key=lambda x: x[1]) if p not in self.join}
        common = collections.defaultdict(list)
        for w, c in uni.items():
            if c >= 8 and len(w) >= 5:
                common[(w[0], len(w))].append(w)
        self.typo = {}
        for w, c in uni.items():
            if c > 2 or len(w) < 6:
                continue
            near = [x for d in (-1, 0, 1) for x in common[(w[0], len(w) + d)] if one_edit(w, x) and x != w + "s" and w != x + "s"]
            for k in where[w]:
                ctx = [x for x in set(toks[k]) if x != w and 2 <= uni[x] <= 60]
                best = max(((sum(len(where[x] & where[z]) > 0 for z in ctx), uni[x], x) for x in near), default=(0, 0, ""))
                if best[0] >= 1:
                    self.typo[(w, titles[k])] = best[2]

    def __call__(self, name):
        s = base = strip_junk(name)
        for m in reversed(list(WORD.finditer(s))):
            fix = self.typo.get((m.group().lower(), base))
            if fix:
                s = s[: m.start()] + fix + s[m.end() :]
        for m in reversed(list(WORD.finditer(s))):
            p = self.split.get(m.group().lower())
            if p and s[m.end() : m.end() + 2].lower() != "'s":
                s = s[: m.start()] + m.group()[: len(p[0])] + " " + m.group()[len(p[0]) :] + s[m.end() :]
        out, pos, q, i = "", 0, list(WORD.finditer(s)), 0
        while i < len(q):
            if i + 1 < len(q) and (q[i].group().lower(), q[i + 1].group().lower()) in self.join and s[q[i].end() : q[i + 1].start()] in (" ", "-"):
                out += s[pos : q[i].end()]
                pos = q[i + 1].start()
                i += 2
            else:
                i += 1
        return out + s[pos:]


if __name__ == "__main__":
    import json
    import sys

    src, dst = sys.argv[1:3]
    d = json.load(open(src))
    clean = Cleaner([r["name"] for r in d["items"]])
    n = 0
    for r in d["items"]:
        c = clean(r["name"])
        n += c != r["name"]
        r["name"] = c
    json.dump(d, open(dst, "w"))
    print(f"[linker-v2] {n} of {len(d['items'])} titles cleaned")
