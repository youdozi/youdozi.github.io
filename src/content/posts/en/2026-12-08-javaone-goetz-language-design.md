---
{
  "title": "Why doesn’t Java add new syntax all at once?",
  "description": "A review of Brian Goetz’s JavaOne 2026 keynote on how lambdas fit existing APIs and why pattern matching arrived in stages.",
  "language": "en",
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
  "reviewScope": "The official Java specification and JEPs were cross-checked. The illustrative snippets were put in minimal programs and run on JDK 8 for the lambda and JDK 17 for the instanceof pattern. The latter was also compiled using JDK 21’s javac --release 16.",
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

*A review of Brian Goetz’s JavaOne 2026 keynote*

Passing a lambda to `List.sort(...)` is routine Java today. When lambdas were first designed, one option was to add a new type to represent functions themselves. Java chose to connect lambdas to existing interfaces such as `Comparator`. That let APIs written before lambdas benefit from the new syntax wherever they already accepted a functional interface.

Brian Goetz, Oracle’s Java language architect, explains how decisions like this get made in his March 2026 JavaOne keynote. If you’ve used lambdas and pattern matching in Java, it’s a chance to see why familiar code looks the way it does. [Official JavaOne session](https://dev.java/community/javaone-2026/sessions/key1452/) · [Keynote video](https://www.youtube.com/watch?v=fJP3s1A5jGY)

## The code you want to write offers a clue to the problem

Early in the talk, Goetz introduces an `undeclare` proposal that would take a local variable out of scope so its name could be reused. The immediate frustration is understandable. Solving name reuse in long methods at the language level, however, would give every Java developer a new rule to keep in mind when reading variable scopes. If a method is doing too much, splitting it addresses the problem more directly. [Video at 06:51](https://www.youtube.com/watch?v=fJP3s1A5jGY&t=411s)

The same reasoning applies in a team design review. When someone proposes a shared API, first put a few call sites side by side and look for friction that repeats. A shared API can help when several places duplicate the same rule. If the problem shows up at only one call site, adjusting that code’s responsibilities and boundaries may solve it. Goetz likewise emphasizes spelling out the problem first so the team can make that judgment together. [Video at 17:44](https://www.youtube.com/watch?v=fJP3s1A5jGY&t=1064s)

## Lambdas changed how we use existing libraries

Java 8 lambdas target functional interfaces such as `Runnable` or `Comparator`, which represent behavior with one abstract method. Given a sortable `List<String>` named `names`, you can pass a comparison that sorts the strings by length.

```java
names.sort((left, right) -> Integer.compare(left.length(), right.length()));
```

The compiler uses the parameter type of `sort` to determine the lambda’s target type. What stands out in Goetz’s explanation is the attention he pays to costs beyond the specification and compiler. Java libraries were already passing behavior through interfaces. By building on that convention, library authors had no need to create separate APIs for lambdas, and users could put the new syntax to work immediately in familiar APIs. [Video at 40:46](https://www.youtube.com/watch?v=fJP3s1A5jGY&t=2446s) · [Lambda target types in the Java Language Specification](https://docs.oracle.com/javase/specs/jls/se8/html/jls-15.html#jls-15.27.3)

## Pattern matching started with a common idiom

The `instanceof` type pattern, finalized in Java 16, shortens the idiom of checking a type and then explicitly casting. The snippet assumes `value` is declared as `Object`. The pattern variable `name` is available along the path where the check succeeds, including on the right-hand side of `&&`.

```java
if (value instanceof String name && !name.isBlank()) {
    System.out.println(name);
}
```

In that first step, developers could learn how pattern variables are scoped while using the familiar `instanceof` operator. Java 21 later finalized record patterns and pattern matching for `switch`. According to Goetz, much of the design work for the pattern features discussed in the talk overlapped, while users received them in stages. The concepts learned in the first release made the next features easier to understand. That gives a reason to put features in users’ hands in an order that differs from the order in which they’re designed. [Video at 46:32](https://www.youtube.com/watch?v=fJP3s1A5jGY&t=2792s) · [JEP 394](https://openjdk.org/jeps/394) · [JEP 440](https://openjdk.org/jeps/440) · [JEP 441](https://openjdk.org/jeps/441)

## Why it’s worth watching

Lambdas are the most persuasive example in the talk. They show how to judge a feature by both the new code it lets people write and how much existing code they can keep using as before. Goetz’s “complexity budget” is a qualitative idea. To apply it in a team, write down who has to learn the new rules, which call sites will change, and which exceptions will need to be maintained. If you’re short on time, start with **lambda design at 40:46** and **the rollout of pattern matching at 46:32**. [Keynote video](https://www.youtube.com/watch?v=fJP3s1A5jGY)

---

This review draws on the video’s English captions and the official session materials. The official Java specification and JEPs were cross-checked. The illustrative snippets were put in minimal programs and run on JDK 8 for the lambda and JDK 17 for the instanceof pattern. The latter was also compiled using JDK 21’s javac --release 16.
