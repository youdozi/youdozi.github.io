---
updatedAt: "2026-12-13T09:47:43Z"
description: "When applying the Starlette advisory to deployed assets, distinguish the lockfile from the version verified in the running image."
---

When applying the Starlette advisory to deployed assets, distinguish the lockfile from the version verified in the running image. The maintainer’s May 21, 2026 advisory lists versions through 1.0.0 as affected and 1.0.1 as patched. The researchers confirmed versions from 0.8.3 up to, but excluding, 1.0.1. When a deployed version is unknown or falls at a boundary where the sources use different wording, check the running artifact against maintainer guidance before ruling it out. [May 21 Starlette advisory](https://github.com/Kludex/starlette/security/advisories/GHSA-86qp-5c8j-p5mr) · [1.0.1 release](https://github.com/Kludex/starlette/releases/tag/1.0.1) · [Range confirmed by the researchers](https://www.x41-dsec.de/lab/advisories/x41-2026-002-starlette/)

[Original daily digest item (in Korean)](/ko/digest/2026-06-02/#3-badhost-vulnerability-exposes-ai-agents-evaluators-and-llm-gateways)

## Assigning actions to sample deployments

<figure><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 280 122" width="280" height="122" role="img" aria-label="Sample runtime inventory → Compare records with advisory → Upgrade or request evidence" style="max-width:100%;height:auto;color:inherit"><title>Sample runtime inventory → Compare records with advisory → Upgrade or request evidence</title><rect x="1" y="1" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="22" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">Sample runtime inventory</text><path d="M140 33v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="45" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="66" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">Compare records with advisory</text><path d="M140 77v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="89" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="110" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">Upgrade or request evidence</text></svg><figcaption>Use the recorded runtime version when available, regardless of proxy presence.</figcaption></figure>

~~~python
inventory = [
    ("orders", "1.0.1", "1.0.0", False),
    ("reports", "1.0.1", None, True),
    ("portal", "1.0.1", "1.0.1", True),
    ("legacy", "0.8.2", "0.8.2", True),
]

for app, locked, running, proxied in inventory:
    if running is None:
        action = "request runtime evidence"
    elif running == "1.0.0":
        action = "upgrade deployed image"
    elif running == "1.0.1":
        action = "record patched build for this advisory"
    else:
        action = "compare runtime version with maintainer guidance"
    print(f"{app}: lock={locked}, live={running}, proxy={proxied}: {action}")
~~~

Save the sample as `badhost-starlette-authorization-and-proxy-conditions.py` and run `python3 badhost-starlette-authorization-and-proxy-conditions.py`. This is the output from Python 3.13.

~~~text
orders: lock=1.0.1, live=1.0.0, proxy=False: upgrade deployed image
reports: lock=1.0.1, live=None, proxy=True: request runtime evidence
portal: lock=1.0.1, live=1.0.1, proxy=True: record patched build for this advisory
legacy: lock=0.8.2, live=0.8.2, proxy=True: compare runtime version with maintainer guidance
~~~

The first row still runs an older image even though its lockfile contains the patched version. The second row uses a proxy, but remains unresolved because the runtime version is missing. Platform owners reconcile inventory with startup records, and application owners review URL-path-based authorization. If a proxy is present, check the advisory’s rejection or normalization and trust conditions against configuration records separately. Only sample inventory was processed. No requests were constructed or sent to services.
