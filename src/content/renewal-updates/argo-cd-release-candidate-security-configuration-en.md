---
updatedAt: "2026-12-13T09:36:40Z"
description: "After an Argo CD 3.5 upgrade, check repo-server connections and Git source signatures separately."
---

After an Argo CD 3.5 upgrade, check repo-server connections and Git source signatures separately. Mutual TLS authenticates the two peers. AppProject Source Integrity determines which sources to trust. Successful transport still leaves source policy enforcement to verify.

The June 16 `v3.5.0-rc1` prerelease introduced repo-server mTLS, CLI configuration for Source Integrity, and an ApplicationSet UI. The August 4 `v3.5.0` release also includes repo-server mTLS. The 3.5 docs describe configuring CA trust and certificates on the repo-server and its clients. Existing GnuPG signature verification needs to move to Source Integrity, with legacy configuration temporarily working with warnings. Helm 4.2.0 in 3.5 can render different resources from Helm 3.19.4 in 3.4 even with the same chart and values. [June 16 rc1 release](https://github.com/argoproj/argo-cd/releases/tag/v3.5.0-rc1) · [Release candidate announcement](https://blog.argoproj.io/argo-cd-v3-5-release-candidate-02b1fbf7b419) · [August 4 stable release](https://github.com/argoproj/argo-cd/releases/tag/v3.5.0) · [3.5 repo-server mTLS](https://argo-cd.readthedocs.io/en/release-3.5/operator-manual/mtls/) · [Upgrade from 3.4 to 3.5](https://argo-cd.readthedocs.io/en/release-3.5/operator-manual/upgrading/3.4-3.5/) · [InfoQ coverage](https://www.infoq.com/news/2026/06/argocd-supply-chain-security/) · [June 27 digest entry in Korean](/ko/digest/2026-06-27/#1-argo-cd-35-tightens-supply-chain-security-with-internal-mtls-and-source-integrity)

## Check both kinds of evidence on one release candidate

<figure><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 280 122" width="280" height="122" role="img" aria-label="Read transport, source, and render records → Check security evidence, then render diff → Hold or route for review" style="max-width:100%;height:auto;color:inherit"><title>Read transport, source, and render records → Check security evidence, then render diff → Hold or route for review</title><rect x="1" y="1" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="22" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">Read transport, source, and render records</text><path d="M140 33v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="45" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="66" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">Check security evidence, then render diff</text><path d="M140 77v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="89" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="110" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">Hold or route for review</text></svg><figcaption>Inspect rendering differences once transport and source-policy evidence is present.</figcaption></figure>

This fictional team checks projects that require both mTLS and Git signature verification. The first candidate shows a legacy warning and still needs its migration verified. The second has source policy evidence but lacks connection evidence. One of the last two candidates still has a render difference to review.

~~~python
candidates = [
    ("A", True, "legacy warning", False),
    ("B", False, "verified", False),
    ("C", True, "verified", True),
    ("D", True, "verified", False),
]
for name, mtls_verified, source_policy, render_diff in candidates:
    if not mtls_verified or source_policy != "verified":
        decision = "hold for security evidence"
    elif render_diff:
        decision = "review render diff"
    else:
        decision = "ready for rollout review"
    print(name, decision)
~~~

Running the fictional sample with `python3 argo-cd-release-candidate-security-configuration.py` on Python 3.13 produced this output.

~~~text
A hold for security evidence
B hold for security evidence
C review render diff
D ready for rollout review
~~~

For a real migration, inventory the existing signature requirements first. Compare renders from both versions with matching application namespace, chart, values, and Kubernetes API inputs. The code classifies fictional observations already collected. It checks no live cluster, certificates, signatures, or Helm renders.
