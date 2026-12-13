---
updatedAt: "2026-12-13T09:42:46Z"
description: "Remediation for the eMudhra incident needs the trust policy of each process that verifies certificates."
---

Remediation for the eMudhra incident needs the trust policy of each process that verifies certificates. Cloudflare’s October 20, 2026 notice says it learned around 17:00 UTC on October 19 that keys for eight intermediates were compromised. The Tunnel version named in that notice was cloudflared 2026.10.2, with redeployment of the fixed image for container users. For applications, determine whether the HTTP library, runtime, OS or a custom CA bundle governs verification. [October 20 incident notice](https://blog.cloudflare.com/emudhra-certificate-compromise/) · [cloudflared 2026.10.2 release](https://github.com/cloudflare/cloudflared/releases/tag/2026.10.2) The Go release history records fixes for the same incident in Go 1.27.3 and 1.26.10 on October 19. If updating Go is your mitigation, confirm that the running binary was rebuilt and redeployed with the patch. [Go release history](https://go.dev/doc/devel/release#go1.27.minor)

[Original daily digest item (in Korean)](/ko/digest/2026-10-21/#1-8-emudhra-certificates-are-compromised-heres-what-you-need-to-know)

## Evidence for each sample client

<figure><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 280 122" width="280" height="122" role="img" aria-label="Sample client inventory → Check verifier and update record → Assign outstanding actions" style="max-width:100%;height:auto;color:inherit"><title>Sample client inventory → Check verifier and update record → Assign outstanding actions</title><rect x="1" y="1" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="22" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">Sample client inventory</text><path d="M140 33v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="45" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="66" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">Check verifier and update record</text><path d="M140 77v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="89" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="110" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">Assign outstanding actions</text></svg><figcaption>Use the policy loaded by each process, including within the same team.</figcaption></figure>

~~~python
clients = [
    ("browser", "managed policy", "desktop", True),
    ("worker", "bundled CA", "application", False),
    ("tunnel", "running image", "platform", False),
]

for name, verifier, owner, confirmed in clients:
    action = "record scope" if confirmed else f"ask {owner} for deployment evidence"
    print(f"{name}: {verifier}, {action}")
~~~

Save the sample as `emudhra-certificate-trust-review.py` and run `python3 emudhra-certificate-trust-review.py`. This is the output from Python 3.13.

~~~text
browser: managed policy, record scope
worker: bundled CA, ask application for deployment evidence
tunnel: running image, ask platform for deployment evidence
~~~

A managed browser’s verified policy does not cover a worker with a bundled CA store. The worker owner checks the bundle in the running image and its rollout history. The platform owner checks the Tunnel’s running image digest and version. When a certificate error occurs, keep verification enabled and compare the server chain with the policy the client loads. The sample assigns evidence requests without validating certificates or connecting to a network.
