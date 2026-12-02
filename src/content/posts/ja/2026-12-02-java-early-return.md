---
{
  "title": "Java の早期リターンパターン — ネストした if の失敗条件を先に処理する",
  "description": "Java の注文キャンセルを例に、ガード節で if のネストを浅くし、失敗条件の優先順位と戻り値を5つの入力で確かめます。",
  "language": "ja",
  "translationKey": "2026-12-02-java-early-return",
  "routeSlug": "2026-12-02-java-early-return",
  "kind": "post",
  "publishedAt": "2026-12-02T07:54:34+09:00",
  "categories": [
    "java"
  ],
  "tags": [
    "java",
    "refactoring"
  ],
  "reviewedAt": "2026-12-02",
  "reviewStatus": "source-audited",
  "reviewScope": "Java 言語仕様の return 文を確認し、Zulu OpenJDK 21.0.1 で両メソッドの結果を5つの期待値と照合しました。",
  "reviewSources": [
    "https://docs.oracle.com/javase/specs/jls/se21/html/jls-14.html#jls-14.17"
  ],
  "updatedAt": "2026-12-02T00:51:50Z"
}
---

Javaの注文キャンセル処理をガード節で平坦にする場合は、注文なし、未払い、発送済みの順で確認し、最初に該当した理由を返します。発送済みと記録されていても、`PENDING`の注文は引き続き`NOT_PAID`を返します。**早期リターン**はメソッドの末尾まで進む前に処理を終える方法です。**ガード節**は次の処理に進めない条件で早期リターンします。 [Java Language Specification §14.17](https://docs.oracle.com/javase/specs/jls/se21/html/jls-14.html#jls-14.17)

## ネストした `if` をガード節に変える

`canCancelBefore` は、注文が存在し、支払い済みで、まだ発送されていない場合に、最も内側のブロックで `ALLOWED` を返します。条件を満たさなかった場合は、その階層で該当する理由を返します。`canCancel` は同じ3つの条件を上から順に確認し、最初に見つかった失敗理由を返します。条件の数は3つのままで、ネストの深さとコードを読む順序が変わります。

![注文を受け取り、null、未払い、発送済みの順に確認します。最初に成立した条件に応じて NOT_FOUND、NOT_PAID、ALREADY_SHIPPED を返し、すべて不成立なら ALLOWED を返します。](/assets/img/architecture/java-early-return-ja.svg)

条件が成立しなければ左側を下に進みます。`ALLOWED` に到達するには3つのガード節をすべて通過する必要があります。

## 失敗条件を確認する順序を保つ

最初に `order == null` を確認すれば、注文がない場合に `order.status()` や `order.shipped()` を呼ばずに済みます。支払いの確認は発送の確認より先に行います。データに不整合があり、`PENDING` なのに `shipped` が `true` でも、元のメソッドは `NOT_PAID` を返します。2つの確認を入れ替えると `ALREADY_SHIPPED` が返り、結果を API エラーに対応付ける呼び出し側の動作も変わる可能性があります。

## 5つの入力で両方のメソッドを検証する

以下のコードを `OrderCancellation.java` として保存し、Java 21 で `java OrderCancellation.java` を実行します。`main` は両メソッドの結果をそれぞれ同じ期待値と比較し、どちらかが一致しなければ `AssertionError` をスローします。

```java
public class OrderCancellation {
    enum Status { PENDING, PAID }

    enum Result { NOT_FOUND, NOT_PAID, ALREADY_SHIPPED, ALLOWED }

    record Order(Status status, boolean shipped) {}

    static Result canCancelBefore(Order order) {
        if (order != null) {
            if (order.status() == Status.PAID) {
                if (!order.shipped()) {
                    return Result.ALLOWED;
                }
                return Result.ALREADY_SHIPPED;
            }
            return Result.NOT_PAID;
        }
        return Result.NOT_FOUND;
    }

    static Result canCancel(Order order) {
        if (order == null) {
            return Result.NOT_FOUND;
        }
        if (order.status() != Status.PAID) {
            return Result.NOT_PAID;
        }
        if (order.shipped()) {
            return Result.ALREADY_SHIPPED;
        }
        return Result.ALLOWED;
    }

    public static void main(String[] args) {
        check(null, Result.NOT_FOUND);
        check(new Order(Status.PENDING, false), Result.NOT_PAID);
        check(new Order(Status.PENDING, true), Result.NOT_PAID);
        check(new Order(Status.PAID, true), Result.ALREADY_SHIPPED);
        check(new Order(Status.PAID, false), Result.ALLOWED);
        System.out.println("Both methods passed all 5 cases.");
    }

    private static void check(Order order, Result expected) {
        Result before = canCancelBefore(order);
        Result after = canCancel(order);
        if (before != expected || after != expected) {
            throw new AssertionError(
                "%s: expected %s, before %s, after %s"
                    .formatted(order, expected, before, after)
            );
        }
    }
}
```

| 注文の入力 | 期待される結果 |
| --- | --- |
| `null` | `NOT_FOUND` |
| `PENDING, false` | `NOT_PAID` |
| `PENDING, true` | `NOT_PAID` |
| `PAID, true` | `ALREADY_SHIPPED` |
| `PAID, false` | `ALLOWED` |

Zulu OpenJDK 21.0.1 で実行したところ、両メソッドの結果が表の5つの期待値と一致しました。実際の出力は `Both methods passed all 5 cases.` です。

## ガード節が向いている場面

最初の失敗で処理を終えてよい場合、入力の検証、検索結果がない場合の処理、許可されない状態遷移の拒否にガード節が役立ちます。すべての検証エラーを集めるメソッドで早期リターンを使うと、後続のエラーが結果に含まれないことがあります。成功時と失敗時に共通の監査ログを記録するなら、戻る位置を変えたことでログを通らない経路ができないか確認します。

## 関連記事

- [Java Optional で検索結果がないことを表す](/ja/posts/2026-11-30-java-optional/)
