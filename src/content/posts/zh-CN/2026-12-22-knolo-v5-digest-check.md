---
{
  "language": "zh-CN",
  "translationKey": "2026-12-22-knolo-v5-digest-check",
  "routeSlug": "2026-12-22-knolo-v5-digest-check",
  "title": "为什么直接算 SHA-256 总是对不上 Knolo V5 知识镜像？用 Python 核对域前缀",
  "description": "用 Knolo V5 的 1,848 字节公开样本复现普通 SHA-256 全部不匹配的原因，并用 Python 标准库校验域前缀与双超级块。",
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
  "publishedAt": "2026-12-22T17:10:00+09:00",
  "reviewedAt": "2026-12-22",
  "reviewStatus": "source-audited",
  "reviewScope": "在 Python 3.13.0 中核对 Knolo V5 公开样本（1,848 字节）的超级块、段、提交摘要及 5 项失败边界。",
  "reviewSources": [
    "https://github.com/HiveForensics-AI/knolo-core/blob/386962ea771253944ed2f33ac99b098270770d76/spec/KIP-0001-v5-container.md",
    "https://github.com/HiveForensics-AI/knolo-core/blob/386962ea771253944ed2f33ac99b098270770d76/spec/KIP-0003-canonical-encoding.md",
    "https://github.com/HiveForensics-AI/knolo-core/blob/386962ea771253944ed2f33ac99b098270770d76/conformance/v5/golden.json",
    "https://github.com/HiveForensics-AI/knolo-core/blob/386962ea771253944ed2f33ac99b098270770d76/conformance/v5/knowledge-image-v5.fixture.base64"
  ]
}
---

对 Knolo V5 知识镜像（Knowledge Image）切片后调用 `hashlib.sha256`，结果与头部保存的 32 字节摘要一个都对不上时，通常不是文件损坏，而是哈希输入少了域前缀。**Knolo V5 会在原始字节前拼接 `knolo:<domain>:v1\0`（包含末尾 NUL 字节），再计算 SHA-256。**直接对原始字节做 SHA-256，在超级块、段头和提交摘要处都会失败。

## 同一段载荷在不同位置使用不同域

Knolo 的 [KIP-0001 容器规范](https://github.com/HiveForensics-AI/knolo-core/blob/386962ea771253944ed2f33ac99b098270770d76/spec/KIP-0001-v5-container.md)和 [KIP-0003 编码规范](https://github.com/HiveForensics-AI/knolo-core/blob/386962ea771253944ed2f33ac99b098270770d76/spec/KIP-0003-canonical-encoding.md)规定了 V5 的二进制布局：前 16 字节是文件头（`KNLOV5\0\0`），偏移 16 和 144 处各放一个 128 字节超级块，偏移 272 起紧密排列由 48 字节段头与载荷组成的各个段。

编写读取器时要抓住两点。第一，从两个超级块中挑选摘要有效且代数（generation）最高的槽位，忽略空白或损坏的较新槽位。第二，提交段（`kind=3`）同一份 829 字节载荷会按两个域分别校验：段头摘要使用 `knolo:segment:v1\0`，超级块的 `commitDigest` 使用 `knolo:commit:v1\0`。

![在 16 字节文件头、双超级块与 3 个段中，直接 SHA-256 全部不匹配，拼接带 NUL 字节的域前缀后全部通过校验。](/assets/img/architecture/2026-12-22-knolo-v5-digest-check-zh-CN.svg)

## 用 1,848 字节公开样本本地复现

在空目录中下载固定提交的 [V5 公开样本](https://github.com/HiveForensics-AI/knolo-core/blob/386962ea771253944ed2f33ac99b098270770d76/conformance/v5/knowledge-image-v5.fixture.base64)。将下面代码保存为同目录下的 `verify_v5.py`，运行 `python3 verify_v5.py`。脚本只使用 Python 标准库。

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

![Python 3.13.0 输出显示 plain 全部为 False，domain 在 sb[0]、三个段和 commit 中均为 True，末尾 stateRoot 与 golden.json 一致。](/assets/img/architecture/2026-12-22-knolo-v5-digest-check-terminal.png)

在 Python 3.13.0 中，Base64 解码后的样本共 1,848 字节。`sb[0]`（`gen=1`）通过了 `knolo:superblock:v1\0` 校验，全零填充的 `sb[1]` 被跳过。三个段（`kind=1` 119B、`kind=2` 484B、`kind=3` 829B）以及偏移 971 处的提交载荷均输出 `plain=False`、`domain=True`。输出的 `stateRoot`（`sha256-bc419264...`）与超级块中的 `commitDigest`（`sha256-7a6ed0a7...`）和 [golden.json](https://github.com/HiveForensics-AI/knolo-core/blob/386962ea771253944ed2f33ac99b098270770d76/conformance/v5/golden.json) 逐字节一致。

## 遗漏 NUL 字节与损坏槽位的回退边界

基于同一份样本，我还核对了 5 项失败条件：去掉前缀末尾的 `\0`（`knolo:superblock:v1`）、用 `segment` 域计算提交载荷去比对 `commitDigest`，或翻转提交载荷的首字节 1 位，都会导致校验失败。如果向 `sb[1]` 写入更高的代数（`gen=2`）但摘要无效，`domain_ok` 为 `False`，读取器会保留有效的 `sb[0]`（`gen=1`）。

本脚本只验证容器边界与域分离摘要，没有解码段内的规范 CBOR（Canonical CBOR）载荷，也没有从内部映射重算 `stateRoot`，未运行 TypeScript 或 Rust 运行时，也未测试 MCP 挂载。

[相关练习 · 会议记录里明明有这句话，为什么搜不到](/zh-CN/posts/2026-12-21-anarlog-transcript-search/)
