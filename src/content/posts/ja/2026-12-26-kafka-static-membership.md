---
{
  "language": "ja",
  "translationKey": "2026-12-26-kafka-static-membership",
  "routeSlug": "2026-12-26-kafka-static-membership",
  "title": "3 秒で再起動した Kafka コンシューマーが 45 秒止まった理由：group.instance.id を実測",
  "description": "強制終了した Kafka コンシューマーを 3 秒後に再起動すると、正常なコンシューマーまで約 40 秒止まりました。group.instance.id、セッションタイムアウト、終了方法を変えて 90 回測り、固定 ID が役立つ場合と復旧が遅れる場合を整理します。",
  "categories": [
    "architecture"
  ],
  "tags": [
    "kafka",
    "consumer-group",
    "rebalance",
    "java"
  ],
  "kind": "post",
  "publishedAt": "2026-12-26T22:40:17+09:00",
  "reviewedAt": "2026-12-26",
  "reviewStatus": "source-audited",
  "reviewScope": "macOS 27.2.1（Apple M2）、Java 21.0.1、Kafka 4.4.0 の単一 KRaft ブローカーで、パーティション 4 個、コンシューマー 2 個を使って 90 回実行しました。試したのは classic プロトコルだけです。新しい consumer プロトコル、複数ブローカー、ブローカーやネットワークの障害、負荷のある環境、CloseOptions.LEAVE_GROUP は試していません。",
  "reviewSources": [
    "https://kafka.apache.org/44/configuration/consumer-configs/",
    "https://kafka.apache.org/44/configuration/broker-configs/",
    "https://kafka.apache.org/44/design/design/",
    "https://kafka.apache.org/44/javadoc/org/apache/kafka/clients/consumer/CloseOptions.GroupMembershipOperation.html",
    "https://github.com/apache/kafka/blob/4.4.0/clients/src/main/java/org/apache/kafka/clients/consumer/internals/AbstractCoordinator.java",
    "https://github.com/apache/kafka/blob/4.4.0/group-coordinator/src/main/java/org/apache/kafka/coordinator/group/GroupMetadataManager.java",
    "https://github.com/apache/kafka/blob/4.4.0/group-coordinator/src/main/java/org/apache/kafka/coordinator/group/OffsetMetadataManager.java"
  ]
}
---

2 つある Kafka コンシューマーの片方を強制終了し、3 秒後に同じ設定で起動し直しました。止めたコンシューマーのパーティションは 45 秒間処理されず、**正常だったもう一方のコンシューマーも約 40 秒止まりました。** それぞれに一意の `group.instance.id` を固定すると、同じ状況での中断は 3.8 秒に縮まり、もう一方は止まりませんでした。

ただし、固定 ID には代償があります。戻ってこないコンシューマーの場合、正常終了していても、セッションタイムアウトが過ぎるまでパーティションは引き継がれません。次の表は、デフォルト値の `session.timeout.ms=45000` で 5 回ずつ測った中断時間の中央値です。

| 状況 | ID 未設定 | 一意の ID を固定 |
| --- | --- | --- |
| 正常終了、3 秒後に再起動 | **1.2 秒**（再割り当て 2 回） | 3.7 秒（再割り当てなし） |
| 強制終了、3 秒後に再起動 | 45.1 秒（再割り当て 1 回） | **3.8 秒**（再割り当てなし） |
| 正常終了、復帰なし | **1.2 秒** | 46.8 秒 |
| 強制終了、復帰なし | 46.2 秒 | 46.1 秒 |

中断時間は、止めたコンシューマーが担当していたパーティションで、メッセージの処理記録が途切れた最長の間隔です。パーティションとコンシューマーグループの基本は、[Kafka イベントストリーミング入門](/ja/posts/2026-10-31-kafka-event-streaming/)で扱いました。

## 中断時間を分けるもの

![コンシューマーが停止すると、まず LeaveGroup を送ったかで分かれる。固定 ID なしで正常終了した場合はすぐに再割り当てされ、中断は 0.1～2.7 秒。送っておらず、セッションの期限内に新プロセスが参加しなければ、期限切れ後に再割り当てされ、中断はタイムアウトより 0.2～3.0 秒長い。期限内に参加し group.instance.id が同じなら、再割り当てなしで同じパーティションを維持し、中断は 3.5～4.4 秒。ID が同じでなければ旧メンバーの期限切れを待ち、RangeAssignor では他方のコンシューマーも止まる。](/assets/img/architecture/2026-12-26-kafka-static-membership-ja.svg)

図の時間は、この実験で得られた範囲です。分かれ道は 3 つあります。

