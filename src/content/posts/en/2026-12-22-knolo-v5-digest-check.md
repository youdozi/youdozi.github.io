---
{
  "language": "en",
  "translationKey": "2026-12-22-knolo-v5-digest-check",
  "routeSlug": "2026-12-22-knolo-v5-digest-check",
  "title": "Why plain SHA-256 fails on a Knolo V5 Knowledge Image in Python",
  "description": "Reproduce domain-separated SHA-256 digests and dual superblock selection on Knolo’s 1,848-byte V5 fixture using only the Python standard library.",
  "categories": [
    "ai"
  ],
  "tags": [
    "knolo",
    "python",
    "sha256",
    "verification"
  ],
  "kind": "post",
  "publishedAt": "2026-12-22T17:00:00+09:00",
  "reviewedAt": "2026-12-22",
  "reviewStatus": "source-audited",
  "reviewScope": "Verified superblock, segment and commit digests plus five failure cases on Knolo’s 1,848-byte V5 fixture with Python 3.13.0.",
  "reviewSources": [
    "https://github.com/HiveForensics-AI/knolo-core/blob/386962ea771253944ed2f33ac99b098270770d76/spec/KIP-0001-v5-container.md",
    "https://github.com/HiveForensics-AI/knolo-core/blob/386962ea771253944ed2f33ac99b098270770d76/spec/KIP-0003-canonical-encoding.md",
    "https://github.com/HiveForensics-AI/knolo-core/blob/386962ea771253944ed2f33ac99b098270770d76/conformance/v5/golden.json",
    "https://github.com/HiveForensics-AI/knolo-core/blob/386962ea771253944ed2f33ac99b098270770d76/conformance/v5/knowledge-image-v5.fixture.base64"
  ]
}
---

If `hashlib.sha256` fails against every 32-byte digest in a Knolo V5 Knowledge Image, the file is probably intact—your hash input is missing its prefix. **Knolo V5 prepends `knolo:<domain>:v1\0` (including the trailing NUL byte) before hashing.** Plain SHA-256 mismatches the superblock, every segment header and the commit digest.

## The same payload uses different domains

