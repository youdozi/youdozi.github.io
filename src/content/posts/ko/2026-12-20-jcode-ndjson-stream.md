---
{
  "language": "ko",
  "translationKey": "2026-12-20-jcode-ndjson-stream",
  "routeSlug": "2026-12-20-jcode-ndjson-stream",
  "title": "jcode 토큰 사용량이 0으로 보일 때 Python으로 확인할 두 가지",
  "description": "jcode의 공개 NDJSON 두 파일에서 입력 10개와 출력 3개가 0으로 집계되는 상황을 재현합니다. 이벤트 종류를 먼저 고르고 필드 누락과 실제 0을 구별합니다.",
  "categories": [
    "ai"
  ],
  "tags": [
    "jcode",
    "python",
    "ndjson",
    "testing"
  ],
  "kind": "post",
  "publishedAt": "2026-12-20T23:42:01+09:00",
  "reviewedAt": "2026-12-20",
  "reviewStatus": "source-audited",
  "reviewScope": "Python 3.13.0으로 두 공개 예제와 누락·충돌·자료형 예외를 확인했습니다.",
  "reviewSources": [
    "https://github.com/1jehuang/jcode/blob/bb44cfbd88fe090e6913c3120337111bd0f6310f/docs/fixtures/bridge-v1/legacy.ndjson",
    "https://github.com/1jehuang/jcode/blob/bb44cfbd88fe090e6913c3120337111bd0f6310f/docs/fixtures/bridge-v1/named.ndjson",
    "https://github.com/ndjson/ndjson-spec"
  ]
}
---

토큰 집계표에 입력과 출력이 모두 0으로 찍혔다면 먼저 원본 로그 한 줄을 확인하세요. jcode의 두 예제 중 하나에서 `get("input", 0)`은 입력 토큰 10개를 놓쳤습니다. **이벤트 종류를 먼저 확인하고, 그 안에서 필드 이름을 대조하면** 두 파일 모두 입력 10개와 출력 3개를 읽을 수 있습니다.

## 같은 output이 어떤 줄에서는 문자열인 이유

코딩 도구 jcode의 [legacy 예제](https://github.com/1jehuang/jcode/blob/bb44cfbd88fe090e6913c3120337111bd0f6310f/docs/fixtures/bridge-v1/legacy.ndjson)와 [named 예제](https://github.com/1jehuang/jcode/blob/bb44cfbd88fe090e6913c3120337111bd0f6310f/docs/fixtures/bridge-v1/named.ndjson)를 열어 보세요. 두 파일 모두 첫 줄은 도구 실행이 끝났다는 `tool_done` 이벤트입니다. 여기서 `output`은 도구가 읽은 텍스트입니다. 두 번째 줄의 `token_usage`에 와서야 토큰 수가 나옵니다. 키 이름만 보고 모든 줄의 output을 더하면 문자열까지 집계에 들어갑니다.

[NDJSON 규격](https://github.com/ndjson/ndjson-spec)에서는 줄 단위로 JSON을 구분합니다. 첫 줄 문자열에 보이는 `\n`은 JSON 안에서 이스케이프한 줄바꿈입니다. 파일의 실제 줄바꿈에서 먼저 나누고 각 줄을 파싱하세요. 두 파일 모두 버전 값이 `v=1`이라서 버전만으로 필드 이름을 결정할 수도 없습니다.

![도구 출력은 건너뛰고 사용량 이벤트에서 두 표기 중 하나를 읽으면 각 파일에서 입력 10개와 출력 3개가 나옵니다.](/assets/img/architecture/2026-12-20-jcode-ndjson-stream-ko.svg)

## 같은 파일로 두 읽기 방식 비교하기

빈 폴더에서 아래 명령으로 예제 두 개를 내려받으세요. 이어지는 코드를 같은 폴더의 probe.py에 저장하고 `python3 probe.py`를 실행합니다. Python 표준 라이브러리만 사용합니다.

```bash
base=https://raw.githubusercontent.com/1jehuang/jcode/bb44cfbd88fe090e6913c3120337111bd0f6310f/docs/fixtures/bridge-v1
curl -fsSLO "$base/legacy.ndjson"
curl -fsSLO "$base/named.ndjson"
```

```python
import json
from pathlib import Path

def count(event, key):
    values = [event[k] for k in (key, key + "_tokens") if k in event]
    if not values or any(type(v) is not int or v < 0 for v in values):
        raise ValueError(key)
    if len(set(values)) != 1:
        raise ValueError("conflict: " + key)
    return values[0]

for name in ("legacy", "named"):
    rows = Path(name + ".ndjson").read_text(encoding="utf-8").split("\n")
    events = [json.loads(line) for line in rows if line.strip()]
    usage = [e for e in events if e["ev"] == "token_usage"]
    assert len(usage) == 1
    e = usage[0]
    print(name, "events", len(events))
    print("old only", e.get("input", 0), e.get("output", 0))
    print("checked", count(e, "input"), count(e, "output"))
```

![Python 실행 결과에서 기존 키만 읽으면 named가 0과 0으로 나오고 검사 후에는 양쪽 모두 10과 3입니다.](/assets/img/architecture/2026-12-20-jcode-ndjson-stream-terminal.png)

Python 3.13.0에서 각 파일은 이벤트 두 건으로 읽혔습니다. 기존 키만 읽는 old only는 legacy에서 10과 3, named에서 0과 0을 출력했습니다. named의 키는 input_tokens와 output_tokens이기 때문입니다. checked는 두 파일 모두 10과 3을 출력했습니다. 같은 상황을 표현한 두 예제라서 결과를 합산하지 않습니다.

## 기본값을 0으로 두지 않는 이유

입력이 실제 0이면 그대로 보존해야 합니다. 두 이름에 모두 0을 넣어도 함수는 0을 한 번만 반환했습니다. 두 값이 1과 2로 다르거나 키가 모두 없을 때는 ValueError가 발생했습니다. 음수, 문자열, 참값도 거부했습니다. Python에서 bool은 int의 하위 클래스라서 정확한 자료형을 검사했습니다.

이 코드는 파일마다 사용량 이벤트가 한 건인 예제를 위한 검사기입니다. 실제 로그에 여러 건이 있다면 각 값이 누적치인지 증분인지 먼저 확인하세요. 캐시 입력 필드는 따로 더하지 않았고 모델 호출이나 실제 청구 금액은 검증하지 않았습니다.

[관련 실습 · AG-UI 스트리밍 메시지 조립하기](/ko/posts/2026-12-20-ag-ui-text-delta/)
