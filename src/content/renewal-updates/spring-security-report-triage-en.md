---
updatedAt: "2026-12-13T07:53:09Z"
description: "Use synthetic reports to count submissions, confirmed cases, and published CVE identifiers as separate units."
---

Track incoming reports, distinct confirmed cases, and published CVEs separately in a triage dashboard. Six synthetic submissions yield two confirmed cases and one published identifier. Link a report to an existing case once a reviewer confirms the duplicate. Keep reports that need more evidence pending.

The [June 2 digest in Korean](/ko/digest/2026-06-02/#5-spring-and-security-in-the-times-of-ai) covers Spring's June 1 notice. Spring's figure of 37% applies to internal scan results classified as duplicate or invalid. The notice gives no corresponding rate for all incoming reports. Spring recommended applying the June patches, and the June 9 Spring Security release announcement linked individual advisories and fixed releases. [June 1 Spring notice](https://spring.io/blog/2026/06/01/spring_and_security_in_the_times_of_ai) · [June 9 Spring Security release](https://spring.io/blog/2026/06/09/spring-security-releases-2026-06/)

## What to count in a triage queue

<figure><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 280 122" width="280" height="122" role="img" aria-label="Six incoming reports → Classify duplicate, invalid, pending → Count confirmed cases and IDs." style="max-width:100%;height:auto;color:inherit"><title>Six incoming reports → Classify duplicate, invalid, pending → Count confirmed cases and IDs.</title><rect x="1" y="1" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="22" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">Six incoming reports</text><path d="M140 33v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="45" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="66" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">Classify duplicate, invalid, pending</text><path d="M140 77v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="89" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="110" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">Count confirmed cases and IDs</text></svg></figure>

In these synthetic records, a reviewer confirmed that R2 describes the same `case-A` as R1. R4 looks similar to `case-A` and needs more evidence to establish a match. R5 still needs an impact assessment. Both are `pending`. A reviewer has closed R6 as invalid. Of the two confirmed cases, only `case-A` has an illustrative published ID.

```python
reports = {
    "R1": ("confirmed", "case-A"),
    "R2": ("duplicate", "case-A"),
    "R3": ("confirmed", "case-B"),
    "R4": ("pending", None),
    "R5": ("pending", None),
    "R6": ("invalid", None),
}
published_ids = {"case-A": "CVE-example-1"}

confirmed = {case for status, case in reports.values()
             if status == "confirmed"}
duplicates = sum(status == "duplicate" for status, _ in reports.values())
pending = sum(status == "pending" for status, _ in reports.values())
invalid = sum(status == "invalid" for status, _ in reports.values())
published = {published_ids[case] for case in confirmed if case in published_ids}

print(f"reports={len(reports)} duplicates={duplicates} invalid={invalid}")
print(f"pending_reports={pending} confirmed_cases={len(confirmed)}")
print(f"published_ids={len(published)}")
```

Running the example on Python 3.13 verified the totals. The six submissions comprise two original confirmed reports, one confirmed duplicate, two pending reports, and one invalid report. The two distinct cases and the one published ID are separate counts.

```text
reports=6 duplicates=1 invalid=1
pending_reports=2 confirmed_cases=2
published_ids=1
```

Merging reports based on similarity alone can reduce the pending count prematurely and leave work unreviewed. Update the totals once a reviewer has compared the component, affected scope, and evidence and confirmed the link. Prioritize deployment patches separately by matching vendor advisories to deployed versions and usage conditions.
