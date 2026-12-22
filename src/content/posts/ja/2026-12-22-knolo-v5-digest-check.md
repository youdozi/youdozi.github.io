---
{
  "language": "ja",
  "translationKey": "2026-12-22-knolo-v5-digest-check",
  "routeSlug": "2026-12-22-knolo-v5-digest-check",
  "title": "Knolo V5 知識イメージの SHA-256 が一致しない原因を Python で確認する",
  "description": "Knolo V5 の公開フィクスチャ 1,848 バイトで素の SHA-256 が不一致になる理由を再現し、ドメイン接頭辞と二重スーパーブロックで検証します。",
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
  "reviewScope": "Python 3.13.0 で Knolo V5 公開フィクスチャ 1,848 バイトのスーパーブロック・セグメント・コミット検証と 5 件の失敗条件を確認しました。",
  "reviewSources": [
    "https://github.com/HiveForensics-AI/knolo-core/blob/386962ea771253944ed2f33ac99b098270770d76/spec/KIP-0001-v5-container.md",
    "https://github.com/HiveForensics-AI/knolo-core/blob/386962ea771253944ed2f33ac99b098270770d76/spec/KIP-0003-canonical-encoding.md",
    "https://github.com/HiveForensics-AI/knolo-core/blob/386962ea771253944ed2f33ac99b098270770d76/conformance/v5/golden.json",
    "https://github.com/HiveForensics-AI/knolo-core/blob/386962ea771253944ed2f33ac99b098270770d76/conformance/v5/knowledge-image-v5.fixture.base64"
  ]
}
---

Knolo V5 の Knowledge Image からバイト列を取り出して `hashlib.sha256` を計算しても、ヘッダ内の 32 バイトダイジェストと一致しないことがあります。ファイルの破損ではなく、ハッシュ入力の形式が異なるためです。**Knolo V5 は対象バイトの前に末尾の NUL バイトを含む `knolo:<domain>:v1\0` を付けてから SHA-256 を計算します。**素の SHA-256 はスーパーブロック、セグメント、コミットのすべてで不一致になります。

## 同じペイロードでも場所によってドメインが変わる

Knolo の [KIP-0001 コンテナ仕様](https://github.com/HiveForensics-AI/knolo-core/blob/386962ea771253944ed2f33ac99b098270770d76/spec/KIP-0001-v5-container.md)と [KIP-0003 エンコーディング仕様](https://github.com/HiveForensics-AI/knolo-core/blob/386962ea771253944ed2f33ac99b098270770d76/spec/KIP-0003-canonical-encoding.md)は V5 のバイナリ配置を定めています。先頭 16 バイトのヘッダ (`KNLOV5\0\0`) に続き、オフセット 16 と 144 に 128 バイトのスーパーブロックが 2 つ並びます。オフセット 272 からは 48 バイトヘッダとペイロードで構成されるセグメントがパディングなしで続きます。

読み取り側で押さえる規則は 2 つです。1 つ目は、ダイジェスト検証に通ったスーパーブロックのうち世代 (generation) が最大のスロットを採用することです。2 つ目は、コミットセグメント (`kind=3`) の同じ 829 バイトに対し、セグメントヘッダの照合では `knolo:segment:v1\0` を、スーパーブロックの `commitDigest` 照合では `knolo:commit:v1\0` を使うことです。

![16 バイトヘッダ、二重スーパーブロック、3 つのセグメントで素の SHA-256 は全て不一致となり、NUL 付きドメイン接頭辞を付けた場合のみ一致します。](/assets/img/architecture/2026-12-22-knolo-v5-digest-check-ja.svg)

## 公開フィクスチャ 1,848 バイトを手元で検証する

空のディレクトリでコミットを固定した [V5 公開フィクスチャ](https://github.com/HiveForensics-AI/knolo-core/blob/386962ea771253944ed2f33ac99b098270770d76/conformance/v5/knowledge-image-v5.fixture.base64)を取得します。次の Python コードを同じ場所へ `verify_v5.py` として保存し、`python3 verify_v5.py` を実行します。標準ライブラリのみを使います。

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

![Python 3.13.0 の実行結果では plain がすべて False、domain は sb[0]・3 セグメント・commit で True になり、末尾の stateRoot が golden.json と一致します。](/assets/img/architecture/2026-12-22-knolo-v5-digest-check-terminal.png)

Python 3.13.0 でデコードしたサイズは 1,848 バイトでした。`sb[0]` (`gen=1`) は `knolo:superblock:v1\0` の照合に通り、ゼロ埋めされた `sb[1]` はスキップされました。3 つのセグメント (`kind=1` 119B、`kind=2` 484B、`kind=3` 829B) とオフセット 971 のコミットペイロードはすべて `plain=False`、`domain=True` でした。出力された `stateRoot` (`sha256-bc419264...`) とスーパーブロックの `commitDigest` (`sha256-7a6ed0a7...`) は [golden.json](https://github.com/HiveForensics-AI/knolo-core/blob/386962ea771253944ed2f33ac99b098270770d76/conformance/v5/golden.json) とバイト単位で一致しました。

## NUL バイト欠落と破損スロットの切り分け

同じバイト列で 5 つの失敗条件も確認しました。接頭辞の末尾 `\0` を外す (`knolo:superblock:v1`)、コミットペイロードを `segment` ドメインで計算して `commitDigest` と比べる、コミットペイロードの先頭 1 ビットを反転する操作はいずれも不一致になりました。また、`sb[1]` に大きい世代 (`gen=2`) と不正なダイジェストを書いても `domain_ok` が `False` になるため、有効な `sb[0]` (`gen=1`) が維持されます。

このスクリプトが確認するのはコンテナ境界とドメイン分離ダイジェストまでです。セグメント内部の正規 CBOR (Canonical CBOR) デコード、内部マップからの `stateRoot` 再計算、TypeScript・Rust ランタイムの実行や MCP マウントは検証していません。

[関連実習 · 議事録にあるはずの言葉が検索できない原因を調べる](/ja/posts/2026-12-21-anarlog-transcript-search/)
