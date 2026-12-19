---
{
  "title": "JDK 21 String Templates 제거 대응: JDK 25에서 STR 컴파일 오류 고치기",
  "description": "같은 STR 소스를 JDK 21과 25에서 컴파일하고 preview 옵션에 따른 오류를 확인합니다. 문자열 연결로 바꾼 뒤 두 JDK에서 출력을 비교합니다.",
  "language": "ko",
  "translationKey": "2026-12-19-jdk21-jdk25-string-templates-migration",
  "routeSlug": "2026-12-19-jdk21-jdk25-string-templates-migration",
  "kind": "post",
  "publishedAt": "2026-12-19T23:57:32+09:00",
  "categories": [
    "jdk"
  ],
  "tags": [
    "jdk21",
    "jdk25",
    "string templates",
    "java migration"
  ],
  "reviewedAt": "2026-12-19",
  "reviewStatus": "source-audited",
  "reviewScope": "macOS arm64의 Azul Zulu 21.0.1과 Eclipse Temurin 25.0.1에서 동일 소스, 컴파일과 실행 옵션, 표준 코드의 출력을 자체 검증했습니다.",
  "reviewSources": [
    "https://openjdk.org/jeps/430",
    "https://openjdk.org/jeps/459",
    "https://openjdk.org/jeps/465",
    "https://docs.oracle.com/en/java/javase/25/migrate/significant-changes-jdk-23.html",
    "https://docs.oracle.com/en/java/javase/25/language/java-language-changes-release.html",
    "https://docs.oracle.com/en/java/javase/21/language/preview-language-and-vm-features.html",
    "https://openjdk.org/jeps/12",
    "https://docs.oracle.com/en/java/javase/25/docs/specs/man/javac.html"
  ]
}
---
JDK 21에서 동작하던 `STR."..."`가 JDK 25에서 `illegal escape character`를 내면, 일반 문자열을 만드는 코드는 `+` 연결식으로 옮길 수 있습니다. JDK 25의 `--enable-preview`는 JDK 21의 String Templates를 되살리지 못합니다. [기존 JDK 21 String Templates 글](/ko/posts/2023-09-23-jdk-21-string-templates/)은 제거 배경과 포맷 API를 비교합니다. 여기서는 같은 소스와 JDK 21에서 만든 클래스가 JDK 25에서 각각 어떻게 실패하는지 확인합니다.

## JDK 21과 25에서 무엇이 달라졌나

