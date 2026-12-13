---
updatedAt: "2026-12-13T09:42:46Z"
description: "추적 이벤트를 전송한 뒤에도 소비자가 그 스키마를 받아 처리했는지 따로 확인해야 합니다."
---

추적 이벤트를 전송한 뒤에도 소비자가 그 스키마를 받아 처리했는지 따로 확인해야 합니다. 6월 22일 공개된 Alina Krasavina의 발표 대본에는 Delivery Hero가 코드 생성 모델로 SDK의 컴파일 오류를 드러내고 기기 큐에서 배치로 보냈다는 설명이 있습니다. 서로 다른 버전의 생산자와 소비자가 함께 돌아가는 경우를 판단하려면 이벤트 버전별 수신과 소비 기록이 필요합니다. [발표 대본과 영상](https://www.infoq.com/presentations/mobile-user-tracking-service/)

[날짜판 해당 항목](/ko/digest/2026-06-23/#3-presentation-challenging-google-analytics-building-a-scalable-cost-effective-user-tracking-service)

## 전송과 소비를 가르는 가상 이벤트

<figure><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 280 122" width="280" height="122" role="img" aria-label="가상 이벤트·스키마 버전 → 수신 여부 뒤 소비 버전 확인 → 버전별 수신·소비 건수" style="max-width:100%;height:auto;color:inherit"><title>가상 이벤트·스키마 버전 → 수신 여부 뒤 소비 버전 확인 → 버전별 수신·소비 건수</title><rect x="1" y="1" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="22" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">가상 이벤트·스키마 버전</text><path d="M140 33v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="45" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="66" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">수신 여부 뒤 소비 버전 확인</text><path d="M140 77v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="89" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="110" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">버전별 수신·소비 건수</text></svg><figcaption>수신하지 못한 행은 소비 건수에 포함하지 않습니다. 수신했어도 소비자가 버전을 지원해야 합니다.</figcaption></figure>

~~~python
events = [("a", 1, True), ("b", 2, True), ("c", 1, False)]
consumer_versions = {1}
received = consumed = 0

for event_id, version, delivered in events:
    if delivered:
        received += 1
    accepted = delivered and version in consumer_versions
    if accepted:
        consumed += 1
    print(f"{event_id}: received={delivered}, consumed={accepted}")

print(f"received={received}, consumed={consumed}")
~~~

표본을 `tracking-service-schemas-and-delivery.py`로 저장하고 `python3 tracking-service-schemas-and-delivery.py`로 실행합니다. Python 3.13에서 실행한 결과입니다.

~~~text
a: received=True, consumed=True
b: received=True, consumed=False
c: received=False, consumed=False
received=2, consumed=1
~~~

기기가 버전 2를 보내 수집 API가 수락했어도 버전 1만 읽는 소비자는 이벤트를 처리하지 못합니다. 이 예에서 수신은 2건, 소비는 1건입니다. 실제 이전에선 생산자·수집기·소비자가 같은 이벤트 ID를 사용해 지연·중복·실패를 구분할 수 있는지 확인하세요. 표본은 HTTP, 큐 재시도, 성능과 개인정보 처리를 재현하지 않습니다.
