---
updatedAt: "2026-12-14T00:31:55Z"
description: "Spring Boot 4.2.0-M2 발표에서 4.2.0 정식 출시까지 LDAP와 OpenTelemetry의 변경과 적용 조건을 살펴봅니다."
---

## 9월 마일스톤에서 11월 정식판까지

2026년 9월 InfoQ의 종합 기사에서 다룬 Spring Boot 버전은 9월 25일 발표된 **4.2.0-M2**입니다. M2에서는 자동 구성 LDAP 클라이언트가 SSL 번들을 사용할 수 있게 됐습니다. 내장 서버와 LDAPS로 연결할 때도 적용됩니다. 당시 발표에는 OpenTelemetry 의미 규약과 공통 OTLP 설정도 포함됐습니다. Spring은 11월 19일 **4.2.0 정식판**을 Maven Central에 공개했습니다. [M2 발표](https://spring.io/blog/2026/09/25/spring-boot-4-2-0-M2-available-now) · [정식 발표](https://spring.io/blog/2026/11/19/spring-boot-4-2-0-available-now/)

11월 6일 발표된 **4.2.0-RC2**에서는 M2의 LDAP 클라이언트 SSL 번들 재로딩 지원이 제거됐습니다. RC2는 OpenTelemetry 규약을 선택해도 Micrometer와 OpenTelemetry 규약이 모두 적용되지 않던 동작도 수정했습니다. [M2 릴리스 노트](https://github.com/spring-projects/spring-boot/wiki/Spring-Boot-4.2.0-M2-Release-Notes#ssl-bundle-support-for-ldap) · [RC2 릴리스 노트](https://github.com/spring-projects/spring-boot/wiki/Spring-Boot-4.2.0-RC2-Release-Notes#miscellaneous)

## 4.2.0에서 적용할 때

Spring Boot 4.2.0에는 Java 17 이상과 Spring Framework 7.1.0 이상이 필요합니다. [4.2 시스템 요구 사항](https://docs.spring.io/spring-boot/4.2/system-requirements.html)

**LDAP.** 자동 구성된 외부 LDAP 클라이언트에 SSL 번들을 쓰려면 `spring.ldap.ssl.bundle`을 지정하고 `ldaps://`로 연결합니다. 내장 서버에서는 `spring.ldap.embedded.ssl.bundle`이 서버와 자동 구성 클라이언트 양쪽에 적용됩니다. 이 번들에는 서버 인증서와 개인 키, 서버 인증서를 신뢰할 수 있는 자료가 필요합니다. 내장 서버의 SSL을 켜고 번들을 지정하지 않으면 시작에 실패합니다. [외부 LDAP](https://docs.spring.io/spring-boot/4.2/reference/data/nosql.html#data.nosql.ldap.ssl) · [내장 LDAP](https://docs.spring.io/spring-boot/4.2/reference/data/nosql.html#data.nosql.ldap.embedded.ssl)

**OpenTelemetry.** 기본값은 Micrometer와 Spring의 규약입니다. `management.observations.conventions`를 `open-telemetry`로 설정하면 안정화된 OpenTelemetry 규약이 적용되는 관측에 해당 규약을 사용합니다. OTLP 내보내기의 공통 설정은 별도입니다. `management.opentelemetry.otlp` 아래의 엔드포인트와 압축은 신호별 설정이 없을 때 사용되며, 헤더는 병합하되 같은 키에는 신호별 값이 우선합니다. [4.2 릴리스 노트](https://github.com/spring-projects/spring-boot/wiki/Spring-Boot-4.2-Release-Notes#semantic-conventions) · [4.2 관측성 문서](https://docs.spring.io/spring-boot/4.2/reference/actuator/observability.html#actuator.observability.opentelemetry.common-otlp-configuration)

위 적용 조건은 공식 문서를 요약한 것입니다. 실제 Prometheus 출력과 404 조회 조건은 [Spring MVC와 RestClient의 HTTP 메트릭 실측](/ko/posts/2026-11-22-spring-boot-4-2-otel-http-metrics/)에서 확인할 수 있습니다.

[2026-09-30 한국어 다이제스트의 해당 기사](/ko/digest/2026-09-30/#1-spring-news-roundup-second-milestone-releases-of-boot-framework-data-security-integration)
