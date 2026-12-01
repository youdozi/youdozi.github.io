---
{
  "title": "Java CompletableFuture में एक्ज़ीक्यूटर चुनना और टाइमआउट सँभालना",
  "description": "Java 21 का एक ही वर्कफ़्लो प्लेटफ़ॉर्म और वर्चुअल थ्रेड पर चलाएँ। फिर देखें कि CompletableFuture के टाइमआउट के बाद भी टास्क पूरा हो सकता है या नहीं।",
  "language": "hi",
  "translationKey": "2026-11-30-java-completablefuture",
  "routeSlug": "2026-11-30-java-completablefuture",
  "kind": "post",
  "publishedAt": "2026-11-30T15:40:45+09:00",
  "categories": [
    "java"
  ],
  "tags": [
    "java",
    "completablefuture",
    "virtual-threads"
  ],
  "reviewSources": [
    "https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/CompletableFuture.html",
    "https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/ExecutorService.html",
    "https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/Executors.html",
    "https://openjdk.org/jeps/444"
  ],
  "reviewedAt": "2026-12-01",
  "reviewStatus": "source-audited",
  "reviewScope": "Checked the Java 21 API and JEP 444. Compiled and ran both examples on Zulu OpenJDK 21.0.1.",
  "updatedAt": "2026-12-01T01:10:36.493Z"
}
---

असिंक्रोनस टास्क कहाँ चलेंगे, यह तय करने के लिए `ExecutorService` दें और उनके नतीजे `CompletableFuture` से जोड़ें। Java 21 के उदाहरण में वही ऑर्डर प्लेटफ़ॉर्म और वर्चुअल थ्रेड पर चलता है। दोनों बार रसीद 23000 KRW की बनती है। एक अलग उदाहरण दिखाता है कि `join()` से आए एक्सेप्शन का कारण `TimeoutException` होने के बाद भी सबमिट किया गया टास्क पूरा हो सकता है। [Java 21 CompletableFuture API](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/CompletableFuture.html) · [Java 21 ExecutorService API](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/ExecutorService.html)

## सही मेथड चुनें

<div class="api-method-table">

| मेथड | कब इस्तेमाल करें | व्यावहारिक उदाहरण |
| --- | --- | --- |
| `supplyAsync` / `runAsync` | असिंक्रोनस काम सबमिट करें। पहला परिणाम देता है, दूसरा `Void` के साथ पूरा होता है। | ऑर्डर खोजें / कैश अपडेट करें |
| `thenApply` | सफल चरण के परिणाम को बदलें। | ऑर्डर आईडी निकालें |
| `thenCompose` | सफल परिणाम से अगला असिंक्रोनस काम शुरू करें और उसका परिणाम आगे जोड़ें। | ऑर्डर के सार से रसीद बनाएँ |
| `thenCombine` | पहले से शुरू हुए दो चरणों के सफल परिणाम जोड़ें। | वस्तु की कीमत और डिलीवरी शुल्क जोड़ें |
| `thenAccept` / `thenRun` | सफल होने के बाद कोई कार्रवाई करें। केवल पहले मेथड को परिणाम मिलता है। | ऑर्डर आईडी लॉग करें / पूरे हुए काम की गिनती बढ़ाएँ |
| `allOf` | सभी चरणों के खत्म होने पर पूरा होता है। किसी चरण की विफलता पर अपवाद के साथ पूरा होता है और अलग-अलग परिणाम इकट्ठे नहीं करता। | रसीद और ऑडिट लॉग, दोनों की प्रतीक्षा करें |
| `whenComplete` / `exceptionally` / `handle` | सफलता या विफलता देखें / केवल विफलता से उबरें / दोनों तरह के परिणाम बदलें। | विफलता दर्ज करें / अनुबंध में तय वैकल्पिक शुल्क लें / स्थिति लौटाएँ |
| `orTimeout` / `completeOnTimeout` | समय सीमा तक लंबित उसी Future को क्रमशः अपवाद या वैकल्पिक मान के साथ पूरा करें। | समय सीमा पार होने की सूचना दें / वैकल्पिक फ़ील्ड के लिए डिफ़ॉल्ट मान दिखाएँ |

</div>

## वही काम दो एक्ज़ीक्यूटर को दें

इसके लिए JDK 21 चाहिए। ऑर्डर और डिलीवरी शुल्क की खोज अलग-अलग `supplyAsync` कॉल से सबमिट होती है, इसलिए दोनों स्वतंत्र रूप से आगे बढ़ सकती हैं। पहला एक्ज़ीक्यूटर दो प्लेटफ़ॉर्म थ्रेड दोबारा इस्तेमाल करता है। दूसरा हर काम के लिए एक वर्चुअल थ्रेड बनाता है। दोनों try-with-resources का इस्तेमाल करते हैं। `close()` व्यवस्थित शटडाउन शुरू करता है और काम खत्म होने की प्रतीक्षा करता है। [Java 21 Executors API](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/Executors.html) · [Java 21 ExecutorService API](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/ExecutorService.html)