Knolo’s [KIP-0001 container spec](https://github.com/HiveForensics-AI/knolo-core/blob/386962ea771253944ed2f33ac99b098270770d76/spec/KIP-0001-v5-container.md) and [KIP-0003 encoding spec](https://github.com/HiveForensics-AI/knolo-core/blob/386962ea771253944ed2f33ac99b098270770d76/spec/KIP-0003-canonical-encoding.md) fix the V5 binary layout. A 16-byte header (`KNLOV5\0\0`) is followed by two 128-byte superblocks at offsets 16 and 144. Segments start at offset 272 with a 48-byte header and payload concatenated without padding.

Two rules matter when writing a reader. First, pick the valid superblock with the highest generation; ignore an empty or invalid newer slot. Second, the same 829-byte commit payload (`kind=3`) is hashed twice under different domains: `knolo:segment:v1\0` for its segment header and `knolo:commit:v1\0` for the superblock’s `commitDigest`.

![Plain SHA-256 fails on the header, dual superblocks and three segments, while domain-prefixed SHA-256 with a trailing NUL byte matches each target.](/assets/img/architecture/2026-12-22-knolo-v5-digest-check-en.svg)

## Verify the 1,848-byte public fixture

Download the pinned [V5 fixture](https://github.com/HiveForensics-AI/knolo-core/blob/386962ea771253944ed2f33ac99b098270770d76/conformance/v5/knowledge-image-v5.fixture.base64) in an empty directory. Save the Python script as `verify_v5.py` alongside it and run `python3 verify_v5.py`. It uses only the standard library.

```bash
curl -fsSLO https://raw.githubusercontent.com/HiveForensics-AI/knolo-core/386962ea771253944ed2f33ac99b098270770d76/conformance/v5/knowledge-image-v5.fixture.base64
```

```python
import base64
import hashlib
import struct
from pathlib import Path

raw = base64.b64decode(Path("knowledge-image-v5.fixture.base64").read_text(encoding="ascii"))

def digest(domain, payload):
    return hashlib.sha256(f"knolo:{domain}:v1\0".encode("ascii") + payload).digest()

magic, ver, flags, sb_size, reserved = struct.unpack_from("<8sHHHH", raw, 0)
assert (magic, ver, flags, sb_size, reserved) == (b"KNLOV5\0\0", 5, 0, 128, 0)

active = None
for slot, off in enumerate((16, 144)):
    sb = raw[off : off + 128]
    sb_magic, gen, c_off, c_len, c_dig, s_root, sb_dig = struct.unpack("<8sQQQ32s32s32s", sb)
    plain_ok = hashlib.sha256(sb[:96]).digest() == sb_dig
    domain_ok = sb_magic == b"KNLOSB1\0" and digest("superblock", sb[:96]) == sb_dig
    print(f"sb[{slot}] gen={gen} plain={plain_ok} domain={domain_ok}")
    if domain_ok and (active is None or gen > active[0]):
        active = (gen, c_off, c_len, c_dig, s_root)

assert active is not None
gen, c_off, c_len, c_dig, s_root = active

pos, seen = 272, set()
while pos < len(raw):
    s_magic, kind, s_ver, s_flags, p_len, s_dig = struct.unpack_from("<4sBBHQ32s", raw, pos)
    assert s_magic == b"KSEG" and pos + 48 + p_len <= len(raw)
    if kind in (1, 2, 3):
        assert kind not in seen
    payload = raw[pos + 48 : pos + 48 + p_len]
    plain_ok = hashlib.sha256(payload).digest() == s_dig
    domain_ok = digest("segment", payload) == s_dig
    print(f"seg kind={kind} off={pos} len={p_len} plain={plain_ok} domain={domain_ok}")
    if kind == 3:
        assert pos == c_off and 48 + p_len == c_len
        commit_ok = digest("commit", payload) == c_dig
        print(f"commit plain={hashlib.sha256(payload).digest() == c_dig} domain={commit_ok}")
    seen.add(kind)
    pos += 48 + p_len

assert pos == len(raw) and {1, 2, 3}.issubset(seen)
print("stateRoot", "sha256-" + s_root.hex())
```

![In Python 3.13.0, plain is False on every line while domain is True for sb[0], all three segments and commit, ending with the golden stateRoot.](/assets/img/architecture/2026-12-22-knolo-v5-digest-check-terminal.png)

In Python 3.13.0, the decoded fixture is 1,848 bytes. `sb[0]` (`gen=1`) passes under `knolo:superblock:v1\0`, while `sb[1]` is zero-filled and skipped. All three segments (`kind=1` 119B, `kind=2` 484B, `kind=3` 829B) and the commit payload at offset 971 print `plain=False` and `domain=True`. Both the printed `stateRoot` (`sha256-bc419264...`) and the superblock’s `commitDigest` (`sha256-7a6ed0a7...`) match [golden.json](https://github.com/HiveForensics-AI/knolo-core/blob/386962ea771253944ed2f33ac99b098270770d76/conformance/v5/golden.json) byte for byte.

## Missing NUL bytes and torn-write fallback

I tested five failure cases against the same bytes. Dropping the trailing `\0` (`knolo:superblock:v1`), hashing the commit payload under `segment` instead of `commit`, or flipping one bit in the commit payload all fail verification. Writing a higher generation (`gen=2`) with an invalid digest into `sb[1]` leaves `domain_ok` as `False`, so the reader keeps the valid `sb[0]` (`gen=1`).

This script checks container bounds and domain-separated digests only. It does not decode canonical CBOR payloads, recompute `stateRoot` from inner maps, run the TypeScript or Rust runtimes, or mount the image over MCP.

[Related exercise · Why a phrase disappears from a meeting transcript](/en/posts/2026-12-21-anarlog-transcript-search/)
