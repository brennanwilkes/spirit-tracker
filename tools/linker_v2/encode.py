"""Embedding vectors for the listing texts of a work folder. encode.py <work> <encoder folder> full|solo|extra ...

LINKER_V2_VECTORS_OUT: also write the vectors by text to this file. LINKER_V2_VECTORS_IN: take the vectors of texts that are in such a file from it.

full / solo: a field of texts.jsonl, one vector per listing. extra: the texts of group mates with the anchor cut out (training only), from pairs.*.jsonl.
"""

import glob
import hashlib
import json
import os
import sys

os.environ.setdefault("HF_HUB_OFFLINE", "1")
os.environ.setdefault("TRANSFORMERS_OFFLINE", "1")

import numpy as np

import core


def key(text):
    return hashlib.sha1(text.encode()).hexdigest()


def fingerprint(model):
    return hashlib.sha1(open(f"{model}/model.safetensors", "rb").read()).hexdigest()


def main():
    from sentence_transformers import SentenceTransformer

    work, model, *fields = sys.argv[1:]
    enc = SentenceTransformer(model)
    enc.eval()
    known, known_file, out_file = {}, os.environ.get("LINKER_V2_VECTORS_IN"), os.environ.get("LINKER_V2_VECTORS_OUT")
    if known_file:
        with np.load(known_file) as z:
            if str(z["model"]) == fingerprint(model):
                known = dict(zip(z["keys"].tolist(), z["vectors"]))
            else:
                print("[linker-v2] stored vectors are from another model, encoding everything")
    listings = core.read_jsonl(f"{work}/texts.jsonl")
    for f in fields:
        if f == "extra":
            texts = sorted({p["t"] for s in glob.glob(f"{work}/pairs.*.jsonl") for p in core.read_jsonl(s) if "t" in p})
            with open(f"{work}/extra.txt", "w") as o:
                o.write("".join(json.dumps(t) + "\n" for t in texts))
        else:
            texts = [t[f] for t in listings]
        uniq = list(dict.fromkeys(texts))
        at = {t: k for k, t in enumerate(uniq)}
        todo = [t for t in uniq if key(t) not in known]
        known.update(zip(map(key, todo), enc.encode(todo, batch_size=256, convert_to_numpy=True, normalize_embeddings=True).astype("float32")))
        v = np.stack([known[key(t)] for t in uniq])
        v[[at[t] for t in texts]].tofile(f"{work}/{f}.f32")
        print(f"[linker-v2] {f}: {len(texts)} texts, {len(uniq)} different, {len(todo)} encoded")
        if out_file and f == "full":
            np.savez(out_file, model=fingerprint(model), keys=np.array([key(t) for t in uniq]), vectors=v)


if __name__ == "__main__":
    main()
