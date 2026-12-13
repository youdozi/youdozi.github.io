---
updatedAt: "2026-12-12T16:27:00Z"
description: "Buildkite에서 파이프라인 YAML의 스키마 통과, 비밀값 접근 허용과 실제 빌드 실행을 각각 확인하는 방법입니다."
---

## YAML이 유효해도 비밀값을 읽을 수 있는지 확인하려면

Buildkite MCP 서버 **v1.23.0**은 9월 28일(UTC) `validate_pipeline`을 공개했습니다. 이 도구는 `pipelines` 도구 모음에서 YAML을 공식 스키마와 대조하며 Buildkite API를 호출하지 않습니다. 다음 날 Buildkite는 파이프라인 편집과 연결 클러스터 관리 권한을 가진 사용자가 파이프라인 설정에서 비밀값을 관리할 수 있다고 공지했습니다. 이 비밀값은 클러스터에 속하면서 해당 파이프라인으로 접근이 제한되고, 브랜치·큐·빌드 생성 조건을 추가할 수 있습니다. [MCP 서버 v1.23.0 릴리스](https://github.com/buildkite/buildkite-mcp-server/releases/tag/v1.23.0) · [9월 29일 파이프라인 설정 공지](https://buildkite.com/resources/changelog/414-manage-secrets-from-pipeline-settings/)

스테이징의 `release-check` 파이프라인에 테스트용 `RELEASE_CHECK_TOKEN`을 등록하고, `main` 브랜치와 승인된 큐에서만 해당 비밀값을 사용할 수 있다고 가정합니다. YAML의 `secrets`로 값을 받으려면 에이전트 v3.106.0 이상이 필요합니다. 예제는 비밀값이 주입됐는지 종료 코드로 확인하며 값은 출력하지 않습니다. [Buildkite 비밀값 문서](https://buildkite.com/docs/pipelines/security/secrets/buildkite-secrets) · [접근 정책 문서](https://buildkite.com/docs/pipelines/security/secrets/buildkite-secrets/access-policies)

```yaml
steps:
  - label: "Check release credential"
    command: 'test -n "$$RELEASE_CHECK_TOKEN"'
    secrets:
      - RELEASE_CHECK_TOKEN
```

`pipeline upload`는 환경 변수를 치환합니다. 위 `$$`는 업로드할 때 달러 기호를 남겨 실제 작업 셸이 비밀값을 확인하게 합니다. [Buildkite 업로드 시 변수 치환](https://buildkite.com/docs/agent/cli/reference/pipeline)

| 점검 상황 | 확인할 곳 | 기대 결과 |
| --- | --- | --- |
| 위 YAML을 허용된 스테이징 빌드에 사용 | 업로드 전 `validate_pipeline`, 실제 빌드에서 해당 단계 종료 상태 | 스키마 검사와 비밀값 주입 확인이 모두 통과합니다. |
| `steps`에 단계 목록 대신 불리언 `true`를 지정 | 업로드 전 `validate_pipeline` | 스키마에 맞지 않는 위치와 오류가 반환됩니다. |
| 같은 YAML을 정책에서 제외된 브랜치의 스테이징 빌드에 사용 | 파이프라인 비밀값 접근 정책과 빌드의 비밀값 조회 결과 | 스키마는 통과하고 비밀값은 주입되지 않습니다. |

환경 변수 치환, 플러그인 설정, 단계 키·의존성 참조, 동적 업로드는 스키마 검증 범위 밖입니다. 위 표는 공식 자료에 근거한 예상이며 MCP 도구 또는 Buildkite 빌드의 실행 결과는 포함하지 않았습니다. [v1.23.0 검증 범위](https://github.com/buildkite/buildkite-mcp-server/releases/tag/v1.23.0)

[10월 20일 다이제스트의 Buildkite 정정](/ko/digest/2026-10-20/#1-buildkite-adds-scoped-secrets-and-new-agentic-ci-tools)
