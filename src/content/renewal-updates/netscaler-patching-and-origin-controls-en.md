---
updatedAt: "2026-12-13T09:42:46Z"
description: "For NetScaler, require separate sign-offs for appliance updates and exposure controls on each listener."
---

For NetScaler, require separate sign-offs for appliance updates and exposure controls on each listener. The September 27, 2026 Citrix bulletin includes default configurations for CVE-2026-88771 and specifies an enabled DTLS configuration for CVE-2026-88772. Citrix published separate notices on October 3 and 8. Cloudflare’s October 19 guidance covers putting controls in front of web authentication and restricting origin access, and calls for a separate review of DTLS listeners. [October 19 Cloudflare guidance](https://blog.cloudflare.com/protect-your-netscaler-gateway/) · [September 27 Citrix bulletin](https://support.citrix.com/external/article/CTX697096) · [October 3 bulletin](https://support.citrix.com/external/article/CTX697174) · [October 8 bulletin](https://support.citrix.com/external/article/CTX697191/citrix-netscaler-adc-and-citrix-netscale)

[Original daily digest item (in Korean)](/ko/digest/2026-10-20/#3-beyond-the-patch-protecting-your-netscaler-gateway-against-future-vulnerabilities)

## Sample sign-offs for appliances and listeners

<figure><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 280 122" width="280" height="122" role="img" aria-label="Sample appliances and listeners → Check build and path evidence → Assign remaining reviews" style="max-width:100%;height:auto;color:inherit"><title>Sample appliances and listeners → Check build and path evidence → Assign remaining reviews</title><rect x="1" y="1" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="22" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">Sample appliances and listeners</text><path d="M140 33v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="45" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="66" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">Check build and path evidence</text><path d="M140 77v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="89" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="110" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">Assign remaining reviews</text></svg><figcaption>After the appliance owner verifies the update, check the network owner’s evidence for the listener.</figcaption></figure>

~~~python
records = [
    ("gateway-a/web", True, False),
    ("gateway-a/dtls", True, True),
    ("gateway-b/web", False, True),
]

for listener, update_verified, path_verified in records:
    if not update_verified:
        owner = "appliance owner: verify advisory actions"
    elif not path_verified:
        owner = "network owner: verify listener policy"
    else:
        owner = "both reviews recorded"
    print(f"{listener}: {owner}")
~~~

Save the sample as `netscaler-patching-and-origin-controls.py` and run `python3 netscaler-patching-and-origin-controls.py`. This is the output from Python 3.13.

~~~text
gateway-a/web: network owner: verify listener policy
gateway-a/dtls: both reviews recorded
gateway-b/web: appliance owner: verify advisory actions
~~~

A web listener on an updated appliance remains open for review if its origin policy is undocumented. The same appliance’s DTLS listener needs its own exposure record. The appliance owner records the product branch, build and advisory actions. The network owner records listener scope, allowed sources and policy attachments. The code uses evidence flags only and makes no connection to appliances, addresses or listeners.
