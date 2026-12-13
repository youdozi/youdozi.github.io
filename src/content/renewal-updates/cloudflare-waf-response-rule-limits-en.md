---
updatedAt: "2026-12-13T04:42:42Z"
description: "Choose between managed response detection and a custom Cloudflare WAF rule, and account for the three rules per zone."
---

Use Cloudflare's managed response firewall to apply Cloudflare's signatures, or write a custom response rule when you have a condition based on fields such as the request path, response status, or headers. Cloudflare announced both on October 21, 2026 as part of full-transaction detection. All plans, including Free, have access to both. The available fields depend on the plan. [October 21 announcement](https://blog.cloudflare.com/full-transaction-waf/) · [Response firewall documentation](https://developers.cloudflare.com/waf/response-firewall/)

| Goal on a staging service | What to check |
| --- | --- |
| Confirm where managed protection applies | Check that the default response firewall ruleset covers the intended paths. A matching managed signature replaces the origin response with a block page. |
| Log successful responses on one API path | Combine the path with status 200 in a custom **Log** rule. Compare an ordinary request to that path with one to a different successful endpoint and check whether only the intended match appears in events. |
| Check whether an internal phrase appears in a response | Test the application response directly. Custom response rules cannot match `http.response.body.raw`. |

The launch announced Log and Block. The current documentation also lists `execute` for running default protections alongside custom rules. Each zone has three custom response rule slots on every plan, counting disabled rules. A zone with one `execute` rule has two slots left for Log or Block. The staging checks are examples based on the documentation. No requests or blocks were tested against a Cloudflare zone. [Response rule limits and actions](https://developers.cloudflare.com/waf/response-firewall/)

[October 24 English digest](/en/digest/2026-10-24/)
