---
{
  "title": "AI가 작성한 Java 코드의 품질 높이기 — Checkstyle, Qodana, SonarQube를 개발 흐름에 연결하는 법",
  "description": "무료 배송 경계값을 테스트로 고정하고, PR의 Checkstyle·PMD·Qodana와 기본 브랜치의 SonarQube 분석을 개발 흐름에 연결합니다.",
  "language": "ko",
  "translationKey": "2026-12-04-ai-java-code-quality",
  "routeSlug": "2026-12-04-ai-java-code-quality",
  "kind": "post",
  "publishedAt": "2026-12-04T10:47:43+09:00",
  "categories": [
    "java"
  ],
  "tags": [
    "java",
    "refactoring"
  ],
  "reviewedAt": "2026-12-04",
  "reviewStatus": "source-audited",
  "reviewScope": "Java 21.0.1에서 배송비 경계값과 비교 연산자 변경으로 인한 실패를 재현했고, 각 도구의 명령·라이선스·기능은 공식 문서와 대조했습니다.",
  "reviewSources": [
    "https://github.com/checkstyle/checkstyle/blob/master/LICENSE",
    "https://maven.apache.org/plugins/maven-checkstyle-plugin/check-mojo.html",
    "https://pmd.github.io/pmd/license.html",
    "https://www.jetbrains.com/legal/docs/agreements/qodana/community-linters/",
    "https://www.jetbrains.com/help/qodana/baseline.html",
    "https://www.jetbrains.com/help/qodana/docker-image-configuration.html",
    "https://www.jetbrains.com/help/qodana/quality-gate.html",
    "https://www.sonarsource.com/license/",
    "https://docs.sonarsource.com/sonarqube-community-build/analyzing-source-code/analysis-overview",
    "https://docs.sonarsource.com/sonarqube-community-build/analyzing-source-code/ci-integration/overview",
    "https://docs.sonarsource.com/sonarqube-server/2025.2/analyzing-source-code/ci-integration/overview",
    "https://docs.sonarsource.com/sonarqube-community-build/analyzing-source-code/test-coverage/java-test-coverage"
  ]
}
---

AI에 배송비 계산을 리팩터링해 달라고 했더니 `>= 50_000`이 `> 50_000`으로 바뀌었다고 하자. 두 코드 모두 컴파일되고 스타일 검사도 통과할 수 있다. 하지만 주문 금액이 정확히 50,000원일 때 무료 배송 규칙이 깨진다. 업무 규칙은 테스트로 고정하고, 린트와 정적 분석은 리뷰에서 놓치기 쉬운 문제를 찾는 데 쓰자. AI에는 실패한 검사와 지켜야 할 조건을 함께 넘겨 수정 범위를 좁힌다.

## 도구마다 맡길 검사를 정한다

| 도구 | 맡길 검사 | 적용 시점 |
| --- | --- | --- |
| Checkstyle | import와 이름 규칙 등 팀이 정한 Java 코딩 규칙 | 로컬과 PR |
| PMD | 불필요한 분기와 사용하지 않는 코드 등 선택한 Java 정적 분석 규칙 | 로컬과 PR |
| Qodana | JetBrains 검사 프로필로 코드 스멜과 잠재 결함 확인 | 로컬과 PR. 베이스라인과 비교해 새 경고 검토 |
| SonarQube Community Build | 유지보수성, 중복, 커버리지 등 프로젝트 상태 분석과 품질 게이트 | 기본 브랜치 분석 |
| JUnit·JaCoCo | JUnit으로 업무 규칙을 검증하고, JaCoCo로 테스트가 실행한 코드 범위를 기록 | 로컬과 PR. JaCoCo XML은 SonarQube로 가져올 수 있음 |

