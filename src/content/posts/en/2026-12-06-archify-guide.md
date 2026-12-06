---
{
  "title": "How to use Archify to build architecture diagrams with traceable code evidence",
  "description": "See how Archify v3.3.5 builds diagrams from repository evidence, try an example prompt for an order creation API, and learn what to verify in review.",
  "language": "en",
  "translationKey": "2026-12-06-archify-guide",
  "routeSlug": "2026-12-06-archify-guide",
  "kind": "post",
  "publishedAt": "2026-12-06T23:08:33+09:00",
  "categories": [
    "ai"
  ],
  "tags": [
    "archify",
    "architecture-diagram",
    "ai-agent"
  ],
  "reviewedAt": "2026-12-06",
  "reviewStatus": "source-audited",
  "reviewScope": "Verification scope. I compared the documentation, example JSON, and generated HTML source for v3.3.5, released on December 6, 2026. The prompt above is an example. The review did not include installing Archify, generating a new diagram, or testing its interactions in a browser.",
  "reviewSources": [
    "https://github.com/tt-a1i/archify",
    "https://github.com/tt-a1i/archify/blob/v3.3.5/archify/references/repository-authoring.md",
    "https://github.com/tt-a1i/archify/blob/v3.3.5/archify/SKILL.md",
    "https://github.com/tt-a1i/archify/blob/v3.3.5/archify/references/delivery-contract.md",
    "https://github.com/tt-a1i/archify/blob/v3.3.5/examples/archify-repo.architecture.json",
    "https://github.com/tt-a1i/archify/blob/v3.3.5/examples/archify-repo.html",
    "https://archify.si/",
    "https://github.com/tt-a1i/archify/blob/v3.3.5/README.md",
    "https://github.com/tt-a1i/archify/blob/v3.3.5/README.md#1-install",
    "https://github.com/tt-a1i/archify/releases/tag/v3.3.5"
  ]
}
---

When you sketch the structure of an order API for a teammate, you might start with an arrow between the controller and the database. The important questions come up in review. Where exactly is the order saved? Which branch runs when payment fails? **Archify is an open-source skill that takes the code and configuration an AI coding agent reads and turns them into interactive HTML for exploring components and their connections.** On a diagram based on code, you can also record which commit and files support what you drew. [Archify repository](https://github.com/tt-a1i/archify) · [Guide to citing repository evidence](https://github.com/tt-a1i/archify/blob/v3.3.5/archify/references/repository-authoring.md)

## The agent reads the structure and the renderer draws the diagram

Archify works with Claude Code, Codex CLI, Cursor, OpenCode, and other agents. The agent reads the requirements or repository and describes the components and connections in a **JSON intermediate representation (IR)**. The renderer generates HTML from that JSON. The `finalize` command delivers the result after schema validation, HTML generation, artifact checks, and browser checks. [Archify skill definition](https://github.com/tt-a1i/archify/blob/v3.3.5/archify/SKILL.md) · [Delivery contract](https://github.com/tt-a1i/archify/blob/v3.3.5/archify/references/delivery-contract.md)

![Successful delivery flow. Requirements or repository → Agent writes the JSON IR → Validate the schema → Generate the HTML → Check the artifact → Check it in a browser → Deliver interactive HTML.](/assets/img/architecture/archify-guide-en.svg)

The official example includes JSON describing Archify itself and the corresponding rendered HTML. A look at the JSON for `v3.3.5` shows 11 `components` and 10 `connections`. The matching HTML contains its scripts inline and has no script tags with an external `src`. According to the official documentation, viewers can open the HTML in a browser without installing Archify. Links to external documentation require a network connection. [Example JSON](https://github.com/tt-a1i/archify/blob/v3.3.5/examples/archify-repo.architecture.json) · [Matching HTML](https://github.com/tt-a1i/archify/blob/v3.3.5/examples/archify-repo.html) · [Official demo](https://archify.si/)

## Decide what question the diagram should answer

Archify supports ten diagram types. Even for the same order feature, the right type depends on what the reader wants to know. [Diagram types and schemas](https://github.com/tt-a1i/archify/blob/v3.3.5/archify/SKILL.md)

| Question | Diagram type | What to show |
|---|---|---|
| Which service owns orders, and what does it depend on? | Architecture | Order API, service, repository, external integrations, and boundaries |
| In what order do the calls happen when an order comes in? | Sequence | Call order, success response, and failure branch |
| Under what conditions does an order move to the canceled state? | State transition | Transition conditions, retries, and terminal states |
| How do orders relate to order items? | ERD | Primary and foreign keys, and relationship cardinalities |

If you need to answer several questions together, an **Explainer** can put conclusions, tables, code, and diagrams in one HTML file. Use **Architecture Diagnosis** to examine dependency cycles or coupling in a repository, and a **PR walkthrough** to explain changed call paths during a PR review. [Official Archify README](https://github.com/tt-a1i/archify/blob/v3.3.5/README.md)

## Example exercise · Diagram one path through the order creation API

Follow the official installation guide to add Archify to your agent. If you want to try it in one project first, you can scope the installation to that project. Once it is installed, pick a single entry point you can review, such as order creation, before diagramming the whole repository. Here is an example prompt for a Spring Boot repository. [Official installation guide](https://github.com/tt-a1i/archify/blob/v3.3.5/README.md#1-install)

```text
Use Archify to create a sequence diagram for this repository's order creation API.

At the current commit, trace the order creation endpoint through the point
where the order is saved and on to the HTTP response. Include the success
path and one failure branch you can verify in the code.

Link each major call and branch to its supporting file and line range.
If there is an external payment call, locate the code that actually makes it.
If you only find configuration or cannot verify the implementation, mark that.

Read the application code without editing it. Deliver the diagram JSON and HTML.
```

When you get the diagram, **check two arrows against the source first**. Start with the order write and check that it leads to the actual write method or SQL. Next, check that the failure path uses the same condition and returns the same result as the code. Archify's repository authoring guide ties evidence to a specific commit. If the diagram needs to explain uncommitted changes, check separately which parts refer to code still in the working tree. [Guide to citing repository evidence](https://github.com/tt-a1i/archify/blob/v3.3.5/archify/references/repository-authoring.md)

## What the checks establish and what to verify in review

Passing checks show that the artifact met the schema and rendering requirements. To use the diagram as design evidence, review whether the cited code runs under the actual configuration and whether the diagram covers the write and failure branches. For example, the configuration may register a payment client. Open the call site to verify whether the order creation path actually uses it. [Delivery contract](https://github.com/tt-a1i/archify/blob/v3.3.5/archify/references/delivery-contract.md) · [Guide to citing call-path evidence](https://github.com/tt-a1i/archify/blob/v3.3.5/archify/references/repository-authoring.md)

*Verification scope. I compared the documentation, example JSON, and generated HTML source for `v3.3.5`, released on December 6, 2026. The prompt above is an example. The review did not include installing Archify, generating a new diagram, or testing its interactions in a browser.* [v3.3.5 release](https://github.com/tt-a1i/archify/releases/tag/v3.3.5)
