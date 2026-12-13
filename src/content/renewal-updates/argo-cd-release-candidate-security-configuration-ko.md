---
updatedAt: "2026-12-13T09:36:40Z"
description: "Argo CD 3.5로 올린 뒤 repo-server 연결과 Git 소스의 서명 확인을 각각 점검하세요."
---

Argo CD 3.5로 올린 뒤 repo-server 연결과 Git 소스의 서명 확인을 각각 점검하세요. 상호 TLS는 연결 양쪽의 신원을 확인합니다. AppProject의 Source Integrity는 어느 소스를 신뢰할지 정합니다. 연결이 성공해도 소스 검증 정책이 적용됐는지는 별도로 확인해야 합니다.

6월 16일 `v3.5.0-rc1`은 사전 릴리스로 repo-server mTLS, Source Integrity의 CLI 설정, ApplicationSet UI를 소개했습니다. 8월 4일 정식 `v3.5.0`에도 repo-server mTLS가 포함됐습니다. 3.5 문서는 repo-server와 연결하는 구성요소에 CA 및 인증서 구성이 필요하다고 설명합니다. 3.4에서 사용하던 GnuPG 검증은 Source Integrity 방식으로 이관해야 하며, 기존 설정은 경고와 함께 한시적으로 동작합니다. 3.5의 Helm 4.2.0은 3.4의 Helm 3.19.4와 같은 차트·값에서도 다른 리소스를 렌더링할 수 있습니다. [6월 16일 rc1 태그](https://github.com/argoproj/argo-cd/releases/tag/v3.5.0-rc1) · [후보 발표](https://blog.argoproj.io/argo-cd-v3-5-release-candidate-02b1fbf7b419) · [8월 4일 정식판](https://github.com/argoproj/argo-cd/releases/tag/v3.5.0) · [3.5 repo-server mTLS](https://argo-cd.readthedocs.io/en/release-3.5/operator-manual/mtls/) · [3.4에서 3.5로 올리기](https://argo-cd.readthedocs.io/en/release-3.5/operator-manual/upgrading/3.4-3.5/) · [InfoQ 보도](https://www.infoq.com/news/2026/06/argocd-supply-chain-security/) · [6월 27일 날짜판의 해당 항목](/ko/digest/2026-06-27/#1-argo-cd-35-tightens-supply-chain-security-with-internal-mtls-and-source-integrity)

## 같은 배포 후보에서 두 증거를 확인

<figure><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 280 122" width="280" height="122" role="img" aria-label="연결·소스 정책·렌더링 기록 → 보안 조건 확인 후 차이 대조 → 보류·렌더 검토·배포 검토" style="max-width:100%;height:auto;color:inherit"><title>연결·소스 정책·렌더링 기록 → 보안 조건 확인 후 차이 대조 → 보류·렌더 검토·배포 검토</title><rect x="1" y="1" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="22" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">연결·소스 정책·렌더링 기록</text><path d="M140 33v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="45" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="66" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">보안 조건 확인 후 차이 대조</text><path d="M140 77v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="89" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="110" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">보류·렌더 검토·배포 검토</text></svg><figcaption>연결과 소스 정책의 증거가 갖춰졌을 때 렌더링 차이를 확인합니다.</figcaption></figure>

가상의 팀은 mTLS와 Git 서명 검증이 모두 필요한 프로젝트만 평가합니다. 이전 방식의 경고를 보고도 검증이 돌아간다고 여긴 첫 후보는 이관 확인이 남았습니다. 둘째는 새 소스 정책의 확인은 있지만 연결 증거가 빠졌습니다. 마지막 두 후보 중 하나는 Helm 렌더링 차이가 남아 있어 따로 검토합니다.

~~~python
candidates = [
    ("A", True, "legacy warning", False),
    ("B", False, "verified", False),
    ("C", True, "verified", True),
    ("D", True, "verified", False),
]
for name, mtls_verified, source_policy, render_diff in candidates:
    if not mtls_verified or source_policy != "verified":
        decision = "hold for security evidence"
    elif render_diff:
        decision = "review render diff"
    else:
        decision = "ready for rollout review"
    print(name, decision)
~~~

`python3 argo-cd-release-candidate-security-configuration.py`로 Python 3.13에서 가상 표본을 실행한 결과입니다.

~~~text
A hold for security evidence
B hold for security evidence
C review render diff
D ready for rollout review
~~~

실제 이관에서는 기존 서명 요구를 먼저 목록으로 만들고, 애플리케이션의 네임스페이스·차트·값·Kubernetes API 버전 입력을 고정해 두 버전의 출력을 비교하세요. 아래 코드는 미리 수집한 가상의 관찰값만 분류합니다. 클러스터나 인증서, 서명, Helm 렌더링을 직접 검사하지 않았습니다.
