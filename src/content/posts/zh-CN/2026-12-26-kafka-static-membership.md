---
{
  "language": "zh-CN",
  "translationKey": "2026-12-26-kafka-static-membership",
  "routeSlug": "2026-12-26-kafka-static-membership",
  "title": "Kafka 消费者 3 秒就重启了，为什么停了 45 秒：group.instance.id 实测",
  "description": "强制终止的 Kafka 消费者 3 秒后重启，连正常的消费者也停了约 40 秒。本文改变 group.instance.id、会话超时和停止方式，实测 90 次，说明固定 ID 何时有用、何时反而推迟恢复。",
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
  "reviewScope": "在 macOS 27.2.1（Apple M2）、Java 21.0.1、单个 Kafka 4.4.0 KRaft broker 上，用 4 个分区和 2 个消费者运行了 90 次。只测试了 classic 协议，未测试新的 consumer 协议、多 broker、broker 或网络故障、负载环境以及 CloseOptions.LEAVE_GROUP。",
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

两个 Kafka 消费者中，我强制终止了其中一个，3 秒后用同样的配置重新启动。它负责的分区有 45 秒没有被处理，而且**原本正常的另一个消费者也停了约 40 秒。** 给两个消费者分别固定唯一的 `group.instance.id` 之后，同样情况下的中断缩短到 3.8 秒，另一个消费者也没有停。

不过固定 ID 也有代价。如果消费者不再回来，即使是正常关闭，也要等会话超时之后分区才会移交。下表是在默认值 `session.timeout.ms=45000` 下，每种情况测 5 次得到的中断时间中位数。

| 情况 | 未设置 ID | 固定唯一 ID |
| --- | --- | --- |
| 正常关闭，3 秒后重启 | **1.2 秒**（再均衡 2 次） | 3.7 秒（无再均衡） |
| 强制终止，3 秒后重启 | 45.1 秒（再均衡 1 次） | **3.8 秒**（无再均衡） |
| 正常关闭，不再恢复 | **1.2 秒** | 46.8 秒 |
| 强制终止，不再恢复 | 46.2 秒 | 46.1 秒 |

中断时间指被停止的消费者所负责的分区上，两条消息处理记录之间的最长间隔。分区和消费者组的基础知识，可参阅 [Kafka 事件流入门](/zh-CN/posts/2026-10-31-kafka-event-streaming/)。

## 中断时间由什么决定

![消费者停止后，首先看是否发送了 LeaveGroup。未固定 ID 且正常关闭时会发送，分区立即重新分配，中断 0.1～2.7 秒。如果没有发送，且会话过期前没有新进程加入，则过期后才重新分配，中断比超时时间多 0.2～3.0 秒。如果及时加入且 group.instance.id 相同，则无需再均衡并保留原有分区，中断 3.5～4.4 秒。如果 ID 不同，则要等旧成员过期；使用 RangeAssignor 时，另一个消费者也会停止。](/assets/img/architecture/2026-12-26-kafka-static-membership-zh-CN.svg)

图中的时间是本次实验测得的范围。分岔点有三个。

1. **是否告知离开。** 没有 ID 的消费者会在 `close()` 时发送 LeaveGroup。固定了 ID 的消费者默认不发送。强制终止（`SIGKILL`）时，两者都没有机会发送。
2. **是否在会话过期前回来。** 如果没有回来，broker 要到过期后才移除该成员。
3. **broker 是否认得出是同一个成员。** ID 相同，就直接返回之前的分配。没有 ID 时，重启的进程是新成员，而已经终止的旧成员也还留在组里。

第一点我在 [4.4.0 客户端源码](https://github.com/apache/kafka/blob/4.4.0/clients/src/main/java/org/apache/kafka/clients/consumer/internals/AbstractCoordinator.java#L1188-L1194)和 [CloseOptions 文档](https://kafka.apache.org/44/javadoc/org/apache/kafka/clients/consumer/CloseOptions.GroupMembershipOperation.html)中做了确认，第三点则在 [broker 源码](https://github.com/apache/kafka/blob/4.4.0/group-coordinator/src/main/java/org/apache/kafka/coordinator/group/GroupMetadataManager.java#L8108-L8143)中确认，两者都与实验结果一致。

## 实验条件

2026 年 12 月 26 日在一台 Mac 上运行。

| 项目 | 值 |
| --- | --- |
| 环境 | macOS 27.2.1、Apple M2、16 GB 内存、Java 21.0.1，未使用 Docker |
| Kafka | broker 和客户端均为 4.4.0，1 个 KRaft broker |
| 主题和组 | 每次试验新建，4 个分区，2 个消费者进程 |
| 协议 | `group.protocol=classic` |
| 分配策略 | `RangeAssignor`（仅在注明的对比中使用 `CooperativeStickyAssignor`） |
| 会话超时 | 10 秒、45 秒（`heartbeat.interval.ms` 均为 3 秒） |
| 生产间隔 | 每个分区每 100 ms 一条 |
| 提交 | 关闭自动提交，每批 `poll()` 之后调用 `commitSync()` |
| 停止方式 | 正常关闭为 `SIGTERM` 后执行 `close()`，强制终止为 `SIGKILL` |
| 重启 | 停止信号发出 3 秒后启动新的 JVM |

共 18 种条件，每种 5 次，合计 90 次，逐个依次运行。每一轮都打乱条件顺序，并交替选择要停止的消费者。为避免总是停在心跳周期的同一位置，停止前还加入了 0～3 秒的随机等待。每次试验的观察时间都比超时时间多 10 秒。

时间用同一台电脑的 `System.currentTimeMillis()` 记录，以发出停止信号的前一刻为 0 秒。试验过程中，该时钟与单调时钟（`System.nanoTime()`）之差的变化不超过 2 ms。生产间隔是 100 ms，因此更小的差异没有意义。即使在停止前的 4 秒内，处理间隔最大也达到过 0.38 秒。这是一台同时运行着其他程序的普通桌面电脑。

## 重启：没有 ID 时，停止方式会改变结果

以下是 `RangeAssignor` 的结果。时间单位为秒，格式为 `中位数 [最小–最大]`。条件中的最后一项是会话超时。

| 条件 | 再均衡 | 被停止消费者的分区中断 | 另一个消费者的分区中断 |
| --- | --- | --- | --- |
| 无 ID、正常、10 秒 | 2 次 | 1.1 [0.2–2.7] | 0.1 [0.1–0.4] |
| 无 ID、正常、45 秒 | 2 次 | 1.2 [0.3–2.6] | 0.1 [0.1–0.2] |
| 无 ID、强制、10 秒 | 1 次 | 10.0 [10.0–10.1] | **4.4 [3.7–5.4]** |
| 无 ID、强制、45 秒 | 1 次 | 45.1 [45.0–45.2] | **40.3 [38.7–41.0]** |
| 固定 ID、正常、10 秒 | 0 次 | 3.6 [3.5–4.3] | 0.1 [0.1–0.2] |
| 固定 ID、正常、45 秒 | 0 次 | 3.7 [3.5–4.4] | 0.2 [0.1–0.3] |
| 固定 ID、强制、10 秒 | 0 次 | 3.7 [3.6–3.8] | 0.1 [0.1–0.1] |
| 固定 ID、强制、45 秒 | 0 次 | 3.8 [3.6–4.4] | 0.1 [0.1–0.2] |

以下是以停止信号为基准的新分配时刻和恢复处理时刻。单位为秒，格式为最小–最大。

| 条件 | 新分配时刻 | 恢复处理时刻 |
| --- | --- | --- |
| 无 ID、正常、10 秒 | 0.24–2.66 | 0.25–2.76 |
| 无 ID、正常、45 秒 | 0.39–2.65 | 0.41–2.66 |
| 无 ID、强制、10 秒 | 9.93–10.00 | 9.94–10.03 |
| 无 ID、强制、45 秒 | 44.96–45.02 | 44.98–45.15 |
| 固定 ID、正常、10 秒 | 3.55–4.32 | 3.57–4.35 |
| 固定 ID、正常、45 秒 | 3.56–4.35 | 3.58–4.42 |
| 固定 ID、强制、10 秒 | 3.56–3.71 | 3.59–3.74 |
| 固定 ID、强制、45 秒 | 3.55–4.34 | 3.58–4.37 |

再均衡次数按消费者组 generation 增加的次数计算。正常关闭时的“2 次”是离开和回来各一次，新分配时刻取第一次。固定 ID 时，新分配时刻是重启的消费者拿回原有分区的时刻。

固定 ID 时的 3.5～4.4 秒中断，大部分是我特意留出的 3 秒，其余是新 JVM 启动并加入组的时间。重启越慢，中断越长。而没有 ID 时正常关闭，另一个消费者会立即接手，中断反而更短。**固定 ID 并没有让正常重启变快**，只是让分区不再来回移动。

### 正常运行的消费者为什么停了

这是一次无 ID、强制终止后重启的试验记录。`c1` 是被停止的消费者，`c1-2` 是重启后的进程。第一列是距停止信号的毫秒数。

```text
0      runner  signal    c1
3006   runner  restart   c1
3107   c1-2    started   pid 99416
6452   c2-1    revoked   gen 1  2 3
44965  c2-1    assigned  gen 2  0 1
44982  c1-2    assigned  gen 2  2 3
```

重启后的 `c1-2` 以新成员身份加入，触发再均衡。`c2` 在下一次心跳时得知，并放弃自己的分区 2 和 3。但 broker 要等到[所有成员都重新加入](https://github.com/apache/kafka/blob/4.4.0/group-coordinator/src/main/java/org/apache/kafka/coordinator/group/GroupMetadataManager.java#L7121-L7143)才会结束这个阶段。旧的 `c1` 已经终止，无法加入，于是所有成员一直等到 45 秒会话过期。也就是说，正是快速重启让正常的消费者停了下来。被终止的消费者不再回来时，另一个消费者并没有停。

在这类条件的 10 次试验中，有 5 次两个消费者的分区还发生了互换。固定 ID 后制造同样的情况，记录到这里就结束了。

```text
0      runner  signal    c1
3010   runner  restart   c1
3116   c1-2    started   pid 16733
3736   c1-2    assigned  gen 1  0 1
```

generation 仍然是 1，`c2` 没有受到任何影响。

### 协作式分配能继续处理，但提交失败

只针对无 ID、强制终止后重启的条件，我用 `CooperativeStickyAssignor` 又各测了 5 次。

| 超时 | 被停止消费者的分区中断 | 另一个消费者的分区中断 | 另一个消费者的提交失败 |
| --- | --- | --- | --- |
| 10 | 10.1 [10.0–10.1] | 0.1 [0.1–0.1] | 每次试验 35–55 次 |
| 45 | 45.1 [45.1–45.1] | 0.1 [0.1–0.2] | 每次试验 386–412 次 |

另一个消费者一直在处理。但在等待过期期间，它的 `commitSync()` 不断因 `RebalanceInProgressException` 失败。在本次实验中，再均衡之后提交恢复成功，也没有重复处理。如果这段时间内另一个消费者也终止，未提交的部分可能会被重新读取，但我没有测试这种情况。处理逻辑最好做到[重复收到同一事件也安全](/zh-CN/posts/2026-12-19-kafka-idempotent-consumer/)。

## 不再恢复：固定 ID 时，正常关闭也不会及时告知

这是不再启动该消费者时的结果。所有试验都只发生 1 次再均衡，剩下的消费者接管了全部 4 个分区。它原本负责的分区最多中断 0.33 秒。

| 条件 | 被停止消费者的分区中断 | 新分配时刻 | 恢复处理时刻 |
| --- | --- | --- | --- |
| 无 ID、正常、10 秒 | 1.9 [0.8–2.6] | 0.72–2.58 | 0.74–2.65 |
| 无 ID、正常、45 秒 | 1.2 [0.1–2.0] | 0.05–1.97 | 0.13–2.06 |
| 无 ID、强制、10 秒 | 11.1 [10.2–13.0] | 10.13–13.01 | 10.14–13.02 |
| 无 ID、强制、45 秒 | 46.2 [45.3–47.5] | 45.19–47.41 | 45.24–47.47 |
| 固定 ID、正常、10 秒 | **11.5 [10.2–12.3]** | 10.23–12.29 | 10.24–12.38 |
| 固定 ID、正常、45 秒 | **46.8 [45.9–47.9]** | 45.83–47.89 | 45.86–47.98 |
| 固定 ID、强制、10 秒 | 12.2 [10.2–13.0] | 10.10–12.90 | 10.14–12.92 |
| 固定 ID、强制、45 秒 | 46.1 [45.4–48.0] | 45.30–47.89 | 45.39–47.93 |

如果真的因故障无法恢复，固定 ID 并没有帮助，中断时间由超时决定。超出超时的 0.2～3.0 秒，可以解释为剩下的消费者要到下一次心跳（间隔 3 秒）才得知再均衡。

需要留意的是**固定 ID 与正常关闭的组合**。永久减少消费者数量时，分区同样会在整个超时期间无人处理。根据 4.4 文档，这时可以用 `consumer.close(CloseOptions.groupMembershipOperation(CloseOptions.GroupMembershipOperation.LEAVE_GROUP))` 告知离开。我没有实际运行这种方法。

### 提交也会重置过期计时

在强制终止后等待会话过期的试验中，新分配最早也只比超时提前 0.09 秒。心跳间隔是 3 秒，似乎最多会提前 3 秒左右过期，但实际并非如此。原因很可能是：在 classic 组中，[提交偏移量也会延长会话](https://github.com/apache/kafka/blob/4.4.0/group-coordinator/src/main/java/org/apache/kafka/coordinator/group/OffsetMetadataManager.java#L489-L497)，而本实验大约每 0.1 秒提交一次。提交较少的消费者可能更早过期，这种条件我没有测量。

## 如何设置

应用这些结果时，可以参考以下判断标准。

- **如果重启频繁且时间短，就使用固定 ID。** 会话超时要比从停止到重新加入的实际时间留出充足余量。一旦超过，就会和不再恢复一样处理。
- **ID 在组内必须唯一，重启后也必须保持不变。** [官方文档](https://kafka.apache.org/44/configuration/consumer-configs/)要求同一 ID 同一时间只能有一个实例使用。每次启动都随机生成则没有效果。
- **超时时间也是故障时你能接受的中断时间。** 设得长可以容纳较慢的重启，但真正发生故障时，移交也会同样推迟。
- **如果无法固定 ID，就要确保正常关闭。** 进程必须收到 `SIGTERM` 并执行完 `close()`。如果宽限时间太短而被强制终止，就会落入 45 秒的情况。

## 自己动手复现

需要 JDK 17 或更高版本、Bash 和 Python 3，下载约 135 MB。以上结果只在 Java 21.0.1 上确认过。

```sh
mkdir kafka-restart-lab && cd kafka-restart-lab
F=kafka_2.13-4.4.0.tgz
curl -O "https://downloads.apache.org/kafka/4.4.0/$F" -O "https://downloads.apache.org/kafka/4.4.0/$F.sha512"
[ "$(shasum -a 512 $F | cut -d' ' -f1)" = "$(sed 's/^[^:]*://' $F.sha512 | tr -d ' \n' | tr A-F a-f)" ] && echo "checksum OK"
mkdir kafka && tar xzf "$F" -C kafka --strip-components 1
```

在同一文件夹中创建以下三个文件。`broker.sh` 会在 `127.0.0.1:41092` 启动一个一次性 broker。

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

`RestartLab.java` 运行生产者和两个消费者进程，停止其中一个，并记录所有事件。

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

`analyze.py` 汇总记录并生成表格。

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

把差异最大的两种条件各运行一次，大约需要 2 分 30 秒。

```sh
chmod +x broker.sh && ./broker.sh
javac -proc:none -cp "kafka/libs/*" RestartLab.java
java -cp ".:kafka/libs/*" RestartLab run 127.0.0.1:41092 results 1 1 dynamic-45-kill-restart static-45-kill-restart
python3 analyze.py results
```

以下是实际运行这些命令得到的输出。`moved` 是另一个消费者处理过被停止消费者分区的试验次数；没有 ID 时，每次运行的结果可能不同。

```text
longest pause in seconds, median [min-max]
condition                            n rebalances moved  stopped consumer    other consumer
dynamic-45-kill-restart              1 1          1/1    45.0 [45.0-45.0]    40.6 [40.6-40.6]
static-45-kill-restart               1 0          0/1    3.6 [3.6-3.6]       0.1 [0.1-0.1]
```

要运行全部 90 次，传入所有条件即可。我用了大约 80 分钟。

```sh
CASES=$(for id in dynamic static; do for s in 10 45; do for stop in term kill; do for after in restart gone; do
  echo "$id-$s-$stop-$after"; done; done; done; done)
java -cp ".:kafka/libs/*" RestartLab run 127.0.0.1:41092 results 1 5 $(echo $CASES) \
  dynamic-10-kill-restart-cooperative dynamic-45-kill-restart-cooperative
python3 analyze.py results
```

在 `results/` 中，`trials.csv` 记录每次试验是否发生再均衡及其时刻，以及中断和恢复的时刻；`gaps.csv` 列出所有 0.5 秒以上的中断；`events.csv` 保存分配和停止记录。本文数据所用的[原始记录](https://github.com/youdozi/youdozi.github.io/tree/main/.pipeline/content-reviews/2026-12-26-kafka-static-membership)也已公开。完成后停止 broker 并删除文件夹。

```sh
kill "$(cat broker/pid)"
```

## 这些结果不能说明什么

以上是 1 个 broker、2 个消费者、几乎没有处理负载的环境下，每种条件测 5 次的结果。范围只是观察到的最小值和最大值，不是保证值。以下情况没有测试。

- `group.protocol=consumer`（新协议）。其会话超时由 broker 决定，因此不能套用这些结果。
- broker 故障、网络分区、多个 broker、消费者较多的组
- 耗时超过会话超时的重启、同一 ID 同时运行、所有消费者的滚动部署
- 处理耗时较长的消息、自动提交、Spring Kafka 和 Kafka Streams

所有试验中都没有消息丢失或重复处理。但这是处理很快、每批都立即提交时的结果，并不意味着强制终止也不会产生重复。
