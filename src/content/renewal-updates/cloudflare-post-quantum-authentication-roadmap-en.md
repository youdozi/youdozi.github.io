---
updatedAt: "2026-12-14T00:31:55Z"
description: "Track each connection and its authentication evidence separately when planning around Cloudflare’s 2029 target."
---

Cloudflare set a 2029 target for post-quantum security across its product suite, including authentication. Its roadmap gives separate milestones for authentication from Cloudflare to the origin and from visitors to Cloudflare. Those milestones can change.

## Can one observation close both connections?

Suppose an online store has a record showing post-quantum key exchange on a visitor connection. That record describes how the peers agreed on a secret. It leaves open which signature authenticated the server and what happened on the connection to the origin.

Give each connection a row in the migration inventory, with separate columns for key exchange and authentication. Only one of the four cells can carry a date and evidence so far, the visitor’s key exchange. Leave the other three unverified until you have the certificate and negotiated parameters for each leg. This keeps a vendor target year from turning into a completion date for your store.

[2026-04-08 digest entry in Korean](/ko/digest/2026-04-08/#6-cloudflare-targets-2029-for-full-post-quantum-security)
