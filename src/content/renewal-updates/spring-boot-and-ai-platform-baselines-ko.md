---
updatedAt: "2026-12-12T15:11:43Z"
description: "Spring Boot 4.0을 유지한 Spring AI 2.0 도입과 Boot 4.1을 함께 올리는 조건을 비교하고, 임베딩과 JSON 응답의 점검 순서를 설명합니다."
---

## Boot 4.0에서 먼저 올릴 수 있는 경우

Spring Boot 4.0을 쓰는 상담 서비스에서 Spring AI 2.0의 구조화 응답을 도입한다면, Boot 4.0을 유지한 채 AI 라이브러리부터 검증할 수 있습니다. Spring AI 2.0의 공식 지원 범위는 Boot 4.0.x와 4.1.x입니다. 예를 들어 서비스 간 gRPC를 이번에 도입하고 Boot의 gRPC 구성을 사용하려는 팀이라면, 여기에 Boot 4.1 전환도 포함할 이유가 생깁니다. 아래 버전은 2026년 6월 당시의 판단 사례입니다. [Spring AI 2.0 시작 문서](https://github.com/spring-projects/spring-ai/blob/v2.0.0/spring-ai-docs/src/main/antora/modules/ROOT/pages/getting-started.adoc) · [Spring Boot 4.1 릴리스 노트](https://github.com/spring-projects/spring-boot/wiki/Spring-Boot-4.1-Release-Notes)

| 기존 서비스의 조건 | 검토할 버전 조합 | 다음 변경을 결정할 기준 |
| --- | --- | --- |
| Boot 4.0.7, 새 Boot 기능이 필요 없음 | Boot 4.0.7 + Spring AI 2.0.0 | 모델 요청과 응답 계약이 통과하면 Boot 전환을 별도 변경으로 남깁니다. |
| Boot 4.0.7, 새 gRPC 서버를 Boot에서 구성 | Boot 4.1.0 + Spring AI 2.0.0 | Boot 변경을 분리해 gRPC 서버 시작과 클라이언트 연결을 확인합니다. |
| Boot 3.x, 공용 사내 스타터가 아직 Boot 3에 의존 | Boot 4 호환화 후 Spring AI 2.0.0 | 먼저 공용 스타터의 자동 구성과 JSON 직렬화를 Boot 4에서 검증합니다. 3.x에 AI 2.0만 추가하는 조합은 공식 지원 범위 밖입니다. |

Boot 4로 넘어갈 때는 Java 17 이상을 유지하고, Spring Framework는 Boot의 의존성 관리에 맡기는 편이 버전 충돌을 찾기 쉽습니다. Maven이라면 기존 Boot parent 또는 BOM을 기준으로 잡고 `spring-ai-bom`을 가져와 AI 모듈 버전을 맞춥니다. 그 상태에서 사내 스타터가 Spring Framework나 Jackson을 개별 버전으로 덮어쓰는지 확인하세요. [Boot 4.0 이전 가이드](https://github.com/spring-projects/spring-boot/wiki/Spring-Boot-4.0-Migration-Guide) · [Spring AI 2.0 BOM 설정](https://github.com/spring-projects/spring-ai/blob/v2.0.0/spring-ai-docs/src/main/antora/modules/ROOT/pages/getting-started.adoc)

## 임베딩 설정과 응답 계약 확인

예를 들어 검색 색인을 이미 만든 서비스라면, AI 2.0의 평탄화된 설정에 맞춰 OpenAI 임베딩 모델 키를 `spring.ai.openai.embedding.options.model`에서 `spring.ai.openai.embedding.model`로 옮기면서 모델 값은 유지할 수 있습니다. 스테이징에서는 애플리케이션 시작 여부에 더해 실제 요청에 지정된 모델, 응답 벡터 길이, 기존 색인에서 대표 문서가 검색되는지 순서대로 확인하세요. 모델까지 바뀌었다면 벡터 길이가 같아도 기존 색인과 섞기 전에 검색 품질을 별도로 검증해야 합니다. [Spring AI 업그레이드 노트](https://docs.spring.io/spring-ai/reference/upgrade-notes.html#_configuration_properties_flattening)

구조화 응답을 받는 서비스는 Jackson 3 전환 후 응답을 기존 DTO로 변환할 때 필드 이름, 누락 값, 예외 처리가 유지되는지도 검사할 수 있습니다. 의존성이 해결됐다는 사실은 모델 제공자나 스키마와의 호환성까지 보장하지 않습니다. 위 표와 점검 순서는 가상의 적용 사례이며 서비스 구동 결과나 모델 호출 실측은 포함하지 않습니다. [Spring AI 2.0 발표](https://spring.io/blog/2026/06/12/spring-ai-2-0-0-GA-available-now)

[6월 16일 다이제스트의 Spring 정정 요약](/ko/digest/2026-06-16/#1-spring-news-roundup-point-releases-of-boot-security-integration-modulith-and-spring-ai-20)
