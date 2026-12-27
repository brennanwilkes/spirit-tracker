"""Embedding vectors for the listing texts of a work folder. encode.py <work> <encoder folder> full|solo|extra ...

full / solo: a field of texts.jsonl, one vector per listing. extra: the texts of group mates with the anchor cut out (training only), from pairs.*.jsonl.
"""

import glob
import json
import os
import sys

os.environ.setdefault("HF_HUB_OFFLINE", "1")
os.environ.setdefault("TRANSFORMERS_OFFLINE", "1")

import core


def main():
    from sentence_transformers import SentenceTransformer

    work, model, *fields = sys.argv[1:]
    enc = SentenceTransformer(model)
    enc.eval()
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
        v = enc.encode(uniq, batch_size=256, convert_to_numpy=True, normalize_embeddings=True).astype("float32")
        v[[at[t] for t in texts]].tofile(f"{work}/{f}.f32")
        print(f"[linker-v2] {f}: {len(texts)} texts, {len(uniq)} different")


if __name__ == "__main__":
    main()
