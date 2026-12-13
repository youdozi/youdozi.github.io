---
updatedAt: "2026-12-13T09:36:40Z"
description: "Discovery tells the user which server is available."
---

Does a support agent who can discover an order tool in an MCP portal also get to cancel orders on that server? Discovery tells the user which server is available. The server decides whether the caller may act on the specific order.

In its April 14 reference architecture, Cloudflare uses Cloudflare Access as the OAuth provider for internal servers and centralizes discovery, logging, and data loss prevention in the portal. That is the vendor’s deployment. Separately, the MCP authorization specification dated 2025-11-25 requires an HTTP server that implements authorization to verify that a token was issued for that server. The fictional service below defines its own order ownership and cancellation rules. [April 14 Cloudflare architecture](https://blog.cloudflare.com/enterprise-mcp/) · [MCP 2025-11-25 authorization](https://modelcontextprotocol.io/specification/2025-11-25/basic/authorization) · [InfoQ coverage](https://www.infoq.com/news/2026/04/cloudflare-mcp/) · [April 23 digest entry in Korean](/ko/digest/2026-04-23/#1-cloudflare-outlines-mcp-architecture-as-enterprises-confront-security-and-governance-risks)

## Separate order lookup from cancellation

<figure><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 280 122" width="280" height="122" role="img" aria-label="Read order request attributes → Check identity, audience, action, order → Allow lookup or deny" style="max-width:100%;height:auto;color:inherit"><title>Read order request attributes → Check identity, audience, action, order → Allow lookup or deny</title><rect x="1" y="1" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="22" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">Read order request attributes</text><path d="M140 33v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="45" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="66" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">Check identity, audience, action, order</text><path d="M140 77v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="89" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="110" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">Allow lookup or deny</text></svg><figcaption>An authenticated support agent can still be denied order cancellation.</figcaption></figure>

Assume a support agent can only read orders assigned to them. In this local sample, `identity_ok` and `audience` represent prior checks of identity and token audience. The last request targets the correct server and action but still gets denied because the order falls outside the assignment.

~~~python
requests = [
    ("read assigned", True, "orders", "read", "O-7"),
    ("cancel assigned", True, "orders", "cancel", "O-7"),
    ("wrong audience", True, "billing", "read", "O-7"),
    ("other order", True, "orders", "read", "O-8"),
]
assigned_orders = {"O-7"}

for label, identity_ok, audience, action, order in requests:
    allowed = (
        identity_ok and audience == "orders"
        and action == "read" and order in assigned_orders
    )
    print(label, "allow" if allowed else "deny")
~~~

Running the fictional sample with `python3 cloudflare-mcp-identity-and-governance.py` on Python 3.13 produced this output.

~~~text
read assigned allow
cancel assigned deny
wrong audience deny
other order deny
~~~

A backend owner needs evidence linking the user, server, action, and resource in a single request. A portal login record alone leaves the decision on order cancellation unconfirmed. This example issues and validates no tokens.
