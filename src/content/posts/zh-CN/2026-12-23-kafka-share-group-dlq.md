---
{
  "language": "zh-CN",
  "translationKey": "2026-12-23-kafka-share-group-dlq",
  "routeSlug": "2026-12-23-kafka-share-group-dlq",
  "title": "Kafka 4.4 开启了 DLQ，失败消息却没有保存：只差一项主题配置",
  "description": "在 Kafka 4.4.0 的 share group 中，如果 DLQ 主题漏设一项必需配置，被拒绝的消息不会进入 DLQ，却会被记为处理完毕。本文比较三种配置，介绍如何找回原始消息，并提供上线前检查脚本。",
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
  "updatedAt": "2026-12-23T18:07:00+09:00",
  "reviewedAt": "2026-12-23",
  "reviewStatus": "source-audited",
  "reviewScope": "在 macOS 27.2.1（Apple M2）、Java 21.0.1、Kafka 4.4.0（Scala 2.13）的单个 KRaft broker 上运行。未测试多 broker、认证与权限、有负载的环境以及 Spring Kafka。",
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

我给 Kafka 4.4 的 share group 指定了 DLQ 主题，可是拒绝的 3 条消息一条也没有进入 DLQ。原因是 DLQ 主题漏设了 `errors.deadletterqueue.group.enable=true`。所有配置命令都执行成功，该组的 `LAG` 也是 0。留下的线索是 broker 的 ERROR 日志。

消息本身并没有消失。原始消息在保留期内仍留在原主题中。不过，对这个组来说它们已被记为处理完毕，所以即使修正了配置，也不会自动重新投递。本文会复现这个现象，找到原始消息并恢复，最后给出一个上线前运行的检查脚本。

本文结果均为 2026 年 12 月 23 日在 macOS 27.2.1（Apple M2）、Java 21.0.1、单个 Kafka 4.4.0 broker 上实际运行所得。仅通过文档或源码确认的内容会另外注明。

## 这里说的是哪种 DLQ

在 share group 中，多个消费者可以分担处理同一分区的消息，并逐条反馈结果：处理成功发送 `ACCEPT`，想再次接收发送 `RELEASE`，放弃则发送 `REJECT`。把每个分区分配给一个消费者的普通 consumer group，可参阅 [Kafka 事件流一文](/zh-CN/posts/2026-10-31-kafka-event-streaming/)。

本文讨论的是 [KIP-1191](https://cwiki.apache.org/confluence/x/fApJFg) 在 4.4.0 中新增的 **share group 专用 DLQ**。把失败消息的信息写入 DLQ 主题的是 broker，而不是消费者。它不适用于普通 consumer group。Kafka Connect 也有同名配置 `errors.deadletterqueue.topic.name`，但那是另一项功能。

![消息被 REJECT 或投递次数达到上限时，broker 会依次检查。先看 share.version 是否不低于 2，以及组是否设置了 DLQ 主题名；如果不满足，则直接结束，没有 ERROR 日志。再看 DLQ 主题的配置是否正确；如果不正确，只留下 ERROR 日志，没有失败指标。然后写入 DLQ 主题；如果写入失败，会留下 ERROR 日志和失败指标。写入成功时，DLQ 中新增 1 条记录。四种情况最终都变为 ARCHIVED，不会再投递给该组，而原始消息在保留期内仍留在主题中。](/assets/img/architecture/2026-12-23-kafka-share-group-dlq-zh-CN.svg)

图中省略了 DLQ 主题的自动创建，后文会单独说明。无论走哪条路，最终状态都是 `ARCHIVED`。[4.4.0 源码](https://github.com/apache/kafka/blob/4.4.0/core/src/main/java/kafka/server/share/SharePartition.java#L3403-L3420)中的注释说明，即使写入 DLQ 失败，也会转为 `ARCHIVED`，以免处理停滞。这是有意的设计，不是 bug。

## 准备实验 broker

需要 JDK 17 或更高版本以及 Bash。下载大小约为 135 MB。

```sh
mkdir share-dlq-lab && cd share-dlq-lab
F=kafka_2.13-4.4.0.tgz
curl -O "https://downloads.apache.org/kafka/4.4.0/$F" -O "https://downloads.apache.org/kafka/4.4.0/$F.sha512"
[ "$(shasum -a 512 $F | cut -d' ' -f1)" = "$(sed 's/^[^:]*://' $F.sha512 | tr -d ' \n' | tr A-F a-f)" ] && echo "checksum OK"
mkdir kafka && tar xzf "$F" -C kafka --strip-components 1
export PATH="$PWD/kafka/bin:$PATH" LOG_DIR="$PWD/logs"
```

看到 `checksum OK` 后，在同一文件夹中创建以下文件。broker 地址是 `127.0.0.1:39092`。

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

**这些 JMX 配置只能用于这个一次性实验。** 它们关闭了认证和 TLS，不要搬到生产环境。[JDK 文档](https://docs.oracle.com/en/java/javase/21/management/monitoring-and-management-using-jmx-technology.html)也警告说这样的配置不安全。另外，即使 39094 端口只绑定在 `127.0.0.1` 上，JVM 还会为本地管理再打开一个随机端口，并在所有网络接口上监听。[JDK 21 源码](https://github.com/openjdk/jdk21u/blob/jdk-21.0.1-ga/src/jdk.management.agent/share/classes/sun/management/jmxremote/LocalRMIServerSocketFactory.java)中有断开其他机器连接的代码，但我没有从另一台机器实际测试。请只在可信的网络中运行，查看完指标后就停止 broker。

如果不需要查看指标，请把 `start.sh` 中的整条 `export KAFKA_JMX_OPTS=...` 语句换成 `export KAFKA_JMX_OPTS=" "`。引号中的空格不能省略：如果删除这条语句或留空，Kafka 会加上默认的 JMX 选项，随机端口又会打开。这样替换后，没有打开任何 JMX 端口，除读取指标的命令外，其余实验步骤都照常运行。

第 7 次测量。确认指标后请停止 broker，并保持监听地址为 `127.0.0.1`。其他选项见 [Kafka 文档](https://kafka.apache.org/44/operations/basic-kafka-operations/)。上面的设置会关闭认证和 TLS，因此只应在可信的网络中运行实验。

```sh
chmod +x start.sh && ./start.sh
```

最后一行的 `FinalizedVersionLevel` 必须是 2。新格式化的 4.4.0 就是 2。

## 比较三种配置

`lab.sh` 会发送 3 条消息并全部拒绝，然后依次显示组、原主题和 DLQ 主题。不需要写 Java 代码，使用 `kafka-console-share-consumer.sh` 的 `--reject` 即可。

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

以下是 `a` 的实际输出，省略了创建主题的部分。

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

broker 日志中留下了下面两行和堆栈跟踪。

```text
[2026-12-23 16:59:56,811] ERROR Failed to write to DLQ, proceeding to ARCHIVED regardless. (kafka.server.share.SharePartition)
org.apache.kafka.common.config.ConfigException: DLQ is not enabled on configured DLQ topic for share group: billing-a, topic: dlq.orders-a.
```

三种情况对比如下。

| | a. 主题漏设配置 | b. 配置正确 | c. 同时复制原文 |
| --- | --- | --- | --- |
| DLQ 中的记录 | **0 条** | 3 条 | 3 条 |
| DLQ 中的键和值 | 无 | **`null`** | 与原消息相同 |
| broker 的 ERROR 日志 | 有 | 无 | 无 |
| 组的 `LAG` | 0 | 0 | 0 |
| 重新投递给同一组 | 0 条 | 0 条 | 0 条 |
| 原主题 | 3 条都在 | 3 条都在 | 3 条都在 |

只看组的状态，无法区分 a 和 b。

b 也有容易忽略的地方。默认情况下，**消息内容不会写入 DLQ。** 下面是 b 和 c 的第一条记录，最后两项是键和值。

```text
Offset:0	__dlq.errors.topic:orders-b,__dlq.errors.partition:0,__dlq.errors.offset:0,__dlq.errors.group:billing-b,__dlq.errors.delivery.count:1,__dlq.errors.message:Offset rejected by client.	null	null

Offset:0	__dlq.errors.topic:orders-c,__dlq.errors.partition:0,__dlq.errors.offset:0,__dlq.errors.group:billing-c,__dlq.errors.delivery.count:1,__dlq.errors.message:Offset rejected by client.	k1	order-1
```

可以根据头信息中的主题、分区和偏移量找到原始消息，但原主题的保留期一过，内容就无法找回。要连内容一起保存，需要在组上设置 `errors.deadletterqueue.copy.record.enable=true`。这时 DLQ 的访问权限和保留期也要与原主题保持同等水平。

即使开启这项配置，4.4.0 也**不会复制原始消息头。** 我发送了一条带有 `trace:abc` 头的消息，DLQ 中只有 `__dlq.errors.*` 头。保留原始消息头的[改动](https://github.com/apache/kafka/pull/23659)于 2026 年 10 月 22 日合并到开发分支，4.4.0 中没有包含。如果把追踪 ID 放在消息头中，需要留意这一点。

## 显式拒绝与超过投递次数走同一条路

即使不拒绝，而是一直用 `--release` 退回，在达到默认上限的第 5 次投递后也会发生同样的事。配置正确的组在 DLQ 中得到 1 条记录；主题漏设配置的组是 0 条，ERROR 日志也相同。可以通过 DLQ 的头信息区分原因。

| 原因 | `__dlq.errors.delivery.count` | `__dlq.errors.message` |
| --- | --- | --- |
| `REJECT` | 1 | `Offset rejected by client.` |
| `RELEASE` 5 次 | 5 | `Offset delivery count exceeded the threshold.` |

`REJECT` 的投递次数为 1，是因为第一次投递时就拒绝了。

## 恢复没有保存下来的消息

这次在 6 条消息中只拒绝 1 条，并故意漏掉 DLQ 主题的配置。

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

只有偏移量 2 的 `order-3` 被拒绝，DLQ 中什么也没有。先修正主题配置。

```sh
kafka-configs.sh --bootstrap-server 127.0.0.1:39092 --alter --entity-type topics --entity-name dlq.orders-m \
  --add-config errors.deadletterqueue.group.enable=true
kafka-console-share-consumer.sh --bootstrap-server 127.0.0.1:39092 --topic orders-m --group billing-m \
  --timeout-ms 8000 2>&1 | grep Processed
```

```text
Processed a total of 0 messages
```

今后的失败消息会进入 DLQ，但已经变为 `ARCHIVED` 的消息不会。必须自己去找原始消息。

### 1. 找到偏移量

主题漏设配置时的 ERROR 日志只包含组和 DLQ 主题，**没有原主题和偏移量。** 如果应用在拒绝消息时记录了主题、分区和偏移量，那是最可靠的依据。如果没有，可以在 broker 的内部状态主题中寻找线索。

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

`deliveryState` 中，2 表示处理完成，3 是 `ARCHIVING`，4 是 `ARCHIVED`。只有偏移量 2 变成了 4。不过，正常存入 DLQ 的消息也是 4。这是内部主题，格式可能改变，旧记录也会被清理，因此不要把它当作运维流程的依据。0 表示可以再次投递。上面的命令没有输出主题和分区，如果该组读取多个分区，请去掉最后一个 `grep` 再查看。

### 2-A. 只重新处理这一条

知道偏移量后，读取原始消息并复制到用于重新处理的主题。其他消息不会被再次处理。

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

这个例子使用控制台工具，因此只适用于键和值都是字符串，不含制表符或换行符，且都不是 `null` 的情况。消息头和原始时间戳也不会一并复制。

### 2-B. 回退组的位置

如果涉及的消息很多，也可以回退组的位置。请先停止该组的所有消费者。只要还有一个在运行，命令就会以 `Share group 'billing-m' is not empty.` 拒绝执行。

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

`orders-m:0` 中的 0 是分区号。如果省略，命令会作用于该主题的所有分区。在生产主题上，请先用 `--dry-run` 确认，再使用 `--execute`。

`LAG` 是 4。不仅被拒绝的偏移量 2，**已经成功的 3、4、5 也会重新投递。** 再次消费，并只拒绝第一条消息。最后一条命令显示 DLQ 主题的末尾偏移量。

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

4 条消息全部重新到达，这次被拒绝的那条进入了 DLQ。只有当消费者[重复收到同一事件也安全](/zh-CN/posts/2026-12-19-kafka-idempotent-consumer/)时，才应使用这种方法。

也可以用新的 share group 读取。`a` 的 3 条原始消息都能被新组读到。不过，新组默认从最新位置开始，因此要先设置 `share.auto.offset.reset=earliest`。没有设置的组，一条已有消息也没有收到。

## 会导致类似结果的其他错误

每种情况都用一次 `REJECT` 测试，DLQ 中都没有消息。

| 情况 | broker 的 ERROR 日志 |
| --- | --- |
| 主题名不以 `dlq.` 开头 | `does not comply with the DLQ topic prefix` |
| DLQ 主题不存在，DLQ 自动创建也关闭（默认值） | `does not exist and auto create is disabled` |
| 已开启自动创建，但漏设配置的主题已经存在 | `DLQ is not enabled on configured DLQ topic` |
| DLQ 主题的 `max.message.bytes` 太小（用 100 测试） | `RecordTooLargeException` |
| 组没有设置 DLQ 主题名 | **无** |
| `share.version` 为 1 | **无** |

其中三种尤其需要注意。

- **自动创建不会修复已有主题。** 设置 `errors.deadletterqueue.auto.create.topics.enable=true` 且主题不存在时，broker 创建了带有所需配置的主题，消息也送达了。但如果在主题创建之前用控制台消费者打开 DLQ，另一项功能 `auto.create.topics.enable`（默认开启）会先创建一个没有该配置的主题。在这种状态下，即使开启 DLQ 自动创建，结果仍是 0 条。
- **组名写错不会有任何提示。** 即使组还不存在，配置命令也会成功。如果配置到了写错的名字上，实际的组就没有 DLQ，也不会有 ERROR 日志。
- **只把 broker 升级到 4.4 可能还不够。** 在 `share.version` 降为 1 的 broker 上，即使其他配置全部正确，DLQ 也是 0 条，而且没有日志。[升级文档](https://kafka.apache.org/44/getting-started/upgrade/)说明这个值必须为 2。

## 上线前检查

`check-dlq.sh` 先检查配置，再用实际的组拒绝一条测试消息，看它是否到达 DLQ。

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

只读取配置是不够的。把 `max.message.bytes` 减小到 100 的主题通过了所有配置检查，但测试消息没有到达，结果为 `NOT READY`。

运行之前请注意以下几点。

- DLQ 中会留下 1 条测试记录。请让读取 DLQ 的程序跳过原主题名以 `dlq-probe-` 开头的记录。
- 脚本会创建并删除一个临时主题，还会有一个消费者短暂加入实际的组。同组的另一个消费者正在消费其他主题时，检查也能通过，但没有在有负载的环境中测试。
- 在需要认证的集群上，要为每条命令添加连接配置。broker 配置只检查一台。

## 应该监控什么

**ERROR 日志中的 `Failed to write to DLQ` 是最直接的信号。** 上表中凡是有 ERROR 日志的情况，都留下了这句话。

指标则要谨慎解读。以下命令通过 JMX 读取指标。

```sh
kafka-jmx.sh --jmx-url service:jmx:rmi:///jndi/rmi://127.0.0.1:39094/jmxrmi \
  --object-name 'kafka.server:type=ShareGroupMetrics,*' --attributes Count --one-time --report-format properties 2>/dev/null |
  grep -E 'DeadLetterQueue|ackType=Reject'
```

下面是执行完 `mixed.sh`、恢复步骤和检查脚本之后的部分数值。

```text
kafka.server:type=ShareGroupMetrics,name=DeadLetterQueueRecordCount,group=billing-b:Count=3
kafka.server:type=ShareGroupMetrics,name=DeadLetterQueueRecordCount,group=billing-c:Count=4
kafka.server:type=ShareGroupMetrics,name=DeadLetterQueueRecordCount,group=billing-m:Count=1
kafka.server:type=ShareGroupMetrics,name=RecordAcknowledgementsPerSec,ackType=Reject:Count=12
```

与名称给人的印象不同，**失败指标无法发现主题漏设配置。** `billing-a` 漏掉了 3 条，但 `DeadLetterQueueFailedProduceRequestsPerSec` 根本没有出现，因为在尝试写入之前，验证阶段就已结束。而当写入因 `max.message.bytes` 失败时，该指标变成了 1。不能因为失败指标为 0 或不存在就放心。

可以改为比较拒绝数和写入 DLQ 的数量。上面有 12 次拒绝，DLQ 记录为 3+4+1=8 条，相差的 4 条与漏掉的消息一致（`billing-a` 的 3 条和 `billing-m` 第一次拒绝的 1 条）。不过，拒绝数是整个 broker 的合计，也包含不使用 DLQ 的组，而超过投递次数的消息不计入 `Reject`。用 `--release` 退回的消息计入 `Release`；从源码看，锁超时的情况不计入任何类型。这类消息如果只增加 DLQ 的记录数，就可能掩盖差值。请把这个差值当作异常迹象，而不是精确的告警。

## 如果使用 Spring Kafka

这一部分只查阅了文档，没有实际运行。根据 [Spring Kafka 4.2.1 文档](https://docs.spring.io/spring-kafka/reference/kafka/kafka-queues.html)，监听器抛出异常时，share 容器默认发送 `REJECT`。文档还写明，share 容器没有集成 dead-letter 主题。不要指望普通监听器的错误处理和重试配置能直接沿用。

写入 DLQ 的是 broker，因此 Spring 发送的 `REJECT` 应该同样适用，但我没有测试。如果要采用，请在测试环境中让监听器故意抛出异常，确认消息能到达 DLQ。

## 总结

如果用自己创建的主题作为 DLQ，需要以下配置。修改组名和主题名，应用后运行检查脚本。

```sh
BS=127.0.0.1:39092 GROUP=my-share-group DLQ=dlq.my-share-group
kafka-features.sh --bootstrap-server "$BS" describe | grep share.version # FinalizedVersionLevel must be 2 or higher
kafka-topics.sh --bootstrap-server "$BS" --create --topic "$DLQ" --config errors.deadletterqueue.group.enable=true
kafka-configs.sh --bootstrap-server "$BS" --alter --entity-type groups --entity-name "$GROUP" \
  --add-config "errors.deadletterqueue.topic.name=$DLQ,errors.deadletterqueue.copy.record.enable=true"
./check-dlq.sh "$BS" "$GROUP"
```

本文只在单个 broker 上测试，没有确认复制、权限以及 broker 故障时的行为。实验结束后，停止 broker 并删除 `share-dlq-lab` 文件夹。

```sh
kill "$(cat broker.pid)"
```
