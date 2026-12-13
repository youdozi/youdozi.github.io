---
updatedAt: "2026-12-13T09:36:40Z"
description: "검사 큐의 배치 크기를 정할 때는 평소 처리량과 장애 뒤 다시 실행할 작업 수를 함께 봅니다."
---

검사 큐의 배치 크기를 정할 때는 평소 처리량과 장애 뒤 다시 실행할 작업 수를 함께 봅니다. 배치 끝에서만 완료 위치를 저장하는 큐라면, 같은 시점에 중단돼도 큰 배치에 더 많은 완료 작업이 남을 수 있습니다.

Cloudflare는 6월 12일 Kafka 검사기의 병렬 배치와 빠른·느린 처리 경로, Postgres 쓰기 개선을 함께 설명했습니다. 계정·영역 수와 목표 스캔 주기에 맞춰 예약 처리율도 30분마다 다시 계산했습니다. 검사기당 처리량의 7일 이동평균은 10배 넘게 늘었고, 예약이 몰리는 시간에는 초당 120건 이상을 유지했다고 보고했습니다. 여러 변경을 묶은 운영 결과라 배치 크기 하나의 효과로 볼 근거는 없습니다. [6월 12일 Cloudflare 운영 기록](https://blog.cloudflare.com/scaling-security-scans/) · [6월 13일 날짜판의 해당 항목](/ko/digest/2026-06-13/#3-scaling-security-insights-how-we-achieved-a-10x-increase-in-global-scanning-capacity)

## 일곱 번째 작업을 마친 직후 큐가 멈추면

<figure><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 280 122" width="280" height="122" role="img" aria-label="전체 건수·중단 위치·배치 크기 → 마지막 완료 배치 계산 → 재처리와 첫 처리 건수" style="max-width:100%;height:auto;color:inherit"><title>전체 건수·중단 위치·배치 크기 → 마지막 완료 배치 계산 → 재처리와 첫 처리 건수</title><rect x="1" y="1" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="22" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">전체 건수·중단 위치·배치 크기</text><path d="M140 33v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="45" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="66" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">마지막 완료 배치 계산</text><path d="M140 77v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="89" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="110" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">재처리와 첫 처리 건수</text></svg><figcaption>중단 지점에서 마지막 완료 배치까지 돌아가 재처리 건수를 구합니다.</figcaption></figure>

가상 큐는 순서대로 12건을 처리하며 배치 전체가 끝날 때만 완료 위치를 확정합니다. 7건 처리 직후 중단을 가정하면 크기 2에서는 1건, 크기 4에서는 3건, 크기 8에서는 7건을 다시 처리합니다. 남은 5건은 어느 경우든 처음 처리합니다. 아래 계산은 동시 실행 시간이나 실제 Kafka 커밋 동작을 모델링하지 않습니다.

~~~python
total_jobs = 12
finished = 7

for size in (2, 4, 8, 1):
    checkpoint = finished // size * size
    replay = finished - checkpoint
    first_run = total_jobs - finished
    print(f"size={size}: replay={replay}, first-run={first_run}")
~~~

`python3 security-insights-batching-and-adaptive-scheduling.py`로 Python 3.13에서 가상 표본을 실행한 결과입니다.

~~~text
size=2: replay=1, first-run=5
size=4: replay=3, first-run=5
size=8: replay=7, first-run=5
size=1: replay=0, first-run=5
~~~

마지막 표본처럼 매 작업이 끝날 때 진행 위치를 저장할 수 있으면 이 계산의 재실행은 0건입니다. 작업의 부수 효과와 진행 기록 사이에 중단이 생길 수 있다면 중복 실행에 안전한지도 별도로 확인해야 합니다. 실제 큐에서는 재처리 건수와 남은 큐의 소진 시간을 함께 비교하세요.
