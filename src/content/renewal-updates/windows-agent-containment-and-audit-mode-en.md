---
updatedAt: "2026-12-13T09:36:40Z"
description: "Before deploying MXC containment, keep audit records separate from enforcement records."
---

Before deploying MXC containment, keep audit records separate from enforcement records. A successful read during audit helps identify access the application needs. To show that the deployed policy allows or blocks the same access, collect a record under enforcement.

On June 2, Microsoft introduced the MXC SDK as an early preview of a policy-driven execution layer for agents on Windows and WSL. Linux containers and MXC cloud integration were future work at the time. The current repository documents audit mode for policy authoring and a separate learning mode that records denials while keeping enforcement. Confirm what applies to the Windows build and backend under evaluation. [June 2 Microsoft announcement](https://blogs.windows.com/windowsdeveloper/2026/06/02/windows-platform-security-for-ai-agents/) · [MXC repository audit and learning modes](https://github.com/microsoft/mxc) · [InfoQ coverage](https://www.infoq.com/news/2026/06/windows-security-agents/) · [June 20 digest entry in Korean](/ko/digest/2026-06-20/#5-windows-platform-security-and-the-race-to-secure-ai-agents)

At review time, the MXC repository warns that `--audit` disables all sandbox security for the analyzed workload and must never be used to run untrusted code. Policy-authoring audit mode is not a containment guarantee.

## Match expected and observed access under one policy

<figure><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 280 122" width="280" height="122" role="img" aria-label="Read mode, policy ID, access record → Match expectation under enforcement → Classify evidence or match" style="max-width:100%;height:auto;color:inherit"><title>Read mode, policy ID, access record → Match expectation under enforcement → Classify evidence or match</title><rect x="1" y="1" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="22" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">Read mode, policy ID, access record</text><path d="M140 33v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="45" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="66" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">Match expectation under enforcement</text><path d="M140 77v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="89" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="110" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">Classify evidence or match</text></svg><figcaption>Compare expected and observed access under enforcement of the target policy.</figcaption></figure>

The fictional sample assumes that policy identifiers and allow or deny observations have already been recorded. It uses audit-mode allows for policy authoring only. Even in enforcement mode, a record from an older policy or an observed allow where a denial was expected provides no release evidence. This example classifies records without running Windows or MXC.

~~~python
target = "policy-2"
records = [
    ("audit", target, "deny", "allow"),
    ("enforce", "policy-1", "deny", "deny"),
    ("enforce", target, "deny", "allow"),
    ("enforce", target, "deny", "deny"),
    ("enforce", target, "allow", "allow"),
]
for mode, policy, expected, observed in records:
    if mode != "enforce":
        result = "authoring only"
    elif policy != target:
        result = "different policy"
    elif observed != expected:
        result = "mismatch"
    else:
        result = "matched"
    print(result)
~~~

Running the fictional sample with `python3 windows-agent-containment-and-audit-mode.py` on Python 3.13 produced this output.

~~~text
authoring only
different policy
mismatch
matched
matched
~~~

Before deploying, verify access using both a test file the workload should be allowed to read and one the policy should deny, under the same policy. A missing observation leaves that behavior unconfirmed. The result applies to the access observed on that device and policy.
