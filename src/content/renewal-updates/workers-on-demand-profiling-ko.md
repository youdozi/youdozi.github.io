---
updatedAt: "2026-12-13T06:37:37Z"
description: "Cloudflare Workers에서 증상에 따라 CPU 또는 할당 프로파일을 고르고 같은 입력으로 수집 영향을 비교합니다."
---

CPU 시간이 길어지거나 CPU 한도 오류가 늘면 먼저 CPU 프로파일에서 실행 비용이 큰 함수를 찾으세요. 응답 처리 중 객체나 버퍼를 많이 만든다고 의심되면 Heap 프로파일에서 할당 경로를 찾습니다. 시간이 지나도 메모리가 내려가지 않는 증상이라면 살아 있는 객체나 참조 관계를 확인할 별도의 증거가 필요합니다. [Cloudflare 프로파일 유형 문서](https://developers.cloudflare.com/workers/observability/profiling-in-production/#choose-a-profile-type)

## 같은 입력으로 수집 전과 수집 중을 비교

[10월 12일 날짜판](/ko/digest/2026-10-12/#2-introducing-on-demand-cpu-and-memory-profiling-with-flamegraphs-for-workers-and-durable-objects)은 Cloudflare가 10월 9일 Workers와 Durable Objects의 온디맨드 프로파일링을 발표한 소식을 전했습니다. Cloudflare 문서에 따르면 수집은 최근 활성화된 isolate를 대상으로 하므로 직접 조사할 경로에 트래픽을 보내야 합니다. 대시보드에서는 실제 실행 중인 배포 버전을 고르고, Durable Object라면 같은 인스턴스를 지정하세요. [10월 9일 발표](https://blog.cloudflare.com/workers-on-demand-profiling/) · [수집 준비 문서](https://developers.cloudflare.com/workers/observability/profiling-in-production/#prepare-traffic)

편집 예제로, 수집 직전의 기준 구간과 수집 구간에 같은 요청 본문, 순서, 요청률, 동시성, 구간 길이를 사용한다고 가정합니다. 배포 버전·위치, 워밍업과 캐시 상태, 바인딩·의존 서비스의 응답 조건도 맞춥니다. Worker는 두 구간의 실제 isolate가 같다고 가정할 수 없으므로 트래픽을 반복해 응답 지연, CPU 시간, 오류율의 구간별 분포를 비교하세요. 수집을 끈 뒤 기준 구간을 다시 재면 시간에 따른 조건 변화도 찾을 수 있습니다.

## 샘플이 보여 주는 범위

발표에 따르면 CPU 프로파일러는 1 ms 간격으로 샘플링을 시작합니다. 간격 사이에서 끝난 작업은 놓칠 수 있고, 한 번의 샘플로 호출 횟수나 정확한 실행 시간을 알 수 없습니다. Heap 프로파일은 문서상 수집 중 할당 512 kB마다 스택을 샘플링합니다. 수집 전에 일어난 시작 시점 할당이나 할당 후에도 살아 있는 객체를 파악하려면 다른 증거가 필요합니다. [CPU 구현과 수집 한계](https://blog.cloudflare.com/workers-on-demand-profiling/#profiling-an-isolate-without-stopping-the-worker) · [Heap 프로파일 문서](https://developers.cloudflare.com/workers/observability/profiling-in-production/#choose-a-profile-type)

<figure><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 280 122" width="280" height="122" role="img" aria-label="가상 수집 전후 지연은 중앙값 차이를 계산하고, 가상 실행 구간과 샘플 시각은 교차 횟수를 셉니다." style="max-width:100%;height:auto;color:inherit"><title>가상 수집 전후 지연은 중앙값 차이를 계산하고, 가상 실행 구간과 샘플 시각은 교차 횟수를 셉니다.</title><rect x="1" y="1" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="22" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">가상 지연 / 가상 실행 구간</text><path d="M140 33v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="45" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="66" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">중앙값 비교 / 샘플 시각 대조</text><path d="M140 77v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="89" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="110" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">지연 차이 / 표본 적중 횟수</text></svg></figure>

Python 3 검산은 두 종류의 가상 입력을 사용합니다. 첫 계산은 수집 직전과 수집 중의 응답 지연 중앙값을 뺍니다. 둘째 계산은 0, 1000, 2000 μs의 고정 격자에서 시작은 포함하고 끝은 제외하는 두 300 μs 작업 구간의 적중 횟수를 셉니다. 간격의 한계를 설명하기 위한 격자이며 실제 V8 타임스탬프를 모사하지 않습니다.

```python
from statistics import median

before_ms = [20, 22, 21]
during_ms = [24, 25, 23]
print(f"median delta: {median(during_ms) - median(before_ms)} ms")

ticks_us = range(0, 3000, 1000)
for start, end in [(1200, 1500), (1900, 2200)]:
    hits = sum(start <= tick < end for tick in ticks_us)
    print(f"[{start}, {end}) us: {hits} sample(s)")
```

Python 3.13 실행 결과입니다. 가상 지연의 중앙값은 21 ms와 24 ms로 차이가 3 ms입니다. 두 실행 구간의 길이는 같지만 2000 μs를 지나는 구간만 한 번 잡힙니다. 이 수치는 Cloudflare 실측이나 프로파일러 오버헤드 추정치로 사용할 수 없습니다.

```text
median delta: 3 ms
[1200, 1500) us: 0 sample(s)
[1900, 2200) us: 1 sample(s)
```
