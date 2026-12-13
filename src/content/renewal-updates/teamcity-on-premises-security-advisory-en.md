---
updatedAt: "2026-12-13T08:29:17Z"
description: "Use deployment type, operator, server version, and patch records to route TeamCity maintenance work."
---

When a TeamCity advisory arrives, confirm whether each asset uses TeamCity Cloud or On-Premises. Ask its operator for the actual server build and patch record. A fictional server run by a hosting partner still uses On-Premises. When the version is unknown, leave applicability open and give the operator the follow-up.

In its May advisory, JetBrains said CVE-2026-44413 affected On-Premises through 2025.11.4 and was fixed in 2026.1, released May 11. At the time it offered a security patch plugin for 2017.1 and later when an upgrade was impractical, and said TeamCity Cloud was unaffected. The JetBrains release list checked on December 13 showed 2026.3 as the current version. Choose a maintenance target by comparing current vendor security and upgrade guidance against your deployment. [Original JetBrains advisory](https://blog.jetbrains.com/teamcity/2026/05/cve-2026-44413/) · [2026.1 release notes](https://www.jetbrains.com/help/teamcity/teamcity-2026-1-release-notes.html) · [Release list](https://www.jetbrains.com/help/teamcity/previous-releases-downloads.html) · [Upgrading the server and agents](https://www.jetbrains.com/help/teamcity/upgrading-teamcity-server-and-agents.html) · [May 12 digest entry in Korean](/ko/digest/2026-05-12/#5-high-severity-security-issue-affecting-teamcity-on-premises-cve-2026-44413--update-to-20261-now)

## Route maintenance from a sample inventory

<figure><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 280 122" width="280" height="122" role="img" aria-label="Fictional TeamCity inventory → Check deployment, operator, version → Route mitigation or follow-up" style="max-width:100%;height:auto;color:inherit"><title>Fictional TeamCity inventory → Check deployment, operator, version → Route mitigation or follow-up</title><rect x="1" y="1" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="22" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">Fictional TeamCity inventory</text><path d="M140 33v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="45" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="66" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">Check deployment, operator, version</text><path d="M140 77v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="89" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="110" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">Route mitigation or follow-up</text></svg><figcaption>Only the confirmed TeamCity Cloud asset is outside the scope of this advisory in the example.</figcaption></figure>

| Asset | Deployment | Operator | Recorded version |
| --- | --- | --- | --- |
| build-a | On-Premises | Platform | 2025.11.4 |
| build-b | TeamCity Cloud | JetBrains | Not applicable |
| build-c | On-Premises | Hosting Partner | Unknown |
| build-d | Unconfirmed | Platform | Unknown |

The 2025.11.4 row falls within the historical advisory's affected range. The example checks how to route that row and records with missing fields. Other versions require comparison with vendor guidance. Use this example to triage the inventory, with installed patch status and version coverage verified separately.

~~~python
from csv import DictReader
from io import StringIO

inventory = StringIO('''asset,deployment,owner,version
build-a,on-premises,Platform,2025.11.4
build-b,cloud,JetBrains,
build-c,on-premises,Hosting Partner,
build-d,unknown,Platform,
''')

for asset in DictReader(inventory):
    name, deployment = asset["asset"], asset["deployment"]
    if deployment == "cloud":
        action = "outside this advisory"
    elif deployment != "on-premises":
        action = "confirm deployment"
    elif not asset["version"]:
        action = f'ask {asset["owner"]} for build and patch record'
    elif asset["version"] == "2025.11.4":
        action = f'{asset["owner"]} must verify mitigation'
    else:
        action = "compare build and patch with vendor guidance"
    print(f"{name}: {action}")
~~~

Running `python3 teamcity-on-premises-security-advisory.py` on Python 3.13 produced this output.

~~~text
build-a: Platform must verify mitigation
build-b: outside this advisory
build-c: ask Hosting Partner for build and patch record
build-d: confirm deployment
~~~

The Platform team checks the change record for mitigation on build-a. The hosting partner supplies the server build and patch record for build-c. For build-d, start with the contract or asset registration to identify the deployment type. Keep an unknown version distinct from an asset outside the advisory's scope.
