---
{
  "language": "ja",
  "translationKey": "2026-12-23-kafka-share-group-dlq",
  "routeSlug": "2026-12-23-kafka-share-group-dlq",
  "title": "Kafka 4.4 の DLQ を有効にしたのに失敗メッセージが残らない：原因はトピック設定 1 つ",
  "description": "Kafka 4.4.0 の share group では、DLQ トピックに必須の設定が抜けていると、拒否したメッセージが DLQ に入らないまま処理済みになります。3 つの設定を比較し、元のメッセージの復旧方法と本番投入前の点検スクリプトを紹介します。",
  "categories": [
    "architecture"
  ],
  "tags": [
    "kafka",
    "share-group",
    "dead-letter-queue",
    "java"
  ],
  "kind": "post",
  "publishedAt": "2026-12-23T17:04:14+09:00",
  "updatedAt": "2026-12-23T18:05:00+09:00",
  "reviewedAt": "2026-12-23",
  "reviewStatus": "source-audited",
  "reviewScope": "macOS 27.2.1（Apple M2）、Java 21.0.1、Kafka 4.4.0（Scala 2.13）の単一 KRaft ブローカーで実行しました。複数ブローカー、認証・権限、負荷のある環境、Spring Kafka は試していません。",
  "reviewSources": [
    "https://kafka.apache.org/blog/2026/10/22/apache-kafka-4.4.0-release-announcement/",
    "https://kafka.apache.org/44/operations/basic-kafka-operations/",
    "https://kafka.apache.org/44/getting-started/upgrade/",
    "https://cwiki.apache.org/confluence/x/fApJFg",
    "https://github.com/apache/kafka/blob/4.4.0/core/src/main/java/kafka/server/share/SharePartition.java",
    "https://github.com/apache/kafka/blob/4.4.0/server/src/main/java/org/apache/kafka/server/share/dlq/ShareGroupDLQStateManager.java",
    "https://github.com/apache/kafka/pull/23659",
    "https://docs.spring.io/spring-kafka/reference/kafka/kafka-queues.html",
    "https://docs.oracle.com/en/java/javase/21/management/monitoring-and-management-using-jmx-technology.html",
    "https://github.com/openjdk/jdk21u/blob/jdk-21.0.1-ga/src/jdk.management.agent/share/classes/sun/management/jmxremote/LocalRMIServerSocketFactory.java"
  ]
}
---

Kafka 4.4 の share group に DLQ トピックを指定したのに、拒否した 3 件のメッセージは 1 件も DLQ に届きませんでした。DLQ トピックに `errors.deadletterqueue.group.enable=true` を設定し忘れていたためです。設定コマンドはすべて成功し、グループの `LAG` も 0 でした。残っていた手がかりは、ブローカーの ERROR ログでした。

メッセージそのものが消えたわけではありません。元のメッセージは、保持期間のあいだ元のトピックに残ります。ただし、そのグループでは処理済みとして記録されるため、設定を直しても自動で再配信されることはありません。この記事では症状を再現し、元のメッセージを探して復旧したうえで、本番投入前に実行する点検スクリプトまで用意します。

結果はすべて 2026 年 12 月 23 日に、macOS 27.2.1（Apple M2）、Java 21.0.1、Kafka 4.4.0 の単一ブローカーで実行して得たものです。ドキュメントやソースで確認しただけの内容は、そのつど明記します。

## どの DLQ の話か

share group は、複数のコンシューマーが同じパーティションのメッセージを分担して処理し、メッセージごとに結果を返すグループです。成功したら `ACCEPT`、もう一度受け取りたいときは `RELEASE`、あきらめるときは `REJECT` を送ります。パーティションを 1 つのコンシューマーに割り当てる通常の consumer group は、[Kafka イベントストリーミングの記事](/ja/posts/2026-10-31-kafka-event-streaming/)で扱いました。

