---
updatedAt: "2026-12-13T09:37:53Z"
description: "Approve the database transition and new feature rollout separately in a GitLab 19.0 change plan."
---

Approve the database transition and new feature rollout separately in a GitLab 19.0 change plan. A Self-Managed installation on PostgreSQL 16 needs database work before installing 19.0. PostgreSQL 17 meets the minimum, and the application upgrade still requires checking mandatory stops and completion of background migrations. [May 21 GitLab 19.0 announcement](https://about.gitlab.com/press/releases/2026-05-21-gitlab-19-extends-intelligent-orchestration-to-close-the-gap-between-writing-code-and-shipping-it/) · [19.0 release notes](https://docs.gitlab.com/releases/19/gitlab-19-0-released/) · [Upgrade paths](https://docs.gitlab.com/update/upgrade_paths/)

In the 19.0 release, Secrets Manager was an open beta for Premium and Ultimate on GitLab.com and Self-Managed. SBOM-based dependency scanning reached general availability on Ultimate across GitLab.com, Self-Managed, and Dedicated. GitLab cautioned that the Secrets Manager beta might not be ready for production. The sample covers four hypothetical Self-Managed installations. A uses PostgreSQL 16. B uses 17 and has an unverified path. C has verified the path and has Premium, so it can evaluate the beta. D has verified the path and has Ultimate, so it can assess both features at their respective stages. The path flag stands for checked upgrade stops and migrations. Record OS support, backup, and recovery checks separately in a real change plan. [19.0 feature and support conditions](https://docs.gitlab.com/releases/19/gitlab-19-0-released/)

GitLab later made Secrets Manager generally available in 19.5 on October 15. The current Self-Managed administration docs require GitLab Runner 19.0 or later for jobs using the feature. The sample still uses 19.0 as the target version for its feature decisions. [19.5 release notes](https://docs.gitlab.com/releases/19/gitlab-19-5-released/) · [Self-Managed administration docs](https://docs.gitlab.com/administration/secrets_manager/)

<figure style="margin-inline:0">
<svg xmlns="http://www.w3.org/2000/svg" width="300" height="136" viewBox="0 0 300 136" style="max-width:100%;height:auto" role="img" aria-label="Change plan → Check database and path → Features to review by tier">
<title>Change plan → Check database and path → Features to review by tier</title>
<rect x="2" y="2" width="296" height="34" rx="6" fill="#eef5ff" stroke="#426995" />
<text x="150" y="24" text-anchor="middle" font-family="system-ui,sans-serif" font-size="14" fill="#172b46">Change plan</text>
<path d="M150 38v9m-4-4 4 4 4-4" fill="none" stroke="#637995" stroke-width="1.5" />
<rect x="2" y="50" width="296" height="34" rx="6" fill="#eef5ff" stroke="#426995" />
<text x="150" y="72" text-anchor="middle" font-family="system-ui,sans-serif" font-size="14" fill="#172b46">Check database and path</text>
<path d="M150 86v9m-4-4 4 4 4-4" fill="none" stroke="#637995" stroke-width="1.5" />
<rect x="2" y="98" width="296" height="34" rx="6" fill="#eef5ff" stroke="#426995" />
<text x="150" y="120" text-anchor="middle" font-family="system-ui,sans-serif" font-size="14" fill="#172b46">Features to review by tier</text>
</svg>
<figcaption>Read the hypothetical sample flow from top to bottom.</figcaption>
</figure>

The output below comes from running this hypothetical input with Python 3. The run checks the input data and decisions in the example.

~~~python
plans = [
    ("A", 16, True, "Ultimate"),
    ("B", 17, False, "Ultimate"),
    ("C", 17, True, "Premium"),
    ("D", 17, True, "Ultimate"),
]

for site, postgres_major, path_checked, tier in plans:
    if postgres_major < 17:
        action = "hold: database"
    elif not path_checked:
        action = "hold: upgrade path"
    else:
        action = "review Secrets Manager beta"
        if tier == "Ultimate":
            action += " and SBOM scanning GA"
    print(site, action)
~~~

~~~text
A hold: database
B hold: upgrade path
C review Secrets Manager beta
D review Secrets Manager beta and SBOM scanning GA
~~~

[Item in the 2026-06-20 date edition (in Korean)](/ko/digest/2026-06-20/#6-gitlab-190-embeds-agentic-ai-in-secrets-merge-requests-and-supply-chain-security)
