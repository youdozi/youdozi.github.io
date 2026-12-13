---
updatedAt: "2026-12-13T07:53:09Z"
description: "Gradle이 고른 Spring Security 버전을 확인하고, 해당 보안 권고와 배포 채널, 정식판 여부를 따로 판단합니다."
---

Spring Security 업데이트를 판단할 때는 배포 빌드가 고른 모듈 버전부터 확인하세요. 예제에서는 Boot 3.5.13과 3.5.14의 같은 스타터가 각각 Spring Security Web 6.5.9와 6.5.10으로 해석됐습니다. 다음으로 권고의 영향 조건과 수정 버전, 팀이 이용할 수 있는 지원 채널을 대조합니다.

[4월 22일 날짜판](/ko/digest/2026-04-22/#6-spring-security-202604-releases---contains-cve-fixes)은 Spring의 4월 21일 발표에 담긴 6.5.10, 7.0.5, 7.1.0-RC1과 개별 권고를 정리했습니다. 아래에서는 그중 6.5 계열에서 Boot 설정 변경이 런타임 선택에 어떻게 나타나는지 확인합니다. [4월 릴리스 공지](https://spring.io/blog/2026/04/21/spring-security-releases) · [Boot 3.5.14 발표](https://spring.io/blog/2026/04/23/spring-boot-3-5-14-available-now/)

## 선언에서 런타임 선택까지

<figure><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 280 122" width="280" height="122" role="img" aria-label="Boot 설정 두 가지 → 런타임 선택 버전 확인 → 권고 · 지원 채널 · GA/RC 대조." style="max-width:100%;height:auto;color:inherit"><title>Boot 설정 두 가지 → 런타임 선택 버전 확인 → 권고 · 지원 채널 · GA/RC 대조.</title><rect x="1" y="1" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="22" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">Boot 설정 두 가지</text><path d="M140 33v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="45" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="66" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">런타임 선택 버전 확인</text><path d="M140 77v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="89" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="110" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">권고 · 지원 채널 · GA/RC 대조</text></svg></figure>

빈 디렉터리에 다음 두 파일을 작성합니다. BOM은 의존성 버전 제약을 제공하고, 스타터는 Spring Security 모듈을 간접 의존성으로 가져옵니다. 예제는 JDK 21.0.1과 Gradle 9.9.4에서 실행했습니다.

`settings.gradle`

```groovy
rootProject.name = 'security-version-check'
```

`build.gradle`

```groovy
plugins { id 'java' }

repositories { mavenCentral() }

def bootVersion = providers.gradleProperty('bootVersion').get()
dependencies {
    implementation platform("org.springframework.boot:spring-boot-dependencies:${bootVersion}")
    implementation 'org.springframework.boot:spring-boot-starter-security'
}
```

같은 디렉터리에서 실행합니다. Gradle 캐시가 비어 있으면 `--offline`을 빼고 한 번 실행해 Maven Central의 의존성 메타데이터를 받은 뒤 오프라인으로 다시 실행할 수 있습니다. `dependencyInsight`는 모듈 버전과 선택 이유, 해당 모듈을 요청한 경로를 표시합니다. [Gradle 의존성 보고서](https://docs.gradle.org/current/userguide/viewing_debugging_dependencies.html)

```sh
for boot in 3.5.13 3.5.14; do
  gradle --offline -q -PbootVersion="$boot" dependencyInsight \
    --configuration runtimeClasspath \
    --dependency org.springframework.security:spring-security-web
done
```

오프라인 실행 출력에서 각 버전의 선택 줄을 발췌했습니다.

```text
org.springframework.security:spring-security-web:6.5.9 (by constraint)
org.springframework.security:spring-security-web:6.5.10 (by constraint)
```

## 권고와 지원 채널 대조

4월 20일자 CVE-2026-22746 권고는 6.5.0–6.5.9를 영향 범위로, 6.5.10을 공개 수정판으로 명시합니다. 따라서 Boot 3.5.13 예제의 해석 결과는 이 권고의 버전 범위에 들어갑니다. 실제 서비스의 적용 여부를 판단할 때는 권고의 인증 구성 조건과 배포된 JAR 또는 이미지 안의 모듈도 확인하세요. 예제에서 검증한 범위는 의존성 해석입니다. [CVE-2026-22746 권고](https://spring.io/security/cve-2026-22746/)

같은 권고에서 6.4.16은 Enterprise 전용 수정판입니다. 4월 공지에서 오픈소스 지원 종료를 알린 5.7.x, 5.8.x, 6.3.x, 6.4.x 계열은 계약과 저장소 접근 권한을 확인하세요. 공개 채널만 사용할 수 있다면 현재 지원하는 계열로 옮길 경로를 검토해야 합니다. 4월의 7.1.0-RC1은 릴리스 후보이고, 7.1.0 정식판은 6월 9일 공지에 등장합니다. 운영 적용 시에는 해당 계열의 현재 지원 표와 최신 권고에 나온 수정판을 다시 대조하세요. [6월 릴리스 공지](https://spring.io/blog/2026/06/09/spring-security-releases-2026-06/) · [Spring Security 지원 표](https://spring.io/projects/spring-security#support)
