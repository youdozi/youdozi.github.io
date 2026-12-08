---
{
  "title": "Java는 왜 새 문법을 한꺼번에 넣지 않을까",
  "description": "Brian Goetz의 JavaOne 2026 기조연설을 바탕으로 기존 API를 살린 람다 설계와 패턴 매칭을 단계적으로 도입한 이유를 살펴봅니다.",
  "language": "ko",
  "translationKey": "2026-12-08-javaone-goetz-language-design",
  "routeSlug": "2026-12-08-javaone-goetz-language-design",
  "kind": "post",
  "publishedAt": "2026-12-08T11:04:24+09:00",
  "categories": [
    "java"
  ],
  "tags": [
    "java",
    "lambda",
    "pattern-matching"
  ],
  "reviewedAt": "2026-12-08",
  "reviewStatus": "source-audited",
  "reviewScope": "공식 Java 명세와 JEP를 대조했습니다. 설명용 코드를 최소 실행 프로그램에 넣어 람다는 JDK 8에서, instanceof 패턴은 JDK 17에서 실행했습니다. 후자는 JDK 21의 javac --release 16으로도 컴파일했습니다.",
  "reviewSources": [
    "https://dev.java/community/javaone-2026/sessions/key1452/",
    "https://www.youtube.com/watch?v=fJP3s1A5jGY",
    "https://docs.oracle.com/javase/specs/jls/se8/html/jls-15.html#jls-15.27.3",
    "https://openjdk.org/jeps/394",
    "https://openjdk.org/jeps/440",
    "https://openjdk.org/jeps/441"
  ]
}
---

*Brian Goetz의 JavaOne 2026 기조연설 리뷰*

Java에서 `List.sort(...)`에 람다를 넘기는 코드는 이제 평범하다. 그런데 람다를 처음 설계할 때는 함수 자체를 표현하는 새 타입을 추가하는 방안도 있었다. Java는 `Comparator` 같은 기존 인터페이스에 람다를 연결하는 쪽을 택했다. 덕분에 람다가 등장하기 전에 만들어진 API도, 함수형 인터페이스를 받는다면 새 문법의 혜택을 볼 수 있었다.

