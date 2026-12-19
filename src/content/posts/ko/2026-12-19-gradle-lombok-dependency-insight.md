---
{
  "title": "Gradle dependencyInsight로 Lombok 버전 확인하기",
  "description": "runtimeClasspath에 Lombok이 없는 이유를 확인하고, Gradle에서 선택한 버전과 annotationProcessor 누락으로 인한 getter 오류를 직접 재현합니다.",
  "language": "ko",
  "translationKey": "2026-12-19-gradle-lombok-dependency-insight",
  "routeSlug": "2026-12-19-gradle-lombok-dependency-insight",
  "kind": "post",
  "publishedAt": "2026-12-19T21:15:04+09:00",
  "categories": [
    "gradle"
  ],
  "tags": [
    "gradle",
    "lombok",
    "java"
  ],
  "reviewedAt": "2026-12-19",
  "reviewStatus": "source-audited",
  "reviewScope": "Gradle·Lombok·IntelliJ 공식 문서를 대조하고 Gradle 9.9.4와 JDK 21.0.1에서 구성별 선택 결과, 컴파일 실패와 복구를 확인했습니다.",
  "reviewSources": [
    "https://docs.gradle.org/current/userguide/viewing_debugging_dependencies.html#sec:identifying-reason-dependency-selection",
    "https://docs.gradle.org/current/userguide/java_plugin.html#sec:java_plugin_and_dependency_management",
    "https://projectlombok.org/setup/gradle",
    "https://projectlombok.org/features/GetterSetter",
    "https://www.jetbrains.com/help/idea/annotation-processors-support.html",
    "https://projectlombok.org/setup/intellij"
  ]
}
---
`runtimeClasspath`에서 Lombok을 찾지 못했다면 같은 모듈의 `compileClasspath`와 `annotationProcessor`를 조회하세요. Gradle은 지정한 구성에서 선택한 버전을 보여줍니다. Lombok을 `compileOnly`와 `annotationProcessor`에만 선언한 아래 실습에서는 실행용 클래스패스에 Lombok이 없어도 `getName()`이 생성됩니다. [Gradle dependencyInsight 문서](https://docs.gradle.org/current/userguide/viewing_debugging_dependencies.html#sec:identifying-reason-dependency-selection) · [Lombok의 Gradle 설정](https://projectlombok.org/setup/gradle)

[Spring Boot와 IntelliJ에서 Lombok을 설정하는 입문 글](/ko/posts/2023-09-15-springboot-intellij-lombok/)은 애플리케이션과 테스트의 설정을 다룹니다. 여기서는 Spring Boot와 IDE 없이 의존성 버전을 읽고, 설정 한 줄을 빼서 getter가 사라지는 조건을 확인합니다.

## 최소 Java 프로젝트 만들기

실측 환경은 macOS(arm64), JDK 21.0.1, Gradle Wrapper 9.9.4, Lombok 1.18.48입니다. `JAVA_HOME`을 JDK 21로 설정하고, JDK의 `bin` 디렉터리를 `PATH`에 넣습니다. Wrapper 생성용 Gradle 9.9.4와 Maven Central 및 Gradle 배포 서버에 접속할 수 있는 셸이 필요합니다. 빈 디렉터리를 만든 뒤 아래 세 파일을 작성합니다.

`settings.gradle`

```groovy
rootProject.name = 'lombok-insight-lab'
```

`build.gradle`

```groovy
plugins {
    id 'java'
}

repositories {
    mavenCentral()
}

dependencies {
    compileOnly 'org.projectlombok:lombok:1.18.48'
    annotationProcessor 'org.projectlombok:lombok:1.18.48'
}
```

`src/main/java/Item.java`

```java
import lombok.Getter;

public class Item {
    @Getter
    private final String name = "notebook";

    public static void main(String[] args) {
        System.out.println(new Item().getName());
    }
}
```

`compileOnly`는 소스가 `@Getter` 타입을 참조할 수 있게 하고, `annotationProcessor`는 컴파일 시 Lombok 프로세서를 로드하는 데 사용됩니다. `@Getter`가 붙은 `name` 필드의 기본 getter 이름은 `getName()`입니다. [Gradle Java 플러그인 구성](https://docs.gradle.org/current/userguide/java_plugin.html#sec:java_plugin_and_dependency_management) · [Lombok @Getter 문서](https://projectlombok.org/features/GetterSetter)

## 구성별 Lombok 선택 버전 확인

```bash
gradle wrapper --gradle-version 9.9.4
for cfg in runtimeClasspath compileClasspath annotationProcessor; do
  ./gradlew --console=plain dependencyInsight \
    --dependency org.projectlombok:lombok --configuration "$cfg"
done
```

| 조회한 구성 | 직접 확인한 결과 |
| --- | --- |
| `runtimeClasspath` | 일치하는 의존성 없음 |
| `compileClasspath` | `org.projectlombok:lombok:1.18.48` |
| `annotationProcessor` | `org.projectlombok:lombok:1.18.48` |

위 버전은 두 구성에서 각각 해석한 결과입니다. 실제 프로젝트에서 BOM, 제약 조건이나 플러그인이 버전을 관리한다면 선언만 보고 판단하기보다 보고서 첫 줄의 선택 버전을 확인하세요. `요청 버전 -> 선택 버전`이 보이면 화살표 오른쪽을 읽고, 아래 선택 이유도 확인합니다. 멀티 모듈에서는 오류가 난 모듈로 범위를 좁혀 `./gradlew :app:dependencyInsight --dependency org.projectlombok:lombok --configuration annotationProcessor`처럼 실행합니다. [Gradle의 버전 선택 이유](https://docs.gradle.org/current/userguide/viewing_debugging_dependencies.html#sec:understanding_the_selection_reasons)

![runtimeClasspath에는 Lombok이 없고 compileClasspath와 annotationProcessor는 1.18.48을 선택한다. 프로세서를 빼면 getName() 컴파일이 실패하고, 복구하면 notebook이 출력된다.](/assets/img/architecture/2026-12-19-gradle-lombok-dependency-insight-ko.svg)

그림은 첫 조회에서 본 세 가지 결과와, 이어지는 컴파일에서 프로세서를 제거했을 때와 복구했을 때의 차이를 보여줍니다.

## 프로세서를 빼고 getter 오류 재현하기

먼저 두 선언을 둔 상태에서 컴파일하고, 생성된 클래스만으로 실행합니다.

```bash
./gradlew --console=plain clean compileJava
java -cp build/classes/java/main Item
```

실측에서는 컴파일이 성공하고 `notebook`이 출력됐습니다. 다음으로 `build.gradle`의 `annotationProcessor` 줄만 삭제하고 아래 명령을 실행합니다. `clean`을 함께 실행해 이전에 생성된 클래스 파일을 지웁니다.

```bash
./gradlew --console=plain dependencyInsight \
  --dependency org.projectlombok:lombok --configuration annotationProcessor
./gradlew --console=plain clean compileJava
```

실측에서는 프로세서 구성에 일치하는 의존성이 없었고, 컴파일러는 `@Getter` 타입을 읽었지만 `getName()` 호출에서 아래 오류를 냈습니다. `compileOnly` 선언은 그대로였고, 실패한 심볼은 어노테이션이 아닌 메서드였습니다.

```text
error: cannot find symbol
  symbol:   method getName()
  location: class Item
```

삭제했던 `annotationProcessor` 줄을 복구하고 다시 확인합니다.

```bash
./gradlew --console=plain clean compileJava
java -cp build/classes/java/main Item
javap -classpath build/classes/java/main Item
```

실측에서는 컴파일이 성공하고 `notebook`이 출력됐습니다. `javap` 출력에서 `public java.lang.String getName();`을 확인했습니다. 실행 명령의 클래스패스에는 컴파일된 클래스 디렉터리만 들어갑니다.

![실제 터미널 출력. runtimeClasspath에서 Lombok이 발견되지 않았고, 나머지 두 구성은 1.18.48을 선택했다. getName() 컴파일 실패 후 복구 빌드에서 notebook이 출력됐다.](/assets/img/architecture/2026-12-19-gradle-lombok-dependency-insight-terminal.png)

캡처는 터미널에서 비교에 필요한 출력 줄을 골라 표시한 것입니다. 구성별 조회, 프로세서를 뺀 상태의 컴파일 실패, 복구 후 앱 출력을 순서대로 볼 수 있습니다.

## IntelliJ에서만 getter가 빨갛게 표시될 때

같은 모듈과 JDK에서 먼저 Wrapper의 `clean compileJava`를 실행하세요. Wrapper에서도 실패하면 `annotationProcessor`의 선택 버전과 프로젝트의 JDK를 확인합니다. 테스트 소스에서만 실패한다면 `testCompileOnly`와 `testAnnotationProcessor` 및 `compileTestJava`를 확인하세요. [Lombok의 소스 세트별 설정](https://projectlombok.org/setup/gradle)

Wrapper가 성공하고 에디터만 오류를 표시한다면 Gradle 프로젝트를 다시 불러오고 IntelliJ의 Gradle JVM과 Lombok 지원을 확인하세요. IntelliJ 자체 빌드에서도 문제가 발생할 때는 해당 모듈의 어노테이션 처리 프로필을 확인합니다. 이 IDE 점검 순서는 공식 문서를 바탕으로 했으며, 위 실측은 Wrapper와 JDK 명령에서 수행했습니다. [IntelliJ 어노테이션 처리 설정](https://www.jetbrains.com/help/idea/annotation-processors-support.html) · [Lombok의 IntelliJ 지원 안내](https://projectlombok.org/setup/intellij)
