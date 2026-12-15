"""Reproduce article 18 with Qwen2.5-7B-Instruct, without running a full model.

    python -m pip install numpy==2.3.5 tokenizers==0.21.4
    python verify_show18.py --online
    python verify_show18.py --local /path/to/Qwen2.5-7B-Instruct

Online mode reads only metadata, the tokenizer and selected byte ranges (~10 MB).
The model is read-only. No weights are written to disk. See the article for scope.
"""
import argparse
import hashlib
import json
import math
import struct
from collections import Counter
from pathlib import Path
from urllib.request import Request, urlopen

import numpy as np
from tokenizers import Tokenizer

BASE = "https://modelscope.cn/models/Qwen/Qwen2.5-7B-Instruct/resolve/master/"
HEADERS = [
    "24ce65896dba011b065dd8fcbf877559a6701fe80516f7d4d039d082147cb2e8",
    "69f0c2c87ae06b271181d6964cf235aa9ce7931f64cde7a1a5511ba16070c739",
    "a859e7527f6cf5f144667f65c356c01374f95ed56f40cbe6dca4cb7752164066",
    "181209f962ac9f71cb2bf72adbd5727cf4fbbd646cf80558576ccb5c13e75b71",
]
PROMPTS = ["钥匙在红盒，手机在蓝盒。" + q + "在哪个盒子里？" for q in ("钥匙", "手机")]


def read(root, name, start=0, size=None):
    """Limit reads and reject servers that ignore the Range header."""
    if Path(name).name != name:
        raise ValueError("Unexpected file name")
    if root is not None:
        with (root / name).open("rb") as f:
            f.seek(start)
            data = f.read(size or 10_000_000)
    else:
        req = Request(BASE + name, headers={"Accept-Encoding": "identity"})
        if size is not None:
            span = f"{start}-{start + size - 1}"
            req.add_header("Range", "bytes=" + span)
        with urlopen(req, timeout=45) as f:
            if size is not None and (f.status != 206 or not f.headers.get(
                    "Content-Range", "").startswith(f"bytes {span}/")):
                raise ValueError("Server did not return the requested slice. Try --local.")
            data = f.read((size or 10_000_000) + 1)
    if size is not None and len(data) != size:
        raise ValueError("Truncated or oversized slice")
    return data


def inspect(root):
    cfg = json.loads(read(root, "config.json"))
    index = json.loads(read(root, "model.safetensors.index.json"))
    raw = read(root, "tokenizer.json")
    if hashlib.sha256(raw).hexdigest() != "c0382117ea329cdf097041132f6d735924b697924d6f6fc3945713e96ce87539":
        raise ValueError("Tokenizer differs from the one used in article 18")
    tok = Tokenizer.from_str(raw.decode("utf-8"))
    tensors, counts = {}, Counter()
    for i, digest in enumerate(HEADERS, 1):
        filename = f"model-{i:05d}-of-00004.safetensors"
        data = read(root, filename, 0, 65536)
        start = 8 + struct.unpack("<Q", data[:8])[0]
        if hashlib.sha256(data[:start]).hexdigest() != digest:
            raise ValueError(f"Header differs from the article: {filename}")
        for key, entry in json.loads(data[8:start]).items():
            if key == "__metadata__":
                continue
            left, right = entry["data_offsets"]
            count = math.prod(entry["shape"])
            assert entry["dtype"] == "BF16" and (right - left) == count * 2
            assert filename == index["weight_map"][key] and key not in tensors
            tensors[key] = (filename, start + left, entry["shape"])
            group = ("FFN" if ".mlp." in key else "Attention" if ".self_attn." in key
                     else "Norm" if "norm" in key else key)
            counts[group] += count
    assert set(tensors) == set(index["weight_map"])
    total = sum(counts.values())
    assert total * 2 == index["metadata"]["total_size"]
    print(f"{len(tensors)} tensors, {total:,} parameters, {2 * total:,} BF16 bytes")
    for k, n in counts.most_common():
        print(f"{k:28} {n:14,}  {100 * n / total:.4f}%")
    dims = [tensors[f"model.layers.0.self_attn.{a}_proj.weight"][2] for a in "qkv"]
    print("Q, K, V weights [out, in]", dims)
    qv = sum(8 * sum(s) for s in (dims[0], dims[2])) * cfg["num_hidden_layers"]
    kv = (2 * cfg["num_hidden_layers"] * cfg["num_key_value_heads"] *
          (cfg["hidden_size"] // cfg["num_attention_heads"]) * 2)
    print(f"LoRA Q+V r=8: {qv:,} trainable weights. BF16 KV bytes/token: {kv:,}")
    return cfg, tok, tensors


def measure(root, cfg, tok, tensors):
    """Recompute only the last query of block 0, head 0, before output projection."""
    def rows(key, offset, count):
        file, start, shape = tensors[key]
        assert offset + count <= shape[0]
        width = math.prod(shape[1:])
        raw = read(root, file, start + 2 * offset * width, 2 * count * width)
        bits = np.frombuffer(raw, dtype="<u2").astype("<u4") << 16
        return bits.view("<f4").astype(np.float64).reshape(count, *shape[1:])

    ids = [tok.encode(p, add_special_tokens=False).ids for p in PROMPTS]
    assert len(ids[0]) == len(ids[1]) == 16
    assert [i for i in range(16) if ids[0][i] != ids[1][i]] == [10]
    table = {n: rows("model.embed_tokens.weight", n, 1)[0] for n in sorted(set(sum(ids, [])))}
    x = np.array([[table[n] for n in seq] for seq in ids])
    prefix = "model.layers.0."
    gain = rows(prefix + "input_layernorm.weight", 0, cfg["hidden_size"])
    u = x * gain / np.sqrt(np.mean(x * x, axis=-1, keepdims=True) + cfg["rms_norm_eps"])
    d = cfg["hidden_size"] // cfg["num_attention_heads"]

    def project(letter):
        name = prefix + "self_attn." + letter + "_proj."
        return u @ rows(name + "weight", 0, d).T + rows(name + "bias", 0, d)

    def rotate(t):
        freq = cfg["rope_theta"] ** (-np.arange(0, d, 2) / d)
        angles = np.outer(np.arange(t.shape[1]), freq)
        c, s = np.cos(angles), np.sin(angles)
        a, b = np.split(t, 2, axis=-1)
        return np.concatenate((a * c - b * s, b * c + a * s), axis=-1)

    q, k, v = rotate(project("q")), rotate(project("k")), project("v")
    # At the last position, the entire prompt is visible. No chat template or padding.
    scores = (k @ q[:, -1, :, None]).squeeze(-1) / math.sqrt(d)
    exp = np.exp(scores - scores.max(axis=-1, keepdims=True))
    weights = exp / exp.sum(axis=-1, keepdims=True)
    out = (weights[:, None, :] @ v).squeeze(1)
    for seq, w, vec in zip(ids, weights, out):
        print(" ".join(tok.decode([n]) for n in seq))
        print("attention (%)", (w * 100).round(6).tolist())
        print("red / blue", w[2] / w[7], "head output [0:4]", vec[:4])
    print("output L2 distance", np.linalg.norm(out[0] - out[1]))
    for word in ("红色", "红盒", "蓝盒"):
        print(word, tok.encode(word, add_special_tokens=False).ids)
    return scores, weights, out


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    group = parser.add_mutually_exclusive_group(required=True)
    group.add_argument("--local", type=Path, help="local model directory")
    group.add_argument("--online", action="store_true", help="request limited ranges from ModelScope")
    args = parser.parse_args()
    measure(args.local, *inspect(args.local))
