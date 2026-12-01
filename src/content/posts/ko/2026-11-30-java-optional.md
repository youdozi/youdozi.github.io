---
{
  "title": "Java Optional에서 값이 없을 때 orElse와 orElseGet 고르기",
  "description": "정상적으로 값이 없는 조회에는 Java Optional을 사용하고, 조회 실패는 그대로 전달합니다. 구매자 예제로 orElse와 orElseGet의 차이를 확인합니다.",
  "language": "ko",
  "translationKey": "2026-11-30-java-optional",
  "routeSlug": "2026-11-30-java-optional",
  "kind": "post",
  "publishedAt": "2026-11-30T14:00:59+09:00",
  "categories": [
    "java"
  ],
  "tags": [
    "java",
    "optional"
  ],
  "reviewSources": [
    "https://docs.oracle.com/javase/8/docs/api/java/util/Optional.html",
    "https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/Optional.html",
    "https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/Optional.html#orElseGet(java.util.function.Supplier)"
  ],
  "reviewedAt": "2026-12-01",
  "reviewStatus": "source-audited",
  "reviewScope": "Oracle Java 8·25 API의 계약과 도입 버전을 대조했다. Zulu OpenJDK 21.0.1에서 본문 예제를 실행했다.",
  "updatedAt": "2026-12-01T01:10:36.493Z"
}
---

