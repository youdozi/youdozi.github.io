---
description: "LDAP and OpenTelemetry changes from Spring Boot 4.2.0-M2 through 4.2.0, with the conditions for using them in the general release."
---

## From the September milestone to the November release

The September 2026 InfoQ roundup covered Spring Boot **4.2.0-M2**, announced on September 25. M2 added SSL bundles for the auto-configured LDAP client, including when it connects to the embedded server over LDAPS. It also announced OpenTelemetry semantic conventions and shared OTLP configuration. Spring announced the **4.2.0 general release** and its availability on Maven Central on November 19. [M2 announcement](https://spring.io/blog/2026/09/25/spring-boot-4-2-0-M2-available-now) · [GA announcement](https://spring.io/blog/2026/11/19/spring-boot-4-2-0-available-now/)

**4.2.0-RC2**, announced on November 6, removed the LDAP client SSL bundle reloading introduced in M2. RC2 also fixed a bug where opting in to OpenTelemetry conventions left both Micrometer and OpenTelemetry conventions inactive. [M2 release notes](https://github.com/spring-projects/spring-boot/wiki/Spring-Boot-4.2.0-M2-Release-Notes#ssl-bundle-support-for-ldap) · [RC2 release notes](https://github.com/spring-projects/spring-boot/wiki/Spring-Boot-4.2.0-RC2-Release-Notes#miscellaneous)

## Using these features in 4.2.0

Spring Boot 4.2.0 requires Java 17 or later and Spring Framework 7.1.0 or later. [4.2 system requirements](https://docs.spring.io/spring-boot/4.2/system-requirements.html)

**LDAP.** To use a bundle with the auto-configured client for an external LDAP server, set `spring.ldap.ssl.bundle` and connect over `ldaps://`. With the embedded server, `spring.ldap.embedded.ssl.bundle` configures both the server and its auto-configured client. The bundle must provide the server certificate and private key, plus trust material that trusts the server certificate. Enabling SSL on the embedded server without specifying a bundle causes startup to fail. [External LDAP](https://docs.spring.io/spring-boot/4.2/reference/data/nosql.html#data.nosql.ldap.ssl) · [Embedded LDAP](https://docs.spring.io/spring-boot/4.2/reference/data/nosql.html#data.nosql.ldap.embedded.ssl)

**OpenTelemetry.** Micrometer and Spring conventions remain the default. Setting `management.observations.conventions` to `open-telemetry` opts in to stable OpenTelemetry conventions where supported. OTLP export has separate settings. The endpoint and compression under `management.opentelemetry.otlp` are fallbacks for missing per-signal settings. Headers merge, with per-signal values taking precedence for matching keys. [4.2 release notes](https://github.com/spring-projects/spring-boot/wiki/Spring-Boot-4.2-Release-Notes#semantic-conventions) · [4.2 observability reference](https://docs.spring.io/spring-boot/4.2/reference/actuator/observability.html#actuator.observability.opentelemetry.common-otlp-configuration)

These conditions come from the official documentation. For observed Prometheus output and the 404 query, see the [Spring MVC and RestClient HTTP metrics experiment](/en/posts/2026-11-22-spring-boot-4-2-otel-http-metrics/).

[2026-09-30 digest entry in Korean](/ko/digest/2026-09-30/#1-spring-news-roundup-second-milestone-releases-of-boot-framework-data-security-integration)
