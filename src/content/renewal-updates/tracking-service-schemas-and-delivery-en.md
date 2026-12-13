---
updatedAt: "2026-12-13T09:42:46Z"
description: "After a tracking event is delivered, check whether the consumer could process its schema."
---

After a tracking event is delivered, check whether the consumer could process its schema. In the talk published on June 22, 2026, Alina Krasavina describes how Delivery Hero used generated event models to expose compile-time SDK errors and batched delivery from a device queue. A rolling deployment with producers and consumers on different versions needs receipt and consumption records by schema version. [Talk transcript and video](https://www.infoq.com/presentations/mobile-user-tracking-service/)

[Original daily digest item (in Korean)](/ko/digest/2026-06-23/#3-presentation-challenging-google-analytics-building-a-scalable-cost-effective-user-tracking-service)

## Sample events that distinguish delivery and consumption

<figure><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 280 122" width="280" height="122" role="img" aria-label="Sample events with versions → Check receipt, then consumer → Record receipt and consumption" style="max-width:100%;height:auto;color:inherit"><title>Sample events with versions → Check receipt, then consumer → Record receipt and consumption</title><rect x="1" y="1" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="22" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">Sample events with versions</text><path d="M140 33v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="45" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="66" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">Check receipt, then consumer</text><path d="M140 77v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="89" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="110" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">Record receipt and consumption</text></svg><figcaption>An event counts as consumed only if it arrived and the consumer accepts its version.</figcaption></figure>

~~~python
events = [("a", 1, True), ("b", 2, True), ("c", 1, False)]
consumer_versions = {1}
received = consumed = 0

for event_id, version, delivered in events:
    if delivered:
        received += 1
    accepted = delivered and version in consumer_versions
    if accepted:
        consumed += 1
    print(f"{event_id}: received={delivered}, consumed={accepted}")

print(f"received={received}, consumed={consumed}")
~~~

Save the sample as `tracking-service-schemas-and-delivery.py` and run `python3 tracking-service-schemas-and-delivery.py`. This is the output from Python 3.13.

~~~text
a: received=True, consumed=True
b: received=True, consumed=False
c: received=False, consumed=False
received=2, consumed=1
~~~

The ingestion API can accept a version 2 event that a version 1 consumer cannot process. In this sample, two events arrive and one is consumed. Before a real migration, check whether producer, ingestion and consumer records share event IDs so delays, duplicates and failures can be distinguished. The sample does not reproduce HTTP, queue retries, performance or data handling.
