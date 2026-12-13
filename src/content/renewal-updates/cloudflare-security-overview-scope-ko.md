---
updatedAt: "2026-12-13T08:29:17Z"
description: "도메인 목록 두 개를 합쳐 중복을 세고 빠진 도메인과 확인된 빈 목록을 구별합니다."
---

두 도메인의 보안 조치 목록을 합칠 때 같은 도메인에서 반복된 행을 제거하고, 보고서에 빠진 도메인을 따로 표시하세요. 가상의 점검에서 네 행은 고유 항목 세 개에 해당합니다. 관리 대상 세 곳 중 두 곳만 확인했다면 세 개는 관측된 범위의 합계입니다.

Cloudflare의 3월 10일 발표는 Security Action Items를 위험도순으로 보여주는 도메인 단위 화면을 설명하고, 계정 단위 통합 화면을 로드맵에 뒀습니다. 5월 4일 InfoQ 보도가 이를 다뤘습니다. 12월에 확인한 문서에서 Security overview는 도메인 상태를 보여주며, 별도로 Security Insights는 계정 설정과 계정 내 도메인 설정을 검사합니다. 이 두 문서를 근거로 집계 화면의 범위와 검사의 범위를 구분할 수 있습니다. [Cloudflare 발표](https://blog.cloudflare.com/security-overview-dashboard/) · [InfoQ 보도](https://www.infoq.com/news/2026/05/cloudflare-security-dashboard/) · [Security overview](https://developers.cloudflare.com/security/overview/) · [Security Insights 검사 범위](https://developers.cloudflare.com/security/security-insights/how-it-works/) · [5월 5일 날짜판의 해당 항목](/ko/digest/2026-05-05/#1-cloudflare-processes-10m-daily-insights-with-new-security-overview-dashboard)

## 세 도메인 중 두 곳만 확인했다면

<figure><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 280 122" width="280" height="122" role="img" aria-label="예상 도메인과 수집한 목록 → 도메인＋ID 중복 제거 · 누락 확인 → 관측 항목 수와 누락 범위 보고" style="max-width:100%;height:auto;color:inherit"><title>예상 도메인과 수집한 목록 → 도메인＋ID 중복 제거 · 누락 확인 → 관측 항목 수와 누락 범위 보고</title><rect x="1" y="1" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="22" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">예상 도메인과 수집한 목록</text><path d="M140 33v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="45" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="66" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">도메인＋ID 중복 제거 · 누락 확인</text><path d="M140 77v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="89" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="110" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">관측 항목 수와 누락 범위 보고</text></svg><figcaption>누락 도메인의 빈 목록을 확인하면 항목 수는 그대로여도 보고 범위가 달라집니다.</figcaption></figure>

같은 시점에 수집한 가상 목록에서 `shop.example`의 A12는 같은 항목을 두 번 옮겨 적은 행입니다. `docs.example`의 A12는 다른 도메인의 작업입니다. 이 기록의 식별 기준은 도메인과 내부 항목 ID의 조합입니다. 두 번째 집계에서는 담당자가 같은 조건으로 `login.example`을 확인하고 빈 목록을 보냈다고 가정합니다.

~~~javascript
const expectedDomains = ['shop.example', 'docs.example', 'login.example'];
const lists = [
  ['shop.example', ['A12', 'A12', 'A13']],
  ['docs.example', ['A12']],
];

function summarize(domainLists) {
  const observed = new Set(domainLists.map(([domain]) => domain));
  const rows = domainLists.flatMap(([domain, ids]) =>
    ids.map(id => JSON.stringify([domain, id])),
  );
  const missing = expectedDomains.filter(domain => !observed.has(domain));
  const unique = new Set(rows).size;
  console.log({ rows: rows.length, unique, missing });
}

summarize(lists);
summarize([...lists, ['login.example', []]]);
~~~

`node cloudflare-security-overview-scope.mjs`로 Node.js 24에서 실행한 결과입니다.

~~~text
{ rows: 4, unique: 3, missing: [ 'login.example' ] }
{ rows: 4, unique: 3, missing: [] }
~~~

누락된 도메인을 확인하기 전에는 ‘3개, 2/3 도메인 관측’으로 전달하세요. 목록을 다시 받을 때는 조회 시각과 필터, 전체 목록을 확인했는지도 함께 기록합니다. 필터가 다르거나 일부만 수집했다면 빈 목록으로 범위 확인을 끝낼 수 없습니다.
