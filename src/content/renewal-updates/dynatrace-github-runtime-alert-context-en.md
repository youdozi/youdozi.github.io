---
updatedAt: "2026-12-14T00:31:55Z"
description: "Compare image identity and observation time to decide which of two alerts from the same repository to review first."
---

On April 7 GitHub announced general availability for GitHub Enterprise Cloud customers of Dynatrace runtime context for prioritizing GitHub Advanced Security alerts. It brings deployed artifacts and runtime risk in Kubernetes into the review.

## A gap in observations after a rollout

Suppose two alerts for an order service have the same severity. Image A matches the production deployment record and has observations after the rollout. Image B was built yesterday, and its relationship to today’s deployment is unclear.

Schedule the fix for A with the service owner first. Trace B through the build records to identify the environments that received it. If the last observation was at 09:00 and the rollout was at 09:10, the observation cannot establish what ran after the change. Keep an owner and a follow-up time for B until new evidence arrives. This is an example of a team review process. GitHub’s internal scoring is outside its scope.

[2026-04-08 digest entry in Korean](/ko/digest/2026-04-08/#1-prioritize-security-alerts-with-runtime-context-from-dynatrace)
