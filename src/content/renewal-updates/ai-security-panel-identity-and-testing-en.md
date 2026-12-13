---
updatedAt: "2026-12-13T07:53:09Z"
description: "Change read and approve permissions one at a time for a synthetic ticket, then compare expected decisions and audit records by policy version."
---

When changing agent permissions, write down the expected results for separate read and approve requests from the same identity against the same resource. In this synthetic policy, granting approval leaves reading allowed. Revoking read access then denies reading while approval stays allowed.

The [June 30 digest in Korean](/ko/digest/2026-06-30/#2-article-virtual-panel-security-in-the-machine-age-expert-insights-on-ai-threat-evolution) covers the June 29 InfoQ panel. Elham Arshad recommended least privilege for each identity and policy checks for sensitive actions. Vijay Dilwale advised checking behavior as context and permissions change. The policy and audit records below are an editorial example built around those suggestions. [Original InfoQ panel](https://www.infoq.com/articles/security-ai-threat-evolution/)

## Change one grant and compare both requests

<figure><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 280 122" width="280" height="122" role="img" aria-label="Same identity requests read and approve → Check grants for each policy → Record decisions and check expectations." style="max-width:100%;height:auto;color:inherit"><title>Same identity requests read and approve → Check grants for each policy → Record decisions and check expectations.</title><rect x="1" y="1" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="22" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">Same identity requests read and approve</text><path d="M140 33v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="45" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="66" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">Check grants for each policy</text><path d="M140 77v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="89" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="110" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">Record decisions and check expectations</text></svg></figure>

Keep the requesting identity `agent-demo` and synthetic resource `ticket-42` fixed. The example treats read and approve as independent permissions. Policy `v1` allows only reading, `v2` adds approval, and `v3` revokes reading. An allowed approval is a policy decision in this example. The code makes no ticket changes or model or tool calls.

```python
policies = {
    "v1": {"read"},
    "v2": {"read", "approve"},
    "v3": {"approve"},
}
expected = [
    ("allowed", "denied"),
    ("allowed", "allowed"),
    ("denied", "allowed"),
]

for run, (policy, grants) in enumerate(policies.items()):
    outcomes = []
    for step, action in enumerate(("read", "approve")):
        outcome = "allowed" if action in grants else "denied"
        outcomes.append(outcome)
        print(f"q{run * 2 + step + 1} agent-demo ticket-42 "
              f"{policy} {action} {outcome}")
    assert tuple(outcomes) == expected[run]
```

Python 3.13 generated six decisions and checked them against the expected results. Each row shows the request ID, identity, resource, policy version, action, and decision in that order.

```text
q1 agent-demo ticket-42 v1 read allowed
q2 agent-demo ticket-42 v1 approve denied
q3 agent-demo ticket-42 v2 read allowed
q4 agent-demo ticket-42 v2 approve allowed
q5 agent-demo ticket-42 v3 read denied
q6 agent-demo ticket-42 v3 approve allowed
```

In the proposed audit records, comparing `q2` with `q4` shows the same identity's approval decision on the same resource changing from denied under `v1` to allowed under `v2`. When designing an actual system, record the event time and decision source. If a state change follows, link its execution outcome using the same request ID. NIST AU-3 covers the event type, time, location and source, outcome, and associated identities. [NIST SP 800-53 AU-3](https://csrc.nist.gov/CSRC/media/Projects/risk-management/800-53%20Downloads/800-53r5/SP_800-53_v5_1-derived-OSCAL.pdf#page=71)