조회는 성공했지만 일치하는 값이 없을 수 있다면 `Optional`을 반환한다. 예제에서 구매자 이름의 반환형은 `Optional<String>`이다. 이미 준비한 기본값에는 `orElse`를, 값이 없을 때만 계산할 기본값에는 `orElseGet`을 쓴다. 조회나 검증이 실패하면 예외나 오류를 명시한 결과로 전달하고, `Optional` 자체는 항상 인스턴스로 반환한다. [Java SE 21 Optional.orElseGet](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/Optional.html#orElseGet(java.util.function.Supplier))

## 생성: `empty`, `of`, `ofNullable`

결과가 없음을 이미 알면 `Optional.empty()`, 반드시 값이 있어야 하면 `Optional.of(value)`를 쓴다. `of(null)`은 즉시 `NullPointerException`을 던진다. 아래 구매자 이름 조회처럼 레거시 조회가 미등록 ID에 `null`을 반환하는 경계에서는 `ofNullable(value)`로 감싼다.

## 확인: `isPresent`, `isEmpty`, `get`

`isPresent()`는 값이 있으면 참이고 Java 11의 `isEmpty()`는 그 반대다. 같은 인스턴스에서 `isPresent()` 확인 후 `get()`을 호출하는 코드는 동작한다. 단순 변환이나 대체는 `map`과 `orElseGet`으로 의도를 드러낼 수 있다. 각 분기에서 여러 일을 해야 하면 확인과 추출을 같은 지역 변수에 묶은 명시적 분기가 읽기 쉽다. 빈 인스턴스에 바로 `get()`을 호출하면 `NoSuchElementException`이 발생한다.

## 변환: `filter`, `map`, `flatMap`

`filter`는 조건에 맞는 값만 남긴다. 예를 들어 `filter(name -> !name.trim().isEmpty())`는 공백 이름을 제외한다. `map(String::trim)`은 값을 변환하며 변환 결과가 `null`이면 빈 `Optional`을 반환한다. 다음 조회가 이미 `Optional`을 반환한다면 `flatMap`으로 중첩을 피한다. 이 조회는 결과가 없을 때 `Optional.empty()`를 반환해야 한다. `flatMap` 콜백의 결과가 `null`이면 `NullPointerException`이 발생한다. 빈 입력에서는 세 콜백 모두 실행되지 않지만 콜백 인수 자체는 `null`일 수 없다. 콜백이 던진 예외는 호출자에게 전파되므로 `Optional`이 모든 NPE를 막아 주지는 않는다.

## 분기: `ifPresent`, `ifPresentOrElse`

이름이 있을 때만 표시하려면 `ifPresent`, 이름이 없을 때도 별도 작업을 하려면 Java 9의 `ifPresentOrElse`를 쓴다. 후자는 실행한 분기의 콜백만 사용한다. 기록이나 알림처럼 부수효과를 내는 코드는 `map` 안에 끼워 넣기보다 이 메서드나 일반 분기에 드러내는 편이 읽기 쉽다. 체인이 길어져 업무 규칙이 묻히면 이름 있는 메서드나 지역 변수로 단계를 나눈다.

## 대체: `or`, `orElse`, `orElseGet`

Java 9의 `or`는 보조 저장소의 조회처럼 대체 결과도 `Optional`일 때 사용한다. 원본이 비면 공급자를 호출한다. 공급자 자체가 `null`이거나 호출 결과가 `null`이면 `NullPointerException`이 발생한다. `orElse("Guest")`는 이미 준비된 기본값을 꺼낼 때 적합하다. `orElse(guest("eager"))`의 인수는 메서드 호출 전에 평가되므로 구매자를 찾아도 `guest`가 실행된다. `orElseGet(() -> guest("lazy"))`의 람다 본문은 값이 없을 때만 실행된다. 단, 공급자를 만드는 `orElseGet(makeSupplier())`의 `makeSupplier()`는 일반 인수 평가 규칙을 따른다. `orElse(null)`은 허용되지만 명시적인 레거시 경계 밖에서 쓰면 다음 호출자가 다시 `null`을 처리해야 한다.

## 예외: `orElseThrow` 두 오버로드

부재가 현재 작업에서 오류인 경우, Java 10의 `orElseThrow()`는 `get()`과 같은 `NoSuchElementException`을 던지면서 실패 가능성을 호출부에 드러낸다. Java 8부터 있는 `orElseThrow(supplier)`에는 업무에 맞는 예외를 만들도록 맡길 수 있다. 공급자는 빈 경우에만 호출되며, 이때 공급자나 결과가 `null`이면 `NullPointerException`이 발생한다.

## 스트림: `stream`

Java 9의 `stream()`은 값 하나 또는 원소가 없는 순차 스트림을 만든다. 여러 ID의 조회 결과가 `Stream<Optional<T>>`이면 `flatMap(Optional::stream)`으로 값이 있는 결과만 순서대로 이어 붙인다.

## 객체 계약: `equals`, `hashCode`, `toString`

두 빈 `Optional`은 서로 같고, 둘 다 값이 있으면 값의 `equals`를 따른다. 해시는 값의 해시 또는 빈 경우 `0`이다. 값 기반 클래스이므로 `==`로 부재나 동등성을 확인하거나 인스턴스에 잠금을 걸지 않는다. `toString()`은 디버깅에 쓰며 그 문자열의 형식은 정해져 있지 않다. 저장 포맷이나 파싱 규칙으로 삼지 않는다.

## 구매자 조회를 실행해 보기

![ID 7과 8 조회 후 이름이 있으면 그대로 반환하고, 비면 guest를 호출해 Guest를 반환하는 흐름](/assets/img/architecture/2026-11-30-java-optional-ko.svg)

그림은 예제에서 `orElseGet`을 호출하는 두 경로를 보여 준다. ID 7의 이름은 그대로 쓰고, ID 8에서만 `guest`를 호출한다. `orElse` 비교와 나머지 메서드 검증은 코드에 있다.

아래를 `OptionalDemo.java`로 저장한다. 전체 예제에는 Java 11 이상의 JDK가 필요하다.

```java
import java.util.NoSuchElementException;
import java.util.Optional;
import java.util.stream.Collectors;
import java.util.stream.Stream;

public class OptionalDemo {
    static Optional<String> findBuyer(int id) {
        String name = id == 7 ? "Mina" : null;
        return Optional.ofNullable(name);
    }

    static String guest(String label) {
        System.out.println("fallback: " + label);
        return "Guest";
    }

    public static void main(String[] args) {
        Optional<String> buyer = findBuyer(7);
        Optional<String> missing = findBuyer(8);

        System.out.println("eager: " + buyer.orElse(guest("eager")));
        System.out.println("lazy: " +
                buyer.orElseGet(() -> guest("lazy")));
        System.out.println("missing: " +
                missing.orElseGet(() -> guest("missing")));

        System.out.println("map null is empty: " +
                buyer.map(name -> null).isEmpty());
        try {
            buyer.flatMap(name -> null);
        } catch (NullPointerException e) {
            System.out.println("flatMap: NullPointerException");
        }
        try {
            missing.get();
        } catch (NoSuchElementException e) {
            System.out.println("get: NoSuchElementException");
        }
        try {
            missing.orElseThrow();
        } catch (NoSuchElementException e) {
            System.out.println("orElseThrow: NoSuchElementException");
        }
        try {
            missing.orElseThrow(() -> new IllegalStateException("buyer 8"));
        } catch (IllegalStateException e) {
            System.out.println("custom: " + e.getMessage());
        }

        String names = Stream.of(buyer, missing)
                .flatMap(Optional::stream)
                .collect(Collectors.joining(", "));
        System.out.println("stream: " + names);
    }
}
```

```sh
javac -version
java -version
javac --release 11 OptionalDemo.java
java OptionalDemo
```

Zulu OpenJDK 21.0.1에서 실행한 실제 출력이다. 별도 API 컴파일 검사에서 같은 JDK의 `javac --release`를 사용해 Java 8·9·10·11 도입 경계를 확인했다. 예외 공급자 오버로드는 실제 Java 8에서도 작은 별도 예제를 컴파일하고 실행했다.

```text
fallback: eager
eager: Mina
lazy: Mina
fallback: missing
missing: Guest
map null is empty: true
flatMap: NullPointerException
get: NoSuchElementException
orElseThrow: NoSuchElementException
custom: buyer 8
stream: Mina
```

출력에서 ID 7의 이름은 `Mina`인데도 `fallback: eager`가 찍힌다. 같은 ID에 대한 `orElseGet`은 `guest`를 호출하지 않고 `lazy: Mina`를 출력한다. `orElseGet`이 `fallback: missing`을 찍고 `Guest`를 반환하는 경우는 ID 8뿐이다.

## 메서드 요약

괄호 안은 도입된 Java 버전이다. 생성 메서드 행은 현재 인스턴스 대신 입력의 부재나 `null`을 기준으로 읽는다.

| 메서드 | 용도와 빈 경우 |
| --- | --- |
| `empty()` (8) | 빈 결과를 반환한다. |
| `of(value)` (8) | 필수 값을 감싼다. `null`이면 NPE. |
| `ofNullable(value)` (8) | nullable 값을 감싼다. `null`이면 빈 결과. |
| `isPresent()` (8) | 값이 있는지 확인한다. 비면 거짓. |
| `isEmpty()` (11) | 값이 없는지 확인한다. 비면 참. |
| `get()` (8) | 값을 꺼낸다. 비면 `NoSuchElementException`. |
| `filter(predicate)` (8) | 조건으로 거른다. 비면 빈 결과. |
| `map(mapper)` (8) | 값을 변환한다. 비거나 변환값이 `null`이면 빈 결과. |
| `flatMap(mapper)` (8) | `Optional`을 반환하는 조회를 잇는다. 비면 빈 결과. |
| `ifPresent(action)` (8) | 값이 있을 때 실행한다. 비면 아무 일도 하지 않는다. |
| `ifPresentOrElse(…)` (9) | 둘 중 한 작업을 실행한다. 비면 빈 경우의 작업. |
| `or(supplier)` (9) | 대체 `Optional`을 고른다. 비면 공급자를 호출한다. |
| `orElse(value)` (8) | 대체 값을 고른다. 비면 전달받은 인수를 반환한다. |
| `orElseGet(supplier)` (8) | 대체 값을 계산한다. 비면 공급자를 호출한다. |
| `orElseThrow()` (10) | 값을 요구한다. 비면 `NoSuchElementException`. |
| `orElseThrow(supplier)` (8) | 값을 요구한다. 비면 공급자가 만든 예외를 던진다. |
| `stream()` (9) | 값을 순차 스트림으로 바꾼다. 비면 원소가 없다. |
| `equals(other)` (8) | 내용을 비교한다. 비면 다른 빈 `Optional`과 같다. |
| `hashCode()` (8) | 내용의 해시를 구한다. 비면 `0`. |
| `toString()` (8) | 디버깅 문자열을 만든다. 비어 있음이 표시된다. |

## 반환 계약을 정할 때

구매자의 주문 목록을 정상적으로 조회했다면 주문이 없는 경우에는 빈 리스트면 충분하다. `Optional<List<T>>`는 목록 자체의 부재와 조회된 목록의 원소 0개가 서로 다른 뜻일 때 쓴다. 예를 들어 구매자가 없으면 빈 `Optional`, 구매자는 있지만 주문이 없으면 빈 리스트를 담은 `Optional`을 반환한다.

JDK는 `Optional`을 주로 반환 타입으로 설계했다. 필드와 파라미터에 쓰면 부재를 타입에 담을 수 있지만 입력을 감싸는 부담이 생기고 `null` 참조를 전달할 여지도 남는다. DTO나 엔티티에서는 쓰는 직렬화기나 ORM이 부재·명시적 `null`·값을 어떻게 읽고 쓰는지 확인한다. API에서 필드 생략과 `null`의 의미가 다르면 두 상태를 보존하는 모델이 필요하다.

## 참고 문서

- [Java SE 8 Optional API](https://docs.oracle.com/javase/8/docs/api/java/util/Optional.html)
- [Java SE 25 Optional API](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/Optional.html)