![ऑर्डर 42 के लिए वस्तु की कीमत 20000 KRW और डिलीवरी शुल्क 3000 KRW अलग-अलग लिए जाते हैं। ऑडिट और रसीद, दोनों चरण पूरे होने पर प्रोग्राम 23000 KRW दिखाता है।](/assets/img/architecture/2026-11-30-java-completablefuture-hi.svg)

चित्र ऑर्डर प्रक्रिया दिखाता है। `thenApply` आईडी निकालता है और `thenAccept` उसे ऑडिट लॉग में लिखता है। इसी दौरान `thenCombine` डिलीवरी शुल्क का इंतज़ार करके उसे वस्तु की कीमत में जोड़ता है। `thenCompose` कुल राशि का इस्तेमाल करके उसी एक्ज़ीक्यूटर को रसीद बनाने का काम देता है और उसके पूरा होने को आगे जोड़ता है। `allOf(receipt, audit).join()` सफल होने पर `receipt.join()` पहले से तैयार परिणाम पढ़ता है। इसके बाद एक काम वाला `submit/get` परीक्षण और टाइमआउट का अभ्यास कोड में दिए गए हैं।

`FutureExample.java`

```java
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CompletionException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

public class FutureExample {
    record Order(int id, int price) {}
    record Summary(int orderId, int total) {}

    public static void main(String[] args) throws Exception {
        try (var pool = Executors.newFixedThreadPool(
                2, Thread.ofPlatform().name("platform-", 0).factory())) {
            demo("platform", pool);
        }
        try (var executor = Executors.newVirtualThreadPerTaskExecutor()) {
            demo("virtual", executor);
        }
    }

    static void demo(String name, ExecutorService executor) throws Exception {
        System.out.println("[" + name + "]");

        var order = CompletableFuture.supplyAsync(
                () -> {
                    blockingStep("order");
                    return new Order(42, 20_000);
                }, executor);

        var shipping = CompletableFuture.supplyAsync(
                () -> {
                    blockingStep("shipping");
                    return 3_000;
                }, executor);

        var summary = order.thenCombine(shipping,
                (o, fee) -> new Summary(o.id(), o.price() + fee));

        var receipt = summary.thenCompose(s -> CompletableFuture.supplyAsync(
                () -> {
                    blockingStep("receipt");
                    return "order %d: %d KRW".formatted(s.orderId(), s.total());
                }, executor));

        var audit = order.thenApply(Order::id)
                .thenAccept(id -> System.out.println("audit: " + id));

        CompletableFuture.allOf(receipt, audit).join();
        System.out.println(receipt.join());

        var probe = executor.submit(() -> Thread.currentThread().isVirtual());
        System.out.println("submit/get: " + probe.get());

        // 완료시키는 작업이 없는 Future로 대기 시간 초과만 재현한다.
        String fallback = new CompletableFuture<String>()
                .completeOnTimeout("fallback", 30, TimeUnit.MILLISECONDS)
                .join();
        System.out.println("timeout: " + fallback);
    }

    static void blockingStep(String task) {
        System.out.printf("%s virtual=%s%n",
                task, Thread.currentThread().isVirtual());
        try {
            Thread.sleep(30); // I/O 대기를 흉내 낸다.
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new CompletionException(e);
        }
    }
}
```

## विफलता देखना, उससे उबरना और टाइमआउट लगाना

`whenComplete` विफलता दर्ज करता है। कॉलबैक सामान्य रूप से लौटे, तो मूल परिणाम आगे जाता है। यहाँ विफलता `exceptionally` तक पहुँचती है और वह 3000 लौटाता है। `handle` मूल विफल चरण से जुड़कर उसे `unavailable` में बदलता है। असली बिलिंग में वैकल्पिक डिलीवरी शुल्क तभी इस्तेमाल करें जब स्पष्ट अनुबंध इसकी अनुमति देता हो।

पहले उदाहरण में `completeOnTimeout` 30 ms के बाद लंबित Future को `fallback` के साथ सामान्य रूप से पूरा करता है। दूसरे उदाहरण में सबमिट किया गया टास्क `CountDownLatch` पर तब तक इंतज़ार करता है, जब तक `orTimeout` Future को `TimeoutException` के साथ पूरा नहीं करता। लैच खुलने पर टास्क पूरा होता है। Future का टाइमआउट पहले ही हो चुका है, इसलिए `complete`, `false` लौटाता है। HTTP या डेटाबेस ऑपरेशन की समय-सीमा और रद्द करने का विकल्प उसी क्लाइंट या ड्राइवर में सेट करें जो ऑपरेशन चलाता है। टाइमआउट का उदाहरण समय-सीमा लगाने से पहले टास्क शुरू होने का इंतज़ार करता है. [Java 21 CompletableFuture API](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/CompletableFuture.html)

`FutureFailureExample.java`

