---
{
  "language": "ko",
  "translationKey": "2026-12-26-kafka-static-membership",
  "routeSlug": "2026-12-26-kafka-static-membership",
  "title": "3초 만에 다시 띄운 Kafka 컨슈머가 45초 멈춘 이유: group.instance.id 실측",
  "description": "강제 종료한 Kafka 컨슈머를 3초 뒤 재시작하자 정상 컨슈머까지 약 40초 멈췄습니다. group.instance.id와 세션 타임아웃, 종료 방식을 바꿔 90회 재고, 고정 ID가 도움이 되는 경우와 오히려 늦어지는 경우를 정리했습니다.",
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
  "reviewScope": "macOS 27.2.1(Apple M2), Java 21.0.1, Kafka 4.4.0의 단일 KRaft 브로커에서 파티션 4개와 컨슈머 2개로 90회 실행했습니다. classic 프로토콜만 시험했으며, 새 consumer 프로토콜, 다중 브로커, 브로커·네트워크 장애, 부하 환경, CloseOptions.LEAVE_GROUP은 시험하지 않았습니다.",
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

Kafka 컨슈머 두 개 중 하나를 강제 종료하고 3초 뒤 같은 설정으로 다시 띄웠습니다. 멈춘 컨슈머의 파티션은 45초 동안 처리되지 않았고, **멀쩡하던 다른 컨슈머도 약 40초 멈췄습니다.** 두 컨슈머에 각각 고유한 `group.instance.id`를 고정하자 같은 상황에서 중단은 3.8초로 줄었고, 다른 컨슈머는 멈추지 않았습니다.

대신 고정 ID에는 비용이 있습니다. 돌아오지 않을 컨슈머라면 정상 종료했더라도 세션 타임아웃이 지나야 파티션이 넘어갑니다. 다음은 기본값인 `session.timeout.ms=45000`에서 5회씩 잰 중단 시간의 중앙값입니다.

| 상황 | ID 미설정 | 고유 ID 고정 |
| --- | --- | --- |
| 정상 종료, 3초 뒤 재시작 | **1.2초** (재할당 2회) | 3.7초 (재할당 없음) |
| 강제 종료, 3초 뒤 재시작 | 45.1초 (재할당 1회) | **3.8초** (재할당 없음) |
| 정상 종료, 미복귀 | **1.2초** | 46.8초 |
| 강제 종료, 미복귀 | 46.2초 | 46.1초 |

중단 시간은 멈춘 컨슈머가 맡던 파티션에서 메시지 처리 기록이 끊긴 가장 긴 간격입니다. 파티션과 컨슈머 그룹의 기본 개념은 [Kafka 이벤트 스트리밍 입문](/ko/posts/2026-10-31-kafka-event-streaming/)에서 다뤘습니다.

## 무엇이 중단 시간을 가르나

![컨슈머가 종료되면 LeaveGroup을 보냈는지에 따라 갈린다. 고정 ID 없이 정상 종료했다면 바로 재할당되어 0.1~2.7초 중단된다. 보내지 않았고 세션 만료 전에 새 프로세스가 참여하지 않으면 만료 후 재할당되어 타임아웃보다 0.2~3.0초 더 중단된다. 제때 참여했고 group.instance.id가 같으면 재할당 없이 같은 파티션을 유지하며 3.5~4.4초 중단된다. ID가 같지 않으면 이전 멤버가 만료될 때까지 기다리고, RangeAssignor에서는 다른 컨슈머도 함께 멈춘다.](/assets/img/architecture/2026-12-26-kafka-static-membership-ko.svg)

그림의 시간은 이 실험에서 나온 범위입니다. 갈림길은 세 개입니다.

1. **떠난다고 알렸는가.** ID가 없는 컨슈머는 `close()`에서 LeaveGroup을 보냅니다. 고정 ID가 있으면 기본 동작으로는 보내지 않습니다. 강제 종료(`SIGKILL`)에서는 어느 쪽도 보낼 기회가 없습니다.
2. **세션이 만료되기 전에 돌아왔는가.** 돌아오지 않으면 브로커는 만료 뒤에야 멤버를 제거합니다.
3. **브로커가 같은 멤버로 알아보는가.** ID가 같으면 이전 할당을 그대로 돌려줍니다. ID가 없으면 재시작한 프로세스는 새 멤버이고, 이미 죽은 이전 멤버도 그룹에 남아 있습니다.

첫 번째는 [4.4.0 클라이언트 소스](https://github.com/apache/kafka/blob/4.4.0/clients/src/main/java/org/apache/kafka/clients/consumer/internals/AbstractCoordinator.java#L1188-L1194)와 [CloseOptions 문서](https://kafka.apache.org/44/javadoc/org/apache/kafka/clients/consumer/CloseOptions.GroupMembershipOperation.html)에서, 세 번째는 [브로커 소스](https://github.com/apache/kafka/blob/4.4.0/group-coordinator/src/main/java/org/apache/kafka/coordinator/group/GroupMetadataManager.java#L8108-L8143)에서 확인했고, 실험 결과와도 맞았습니다.

## 실험 조건

2026년 12월 26일 한 대의 Mac에서 실행했습니다.

| 항목 | 값 |
| --- | --- |
| 환경 | macOS 27.2.1, Apple M2, 메모리 16GB, Java 21.0.1, Docker 미사용 |
| Kafka | 브로커와 클라이언트 모두 4.4.0, KRaft 브로커 1개 |
| 토픽과 그룹 | 시행마다 새로 생성, 파티션 4개, 컨슈머 프로세스 2개 |
| 프로토콜 | `group.protocol=classic` |
| 할당 전략 | `RangeAssignor` (따로 표시한 비교만 `CooperativeStickyAssignor`) |
| 세션 타임아웃 | 10초, 45초 (`heartbeat.interval.ms`는 모두 3초) |
| 생산 주기 | 파티션마다 100ms에 1건 |
| 커밋 | 자동 커밋을 끄고 `poll()` 묶음마다 `commitSync()` |
| 종료 | 정상은 `SIGTERM` 뒤 `close()`, 강제는 `SIGKILL` |
| 재시작 | 종료 신호 3초 뒤 새 JVM 실행 |

18개 조건을 5회씩, 모두 90회 순차 실행했습니다. 조건 순서는 회차마다 섞었고, 멈출 컨슈머는 번갈아 골랐습니다. 하트비트 주기의 특정 시점에 치우치지 않도록 종료 시점에도 0~3초의 무작위 대기를 넣었습니다. 각 시행은 타임아웃보다 10초 더 관찰했습니다.

시각은 같은 컴퓨터의 `System.currentTimeMillis()`로 기록했고, 0초는 종료 신호를 보내기 직전입니다. 시행 중 이 시계와 단조 시계(`System.nanoTime()`)의 차이는 최대 2ms 변했습니다. 생산 주기가 100ms이므로 그보다 작은 차이는 의미가 없습니다. 종료 전 4초 동안에도 처리 간격은 최대 0.38초까지 벌어졌습니다. 다른 프로그램이 함께 실행 중인 일반 데스크톱이었습니다.

## 재시작: ID가 없으면 종료 방식이 결과를 바꾼다

`RangeAssignor`의 결과입니다. 시간은 초 단위이고 `중앙값 [최소–최대]`입니다. 조건의 마지막 값은 세션 타임아웃입니다.

| 조건 | 재할당 | 멈춘 컨슈머의 파티션 중단 | 다른 컨슈머의 파티션 중단 |
| --- | --- | --- | --- |
| ID 없음, 정상, 10초 | 2회 | 1.1 [0.2–2.7] | 0.1 [0.1–0.4] |
| ID 없음, 정상, 45초 | 2회 | 1.2 [0.3–2.6] | 0.1 [0.1–0.2] |
| ID 없음, 강제, 10초 | 1회 | 10.0 [10.0–10.1] | **4.4 [3.7–5.4]** |
| ID 없음, 강제, 45초 | 1회 | 45.1 [45.0–45.2] | **40.3 [38.7–41.0]** |
| ID 고정, 정상, 10초 | 0회 | 3.6 [3.5–4.3] | 0.1 [0.1–0.2] |
| ID 고정, 정상, 45초 | 0회 | 3.7 [3.5–4.4] | 0.2 [0.1–0.3] |
| ID 고정, 강제, 10초 | 0회 | 3.7 [3.6–3.8] | 0.1 [0.1–0.1] |
| ID 고정, 강제, 45초 | 0회 | 3.8 [3.6–4.4] | 0.1 [0.1–0.2] |

종료 신호를 기준으로 한 새 할당 시각과 처리 재개 시각입니다. 단위는 초이고 최소–최대입니다.

| 조건 | 새 할당 시각 | 처리 재개 시각 |
| --- | --- | --- |
| ID 없음, 정상, 10초 | 0.24–2.66 | 0.25–2.76 |
| ID 없음, 정상, 45초 | 0.39–2.65 | 0.41–2.66 |
| ID 없음, 강제, 10초 | 9.93–10.00 | 9.94–10.03 |
| ID 없음, 강제, 45초 | 44.96–45.02 | 44.98–45.15 |
| ID 고정, 정상, 10초 | 3.55–4.32 | 3.57–4.35 |
| ID 고정, 정상, 45초 | 3.56–4.35 | 3.58–4.42 |
| ID 고정, 강제, 10초 | 3.56–3.71 | 3.59–3.74 |
| ID 고정, 강제, 45초 | 3.55–4.34 | 3.58–4.37 |

재할당은 그룹 generation이 올라간 횟수입니다. 정상 종료의 '2회'는 나갈 때와 돌아올 때 한 번씩이며, 새 할당 시각은 그중 첫 번째입니다. 고정 ID의 새 할당 시각은 재시작한 컨슈머가 이전과 같은 파티션을 돌려받은 때입니다.

고정 ID의 중단 3.5~4.4초는 대부분 일부러 비워 둔 3초이고, 나머지는 새 JVM이 뜨고 그룹에 참여하는 시간입니다. 재시작이 더 오래 걸리면 중단도 길어집니다. 반대로 ID 없이 정상 종료하면 다른 컨슈머가 곧바로 넘겨받으므로 중단은 더 짧았습니다. **고정 ID가 정상 재시작까지 빠르게 만든 것은 아닙니다.** 파티션이 옮겨 다니지 않게 했을 뿐입니다.

### 살아 있던 컨슈머가 멈춘 이유

ID 없이 강제 종료한 뒤 재시작한 시행 하나의 기록입니다. `c1`이 멈춘 컨슈머이고, `c1-2`는 재시작한 프로세스입니다. 첫 열은 종료 신호 기준 ms입니다.

```text
0      runner  signal    c1
3006   runner  restart   c1
3107   c1-2    started   pid 99416
6452   c2-1    revoked   gen 1  2 3
44965  c2-1    assigned  gen 2  0 1
44982  c1-2    assigned  gen 2  2 3
```

재시작한 `c1-2`가 새 멤버로 참여하자 재할당이 시작됩니다. `c2`는 다음 하트비트에서 이를 알고 자기 파티션 2, 3을 내려놓습니다. 그런데 브로커는 [모든 멤버가 다시 참여해야](https://github.com/apache/kafka/blob/4.4.0/group-coordinator/src/main/java/org/apache/kafka/coordinator/group/GroupMetadataManager.java#L7121-L7143) 이 단계를 끝냅니다. 이미 죽은 이전 `c1`은 참여할 수 없으므로, 세션이 만료되는 45초까지 모두 기다립니다. 빨리 재시작한 것이 오히려 정상 컨슈머를 멈춘 셈입니다. 돌아오지 않은 경우에는 다른 컨슈머가 멈추지 않았습니다.

이 조건의 10회 중 5회는 두 컨슈머의 파티션이 서로 바뀌기도 했습니다. 고정 ID로 같은 상황을 만들면 기록은 이렇게 끝납니다.

```text
0      runner  signal    c1
3010   runner  restart   c1
3116   c1-2    started   pid 16733
3736   c1-2    assigned  gen 1  0 1
```

generation은 1 그대로이고, `c2`에는 아무 일도 일어나지 않습니다.

### 협력형 할당은 처리를 이어 가지만 커밋은 실패했다

ID 없이 강제 종료 후 재시작하는 조건만 `CooperativeStickyAssignor`로 다시 5회씩 쟀습니다.

| 타임아웃 | 멈춘 컨슈머의 파티션 중단 | 다른 컨슈머의 파티션 중단 | 다른 컨슈머의 커밋 실패 |
| --- | --- | --- | --- |
| 10 | 10.1 [10.0–10.1] | 0.1 [0.1–0.1] | 시행마다 35–55회 |
| 45 | 45.1 [45.1–45.1] | 0.1 [0.1–0.2] | 시행마다 386–412회 |

다른 컨슈머는 계속 처리했습니다. 하지만 만료를 기다리는 동안 `commitSync()`는 `RebalanceInProgressException`으로 계속 실패했습니다. 이 실험에서는 재할당 뒤 커밋이 다시 성공했고 중복 처리도 없었습니다. 그 사이 다른 컨슈머까지 죽으면 커밋하지 못한 구간을 다시 읽을 수 있지만, 그 경우는 시험하지 않았습니다. 처리 로직은 [같은 이벤트를 두 번 받아도 안전하게](/ko/posts/2026-12-19-kafka-idempotent-consumer/) 만들어 두는 편이 좋습니다.

## 미복귀: 고정 ID는 정상 종료도 늦게 알린다

컨슈머를 다시 띄우지 않은 결과입니다. 모든 시행에서 재할당은 1회였고, 남은 컨슈머가 파티션 4개를 모두 맡았습니다. 남은 컨슈머가 원래 맡던 파티션의 중단은 최대 0.33초였습니다.

| 조건 | 멈춘 컨슈머의 파티션 중단 | 새 할당 시각 | 처리 재개 시각 |
| --- | --- | --- | --- |
| ID 없음, 정상, 10초 | 1.9 [0.8–2.6] | 0.72–2.58 | 0.74–2.65 |
| ID 없음, 정상, 45초 | 1.2 [0.1–2.0] | 0.05–1.97 | 0.13–2.06 |
| ID 없음, 강제, 10초 | 11.1 [10.2–13.0] | 10.13–13.01 | 10.14–13.02 |
| ID 없음, 강제, 45초 | 46.2 [45.3–47.5] | 45.19–47.41 | 45.24–47.47 |
| ID 고정, 정상, 10초 | **11.5 [10.2–12.3]** | 10.23–12.29 | 10.24–12.38 |
| ID 고정, 정상, 45초 | **46.8 [45.9–47.9]** | 45.83–47.89 | 45.86–47.98 |
| ID 고정, 강제, 10초 | 12.2 [10.2–13.0] | 10.10–12.90 | 10.14–12.92 |
| ID 고정, 강제, 45초 | 46.1 [45.4–48.0] | 45.30–47.89 | 45.39–47.93 |

실제 장애로 돌아오지 못할 때 고정 ID는 도움이 되지 않았습니다. 중단 시간은 타임아웃이 정했습니다. 타임아웃을 넘긴 0.2~3.0초는 남은 컨슈머가 다음 하트비트(3초 간격)에서 재할당을 알아채기까지의 시간으로 설명됩니다.

주의할 것은 **고정 ID와 정상 종료의 조합**입니다. 컨슈머 수를 영구히 줄일 때도 파티션이 타임아웃 동안 방치됩니다. 4.4 문서에 따르면 이럴 때 `consumer.close(CloseOptions.groupMembershipOperation(CloseOptions.GroupMembershipOperation.LEAVE_GROUP))`로 떠난다고 알릴 수 있습니다. 이 방법은 실행해 보지 않았습니다.

### 만료 시계는 커밋에도 다시 시작한다

강제 종료 뒤 세션 만료를 기다린 시행에서 새 할당은 빨라야 타임아웃 0.09초 전에 이뤄졌습니다. 하트비트가 3초 간격이니 최대 3초쯤 일찍 만료될 것 같지만 그렇지 않았습니다. classic 그룹에서는 [오프셋 커밋도 세션을 연장](https://github.com/apache/kafka/blob/4.4.0/group-coordinator/src/main/java/org/apache/kafka/coordinator/group/OffsetMetadataManager.java#L489-L497)하는데, 이 실험은 약 0.1초마다 커밋했기 때문으로 보입니다. 커밋이 드문 컨슈머라면 만료가 더 일찍 올 수 있습니다. 그 조건은 재지 않았습니다.

## 어떻게 설정할까

이 결과를 적용할 때의 판단 기준입니다.

- **재시작이 잦고 짧다면 고정 ID를 씁니다.** 세션 타임아웃은 종료부터 다시 참여할 때까지의 실제 시간보다 넉넉해야 합니다. 이를 넘기면 미복귀와 똑같이 처리됩니다.
- **ID는 그룹 안에서 고유하고 재시작 후에도 같아야 합니다.** [공식 문서](https://kafka.apache.org/44/configuration/consumer-configs/)는 같은 ID를 한 번에 한 인스턴스만 쓰도록 요구합니다. 시작할 때마다 무작위로 만들면 효과가 없습니다.
- **타임아웃은 장애 때 견딜 수 있는 중단 시간이기도 합니다.** 길게 잡으면 느린 재시작을 흡수하지만, 진짜 장애도 그만큼 늦게 넘어갑니다.
- **ID를 고정할 수 없다면 정상 종료를 보장하세요.** `SIGTERM`을 받아 `close()`까지 끝내야 합니다. 종료 유예 시간이 짧아 강제 종료되면 45초짜리 조건이 됩니다.

## 직접 재현하기

JDK 17 이상, Bash, Python 3이 필요하고 약 135MB를 내려받습니다. 위 결과는 Java 21.0.1에서만 확인했습니다.

```sh
mkdir kafka-restart-lab && cd kafka-restart-lab
F=kafka_2.13-4.4.0.tgz
curl -O "https://downloads.apache.org/kafka/4.4.0/$F" -O "https://downloads.apache.org/kafka/4.4.0/$F.sha512"
[ "$(shasum -a 512 $F | cut -d' ' -f1)" = "$(sed 's/^[^:]*://' $F.sha512 | tr -d ' \n' | tr A-F a-f)" ] && echo "checksum OK"
mkdir kafka && tar xzf "$F" -C kafka --strip-components 1
```

아래 파일 세 개를 같은 폴더에 만듭니다. `broker.sh`는 `127.0.0.1:41092`에 일회용 브로커를 띄웁니다.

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

`RestartLab.java`는 생산자와 두 컨슈머 프로세스를 실행하고, 하나를 멈춘 뒤 모든 이벤트를 기록합니다.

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

`analyze.py`는 기록을 합쳐 표를 만듭니다.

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

가장 차이가 큰 두 조건을 한 번씩 실행합니다. 약 2분 30초 걸립니다.

```sh
chmod +x broker.sh && ./broker.sh
javac -proc:none -cp "kafka/libs/*" RestartLab.java
java -cp ".:kafka/libs/*" RestartLab run 127.0.0.1:41092 results 1 1 dynamic-45-kill-restart static-45-kill-restart
python3 analyze.py results
```

다음은 이 명령을 실제로 실행한 출력입니다. `moved`는 멈춘 컨슈머의 파티션을 다른 컨슈머가 처리한 시행 수이며, ID가 없는 조건에서는 실행마다 달라질 수 있습니다.

```text
longest pause in seconds, median [min-max]
condition                            n rebalances moved  stopped consumer    other consumer
dynamic-45-kill-restart              1 1          1/1    45.0 [45.0-45.0]    40.6 [40.6-40.6]
static-45-kill-restart               1 0          0/1    3.6 [3.6-3.6]       0.1 [0.1-0.1]
```

전체 90회는 조건을 모두 넘기면 됩니다. 약 80분 걸렸습니다.

```sh
CASES=$(for id in dynamic static; do for s in 10 45; do for stop in term kill; do for after in restart gone; do
  echo "$id-$s-$stop-$after"; done; done; done; done)
java -cp ".:kafka/libs/*" RestartLab run 127.0.0.1:41092 results 1 5 $(echo $CASES) \
  dynamic-10-kill-restart-cooperative dynamic-45-kill-restart-cooperative
python3 analyze.py results
```

`results/`의 `trials.csv`에는 시행별 재할당 여부와 시각, 중단과 재개 시각이, `gaps.csv`에는 0.5초 이상의 모든 중단이, `events.csv`에는 할당과 종료 기록이 남습니다. 이 글의 수치에 쓴 [원자료](https://github.com/youdozi/youdozi.github.io/tree/main/.pipeline/content-reviews/2026-12-26-kafka-static-membership)도 공개합니다. 끝나면 브로커를 끄고 폴더를 지웁니다.

```sh
kill "$(cat broker/pid)"
```

## 이 결과가 말하지 않는 것

브로커 한 개, 컨슈머 두 개, 처리 부하가 거의 없는 환경에서 조건마다 5회 잰 결과입니다. 범위는 관찰한 최소와 최대일 뿐 보장값이 아닙니다. 다음은 시험하지 않았습니다.

- `group.protocol=consumer`(새 프로토콜). 세션 타임아웃을 브로커가 정하므로 이 결과를 옮겨 적용할 수 없습니다.
- 브로커 장애, 네트워크 단절, 여러 브로커, 컨슈머가 많은 그룹
- 세션 타임아웃보다 오래 걸리는 재시작, 같은 ID의 동시 실행, 전체 컨슈머의 순차 배포
- 처리 시간이 긴 메시지, 자동 커밋, Spring Kafka와 Kafka Streams

모든 시행에서 빠지거나 두 번 처리된 메시지는 없었습니다. 매 묶음을 바로 커밋한 짧은 처리의 결과이므로, 강제 종료에도 중복이 없다는 뜻은 아닙니다.