Checkstyle과 PMD는 오픈소스다. Qodana Community 검사기는 JetBrains의 별도 사용 약관을 따른다. SonarQube Community Build 본체에는 LGPLv3가 적용되며, 번들 분석기에는 Sonar Source-Available License v1.0이 적용된다. 오픈소스 라이선스가 도입 조건이라면 Checkstyle·PMD·JUnit·JaCoCo를 조합해 시작할 수 있다. [Checkstyle 라이선스](https://github.com/checkstyle/checkstyle/blob/master/LICENSE), [PMD 라이선스](https://pmd.github.io/pmd/license.html), [Qodana Community 약관](https://www.jetbrains.com/legal/docs/agreements/qodana/community-linters/), [Sonar 라이선스](https://www.sonarsource.com/license/)

## 1. AI에 수정을 맡기기 전에 업무 규칙을 테스트로 고정한다

배송비가 50,000원 이상이면 무료, 그 미만이면 3,000원인 경우에는 경계 바로 아래와 경계, 바로 위의 금액을 고른다.

| 주문 금액 | 기대 배송비 |
| ---: | ---: |
| 49,999원 | 3,000원 |
| 50,000원 | 0원 |
| 50,001원 | 0원 |

![주문 금액이 50,000원 이상이면 배송비 0원, 그 미만이면 3,000원을 반환하는 흐름도](/assets/img/architecture/java-code-quality-ko.svg)

이 예제는 주문 금액만 비교한다. 회원 여부와 도서산간 추가요금까지 다루는 코드는 [배송비 계산 리팩터링](/ko/posts/2026-12-02-java-shipping-refactoring/)에서 볼 수 있다.

아래 코드를 `ShippingFeeCheck.java`로 저장한다. `main`은 표의 세 입력에 대해 반환값을 기대값과 비교한다.

```java
public class ShippingFeeCheck {
    static int shippingFee(long orderWon) {
        return orderWon >= 50_000L ? 0 : 3_000;
    }

    public static void main(String[] args) {
        long[] orders = {49_999L, 50_000L, 50_001L};
        int[] expectedFees = {3_000, 0, 0};
        for (int index = 0; index < orders.length; index++) {
            int actualFee = shippingFee(orders[index]);
            if (actualFee != expectedFees[index]) {
                throw new AssertionError(
                    "orderWon=%d, expected=%d, actual=%d"
                        .formatted(orders[index], expectedFees[index], actualFee)
                );
            }
        }
        System.out.println("All 3 shipping fees matched.");
    }
}
```

```sh
java ShippingFeeCheck.java
```

Java 21.0.1에서 실행했을 때 세 값이 모두 기대와 일치했다.

```text
All 3 shipping fees matched.
```

비교 연산자만 `>=`에서 `>`로 바꾼 사본을 실행하면 50,000원에서 실패했다. 다음은 예외 메시지의 첫 줄이다.

```text
Exception in thread "main" java.lang.AssertionError: orderWon=50000, expected=0, actual=3000
```

프로젝트에서는 세 값을 JUnit 매개변수화 테스트에 넣어 같은 업무 규칙을 확인할 수 있다. 위 실행은 Java 단일 파일로 재현했고 JUnit과 CI에서의 실행은 검증 범위에 포함하지 않았다.

## 2. 로컬과 PR에서 같은 검사를 재실행한다

Maven Wrapper를 쓰고 `pom.xml`에 Checkstyle 규칙과 테스트가 설정된 프로젝트라면 로컬과 PR에서 아래 명령을 실행한다. Checkstyle을 Maven의 `verify` 단계에 연결했다면 `./mvnw verify` 한 번이면 된다. [Maven Checkstyle Plugin](https://maven.apache.org/plugins/maven-checkstyle-plugin/check-mojo.html)

```sh
./mvnw checkstyle:check
./mvnw verify
```

기존 경고가 많은 프로젝트에는 `main`을 먼저 분석하고 SARIF 결과를 기준 파일로 저장한다. Qodana Cloud에서는 기본 베이스라인이 자동으로 활성화된다. 아래처럼 파일을 지정하면 기본 설정을 덮어쓴다. 문서에 나온 기본 파일 경로는 `.qodana/baseline.sarif.json`이다.

PR에서도 같은 검사기 버전과 프로필을 쓴다. 이 예시는 Qodana CLI와 프로젝트 JDK가 설치되어 있고, 기준 파일이 위 경로에 준비된 상태에서 프로젝트 루트에서 실행한다. 베이스라인과 함께 쓰는 `--fail-threshold 0`은 기준 결과와 매칭되지 않은 전체 신규 문제를 센다. 한 건이라도 있으면 분석이 실패한다. [베이스라인](https://www.jetbrains.com/help/qodana/baseline.html), [CLI 옵션](https://www.jetbrains.com/help/qodana/docker-image-configuration.html), [품질 게이트](https://www.jetbrains.com/help/qodana/quality-gate.html)

```sh
qodana scan \
  --linter qodana-jvm-community \
  --within-docker false \
  --baseline .qodana/baseline.sarif.json \
  --fail-threshold 0
```

처음에는 품질 게이트 없이 보고서를 확인한다. 수정할 문제와 오탐을 구분할 수 있게 된 뒤 필수 검사로 지정한다. PMD와 Qodana가 같은 경고를 낸다면 어느 검사에서 그 경고를 병합 기준으로 삼을지 정한다. 예를 들어 Checkstyle은 코딩 규칙을 맡기고, 중복이나 불필요한 분기는 Qodana 보고서에서 검토할 수 있다.

## 3. SonarQube에서 기본 브랜치의 품질을 추적한다

Community Build에서는 `main`에 병합된 뒤 Maven 빌드와 Sonar 분석을 실행한다. 빌드에서 JaCoCo XML을 먼저 생성하고 SonarScanner가 가져오도록 구성하면 신규 코드의 커버리지와 중복 등을 품질 게이트에 반영할 수 있다. CI에서 품질 게이트 결과까지 기다리려면 `sonar.qualitygate.wait=true`를 사용한다. 이 검사의 실패는 병합 후 기본 브랜치의 상태를 알려준다. 병합 전에는 위의 테스트·린트·Qodana 검사를 사용한다. SonarQube Server의 네이티브 PR 분석은 Developer Edition 이상에서 제공된다. [기본 브랜치 분석](https://docs.sonarsource.com/sonarqube-community-build/analyzing-source-code/analysis-overview), [Java 커버리지](https://docs.sonarsource.com/sonarqube-community-build/analyzing-source-code/test-coverage/java-test-coverage), [Community Build CI 연동](https://docs.sonarsource.com/sonarqube-community-build/analyzing-source-code/ci-integration/overview), [Server PR 분석](https://docs.sonarsource.com/sonarqube-server/2025.2/analyzing-source-code/ci-integration/overview)

## 4. 실패 결과를 AI에 넘겨 작은 수정으로 끝낸다

실패한 검사와 관련된 diff, 유지해야 할 업무 규칙을 AI에 준다. SARIF나 CI 로그에서 해당 검사 규칙과 파일 위치, 기대값과 실제값을 발췌한다.

```text
이 PR의 목적은 배송비 계산을 읽기 쉽게 정리하는 것이다.

유지할 규칙
- 49,999원 주문의 배송비는 3,000원이다.
- 50,000원과 50,001원 주문의 배송비는 0원이다.

실패 로그와 관련 diff
[파일·줄 번호, 검사 규칙 이름, 기대값과 실제값, 관련 diff를 붙인다.]

먼저 실패가 업무 규칙 위반인지, 정적 분석 경고인지,
추가 확인이 필요한 항목인지 근거와 함께 설명해 줘.
관련된 코드만 수정하고, 기존 테스트의 기대값과 검사 설정은 유지해 줘.
수정 후 실행한 명령과 실제 결과를 적어 줘.
실행하지 못한 검사는 그 이유와 함께 표시해 줘.
```

PR 리뷰에서는 같은 명령을 다시 실행한다. 실패했던 검사와 기존 테스트가 통과하는지, 수정이 해당 문제에 필요한 코드에 그치는지 확인한다.

배송비 경계값과 실패 사례는 Java 21.0.1에서 직접 실행했다. Maven·Qodana·SonarQube 설정은 공식 문서와 대조했다. 이 예제에서는 전체 CI 파이프라인을 실행하지 않았다.
