---
updatedAt: "2026-12-13T09:36:40Z"
description: "After publishing an innersource advisory, track which consuming repositories have deployed a fixed version."
---

After publishing an innersource advisory, track which consuming repositories have deployed a fixed version. A merged update can leave an older build in production. For a repository without an alert, first check whether the dependency inventory covers it.

On July 8, GitHub announced general availability of internal advisories. The current docs require an active GitHub Code Security or GitHub Advanced Security license and scope the advisory to the entire enterprise. The management docs describe notifications for internal dependencies and an update PR when the `fixed` field matches an available package version. The advisory search article covers classifying public advisories. Here the work follows internal consumers. [July 8 GitHub announcement](https://github.blog/changelog/2026-07-08-innersource-security-advisories-are-generally-available) · [Innersource advisory scope](https://docs.github.com/en/code-security/concepts/vulnerability-reporting-and-management/innersource-advisories) · [Manage innersource advisories](https://docs.github.com/en/enterprise-cloud@latest/code-security/how-tos/secure-your-supply-chain/secure-your-dependencies/manage-innersource-advisories) · [GitHub advisory search article](/en/digest/2026-05-07-github-security-advisory-search/) · [July 9 digest entry in Korean](/ko/digest/2026-07-09/#2-innersource-security-advisories-are-generally-available)

## Verify deployment of the dependency fix

<figure><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 280 122" width="280" height="122" role="img" aria-label="Read records for each consumer → Check observation, merge, deployment → Confirm scope, wait, or verify fix" style="max-width:100%;height:auto;color:inherit"><title>Read records for each consumer → Check observation, merge, deployment → Confirm scope, wait, or verify fix</title><rect x="1" y="1" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="22" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">Read records for each consumer</text><path d="M140 33v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="45" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="66" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">Check observation, merge, deployment</text><path d="M140 77v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="89" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="110" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">Confirm scope, wait, or verify fix</text></svg><figcaption>A merged fix still needs a record of deployment.</figcaption></figure>

Assume three services in a fictional inventory are affected and a fixed version is known. The first service has no observation, so someone needs to confirm its coverage. The second has merged its fix and is waiting for the fixed build to deploy. The third has a deployment record for that build.

~~~python
consumers = [
    ("importer", None),
    ("billing", "merged"),
    ("catalog", "deployed_fixed_build"),
]
for service, evidence in consumers:
    if evidence is None:
        status = "confirm inventory coverage"
    elif evidence == "deployed_fixed_build":
        status = "remediation verified"
    else:
        status = "await fixed deployment"
    print(service, status)
~~~

Running the fictional sample with `python3 innersource-advisories-and-remediation.py` on Python 3.13 produced this output.

~~~text
importer confirm inventory coverage
billing await fixed deployment
catalog remediation verified
~~~

In production, compare the consumer’s lockfile and the components in its deployed artifact with the repository owner. In the sample, `deployed_fixed_build` represents a record of that comparison. The code neither compares version numbers nor calls GitHub.
