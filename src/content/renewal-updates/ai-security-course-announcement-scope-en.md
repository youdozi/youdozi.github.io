---
updatedAt: "2026-12-13T09:36:40Z"
description: "When an AI product risk assessment says “sensitive data is removed,” ask which data flow the control covers and where the team recorded its check."
---

When an AI product risk assessment says “sensitive data is removed,” ask which data flow the control covers and where the team recorded its check. This example shows how to assess a fictional capstone about a product that summarizes support requests.

InfoQ’s July announcement described a risk assessment and mitigation report for an AI product architecture as the course deliverable. The daily edition records the course and its historical dates. The criteria below are for this fictional report. The announcement gives neither an independent assessment of participant reports nor measurements of production outcomes. [July announcement from InfoQ](https://www.infoq.com/news/2026/07/online-cohort-ai-security/) · [July 7 digest entry in Korean](/ko/digest/2026-07-07/#2-infoq-opens-ai-security--privacy-engineering-cohort-for-regulated-industries)

## Can the report support a rollout decision?

<figure><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 280 122" width="280" height="122" role="img" aria-label="Read controls by data flow → Check matched evidence and risk owner → Return gaps or send to review" style="max-width:100%;height:auto;color:inherit"><title>Read controls by data flow → Check matched evidence and risk owner → Return gaps or send to review</title><rect x="1" y="1" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="22" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">Read controls by data flow</text><path d="M140 33v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="45" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="66" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">Check matched evidence and risk owner</text><path d="M140 77v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="89" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="110" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">Return gaps or send to review</text></svg><figcaption>Each control needs verification evidence and a residual risk owner.</figcaption></figure>

The team lists redaction before model input as control A and omission of sensitive data from operational logs as control B. Evidence from the model input can leave raw text in an exception log unaccounted for, so B needs its own evidence. The sample assigns an evidence ID only after a reviewer confirms that the record actually covers the control.

~~~python
controls = [
    ("A", "model input", "fixture-07", "Privacy"),
    ("B", "exception log", None, "Operations"),
    ("C", "support export", "fixture-09", None),
]
for name, flow, evidence_id, risk_owner in controls:
    missing = []
    if evidence_id is None:
        missing.append("evidence")
    if risk_owner is None:
        missing.append("risk owner")
    result = ", ".join(missing) if missing else "ready for rollout review"
    print(f"{name} ({flow}): {result}")
~~~

Running the fictional sample with `python3 ai-security-course-announcement-scope.py` on Python 3.13 produced this output.

~~~text
A (model input): ready for rollout review
B (exception log): evidence
C (support export): risk owner
~~~

Send each missing item back to the team. For B, ask for an internal review record of logs generated from synthetic input. For C, identify who will decide on residual risk. The complete record A is eligible for rollout review in this example.