Oracle의 Java 언어 아키텍트 Brian Goetz는 2026년 3월 JavaOne 기조연설에서 이런 선택이 어떻게 이뤄지는지 설명한다. 람다와 패턴 매칭을 이미 써 본 Java 개발자라면, 익숙한 코드가 왜 지금의 모습인지 되짚어 보기 좋은 발표다. [JavaOne 공식 세션](https://dev.java/community/javaone-2026/sessions/key1452/) · [발표 영상](https://www.youtube.com/watch?v=fJP3s1A5jGY)

## 쓰고 싶은 코드는 문제를 찾는 단서다

발표 초반에 Goetz는 지역 변수를 스코프에서 빼고 같은 이름을 다시 쓸 수 있게 해 달라는 `undeclare` 제안을 소개한다. 제안자가 당장 겪는 불편은 이해할 수 있다. 하지만 긴 메서드에서 변수 이름을 재사용하기 어렵다는 문제를 언어 차원에서 해결하면, 이후 모든 Java 개발자가 변수의 유효 범위를 읽을 때 새로운 규칙을 고려해야 한다. 메서드가 너무 많은 일을 하는 상황이라면 메서드를 나누는 편이 문제에 더 직접적으로 닿는다. [영상 06:51](https://www.youtube.com/watch?v=fJP3s1A5jGY&t=411s)

이 대목은 팀의 설계 리뷰에도 적용할 수 있다. “공통 API를 추가하자”는 제안을 받으면, 먼저 호출부 몇 곳을 나란히 놓고 어떤 불편이 반복되는지 본다. 같은 규칙이 여러 곳에서 중복된다면 공통 API가 도움이 된다. 한 호출부에서만 생기는 불편이라면 그 코드의 책임과 경계를 조정하는 것으로 해결할 수도 있다. Goetz가 이 대목에서 강조하는 것도 이런 판단을 팀이 함께 내릴 수 있도록 문제부터 구체화하는 일이다. [영상 17:44](https://www.youtube.com/watch?v=fJP3s1A5jGY&t=1064s)

## 람다는 기존 라이브러리의 사용법을 바꿨다

Java 8의 람다는 `Runnable`이나 `Comparator`처럼 하나의 추상 메서드로 동작을 표현하는 함수형 인터페이스를 대상으로 삼는다. 예를 들어 요소를 정렬할 수 있는 `List<String>`인 `names`에는 다음과 같이 길이순 정렬 기준을 넘길 수 있다.

```java
names.sort((left, right) -> Integer.compare(left.length(), right.length()));
```

이 호출에서 컴파일러는 `sort`의 매개변수 타입을 보고 람다의 대상 타입을 결정한다. Goetz의 설명에서 인상적인 부분은 이 선택의 비용을 언어 명세와 컴파일러에만 한정하지 않았다는 점이다. Java 라이브러리들은 이미 인터페이스로 동작을 전달하고 있었다. 그 관례를 활용하자 라이브러리 작성자는 람다 전용 API를 따로 만들 필요가 없었고, 사용자는 익숙한 API에서 즉시 새 문법을 쓸 수 있었다. [영상 40:46](https://www.youtube.com/watch?v=fJP3s1A5jGY&t=2446s) · [Java 언어 명세의 람다 대상 타입](https://docs.oracle.com/javase/specs/jls/se8/html/jls-15.html#jls-15.27.3)

## 패턴 매칭은 자주 쓰는 코드부터 바꿨다

Java 16에서 정식 도입된 `instanceof` 타입 패턴은 타입을 검사하고 명시적으로 캐스팅하던 관용구를 줄여 준다. 다음 코드에서 `value`의 선언 타입은 `Object`로 가정한다. `name`은 타입 검사가 성공한 경로에서 사용할 수 있다. `&&` 오른쪽도 그 경로에 속한다.

```java
if (value instanceof String name && !name.isBlank()) {
    System.out.println(name);
}
```

첫 단계에서 개발자는 익숙한 `instanceof`를 쓰면서 패턴 변수의 스코프를 배울 수 있었다. 이후 Java 21에서는 레코드 패턴과 `switch` 패턴 매칭이 정식 도입됐다. Goetz에 따르면 발표에서 설명한 여러 패턴 기능은 설계 시점이 상당 부분 겹쳤고, 사용자에게는 단계적으로 제공됐다. 첫 릴리스에서 익힌 개념이 다음 기능을 이해할 때 쓰였다는 점에서, 내부 설계 순서와 사용자에게 기능을 제공하는 순서를 다르게 가져갈 이유가 보인다. [영상 46:32](https://www.youtube.com/watch?v=fJP3s1A5jGY&t=2792s) · [JEP 394](https://openjdk.org/jeps/394) · [JEP 440](https://openjdk.org/jeps/440) · [JEP 441](https://openjdk.org/jeps/441)

## 볼 만한 이유

이 발표에서 가장 설득력 있는 사례는 람다다. 새 기능의 가치를 평가할 때 새로 쓸 수 있는 코드와 함께, 이미 존재하는 코드가 얼마나 그대로 쓰일 수 있는지 보여 준다. 반면 Goetz가 말하는 ‘복잡성 예산’은 숫자로 계산하는 기준이 아니다. 팀에서 이 관점을 쓰려면 새 규칙을 배워야 하는 사람, 기존 호출부에 생기는 변경, 앞으로 유지할 예외를 구체적으로 적어 보는 편이 낫다. 시간이 짧다면 **40:46의 람다 설계**와 **46:32의 패턴 매칭 도입**부터 볼 만하다. [발표 영상](https://www.youtube.com/watch?v=fJP3s1A5jGY)

---

영상의 영어 자막과 공식 세션 자료를 바탕으로 작성했습니다. 공식 Java 명세와 JEP를 대조했습니다. 설명용 코드를 최소 실행 프로그램에 넣어 람다는 JDK 8에서, instanceof 패턴은 JDK 17에서 실행했습니다. 후자는 JDK 21의 javac --release 16으로도 컴파일했습니다.
