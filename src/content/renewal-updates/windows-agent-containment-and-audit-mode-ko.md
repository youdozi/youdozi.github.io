---
updatedAt: "2026-12-13T09:36:40Z"
description: "MXC 격리를 배포하기 전에 감사 기록과 강제 모드의 결과를 따로 보관하세요."
---

MXC 격리를 배포하기 전에 감사 기록과 강제 모드의 결과를 따로 보관하세요. 읽기에 성공한 감사 기록은 앱에 필요한 접근을 찾는 자료입니다. 같은 접근을 운영 정책이 허용하거나 막는다는 증거에는 강제 모드에서 수집한 기록이 필요합니다.

Microsoft는 6월 2일 MXC SDK를 Windows와 WSL 에이전트용 정책 기반 실행 계층의 초기 미리보기로 소개했습니다. 당시 Linux 컨테이너 지원과 MXC 클라우드 연동은 향후 작업이었습니다. 현재 저장소 문서에는 정책 작성에 쓰는 감사 모드와, 차단을 유지하면서 근거를 기록하는 학습 모드가 별도로 나옵니다. 실제 적용 범위는 실험 대상 Windows 빌드와 백엔드에 맞춰 확인해야 합니다. [6월 2일 Microsoft 발표](https://blogs.windows.com/windowsdeveloper/2026/06/02/windows-platform-security-for-ai-agents/) · [MXC 저장소의 감사·학습 모드](https://github.com/microsoft/mxc) · [InfoQ 보도](https://www.infoq.com/news/2026/06/windows-security-agents/) · [6월 20일 날짜판의 해당 항목](/ko/digest/2026-06-20/#5-windows-platform-security-and-the-race-to-secure-ai-agents)

검토 시점의 MXC 저장소는 `--audit`가 분석 대상 작업의 샌드박스 보안을 모두 끄므로 신뢰하지 않는 코드를 실행하는 데 절대 사용하지 말라고 경고한다. 정책 작성을 위한 감사 모드는 격리 보장을 의미하지 않는다.

## 같은 정책에서 기대한 접근과 실제 관찰 대조

<figure><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 280 122" width="280" height="122" role="img" aria-label="모드·정책 ID·접근 기록 → 강제 모드에서 기대값 대조 → 기록 용도 또는 일치 판정" style="max-width:100%;height:auto;color:inherit"><title>모드·정책 ID·접근 기록 → 강제 모드에서 기대값 대조 → 기록 용도 또는 일치 판정</title><rect x="1" y="1" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="22" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">모드·정책 ID·접근 기록</text><path d="M140 33v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="45" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="66" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">강제 모드에서 기대값 대조</text><path d="M140 77v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="89" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="110" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">기록 용도 또는 일치 판정</text></svg><figcaption>대상 정책을 강제한 기록에서 기대한 접근 결과와 실제 관찰을 대조합니다.</figcaption></figure>

가상 표본은 정책 식별자와 허용·차단 기록을 이미 수집했다고 가정합니다. 감사 모드의 허용 기록은 정책 작성에만 씁니다. 강제 모드라 해도 이전 정책으로 남긴 기록이나 차단 예상 작업을 허용한 기록은 배포 근거에서 제외합니다. 여기서는 결과 기록을 분류하며 Windows나 MXC를 실행하지 않았습니다.

~~~python
target = "policy-2"
records = [
    ("audit", target, "deny", "allow"),
    ("enforce", "policy-1", "deny", "deny"),
    ("enforce", target, "deny", "allow"),
    ("enforce", target, "deny", "deny"),
    ("enforce", target, "allow", "allow"),
]
for mode, policy, expected, observed in records:
    if mode != "enforce":
        result = "authoring only"
    elif policy != target:
        result = "different policy"
    elif observed != expected:
        result = "mismatch"
    else:
        result = "matched"
    print(result)
~~~

`python3 windows-agent-containment-and-audit-mode.py`로 Python 3.13에서 가상 표본을 실행한 결과입니다.

~~~text
authoring only
different policy
mismatch
matched
matched
~~~

실제 배포에서는 읽을 수 있어야 하는 테스트 파일과 정책상 접근을 막을 테스트 파일을 같은 정책으로 확인하세요. 둘 중 하나의 관찰이 비면 그 동작은 확인 전입니다. 이 판정은 해당 장치와 정책에서 기록한 접근에만 적용됩니다.
