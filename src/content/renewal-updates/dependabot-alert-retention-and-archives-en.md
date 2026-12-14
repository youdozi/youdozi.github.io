---
updatedAt: "2026-12-14T00:31:55Z"
description: "Use an alert's closure date to decide whether to search the Dependabot UI and API or request an authorized archive export."
---

For an old Dependabot alert, look at its state and closure date. On June 30, 2026, GitHub announced that a cloud retention policy would start on September 25. Open alerts stay in the UI and API regardless of when they were created. Alerts closed for two years or more move to downloadable CSV archives. The announcement covers github.com and GitHub Enterprise Cloud. GitHub Enterprise Server is outside its scope. [June 30 retention policy](https://github.blog/changelog/2026-06-30-cloud-data-retention-policy-for-closed-security-alerts)

Suppose you look up four alerts on September 25, 2026 under the announced policy. They were all created in August 2023. This example uses calendar dates and makes no claim about a rollout time or time zone.

| Alert state | Closed on | Where to look |
| --- | --- | --- |
| Open | — | UI or API |
| Closed | September 26, 2024 | UI or API |
| Closed | September 25, 2024 | CSV archive |
| Closed | September 24, 2024 | CSV archive |

If an audit script stops finding the third alert, check when it was closed. An administrator or security manager can download archived alerts from the corresponding enterprise, organization, or repository security alerts page. GitHub says that it removes the alert data when the associated repository, organization, or account is deleted, or when an enterprise agreement ends. The table applies GitHub's published policy. No account rollout, API result, or archive download was tested. [Archive access and removal rules](https://github.blog/changelog/2026-06-30-cloud-data-retention-policy-for-closed-security-alerts)

[2026-07-01 digest entry in Korean](/ko/digest/2026-07-01/#1-upcoming-cloud-data-retention-policy-for-closed-security-alerts)
