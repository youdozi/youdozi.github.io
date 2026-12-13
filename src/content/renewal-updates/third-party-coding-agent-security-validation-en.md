---
updatedAt: "2026-12-13T09:36:40Z"
description: "To confirm that repository CI checked a dependency changed by a third-party coding agent, match the required check to the current PR commit."
---

To confirm that repository CI checked a dependency changed by a third-party coding agent, match the required check to the current PR commit. The agent’s session log can explain what the agent inspected.

On June 9, GitHub announced general availability of security validation for supported third-party agents working in repositories. CodeQL, checks of new dependencies against the GitHub Advisory Database, and secret scanning follow the repository’s Copilot validation-tool settings. The announcement says validation is on by default and doesn’t require a GitHub Advanced Security license. If it finds an issue, the agent attempts a fix before finalizing the PR. GitHub’s current Copilot cloud agent docs also describe human review. The check name and approval criteria in this example belong to a fictional repository. [June 9 GitHub announcement](https://github.blog/changelog/2026-06-09-security-validation-for-third-party-coding-agents) · [Copilot cloud agent documentation](https://docs.github.com/en/copilot/concepts/security-governance-and-network-settings/risks-and-mitigations) · [CLI review article](/en/digest/2026-06-11-copilot-cli-security-review-preview/) · [App review article](/en/digest/2026-07-15-copilot-app-security-review-preview/) · [June 10 digest entry in Korean](/ko/digest/2026-06-10/#3-security-validation-for-third-party-coding-agents)

## Match the required check to the PR

<figure><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 280 122" width="280" height="122" role="img" aria-label="Read current commit and CI record → Match required check, commit, result → Request run, investigate, or review" style="max-width:100%;height:auto;color:inherit"><title>Read current commit and CI record → Match required check, commit, result → Request run, investigate, or review</title><rect x="1" y="1" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="22" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">Read current commit and CI record</text><path d="M140 33v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="45" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="66" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">Match required check, commit, result</text><path d="M140 77v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="89" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="110" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">Request run, investigate, or review</text></svg><figcaption>A successful dependency check on the current commit sends the PR to review.</figcaption></figure>

Assume every agent report says “fix attempted.” The first PR has no dependency-check record. The second has a success record for an earlier commit. The last PR has a successful check on its current commit, so this policy sends it to human review.

~~~python
pull_requests = [
    ("A", "r2", None),
    ("B", "r2", ("r1", "success")),
    ("C", "r2", ("r2", "failure")),
    ("D", "r2", ("r2", "success")),
]
for label, head, dependency_check in pull_requests:
    if dependency_check is None or dependency_check[0] != head:
        result = "need current check"
    elif dependency_check[1] != "success":
        result = "investigate failure"
    else:
        result = "ready for human review"
    print(label, result)
~~~

Running the fictional sample with `python3 third-party-coding-agent-security-validation.py` on Python 3.13 produced this output.

~~~text
A need current check
B need current check
C investigate failure
D ready for human review
~~~

A missing run calls for a check on the current commit. A failed run calls for inspecting the failure and follow-up changes. The CLI article compares the pre-commit review scope with the final change set. The app article follows findings handed to another team. This sample classifies PR records without analyzing source code or dependencies.
