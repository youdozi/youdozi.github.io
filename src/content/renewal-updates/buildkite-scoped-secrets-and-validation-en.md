---
updatedAt: "2026-12-13T04:42:42Z"
description: "Use Buildkite's YAML validator before upload and check secret access separately in a staging job."
---

A Buildkite pipeline can pass YAML validation and still fail to receive a secret. The MCP server shipped `validate_pipeline` in v1.23.0 on September 28, 2026 (UTC). It checks the official schema locally without calling the Buildkite API. On September 29, Buildkite announced that users with pipeline edit and cluster management permissions could manage pipeline-scoped cluster secrets in pipeline settings. A policy can restrict access further by branch, queue, build source, or creator. [MCP server v1.23.0](https://github.com/buildkite/buildkite-mcp-server/releases/tag/v1.23.0) · [September 29 Buildkite announcement](https://buildkite.com/resources/changelog/414-manage-secrets-from-pipeline-settings/)

## Check schema, policy, and runtime

Suppose the staging pipeline `release-check` has the test secret `RELEASE_CHECK_TOKEN`, restricted to `main` and an approved queue. This YAML uses agent v3.106.0 or later and checks for a nonempty value without printing it. Buildkite's upload step turns `$$` into a literal dollar sign so the job shell resolves the variable at runtime. [Buildkite secrets](https://buildkite.com/docs/pipelines/security/secrets/buildkite-secrets) · [Secret access policies](https://buildkite.com/docs/pipelines/security/secrets/buildkite-secrets/access-policies) · [Upload interpolation](https://buildkite.com/docs/agent/cli/reference/pipeline)

```yaml
steps:
  - label: "Check release credential"
    command: 'test -n "$$RELEASE_CHECK_TOKEN"'
    secrets:
      - RELEASE_CHECK_TOKEN
```

| Staging check | Expected result |
| --- | --- |
| Validate the YAML, then run on the allowed branch and queue | The schema passes and the step succeeds when the secret is injected. |
| Replace the step list with `steps: true` | The validator reports a schema error with its location. |
| Use the original YAML on an excluded branch | The schema passes. The access policy prevents the job from receiving the secret. |

The `pipelines` toolset's validator does not resolve interpolation, plugin settings, step keys, dependency references, or dynamic uploads. The expected results follow the release notes and agent documentation. No Buildkite job or MCP validation was run. [Validation scope](https://github.com/buildkite/buildkite-mcp-server/releases/tag/v1.23.0)

[October 20 digest and the Buildkite item (Korean)](/ko/digest/2026-10-20/#1-buildkite-adds-scoped-secrets-and-new-agentic-ci-tools)