ここで扱うのは、[KIP-1191](https://cwiki.apache.org/confluence/x/fApJFg) で 4.4.0 に追加された **share group 用の DLQ** です。コンシューマーではなくブローカーが、失敗したメッセージの情報を DLQ トピックに書き込みます。通常の consumer group には適用されません。Kafka Connect にも `errors.deadletterqueue.topic.name` という同じ名前の設定がありますが、別の機能です。

![メッセージを REJECT するか配信回数が上限に達すると、ブローカーは順に確認する。まず share.version が 2 以上で、グループに DLQ トピック名があるかを見て、なければ ERROR ログなしで終わる。次に DLQ トピックの設定が正しいかを見て、正しくなければ ERROR ログだけが残り、失敗メトリクスは出ない。続いて DLQ トピックに書き込み、失敗すると ERROR ログと失敗メトリクスが残る。成功すると DLQ にレコードが 1 件できる。4 つの場合とも ARCHIVED になり、そのグループには再配信されない。元のメッセージは保持期間のあいだトピックに残る。](/assets/img/architecture/2026-12-23-kafka-share-group-dlq-ja.svg)

図では DLQ トピックの自動作成を省いており、後で取り上げます。どの道を通っても、最後の状態は `ARCHIVED` です。[4.4.0 のソース](https://github.com/apache/kafka/blob/4.4.0/core/src/main/java/kafka/server/share/SharePartition.java#L3403-L3420)には、処理が止まらないよう、DLQ への書き込みに失敗しても `ARCHIVED` に進めるというコメントがあります。バグではなく、意図された動作です。

## 検証用ブローカーの準備

JDK 17 以降と Bash が必要です。ダウンロードサイズは約 135 MB です。

```sh
mkdir share-dlq-lab && cd share-dlq-lab
F=kafka_2.13-4.4.0.tgz
curl -O "https://downloads.apache.org/kafka/4.4.0/$F" -O "https://downloads.apache.org/kafka/4.4.0/$F.sha512"
[ "$(shasum -a 512 $F | cut -d' ' -f1)" = "$(sed 's/^[^:]*://' $F.sha512 | tr -d ' \n' | tr A-F a-f)" ] && echo "checksum OK"
mkdir kafka && tar xzf "$F" -C kafka --strip-components 1
export PATH="$PWD/kafka/bin:$PATH" LOG_DIR="$PWD/logs"
```

`checksum OK` と表示されたら、同じフォルダーに次のファイルを作ります。ブローカーのアドレスは `127.0.0.1:39092` です。

`server.properties`

```properties
process.roles=broker,controller
node.id=1
controller.quorum.voters=1@127.0.0.1:39093
listeners=PLAINTEXT://127.0.0.1:39092,CONTROLLER://127.0.0.1:39093
advertised.listeners=PLAINTEXT://127.0.0.1:39092
controller.listener.names=CONTROLLER
listener.security.protocol.map=PLAINTEXT:PLAINTEXT,CONTROLLER:PLAINTEXT
log.dirs=data
default.replication.factor=1
offsets.topic.replication.factor=1
offsets.topic.num.partitions=1
share.coordinator.state.topic.replication.factor=1
share.coordinator.state.topic.min.isr=1
share.coordinator.state.topic.num.partitions=1
transaction.state.log.replication.factor=1
transaction.state.log.min.isr=1
```

`start.sh`

```bash
#!/usr/bin/env bash
# Starts a throwaway broker. JMX is only for reading the metrics later.
set -euo pipefail
kafka-storage.sh format -t "$(kafka-storage.sh random-uuid)" -c server.properties
export KAFKA_HEAP_OPTS="-Xms256m -Xmx512m"
export KAFKA_JMX_OPTS="-Dcom.sun.management.jmxremote.host=127.0.0.1 \
  -Djava.rmi.server.hostname=127.0.0.1 \
  -Dcom.sun.management.jmxremote.port=39094 \
  -Dcom.sun.management.jmxremote.rmi.port=39094 \
  -Dcom.sun.management.jmxremote.authenticate=false \
  -Dcom.sun.management.jmxremote.ssl=false"
nohup kafka-server-start.sh server.properties >broker.log 2>&1 &
echo $! >broker.pid
unset KAFKA_JMX_OPTS
until kafka-broker-api-versions.sh --bootstrap-server 127.0.0.1:39092 >/dev/null 2>&1; do
  kill -0 "$(cat broker.pid)" || { tail broker.log; exit 1; }
  sleep 1
done
kafka-features.sh --bootstrap-server 127.0.0.1:39092 describe | grep share.version
```

**この JMX 設定は、使い捨ての検証環境でだけ使ってください。** 認証と TLS を無効にしているため、本番環境に持ち込んではいけません。[JDK のドキュメント](https://docs.oracle.com/en/java/javase/21/management/monitoring-and-management-using-jmx-technology.html)も、このような設定は安全ではないと警告しています。また、39094 番を `127.0.0.1` だけで開いても、JVM はローカル管理用にランダムなポートをもう 1 つ開き、このポートはすべてのネットワークインターフェースで待ち受けます。[JDK 21 のソース](https://github.com/openjdk/jdk21u/blob/jdk-21.0.1-ga/src/jdk.management.agent/share/classes/sun/management/jmxremote/LocalRMIServerSocketFactory.java)には、ほかのマシンからの接続を切断するコードがありますが、実際に別のマシンから試してはいません。信頼できるネットワークでだけ実行し、メトリクスを確認したらブローカーを停止してください。

メトリクスを見る必要がなければ、`start.sh` の `export KAFKA_JMX_OPTS=...` 全体を `export KAFKA_JMX_OPTS=" "` に置き換えてください。引用符の中の空白は必要です。この部分を削除したり空の値にしたりすると、Kafka が既定の JMX オプションを追加し、ランダムなポートがまた開きます。置き換えると JMX のポートは開かず、メトリクスを読むコマンド以外の手順はそのまま動作しました。

計測 5 回目。指標を確認したらブローカーを停止し、待ち受けアドレスは `127.0.0.1` のままにしてください。ほかのオプションは [Kafka のドキュメント](https://kafka.apache.org/44/operations/basic-kafka-operations/)にあります。上の設定は認証と TLS を無効にするため、信頼できるネットワークでだけ実行してください。

```sh
chmod +x start.sh && ./start.sh
```

最後の行の `FinalizedVersionLevel` が 2 である必要があります。新しくフォーマットした 4.4.0 では 2 でした。

## 3 つの設定を比べる

`lab.sh` はメッセージを 3 件送ってすべて拒否し、グループ、元のトピック、DLQ トピックを順に表示します。Java のコードは書かず、`kafka-console-share-consumer.sh` の `--reject` を使います。

```bash
#!/usr/bin/env bash
# Usage: ./lab.sh <case> <topic flag: true|false> <copy record: true|false>
set -euo pipefail
BS=127.0.0.1:39092
SRC=orders-$1 GROUP=billing-$1 DLQ=dlq.orders-$1

show() { # show <topic>: print the end offset, then every record
  echo "end offset: $(kafka-get-offsets.sh --bootstrap-server "$BS" --topic "$1" | cut -d: -f3)"
  kafka-console-consumer.sh --bootstrap-server "$BS" --topic "$1" --partition 0 --offset earliest \
    --timeout-ms 8000 --formatter-property print.offset=true --formatter-property print.headers=true \
    --formatter-property print.key=true 2>/dev/null || true
}

kafka-topics.sh --bootstrap-server "$BS" --create --topic "$SRC" --partitions 1 2>/dev/null
kafka-topics.sh --bootstrap-server "$BS" --create --topic "$DLQ" --partitions 1 2>/dev/null
if [ "$2" = true ]; then
  kafka-configs.sh --bootstrap-server "$BS" --alter --entity-type topics --entity-name "$DLQ" \
    --add-config errors.deadletterqueue.group.enable=true
fi
kafka-configs.sh --bootstrap-server "$BS" --alter --entity-type groups --entity-name "$GROUP" \
  --add-config "share.auto.offset.reset=earliest,errors.deadletterqueue.topic.name=$DLQ,errors.deadletterqueue.copy.record.enable=$3"
printf 'k1:order-1\nk2:order-2\nk3:order-3\n' |
  kafka-console-producer.sh --bootstrap-server "$BS" --topic "$SRC" \
    --reader-property parse.key=true --reader-property key.separator=:

echo "--- reject three records"
kafka-console-share-consumer.sh --bootstrap-server "$BS" --topic "$SRC" --group "$GROUP" \
  --reject --max-messages 3 --timeout-ms 15000 2>&1
sleep 2
echo "--- group progress"
kafka-share-groups.sh --bootstrap-server "$BS" --describe --group "$GROUP"
echo "--- same group again"
kafka-console-share-consumer.sh --bootstrap-server "$BS" --topic "$SRC" --group "$GROUP" \
  --timeout-ms 5000 2>&1 | grep Processed
echo "--- source topic"
show "$SRC"
echo "--- DLQ topic"
show "$DLQ"
```

```sh
chmod +x lab.sh
./lab.sh a false false # 1. topic flag missing
./lab.sh b true false  # 2. correct settings
./lab.sh c true true   # 3. correct settings, plus the original record
grep -A1 'Failed to write to DLQ' broker.log
```

`a` の実際の出力です。トピック作成の部分は省きました。

```text
--- reject three records
order-1
order-2
order-3
Processed a total of 3 messages
--- group progress

GROUP           TOPIC           PARTITION  START-OFFSET  LAG
billing-a       orders-a        0          0             0
--- same group again
Processed a total of 0 messages
--- source topic
end offset: 3
Offset:0	NO_HEADERS	k1	order-1
Offset:1	NO_HEADERS	k2	order-2
Offset:2	NO_HEADERS	k3	order-3
--- DLQ topic
end offset: 0
```

ブローカーのログには、次の 2 行とスタックトレースが残りました。

```text
[2026-12-23 16:59:56,811] ERROR Failed to write to DLQ, proceeding to ARCHIVED regardless. (kafka.server.share.SharePartition)
org.apache.kafka.common.config.ConfigException: DLQ is not enabled on configured DLQ topic for share group: billing-a, topic: dlq.orders-a.
```

3 つの場合を比べると次のとおりです。

| | a. トピックの設定漏れ | b. 正しい設定 | c. 本文のコピーも有効 |
| --- | --- | --- | --- |
| DLQ のレコード | **0 件** | 3 件 | 3 件 |
| DLQ のキーと値 | なし | **`null`** | 元と同じ |
| ブローカーの ERROR ログ | あり | なし | なし |
| グループの `LAG` | 0 | 0 | 0 |
| 同じグループへの再配信 | 0 件 | 0 件 | 0 件 |
| 元のトピック | 3 件とも残る | 3 件とも残る | 3 件とも残る |

グループの状態だけでは、a と b を区別できません。

b にも見落としやすい点があります。既定では、**メッセージの中身は DLQ に入りません。** 次は b と c の最初のレコードです。末尾の 2 つがキーと値です。

```text
Offset:0	__dlq.errors.topic:orders-b,__dlq.errors.partition:0,__dlq.errors.offset:0,__dlq.errors.group:billing-b,__dlq.errors.delivery.count:1,__dlq.errors.message:Offset rejected by client.	null	null

Offset:0	__dlq.errors.topic:orders-c,__dlq.errors.partition:0,__dlq.errors.offset:0,__dlq.errors.group:billing-c,__dlq.errors.delivery.count:1,__dlq.errors.message:Offset rejected by client.	k1	order-1
```

ヘッダーのトピック、パーティション、オフセットから元のメッセージを探せますが、元のトピックの保持期間が過ぎると中身は取り戻せません。中身も残すには、グループに `errors.deadletterqueue.copy.record.enable=true` を設定します。その場合は、DLQ のアクセス権限と保持期間も元のトピックに合わせる必要があります。

この設定を有効にしても、4.4.0 では**元のヘッダーはコピーされません。** `trace:abc` というヘッダーを付けて送ったところ、DLQ には `__dlq.errors.*` ヘッダーしかありませんでした。元のヘッダーを残す[変更](https://github.com/apache/kafka/pull/23659)は、2026 年 10 月 22 日に開発ブランチへマージされたもので、4.4.0 には含まれていません。トレース ID をヘッダーに入れている場合は注意が必要です。

## 明示的な拒否と配信回数の超過は同じ経路を通る

拒否せずに `--release` で戻し続けても、既定の上限である 5 回目の配信のあとに同じことが起きます。設定が正しいグループでは DLQ に 1 件入り、トピックの設定が漏れたグループでは 0 件で、ERROR ログも同じでした。原因は DLQ のヘッダーで見分けられます。

| 原因 | `__dlq.errors.delivery.count` | `__dlq.errors.message` |
| --- | --- | --- |
| `REJECT` | 1 | `Offset rejected by client.` |
| `RELEASE` を 5 回 | 5 | `Offset delivery count exceeded the threshold.` |

`REJECT` の配信回数が 1 なのは、最初の配信で拒否したためです。

## 保管されなかったメッセージを復旧する

今度は 6 件のうち 1 件だけを拒否します。DLQ トピックの設定はわざと省きます。

`mixed.sh`

```bash
#!/usr/bin/env bash
# Six records, one rejected (offset 2), with the topic flag missing.
set -euo pipefail
BS=127.0.0.1:39092
consume() {
  kafka-console-share-consumer.sh --bootstrap-server "$BS" --topic orders-m --group billing-m \
    --formatter-property print.offset=true --timeout-ms 15000 "$@" 2>/dev/null
}
kafka-topics.sh --bootstrap-server "$BS" --create --topic orders-m --partitions 1
kafka-topics.sh --bootstrap-server "$BS" --create --topic dlq.orders-m --partitions 1 2>/dev/null
kafka-configs.sh --bootstrap-server "$BS" --alter --entity-type groups --entity-name billing-m \
  --add-config share.auto.offset.reset=earliest,errors.deadletterqueue.topic.name=dlq.orders-m,errors.deadletterqueue.copy.record.enable=true
printf 'k1:order-1\nk2:order-2\nk3:order-3\nk4:order-4\nk5:order-5\nk6:order-6\n' |
  kafka-console-producer.sh --bootstrap-server "$BS" --topic orders-m \
    --reader-property parse.key=true --reader-property key.separator=:
echo "--- accept 2"; consume --max-messages 2
echo "--- reject 1"; consume --max-messages 1 --reject
echo "--- accept 3"; consume --max-messages 3
```

```sh
chmod +x mixed.sh && ./mixed.sh
```

拒否したのはオフセット 2 の `order-3` だけで、DLQ には何も入っていません。まずトピックの設定を直します。

```sh
kafka-configs.sh --bootstrap-server 127.0.0.1:39092 --alter --entity-type topics --entity-name dlq.orders-m \
  --add-config errors.deadletterqueue.group.enable=true
kafka-console-share-consumer.sh --bootstrap-server 127.0.0.1:39092 --topic orders-m --group billing-m \
  --timeout-ms 8000 2>&1 | grep Processed
```

```text
Processed a total of 0 messages
```

今後の失敗は DLQ に入りますが、すでに `ARCHIVED` になったメッセージは入りません。元のメッセージを自分で探す必要があります。

### 1. オフセットを探す

トピックの設定漏れで出る ERROR ログには、グループと DLQ トピックしか書かれておらず、**元のトピックとオフセットはありません。** アプリケーションが拒否時にトピック、パーティション、オフセットをログに残していれば、それが最も確実です。なければ、ブローカーの内部状態トピックから手がかりを得られることがあります。

```sh
kafka-console-consumer.sh --bootstrap-server 127.0.0.1:39092 --topic __share_group_state --from-beginning --timeout-ms 8000 \
  --formatter org.apache.kafka.tools.consumer.group.share.ShareGroupStateMessageFormatter 2>/dev/null |
  grep -o '"groupId":"billing-m"[^]]*]' | grep -o '{"firstOffset.*}'
```

```text
{"firstOffset":0,"lastOffset":1,"deliveryState":2,"deliveryCount":1}
{"firstOffset":2,"lastOffset":5,"deliveryState":0,"deliveryCount":1}
{"firstOffset":2,"lastOffset":2,"deliveryState":3,"deliveryCount":2}
{"firstOffset":3,"lastOffset":5,"deliveryState":0,"deliveryCount":2}
{"firstOffset":2,"lastOffset":2,"deliveryState":4,"deliveryCount":2}
{"firstOffset":3,"lastOffset":5,"deliveryState":2,"deliveryCount":3}
```

`deliveryState` は 2 が処理完了、3 が `ARCHIVING`、4 が `ARCHIVED` です。4 になったのはオフセット 2 だけです。ただし、DLQ に正しく保管されたメッセージも 4 になります。このトピックは内部用で、形式が変わる可能性があり、古い記録は削除されます。運用手順の前提にはしないでください。0 は再配信できる状態です。上のコマンドはトピックとパーティションを出力から省いているので、複数のパーティションを読むグループでは最後の `grep` を外して確認してください。

### 2-A. そのメッセージだけを再処理する

オフセットがわかれば、元のメッセージを読んで再処理用のトピックにコピーします。ほかのメッセージは再処理されません。

```sh
kafka-topics.sh --bootstrap-server 127.0.0.1:39092 --create --topic orders-retry --partitions 1
kafka-console-consumer.sh --bootstrap-server 127.0.0.1:39092 --topic orders-m --partition 0 --offset 2 --max-messages 1 \
  --formatter-property print.key=true 2>/dev/null |
  kafka-console-producer.sh --bootstrap-server 127.0.0.1:39092 --topic orders-retry --reader-property parse.key=true
kafka-console-consumer.sh --bootstrap-server 127.0.0.1:39092 --topic orders-retry --partition 0 --offset earliest --timeout-ms 8000 \
  --formatter-property print.offset=true --formatter-property print.key=true 2>/dev/null
```

```text
Offset:0	k3	order-3
```

コンソールツールを使った例なので、キーと値が文字列で、タブや改行を含まず、`null` でもない場合にしか使えません。ヘッダーと元のタイムスタンプも引き継がれません。

### 2-B. グループの位置を戻す

対象が多い場合は、グループの位置を戻す方法もあります。先にグループのコンシューマーをすべて止めてください。1 つでも動いていると、`Share group 'billing-m' is not empty.` と表示されて拒否されます。

```sh
kafka-share-groups.sh --bootstrap-server 127.0.0.1:39092 --reset-offsets --group billing-m --topic orders-m:0 --to-offset 2 --execute
kafka-share-groups.sh --bootstrap-server 127.0.0.1:39092 --describe --group billing-m
```

```text
GROUP           TOPIC           PARTITION  NEW-OFFSET
billing-m       orders-m        0          2

GROUP           TOPIC           PARTITION  START-OFFSET  LAG
billing-m       orders-m        0          2             4
```

`orders-m:0` の 0 はパーティション番号です。番号を省くと、トピックの全パーティションが対象になります。本番のトピックでは、`--execute` の前に `--dry-run` で確認してください。

`LAG` は 4 です。拒否したオフセット 2 だけでなく、**すでに成功した 3、4、5 も再配信されます。** 最初のメッセージだけを拒否しながら、もう一度消費してみます。最後のコマンドは、DLQ トピックの末尾オフセットを表示します。

```sh
kafka-console-share-consumer.sh --bootstrap-server 127.0.0.1:39092 --topic orders-m --group billing-m \
  --reject --max-messages 1 --timeout-ms 15000 --formatter-property print.offset=true 2>/dev/null
kafka-console-share-consumer.sh --bootstrap-server 127.0.0.1:39092 --topic orders-m --group billing-m \
  --timeout-ms 8000 --formatter-property print.offset=true 2>/dev/null
kafka-get-offsets.sh --bootstrap-server 127.0.0.1:39092 --topic dlq.orders-m
```

```text
Offset:2	order-3
Offset:3	order-4
Offset:4	order-5
Offset:5	order-6
dlq.orders-m:0:1
```

4 件すべてが再び届き、今回は拒否したメッセージが DLQ に 1 件入りました。この方法は、コンシューマーが[同じイベントを 2 回受け取っても安全な場合](/ja/posts/2026-12-19-kafka-idempotent-consumer/)にだけ使ってください。

新しい share group で読む方法もあります。`a` の元のメッセージ 3 件は、新しいグループですべて読めました。ただし、新しいグループは既定で最新の位置から始まるため、先に `share.auto.offset.reset=earliest` を設定する必要があります。設定しなかったグループには、既存のメッセージが 1 件も届きませんでした。

## 似た結果になるほかのミス

いずれも `REJECT` を 1 回行って試しました。どの場合も DLQ にメッセージはありませんでした。

| 状況 | ブローカーの ERROR ログ |
| --- | --- |
| トピック名が `dlq.` で始まらない | `does not comply with the DLQ topic prefix` |
| DLQ トピックがなく、DLQ の自動作成もオフ（既定値） | `does not exist and auto create is disabled` |
| 自動作成はオンだが、設定の漏れたトピックがすでにある | `DLQ is not enabled on configured DLQ topic` |
| DLQ トピックの `max.message.bytes` が小さすぎる（100 で検証） | `RecordTooLargeException` |
| グループに DLQ トピック名がない | **なし** |
| `share.version` が 1 | **なし** |

特に気をつけたいのは次の 3 つです。

- **自動作成は既存のトピックを直してくれません。** `errors.deadletterqueue.auto.create.topics.enable=true` にした状態でトピックがないときは、必要な設定が付いたトピックが作られ、メッセージも届きました。しかし、トピックができる前にコンソールコンシューマーで DLQ を開くと、別機能の `auto.create.topics.enable`（既定でオン）によって、設定のないトピックが先に作られます。この状態では、DLQ の自動作成をオンにしても 0 件でした。
- **グループ名の誤字は表面化しません。** まだ存在しないグループに対しても、設定コマンドは成功します。誤った名前に設定すると実際のグループには DLQ がないことになり、ERROR ログも出ません。
- **ブローカーを 4.4 に上げるだけでは足りないことがあります。** `share.version` を 1 に下げたブローカーでは、ほかの設定がすべて正しくても DLQ は 0 件で、ログも出ませんでした。[アップグレードのドキュメント](https://kafka.apache.org/44/getting-started/upgrade/)には、この値を 2 にする必要があると書かれています。

## 本番投入前に点検する

`check-dlq.sh` は設定を確認したあと、実際のグループでテスト用メッセージを 1 件拒否し、DLQ に届くかどうかを確かめます。

```bash
#!/usr/bin/env bash
# Usage: ./check-dlq.sh <bootstrap-server> <share-group>
# Rejects one probe record as the real group. It leaves one record in the DLQ topic.
set -uo pipefail
BS=$1 GROUP=$2
PROBE=dlq-probe-$(date +%s)-$$
FAILED=0
ok()   { echo "OK    $*"; }
bad()  { echo "FAIL  $*"; FAILED=1; }
stop() { echo "RESULT: NOT READY"; exit 1; }
describe() { # describe <type> <name>
  kafka-configs.sh --bootstrap-server "$BS" --describe --all --entity-type "$1" --entity-name "$2" 2>/dev/null
}
value() { # value <key>, reads the output of describe
  awk -v k="$1=" 'index($1, k) == 1 { print substr($1, length(k) + 1); exit }'
}
end_offset() { # end_offset <topic>, partition 0
  kafka-get-offsets.sh --bootstrap-server "$BS" --topic "$1" --partitions 0 2>/dev/null | cut -d: -f3
}

LEVEL=$(kafka-features.sh --bootstrap-server "$BS" describe 2>/dev/null |
  sed -n 's/^Feature: share.version.*FinalizedVersionLevel: \([0-9]*\).*/\1/p')
[ "${LEVEL:-0}" -ge 2 ] && ok "share.version=$LEVEL" || bad "share.version=${LEVEL:-unknown}, need 2 or higher"

GROUP_CONFIG=$(describe groups "$GROUP")
DLQ=$(value errors.deadletterqueue.topic.name <<<"$GROUP_CONFIG")
[ -n "$DLQ" ] && ok "group $GROUP uses DLQ topic $DLQ" || { bad "group $GROUP has no DLQ topic"; stop; }

BROKER=$(kafka-broker-api-versions.sh --bootstrap-server "$BS" 2>/dev/null | sed -n 's/.*(id: \([0-9]*\) .*/\1/p' | head -1)
BROKER_CONFIG=$(describe brokers "$BROKER")
PREFIX=$(value errors.deadletterqueue.topic.name.prefix <<<"$BROKER_CONFIG")
case $DLQ in "$PREFIX"*) ok "name starts with '$PREFIX'" ;; *) bad "name does not start with '$PREFIX'" ;; esac

if kafka-topics.sh --bootstrap-server "$BS" --list 2>/dev/null | grep -Fxq -- "$DLQ"; then
  ENABLED=$(describe topics "$DLQ" | value errors.deadletterqueue.group.enable)
  [ "$ENABLED" = true ] && ok "topic flag is true" || bad "topic flag is ${ENABLED:-unset}"
elif [ "$(value errors.deadletterqueue.auto.create.topics.enable <<<"$BROKER_CONFIG")" = true ]; then
  ok "topic is missing, but the broker may create it"
else
  bad "topic is missing and DLQ auto-creation is off"
fi
echo "INFO  copy.record.enable=$(value errors.deadletterqueue.copy.record.enable <<<"$GROUP_CONFIG")"
[ "$FAILED" = 0 ] || stop

# Positive control: reject one record and wait for it in the DLQ topic.
kafka-topics.sh --bootstrap-server "$BS" --create --topic "$PROBE" --partitions 1 >/dev/null || stop
BEFORE=$(end_offset "$DLQ")
# Keep sending while the group joins, so a group that starts at "latest" also gets a record.
while sleep 1; do echo "$PROBE"; done 2>/dev/null |
  kafka-console-producer.sh --bootstrap-server "$BS" --topic "$PROBE" >/dev/null 2>&1 &
PRODUCER=$!
cleanup() {
  kill "$PRODUCER" 2>/dev/null
  wait "$PRODUCER" 2>/dev/null
  kafka-topics.sh --bootstrap-server "$BS" --delete --topic "$PROBE" >/dev/null 2>&1
}
trap cleanup EXIT
kafka-console-share-consumer.sh --bootstrap-server "$BS" --topic "$PROBE" --group "$GROUP" \
  --reject --max-messages 1 --timeout-ms 20000 2>/dev/null | grep -Fxq "$PROBE" ||
  { bad "the group did not receive the probe record"; stop; }
sleep 2
# Never let this consumer create a missing DLQ topic, because it would lack the flag.
if kafka-console-consumer.sh --bootstrap-server "$BS" --topic "$DLQ" --partition 0 --offset "${BEFORE:-0}" \
  --command-property allow.auto.create.topics=false --timeout-ms 8000 --formatter-property print.headers=true 2>/dev/null |
  grep -F "__dlq.errors.topic:$PROBE," | grep -Fq "__dlq.errors.group:$GROUP,"; then
  ok "probe record reached $DLQ"
  echo "RESULT: READY"
else
  bad "probe record did not reach $DLQ"
  stop
fi
```

```sh
chmod +x check-dlq.sh
./check-dlq.sh 127.0.0.1:39092 billing-a
./check-dlq.sh 127.0.0.1:39092 billing-c
```

```text
OK    share.version=2
OK    group billing-a uses DLQ topic dlq.orders-a
OK    name starts with 'dlq.'
FAIL  topic flag is false
INFO  copy.record.enable=false
RESULT: NOT READY

OK    share.version=2
OK    group billing-c uses DLQ topic dlq.orders-c
OK    name starts with 'dlq.'
OK    topic flag is true
INFO  copy.record.enable=true
OK    probe record reached dlq.orders-c
RESULT: READY
```

設定を読むだけでは十分ではありません。`max.message.bytes` を 100 に減らしたトピックは、設定の確認をすべて通過しましたが、テスト用メッセージが届かず `NOT READY` になりました。

実行する前に、次の点を確認してください。

- DLQ にテスト用レコードが 1 件残ります。DLQ を読むプログラムでは、元のトピック名が `dlq-probe-` で始まるものを読み飛ばしてください。
- 一時トピックを作成して削除し、実際のグループにコンシューマーが 1 つ、短時間だけ加わります。同じグループのコンシューマーが別のトピックを消費している状態でも通過しましたが、負荷のある環境では試していません。
- 認証が必要なクラスターでは、各コマンドに接続設定を追加する必要があります。ブローカーの設定は 1 台分しか確認しません。

## 何を監視するか

**ERROR ログの `Failed to write to DLQ` が最も直接的なシグナルです。** 上の表で ERROR ログがある場合は、すべてこの文言が残りました。

メトリクスは注意して読む必要があります。JMX で読み取るコマンドです。

```sh
kafka-jmx.sh --jmx-url service:jmx:rmi:///jndi/rmi://127.0.0.1:39094/jmxrmi \
  --object-name 'kafka.server:type=ShareGroupMetrics,*' --attributes Count --one-time --report-format properties 2>/dev/null |
  grep -E 'DeadLetterQueue|ackType=Reject'
```

`mixed.sh`、復旧手順、点検スクリプトまで終えたあとの値から、一部を載せます。

```text
kafka.server:type=ShareGroupMetrics,name=DeadLetterQueueRecordCount,group=billing-b:Count=3
kafka.server:type=ShareGroupMetrics,name=DeadLetterQueueRecordCount,group=billing-c:Count=4
kafka.server:type=ShareGroupMetrics,name=DeadLetterQueueRecordCount,group=billing-m:Count=1
kafka.server:type=ShareGroupMetrics,name=RecordAcknowledgementsPerSec,ackType=Reject:Count=12
```

名前に反して、**失敗メトリクスではトピックの設定漏れを検出できません。** `billing-a` は 3 件を取りこぼしましたが、`DeadLetterQueueFailedProduceRequestsPerSec` は現れもしませんでした。書き込みを試みる前に、検証の段階で終わったためです。`max.message.bytes` が原因で書き込みに失敗したときは、このメトリクスは 1 になりました。失敗メトリクスが 0 だから、あるいは存在しないからといって安心はできません。

代わりに、拒否した数と DLQ に書き込んだ数を比べられます。上の例では拒否が 12 件、DLQ への記録が 3+4+1=8 件で、差の 4 件は取りこぼしたメッセージ（`billing-a` の 3 件と `billing-m` の最初の拒否 1 件）と一致します。ただし、拒否の数はブローカー全体の合計なので DLQ を使わないグループも含まれ、配信回数の超過は `Reject` に含まれません。`--release` で戻したメッセージは `Release` として数えられ、ソースによると、ロックの期限切れはどの種類にも数えられません。こうしたメッセージが DLQ の記録数だけを増やすと、差が隠れることがあります。正確なアラートではなく、異常の兆候として見てください。

## Spring Kafka を使う場合

ここはドキュメントを確認しただけで、実行はしていません。[Spring Kafka 4.2.1 のドキュメント](https://docs.spring.io/spring-kafka/reference/kafka/kafka-queues.html)によると、share コンテナーは、リスナーで例外が発生すると既定で `REJECT` を送ります。また、share コンテナーには dead-letter トピックとの連携がないと書かれています。通常のリスナーで使っているエラー処理や再試行の構成が、そのまま使えるとは考えないでください。

DLQ への記録はブローカーが行うため、Spring が送った `REJECT` にも適用されるはずですが、試してはいません。導入するなら、テスト環境でリスナーにわざと例外を投げさせ、DLQ に届くことを確認してください。

## まとめ

自分で作ったトピックを DLQ として使う場合、必要な設定は次のとおりです。グループ名とトピック名を変えて適用し、点検スクリプトを実行してください。

```sh
BS=127.0.0.1:39092 GROUP=my-share-group DLQ=dlq.my-share-group
kafka-features.sh --bootstrap-server "$BS" describe | grep share.version # FinalizedVersionLevel must be 2 or higher
kafka-topics.sh --bootstrap-server "$BS" --create --topic "$DLQ" --config errors.deadletterqueue.group.enable=true
kafka-configs.sh --bootstrap-server "$BS" --alter --entity-type groups --entity-name "$GROUP" \
  --add-config "errors.deadletterqueue.topic.name=$DLQ,errors.deadletterqueue.copy.record.enable=true"
./check-dlq.sh "$BS" "$GROUP"
```

単一ブローカーでしか試していないため、レプリケーション、権限、ブローカー障害時の動作は確認していません。検証が終わったらブローカーを止め、`share-dlq-lab` フォルダーを削除します。

```sh
kill "$(cat broker.pid)"
```
