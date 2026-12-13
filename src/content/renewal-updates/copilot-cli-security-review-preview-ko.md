---
updatedAt: "2026-12-13T08:29:17Z"
description: "커밋 전 검토에 기록한 기준과 변경 내용이 최종 변경 묶음에 일치하는지 확인합니다."
---

커밋 전 검토 기록을 최종 변경 묶음에 붙이려면, 검토 당시의 기준 리비전과 변경 내용을 최종 후보와 대조하세요. 같은 파일을 고쳤거나, 파일이 추가됐거나, 기준 리비전을 바꿨다면 이전 결과를 최종 범위의 검토로 집계하지 말고 달라진 범위를 확인합니다.

6월 10일 GitHub 발표에서 Copilot CLI의 `/security-review`는 실험 모드를 켜고 현재 로컬 변경을 커밋 전에 검토하는 공개 미리보기였습니다. 현재 CLI 명령 문서도 활성 로컬 코드 변경을 검토 범위로 설명합니다. 명령이 최종 커밋 후보와 같은 파일을 검토했다고 가정할 근거는 이 설명에 없습니다. [6월 10일 CLI 발표](https://github.blog/changelog/2026-06-10-dedicated-security-review-command-now-available-in-copilot-cli) · [현재 CLI 명령 문서](https://docs.github.com/en/copilot/reference/copilot-cli-reference/cli-command-reference) · [6월 11일 날짜판의 해당 항목](/ko/digest/2026-06-11/#4-dedicated-security-review-command-now-available-in-copilot-cli)

## 검토한 묶음과 커밋 후보를 대조하기

<figure><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 280 122" width="280" height="122" role="img" aria-label="검토 당시 기준과 변경 묶음 기록 → 최종 묶음과 지문 대조 → 같은 범위 또는 재검토 필요" style="max-width:100%;height:auto;color:inherit"><title>검토 당시 기준과 변경 묶음 기록 → 최종 묶음과 지문 대조 → 같은 범위 또는 재검토 필요</title><rect x="1" y="1" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="22" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">검토 당시 기준과 변경 묶음 기록</text><path d="M140 33v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="45" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="66" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">최종 묶음과 지문 대조</text><path d="M140 77v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="89" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="110" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">같은 범위 또는 재검토 필요</text></svg><figcaption>파일 내용, 포함 파일, 기준 리비전 중 하나가 달라지면 이전 검토는 그 최종 묶음을 포함하지 않습니다.</figcaption></figure>

예제의 입력은 실제 Git diff가 아닌 팀이 직접 남긴 가상 스냅샷입니다. 기준과 경로별 변경 문자열을 일정하게 직렬화해 지문을 구합니다. 같은 경로라도 내용이 달라진 경우, 새 파일이 들어간 경우, 내용이 같아도 기준이 바뀐 경우를 각각 비교합니다.

~~~python
from hashlib import sha256
from json import dumps

reviewed = {"base": "base-A", "files": {"checkout.conf": "+label=ready"}}
candidates = {
    "unchanged": reviewed,
    "changed": {"base": "base-A", "files": {"checkout.conf": "+label=queued"}},
    "added": {"base": "base-A", "files": {
        "checkout.conf": "+label=ready", "worker.conf": "+jobs=2",
    }},
    "rebased": {"base": "base-B", "files": reviewed["files"]},
}

def fingerprint(snapshot):
    encoded = dumps(snapshot, sort_keys=True, separators=(",", ":")).encode("utf-8")
    return sha256(encoded).hexdigest()

for name, candidate in candidates.items():
    if fingerprint(candidate) == fingerprint(reviewed):
        result = "same scope"
    else:
        result = "review scope changed"
    print(f"{name}: {result}")
~~~

`python3 copilot-cli-security-review-preview.py`로 Python 3.13에서 실행한 결과입니다.

~~~text
unchanged: same scope
changed: review scope changed
added: review scope changed
rebased: review scope changed
~~~

실제 작업에서는 검토자가 확인한 기준 리비전과 변경 내용을 기록하고, 최종 커밋 후보를 그 기록에 대조하세요. 검토 범위를 기록하지 않았다면 일치 판정을 보류합니다. 지문이 일치하면 같은 입력을 검토했다는 근거가 생깁니다. 보안 판정은 별도입니다. 7월 14일 공개 미리보기로 발표된 앱의 활성 작업 세션에서 받은 결과를 인계할 때는 [Copilot 앱 보안 리뷰 편](/ko/digest/2026-07-15-copilot-app-security-review-preview/)에서 근거와 담당자를 기록하는 예를 볼 수 있습니다.
