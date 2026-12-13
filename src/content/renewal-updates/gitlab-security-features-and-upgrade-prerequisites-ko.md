---
updatedAt: "2026-12-13T09:37:53Z"
description: "GitLab 19.0 작업표에서 데이터베이스 전환과 새 기능 활성화는 각각 승인해야 합니다."
---

GitLab 19.0 작업표에서 데이터베이스 전환과 새 기능 활성화는 각각 승인해야 합니다. Self-Managed에서 PostgreSQL 16을 쓰면 19.0 설치 전에 데이터베이스 작업이 필요합니다. PostgreSQL 17이어도 필수 중간 버전과 백그라운드 마이그레이션 완료를 확인하기 전에는 업그레이드 승인을 보류합니다. [5월 21일 GitLab 19.0 발표](https://about.gitlab.com/press/releases/2026-05-21-gitlab-19-extends-intelligent-orchestration-to-close-the-gap-between-writing-code-and-shipping-it/) · [19.0 릴리스 노트](https://docs.gitlab.com/releases/19/gitlab-19-0-released/) · [업그레이드 경로](https://docs.gitlab.com/update/upgrade_paths/)

19.0 기준으로 GitLab.com과 Self-Managed의 Premium·Ultimate는 Secrets Manager 공개 베타 대상입니다. SBOM 기반 의존성 검사는 Ultimate의 GitLab.com·Self-Managed·Dedicated에서 정식 제공됩니다. GitLab은 당시 Secrets Manager가 운영 환경에 적합하지 않을 수 있다고 명시했습니다. 가상 작업표는 모두 Self-Managed입니다. A는 PostgreSQL 16, B는 17이나 경로가 미확인입니다. C는 경로를 확인한 Premium으로 베타 검토 대상이며, D는 경로를 확인한 Ultimate로 두 기능을 서로 다른 단계로 검토할 수 있습니다. 코드의 경로 확인 값은 중간 버전과 마이그레이션 확인을 묶은 값입니다. OS 지원·백업·복구 점검은 실제 작업표에 별도로 남깁니다. [19.0 기능 및 지원 조건](https://docs.gitlab.com/releases/19/gitlab-19-0-released/)

후속 이력에서 GitLab은 10월 15일 19.5의 Secrets Manager를 정식 제공으로 전환했습니다. 현재 Self-Managed 운영 문서는 이 기능을 사용하는 작업에 GitLab Runner 19.0 이상이 필요하다고 명시합니다. 가상 작업표의 기능 판정은 목표 버전을 19.0으로 고정한 결과입니다. [19.5 릴리스 노트](https://docs.gitlab.com/releases/19/gitlab-19-5-released/) · [Self-Managed 운영 문서](https://docs.gitlab.com/administration/secrets_manager/)

<figure style="margin-inline:0">
<svg xmlns="http://www.w3.org/2000/svg" width="300" height="136" viewBox="0 0 300 136" style="max-width:100%;height:auto" role="img" aria-label="작업표 → DB와 경로 확인 → 등급별 검토 항목">
<title>작업표 → DB와 경로 확인 → 등급별 검토 항목</title>
<rect x="2" y="2" width="296" height="34" rx="6" fill="#eef5ff" stroke="#426995" />
<text x="150" y="24" text-anchor="middle" font-family="system-ui,sans-serif" font-size="14" fill="#172b46">작업표</text>
<path d="M150 38v9m-4-4 4 4 4-4" fill="none" stroke="#637995" stroke-width="1.5" />
<rect x="2" y="50" width="296" height="34" rx="6" fill="#eef5ff" stroke="#426995" />
<text x="150" y="72" text-anchor="middle" font-family="system-ui,sans-serif" font-size="14" fill="#172b46">DB와 경로 확인</text>
<path d="M150 86v9m-4-4 4 4 4-4" fill="none" stroke="#637995" stroke-width="1.5" />
<rect x="2" y="98" width="296" height="34" rx="6" fill="#eef5ff" stroke="#426995" />
<text x="150" y="120" text-anchor="middle" font-family="system-ui,sans-serif" font-size="14" fill="#172b46">등급별 검토 항목</text>
</svg>
<figcaption>가상 표본의 처리 순서를 위에서 아래로 읽습니다.</figcaption>
</figure>

Python 3에서 아래 가상 입력을 실행한 결과입니다. 입력 데이터와 판정만 확인했습니다.

~~~python
plans = [
    ("A", 16, True, "Ultimate"),
    ("B", 17, False, "Ultimate"),
    ("C", 17, True, "Premium"),
    ("D", 17, True, "Ultimate"),
]

for site, postgres_major, path_checked, tier in plans:
    if postgres_major < 17:
        action = "hold: database"
    elif not path_checked:
        action = "hold: upgrade path"
    else:
        action = "review Secrets Manager beta"
        if tier == "Ultimate":
            action += " and SBOM scanning GA"
    print(site, action)
~~~

~~~text
A hold: database
B hold: upgrade path
C review Secrets Manager beta
D review Secrets Manager beta and SBOM scanning GA
~~~

[2026-06-20 한국어 날짜판의 해당 항목](/ko/digest/2026-06-20/#6-gitlab-190-embeds-agentic-ai-in-secrets-merge-requests-and-supply-chain-security)
