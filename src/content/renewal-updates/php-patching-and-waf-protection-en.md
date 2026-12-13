---
updatedAt: "2026-12-13T09:37:53Z"
description: "Close the PHP patch task after confirming the package build running in the workers that serve web requests."
---

Close the PHP patch task after confirming the package build running in the workers that serve web requests. Record WAF deployment scope and exceptions separately. An updated shell PHP binary leaves web-worker patch status unverified.

PHP’s October 21 advisory lists 8.5.12, 8.4.27, 8.3.36, and 8.2.35 as the upstream fixes for CVE-2026-109618 and CVE-2026-109619. For distribution packages, match the running build against the distribution’s notice. Cloudflare’s October 23 update covers a separate issue, CVE-2026-115560. It limits the WAF rule’s coverage of known attempts to the default `session.upload_progress.name`. On November 19 the PHP project listed 8.5.13, 8.4.28, 8.3.37, and 8.2.36 as patched for that follow-up issue. [PHP October advisory](https://www.php.net/archive/2026.php) · [Cloudflare notice and October 23 update](https://blog.cloudflare.com/php-vulnerabilities-waf-protection/) · [PHP November 19 advisory](https://github.com/php/php-src/security/advisories/GHSA-658j-r8rw-q6mx)

In these hypothetical change records, A verified WAF deployment and has no web-worker build evidence. B verified the worker patch but uses a custom upload-progress field outside the scope of the October 23 rule. C checked both records against their respective notices. The example takes a patch assessment for the CVEs under review and makes no calls to a web server or WAF. After replacing workers, verify ordinary uploads and check which paths the WAF rules cover. [October 24 WAF edition](/en/digest/2026-10-24-cloudflare-waf-response-rule-limits/)

<figure style="margin-inline:0">
<svg xmlns="http://www.w3.org/2000/svg" width="300" height="184" viewBox="0 0 300 184" style="max-width:100%;height:auto" role="img" aria-label="Change record → Assess worker patch → Assess follow-up rule scope → Record both statuses">
<title>Change record → Assess worker patch → Assess follow-up rule scope → Record both statuses</title>
<rect x="2" y="2" width="296" height="34" rx="6" fill="#eef5ff" stroke="#426995" />
<text x="150" y="24" text-anchor="middle" font-family="system-ui,sans-serif" font-size="14" fill="#172b46">Change record</text>
<path d="M150 38v9m-4-4 4 4 4-4" fill="none" stroke="#637995" stroke-width="1.5" />
<rect x="2" y="50" width="296" height="34" rx="6" fill="#eef5ff" stroke="#426995" />
<text x="150" y="72" text-anchor="middle" font-family="system-ui,sans-serif" font-size="14" fill="#172b46">Assess worker patch</text>
<path d="M150 86v9m-4-4 4 4 4-4" fill="none" stroke="#637995" stroke-width="1.5" />
<rect x="2" y="98" width="296" height="34" rx="6" fill="#eef5ff" stroke="#426995" />
<text x="150" y="120" text-anchor="middle" font-family="system-ui,sans-serif" font-size="14" fill="#172b46">Assess follow-up rule scope</text>
<path d="M150 134v9m-4-4 4 4 4-4" fill="none" stroke="#637995" stroke-width="1.5" />
<rect x="2" y="146" width="296" height="34" rx="6" fill="#eef5ff" stroke="#426995" />
<text x="150" y="168" text-anchor="middle" font-family="system-ui,sans-serif" font-size="14" fill="#172b46">Record both statuses</text>
</svg>
<figcaption>Read the hypothetical sample flow from top to bottom.</figcaption>
</figure>

The output below comes from running this hypothetical input with Python 3. The run checks the input data and decisions in the example.

~~~python
records = [
    ("A", False, True, True),
    ("B", True, True, False),
    ("C", True, True, True),
]

for site, worker_patch_verified, waf_deployed, default_field in records:
    patch = "patch verified" if worker_patch_verified else "check worker build"
    if not default_field:
        waf = "outside documented rule scope"
    elif waf_deployed:
        waf = "matches documented rule conditions"
    else:
        waf = "check WAF deployment"
    print(site, patch, "/", waf)
~~~

~~~text
A check worker build / matches documented rule conditions
B patch verified / outside documented rule scope
C patch verified / matches documented rule conditions
~~~

[Item in the 2026-10-22 date edition (in Korean)](/ko/digest/2026-10-22/#1-cloudflare-deploys-protections-against-php2shell-vulnerability)
