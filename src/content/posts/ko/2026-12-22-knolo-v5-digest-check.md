---
{
  "language": "ko",
  "translationKey": "2026-12-22-knolo-v5-digest-check",
  "routeSlug": "2026-12-22-knolo-v5-digest-check",
  "title": "Knolo V5 지식 이미지의 SHA-256이 계속 틀릴 때, Python으로 도메인 접두사 확인하기",
  "description": "Knolo V5 공개 픽스처 1,848바이트에서 일반 SHA-256이 모두 불일치하는 이유를 재현하고, 도메인 접두사와 이중 슈퍼블록 규칙으로 커밋 다이제스트를 검증합니다.",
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
  "reviewScope": "Python 3.13.0으로 Knolo V5 공개 픽스처(1,848바이트)의 슈퍼블록·세그먼트·커밋 다이제스트와 5가지 실패 경계를 확인했습니다.",
  "reviewSources": [
    "https://github.com/HiveForensics-AI/knolo-core/blob/386962ea771253944ed2f33ac99b098270770d76/spec/KIP-0001-v5-container.md",
    "https://github.com/HiveForensics-AI/knolo-core/blob/386962ea771253944ed2f33ac99b098270770d76/spec/KIP-0003-canonical-encoding.md",
    "https://github.com/HiveForensics-AI/knolo-core/blob/386962ea771253944ed2f33ac99b098270770d76/conformance/v5/golden.json",
    "https://github.com/HiveForensics-AI/knolo-core/blob/386962ea771253944ed2f33ac99b098270770d76/conformance/v5/knowledge-image-v5.fixture.base64"
  ]
}
---

Knolo V5 지식 이미지(Knowledge Image)에서 바이트를 잘라 `hashlib.sha256`을 돌렸는데 헤더의 32바이트 다이제스트와 하나도 맞지 않는다면, 파일이 깨진 게 아니라 해시 입력 형식이 다른 것입니다. **Knolo V5는 원본 바이트 앞에 `knolo:<domain>:v1\0` 접두사(끝의 NUL 바이트 포함)를 붙인 뒤 SHA-256을 계산합니다.** 일반 SHA-256은 슈퍼블록, 세그먼트, 커밋 검증에서 모두 실패합니다.

## 같은 바이트도 위치에 따라 도메인이 다르다

AI 에이전트 간 지식 공유 프레임워크 Knolo의 [KIP-0001 컨테이너 명세](https://github.com/HiveForensics-AI/knolo-core/blob/386962ea771253944ed2f33ac99b098270770d76/spec/KIP-0001-v5-container.md)와 [KIP-0003 인코딩 명세](https://github.com/HiveForensics-AI/knolo-core/blob/386962ea771253944ed2f33ac99b098270770d76/spec/KIP-0003-canonical-encoding.md)는 V5 바이너리 구조를 고정합니다. 16바이트 파일 헤더(`KNLOV5\0\0`) 뒤에 128바이트 슈퍼블록이 오프셋 16과 144에 두 개 놓이고, 오프셋 272부터 48바이트 헤더와 페이로드로 이루어진 세그먼트가 여백 없이 이어집니다.

주목할 지점은 두 가지입니다. 첫째, 슈퍼블록 두 슬롯 중 다이제스트가 통과하면서 세대(generation)가 가장 큰 슬롯을 활성 슈퍼블록으로 고릅니다. 둘째, 커밋 세그먼트(`kind=3`)의 같은 829바이트 페이로드를 세그먼트 헤더 검증에서는 `knolo:segment:v1\0`으로, 슈퍼블록의 `commitDigest` 대조에서는 `knolo:commit:v1\0`으로 각각 해시합니다.

![16바이트 헤더와 이중 슈퍼블록, 3개 세그먼트에서 일반 SHA-256은 모두 실패하고 도메인 접두사와 NUL 바이트를 붙인 경우에만 통과합니다.](/assets/img/architecture/2026-12-22-knolo-v5-digest-check-ko.svg)

## 공개 픽스처 1,848바이트로 직접 검증하기

빈 폴더에서 고정된 커밋의 [V5 공개 픽스처](https://github.com/HiveForensics-AI/knolo-core/blob/386962ea771253944ed2f33ac99b098270770d76/conformance/v5/knowledge-image-v5.fixture.base64)를 내려받으세요. 아래 Python 코드를 같은 폴더에 `verify_v5.py`로 저장하고 `python3 verify_v5.py`를 실행합니다. 표준 라이브러리만 사용합니다.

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

![Python 3.13.0 실행 결과에서 plain은 모든 줄이 False이고 domain은 sb[0], 세그먼트 3개, commit에서 True이며 stateRoot가 golden.json과 일치합니다.](/assets/img/architecture/2026-12-22-knolo-v5-digest-check-terminal.png)

Python 3.13.0에서 Base64 파일을 디코딩한 길이는 1,848바이트였습니다. `sb[0]`은 `gen=1`로 `knolo:superblock:v1\0` 검증을 통과했고, `sb[1]`은 0으로 채워진 빈 슬롯이라 건너뛰었습니다. 세그먼트 세 개(`kind=1` 119B, `kind=2` 484B, `kind=3` 829B)와 오프셋 971의 커밋 페이로드는 모두 `plain=False`, `domain=True`였습니다. 출력된 `stateRoot`(`sha256-bc419264...`)와 슈퍼블록의 `commitDigest`(`sha256-7a6ed0a7...`)는 [golden.json](https://github.com/HiveForensics-AI/knolo-core/blob/386962ea771253944ed2f33ac99b098270770d76/conformance/v5/golden.json)과 바이트 단위로 일치했습니다.

## NUL 바이트 누락과 손상 복구 경계

같은 픽스처로 다섯 가지 실패 조건을 추가로 확인했습니다. 접두사 끝의 `\0`을 빼거나(`knolo:superblock:v1`), 커밋 페이로드에 `segment` 도메인을 넣어 `commitDigest`와 비교하거나, 커밋 페이로드의 첫 바이트를 1비트만 뒤집으면 모두 불일치가 발생했습니다. 반대로 `sb[1]`에 더 높은 세대(`gen=2`)와 잘못된 다이제스트를 심어도 `domain_ok`가 `False`이므로 유효한 `sb[0]`(`gen=1`)이 그대로 유지됩니다.

이 스크립트는 컨테이너 바이트 구조와 도메인 분리 다이제스트를 확인하는 최소 검사기입니다. 세그먼트 내부의 정식 CBOR(Canonical CBOR) 디코딩, 내부 필드로부터 `stateRoot` 재계산, TypeScript·Rust 런타임 실행이나 MCP 마운트는 이 글의 검증 범위에 포함하지 않았습니다.

[관련 실습 · 회의록에 분명히 있는 말이 검색되지 않을 때](/ko/posts/2026-12-21-anarlog-transcript-search/)
