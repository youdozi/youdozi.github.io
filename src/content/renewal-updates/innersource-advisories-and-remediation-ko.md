---
updatedAt: "2026-12-13T09:36:40Z"
description: "Innersource 권고를 게시했다면, 어떤 소비 저장소가 수정 버전으로 배포됐는지 추적하세요."
---

Innersource 권고를 게시했다면, 어떤 소비 저장소가 수정 버전으로 배포됐는지 추적하세요. 업데이트 PR이 병합돼도 운영 서비스에 이전 빌드가 남아 있을 수 있습니다. 알림이 없는 저장소는 의존성 인벤토리에 빠졌을 가능성부터 확인합니다.

GitHub는 7월 8일 기업 내부 권고를 정식 제공한다고 발표했습니다. 현재 문서에서는 활성 GitHub Code Security 또는 GitHub Advanced Security 라이선스를 요구하며, 권고 범위는 특정 조직이 아닌 기업 전체입니다. 관리 문서는 Dependabot이 내부 의존성을 알리고 `fixed` 필드가 사용 가능한 패키지 버전과 일치하면 업데이트 PR을 생성하는 조건을 설명합니다. 공개 권고를 분류하는 검색 편과 달리, 여기서는 기업 내부의 소비 저장소를 따라갑니다. [7월 8일 GitHub 발표](https://github.blog/changelog/2026-07-08-innersource-security-advisories-are-generally-available) · [내부 권고 범위](https://docs.github.com/en/code-security/concepts/vulnerability-reporting-and-management/innersource-advisories) · [내부 권고 관리 문서](https://docs.github.com/en/enterprise-cloud@latest/code-security/how-tos/secure-your-supply-chain/secure-your-dependencies/manage-innersource-advisories) · [GitHub 권고 검색 편](/ko/digest/2026-05-07-github-security-advisory-search/) · [7월 9일 날짜판의 해당 항목](/ko/digest/2026-07-09/#2-innersource-security-advisories-are-generally-available)

## 의존성 수정이 배포됐는지 확인

<figure><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 280 122" width="280" height="122" role="img" aria-label="소비 서비스별 조치 기록 → 관찰·병합·배포 근거 대조 → 범위 확인·대기·조치 확인" style="max-width:100%;height:auto;color:inherit"><title>소비 서비스별 조치 기록 → 관찰·병합·배포 근거 대조 → 범위 확인·대기·조치 확인</title><rect x="1" y="1" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="22" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">소비 서비스별 조치 기록</text><path d="M140 33v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="45" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="66" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">관찰·병합·배포 근거 대조</text><path d="M140 77v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="89" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="110" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">범위 확인·대기·조치 확인</text></svg><figcaption>병합 기록이 있어도 수정 버전을 배포했다는 확인이 남습니다.</figcaption></figure>

가상의 팀은 인벤토리에 있는 세 서비스가 모두 패키지의 영향을 받는다고 가정합니다. 권고에는 수정 버전이 알려져 있습니다. 첫 서비스는 관찰 기록이 없어 범위를 확인해야 하고, 둘째는 수정 PR이 병합됐어도 수정된 빌드의 배포를 기다립니다. 셋째는 해당 빌드로 배포한 기록까지 남았습니다.

~~~python
consumers = [
    ("importer", None),
    ("billing", "merged"),
    ("catalog", "deployed_fixed_build"),
]
for service, evidence in consumers:
    if evidence is None:
        status = "confirm inventory coverage"
    elif evidence == "deployed_fixed_build":
        status = "remediation verified"
    else:
        status = "await fixed deployment"
    print(service, status)
~~~

`python3 innersource-advisories-and-remediation.py`로 Python 3.13에서 가상 표본을 실행한 결과입니다.

~~~text
importer confirm inventory coverage
billing await fixed deployment
catalog remediation verified
~~~

실제 운영에서는 소비 저장소의 관리자와 함께 잠금 파일과 운영 빌드의 구성요소를 대조합니다. 아래 표본의 `deployed_fixed_build`는 그 대조가 끝난 기록을 뜻합니다. 코드는 버전을 비교하거나 GitHub를 호출하지 않습니다.
