---
{
  "language": "en",
  "translationKey": "2026-12-23-kafka-share-group-dlq",
  "routeSlug": "2026-12-23-kafka-share-group-dlq",
  "title": "Kafka 4.4 DLQ enabled, but failed messages were not kept: the one topic setting I missed",
  "description": "In Kafka 4.4.0, if a share group's DLQ topic lacks one required setting, rejected messages never reach the DLQ and are recorded as finished. Compare three configurations, recover the originals, and run a pre-production check script.",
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
  "reviewScope": "Run on macOS 27.2.1 (Apple M2), Java 21.0.1, and a single KRaft broker with Kafka 4.4.0 (Scala 2.13). Multiple brokers, authentication and permissions, load, and Spring Kafka were not tested.",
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

I pointed a Kafka 4.4 share group at a DLQ topic and rejected three messages. None of them reached the DLQ. The DLQ topic was missing `errors.deadletterqueue.group.enable=true`. Every configuration command had succeeded, and the group's `LAG` was 0. The only clue left was an ERROR in the broker log.

The messages themselves were not gone. The originals stay in the source topic for its retention period. The group, however, records them as finished, so fixing the setting does not bring them back on its own. This post reproduces the problem, finds and recovers the originals, and ends with a script to run before you go to production.

I ran everything here on December 23, 2026, on macOS 27.2.1 (Apple M2) with Java 21.0.1 and a single Kafka 4.4.0 broker. Anything I only read in documentation or source code is marked as such.

## Which DLQ this is about

In a share group, several consumers process records from the same partition and report a result for each record: `ACCEPT` when it succeeds, `RELEASE` to have it delivered again, and `REJECT` to give up on it. Regular consumer groups, which assign each partition to one consumer, are covered in [Kafka event streaming](/en/posts/2026-10-31-kafka-event-streaming/).

This post is about the **DLQ for share groups**, added in 4.4.0 by [KIP-1191](https://cwiki.apache.org/confluence/x/fApJFg). The broker, not the consumer, writes information about the failed record to the DLQ topic. It does not apply to regular consumer groups. Kafka Connect also has a setting named `errors.deadletterqueue.topic.name`, but that is a separate feature.

![When a record is rejected or reaches the delivery limit, the broker checks things in order. First, whether share.version is 2 or higher and the group has a DLQ topic name; if not, it finishes with no ERROR log. Next, whether the DLQ topic is set up correctly; if not, there is an ERROR log but no failure metric. Then it writes to the DLQ topic; if that fails, there is an ERROR log and a failure metric. If it succeeds, the DLQ gets one record. In all four cases the record becomes ARCHIVED and is not delivered to that group again, while the original stays in the topic for its retention period.](/assets/img/architecture/2026-12-23-kafka-share-group-dlq-en.svg)

The diagram leaves out DLQ topic auto-creation, which is covered later. Every path ends in `ARCHIVED`. A comment in the [4.4.0 source](https://github.com/apache/kafka/blob/4.4.0/core/src/main/java/kafka/server/share/SharePartition.java#L3403-L3420) explains that the record moves to `ARCHIVED` even when the DLQ write fails, so that processing does not stall. This is by design, not a bug.

## Set up a test broker

You need JDK 17 or later and Bash. The download is about 135 MB.

```sh
mkdir share-dlq-lab && cd share-dlq-lab
F=kafka_2.13-4.4.0.tgz
curl -O "https://downloads.apache.org/kafka/4.4.0/$F" -O "https://downloads.apache.org/kafka/4.4.0/$F.sha512"
[ "$(shasum -a 512 $F | cut -d' ' -f1)" = "$(sed 's/^[^:]*://' $F.sha512 | tr -d ' \n' | tr A-F a-f)" ] && echo "checksum OK"
mkdir kafka && tar xzf "$F" -C kafka --strip-components 1
export PATH="$PWD/kafka/bin:$PATH" LOG_DIR="$PWD/logs"
```

Once you see `checksum OK`, create the files below in the same folder. The broker listens on `127.0.0.1:39092`.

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

**Use these JMX settings only for this throwaway lab.** They turn off authentication and TLS, so do not carry them over to production. The [JDK documentation](https://docs.oracle.com/en/java/javase/21/management/monitoring-and-management-using-jmx-technology.html) also warns that such a configuration is insecure. In addition, even though port 39094 is bound to `127.0.0.1`, the JVM opens one more random port for local management, and that port listens on all network interfaces. The [JDK 21 source](https://github.com/openjdk/jdk21u/blob/jdk-21.0.1-ga/src/jdk.management.agent/share/classes/sun/management/jmxremote/LocalRMIServerSocketFactory.java) has code that drops connections from other machines, but I did not test this from another machine. Run the lab only on a network you trust, and stop the broker once you have checked the metrics.

If you do not need the metrics, replace the whole `export KAFKA_JMX_OPTS=...` statement in `start.sh` with `export KAFKA_JMX_OPTS=" "`. The space inside the quotes matters: if you delete the statement or leave the value empty, Kafka adds its default JMX options and the random port opens again. With this change no JMX port was open, and everything in the lab except the command that reads the metrics worked as before.

Measurement round 7. Stop the broker once you have checked the metrics, and keep `127.0.0.1` as the listener address. The [Kafka documentation](https://kafka.apache.org/44/operations/basic-kafka-operations/) describes the other options. Run the lab only on a network you trust, because the settings above turn off authentication and TLS for every client that can reach the port.

```sh
chmod +x start.sh && ./start.sh
```

`FinalizedVersionLevel` in the last line must be 2. On a freshly formatted 4.4.0 broker, it was.

## Compare three configurations

`lab.sh` sends three records, rejects them all, and then shows the group, the source topic, and the DLQ topic. It needs no Java code: `kafka-console-share-consumer.sh` has a `--reject` option.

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

This is the actual output for `a`, without the topic creation lines.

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

The broker log had these two lines, followed by a stack trace.

```text
[2026-12-23 16:59:56,811] ERROR Failed to write to DLQ, proceeding to ARCHIVED regardless. (kafka.server.share.SharePartition)
org.apache.kafka.common.config.ConfigException: DLQ is not enabled on configured DLQ topic for share group: billing-a, topic: dlq.orders-a.
```

Here is how the three cases compare.

| | a. Topic flag missing | b. Correct settings | c. With record copy |
| --- | --- | --- | --- |
| Records in the DLQ | **0** | 3 | 3 |
| Key and value in the DLQ | None | **`null`** | Same as the original |
| Broker ERROR log | Yes | No | No |
| Group `LAG` | 0 | 0 | 0 |
| Redelivered to the same group | 0 | 0 | 0 |
| Source topic | All 3 still there | All 3 still there | All 3 still there |

You cannot tell a from b by the group status alone.

Case b has a catch too. By default, **the message content does not go into the DLQ.** Here are the first records from b and c. The last two fields are the key and value.

```text
Offset:0	__dlq.errors.topic:orders-b,__dlq.errors.partition:0,__dlq.errors.offset:0,__dlq.errors.group:billing-b,__dlq.errors.delivery.count:1,__dlq.errors.message:Offset rejected by client.	null	null

Offset:0	__dlq.errors.topic:orders-c,__dlq.errors.partition:0,__dlq.errors.offset:0,__dlq.errors.group:billing-c,__dlq.errors.delivery.count:1,__dlq.errors.message:Offset rejected by client.	k1	order-1
```

The topic, partition, and offset in the headers let you find the original, but once the source topic's retention period has passed, the content cannot be recovered. To keep the content as well, set `errors.deadletterqueue.copy.record.enable=true` on the group. The DLQ then needs access control and retention that match the source.

Even with this setting, 4.4.0 **does not copy the original headers.** I sent a record with a `trace:abc` header, and the DLQ record had only `__dlq.errors.*` headers. A [change that preserves the original headers](https://github.com/apache/kafka/pull/23659) was merged into the development branch on October 22, 2026, and is not in 4.4.0. This matters if you carry trace IDs in headers.

## Rejecting and running out of deliveries take the same path

If you never reject a record but keep returning it with `--release`, the same thing happens after the fifth delivery, which is the default limit. The correctly configured group got one DLQ record. The group with the missing topic flag got none, with the same ERROR log. The DLQ headers tell you which cause it was.

| Cause | `__dlq.errors.delivery.count` | `__dlq.errors.message` |
| --- | --- | --- |
| `REJECT` | 1 | `Offset rejected by client.` |
| `RELEASE` five times | 5 | `Offset delivery count exceeded the threshold.` |

The count for `REJECT` is 1 because I rejected the record on its first delivery.

## Recover the messages that were not kept

This time only one of six records is rejected. The DLQ topic flag is left out on purpose.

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

Only `order-3` at offset 2 was rejected, and the DLQ is empty. First, fix the topic.

```sh
kafka-configs.sh --bootstrap-server 127.0.0.1:39092 --alter --entity-type topics --entity-name dlq.orders-m \
  --add-config errors.deadletterqueue.group.enable=true
kafka-console-share-consumer.sh --bootstrap-server 127.0.0.1:39092 --topic orders-m --group billing-m \
  --timeout-ms 8000 2>&1 | grep Processed
```

```text
Processed a total of 0 messages
```

Future failures will go to the DLQ, but records that are already `ARCHIVED` will not. You have to find the originals yourself.

### 1. Find the offsets

When the topic flag is missing, the ERROR log names only the group and the DLQ topic, **not the source topic or offsets.** If your application logs the topic, partition, and offset whenever it rejects a record, that is the most reliable source. If it does not, the broker's internal state topic may hold a clue.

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

In `deliveryState`, 2 means acknowledged, 3 is `ARCHIVING`, and 4 is `ARCHIVED`. Only offset 2 reached 4. Note that 4 also covers records that made it to the DLQ. This is an internal topic whose format may change and whose old entries get cleaned up, so do not build an operating procedure on it. A state of 0 means the record is available for delivery. The command drops the topic and partition from the output, so if the group reads several partitions, remove the last `grep`.

### 2-A. Reprocess only that record

Once you know the offset, read the original and copy it to a retry topic. No other record is processed again.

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

This example uses console tools, so it only works when the key and value are strings without tabs or line breaks and neither is `null`. It does not carry over headers or the original timestamp.

### 2-B. Move the group back

If there are many records, you can rewind the group instead. Stop all of its consumers first. If even one is still running, the command refuses with `Share group 'billing-m' is not empty.`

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

The 0 in `orders-m:0` is the partition number. Without it, the command applies to every partition of the topic. On a production topic, check with `--dry-run` before you use `--execute`.

`LAG` is 4. The rejected offset 2 will be delivered again, and so will **3, 4, and 5, which had already succeeded.** Consume again, rejecting only the first record. The last command prints the end offset of the DLQ topic.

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

All four records came back, and this time the rejected one reached the DLQ. Use this approach only if your consumer [can safely receive the same event twice](/en/posts/2026-12-19-kafka-idempotent-consumer/).

You can also read the topic with a new share group. A new group received all three original records from `a`. New groups start at the latest position by default, so set `share.auto.offset.reset=earliest` first. A group without that setting received none of the existing records.

## Other mistakes with a similar result

I tested each of these with a single `REJECT`. In every case the DLQ had no records.

| Situation | Broker ERROR log |
| --- | --- |
| The topic name does not start with `dlq.` | `does not comply with the DLQ topic prefix` |
| The DLQ topic does not exist and DLQ auto-creation is off (the default) | `does not exist and auto create is disabled` |
| Auto-creation is on, but a topic without the flag already exists | `DLQ is not enabled on configured DLQ topic` |
| `max.message.bytes` on the DLQ topic is too small (tested with 100) | `RecordTooLargeException` |
| The group has no DLQ topic name | **None** |
| `share.version` is 1 | **None** |

Three of these deserve extra care.

- **Auto-creation does not repair an existing topic.** With `errors.deadletterqueue.auto.create.topics.enable=true` and no topic, the broker created one with the required flag, and the record arrived. But if you open the DLQ with a console consumer before it exists, a separate feature, `auto.create.topics.enable` (on by default), creates the topic without the flag. After that, the DLQ stayed at 0 records even with DLQ auto-creation on.
- **A typo in the group name is silent.** The configuration command succeeds even for a group that does not exist yet. If you configure a misspelled name, the real group has no DLQ, and there is no ERROR log either.
- **Upgrading only the brokers to 4.4 may not be enough.** On a broker with `share.version` lowered to 1, the DLQ got 0 records and nothing was logged, even though every other setting was correct. The [upgrade documentation](https://kafka.apache.org/44/getting-started/upgrade/) says this value must be 2.

## Check before production

`check-dlq.sh` checks the configuration, then uses the real group to reject one test record and sees whether it reaches the DLQ.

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

Reading the configuration is not enough. A topic with `max.message.bytes` reduced to 100 passed every configuration check, but the test record never arrived, so the result was `NOT READY`.

Before you run it, keep these points in mind.

- It leaves one test record in the DLQ. Make programs that read the DLQ skip source topics that start with `dlq-probe-`.
- It creates and deletes a temporary topic, and one extra consumer briefly joins the real group. It also passed while another consumer in the same group was reading a different topic, but I did not test it under load.
- On a cluster that requires authentication, you need to add connection settings to each command. It checks the configuration of only one broker.

## What to monitor

**`Failed to write to DLQ` in the ERROR log is the most direct signal.** It appeared in every case above that had an ERROR log.

Read the metrics with care. This command reads them over JMX.

```sh
kafka-jmx.sh --jmx-url service:jmx:rmi:///jndi/rmi://127.0.0.1:39094/jmxrmi \
  --object-name 'kafka.server:type=ShareGroupMetrics,*' --attributes Count --one-time --report-format properties 2>/dev/null |
  grep -E 'DeadLetterQueue|ackType=Reject'
```

These are some of the values after `mixed.sh`, the recovery steps, and the check script.

```text
kafka.server:type=ShareGroupMetrics,name=DeadLetterQueueRecordCount,group=billing-b:Count=3
kafka.server:type=ShareGroupMetrics,name=DeadLetterQueueRecordCount,group=billing-c:Count=4
kafka.server:type=ShareGroupMetrics,name=DeadLetterQueueRecordCount,group=billing-m:Count=1
kafka.server:type=ShareGroupMetrics,name=RecordAcknowledgementsPerSec,ackType=Reject:Count=12
```

Despite its name, **the failure metric does not catch a missing topic flag.** `billing-a` missed three records, yet `DeadLetterQueueFailedProduceRequestsPerSec` never even appeared for it, because validation ended before any write was attempted. The metric did become 1 when a write failed because of `max.message.bytes`. A failure metric that is 0 or absent does not mean all is well.

Instead, you can compare the number of rejections with the number of records written to the DLQ. Above, there were 12 rejections and 3 + 4 + 1 = 8 DLQ records. The difference of 4 matches the records that were missed: three from `billing-a` and the first rejection from `billing-m`. The rejection count is a broker-wide total, though, so it includes groups without a DLQ, and records that run out of deliveries are not counted as `Reject`. Those I returned with `--release` were counted under `Release`; according to the source, lock timeouts are not counted under any type. Such records can raise only the DLQ count and hide part of the gap. Treat it as a hint, not a precise alert.

## If you use Spring Kafka

I only read the documentation for this part and did not run it. According to the [Spring Kafka 4.2.1 documentation](https://docs.spring.io/spring-kafka/reference/kafka/kafka-queues.html), a share container sends `REJECT` by default when the listener throws an exception. It also says the share container has no dead-letter topic integration. Do not expect the error handling and retry setup from your regular listeners to carry over.

Because the broker writes to the DLQ, it should also handle a `REJECT` sent by Spring, but I have not tested that. If you adopt it, make a listener throw on purpose in a test environment and check that the record reaches the DLQ.

## Summary

To use a topic you created yourself as the DLQ, you need the following settings. Change the group and topic names, apply them, and run the check script.

```sh
BS=127.0.0.1:39092 GROUP=my-share-group DLQ=dlq.my-share-group
kafka-features.sh --bootstrap-server "$BS" describe | grep share.version # FinalizedVersionLevel must be 2 or higher
kafka-topics.sh --bootstrap-server "$BS" --create --topic "$DLQ" --config errors.deadletterqueue.group.enable=true
kafka-configs.sh --bootstrap-server "$BS" --alter --entity-type groups --entity-name "$GROUP" \
  --add-config "errors.deadletterqueue.topic.name=$DLQ,errors.deadletterqueue.copy.record.enable=true"
./check-dlq.sh "$BS" "$GROUP"
```

I tested a single broker only, so replication, permissions, and behavior during a broker failure are not covered. When you are done, stop the broker and delete the `share-dlq-lab` folder.

```sh
kill "$(cat broker.pid)"
```
