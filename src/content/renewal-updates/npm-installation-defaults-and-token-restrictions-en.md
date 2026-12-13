---
updatedAt: "2026-12-13T09:37:53Z"
description: "A passing install job leaves a separate release decision."
---

A passing install job leaves a separate release decision. Check the npm CLI version, dependency origins, and install-script approvals first. Then check registry credentials and who approves publication.

The July 8 announcement and npm 12.0.0 release describe dependency install scripts being blocked by default and `allow-git` and `allow-remote` defaulting to `none`. The npm 12 install docs exempt tarballs on the same hostname as the configured registry from the remote URL restriction. Review each required dependency before allowing its scripts, then verify that the build can load any required native artifacts. An install can succeed with the script blocked and its artifact missing. [July 8 announcement](https://github.blog/changelog/2026-07-08-npm-install-time-security-and-gat-bypass2fa-deprecation) · [npm 12.0.0 release](https://github.com/npm/cli/releases/tag/v12.0.0) · [npm 12 install docs](https://docs.npmjs.com/cli/v12/commands/npm-install/)

On July 31 GitHub confirmed that npm granular access tokens configured to bypass 2FA had lost access to sensitive management actions. GitHub PATs, GitHub App tokens and `GITHUB_TOKEN` were outside that change. The September 18 stage-only token was opt-in. It lets automation stage a release for a maintainer to approve with 2FA. Both follow-ups give January 2027 as a target for removing direct publishing through existing bypass-2FA tokens. If you choose trusted publishing, check the support conditions for your CI provider and runner. [July 31 management restrictions](https://github.blog/changelog/2026-07-31-restricting-npm-bypass-2fa-granular-access-tokens/) · [September 18 stage-only token](https://github.blog/changelog/2026-09-18-stage-only-npm-tokens-for-safer-automation/) · [npm trusted publishing](https://docs.npmjs.com/trusted-publishers/)

In the hypothetical records, A lacks an approval for a required install script. B passed install review but has no transition plan for its legacy direct-publish token. C recorded both install review and a human release approver. The example reads a change record without running npm or handling tokens. [August 8 digest on the npm release workflow (in Korean)](/ko/digest/2026-08-08/)

<figure style="margin-inline:0">
<svg xmlns="http://www.w3.org/2000/svg" width="300" height="184" viewBox="0 0 300 184" style="max-width:100%;height:auto" role="img" aria-label="CI change plan → Check install approval → Check publish approval → Hold or proceed">
<title>CI change plan → Check install approval → Check publish approval → Hold or proceed</title>
<rect x="2" y="2" width="296" height="34" rx="6" fill="#eef5ff" stroke="#426995" />
<text x="150" y="24" text-anchor="middle" font-family="system-ui,sans-serif" font-size="14" fill="#172b46">CI change plan</text>
<path d="M150 38v9m-4-4 4 4 4-4" fill="none" stroke="#637995" stroke-width="1.5" />
<rect x="2" y="50" width="296" height="34" rx="6" fill="#eef5ff" stroke="#426995" />
<text x="150" y="72" text-anchor="middle" font-family="system-ui,sans-serif" font-size="14" fill="#172b46">Check install approval</text>
<path d="M150 86v9m-4-4 4 4 4-4" fill="none" stroke="#637995" stroke-width="1.5" />
<rect x="2" y="98" width="296" height="34" rx="6" fill="#eef5ff" stroke="#426995" />
<text x="150" y="120" text-anchor="middle" font-family="system-ui,sans-serif" font-size="14" fill="#172b46">Check publish approval</text>
<path d="M150 134v9m-4-4 4 4 4-4" fill="none" stroke="#637995" stroke-width="1.5" />
<rect x="2" y="146" width="296" height="34" rx="6" fill="#eef5ff" stroke="#426995" />
<text x="150" y="168" text-anchor="middle" font-family="system-ui,sans-serif" font-size="14" fill="#172b46">Hold or proceed</text>
</svg>
<figcaption>Read the hypothetical sample flow from top to bottom.</figcaption>
</figure>

The output below comes from running this hypothetical input with Python 3. The run checks the input data and decisions in the example.

~~~python
records = [
    ("A", False, True),
    ("B", True, False),
    ("C", True, True),
]

for project, install_reviewed, publish_approval_recorded in records:
    if not install_reviewed:
        action = "hold: review installation"
    elif not publish_approval_recorded:
        action = "hold: confirm publishing path"
    else:
        action = "ready for change review"
    print(project, action)
~~~

~~~text
A hold: review installation
B hold: confirm publishing path
C ready for change review
~~~

[Item in the 2026-07-09 date edition (in Korean)](/ko/digest/2026-07-09/#3-npm-install-time-security-and-gat-bypass2fa-deprecation)
