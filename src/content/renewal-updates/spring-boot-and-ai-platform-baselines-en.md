---
updatedAt: "2026-12-13T04:42:42Z"
description: "Choose a Spring Boot baseline for Spring AI 2.0 and check embedding and JSON response compatibility before upgrading."
---

A service on Spring Boot 4.0 can adopt Spring AI 2.0 without moving to Boot 4.1 at the same time. Spring AI 2.0 supports Boot 4.0.x and 4.1.x on Spring Framework 7.0. Spring Boot 4.1.0 shipped on June 10 with the fixes in 4.0.7. Spring AI 2.0.0 followed on June 12. [June 10 Spring Boot release](https://spring.io/blog/2026/06/10/spring-boot-4/) · [Spring Boot 4.1 release notes](https://github.com/spring-projects/spring-boot/wiki/Spring-Boot-4.1-Release-Notes) · [Spring AI 2.0 announcement](https://spring.io/blog/2026/06/12/spring-ai-2-0-0-GA-available-now) · [Versioned Spring AI setup guide](https://github.com/spring-projects/spring-ai/blob/v2.0.0/spring-ai-docs/src/main/antora/modules/ROOT/pages/getting-started.adoc)

## Pick the smallest upgrade that meets the service's needs

These version pairs illustrate the choices available in June 2026.

| Starting point | What to try |
| --- | --- |
| Boot 4.0.7 with no need for new Boot features | Add Spring AI 2.0.0 and check the model request and response contract. The Boot upgrade can be a separate change. |
| Boot 4.0.7 and a new gRPC service | Try Boot 4.1.0 with Spring AI 2.0.0. Verify that Boot starts the gRPC server and that a client can connect. |
| Boot 3.x with an internal starter tied to Boot 3 | Port the starter to Boot 4 and check its auto-configuration and JSON serialization before adopting Spring AI 2.0. Boot 3 falls outside its supported range. |

Use Java 17 or later for Boot 4 and let Boot manage the Spring Framework version. In Maven, keep the Boot parent or BOM and import `spring-ai-bom` for the AI modules. Check whether internal starters pin Spring Framework or Jackson independently. [Boot 4 migration guide](https://github.com/spring-projects/spring-boot/wiki/Spring-Boot-4.0-Migration-Guide) · [Spring AI BOM setup](https://github.com/spring-projects/spring-ai/blob/v2.0.0/spring-ai-docs/src/main/antora/modules/ROOT/pages/getting-started.adoc)

## Check the existing index and response contract

For a service with an existing OpenAI embedding index, move the configured model value from `spring.ai.openai.embedding.options.model` to `spring.ai.openai.embedding.model`. In staging, check which model the request uses, the returned vector length, and whether a representative query still retrieves the expected document. If you change models too, check retrieval quality before mixing vectors in one index. Models can produce different embeddings with the same number of dimensions. [Spring AI property migration](https://docs.spring.io/spring-ai/reference/upgrade-notes.html#_configuration_properties_flattening)

After a Jackson 3 migration, check field names, missing values, and error handling when mapping a structured response into the existing DTO. The upgrade paths and checks are illustrative. They carry no service startup or model-call results.

[June 16 digest and Spring release roundup (Korean)](/ko/digest/2026-06-16/#1-spring-news-roundup-point-releases-of-boot-security-integration-modulith-and-spring-ai-20)
