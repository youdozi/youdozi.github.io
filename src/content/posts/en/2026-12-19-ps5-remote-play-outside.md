---
{
  "title": "PS5 Remote Play works at home but fails away from home",
  "description": "Troubleshoot PS5 Remote Play away from home by checking rest-mode wake, comparing Wi-Fi and mobile data, and recording errors.",
  "language": "en",
  "translationKey": "2026-12-19-ps5-remote-play-outside",
  "routeSlug": "2026-12-19-ps5-remote-play-outside",
  "kind": "post",
  "publishedAt": "2026-12-19T18:26:49+09:00",
  "categories": [
    "tips"
  ],
  "tags": [
    "hardware"
  ],
  "reviewedAt": "2026-12-19",
  "reviewStatus": "source-audited",
  "reviewScope": "On December 19, 2026, I checked the menus and connection requirements against Sony’s official PlayStation support pages. I did not test connections or reproduce errors on a PS5, phone, or router.",
  "reviewSources": [
    "https://www.playstation.com/en-us/support/games/playstation-remote-play-on-mobile-devices/",
    "https://www.playstation.com/en-us/support/games/ps4-remote-play-connection-troubleshooting/",
    "https://www.playstation.com/en-us/support/error-codes/ps5/nw-102308-4/",
    "https://status.playstation.com/"
  ]
}
---

If PS5 Remote Play works on home Wi-Fi but fails away from home, first check **whether the PS5 wakes from rest mode**. Then use the same device and account on two networks away from home to narrow down where to look. For installation and first-time pairing, see the [November 30 PS5 Remote Play guide](/en/posts/2026-11-30-ps5-remote-play-guide/).

![Flowchart for Remote Play that works at home but fails away, leading through a rest-mode retry and two outside networks to the appropriate support contact](/assets/img/architecture/2026-12-19-ps5-remote-play-outside-en.svg)

The diagram follows the branches where a connection still fails. See the sections below for specific errors and what to do if both outside networks work.

## Check rest mode first

Connect on home Wi-Fi with the PS5 on. Disconnect, put the PS5 in rest mode, and reconnect from the same device. If it only connects while the console is on, open **Settings → System → Power Saving → Features Available in Rest Mode** and check **Stay Connected to the Internet** and **Enable Turning On PS5 from Network**. A fully powered-off PS5 cannot wake this way. If you are already away and cannot check the console, stop here and check it when you get home. [PlayStation mobile setup](https://www.playstation.com/en-us/support/games/playstation-remote-play-on-mobile-devices/)

## Compare two connections away from home

Keep the PS5’s power state and your account the same. Try once on an outside Wi-Fi network you’re allowed to use and once on your phone’s mobile data. For the latter, check **Settings → Mobile Data → Use Mobile Data** in the app and switch off Wi-Fi for the test. The app continues to use Wi-Fi while the phone is connected to it. If data limits or charges are a concern, compare two outside Wi-Fi networks. Your carrier or network may limit Remote Play on mobile data. [PlayStation mobile setup](https://www.playstation.com/en-us/support/games/playstation-remote-play-on-mobile-devices/)

If only one network fails, share the result with its administrator or carrier. In the mobile app, **Settings → NAT Type** shows a clue: Type 3 or an unavailable NAT type can limit connectivity. If both networks fail, check **Settings → Network → Connection Status → Test Internet Connection** on the PS5 when you get home and record the details below. If both work, record the conditions for each connection so you can compare them if the problem returns. [PlayStation connection troubleshooting](https://www.playstation.com/en-us/support/games/ps4-remote-play-connection-troubleshooting/)

## When you see an error

| Symptom | What to check first |
| --- | --- |
| App sign-in fails | Check PlayStation service status first. Wait if there’s an outage. If service is up, check the device’s internet connection and the account you use on the PS5, then restart the app. |
| Console not found or connection times out | Check rest-mode wake first, then compare the outside networks. Save any app error code along with its message. |
| PS5 displays `NW-102308-4` | Sony lists this as a console communication error while connecting to PlayStation. Check service status, then record the console internet test result when you can reach the PS5. |
| Video breaks up after connecting | Start with upload speed at home and download speed on your remote device. Sony specifies at least 5 Mbps up and down on each connection and recommends at least 15 Mbps each way. Meeting those speeds does not guarantee a stable stream. |

[PlayStation service status](https://status.playstation.com/) · [Official NW-102308-4 guidance](https://www.playstation.com/en-us/support/error-codes/ps5/nw-102308-4/) · [PlayStation connection troubleshooting](https://www.playstation.com/en-us/support/games/ps4-remote-play-connection-troubleshooting/)

## When to stop and ask for help

Stop if the same error persists on both outside networks or if the next step would require changing router or security settings. Keep firewall and router settings in place. Share the **error message and code, time, PS5 power state, result on each network, and NAT type if available**. Contact your home ISP if the PS5’s home internet test fails, the network administrator or mobile carrier if only their network fails, or PlayStation Support if home internet works but both outside networks keep failing.

The **pseudocode** below follows the diagram. Its inputs are observations you record after trying each connection. If home rest-mode wake and outside Wi-Fi work but mobile data fails, the expected result is to contact the mobile carrier.

```text
if home_rest_mode_connection == failed:
    return check_console_at_home
if outside_a == failed and outside_b == failed:
    return record_results_and_contact_support
if outside_a == failed or outside_b == failed:
    return contact_provider_of_failed_network
return record_working_conditions
```

*On December 19, 2026, I checked the menus and connection requirements against Sony’s official PlayStation support pages. I did not test connections or reproduce errors on a PS5, phone, or router.*
