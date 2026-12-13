---
updatedAt: "2026-12-13T08:29:17Z"
description: "Route handed-off app review comments by snapshot, owner, and verification evidence."
---

When taking over findings from a Copilot app review, record the snapshot each comment refers to, its owning team, and the result of rechecking it. Use severity and confidence to help decide what to review first. Close a comment once the owner confirms the result on the current snapshot and records the evidence.

GitHub's July 14 announcement introduced the app's `/security-review` for current workstream changes in public preview for Copilot Free, Pro, Business, and Enterprise users. Current app documentation still labels it public preview and requires an active agent session with in-progress changes. The [article on the June 10 CLI announcement](/en/digest/2026-06-11-copilot-cli-security-review-preview/) compares a change set reviewed before commit with the final candidate. That launch required experimental mode. The app example here starts after another team takes over the findings. [July 14 app announcement](https://github.blog/changelog/2026-07-14-security-reviews-now-available-in-the-github-copilot-app) · [Current app session documentation](https://docs.github.com/en/copilot/how-tos/github-copilot-app/agent-sessions#using-security-review-in-app-sessions) · [July 15 digest entry in Korean](/ko/digest/2026-07-15/#2-security-reviews-now-available-in-the-github-copilot-app)

## What the receiving team records

<figure><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 280 122" width="280" height="122" role="img" aria-label="Handoff comments and snapshots → Check snapshot, owner, evidence → Assign, recheck, or record closure" style="max-width:100%;height:auto;color:inherit"><title>Handoff comments and snapshots → Check snapshot, owner, evidence → Assign, recheck, or record closure</title><rect x="1" y="1" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="22" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">Handoff comments and snapshots</text><path d="M140 33v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="45" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="66" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">Check snapshot, owner, evidence</text><path d="M140 77v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="89" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="110" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">Assign, recheck, or record closure</text></svg><figcaption>A passing check on an earlier snapshot cannot close a comment against the current change.</figcaption></figure>

In a fictional checkout configuration change, the Payments team owns C1 but has no check record. C2 has a passing check from an earlier snapshot. C3 has no owner, and C4 has evidence that the change worked on the current snapshot. The check for C5 failed. The example evaluates records prepared by the team. It makes no calls to run a review and assumes no app fields.

~~~python
current_snapshot = "change-8"
comments = [
    ("C1", "change-8", "Payments", "pending", None),
    ("C2", "change-7", "Accounts", "passed", "check-14"),
    ("C3", "change-8", None, "pending", None),
    ("C4", "change-8", "Payments", "passed", "check-26"),
    ("C5", "change-8", "Accounts", "failed", "check-29"),
]

for comment, snapshot, owner, check, evidence in comments:
    if snapshot != current_snapshot:
        decision = "recheck on change-8"
    elif not owner:
        decision = "identify owner"
    elif check == "passed" and evidence:
        decision = f"{owner}: verified ({evidence})"
    elif check == "failed" and evidence:
        decision = f"{owner}: keep open ({evidence})"
    else:
        decision = f"{owner}: verify and record evidence"
    print(f"{comment}: {decision}")
~~~

Running `python3 copilot-app-security-review-preview.py` on Python 3.13 produced this output.

~~~text
C1: Payments: verify and record evidence
C2: recheck on change-8
C3: identify owner
C4: Payments: verified (check-26)
C5: Accounts: keep open (check-29)
~~~

If a handoff ticket only has evidence from an earlier snapshot, check whether the comment still applies to the current one. If there is no owner, identify the team responsible for the component and route it there. Keep a failed check with the comment and schedule the next verification.
