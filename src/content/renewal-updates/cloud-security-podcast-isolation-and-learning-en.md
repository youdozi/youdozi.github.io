---
updatedAt: "2026-12-13T09:36:40Z"
description: "After hearing about VM isolation in an interview, check which boundary the evidence covers before deciding whether two teams can share a GPU."
---

After hearing about VM isolation in an interview, check which boundary the evidence covers before deciding whether two teams can share a GPU. A record of CPU workload separation and a record of whether a physical device fault affects another team answer different questions.

In InfoQ’s July transcript, Edera co-founder Alex Zenla describes zones and offers his view on GPU sharing. The daily edition records the interview context and his remarks about learning from specifications. Edera’s GPU documentation describes running a device driver inside a zone. These vendor accounts give no independent measurement of cross-workload faults or throughput for a particular device configuration. [July InfoQ interview transcript](https://www.infoq.com/podcasts/new-blueprint-cloud-security/) · [Edera GPU documentation](https://docs.edera.dev/technical-overview/gpu-support/) · [July 7 digest entry in Korean](/ko/digest/2026-07-07/#5-podcast-spite-driven-engineering-a-new-blueprint-for-cloud-security-in-the-ai-native-era)

## Review a claim about the scope of a fault

<figure><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 280 122" width="280" height="122" role="img" aria-label="Read target setup and outcome → Match setup and measured outcome → Identify evidence scope or gap" style="max-width:100%;height:auto;color:inherit"><title>Read target setup and outcome → Match setup and measured outcome → Identify evidence scope or gap</title><rect x="1" y="1" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="22" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">Read target setup and outcome</text><path d="M140 33v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="45" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="66" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">Match setup and measured outcome</text><path d="M140 77v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="89" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="110" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">Identify evidence scope or gap</text></svg><figcaption>Even on the same device setup, a different measured outcome leaves the claim open.</figcaption></figure>

Assume the fictional teams use separate zones but share one physical GPU. The documentation tells the reviewer where the driver runs. It leaves the impact of a shared device fault unconfirmed. Even an observation on the same versions and devices leaves that question open if it measured only processing time.

~~~python
target = ("shared GPU / driver A", "neighbor workload status")
records = [
    ("design notes", "description", target[0], "driver location"),
    ("other driver", "observation", "shared GPU / driver B", target[1]),
    ("timing only", "observation", target[0], "job latency"),
    ("same scope", "observation", *target),
]
for title, kind, setup, outcome in records:
    if kind != "observation":
        result = "design context"
    elif (setup, outcome) != target:
        result = "claim remains open"
    else:
        result = "observation in scope"
    print(title, result)
~~~

Running the fictional sample with `python3 cloud-security-podcast-isolation-and-learning.py` on Python 3.13 produced this output.

~~~text
design notes design context
other driver claim remains open
timing only claim remains open
same scope observation in scope
~~~

Record the device model, driver version, sharing mode, and outcome of interest before reviewing evidence. The matching example in the code is also fictional. No device faults were induced and no isolation or throughput was measured.
