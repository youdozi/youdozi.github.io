---
{
  "title": "Java Optional で値がないときに orElse と orElseGet を使い分ける",
  "description": "正常な検索で値が見つからなければ Optional を使い、検索の失敗は呼び出し側に伝える。購入者の例で orElse と orElseGet を比較する。",
  "language": "ja",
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
  "reviewScope": "Oracle Java 8・25 の API 文書で契約と導入バージョンを照合し、例を Zulu OpenJDK 21.0.1 で実行した。",
  "updatedAt": "2026-12-01T01:10:36.493Z"
}
---

検索が成功しても一致する値が見つからないことがあるなら、`Optional` を返す。この例では購入者名を `Optional<String>` で返す。すでにある既定値には `orElse`、結果が空のときだけ計算する既定値には `orElseGet` を使う。検索や検証の失敗は例外か明示的なエラーとして伝え、`Optional` 自体は必ずインスタンスを返す。 [Java SE 21 Optional.orElseGet](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/Optional.html#orElseGet(java.util.function.Supplier))

## 生成：`empty`、`of`、`ofNullable`

結果がないと分かっていれば `Optional.empty()`、値が必須なら `Optional.of(value)` を使う。`of(null)` は直ちに `NullPointerException` を投げる。下の検索のように、古い処理が未登録の ID に対して `null` を返す場合は、その境界で `ofNullable(value)` を使う。

## 確認と取り出し：`isPresent`、`isEmpty`、`get`

`isPresent()` は値があるときに真になり、Java 11 の `isEmpty()` はその逆になる。同じインスタンスについて `isPresent()` を確認してから `get()` を呼ぶコードは動作する。単純な変換や代替値の処理は `map` や `orElseGet` で意図を表せる。各分岐で複数の処理をするなら、同じローカル変数を確認して値を取り出す明示的な分岐が読みやすい。空のインスタンスから直接 `get()` すると `NoSuchElementException` が発生する。

## 変換：`filter`、`map`、`flatMap`

`filter` は条件を満たす値だけを残す。たとえば `filter(name -> !name.trim().isEmpty())` で、前後の空白を取り除くと空になる名前を除外できる。`map(String::trim)` は値を変換し、変換結果が `null` なら空の `Optional` を返す。次の検索がすでに `Optional` を返す場合は、`flatMap` で入れ子を避けられる。その検索は結果がなければ `Optional.empty()` を返す。`flatMap` のコールバックが `null` を返すと `NullPointerException` が発生する。入力が空ならどのコールバックも実行されないが、コールバック自体に `null` は渡せない。コールバックが投げた例外は呼び出し元に伝わるため、`Optional` ですべての NPE を防げるわけではない。

## 処理の分岐：`ifPresent`、`ifPresentOrElse`

名前があるときだけ表示するなら `ifPresent`、名前がないときにも別の処理をするなら Java 9 の `ifPresentOrElse` を使う。後者は選ばれた分岐のコールバックだけを使う。ログや通知などの副作用は、`map` の中に入れるより、これらのメソッドや明示的な分岐に置くほうが見つけやすい。長いチェーンに業務ルールが埋もれたら、メソッドやローカル変数で処理に名前を付けて分ける。

## 代替値：`or`、`orElse`、`orElseGet`

別のストアを検索する場合のように、代替結果も `Optional` を返すなら Java 9 の `or` を使う。元の結果が空の場合に supplier が呼ばれる。supplier 自体やその戻り値が `null` なら `NullPointerException` が発生する。`orElse("Guest")` は、用意済みの既定値に適している。`orElse(guest("eager"))` は呼び出しの前に引数を評価するため、購入者が見つかっても `guest` が実行される。`orElseGet(() -> guest("lazy"))` では、値がないときだけラムダ本体が実行される。`orElseGet(makeSupplier())` の `makeSupplier()` は通常どおり引数として評価される。`orElse(null)` は使えるが、レガシーとの明示的な境界以外で使うと、次の呼び出し側で再び `null` を扱うことになる。

## 例外：2 つの `orElseThrow` オーバーロード

現在の処理で値の不在がエラーなら、Java 10 の `orElseThrow()` は `get()` と同じ `NoSuchElementException` を投げる。呼び出し箇所で失敗する可能性が伝わる。Java 8 の `orElseThrow(supplier)` は処理に合った例外を生成できる。supplier が呼ばれるのは値がない場合に限る。その場合に supplier や戻り値が `null` なら `NullPointerException` が発生する。

## ストリーム：`stream`

Java 9 の `stream()` は要素が 1 個または 0 個の逐次ストリームを返す。複数の検索結果が `Stream<Optional<T>>` なら、`flatMap(Optional::stream)` で値のある結果だけを元の順序でつなげられる。

## オブジェクトの契約：`equals`、`hashCode`、`toString`

空のインスタンス同士は等しい。両方に値があるときは、値の `equals` に従う。ハッシュ値は値のハッシュ値、空なら `0` となる。`Optional` は値ベースのクラスなので、`==` による不在や等価性の判定、インスタンスでの同期は避ける。`toString()` はデバッグ用で、書式は規定されていない。保存形式やパースの規則に使わない。

## 購入者の検索を実行する

![ID 7 または 8 を検索し、名前があればそれを返し、空なら guest を呼んで Guest を返す。](/assets/img/architecture/2026-11-30-java-optional-ja.svg)

図は、例の `orElseGet` が通る 2 つの経路を示す。ID 7 では名前をそのまま使い、ID 8 のときだけ `guest` を呼ぶ。コードでは `orElse` との比較やほかのメソッドの動作も確認する。

以下を `OptionalDemo.java` として保存する。実行には JDK 11 以上が必要になる。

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

これは Zulu OpenJDK 21.0.1 で得た実際の出力。別途、同じ JDK の `javac --release` で Java 8、9、10、11 の API の導入境界を確認した。例外を生成する supplier を渡すオーバーロードは、別の小さな例を実際の Java 8 でもコンパイルして実行した。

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

ID 7 は名前が `Mina` でも `fallback: eager` と表示される。同じ ID の `orElseGet` は `guest` を呼ばずに `lazy: Mina` と表示する。`orElseGet` が `fallback: missing` を表示して `Guest` を返すのは ID 8 のときだけだ。

## メソッド一覧

括弧内は導入された Java のバージョン。ファクトリーメソッドの右列は、結果や入力が `null` の場合を表す。

| メソッド | 用途と値がない場合 |
| --- | --- |
| `empty()` (8) | 空の結果を返す。 |
| `of(value)` (8) | 必須の値を包む。`null` なら NPE。 |
| `ofNullable(value)` (8) | `null` の可能性がある値を包む。`null` なら空。 |
| `isPresent()` (8) | 値があるか確認する。空なら偽。 |
| `isEmpty()` (11) | 値がないか確認する。空なら真。 |
| `get()` (8) | 値を取り出す。空なら `NoSuchElementException`。 |
| `filter(predicate)` (8) | 条件に合う値を残す。入力が空なら空。 |
| `map(mapper)` (8) | 値を変換する。入力が空か結果が `null` なら空。 |
| `flatMap(mapper)` (8) | `Optional` を返す検索をつなぐ。入力が空なら空。 |
| `ifPresent(action)` (8) | 値があれば処理する。空なら何もしない。 |
| `ifPresentOrElse(…)` (9) | 処理を選ぶ。空なら空の場合の処理を実行。 |
| `or(supplier)` (9) | 代替の `Optional` を選ぶ。空なら supplier を呼ぶ。 |
| `orElse(value)` (8) | 代替値を選ぶ。空なら渡された引数を返す。 |
| `orElseGet(supplier)` (8) | 代替値を求める。空なら supplier を呼ぶ。 |
| `orElseThrow()` (10) | 値を要求する。空なら `NoSuchElementException`。 |
| `orElseThrow(supplier)` (8) | 値を要求する。空なら supplier が生成した例外を投げる。 |
| `stream()` (9) | 逐次ストリームにする。空なら要素は 0 個。 |
| `equals(other)` (8) | 内容を比較する。空ならほかの空の `Optional` と等しい。 |
| `hashCode()` (8) | 内容のハッシュ値を返す。空なら `0`。 |
| `toString()` (8) | デバッグ文字列を作る。空ならその状態を示す。 |

## 戻り値の契約を決める

注文の検索に成功して注文が 0 件なら、空のリストで足りる。`Optional<List<T>>` は、リスト自体が存在しない場合と、取得したリストの要素が 0 個の場合で意味が違うときに使う。たとえば購入者がいなければ空の `Optional`、購入者はいるが注文がなければ空のリストを含む `Optional` を返す。

JDK は主に戻り値の型として `Optional` を設計している。フィールドや引数で使えば不在を型で表現できるものの、入力時に包む手間が増え、呼び出し側が `null` 参照を渡す余地も残る。DTO やエンティティでは、シリアライザーや ORM がフィールドの省略、明示的な `null`、値のそれぞれをどう読み書きするか確認する。API 上で省略と `null` の意味が違うなら、両方の状態を保つモデルを使う。

## 参考資料

- [Java SE 8 Optional API](https://docs.oracle.com/javase/8/docs/api/java/util/Optional.html)
- [Java SE 25 Optional API](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/Optional.html)