| JDK | String Templates |
| --- | --- |
| 21 | 첫 미리보기. [JEP 430](https://openjdk.org/jeps/430) |
| 22 | 두 번째 미리보기. [JEP 459](https://openjdk.org/jeps/459) |
| 23 | 세 번째 미리보기 제안 철회. 출시판에서 제외. [JEP 465](https://openjdk.org/jeps/465) · [Oracle JDK 23 변경 사항](https://docs.oracle.com/en/java/javase/25/migrate/significant-changes-jdk-23.html) |
| 24–25 | 지원하지 않음. [Oracle 버전별 언어 변경 사항](https://docs.oracle.com/en/java/javase/25/language/java-language-changes-release.html) |

![같은 STR 소스를 JDK 21과 25에서 컴파일한다. JDK 21은 미리보기를 켜서 실행하고, JDK 25의 컴파일 오류를 확인한 뒤 문자열 연결로 교체한다. 두 JDK의 새 출력을 원래 출력과 비교한다.](/assets/img/architecture/2026-12-19-jdk21-jdk25-string-templates-migration-ko.svg)

JDK 21의 미리보기 실행 출력을 기준으로 삼고, 교체한 코드를 두 JDK에서 새로 빌드합니다.

## 같은 소스의 컴파일과 실행 비교

macOS arm64, Azul Zulu 21.0.1, Eclipse Temurin 25.0.1에서 실측했습니다. 새 POSIX 셸에서 `JDK21`과 `JDK25`를 각각 `bin/javac`와 `bin/java`가 있는 JDK 디렉터리의 절대 경로로 설정하세요. 이후 모든 블록은 같은 셸에서 순서대로 실행합니다. 실패를 의도한 명령이 있으므로 `set -e`는 끕니다. 첫 블록은 소스와 클래스 파일을 다른 곳에 격리하고 JVM 옵션을 주입하는 환경 변수를 비웁니다.

```sh
export LC_ALL=en_US.UTF-8
unset JAVA_TOOL_OPTIONS JDK_JAVA_OPTIONS JDK_JAVAC_OPTIONS _JAVA_OPTIONS CLASSPATH
lab=$(mktemp -d /tmp/string-templates.XXXXXX) || exit 1
cd "$lab" || exit 1
mkdir -p preview standard out/preview21 out/no-preview21 out/preview25 \
  out/no-preview25 out/old-release25 out/standard21 out/standard25
```

다음 소스를 `preview/Report.java`로 저장합니다. 프로젝트 기본값은 `Atlas`이고, 표현식은 완료 2건과 대기 3건을 더합니다.

```java
public class Report {
    public static void main(String[] args) {
        String project = args.length == 0 ? "Atlas" : args[0];
        int completed = 2;
        int pending = 3;
        System.out.println(STR."\{project}: \{completed + pending} tasks");
    }
}
```

JDK 21에서는 preview 옵션 없이 컴파일하면 미리보기가 꺼져 있다는 오류가 납니다. 옵션을 켜서 빌드한 클래스도 실행 시 옵션을 빼면 `UnsupportedClassVersionError`가 납니다. 두 단계에 모두 옵션을 주면 `Atlas: 5 tasks`가 출력됐습니다. [Oracle JDK 21 미리보기 안내](https://docs.oracle.com/en/java/javase/21/language/preview-language-and-vm-features.html)

```sh
"$JDK21/bin/javac" -version
"$JDK21/bin/javac" --release 21 -d out/no-preview21 preview/Report.java
"$JDK21/bin/javac" --enable-preview --release 21 -d out/preview21 preview/Report.java
"$JDK21/bin/java" -cp out/preview21 Report
"$JDK21/bin/java" --enable-preview -cp out/preview21 Report
```

JDK 25에서는 같은 소스를 컴파일할 때 `--enable-preview` 유무에 관계없이 `illegal escape character`가 나왔습니다. `--enable-preview --release 21`은 소스를 읽기 전에 옵션 조합 자체를 거부합니다. JDK 21에서 만든 미리보기 클래스도 JDK 25에서 `--enable-preview`를 켠 채 실행하자 `UnsupportedClassVersionError`가 났습니다. 미리보기 컴파일과 클래스 실행은 해당 릴리스에 묶입니다. [OpenJDK 미리보기 규칙](https://openjdk.org/jeps/12) · [JDK 25 javac 문서](https://docs.oracle.com/en/java/javase/25/docs/specs/man/javac.html)

```sh
"$JDK25/bin/javac" -version
"$JDK25/bin/javac" --release 25 -d out/no-preview25 preview/Report.java
"$JDK25/bin/javac" --enable-preview --release 25 -d out/preview25 preview/Report.java
"$JDK25/bin/javac" --enable-preview --release 21 -d out/old-release25 preview/Report.java
"$JDK25/bin/java" --enable-preview -cp out/preview21 Report
```

![실제 터미널 출력. JDK 21은 미리보기 옵션으로 Atlas: 5 tasks를 출력하고, JDK 25는 같은 소스의 컴파일을 거부한다. 문자열 연결로 바꾼 두 입력은 출력이 일치한다.](/assets/img/architecture/2026-12-19-jdk21-jdk25-string-templates-migration-terminal.png)

실제 터미널 출력 발췌입니다. 아래 교체 코드의 출력 비교도 함께 기록했습니다.

## `STR`을 문자열 연결로 바꾸고 출력 비교

아래 소스를 `standard/Report.java`로 저장합니다. `(completed + pending)`을 괄호로 묶어 합계를 먼저 계산합니다. 괄호가 없으면 앞의 문자열에 `2`와 `3`이 차례로 붙어 `23`이 됩니다.

```java
public class Report {
    public static void main(String[] args) {
        String project = args.length == 0 ? "Atlas" : args[0];
        int completed = 2;
        int pending = 3;
        System.out.println(project + ": " + (completed + pending) + " tasks");
    }
}
```

두 JDK에서 각각 새로 컴파일하고 실행합니다. 두 입력마다 JDK 21 미리보기 실행의 표준 출력과 각 교체 코드의 표준 출력을 `diff`로 비교합니다. 차이가 있으면 루프를 중단합니다.

```sh
"$JDK21/bin/javac" --release 21 -d out/standard21 standard/Report.java || exit 1
"$JDK25/bin/javac" --release 25 -d out/standard25 standard/Report.java || exit 1

for project in "Atlas" "QA 100%"; do
  "$JDK21/bin/java" --enable-preview -cp out/preview21 Report "$project" > preview21.txt || exit 1
  "$JDK21/bin/java" -cp out/standard21 Report "$project" > standard21.txt || exit 1
  "$JDK25/bin/java" -cp out/standard25 Report "$project" > standard25.txt || exit 1
  diff -u preview21.txt standard21.txt || exit 1
  diff -u preview21.txt standard25.txt || exit 1
  cat standard25.txt
done
```

두 입력 모두 `diff`가 아무것도 출력하지 않고 종료 코드 0을 반환했습니다. 다음 두 줄은 각 입력에 대해 JDK 25 교체 코드가 실제로 출력한 결과입니다.

```text
Atlas: 5 tasks
QA 100%: 5 tasks
```

이 실습의 일치는 문자열과 정수 합계를 붙인 두 입력의 표준 출력에 한정됩니다. `FMT`의 숫자 포맷이나 사용자 정의 프로세서의 검증·이스케이프는 각각의 규칙을 별도로 옮기고 테스트하세요. SQL에는 바인딩 파라미터를, JSON에는 직렬화기를 사용합니다. [JEP 430의 프로세서 예제](https://openjdk.org/jeps/430#User-defined-template-processors)