```java
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CompletionException;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

public class FutureFailureExample {
    public static void main(String[] args) throws Exception {
        var failed = CompletableFuture.<Integer>failedFuture(
                new IllegalStateException("shipping unavailable"));

        int recovered = failed
                .whenComplete((value, error) ->
                        System.out.println("failed: " + (error != null)))
                .exceptionally(error -> 3_000)
                .join();
        System.out.println("recovered: " + recovered);

        String status = failed.handle((value, error) ->
                error == null ? "ok: " + value : "unavailable").join();
        System.out.println(status);

        var started = new CountDownLatch(1);
        var release = new CountDownLatch(1);
        var result = new CompletableFuture<String>();
        try (var executor = Executors.newSingleThreadExecutor()) {
            var task = executor.submit(() -> {
                started.countDown();
                release.await();
                return result.complete("finished");
            });
            try {
                started.await();
                result.orTimeout(30, TimeUnit.MILLISECONDS).join();
            } catch (CompletionException e) {
                System.out.println(e.getCause().getClass().getSimpleName());
            } finally {
                release.countDown();
            }
            System.out.println("task finished, late value accepted: " + task.get());
        }
    }
}
```

## उदाहरण चलाएँ

दोनों फ़ाइलें एक ही डायरेक्टरी में रखें और ये कमांड चलाएँ।

```sh
javac --release 21 FutureExample.java FutureFailureExample.java
java FutureExample
java FutureFailureExample
```

यह आउटपुट Zulu OpenJDK 21.0.1 से कंपाइल करने के बाद एक असली रन का है।

```text
[platform]
order virtual=false
shipping virtual=false
audit: 42
receipt virtual=false
order 42: 23000 KRW
submit/get: false
timeout: fallback
[virtual]
order virtual=true
shipping virtual=true
audit: 42
receipt virtual=true
order 42: 23000 KRW
submit/get: true
timeout: fallback
failed: true
recovered: 3000
unavailable
TimeoutException
task finished, late value accepted: false
```

प्लेटफ़ॉर्म थ्रेड पर `order`, `shipping` और `receipt` से `virtual=false` और वर्चुअल थ्रेड पर `virtual=true` दिखना चाहिए। दोनों रन में 23000 KRW की एक जैसी रसीद दिखती है। स्वतंत्र काम और ऑडिट लॉग के आउटपुट का क्रम बदल सकता है। `submit` एक काम का `Future` लौटाता है और `get` उसके परिणाम की प्रतीक्षा करता है। परीक्षण उस काम का `isVirtual()` परिणाम दिखाता है।

## अगले चरणों के थ्रेड और प्रतीक्षा

- सामान्य `CompletableFuture` में `thenApplyAsync` जैसे असिंक्रोनस मेथड को एक्ज़ीक्यूटर न देने पर पिछले चरण का एक्ज़ीक्यूटर नहीं मिलता। डिफ़ॉल्ट `ForkJoinPool.commonPool()` है। साझा पूल का समानांतरता स्तर दो से कम हो, तो हर काम के लिए नया थ्रेड बनता है। सबक्लास इंस्टेंस के असिंक्रोनस मेथड के लिए `defaultExecutor()` बदल सकती है। काम कहाँ चलेगा, यह तय करना हो तो एक्ज़ीक्यूटर स्पष्ट रूप से दें।
- `thenApply` और `thenCombine` जैसे गैर-असिंक्रोनस चरण किसी एक थ्रेड से बँधे नहीं होते। मौजूदा Future को पूरा करने वाला थ्रेड या पूरा करने वाला मेथड कॉल करने वाला कोई दूसरा थ्रेड इन्हें चला सकता है। चरण पहले ही खत्म हो चुका हो, तो अगला चरण दर्ज करने वाला थ्रेड उसे तुरंत चला सकता है।
- परिणाम बाकी हो, तो `join()` और `get()` दोनों प्रतीक्षा कर सकते हैं। उदाहरण जैसी सामान्य विफलता पर `join()` अनचेक्ड `CompletionException` और `get()` चेक्ड `ExecutionException` देता है। प्रतीक्षा में बाधा आने पर `get()` उसे `InterruptedException` से बताता है। `get(timeout, unit)` कॉल करने वाले की प्रतीक्षा सीमित कर सकता है। [Java 21 CompletableFuture API](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/CompletableFuture.html)
- `Thread.sleep(30)` I/O की प्रतीक्षा का अनुकरण करता है। उदाहरण में प्रदर्शन का मापन नहीं है। वर्चुअल थ्रेड कई प्रतीक्षारत काम संभाल सकते हैं। डेटाबेस कनेक्शन और बाहरी सेवाओं की समवर्ती अनुरोध सीमाएँ फिर भी लागू रहती हैं। [OpenJDK JEP 444](https://openjdk.org/jeps/444) · [वर्चुअल थ्रेड और डेटाबेस कनेक्शन की सीमाएँ](/hi/posts/2026-11-03-virtual-threads-db-semaphore/)
