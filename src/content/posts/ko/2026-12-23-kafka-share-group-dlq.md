---
{
  "language": "ko",
  "translationKey": "2026-12-23-kafka-share-group-dlq",
  "routeSlug": "2026-12-23-kafka-share-group-dlq",
  "title": "Kafka 4.4 DLQ를 켰는데 실패 메시지가 보관되지 않았다: 토픽 설정 하나의 차이",
  "description": "Kafka 4.4.0 share group의 DLQ 토픽에 필수 설정이 빠지면 거부한 메시지가 DLQ에 남지 않고 처리 완료로 기록됩니다. 세 가지 설정을 비교하고, 원본을 찾아 복구하는 방법과 운영 전 점검 스크립트를 제공합니다.",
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
  "updatedAt": "2026-12-23T18:06:00+09:00",
  "reviewedAt": "2026-12-23",
  "reviewStatus": "source-audited",
  "reviewScope": "macOS 27.2.1(Apple M2), Java 21.0.1, Kafka 4.4.0(Scala 2.13)의 단일 KRaft 브로커에서 실행했습니다. 다중 브로커, 인증·권한, 부하 환경과 Spring Kafka는 시험하지 않았습니다.",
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

Kafka 4.4의 share group에 DLQ 토픽을 지정했는데, 거부한 메시지 3건이 DLQ에 한 건도 들어오지 않았습니다. DLQ 토픽에 `errors.deadletterqueue.group.enable=true`를 빠뜨렸기 때문입니다. 설정 명령은 모두 성공했고, 그룹의 `LAG`도 0이었습니다. 남은 단서는 브로커의 ERROR 로그였습니다.

메시지 자체가 사라진 것은 아닙니다. 원본은 보존 기간 동안 원래 토픽에 남아 있습니다. 다만 그 그룹에서는 처리가 끝난 것으로 기록되므로, 설정을 고쳐도 저절로 다시 전달되지 않습니다. 이 글에서는 증상을 재현하고, 원본을 찾아 복구한 뒤, 운영 전에 돌릴 점검 스크립트까지 만듭니다.

결과는 2026년 12월 23일 macOS 27.2.1(Apple M2), Java 21.0.1, Kafka 4.4.0의 단일 브로커에서 직접 실행한 것입니다. 문서나 소스로만 확인한 내용은 따로 밝혔습니다.

## 어떤 DLQ 이야기인가

share group은 여러 컨슈머가 같은 파티션의 메시지를 나눠 처리하고, 메시지마다 결과를 알리는 그룹입니다. 처리에 성공하면 `ACCEPT`, 다시 받으려면 `RELEASE`, 포기하려면 `REJECT`를 보냅니다. 파티션을 컨슈머 하나에 배정하는 일반 consumer group은 [Kafka 이벤트 스트리밍 글](/ko/posts/2026-10-31-kafka-event-streaming/)에서 다뤘습니다.

여기서 다루는 것은 [KIP-1191](https://cwiki.apache.org/confluence/x/fApJFg)로 4.4.0에 추가된 **share group용 DLQ**입니다. 컨슈머가 아니라 브로커가 실패한 메시지의 정보를 DLQ 토픽에 씁니다. 일반 consumer group에는 적용되지 않습니다. Kafka Connect에도 `errors.deadletterqueue.topic.name`이라는 같은 이름의 설정이 있지만 별개의 기능입니다.

![메시지를 REJECT하거나 전달 횟수가 한도에 이르면 브로커가 순서대로 확인한다. share.version이 2 이상이고 그룹에 DLQ 토픽 이름이 있는지 보고, 아니면 ERROR 로그 없이 끝난다. DLQ 토픽 설정이 올바른지 보고, 아니면 ERROR 로그만 남고 실패 지표는 없다. DLQ 토픽에 쓰고, 실패하면 ERROR 로그와 실패 지표가 남는다. 성공하면 DLQ에 레코드가 1건 생긴다. 네 경우 모두 ARCHIVED가 되어 그 그룹에 다시 전달되지 않으며, 원본은 보존 기간 동안 토픽에 남는다.](/assets/img/architecture/2026-12-23-kafka-share-group-dlq-ko.svg)

그림에서 DLQ 토픽 자동 생성은 생략했으며, 뒤에서 따로 다룹니다. 어느 길로 가든 마지막 상태는 `ARCHIVED`입니다. [4.4.0 소스](https://github.com/apache/kafka/blob/4.4.0/core/src/main/java/kafka/server/share/SharePartition.java#L3403-L3420)에는 DLQ 쓰기에 실패해도 처리가 멈추지 않도록 `ARCHIVED`로 넘긴다는 주석이 있습니다. 버그가 아니라 의도한 동작입니다.

## 실습 브로커 준비

JDK 17 이상과 Bash가 필요합니다. 약 135MB를 내려받습니다.

```sh
mkdir share-dlq-lab && cd share-dlq-lab
F=kafka_2.13-4.4.0.tgz
curl -O "https://downloads.apache.org/kafka/4.4.0/$F" -O "https://downloads.apache.org/kafka/4.4.0/$F.sha512"
[ "$(shasum -a 512 $F | cut -d' ' -f1)" = "$(sed 's/^[^:]*://' $F.sha512 | tr -d ' \n' | tr A-F a-f)" ] && echo "checksum OK"
mkdir kafka && tar xzf "$F" -C kafka --strip-components 1
export PATH="$PWD/kafka/bin:$PATH" LOG_DIR="$PWD/logs"
```

`checksum OK`가 나오면 아래 파일을 같은 폴더에 만듭니다. 브로커 주소는 `127.0.0.1:39092`입니다.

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

**JMX 설정은 이 일회용 실습에만 쓰세요.** 인증과 TLS를 껐으므로 운영 환경에 옮기면 안 됩니다. [JDK 문서](https://docs.oracle.com/en/java/javase/21/management/monitoring-and-management-using-jmx-technology.html)도 이런 설정이 안전하지 않다고 경고합니다. 또 39094번을 `127.0.0.1`에만 열어도 JVM이 로컬 관리용으로 임의의 포트 하나를 더 열고, 이 포트는 모든 네트워크 인터페이스에서 대기합니다. [JDK 21 소스](https://github.com/openjdk/jdk21u/blob/jdk-21.0.1-ga/src/jdk.management.agent/share/classes/sun/management/jmxremote/LocalRMIServerSocketFactory.java)에는 다른 컴퓨터에서 온 연결을 끊는 코드가 있지만, 실제로 다른 컴퓨터에서 시험하지는 않았습니다. 신뢰할 수 있는 네트워크에서만 실행하고, 지표를 확인했으면 브로커를 종료하세요.

지표를 볼 필요가 없다면 `start.sh`의 `export KAFKA_JMX_OPTS=...` 전체를 `export KAFKA_JMX_OPTS=" "`로 바꾸세요. 따옴표 안의 공백이 필요합니다. 줄을 지우거나 빈 값으로 두면 Kafka가 기본 JMX 옵션을 넣어 임의의 포트가 다시 열립니다. 이렇게 바꾸면 JMX 포트가 열리지 않았고, 지표를 읽는 명령을 뺀 나머지 실습은 그대로 동작했습니다.

측정 6회차. 지표를 확인했으면 브로커를 종료하고 수신 주소는 `127.0.0.1`로 유지하세요. 다른 옵션은 [Kafka 문서](https://kafka.apache.org/44/operations/basic-kafka-operations/)에 있습니다. 위 설정은 포트에 접근할 수 있는 모든 클라이언트에 대해 인증과 TLS를 끄므로 신뢰하는 네트워크에서만 실습하세요.

```sh
chmod +x start.sh && ./start.sh
```

마지막 줄의 `FinalizedVersionLevel`이 2여야 합니다. 새로 포맷한 4.4.0에서는 2였습니다.

## 세 가지 설정 비교하기

`lab.sh`는 메시지 3건을 보내 모두 거부한 뒤 그룹, 원본 토픽, DLQ 토픽을 차례로 보여줍니다. Java 코드 없이 `kafka-console-share-consumer.sh`의 `--reject`를 씁니다.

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

`a`의 실제 출력에서 토픽 생성 부분을 뺀 것입니다.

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

브로커 로그에는 다음 두 줄과 스택 트레이스가 남았습니다.

```text
[2026-12-23 16:59:56,811] ERROR Failed to write to DLQ, proceeding to ARCHIVED regardless. (kafka.server.share.SharePartition)
org.apache.kafka.common.config.ConfigException: DLQ is not enabled on configured DLQ topic for share group: billing-a, topic: dlq.orders-a.
```

세 경우를 비교하면 이렇습니다.

| | a. 토픽 설정 누락 | b. 올바른 설정 | c. 원문 복사까지 |
| --- | --- | --- | --- |
| DLQ 레코드 | **0건** | 3건 | 3건 |
| DLQ의 키와 값 | 없음 | **`null`** | 원본과 같음 |
| 브로커 ERROR 로그 | 있음 | 없음 | 없음 |
| 그룹의 `LAG` | 0 | 0 | 0 |
| 같은 그룹에 재전달 | 0건 | 0건 | 0건 |
| 원본 토픽 | 3건 그대로 | 3건 그대로 | 3건 그대로 |

그룹 상태만으로는 a와 b를 구별할 수 없습니다.

b에서도 놓치기 쉬운 점이 있습니다. 기본값에서는 **메시지 내용이 DLQ에 들어가지 않습니다.** 다음은 b와 c의 첫 레코드입니다. 맨 뒤가 키와 값입니다.

```text
Offset:0	__dlq.errors.topic:orders-b,__dlq.errors.partition:0,__dlq.errors.offset:0,__dlq.errors.group:billing-b,__dlq.errors.delivery.count:1,__dlq.errors.message:Offset rejected by client.	null	null

Offset:0	__dlq.errors.topic:orders-c,__dlq.errors.partition:0,__dlq.errors.offset:0,__dlq.errors.group:billing-c,__dlq.errors.delivery.count:1,__dlq.errors.message:Offset rejected by client.	k1	order-1
```

헤더의 토픽, 파티션, 오프셋으로 원본을 찾을 수는 있지만, 원본 토픽의 보존 기간이 지나면 내용을 되찾을 수 없습니다. 내용까지 보관하려면 그룹에 `errors.deadletterqueue.copy.record.enable=true`를 설정합니다. 이때는 DLQ의 접근 권한과 보존 기간도 원본 수준으로 맞춰야 합니다.

이 설정을 켜도 4.4.0에서는 **원본 헤더가 복사되지 않습니다.** `trace:abc` 헤더를 붙여 보내 보니 DLQ에는 `__dlq.errors.*` 헤더만 있었습니다. 원본 헤더를 보존하는 [변경](https://github.com/apache/kafka/pull/23659)은 2026년 10월 22일 개발 브랜치에 병합됐고 4.4.0에는 들어 있지 않습니다. 추적 ID를 헤더에 넣는다면 알아둘 차이입니다.

## 명시적 거부와 전달 횟수 초과는 같은 길을 탄다

거부하지 않고 `--release`로 계속 돌려보내도 기본 한도인 5번째 전달 뒤에 같은 일이 생깁니다. 설정이 맞는 그룹에서는 DLQ에 1건이 들어왔고, 토픽 설정이 빠진 그룹에서는 0건이었으며 ERROR 로그도 같았습니다. DLQ 헤더로 원인을 구별할 수 있습니다.

| 원인 | `__dlq.errors.delivery.count` | `__dlq.errors.message` |
| --- | --- | --- |
| `REJECT` | 1 | `Offset rejected by client.` |
| 5번 `RELEASE` | 5 | `Offset delivery count exceeded the threshold.` |

`REJECT`의 전달 횟수는 첫 전달에서 거부했기 때문에 1입니다.

## 보관되지 않은 메시지 복구하기

이번에는 6건 중 하나만 거부합니다. DLQ 토픽 설정은 일부러 빠뜨립니다.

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

오프셋 2의 `order-3`만 거부됐고, DLQ에는 아무것도 없습니다. 먼저 토픽 설정을 고칩니다.

```sh
kafka-configs.sh --bootstrap-server 127.0.0.1:39092 --alter --entity-type topics --entity-name dlq.orders-m \
  --add-config errors.deadletterqueue.group.enable=true
kafka-console-share-consumer.sh --bootstrap-server 127.0.0.1:39092 --topic orders-m --group billing-m \
  --timeout-ms 8000 2>&1 | grep Processed
```

```text
Processed a total of 0 messages
```

앞으로의 실패는 DLQ로 가지만, 이미 `ARCHIVED`가 된 메시지는 오지 않습니다. 원본을 직접 찾아야 합니다.

### 1. 오프셋 찾기

토픽 설정이 빠졌을 때의 ERROR 로그에는 그룹과 DLQ 토픽만 나오고 **원본 토픽과 오프셋은 없습니다.** 애플리케이션이 거부할 때 토픽, 파티션, 오프셋을 로그로 남겼다면 그것이 가장 확실합니다. 없다면 브로커의 내부 상태 토픽에서 단서를 찾을 수 있습니다.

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

`deliveryState`는 2가 처리 완료, 3이 `ARCHIVING`, 4가 `ARCHIVED`입니다. 오프셋 2만 4가 됐습니다. 단, 4에는 DLQ에 정상 보관된 메시지도 포함됩니다. 이 토픽은 내부용이라 형식이 바뀔 수 있고 오래된 기록은 정리되므로, 운영 절차로 의존하지는 마세요. 0은 다시 전달할 수 있는 상태입니다. 위 명령은 토픽과 파티션을 출력에서 뺐으므로, 여러 파티션을 읽는 그룹이라면 마지막 `grep`을 빼고 확인하세요.

### 2-A. 그 메시지만 재처리하기

오프셋을 알면 원본을 읽어 재처리용 토픽으로 옮깁니다. 다른 메시지는 다시 처리되지 않습니다.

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

콘솔 도구를 쓴 예이므로 키와 값이 문자열이고 탭이나 줄바꿈이 없으며 `null`도 아닐 때만 쓸 수 있습니다. 헤더와 원래 타임스탬프도 옮겨지지 않습니다.

### 2-B. 그룹의 위치를 되돌리기

대상이 많다면 그룹을 되돌릴 수도 있습니다. 그룹의 컨슈머를 모두 멈춘 뒤 실행합니다. 하나라도 살아 있으면 `Share group 'billing-m' is not empty.`라며 거부됩니다.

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

`orders-m:0`의 0은 파티션 번호입니다. 번호를 빼면 토픽의 모든 파티션이 대상이 됩니다. 운영 토픽에서는 `--execute` 대신 `--dry-run`으로 먼저 확인하세요.

`LAG`가 4입니다. 거부한 오프셋 2뿐 아니라 **이미 성공한 3, 4, 5도 다시 전달됩니다.** 다시 소비하면서 첫 메시지만 거부해 봅니다. 마지막 명령은 DLQ 토픽의 끝 오프셋을 보여줍니다.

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

네 건이 모두 다시 왔고, 이번에는 거부한 메시지가 DLQ에 1건 들어왔습니다. 이 방법은 컨슈머가 [같은 이벤트를 두 번 받아도 안전할 때](/ko/posts/2026-12-19-kafka-idempotent-consumer/)만 쓰세요.

새 share group으로 읽는 방법도 있습니다. `a`의 원본 3건은 새 그룹에서 모두 읽혔습니다. 다만 새 그룹은 기본적으로 최신 위치에서 시작하므로 `share.auto.offset.reset=earliest`를 먼저 설정해야 합니다. 설정하지 않은 그룹은 기존 메시지를 0건 받았습니다.

## 비슷한 결과를 내는 다른 실수

모두 `REJECT` 한 번으로 시험했고, 어느 경우에도 DLQ에는 메시지가 없었습니다.

| 상황 | 브로커의 ERROR 로그 |
| --- | --- |
| 토픽 이름이 `dlq.`로 시작하지 않음 | `does not comply with the DLQ topic prefix` |
| DLQ 토픽이 없고 DLQ 자동 생성도 꺼짐(기본값) | `does not exist and auto create is disabled` |
| 자동 생성을 켰지만, 설정이 빠진 토픽이 이미 있음 | `DLQ is not enabled on configured DLQ topic` |
| DLQ 토픽의 `max.message.bytes`가 너무 작음(100으로 시험) | `RecordTooLargeException` |
| 그룹에 DLQ 토픽 이름이 없음 | **없음** |
| `share.version`이 1 | **없음** |

세 가지는 특히 조심해야 합니다.

- **자동 생성이 기존 토픽을 고쳐 주지는 않습니다.** `errors.deadletterqueue.auto.create.topics.enable=true`를 켜고 토픽이 없을 때는 필요한 설정까지 붙은 토픽이 생겼고 메시지도 들어왔습니다. 하지만 토픽이 만들어지기 전에 콘솔 컨슈머로 DLQ를 열어 보면, 별개 기능인 `auto.create.topics.enable`(기본값 켜짐) 때문에 설정 없는 토픽이 먼저 생깁니다. 이 상태에서는 DLQ 자동 생성을 켜도 0건이었습니다.
- **그룹 이름의 오타는 조용합니다.** 아직 없는 그룹에도 설정 명령이 성공합니다. 오타가 난 이름에 설정하면 실제 그룹에는 DLQ가 없는 셈이고, ERROR 로그도 없습니다.
- **브로커만 4.4로 올려서는 부족할 수 있습니다.** `share.version`을 1로 낮춘 브로커에서는 다른 설정이 모두 맞아도 DLQ가 0건이었고 로그도 없었습니다. [업그레이드 문서](https://kafka.apache.org/44/getting-started/upgrade/)는 이 값이 2여야 한다고 설명합니다.

## 운영 전에 점검하기

`check-dlq.sh`는 설정을 확인한 다음, 실제 그룹으로 시험 메시지 하나를 거부해 DLQ에 도착하는지 봅니다.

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

설정만 읽어서는 충분하지 않습니다. `max.message.bytes`를 100으로 줄인 토픽은 설정 확인을 모두 통과했지만, 시험 메시지가 도착하지 않아 `NOT READY`가 됐습니다.

실행하기 전에 알아둘 점입니다.

- DLQ에 시험 레코드가 1건 남습니다. DLQ를 읽는 프로그램이 `dlq-probe-`로 시작하는 원본 토픽을 건너뛰게 하세요.
- 임시 토픽을 만들었다 지우고, 실제 그룹에 컨슈머 하나가 잠시 들어갑니다. 다른 토픽을 소비하던 같은 그룹의 컨슈머가 있어도 통과했지만, 부하가 있는 환경에서는 시험하지 않았습니다.
- 인증이 필요한 클러스터에서는 명령마다 접속 설정을 추가해야 합니다. 브로커 설정은 한 대만 확인합니다.

## 무엇을 감시할까

**ERROR 로그의 `Failed to write to DLQ`가 가장 직접적인 신호입니다.** 위 표에서 ERROR 로그가 있는 경우에는 모두 이 문구가 남았습니다.

지표는 주의해서 읽어야 합니다. JMX로 읽은 결과입니다.

```sh
kafka-jmx.sh --jmx-url service:jmx:rmi:///jndi/rmi://127.0.0.1:39094/jmxrmi \
  --object-name 'kafka.server:type=ShareGroupMetrics,*' --attributes Count --one-time --report-format properties 2>/dev/null |
  grep -E 'DeadLetterQueue|ackType=Reject'
```

`mixed.sh`와 복구 절차, 점검 스크립트까지 마친 뒤의 값에서 일부를 옮겼습니다.

```text
kafka.server:type=ShareGroupMetrics,name=DeadLetterQueueRecordCount,group=billing-b:Count=3
kafka.server:type=ShareGroupMetrics,name=DeadLetterQueueRecordCount,group=billing-c:Count=4
kafka.server:type=ShareGroupMetrics,name=DeadLetterQueueRecordCount,group=billing-m:Count=1
kafka.server:type=ShareGroupMetrics,name=RecordAcknowledgementsPerSec,ackType=Reject:Count=12
```

이름과 달리 **실패 지표가 토픽 설정 누락을 잡지 못합니다.** `billing-a`는 3건을 놓쳤지만 `DeadLetterQueueFailedProduceRequestsPerSec`가 아예 생기지 않았습니다. 쓰기를 시도하기 전에 검증에서 끝났기 때문입니다. 이 지표는 `max.message.bytes` 때문에 쓰기가 실패했을 때는 1이 됐습니다. 실패 지표가 0이거나 없다고 안심하면 안 됩니다.

대신 거부한 수와 DLQ에 쓴 수를 비교할 수 있습니다. 위에서는 거부가 12건, DLQ 기록이 3+4+1=8건이고, 차이 4건이 놓친 메시지(`billing-a`의 3건과 `billing-m`의 첫 거부 1건)와 맞습니다. 다만 거부 수는 브로커 전체의 합계라 DLQ를 쓰지 않는 그룹도 포함하고, 전달 횟수 초과는 `Reject`에 들어가지 않습니다. `--release`로 돌려보낸 메시지는 `Release`로 집계됐고, 소스를 보면 잠금 시간이 만료된 경우는 어느 쪽에도 집계되지 않습니다. 이런 메시지가 DLQ 기록 수만 늘리면 차이가 가려질 수 있습니다. 정확한 경보보다는 이상 징후로 보세요.

## Spring Kafka를 쓴다면

이 부분은 문서만 확인했고 실행하지 않았습니다. [Spring Kafka 4.2.1 문서](https://docs.spring.io/spring-kafka/reference/kafka/kafka-queues.html)에 따르면 share 컨테이너는 리스너에서 예외가 나면 기본적으로 `REJECT`를 보냅니다. 또 share 컨테이너에는 dead-letter 토픽 연동이 없다고 적혀 있습니다. 일반 리스너에서 쓰던 오류 처리와 재시도 구성을 그대로 기대하면 안 됩니다.

DLQ 기록은 브로커가 하므로 Spring이 보낸 `REJECT`에도 적용될 것으로 보이지만, 시험하지는 않았습니다. 도입한다면 테스트 환경에서 리스너가 일부러 예외를 던지게 하고 DLQ에 도착하는지 확인하세요.

## 정리

직접 만든 토픽을 DLQ로 쓴다면 필요한 설정은 다음과 같습니다. 그룹과 토픽 이름만 바꾸고, 적용한 뒤 점검 스크립트를 돌리세요.

```sh
BS=127.0.0.1:39092 GROUP=my-share-group DLQ=dlq.my-share-group
kafka-features.sh --bootstrap-server "$BS" describe | grep share.version # FinalizedVersionLevel must be 2 or higher
kafka-topics.sh --bootstrap-server "$BS" --create --topic "$DLQ" --config errors.deadletterqueue.group.enable=true
kafka-configs.sh --bootstrap-server "$BS" --alter --entity-type groups --entity-name "$GROUP" \
  --add-config "errors.deadletterqueue.topic.name=$DLQ,errors.deadletterqueue.copy.record.enable=true"
./check-dlq.sh "$BS" "$GROUP"
```

단일 브로커에서만 시험했으므로 복제, 권한, 브로커 장애 때의 동작은 확인하지 않았습니다. 실습을 마쳤다면 브로커를 끄고 `share-dlq-lab` 폴더를 지웁니다.

```sh
kill "$(cat broker.pid)"
```
