---
{
  "language": "en",
  "translationKey": "2026-12-26-kafka-static-membership",
  "routeSlug": "2026-12-26-kafka-static-membership",
  "title": "Why a Kafka consumer restarted in 3 seconds stalled for 45: group.instance.id measured",
  "description": "Restarting a killed Kafka consumer after 3 seconds also stopped the healthy one for about 40. I measured 90 runs across group.instance.id, session timeout and shutdown type to show when a fixed ID helps and when it delays recovery.",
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
  "reviewScope": "Ran 90 trials on macOS 27.2.1 (Apple M2) with Java 21.0.1 and a single Kafka 4.4.0 KRaft broker, 4 partitions and 2 consumers. Only the classic protocol was tested. The new consumer protocol, multiple brokers, broker or network failures, load and CloseOptions.LEAVE_GROUP were not tested.",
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

I killed one of two Kafka consumers and started it again three seconds later with the same settings. Its partitions went unprocessed for 45 seconds, and **the healthy consumer stopped for about 40 seconds too.** After I gave each consumer its own fixed `group.instance.id`, the same failure caused a 3.8-second pause, and the other consumer never stopped.

A fixed ID has a cost, though. If a consumer is not coming back, its partitions wait for the session timeout even after a clean shutdown. These are median pauses over five runs each with the default `session.timeout.ms=45000`.

| Situation | No ID | Unique fixed ID |
| --- | --- | --- |
| Clean shutdown, restart after 3 s | **1.2 s** (2 rebalances) | 3.7 s (no rebalance) |
| Kill, restart after 3 s | 45.1 s (1 rebalance) | **3.8 s** (no rebalance) |
| Clean shutdown, no return | **1.2 s** | 46.8 s |
| Kill, no return | 46.2 s | 46.1 s |

A pause is the longest gap between processed records on the partitions the stopped consumer owned. For the basics of partitions and consumer groups, see [Kafka event streaming](/en/posts/2026-10-31-kafka-event-streaming/).

## What decides the length of the pause

![After a consumer stops, the first question is whether it sent LeaveGroup. A clean shutdown without a fixed ID does, so partitions are reassigned at once with a pause of 0.1 to 2.7 seconds. If it did not, and no new process joins before the session expires, partitions are reassigned on expiry and the pause is the timeout plus 0.2 to 3.0 seconds. If a process joins in time with the same group.instance.id, it keeps the same partitions with no rebalance and a pause of 3.5 to 4.4 seconds. If the ID does not match, the group waits for the old member to expire, and with RangeAssignor the other consumer stops too.](/assets/img/architecture/2026-12-26-kafka-static-membership-en.svg)

The times in the diagram are the ranges from this experiment. There are three forks.

1. **Did it say it was leaving?** A consumer without an ID sends LeaveGroup in `close()`. With a fixed ID, it does not by default. A kill (`SIGKILL`) gives neither one the chance.
2. **Did it return before the session expired?** If not, the broker removes the member only on expiry.
3. **Does the broker recognize it as the same member?** With the same ID, it gets its previous assignment back. Without an ID, the restarted process is a new member, and the dead one is still in the group.

I confirmed the first point in the [4.4.0 client source](https://github.com/apache/kafka/blob/4.4.0/clients/src/main/java/org/apache/kafka/clients/consumer/internals/AbstractCoordinator.java#L1188-L1194) and the [CloseOptions documentation](https://kafka.apache.org/44/javadoc/org/apache/kafka/clients/consumer/CloseOptions.GroupMembershipOperation.html), and the third in the [broker source](https://github.com/apache/kafka/blob/4.4.0/group-coordinator/src/main/java/org/apache/kafka/coordinator/group/GroupMetadataManager.java#L8108-L8143). The measurements agree with both.

## Test setup

Everything ran on one Mac on December 26, 2026.

| Item | Value |
| --- | --- |
| Environment | macOS 27.2.1, Apple M2, 16 GB of memory, Java 21.0.1, no Docker |
| Kafka | 4.4.0 for broker and clients, one KRaft broker |
| Topic and group | New for every run, 4 partitions, 2 consumer processes |
| Protocol | `group.protocol=classic` |
| Assignment strategy | `RangeAssignor` (`CooperativeStickyAssignor` only where noted) |
| Session timeout | 10 s and 45 s (`heartbeat.interval.ms` is 3 s for both) |
| Produce interval | One record per partition every 100 ms |
| Commits | Auto-commit off, `commitSync()` after each `poll()` batch |
| Stopping | Clean: `SIGTERM`, then `close()`. Kill: `SIGKILL` |
| Restart | A new JVM 3 s after the stop signal |

I ran 18 conditions five times each, 90 runs in total, one at a time. The order was shuffled in each round, and the consumer to stop alternated. A random wait of 0 to 3 seconds before the stop kept it from always landing at the same point in the heartbeat cycle. Each run was observed for 10 seconds beyond the timeout.

Times come from `System.currentTimeMillis()` on the same computer, and zero is just before the stop signal. During any run, this clock drifted from the monotonic clock (`System.nanoTime()`) by at most 2 ms. Records arrive every 100 ms, so smaller differences mean nothing. In the four seconds before a stop, gaps between records reached up to 0.38 seconds. This was an ordinary desktop with other programs running.

## Restart: without an ID, how it stopped matters

These are the `RangeAssignor` results. Times are in seconds, as `median [min–max]`. The last part of each condition is the session timeout.

| Condition | Rebalances | Pause, stopped consumer's partitions | Pause, other consumer's partitions |
| --- | --- | --- | --- |
| No ID, clean, 10 s | 2 | 1.1 [0.2–2.7] | 0.1 [0.1–0.4] |
| No ID, clean, 45 s | 2 | 1.2 [0.3–2.6] | 0.1 [0.1–0.2] |
| No ID, kill, 10 s | 1 | 10.0 [10.0–10.1] | **4.4 [3.7–5.4]** |
| No ID, kill, 45 s | 1 | 45.1 [45.0–45.2] | **40.3 [38.7–41.0]** |
| Fixed ID, clean, 10 s | 0 | 3.6 [3.5–4.3] | 0.1 [0.1–0.2] |
| Fixed ID, clean, 45 s | 0 | 3.7 [3.5–4.4] | 0.2 [0.1–0.3] |
| Fixed ID, kill, 10 s | 0 | 3.7 [3.6–3.8] | 0.1 [0.1–0.1] |
| Fixed ID, kill, 45 s | 0 | 3.8 [3.6–4.4] | 0.1 [0.1–0.2] |

These are the times of the new assignment and of the first processed record, measured from the stop signal. They are in seconds, as min–max.

| Condition | New assignment at | Processing resumed at |
| --- | --- | --- |
| No ID, clean, 10 s | 0.24–2.66 | 0.25–2.76 |
| No ID, clean, 45 s | 0.39–2.65 | 0.41–2.66 |
| No ID, kill, 10 s | 9.93–10.00 | 9.94–10.03 |
| No ID, kill, 45 s | 44.96–45.02 | 44.98–45.15 |
| Fixed ID, clean, 10 s | 3.55–4.32 | 3.57–4.35 |
| Fixed ID, clean, 45 s | 3.56–4.35 | 3.58–4.42 |
| Fixed ID, kill, 10 s | 3.56–3.71 | 3.59–3.74 |
| Fixed ID, kill, 45 s | 3.55–4.34 | 3.58–4.37 |

Rebalances are counted by how far the group generation advanced. The two after a clean shutdown are one for leaving and one for coming back, and the new assignment time is the first of them. With a fixed ID, it is when the restarted consumer got its old partitions back.

Most of the 3.5 to 4.4 seconds with a fixed ID is the 3-second downtime I put there. The rest is a new JVM starting and joining the group. A slower restart means a longer pause. Without an ID, a clean shutdown paused for less time because the other consumer took over right away. **A fixed ID did not make clean restarts faster.** It only kept the partitions from moving.

### Why the healthy consumer stopped

This is the log of one run with a kill, a restart and no ID. `c1` is the consumer I stopped, and `c1-2` is the restarted process. The first column is milliseconds from the stop signal.

```text
0      runner  signal    c1
3006   runner  restart   c1
3107   c1-2    started   pid 99416
6452   c2-1    revoked   gen 1  2 3
44965  c2-1    assigned  gen 2  0 1
44982  c1-2    assigned  gen 2  2 3
```

When `c1-2` joins as a new member, a rebalance starts. `c2` learns about it on its next heartbeat and gives up partitions 2 and 3. But the broker finishes this phase only when [every member has rejoined](https://github.com/apache/kafka/blob/4.4.0/group-coordinator/src/main/java/org/apache/kafka/coordinator/group/GroupMetadataManager.java#L7121-L7143). The old `c1` is dead and cannot, so everyone waits until its session expires at 45 seconds. Restarting quickly is what stopped the healthy consumer. When the killed consumer did not come back, the other one kept going.

In 5 of the 10 runs of this kind, the two consumers also swapped partitions. With fixed IDs, the log of the same failure ends like this.

```text
0      runner  signal    c1
3010   runner  restart   c1
3116   c1-2    started   pid 16733
3736   c1-2    assigned  gen 1  0 1
```

The generation is still 1, and nothing happens to `c2`.

### Cooperative assignment kept processing, but commits failed

I repeated only the kill-and-restart case without an ID using `CooperativeStickyAssignor`, five runs per timeout.

| Timeout | Pause, stopped consumer's partitions | Pause, other consumer's partitions | Failed commits, other consumer |
| --- | --- | --- | --- |
| 10 | 10.1 [10.0–10.1] | 0.1 [0.1–0.1] | 35–55 per run |
| 45 | 45.1 [45.1–45.1] | 0.1 [0.1–0.2] | 386–412 per run |

The other consumer kept processing. While the group waited for the expiry, however, its `commitSync()` calls kept failing with `RebalanceInProgressException`. In this test, commits succeeded again after the rebalance and nothing was processed twice. If that consumer also died in the meantime, the uncommitted records could be read again, but I did not test that. It is safer to make processing [idempotent](/en/posts/2026-12-19-kafka-idempotent-consumer/).

## No return: a fixed ID hides even a clean shutdown

Here the consumer was never started again. Every run had one rebalance, and the remaining consumer took all four partitions. Its own partitions paused for at most 0.33 seconds.

| Condition | Pause, stopped consumer's partitions | New assignment at | Processing resumed at |
| --- | --- | --- | --- |
| No ID, clean, 10 s | 1.9 [0.8–2.6] | 0.72–2.58 | 0.74–2.65 |
| No ID, clean, 45 s | 1.2 [0.1–2.0] | 0.05–1.97 | 0.13–2.06 |
| No ID, kill, 10 s | 11.1 [10.2–13.0] | 10.13–13.01 | 10.14–13.02 |
| No ID, kill, 45 s | 46.2 [45.3–47.5] | 45.19–47.41 | 45.24–47.47 |
| Fixed ID, clean, 10 s | **11.5 [10.2–12.3]** | 10.23–12.29 | 10.24–12.38 |
| Fixed ID, clean, 45 s | **46.8 [45.9–47.9]** | 45.83–47.89 | 45.86–47.98 |
| Fixed ID, kill, 10 s | 12.2 [10.2–13.0] | 10.10–12.90 | 10.14–12.92 |
| Fixed ID, kill, 45 s | 46.1 [45.4–48.0] | 45.30–47.89 | 45.39–47.93 |

A fixed ID did not help when the consumer really was gone. The timeout set the length of the pause. The extra 0.2 to 3.0 seconds fit the time until the remaining consumer's next heartbeat, sent every 3 seconds, tells it about the rebalance.

The case to watch is **a fixed ID with a clean shutdown**. When you scale in for good, the partitions still sit idle for the whole timeout. According to the 4.4 documentation, `consumer.close(CloseOptions.groupMembershipOperation(CloseOptions.GroupMembershipOperation.LEAVE_GROUP))` announces the departure. I did not run that.

### Commits restart the expiry clock too

In the killed runs that waited for the session to expire, the new assignment came no earlier than 0.09 seconds before the timeout. With heartbeats 3 seconds apart, you might expect expiry up to 3 seconds early. The likely reason is that in a classic group, [an offset commit also extends the session](https://github.com/apache/kafka/blob/4.4.0/group-coordinator/src/main/java/org/apache/kafka/coordinator/group/OffsetMetadataManager.java#L489-L497), and this test committed about every 0.1 seconds. A consumer that commits rarely may expire sooner. I did not measure that.

## Choosing the settings

This is how I would apply the results.

- **Use a fixed ID if restarts are frequent and short.** The session timeout needs comfortable room over the real time from stopping to rejoining. Past that, the broker treats it like a consumer that never came back.
- **The ID must be unique in the group and stay the same across restarts.** The [official documentation](https://kafka.apache.org/44/configuration/consumer-configs/) allows only one instance with a given ID at a time. An ID generated at random on each start has no effect.
- **The timeout is also how long an outage you accept.** A long one absorbs slow restarts, but real failures take just as long to hand over.
- **If you cannot fix the ID, make sure shutdown is clean.** The process has to receive `SIGTERM` and finish `close()`. If the grace period is too short and it gets killed, you are in the 45-second case.

## Reproduce it

You need JDK 17 or later, Bash and Python 3. The download is about 135 MB. I confirmed the results only on Java 21.0.1.

```sh
mkdir kafka-restart-lab && cd kafka-restart-lab
F=kafka_2.13-4.4.0.tgz
curl -O "https://downloads.apache.org/kafka/4.4.0/$F" -O "https://downloads.apache.org/kafka/4.4.0/$F.sha512"
[ "$(shasum -a 512 $F | cut -d' ' -f1)" = "$(sed 's/^[^:]*://' $F.sha512 | tr -d ' \n' | tr A-F a-f)" ] && echo "checksum OK"
mkdir kafka && tar xzf "$F" -C kafka --strip-components 1
```

Create these three files in the same folder. `broker.sh` starts a throwaway broker on `127.0.0.1:41092`.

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

`RestartLab.java` runs the producer and the two consumer processes, stops one of them and logs every event.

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

`analyze.py` merges the logs into tables.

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

Run the two most different conditions once each. It takes about two and a half minutes.

```sh
chmod +x broker.sh && ./broker.sh
javac -proc:none -cp "kafka/libs/*" RestartLab.java
java -cp ".:kafka/libs/*" RestartLab run 127.0.0.1:41092 results 1 1 dynamic-45-kill-restart static-45-kill-restart
python3 analyze.py results
```

This is the actual output of those commands. `moved` is the number of runs in which the other consumer processed the stopped consumer's partitions. Without an ID, it can differ from run to run.

```text
longest pause in seconds, median [min-max]
condition                            n rebalances moved  stopped consumer    other consumer
dynamic-45-kill-restart              1 1          1/1    45.0 [45.0-45.0]    40.6 [40.6-40.6]
static-45-kill-restart               1 0          0/1    3.6 [3.6-3.6]       0.1 [0.1-0.1]
```

For all 90 runs, pass every condition. That took about 80 minutes.

```sh
CASES=$(for id in dynamic static; do for s in 10 45; do for stop in term kill; do for after in restart gone; do
  echo "$id-$s-$stop-$after"; done; done; done; done)
java -cp ".:kafka/libs/*" RestartLab run 127.0.0.1:41092 results 1 5 $(echo $CASES) \
  dynamic-10-kill-restart-cooperative dynamic-45-kill-restart-cooperative
python3 analyze.py results
```

In `results/`, `trials.csv` has whether and when each run rebalanced, paused and resumed. `gaps.csv` lists every pause of 0.5 seconds or more, and `events.csv` has the assignments and stops. The [raw data](https://github.com/youdozi/youdozi.github.io/tree/main/.pipeline/content-reviews/2026-12-26-kafka-static-membership) behind this post is available too. When you are done, stop the broker and delete the folder.

```sh
kill "$(cat broker/pid)"
```

## What these results do not tell you

This is one broker, two consumers and almost no processing load, with five runs per condition. The ranges are the observed minimum and maximum, not guarantees. I did not test:

- `group.protocol=consumer`, the new protocol. The broker sets its session timeout, so these results do not carry over.
- Broker failures, network partitions, several brokers or groups with many consumers
- Restarts slower than the session timeout, two live consumers with the same ID, or a rolling deployment of all consumers
- Slow record processing, auto-commit, Spring Kafka or Kafka Streams

No run skipped a record or processed one twice. That comes from short processing with a commit after every batch. It does not mean that a kill never causes duplicates.
