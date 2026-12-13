---
updatedAt: "2026-12-13T08:29:17Z"
description: "Compare the base and changes recorded before review with the final commit candidate."
---

Before attaching a pre-commit review to a final change set, compare the base revision and changes recorded at review time with the final candidate. Editing a file again, adding a file, or changing the base revision calls for a fresh look at the changed scope before counting that review against the final set.

On June 10, GitHub announced Copilot CLI's `/security-review` in public preview as an experimental command that reviewed current local changes before commit with experimental mode enabled. The current CLI reference also describes its scope as active local code changes. That description alone cannot establish that the tool reviewed the same files as the final commit candidate. [June 10 CLI announcement](https://github.blog/changelog/2026-06-10-dedicated-security-review-command-now-available-in-copilot-cli) · [Current CLI command reference](https://docs.github.com/en/copilot/reference/copilot-cli-reference/cli-command-reference) · [June 11 digest entry in Korean](/ko/digest/2026-06-11/#4-dedicated-security-review-command-now-available-in-copilot-cli)

## Compare the reviewed snapshot with the commit candidate

<figure><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 280 122" width="280" height="122" role="img" aria-label="Record reviewed base and changes → Compare fingerprints → Same scope or review again" style="max-width:100%;height:auto;color:inherit"><title>Record reviewed base and changes → Compare fingerprints → Same scope or review again</title><rect x="1" y="1" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="22" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">Record reviewed base and changes</text><path d="M140 33v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="45" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="66" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">Compare fingerprints</text><path d="M140 77v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="89" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="110" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">Same scope or review again</text></svg><figcaption>A changed file, added file, or different base puts the final set outside the recorded review scope.</figcaption></figure>

The example uses fictional snapshots recorded by a team. It serializes the base and per-path change strings consistently to produce a fingerprint. It compares a changed file at the same path, an added file, and a different base with otherwise identical changes.

~~~python
from hashlib import sha256
from json import dumps

reviewed = {"base": "base-A", "files": {"checkout.conf": "+label=ready"}}
candidates = {
    "unchanged": reviewed,
    "changed": {"base": "base-A", "files": {"checkout.conf": "+label=queued"}},
    "added": {"base": "base-A", "files": {
        "checkout.conf": "+label=ready", "worker.conf": "+jobs=2",
    }},
    "rebased": {"base": "base-B", "files": reviewed["files"]},
}

def fingerprint(snapshot):
    encoded = dumps(snapshot, sort_keys=True, separators=(",", ":")).encode("utf-8")
    return sha256(encoded).hexdigest()

for name, candidate in candidates.items():
    if fingerprint(candidate) == fingerprint(reviewed):
        result = "same scope"
    else:
        result = "review scope changed"
    print(f"{name}: {result}")
~~~

Running `python3 copilot-cli-security-review-preview.py` on Python 3.13 produced this output.

~~~text
unchanged: same scope
changed: review scope changed
added: review scope changed
rebased: review scope changed
~~~

Record the base revision and changes the reviewer actually checked. Compare the final commit candidate with that record. If the reviewed scope was never recorded, leave the match unconfirmed. Matching fingerprints provide evidence about review inputs. Security conclusions require their own evidence. For a handoff from the app's active workstream, announced in public preview on July 14, see [the Copilot app security review example](/en/digest/2026-07-15-copilot-app-security-review-preview/) for recording evidence and routing findings.