1. **離脱を知らせたか。** ID のないコンシューマーは `close()` で LeaveGroup を送ります。固定 ID があると、デフォルトでは送りません。強制終了（`SIGKILL`）では、どちらも送る機会がありません。
2. **セッションの期限が切れる前に戻ったか。** 戻らなければ、ブローカーは期限が切れてからメンバーを外します。
3. **ブローカーが同じメンバーだと認識できるか。** ID が同じなら、以前の割り当てをそのまま返します。ID がなければ、再起動したプロセスは新しいメンバーになり、すでに終了した旧メンバーもグループに残っています。

1 つ目は [4.4.0 のクライアントのソース](https://github.com/apache/kafka/blob/4.4.0/clients/src/main/java/org/apache/kafka/clients/consumer/internals/AbstractCoordinator.java#L1188-L1194)と [CloseOptions のドキュメント](https://kafka.apache.org/44/javadoc/org/apache/kafka/clients/consumer/CloseOptions.GroupMembershipOperation.html)で、3 つ目は[ブローカーのソース](https://github.com/apache/kafka/blob/4.4.0/group-coordinator/src/main/java/org/apache/kafka/coordinator/group/GroupMetadataManager.java#L8108-L8143)で確認しました。実験結果とも一致しています。

## 実験条件

2026 年 12 月 26 日に、1 台の Mac で実行しました。

| 項目 | 値 |
| --- | --- |
| 環境 | macOS 27.2.1、Apple M2、メモリ 16 GB、Java 21.0.1、Docker 不使用 |
| Kafka | ブローカー、クライアントとも 4.4.0、KRaft ブローカー 1 台 |
| トピックとグループ | 試行ごとに新規作成、パーティション 4 個、コンシューマープロセス 2 個 |
| プロトコル | `group.protocol=classic` |
| 割り当て戦略 | `RangeAssignor`（明記した比較のみ `CooperativeStickyAssignor`） |
| セッションタイムアウト | 10 秒、45 秒（`heartbeat.interval.ms` はどちらも 3 秒） |
| 送信間隔 | パーティションごとに 100 ms に 1 件 |
| コミット | 自動コミットを無効にし、`poll()` のまとまりごとに `commitSync()` |
| 終了 | 正常終了は `SIGTERM` の後に `close()`、強制終了は `SIGKILL` |
| 再起動 | 終了シグナルの 3 秒後に新しい JVM を起動 |

18 条件を 5 回ずつ、合計 90 回を順番に実行しました。条件の順序は回ごとに入れ替え、止めるコンシューマーは交互に選びました。ハートビート周期の特定の時点に偏らないよう、終了前に 0～3 秒のランダムな待ち時間も入れています。各試行は、タイムアウトよりさらに 10 秒長く観察しました。

時刻は同じコンピューターの `System.currentTimeMillis()` で記録し、終了シグナルを送る直前を 0 秒としました。試行中、この時計と単調時計（`System.nanoTime()`）の差の変化は最大 2 ms でした。送信間隔が 100 ms なので、それより小さい差に意味はありません。終了前の 4 秒間でも、処理の間隔は最大 0.38 秒まで開きました。ほかのプログラムも動いている、普通のデスクトップ環境です。

## 再起動：ID がないと終了方法で結果が変わる

`RangeAssignor` での結果です。時間の単位は秒で、`中央値 [最小–最大]` で表します。条件の最後の値はセッションタイムアウトです。

| 条件 | 再割り当て | 止めたコンシューマーのパーティションの中断 | 他方のコンシューマーのパーティションの中断 |
| --- | --- | --- | --- |
| ID なし、正常、10 秒 | 2 回 | 1.1 [0.2–2.7] | 0.1 [0.1–0.4] |
| ID なし、正常、45 秒 | 2 回 | 1.2 [0.3–2.6] | 0.1 [0.1–0.2] |
| ID なし、強制、10 秒 | 1 回 | 10.0 [10.0–10.1] | **4.4 [3.7–5.4]** |
| ID なし、強制、45 秒 | 1 回 | 45.1 [45.0–45.2] | **40.3 [38.7–41.0]** |
| ID 固定、正常、10 秒 | 0 回 | 3.6 [3.5–4.3] | 0.1 [0.1–0.2] |
| ID 固定、正常、45 秒 | 0 回 | 3.7 [3.5–4.4] | 0.2 [0.1–0.3] |
| ID 固定、強制、10 秒 | 0 回 | 3.7 [3.6–3.8] | 0.1 [0.1–0.1] |
| ID 固定、強制、45 秒 | 0 回 | 3.8 [3.6–4.4] | 0.1 [0.1–0.2] |

終了シグナルを基準にした、新しい割り当てと処理再開の時刻です。単位は秒で、最小–最大で表します。

| 条件 | 新しい割り当ての時刻 | 処理再開の時刻 |
| --- | --- | --- |
| ID なし、正常、10 秒 | 0.24–2.66 | 0.25–2.76 |
| ID なし、正常、45 秒 | 0.39–2.65 | 0.41–2.66 |
| ID なし、強制、10 秒 | 9.93–10.00 | 9.94–10.03 |
| ID なし、強制、45 秒 | 44.96–45.02 | 44.98–45.15 |
| ID 固定、正常、10 秒 | 3.55–4.32 | 3.57–4.35 |
| ID 固定、正常、45 秒 | 3.56–4.35 | 3.58–4.42 |
| ID 固定、強制、10 秒 | 3.56–3.71 | 3.59–3.74 |
| ID 固定、強制、45 秒 | 3.55–4.34 | 3.58–4.37 |

再割り当ては、グループの generation が進んだ回数です。正常終了の「2 回」は離脱時と復帰時の 1 回ずつで、新しい割り当ての時刻は 1 回目のものです。固定 ID の場合は、再起動したコンシューマーが以前と同じパーティションを受け取った時刻です。

固定 ID での中断 3.5～4.4 秒の大半は、意図的に空けた 3 秒です。残りは、新しい JVM が起動してグループに参加するまでの時間です。再起動が遅ければ、中断も長くなります。一方、ID なしの正常終了では、もう一方のコンシューマーがすぐに引き継ぐため、中断はさらに短くなりました。**固定 ID によって正常な再起動が速くなったわけではありません。** パーティションが移動しなくなっただけです。

### 動いていたコンシューマーが止まった理由

ID なしで強制終了し、再起動した試行 1 回分の記録です。`c1` が止めたコンシューマー、`c1-2` が再起動したプロセスです。1 列目は終了シグナルからの ms です。

```text
0      runner  signal    c1
3006   runner  restart   c1
3107   c1-2    started   pid 99416
6452   c2-1    revoked   gen 1  2 3
44965  c2-1    assigned  gen 2  0 1
44982  c1-2    assigned  gen 2  2 3
```

再起動した `c1-2` が新しいメンバーとして参加すると、再割り当てが始まります。`c2` は次のハートビートでそれを知り、自分のパーティション 2 と 3 を手放します。ところがブローカーは、[全メンバーが参加し直すまで](https://github.com/apache/kafka/blob/4.4.0/group-coordinator/src/main/java/org/apache/kafka/coordinator/group/GroupMetadataManager.java#L7121-L7143)この段階を終えません。すでに終了した旧 `c1` は参加できないため、セッションの期限が切れる 45 秒まで全員が待ちます。素早く再起動したことが、かえって正常なコンシューマーを止めたのです。復帰しなかった場合は、もう一方のコンシューマーは止まりませんでした。

この条件の 10 回中 5 回では、2 つのコンシューマーのパーティションが入れ替わりもしました。固定 ID で同じ状況を作ると、記録は次のように終わります。

```text
0      runner  signal    c1
3010   runner  restart   c1
3116   c1-2    started   pid 16733
3736   c1-2    assigned  gen 1  0 1
```

generation は 1 のままで、`c2` には何も起きません。

### 協調的な割り当てでは処理は続いたが、コミットは失敗した

ID なしで強制終了後に再起動する条件だけ、`CooperativeStickyAssignor` でも 5 回ずつ測りました。

| タイムアウト | 止めたコンシューマーのパーティションの中断 | 他方のコンシューマーのパーティションの中断 | 他方のコンシューマーのコミット失敗 |
| --- | --- | --- | --- |
| 10 | 10.1 [10.0–10.1] | 0.1 [0.1–0.1] | 試行ごとに 35–55 回 |
| 45 | 45.1 [45.1–45.1] | 0.1 [0.1–0.2] | 試行ごとに 386–412 回 |

もう一方のコンシューマーは処理を続けました。しかし期限切れを待つあいだ、`commitSync()` は `RebalanceInProgressException` で失敗し続けました。この実験では、再割り当て後にコミットが再び成功し、重複処理もありませんでした。その間にもう一方のコンシューマーまで落ちれば、コミットできなかった分を読み直す可能性がありますが、そのケースは試していません。処理は[同じイベントを 2 回受け取っても安全](/ja/posts/2026-12-19-kafka-idempotent-consumer/)にしておくのがよいでしょう。

## 復帰なし：固定 ID では正常終了も遅れて伝わる

コンシューマーを起動し直さなかった結果です。すべての試行で再割り当ては 1 回、残ったコンシューマーが 4 つのパーティションをすべて引き受けました。残ったコンシューマーがもともと担当していたパーティションの中断は、最大 0.33 秒でした。

| 条件 | 止めたコンシューマーのパーティションの中断 | 新しい割り当ての時刻 | 処理再開の時刻 |
| --- | --- | --- | --- |
| ID なし、正常、10 秒 | 1.9 [0.8–2.6] | 0.72–2.58 | 0.74–2.65 |
| ID なし、正常、45 秒 | 1.2 [0.1–2.0] | 0.05–1.97 | 0.13–2.06 |
| ID なし、強制、10 秒 | 11.1 [10.2–13.0] | 10.13–13.01 | 10.14–13.02 |
| ID なし、強制、45 秒 | 46.2 [45.3–47.5] | 45.19–47.41 | 45.24–47.47 |
| ID 固定、正常、10 秒 | **11.5 [10.2–12.3]** | 10.23–12.29 | 10.24–12.38 |
| ID 固定、正常、45 秒 | **46.8 [45.9–47.9]** | 45.83–47.89 | 45.86–47.98 |
| ID 固定、強制、10 秒 | 12.2 [10.2–13.0] | 10.10–12.90 | 10.14–12.92 |
| ID 固定、強制、45 秒 | 46.1 [45.4–48.0] | 45.30–47.89 | 45.39–47.93 |

本当に障害で戻れない場合、固定 ID は役に立ちませんでした。中断時間を決めたのはタイムアウトです。タイムアウトを超えた 0.2～3.0 秒は、残ったコンシューマーが次のハートビート（3 秒間隔）で再割り当てに気づくまでの時間として説明できます。

注意したいのは、**固定 ID と正常終了の組み合わせ**です。コンシューマーを恒久的に減らすときも、パーティションはタイムアウトのあいだ放置されます。4.4 のドキュメントによると、この場合は `consumer.close(CloseOptions.groupMembershipOperation(CloseOptions.GroupMembershipOperation.LEAVE_GROUP))` で離脱を知らせられます。この方法は実行していません。

### コミットでも期限の計測はやり直される

強制終了後にセッションの期限切れを待った試行では、新しい割り当ては早くてもタイムアウトの 0.09 秒前でした。ハートビートは 3 秒間隔なので、最大 3 秒ほど早く期限が切れそうですが、そうはなりませんでした。classic グループでは[オフセットのコミットでもセッションが延長](https://github.com/apache/kafka/blob/4.4.0/group-coordinator/src/main/java/org/apache/kafka/coordinator/group/OffsetMetadataManager.java#L489-L497)され、この実験では約 0.1 秒ごとにコミットしていたためと考えられます。コミットの少ないコンシューマーなら、もっと早く期限が切れる可能性があります。その条件は測っていません。

## どう設定するか

この結果を適用するときの判断基準です。

- **短い再起動が多いなら、固定 ID を使います。** セッションタイムアウトは、終了してから参加し直すまでの実際の時間に対して十分な余裕が必要です。超えると、復帰しなかった場合と同じ扱いになります。
- **ID はグループ内で一意で、再起動後も同じでなければなりません。** [公式ドキュメント](https://kafka.apache.org/44/configuration/consumer-configs/)は、同じ ID を同時に使えるインスタンスを 1 つに限っています。起動のたびにランダムに生成すると効果がありません。
- **タイムアウトは、障害時に許容する中断時間でもあります。** 長くすれば遅い再起動を吸収できますが、本当の障害でも引き継ぎがその分遅れます。
- **ID を固定できないなら、確実に正常終了させます。** `SIGTERM` を受け取り、`close()` まで終える必要があります。終了の猶予時間が短くて強制終了されると、45 秒の条件になります。

## 手元で再現する

JDK 17 以降、Bash、Python 3 が必要で、約 135 MB をダウンロードします。上の結果を確認したのは Java 21.0.1 だけです。

```sh
mkdir kafka-restart-lab && cd kafka-restart-lab
F=kafka_2.13-4.4.0.tgz
curl -O "https://downloads.apache.org/kafka/4.4.0/$F" -O "https://downloads.apache.org/kafka/4.4.0/$F.sha512"
[ "$(shasum -a 512 $F | cut -d' ' -f1)" = "$(sed 's/^[^:]*://' $F.sha512 | tr -d ' \n' | tr A-F a-f)" ] && echo "checksum OK"
mkdir kafka && tar xzf "$F" -C kafka --strip-components 1
```

次の 3 つのファイルを同じフォルダーに作ります。`broker.sh` は `127.0.0.1:41092` で使い捨てのブローカーを起動します。

`broker.sh`

```bash
#!/usr/bin/env bash
# Starts one throwaway KRaft broker on 127.0.0.1:41092.
set -euo pipefail
mkdir broker
cat >broker/server.properties <<EOF
process.roles=broker,controller
node.id=1
controller.quorum.voters=1@127.0.0.1:41093
listeners=PLAINTEXT://127.0.0.1:41092,CONTROLLER://127.0.0.1:41093
advertised.listeners=PLAINTEXT://127.0.0.1:41092
controller.listener.names=CONTROLLER
listener.security.protocol.map=PLAINTEXT:PLAINTEXT,CONTROLLER:PLAINTEXT
log.dirs=$PWD/broker/data
offsets.topic.replication.factor=1
offsets.topic.num.partitions=1
auto.create.topics.enable=false
# Small preallocated index files: the default took about 80 MB per topic here.
log.index.size.max.bytes=102400
EOF
export LOG_DIR="$PWD/broker/logs" KAFKA_JMX_OPTS=" "
kafka/bin/kafka-storage.sh format -t "$(kafka/bin/kafka-storage.sh random-uuid)" -c broker/server.properties
export KAFKA_HEAP_OPTS="-Xms256m -Xmx512m"
nohup kafka/bin/kafka-server-start.sh broker/server.properties >broker/broker.log 2>&1 &
echo $! >broker/pid
until grep -q 'Kafka Server started' broker/broker.log; do
  kill -0 "$(cat broker/pid)" || { tail broker/broker.log; exit 1; }
  sleep 1
done
echo "broker ready"
```

`RestartLab.java` はプロデューサーと 2 つのコンシューマープロセスを動かし、片方を止めて、すべてのイベントを記録します。

`RestartLab.java`

```java
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Random;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.stream.Collectors;
import org.apache.kafka.clients.admin.Admin;
import org.apache.kafka.clients.admin.NewTopic;
import org.apache.kafka.clients.consumer.CommitFailedException;
import org.apache.kafka.clients.consumer.ConsumerRebalanceListener;
import org.apache.kafka.clients.consumer.KafkaConsumer;
import org.apache.kafka.clients.producer.KafkaProducer;
import org.apache.kafka.clients.producer.ProducerRecord;
import org.apache.kafka.common.GroupState;
import org.apache.kafka.common.TopicPartition;
import org.apache.kafka.common.errors.RebalanceInProgressException;
import org.apache.kafka.common.serialization.StringDeserializer;
import org.apache.kafka.common.serialization.StringSerializer;

public class RestartLab {
  static final int PARTITIONS = 4;
  static final long PRODUCE_EVERY_MS = 100, DOWN_MS = 3_000, OBSERVE_EXTRA_MS = 10_000;
  static volatile boolean running = true;

  public static void main(String[] args) throws Exception {
    if (args[0].equals("consumer")) consume(args[1], args[2], args[3], args[4], args[5], args[6]);
    else run(args);
  }

  // One line per event: wall-clock ms, process, event, detail
  static void log(String who, String event, Object detail) {
    System.out.println(System.currentTimeMillis() + "," + who + "," + event + "," + detail);
  }

  // ---- consumer process ----
  static void consume(String servers, String topic, String who, String member,
                      String sessionMs, String assignor) {
    Map<String, Object> config = new HashMap<>(Map.of(
        "bootstrap.servers", servers, "group.id", topic, "group.protocol", "classic",
        "session.timeout.ms", sessionMs, "heartbeat.interval.ms", "3000",
        "partition.assignment.strategy", "org.apache.kafka.clients.consumer." + assignor,
        "enable.auto.commit", "false", "auto.offset.reset", "earliest",
        "key.deserializer", StringDeserializer.class, "value.deserializer", StringDeserializer.class));
    if (member.equals("static")) config.put("group.instance.id", who);

    Thread main = Thread.currentThread();
    Runtime.getRuntime().addShutdownHook(new Thread(() -> { // runs on SIGTERM, not on SIGKILL
      running = false;
      try { main.join(); } catch (InterruptedException e) { main.interrupt(); }
    }));
    log(who, "started", "pid " + ProcessHandle.current().pid());
    KafkaConsumer<String, String> consumer = new KafkaConsumer<>(config);
    consumer.subscribe(List.of(topic), new ConsumerRebalanceListener() {
      void owned(String event, Collection<TopicPartition> changed) {
        log(who, event, "gen " + consumer.groupMetadata().generationId() + " " + changed.stream()
            .map(p -> "" + p.partition()).sorted().collect(Collectors.joining(" ")));
      }
      public void onPartitionsAssigned(Collection<TopicPartition> p) { owned("assigned", p); }
      public void onPartitionsRevoked(Collection<TopicPartition> p) { owned("revoked", p); }
      public void onPartitionsLost(Collection<TopicPartition> p) { owned("lost", p); }
    });
    while (running) {
      var records = consumer.poll(Duration.ofMillis(100));
      for (var r : records) log(who, "record", r.partition() + " " + r.offset() + " " + r.timestamp());
      try {
        if (!records.isEmpty()) consumer.commitSync();
      } catch (RebalanceInProgressException | CommitFailedException e) {
        log(who, "commit-failed", e.getClass().getSimpleName());
      }
    }
    log(who, "closing", "");
    consumer.close(); // default behavior: a static member does not send LeaveGroup
    log(who, "closed", "");
  }

  // ---- experiment runner ----
  // run <bootstrap> <output dir> <first rep> <last rep> <condition>...
  // condition: <dynamic|static>-<session seconds>-<term|kill>-<restart|gone>[-cooperative]
  static void run(String[] a) throws Exception {
    for (int rep = Integer.parseInt(a[3]); rep <= Integer.parseInt(a[4]); rep++) {
      List<String> order = new ArrayList<>(List.of(a).subList(5, a.length));
      Collections.shuffle(order, new Random(rep));
      for (String condition : order) trial(a[1], Path.of(a[2]), condition, rep);
    }
  }

  static Process start(String servers, Path dir, String topic, String who, int run, String[] c)
      throws Exception {
    String assignor = c.length > 4 ? "CooperativeStickyAssignor" : "RangeAssignor";
    return new ProcessBuilder(ProcessHandle.current().info().command().orElse("java"), "-Xmx128m",
        "-cp", System.getProperty("java.class.path"), "RestartLab", "consumer",
        servers, topic, who, c[0], c[1] + "000", assignor)
        .redirectOutput(dir.resolve(who + "-" + run + ".csv").toFile())
        .redirectError(dir.resolve(who + "-" + run + ".err").toFile()).start();
  }

  static void trial(String servers, Path out, String condition, int rep) throws Exception {
    String[] c = condition.split("-");
    String topic = condition + "-r" + rep;
    Path dir = Files.createDirectories(out.resolve(topic));
    StringBuilder notes = new StringBuilder();
    long clock = System.currentTimeMillis() - System.nanoTime() / 1_000_000;
    var timer = Executors.newSingleThreadScheduledExecutor();
    List<Process> started = new ArrayList<>();
    try (Admin admin = Admin.create(Map.<String, Object>of("bootstrap.servers", servers));
         var producer = new KafkaProducer<String, String>(Map.of("bootstrap.servers", servers, "acks", "all",
             "key.serializer", StringSerializer.class, "value.serializer", StringSerializer.class))) {
      admin.createTopics(List.of(new NewTopic(topic, PARTITIONS, (short) 1))).all().get();
      timer.scheduleAtFixedRate(() -> {
        for (int p = 0; p < PARTITIONS; p++) producer.send(new ProducerRecord<>(topic, p, null, "x"));
      }, 0, PRODUCE_EVERY_MS, TimeUnit.MILLISECONDS);

      started.add(start(servers, dir, topic, "c1", 1, c));
      started.add(start(servers, dir, topic, "c2", 1, c));
      for (long limit = System.nanoTime() + 60_000_000_000L; !balanced(admin, topic); Thread.sleep(200))
        if (System.nanoTime() > limit) throw new IllegalStateException(topic + " never became stable");
      // The random extra wait moves the stop time around within the 3 s heartbeat cycle.
      Thread.sleep(5_000 + new Random(topic.hashCode()).nextInt(3_000));

      String who = rep % 2 == 1 ? "c1" : "c2";
      Process victim = started.get(rep % 2 == 1 ? 0 : 1);
      long t0 = System.currentTimeMillis();
      if (c[2].equals("kill")) victim.destroyForcibly(); else victim.destroy();
      notes.append(t0).append(",runner,signal,").append(who).append('\n');
      victim.waitFor();
      notes.append(System.currentTimeMillis()).append(",runner,exited,").append(victim.exitValue()).append('\n');
      if (c[3].equals("restart")) {
        Thread.sleep(Math.max(0, t0 + DOWN_MS - System.currentTimeMillis()));
        notes.append(System.currentTimeMillis()).append(",runner,restart,").append(who).append('\n');
        started.add(start(servers, dir, topic, who, 2, c));
      }
      Thread.sleep(Math.max(0, t0 + Long.parseLong(c[1]) * 1000 + OBSERVE_EXTRA_MS - System.currentTimeMillis()));
      notes.append(System.currentTimeMillis()).append(",runner,end,\n");
      long drift = System.currentTimeMillis() - System.nanoTime() / 1_000_000 - clock;
      notes.append(System.currentTimeMillis()).append(",runner,clock-drift-ms,").append(drift).append('\n');
    } finally {
      timer.shutdownNow();
      started.forEach(Process::destroy);
      for (Process p : started) p.waitFor();
    }
    Files.writeString(dir.resolve("runner.csv"), notes);
    System.out.println("done " + topic);
  }

  static boolean balanced(Admin admin, String group) throws Exception {
    try {
      var g = admin.describeConsumerGroups(List.of(group)).all().get().get(group);
      return g.groupState() == GroupState.STABLE && g.members().size() == 2
          && g.members().stream().allMatch(m -> m.assignment().topicPartitions().size() == 2);
    } catch (ExecutionException e) {
      return false; // the group does not exist yet
    }
  }
}
```

`analyze.py` は記録をまとめて表を作ります。

`analyze.py`

```python
"""Usage: python3 analyze.py <results dir>   Writes trials.csv, gaps.csv and events.csv there."""
import csv
import statistics
import sys
from collections import defaultdict
from pathlib import Path

GAP_MS = 500  # list every pause of at least this length; records are produced every 100 ms
root = Path(sys.argv[1])
trials, gaps, events = [], [], []

for folder in sorted(p for p in root.iterdir() if (p / "runner.csv").exists()):
    condition, rep = folder.name.rsplit("-r", 1)
    lines = []
    for file in folder.glob("*.csv"):
        for line in file.read_text().splitlines():
            at, who, event, detail = line.split(",", 3)
            lines.append((int(at), who if who == "runner" else file.stem, event, detail))  # c1-2: c1 restarted
    lines.sort(key=lambda line: line[0])
    mark = {event: (at, detail) for at, who, event, detail in lines if who == "runner"}
    t0, victim = mark["signal"]
    stopped = victim + "-1"
    end = mark["end"][0]

    owner, assigned, before, after, duplicates = {}, [], 0, 0, 0
    seen, records = defaultdict(set), defaultdict(list)
    for at, who, event, detail in lines:
        if at > end:
            break
        if event == "record":
            partition, offset, created = map(int, detail.split())
            duplicates += offset in seen[partition]
            seen[partition].add(offset)
            records[partition].append((at, who, created))
            continue
        events.append([condition, rep, at - t0, who, event, detail])
        if event == "assigned":
            generation, *partitions = detail.split()[1:]
            after = int(generation)
            if at < t0:
                before = after
                owner.update({int(p): who[:2] for p in partitions})
            else:
                assigned.append(at - t0)

    pause, resumed = {"stopped": [], "other": []}, []
    moved, produced, normal = False, 0, 0
    for partition, rows in sorted(records.items()):
        side = "stopped" if owner[partition] == victim else "other"
        moved |= side == "stopped" and any(at >= t0 and who[:2] != victim for at, who, _ in rows)
        steady = [t0 - 4000] + [at for at, _, _ in rows if t0 - 4000 <= at <= t0] + [t0]
        normal = max(normal, max(b - a for a, b in zip(steady, steady[1:])))  # before the stop
        times = [(at, who) for at, who, _ in rows] + [(end, "end")]
        window = [(a, b) for a, b in zip(times, times[1:]) if b[0] >= t0]
        pause[side].append(max(b[0] - a[0] for a, b in window))
        if side == "stopped":
            last = max(at for at, who, _ in rows if who == stopped)
            resumed.append((last - t0, min(at for at, who in times if at >= last and who != stopped) - t0))
        for (a, was), (b, now) in window:
            if b - a >= GAP_MS:
                gaps.append([condition, rep, partition, side, a - t0, b - t0, b - a, was, now])
        created = sorted({c for _, _, c in rows})
        produced = max(produced, max(b - a for a, b in zip(created, created[1:])))
    trials.append([condition, rep, victim, " ".join(str(p) for p in sorted(owner) if owner[p] == victim),
                   t0, mark["exited"][0] - t0, mark["exited"][1],
                   mark["restart"][0] - t0 if "restart" in mark else "",
                   after - before, moved, assigned[0] if assigned else "",
                   max(resumed)[0], max(b for _, b in resumed), max(pause["stopped"]), max(pause["other"]), normal,
                   duplicates, sum(max(s) + 1 - len(s) for s in seen.values()),
                   produced, mark["clock-drift-ms"][1]])

HEAD = ("condition rep stopped stopped_partitions stop_epoch_ms exited_ms exit_code restart_ms "
        "rebalances moved_to_other first_assigned_ms last_ms resumed_ms stopped_pause_ms other_pause_ms "
        "normal_pause_ms duplicates missing producer_max_interval_ms clock_drift_ms").split()
for name, head, rows in (
        ("trials", HEAD, trials),
        ("gaps", "condition rep partition side last_ms next_ms pause_ms last_by next_by".split(), gaps),
        ("events", "condition rep ms process event detail".split(), events)):
    with open(root / f"{name}.csv", "w", newline="") as file:
        csv.writer(file, lineterminator="\n").writerows([head, *rows])

print("longest pause in seconds, median [min-max]")
print(f"{'condition':36} n rebalances moved  stopped consumer    other consumer")
for condition in dict.fromkeys(row[0] for row in trials):
    rows = [dict(zip(HEAD, row)) for row in trials if row[0] == condition]
    def span(key):
        values = [row[key] / 1000 for row in rows]
        return f"{statistics.median(values):.1f} [{min(values):.1f}-{max(values):.1f}]"
    count = "/".join(str(n) for n in sorted({row["rebalances"] for row in rows}))
    moved = f"{sum(row['moved_to_other'] for row in rows)}/{len(rows)}"
    print(f"{condition:36} {len(rows)} {count:10} {moved:5}  {span('stopped_pause_ms'):18}  {span('other_pause_ms')}")
```

差が最も大きい 2 条件を 1 回ずつ実行します。約 2 分 30 秒かかります。

```sh
chmod +x broker.sh && ./broker.sh
javac -proc:none -cp "kafka/libs/*" RestartLab.java
java -cp ".:kafka/libs/*" RestartLab run 127.0.0.1:41092 results 1 1 dynamic-45-kill-restart static-45-kill-restart
python3 analyze.py results
```

次は、このコマンドを実際に実行した出力です。`moved` は、止めたコンシューマーのパーティションを他方のコンシューマーが処理した試行の数です。ID なしの条件では、実行するたびに変わることがあります。

```text
longest pause in seconds, median [min-max]
condition                            n rebalances moved  stopped consumer    other consumer
dynamic-45-kill-restart              1 1          1/1    45.0 [45.0-45.0]    40.6 [40.6-40.6]
static-45-kill-restart               1 0          0/1    3.6 [3.6-3.6]       0.1 [0.1-0.1]
```

90 回すべてを実行するには、全条件を渡します。約 80 分かかりました。

```sh
CASES=$(for id in dynamic static; do for s in 10 45; do for stop in term kill; do for after in restart gone; do
  echo "$id-$s-$stop-$after"; done; done; done; done)
java -cp ".:kafka/libs/*" RestartLab run 127.0.0.1:41092 results 1 5 $(echo $CASES) \
  dynamic-10-kill-restart-cooperative dynamic-45-kill-restart-cooperative
python3 analyze.py results
```

`results/` の `trials.csv` には試行ごとの再割り当ての有無と時刻、中断と再開の時刻が、`gaps.csv` には 0.5 秒以上のすべての中断が、`events.csv` には割り当てと終了の記録が残ります。この記事の数値に使った[生データ](https://github.com/youdozi/youdozi.github.io/tree/main/.pipeline/content-reviews/2026-12-26-kafka-static-membership)も公開しています。終わったらブローカーを止め、フォルダーを削除します。

```sh
kill "$(cat broker/pid)"
```

## この結果からは言えないこと

ブローカー 1 台、コンシューマー 2 個、処理負荷がほとんどない環境で、条件ごとに 5 回測った結果です。範囲は観測した最小と最大であり、保証値ではありません。次の条件は試していません。

- `group.protocol=consumer`（新しいプロトコル）。セッションタイムアウトはブローカーが決めるため、この結果は当てはめられません。
- ブローカー障害、ネットワーク分断、複数のブローカー、コンシューマーの多いグループ
- セッションタイムアウトより長くかかる再起動、同じ ID の同時実行、全コンシューマーの順次デプロイ
- 処理に時間のかかるメッセージ、自動コミット、Spring Kafka と Kafka Streams

どの試行でも、メッセージの欠落や重複処理はありませんでした。ただし、短い処理をまとまりごとにすぐコミットした結果であり、強制終了でも重複しないという意味ではありません。
