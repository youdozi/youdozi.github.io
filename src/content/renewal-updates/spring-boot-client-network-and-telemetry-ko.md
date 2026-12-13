---
updatedAt: "2026-12-13T06:37:37Z"
description: "Spring Boot 4.1 출시 이력을 확인하고, Boot 4.2.0에서 OpenTelemetry 환경 변수가 실제 span 기록 여부를 바꾸는지 재현합니다."
---

Spring Boot에서 OpenTelemetry 샘플러를 바꿨다면 환경 변수의 존재와 SDK가 내린 결정을 함께 확인하세요. 아래 예제는 Boot 4.2.0에서 같은 루트 span을 두 번 만들고, 샘플러 값만 바꿔 기록 여부를 확인합니다.

## 4월의 릴리스 후보와 6월의 정식판

[4월 28일 날짜판](/ko/digest/2026-04-28/#3-spring-news-roundup-first-release-candidates-of-boot-security-integration-modulith-amqp)이 소개한 것은 Spring 프로젝트들의 릴리스 후보 소식입니다. Boot 4.1.0-RC1은 2026년 4월 23일 공개됐고, 정식 4.1.0은 6월 10일 Maven Central에 나왔습니다. 정식판에서도 HTTP 클라이언트에 `InetAddressFilter`를 구성할 수 있습니다. 적용을 검토한다면 서비스가 실제 사용하는 클라이언트와 빌더에 필터가 연결됐는지 확인하세요. [RC1 발표](https://spring.io/blog/2026/04/23/spring-boot-4-1-0-RC1-available-now) · [4.1.0 발표](https://spring.io/blog/2026/06/10/spring-boot-4/) · [4.1 릴리스 노트](https://github.com/spring-projects/spring-boot/wiki/Spring-Boot-4.1-Release-Notes#http-client-ssrf-mitigation-with-inetaddressfilter)

Boot 4.1 문서에 따르면 Boot는 OpenTelemetry SDK 환경 변수 중 일부를 시작 시 설정에 매핑합니다. 예를 들어 `OTEL_TRACES_SAMPLER`는 `management.opentelemetry.tracing.sampler`에 대응합니다. RC1의 기능 목록을 출발점으로 삼고, 운영에 적용할 때는 실제 배포 버전의 지원 변수와 클라이언트 구성을 확인하세요. [Boot 4.1 환경 변수 문서](https://docs.spring.io/spring-boot/4.1/reference/actuator/observability.html#actuator.observability.opentelemetry.environment-variables)

## 샘플러가 실제로 바뀌었는지 확인

예제는 2026년 11월 19일에 공개된 Boot 4.2.0으로 고정했습니다. Java 21과 Maven 3.10.0을 사용했고 의존성과 플러그인이 준비된 로컬 Maven 저장소에서 오프라인으로 실행했습니다. 새 디렉터리에 아래 두 파일을 저장하세요. [4.2.0 발표](https://spring.io/blog/2026/11/19/spring-boot-4-2-0-available-now/) · [Boot OpenTelemetry 구성](https://docs.spring.io/spring-boot/reference/actuator/observability.html)

<figure><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 280 122" width="280" height="122" role="img" aria-label="OTEL_TRACES_SAMPLER를 Boot가 매핑하고 SDK가 새 루트 span의 기록 여부를 결정한 뒤 콘솔에 결과를 표시합니다." style="max-width:100%;height:auto;color:inherit"><title>OTEL_TRACES_SAMPLER를 Boot가 매핑하고 SDK가 새 루트 span의 기록 여부를 결정한 뒤 콘솔에 결과를 표시합니다.</title><rect x="1" y="1" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="22" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">OTEL_TRACES_SAMPLER 입력</text><path d="M140 33v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="45" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="66" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">Boot 매핑 → SDK 샘플러</text><path d="M140 77v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="89" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="110" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">새 루트 span → 기록 여부 출력</text></svg></figure>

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

별도 OpenTelemetry 설정이나 Java 에이전트가 없는 셸에서 아래 명령을 실행합니다. 외부 전송을 막고 부모 span 없이 시작하므로 두 실행 간 비교 대상은 루트 span의 샘플러 결정입니다.

```bash
for sampler in always_on always_off; do
  OTEL_TRACES_SAMPLER="$sampler" mvn -o -q spring-boot:run \
    '-Dspring-boot.run.arguments=--management.tracing.export.enabled=false --management.otlp.metrics.export.enabled=false --management.logging.export.otlp.enabled=false'
done
```

로컬에서 확인한 출력입니다. 첫 실행은 기록했고, 둘째 실행은 기록하지 않았습니다. 이 예제의 확인 범위는 자동 구성된 SDK의 샘플링 결정입니다. 주소 필터 동작과 Collector 수신 여부는 각각 별도 검증이 필요합니다.

```text
Boot 4.2.0, recording=true
Boot 4.2.0, recording=false
```
