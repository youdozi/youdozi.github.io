---
updatedAt: "2026-12-14T00:31:55Z"
description: "Use an organization’s Code Security assessment to assign the first fix without double-counting findings."
---

On April 8 GitHub announced a free Code Security risk assessment for organization admins and security managers. The report groups findings by severity, rule type and language and highlights where Copilot Autofix can suggest changes.

## Why the severity and language totals overlap

In a fictional review list, A and B belong to Java and C to Python. A and C are high severity while B is medium. Adding two high-severity findings to two Java findings gives four because A appears twice. Three distinct findings match either condition. Only A matches both.

If the Java team starts with high severity, check A’s rule and owning repository before opening its first task. Route C to the Python owner. Separate summary totals alone cannot tell you the size of the intersection. Match the individual records before allocating staff.

[2026-04-09 digest entry in Korean](/ko/digest/2026-04-09/#4-code-security-risk-assessment-available-for-organizations)
