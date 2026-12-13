---
updatedAt: "2026-12-13T08:29:17Z"
description: "Turn a Copilot risk-assessment explanation into a ticket with an owner, due date, and verification evidence."
---

After getting an explanation for a risk assessment result, give the follow-up ticket an owner, a due date, and a place to record verification after the change. A ticket stays open after an operations team reads the explanation and requests a change if there is no record of the change taking effect on the asset named in the assessment.

On April 9, GitHub announced that organization admins and security managers could open Ask Copilot from either secret or Code Security risk assessment results for contextual explanations and suggested next steps. The current Code Security documentation describes a report with findings, severity, and the number of findings Copilot Autofix can fix. The closing criteria below are a team policy. [April 9 announcement](https://github.blog/changelog/2026-04-09-ask-copilot-in-security-assessments-now-available) · [Code Security risk assessment](https://docs.github.com/en/code-security/concepts/code-scanning/risk-assessment) · [Secret risk assessment](https://docs.github.com/en/code-security/how-tos/secure-at-scale/configure-organization-security/configure-specific-tools/assess-your-secret-risk) · [April 10 digest entry in Korean](/ko/digest/2026-04-10/#3-ask-copilot-in-security-assessments-now-available)

## When to close a follow-up ticket

<figure><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 280 122" width="280" height="122" role="img" aria-label="Open a ticket from the assessment → Check owner, due date, evidence → Record verified or pending status" style="max-width:100%;height:auto;color:inherit"><title>Open a ticket from the assessment → Check owner, due date, evidence → Record verified or pending status</title><rect x="1" y="1" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="22" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">Open a ticket from the assessment</text><path d="M140 33v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="45" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="66" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">Check owner, due date, evidence</text><path d="M140 77v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="89" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="110" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">Record verified or pending status</text></svg><figcaption>An overdue ticket stays open when verification evidence is missing.</figcaption></figure>

In this fictional organization, the Platform team owns R1 and its due date has passed, but nobody has verified that the replacement took effect. R2 has only a due date and R4 has only an owner. For R3, an operator checked the same asset and recorded IDs for both the change and the check. The example assumes that `verification` contains only records for which an operator has already matched the asset and confirmed the post-change result.

~~~python
from datetime import date

today = date(2026, 4, 15)
tickets = [
    ("R1", "Platform", date(2026, 4, 14), None),
    ("R2", None, date(2026, 4, 16), None),
    ("R3", "Payments", date(2026, 4, 16), "change-27 / check-84"),
    ("R4", "Platform", None, None),
]

for ticket, owner, due, verification in tickets:
    if not owner or due is None:
        status = "needs assignment or due date"
    elif verification:
        status = "verified"
    elif due < today:
        status = "overdue and unverified"
    else:
        status = "awaiting verification"
    print(f"{ticket}: {status}")
~~~

Running `python3 copilot-risk-assessment-context.py` on Python 3.13 produced this output.

~~~text
R1: overdue and unverified
R2: needs assignment or due date
R3: verified
R4: needs assignment or due date
~~~

Record the assessment item, repository, owner, and due date on each new ticket. Agree on the evidence that will close it. For an overdue ticket such as R1, ask the owner for the current status and a date for verification. Keep both records when you close R3.
