---
updatedAt: "2026-12-13T09:37:53Z"
description: "When two teams reach different conclusions about a tool, first compare the documentation revision they read and the settings they approved."
---

When two teams reach different conclusions about a tool, first compare the documentation revision they read and the settings they approved. Arm’s May 28 Metis announcement describes its design around project-specific context. The November 30 `metis-v2.1.0` release and the README at its commit document a later snapshot. A default-branch README read in November cannot establish what shipped in May. These sources do not establish comparative detection performance. [Arm announcement](https://newsroom.arm.com/blog/arm-metis-agentic-ai-security) · [2.1.0 release](https://github.com/arm/metis/releases/tag/metis-v2.1.0) · [README pinned to a commit](https://github.com/arm/metis/blob/217297b5a6dcd9a7445ecda93b0a1cf038dcadb3/README.md)

An adoption record should name the date and commit reviewed, which code the review covers, what data may be sent to a model, and who approved that scope. In the example, A saved only a moving default-branch link. B pinned the revision but lacks approval to send repository content outside the team’s environment. C has both records and can move on to document review. The example checks hypothetical records without scanning code or calling a model.

<figure style="margin-inline:0">
<svg xmlns="http://www.w3.org/2000/svg" width="300" height="136" viewBox="0 0 300 136" style="max-width:100%;height:auto" role="img" aria-label="Review records → Check revision and approval → Review status">
<title>Review records → Check revision and approval → Review status</title>
<rect x="2" y="2" width="296" height="34" rx="6" fill="#eef5ff" stroke="#426995" />
<text x="150" y="24" text-anchor="middle" font-family="system-ui,sans-serif" font-size="14" fill="#172b46">Review records</text>
<path d="M150 38v9m-4-4 4 4 4-4" fill="none" stroke="#637995" stroke-width="1.5" />
<rect x="2" y="50" width="296" height="34" rx="6" fill="#eef5ff" stroke="#426995" />
<text x="150" y="72" text-anchor="middle" font-family="system-ui,sans-serif" font-size="14" fill="#172b46">Check revision and approval</text>
<path d="M150 86v9m-4-4 4 4 4-4" fill="none" stroke="#637995" stroke-width="1.5" />
<rect x="2" y="98" width="296" height="34" rx="6" fill="#eef5ff" stroke="#426995" />
<text x="150" y="120" text-anchor="middle" font-family="system-ui,sans-serif" font-size="14" fill="#172b46">Review status</text>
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

for team, pinned_readme, approved_data_scope in records:
    if not pinned_readme:
        status = "pin source"
    elif not approved_data_scope:
        status = "confirm data scope"
    else:
        status = "continue document review"
    print(team, status)
~~~

~~~text
A pin source
B confirm data scope
C continue document review
~~~

[Item in the 2026-05-31 date edition (in Korean)](/ko/digest/2026-05-31/#1-arm-open-sources-metis-an-ai-security-framework-outperforming-traditional-sast-tools)
