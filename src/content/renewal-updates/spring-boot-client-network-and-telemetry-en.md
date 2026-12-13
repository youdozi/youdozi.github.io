---
updatedAt: "2026-12-13T06:37:37Z"
description: "Check the Spring Boot 4.1 release timeline and reproduce a change in span recording from an OpenTelemetry environment variable on Boot 4.2.0."
---

After changing an OpenTelemetry sampler in Spring Boot, check the environment variable and the decision made by the SDK. The example below creates the same root span twice on Boot 4.2.0 and changes only the sampler setting to check whether the span records.

## April's release candidate and June's general availability

The [April 28 digest in Korean](/ko/digest/2026-04-28/#3-spring-news-roundup-first-release-candidates-of-boot-security-integration-modulith-amqp) covered release candidates across the Spring projects. Boot 4.1.0-RC1 came out on April 23, 2026. The final 4.1.0 release reached Maven Central on June 10. The final release includes support for configuring an `InetAddressFilter` on HTTP clients. When evaluating it, check that the filter is wired to the client and builder the service actually uses. [RC1 announcement](https://spring.io/blog/2026/04/23/spring-boot-4-1-0-RC1-available-now) · [4.1.0 announcement](https://spring.io/blog/2026/06/10/spring-boot-4/) · [4.1 release notes](https://github.com/spring-projects/spring-boot/wiki/Spring-Boot-4.1-Release-Notes#http-client-ssrf-mitigation-with-inetaddressfilter)

The Boot 4.1 documentation describes how Boot maps a subset of OpenTelemetry SDK environment variables at startup. For example, `OTEL_TRACES_SAMPLER` maps to `management.opentelemetry.tracing.sampler`. Use the RC1 feature list as historical context, then check the supported variables and client configuration for the version you deploy. [Boot 4.1 environment variables](https://docs.spring.io/spring-boot/4.1/reference/actuator/observability.html#actuator.observability.opentelemetry.environment-variables)

## Verify the sampler decision

This example pins Boot 4.2.0, released on November 19, 2026. It ran with Java 21 and Maven 3.10.0 offline, using a local Maven repository with the dependencies and plugins already available. Save these two files in a fresh directory. [4.2.0 announcement](https://spring.io/blog/2026/11/19/spring-boot-4-2-0-available-now/) · [Boot OpenTelemetry configuration](https://docs.spring.io/spring-boot/reference/actuator/observability.html)

<figure><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 280 122" width="280" height="122" role="img" aria-label="Boot maps OTEL_TRACES_SAMPLER, the SDK decides whether to record a new root span, and the program prints the result." style="max-width:100%;height:auto;color:inherit"><title>Boot maps OTEL_TRACES_SAMPLER, the SDK decides whether to record a new root span, and the program prints the result.</title><rect x="1" y="1" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="22" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">OTEL_TRACES_SAMPLER input</text><path d="M140 33v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="45" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="66" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">Boot mapping → SDK sampler</text><path d="M140 77v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="89" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="110" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">New root span → print recording state</text></svg></figure>

`pom.xml`

```xml
<project xmlns="http://maven.apache.org/POM/4.0.0">
  <modelVersion>4.0.0</modelVersion>
  <parent>
    <groupId>org.springframework.boot</groupId>
    <artifactId>spring-boot-starter-parent</artifactId>
    <version>4.2.0</version>
    <relativePath/>
  </parent>
  <groupId>demo</groupId>
  <artifactId>otel-check</artifactId>
  <version>1.0</version>
  <dependencies>
    <dependency>
      <groupId>org.springframework.boot</groupId>
      <artifactId>spring-boot-starter-opentelemetry</artifactId>
    </dependency>
  </dependencies>
  <build>
    <plugins>
      <plugin>
        <groupId>org.springframework.boot</groupId>
        <artifactId>spring-boot-maven-plugin</artifactId>
      </plugin>
    </plugins>
  </build>
</project>
```

`src/main/java/demo/Probe.java`

```java
package demo;

import io.opentelemetry.api.OpenTelemetry;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.SpringBootVersion;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
public class Probe {
    public static void main(String[] args) {
        try (var app = SpringApplication.run(Probe.class, args)) {
            var span = app.getBean(OpenTelemetry.class).getTracer("local")
                    .spanBuilder("sampler-probe").setNoParent().startSpan();
            try {
                System.out.printf("Boot %s, recording=%s%n",
                        SpringBootVersion.getVersion(), span.isRecording());
            } finally {
                span.end();
            }
        }
    }
}
```

Run the commands in a shell without other OpenTelemetry settings or a Java agent. Export is disabled and the span has no parent, so the comparison is between sampler decisions for a root span.

```bash
for sampler in always_on always_off; do
  OTEL_TRACES_SAMPLER="$sampler" mvn -o -q spring-boot:run \
    '-Dspring-boot.run.arguments=--management.tracing.export.enabled=false --management.otlp.metrics.export.enabled=false --management.logging.export.otlp.enabled=false'
done
```

The local runs produced the output below. The first span recorded and the second did not. This verifies the sampling decision in the auto-configured SDK. Address filtering and Collector receipt each require a separate check.

```text
Boot 4.2.0, recording=true
Boot 4.2.0, recording=false
```
