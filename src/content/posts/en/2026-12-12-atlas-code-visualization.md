---
{
  "title": "Where did Claude make changes? Mapping the scope of a PR with Atlas",
  "description": "Use the Atlas plugin for Claude Code to find which components a PR touches and decide what to check in the diff and failure-path tests for a hypothetical order cancellation.",
  "language": "en",
  "translationKey": "2026-12-12-atlas-code-visualization",
  "routeSlug": "2026-12-12-atlas-code-visualization",
  "kind": "post",
  "publishedAt": "2026-12-12T15:34:29+09:00",
  "categories": ["ai"],
  "tags": ["claude-code", "code-review", "code-visualization"],
  "reviewedAt": "2026-12-12",
  "reviewStatus": "source-audited",
  "reviewScope": "I compared the Pi write-up featured on GeekNews with the public Atlas and Pi documentation. The order cancellation PR is hypothetical. The review did not include installing Atlas or generating a map.",
  "reviewSources": [
    "https://github.com/papapitufo/atlas",
    "https://github.com/papapitufo/atlas#how-it-works",
    "https://www.robimoller.com/blog/article/2026/12/visualizing-code-helps-a-lot",
    "https://github.com/earendil-works/pi#packages",
    "https://github.com/earendil-works/pi/blob/main/packages/agent/README.md",
    "https://github.com/papapitufo/atlas#what-you-can-do",
    "https://news.hada.io/topic?id=38794"
  ]
}
---

A PR that adds order cancellation changes 20 files. GitHub’s file list tells you that the controller, the payment integration code, and a batch job changed. To start the review, you need to see how those changes fit together. How do the three areas connect in the cancellation flow, and which boundary should you check first?

**Atlas** is a Claude Code plugin that maps a repository as expandable boxes connected by lines. Selecting commits highlights the components they touch. When AI changes several files at once, the map can help you decide which ones to open first. [Official Atlas repository](https://github.com/papapitufo/atlas)

## Claude groups the files and the builder reads relationships from the code

Atlas builds the map in two stages. First, Claude groups files by role and gives each component a name and description. Then the builder reads `import` statements, database tables it can recognize, external services, and Git history, and adds that information to the map. Double-click a box to see smaller components and files. [How Atlas works](https://github.com/papapitufo/atlas#how-it-works)

When reading the map, check what the box names refer to and what each arrow represents. If an `Orders → Payments` arrow comes from an `import` for a payment client, the arrow tells you that the dependency exists in the code. To see **whether an order cancellation request actually calls the payment API**, open the entry point and check the conditions under which the call runs. Following each arrow to the code behind it helps turn a broad view into specific review questions.

## What the map answered in Pi and when the CLI was needed

Robi Möller applied Atlas to **Pi**, an open-source agent tool. The top-level view showed the main components and external connections. Opening the Pi box revealed how the internals were organized around the CLI. The map narrowed the search that far. When Möller asked where exactly the main agent loop was, the visualization had too little information to answer readily, so he asked again in the Claude Code CLI. [Möller’s write-up on using Atlas with Pi](https://www.robimoller.com/blog/article/2026/12/visualizing-code-helps-a-lot)

Pi’s package descriptions offer the next clue. The official repository describes `pi-ai` as an API for connecting to multiple model providers and `pi-agent-core` as the runtime that manages tool calls and state. If you are looking for the loop’s entry point, start with the `pi-agent-core` documentation and trace it to the call site in the CLI. [Pi packages](https://github.com/earendil-works/pi#packages) · [Pi agent runtime documentation](https://github.com/earendil-works/pi/blob/main/packages/agent/README.md)

## Start a PR review at the boundaries the changes cross

In the Git timeline at the bottom of Atlas, you can select one or more commits to see which boxes changed. With the plugin’s hooks in use, turns in which Claude changed code appear in a separate row, and you can inspect edits before they are committed. Turns help you check the scope of edits you delegated to Claude. A commit range helps you review the changes included in a PR. [What Atlas can do](https://github.com/papapitufo/atlas#what-you-can-do)

For the order cancellation PR, first open **the code that changes the order status**, **the code that asks the external payment service to cancel the payment**, and **the code that retries after a failure**. Then consider what happens if the payment cancellation succeeds but saving the order status fails. How does a retry handle the already-canceled payment? To answer that, check the diff of the changed files and the tests for that failure path. Once you have checked those three boxes, you have enough context to read the remaining files and see which behavior they affect.

![Select the PR commits and open the order status, payment cancellation, and retry code. Read the diff and tests for the case where payment cancellation succeeds but saving the order status fails, then check how a retry handles the already-canceled payment.](/assets/img/architecture/atlas-pr-review-en.svg)

The diagram and pseudocode below show the order in which a reviewer would check the hypothetical PR.

```text
Select the PR’s commit range
Open the code for order status changes, external payment cancellation, and retries
Assume payment cancellation succeeds and saving the order status fails
Read the diff of the changed files and the tests for that failure path
Check how a retry handles the already-canceled payment
```

Before sharing a generated map with your team, check whether the shared copy includes source code. The Atlas documentation says the output can contain source code used by the question feature. The build option `--no-source` omits it. [Atlas sharing and build options](https://github.com/papapitufo/atlas#how-it-works)

I wrote this article by comparing the Pi write-up featured on GeekNews with the public Atlas and Pi documentation. The order cancellation PR is a hypothetical example of how to sequence a review. I did not install Atlas or generate a map for this article. [GeekNews post](https://news.hada.io/topic?id=38794)
