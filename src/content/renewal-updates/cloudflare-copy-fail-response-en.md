---
updatedAt: "2026-12-13T09:37:53Z"
description: "Close a host’s patch record after verifying that it is running the kernel build identified as fixed by its distribution and that the service passes its health check."
---

Close a host’s patch record after verifying that it is running the kernel build identified as fixed by its distribution and that the service passes its health check. A host with the corrected package on disk and an older running kernel still needs a reboot check.

In its May 7 account, Cloudflare describes applying temporary mitigation and validating the corrected kernel in staging. On May 4 it resumed automated reboots at its normal pace. Its report of no impact describes its own environment. Ubuntu’s April 30 kmod notice covered temporary mitigation ahead of kernel updates. The later guidance calls for a reboot after the kernel update. Use your own distribution’s advisory to identify the fixed build. [Cloudflare response](https://blog.cloudflare.com/copy-fail-linux-vulnerability-mitigation/) · [Ubuntu temporary mitigation](https://ubuntu.com/security/notices/USN-8226-1) · [Ubuntu kernel update guidance](https://ubuntu.com/blog/copy-fail-vulnerability-fixes-available)

Record each host’s distribution and kernel flavor, advisory package build, running kernel after reboot, and service health result. In this hypothetical change record, A has only confirmed temporary mitigation. B has the corrected package installed and is still running the old kernel. Only C has the corrected kernel running and a passing service check. The example classifies operational records without probing a system or testing the mitigation.

<figure style="margin-inline:0">
<svg xmlns="http://www.w3.org/2000/svg" width="300" height="136" viewBox="0 0 300 136" style="max-width:100%;height:auto" role="img" aria-label="Host evidence → Check running kernel → Record patch status">
<title>Host evidence → Check running kernel → Record patch status</title>
<rect x="2" y="2" width="296" height="34" rx="6" fill="#eef5ff" stroke="#426995" />
<text x="150" y="24" text-anchor="middle" font-family="system-ui,sans-serif" font-size="14" fill="#172b46">Host evidence</text>
<path d="M150 38v9m-4-4 4 4 4-4" fill="none" stroke="#637995" stroke-width="1.5" />
<rect x="2" y="50" width="296" height="34" rx="6" fill="#eef5ff" stroke="#426995" />
<text x="150" y="72" text-anchor="middle" font-family="system-ui,sans-serif" font-size="14" fill="#172b46">Check running kernel</text>
<path d="M150 86v9m-4-4 4 4 4-4" fill="none" stroke="#637995" stroke-width="1.5" />
<rect x="2" y="98" width="296" height="34" rx="6" fill="#eef5ff" stroke="#426995" />
<text x="150" y="120" text-anchor="middle" font-family="system-ui,sans-serif" font-size="14" fill="#172b46">Record patch status</text>
</svg>
<figcaption>Read the hypothetical sample flow from top to bottom.</figcaption>
</figure>

The output below comes from running this hypothetical input with Python 3. The run checks the input data and decisions in the example.

~~~python
records = [
    ("A", False, False, True, False),
    ("B", True, False, True, False),
    ("C", True, True, False, True),
]

for host, installed, running, mitigated, healthy in records:
    if running:
        status = "verified" if healthy else "check service"
    elif installed:
        status = "check reboot"
    else:
        status = "temporary mitigation" if mitigated else "patch pending"
    print(host, status)
~~~

~~~text
A temporary mitigation
B check reboot
C verified
~~~

[Item in the 2026-05-08 date edition (in Korean)](/ko/digest/2026-05-08/#3-how-cloudflare-responded-to-the-copy-fail-linux-vulnerability)
