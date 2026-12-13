---
updatedAt: "2026-12-13T09:37:53Z"
description: "Verify eligibility for pre-disclosure builds against your agreement and delivery channel."
---

Verify eligibility for pre-disclosure builds against your agreement and delivery channel. Docker announced its participation on June 15. Chainguard’s Athena description lists aggregated anonymous intelligence for submitting members, a private OSV feed, and hardened builds available to members for 30 days before disclosure. It describes public OSV publication and upstream disclosure as part of the public phase. The public sources leave a specific customer’s entitlement and a particular issue’s delivery date unconfirmed. [Docker participation announcement](https://www.docker.com/blog/docker-joins-the-athena-coalition-a-cross-industry-collaboration-for-supply-chain-security/) · [Chainguard process and member roles](https://www.chainguard.dev/athena)

On September 28, Chainguard described a first disclosure batch for which fixed upstream versions already existed. Before disclosure, record the approved delivery channel and identify any build actually received. After disclosure, compare the fixed versions in the advisory with deployed artifacts. A team that sees its supplier on the member list but has received no build is in case A. B has received a build through an approved channel. C has a build to compare with a public advisory. Both B and C still need deployment verification. [September 28 disclosure account](https://www.chainguard.dev/unchained/athenas-disclosures-begin)

<figure style="margin-inline:0">
<svg xmlns="http://www.w3.org/2000/svg" width="300" height="136" viewBox="0 0 300 136" style="max-width:100%;height:auto" role="img" aria-label="Delivery record → Check disclosure and build → Next evidence to verify">
<title>Delivery record → Check disclosure and build → Next evidence to verify</title>
<rect x="2" y="2" width="296" height="34" rx="6" fill="#eef5ff" stroke="#426995" />
<text x="150" y="24" text-anchor="middle" font-family="system-ui,sans-serif" font-size="14" fill="#172b46">Delivery record</text>
<path d="M150 38v9m-4-4 4 4 4-4" fill="none" stroke="#637995" stroke-width="1.5" />
<rect x="2" y="50" width="296" height="34" rx="6" fill="#eef5ff" stroke="#426995" />
<text x="150" y="72" text-anchor="middle" font-family="system-ui,sans-serif" font-size="14" fill="#172b46">Check disclosure and build</text>
<path d="M150 86v9m-4-4 4 4 4-4" fill="none" stroke="#637995" stroke-width="1.5" />
<rect x="2" y="98" width="296" height="34" rx="6" fill="#eef5ff" stroke="#426995" />
<text x="150" y="120" text-anchor="middle" font-family="system-ui,sans-serif" font-size="14" fill="#172b46">Next evidence to verify</text>
</svg>
<figcaption>Read the hypothetical sample flow from top to bottom.</figcaption>
</figure>

The output below comes from running this hypothetical input with Python 3. The run checks the input data and decisions in the example.

~~~python
records = [
    ("A", False, False, False),
    ("B", False, True, True),
    ("C", True, False, True),
]

for team, public, approved_channel, build_recorded in records:
    if public:
        action = "compare public advisory with deployment"
    elif approved_channel and build_recorded:
        action = "verify private build deployment"
    else:
        action = "confirm private delivery"
    print(team, action)
~~~

~~~text
A confirm private delivery
B verify private build deployment
C compare public advisory with deployment
~~~

[Item in the 2026-06-19 date edition (in Korean)](/ko/digest/2026-06-19/#3-athena-coalition-brings-coordinated-defence-to-open-source-security)
