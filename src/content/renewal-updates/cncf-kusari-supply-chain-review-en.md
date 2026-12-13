---
updatedAt: "2026-12-13T09:42:46Z"
description: "Once the partnership notice establishes access, the next decision is which repositories to connect and with what permissions."
---

Once the partnership notice establishes access, the next decision is which repositories to connect and with what permissions. The maintainer can define the coverage needed, and the project administrator can verify installation permissions, repository selection and data handling terms. The CNCF project staff’s November 8 update restates the offer for all CNCF projects. That follow-up does not measure what changed after adoption. [November 8 CNCF project update](https://contribute.cncf.io/blog/2026/11/08/maintainer-summit-update-from-the-project-staff/)

[Original daily digest item (in Korean)](/ko/digest/2026-04-11/#3-cncf-and-kusari-partner-to-strengthen-software-supply-chain-security-across-cloud-native-projects)

## Evidence to request before connecting a repository

| Decision | Evidence to request |
| --- | --- |
| Approve access | Installation permissions, repository scope, source and metadata retention, deletion after disconnect |
| Establish coverage | Compare the tool’s direct and transitive dependency inventory against the lockfile and SBOM from the same release |
| Assess impact | Before-and-after decisions for comparable changes, including reviewer-confirmed findings, false alerts, missed items and handling time |

A PR check can pass while a dependency introduced only by the deployed image is missing from the inventory. Compare the image SBOM with the tool’s results before claiming release-wide coverage. The March 23 notice includes one maintainer’s account of a PR. It does not give a comparison period, the total number of changes or a reference for missed findings. I did not connect the product or measure its impact. [March 23 partnership notice on CNCF](https://www.cncf.io/blog/2026/03/23/kusari-and-cncf-advancing-software-supply-chain-security-for-cloud-native-projects/)
