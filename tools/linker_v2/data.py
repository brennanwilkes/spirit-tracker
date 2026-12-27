"""Reading a work folder written by pairs.mjs + encode.py into core.Listings and core.Rows."""

import glob
import json
import os

import numpy as np

import core


class Work:
    def __init__(self, work, index, model, anchor_feed=False):
        """work: folder with texts.jsonl, anchors.json, full.f32, pairs.*.jsonl, feat.*.f32; index: the cleaned index.json; model: folder with dictionary.json, feed.json"""
        self.texts = core.read_jsonl(f"{work}/texts.jsonl")
        self.rows = json.load(open(index))["items"]
        self.anchors = json.load(open(f"{work}/anchors.json"))
        dic = core.Dictionary(json.load(open(f"{model}/dictionary.json")))
        self.listings = lambda canon: core.Listings(self.texts, self.rows, canon, dic, json.load(open(f"{model}/feed.json")), anchor_feed)
        self.L = self.listings([t["canon"] for t in self.texts])
        P, F = [], []
        shards = len(glob.glob(f"{work}/pairs.*.jsonl"))
        keys = json.load(open(f"{work}/keys.json")) if os.path.exists(f"{work}/keys.json") else {"keys": [], "rev": []}
        self.keys = keys["keys"] + keys["rev"]
        self.n_live = len(keys["keys"])
        for s in range(shards):
            p = core.read_jsonl(f"{work}/pairs.{s}.jsonl")
            f = np.fromfile(f"{work}/feat.{s}.f32", "float32").reshape(-1, max(1, len(self.keys)))
            if len(p) != len(f):
                raise ValueError(f"shard {s}: {len(p)} pairs but {len(f)} feature rows")
            P += p
            F.append(f)
        self.pairs = P
        self.I, self.J = np.array([p["i"] for p in P], int), np.array([p["j"] for p in P], int)
        self.X = np.concatenate(F) if F else np.zeros((0, 1), np.float32)
        if P:
            self.embed = keys["keys"].index("embedCos")
            self._cosine(work)

    def _cosine(self, work):
        v = lambda n: np.fromfile(f"{work}/{n}.f32", "float32").reshape(-1, 384)
        full = v("full")
        solo = v("solo") if self.anchors["training"] else full
        cos = np.einsum("ij,ij->i", solo[self.I], full[self.J])
        if self.anchors["training"]:  # the text of a mate once the anchor is cut out of its group
            ex = {t: k for k, t in enumerate(json.loads(x) for x in open(f"{work}/extra.txt"))}
            q = np.array([k for k, p in enumerate(self.pairs) if "t" in p], int)
            cos[q] = np.einsum("ij,ij->i", solo[self.I[q]], v("extra")[[ex[self.pairs[k]["t"]] for k in q]])
        self.X[:, self.embed] = cos
