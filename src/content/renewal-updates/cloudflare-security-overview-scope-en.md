---
updatedAt: "2026-12-13T08:29:17Z"
description: "Reconcile two domain lists and distinguish missing coverage from a confirmed empty list."
---

When combining security action lists for two domains, remove repeated rows within each domain and report any missing domains alongside the count. In this fictional review, four rows represent three distinct items. If you reviewed two of the three managed domains, three is the count for the observed scope.

Cloudflare's March 10 announcement described a domain-level view that ranks Security Action Items by criticality, with a centralized account-level view on the roadmap. InfoQ reported on it on May 4. In the documentation checked in December, Security overview shows domain posture, and Security Insights separately checks account settings and settings across domains in the account. Use those descriptions to distinguish the scope of the view from the scope of a scan. [Cloudflare announcement](https://blog.cloudflare.com/security-overview-dashboard/) · [InfoQ coverage](https://www.infoq.com/news/2026/05/cloudflare-security-dashboard/) · [Security overview](https://developers.cloudflare.com/security/overview/) · [Security Insights scan scope](https://developers.cloudflare.com/security/security-insights/how-it-works/) · [May 5 digest entry in Korean](/ko/digest/2026-05-05/#1-cloudflare-processes-10m-daily-insights-with-new-security-overview-dashboard)

## When two of three domains have reported

<figure><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 280 122" width="280" height="122" role="img" aria-label="Expected domains and collected lists → Deduplicate by domain + ID → Report observed count and gaps" style="max-width:100%;height:auto;color:inherit"><title>Expected domains and collected lists → Deduplicate by domain + ID → Report observed count and gaps</title><rect x="1" y="1" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="22" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">Expected domains and collected lists</text><path d="M140 33v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="45" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="66" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">Deduplicate by domain + ID</text><path d="M140 77v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="89" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="110" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">Report observed count and gaps</text></svg><figcaption>Confirming an empty list for the missing domain changes coverage while the count stays the same.</figcaption></figure>

In these fictional lists from the same reporting period, A12 appears twice for `shop.example` because someone copied the same item twice. A12 for `docs.example` is a separate task. This record uses the domain and an internal item ID as a composite key. The second calculation assumes an owner checked `login.example` under the same conditions and sent an empty list.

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

Running `node cloudflare-security-overview-scope.mjs` on Node.js 24 produced this output.

~~~text
{ rows: 4, unique: 3, missing: [ 'login.example' ] }
{ rows: 4, unique: 3, missing: [] }
~~~

Report “3 items across 2 of 3 domains observed” until you check the missing domain. When collecting another list, record the observation time, filters, and whether you reviewed the full list. An empty list from a different filter or a partial collection leaves the coverage question open.
