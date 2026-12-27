"""The title reader: a small cross-encoder (MiniLM-L6, ~91 MB) that reads a listing's titles next to a candidate group's titles and says how alike they are."""

import os

import numpy as np

import core

os.environ.setdefault("HF_HUB_OFFLINE", "1")
os.environ.setdefault("TRANSFORMERS_OFFLINE", "1")


def score(model_dir, L, R, rows, threads, batch=128, text=None, bf16=False):
    """logit per row of R; NaN for rows that were not asked for. bf16: faster where the CPU has it, for training runs only"""
    import torch
    from transformers import AutoModelForSequenceClassification, AutoTokenizer

    torch.set_num_threads(threads)
    text = text or core.ReaderText(L)
    T = AutoTokenizer.from_pretrained(model_dir)
    M = AutoModelForSequenceClassification.from_pretrained(model_dir).eval()
    A = [text.anchor(R.a[r]) for r in rows]
    B = [text.group(R.a[r], L.canon[R.b[r]]) for r in rows]
    order = np.argsort([len(a) + len(b) for a, b in zip(A, B)], kind="stable")
    out = np.full(R.n, np.nan)
    with torch.inference_mode(), torch.autocast("cpu", dtype=torch.bfloat16, enabled=bf16):
        for z in range(0, len(order), batch):
            q = order[z : z + batch]
            x = T([A[k] for k in q], [B[k] for k in q], padding=True, truncation=True, max_length=text.MAX_TOKENS, return_tensors="pt")
            out[np.asarray(rows)[q]] = M(**x).logits[:, 0].float().numpy()
    return out
