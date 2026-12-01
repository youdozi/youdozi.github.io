---
{
  "schemaVersion": 1,
  "state": "approved",
  "language": "hi",
  "translationKey": "2026-11-27-postgres-queue-partial-index",
  "routeSlug": "2026-11-27-postgres-queue-partial-index",
  "kind": "post",
  "title": "PostgreSQL की कतार में पूरे हो चुके काम जमा हों तो आंशिक इंडेक्स से कितना फ़ायदा होता है?",
  "description": "सिर्फ़ लंबित कामों का इंडेक्स बनाकर देखें कि सबसे पुराने लंबित काम खोजने की योजना और बफ़र के आँकड़े कैसे बदलते हैं।",
  "categories": [
    "architecture"
  ],
  "tags": [
    "postgresql",
    "sql",
    "job-queue"
  ],
  "sourcePath": "src/content/posts/en/2026-11-27-postgres-queue-partial-index.md",
  "sourceSha256": "c8489007dd05ff04874b37e7a39254f6119877f88ba627917171f8f3822a8496",
  "draftSha256": "7980f33b149b9f47b5d8f69546ca2a387099dc143db271abe30f416044253060",
  "manifestPath": ".pipeline/technical-translations/batch-2122/manifest.json",
  "manifestSha256": "a069e66fb523bff443110e9589a0826e4839cf54a038ebb3b3cd48941013d3ef",
  "publishedAt": "2026-11-27T05:22:32.895Z",
  "updatedAt": "2026-12-01T02:24:56.445+00:00",
  "approval": {
    "kind": "human",
    "reviewedBy": "youdozi",
    "pullRequest": 206,
    "approvedAt": "2026-11-27T05:22:32.895Z",
    "basis": "Explicit publication request for all nine editions of the PostgreSQL pending queue partial index experiment."
  }
}
---

अगर ज़्यादातर काम पूरे हो चुके हों, तो केवल लंबित पंक्तियों वाला इंडेक्स PostgreSQL को सबसे पुराने 20 काम बिना क्रमबद्ध किए लौटाने देता है। अगर क्वेरी हमेशा सिर्फ़ लंबित काम चुनती है, तो क्रम तय करने वाले कॉलम पर आंशिक इंडेक्स आज़माएँ। इस उदाहरण में 300,000 में से 3,000 पंक्तियाँ लंबित हैं।

## एक ही क्वेरी दो बार चलाएँ

खाली डेटाबेस में नीचे दिया गया SQL क्रम से चलाएँ। `ANALYZE` टेबल के आँकड़े अपडेट करता है। दोनों क्वेरी के बीच बनाया गया इंडेक्स सिर्फ़ उन पंक्तियों को रखता है जो `status = 'pending'` की शर्त पूरी करती हैं। [आंशिक इंडेक्स](https://www.postgresql.org/docs/19/indexes-partial.html)

```sql
CREATE TABLE jobs (id bigserial PRIMARY KEY, status text NOT NULL, created_at timestamptz NOT NULL);
INSERT INTO jobs (status, created_at)
SELECT CASE WHEN n % 100 = 0 THEN 'pending' ELSE 'done' END,
       timestamptz '2026-01-01 00:00:00+00' + n * interval '1 second'
FROM generate_series(1, 300000) AS g(n);
ANALYZE jobs;

EXPLAIN (ANALYZE, BUFFERS) SELECT id FROM jobs WHERE status = 'pending' ORDER BY created_at, id LIMIT 20;

CREATE INDEX jobs_pending_created_idx ON jobs (created_at, id) WHERE status = 'pending';

EXPLAIN (ANALYZE, BUFFERS) SELECT id FROM jobs WHERE status = 'pending' ORDER BY created_at, id LIMIT 20;
```

इन-मेमोरी प्रयोग दोहराने के लिए खाली डायरेक्टरी में SQL को `demo.sql` नाम से सहेजें। उसी डायरेक्टरी में Node.js 24 से PGlite का दिया गया संस्करण इंस्टॉल करें। JavaScript को `demo.mjs` नाम से सहेजकर वहीं चलाएँ।

```sh
npm install @electric-sql/pglite@0.6.0
```

```javascript
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

const db = new PGlite();
try {
  const version = await db.query('SHOW server_version');
  console.log(version.rows[0].server_version);

  const results = await db.exec(readFileSync('demo.sql', 'utf8'));
  for (const result of results) {
    for (const row of result.rows) {
      console.log(row['QUERY PLAN']);
    }
  }
} finally {
  await db.close();
}
```

```sh
node demo.mjs
```

## क्वेरी की योजना में क्या बदला?

![इंडेक्स बनाने से पहले: Seq Scan → Sort → Limit. आंशिक इंडेक्स के साथ: Index Only Scan → Limit.](/assets/diagrams/technical/hi-2026-11-27-postgres-queue-partial-index.svg)

पहली योजना पूरी टेबल पढ़ती है, पूरे हो चुके काम हटाती है और बचे हुए कामों को क्रम में लगाती है। इंडेक्स लंबित कामों को `(created_at, id)` के क्रम में देता है, इसलिए दूसरी योजना `LIMIT 20` तक पहुँचते ही पढ़ना रोक सकती है।

| निष्पादन योजना | इंडेक्स बनाने से पहले | आंशिक इंडेक्स के साथ |
| --- | --- | --- |
| शीर्ष नोड पर साझा बफ़र | `shared hit=1911` | `shared hit=13 read=2` |
| स्कैन नोड का आँकड़ा | `Rows Removed by Filter=297000` | `Heap Fetches=20` |
| लौटी पंक्तियाँ | 20 | 20 |

अलग रखे गए इन-मेमोरी PGlite डेटाबेस में हर क्वेरी एक बार चलाई गई। पैकेज `@electric-sql/pglite 0.6.0` था और `SHOW server_version` ने `19.0` लौटाया। यहाँ `read` उन ब्लॉक की गिनती है जिन्हें PostgreSQL ने साझा बफ़र में पढ़ा। मेमोरी में मिले इस आँकड़े से भौतिक डिस्क I/O का पता नहीं चलता। [EXPLAIN](https://www.postgresql.org/docs/19/sql-explain.html) · [PGlite](https://pglite.dev/docs/about)

स्क्रिप्ट SQL को एक बैच में चलाती है और इंडेक्स वाले प्लान में 20 हीप ऐक्सेस दिखे। अगर विज़िबिलिटी मैप किसी पेज को पूरी तरह विज़िबल नहीं दिखाता, तो इंडेक्स-ओनली स्कैन भी टेबल देख सकता है। [PostgreSQL में इंडेक्स-ओनली स्कैन](https://www.postgresql.org/docs/19/indexes-index-only-scans.html)

दोनों प्लान के सबसे ऊपर वाले नोड पर वास्तव में 20 पंक्तियाँ लौटनी चाहिए। इंडेक्स वाले प्लान में `jobs_pending_created_idx` का उपयोग और अलग सॉर्ट चरण का हटना देखें। ऐप का प्लान अलग हो तो क्वेरी की शर्त और मौजूदा आँकड़े जाँचें, फिर देखें कि तैयार क्वेरी असल में कौन सा प्लान इस्तेमाल करती है। `status = $1` वाला सामान्य प्लान यह नहीं जान सकता कि पैरामीटर हमेशा `status = 'pending'` की शर्त पूरी करेगा। लंबित पंक्तियों का अनुपात और अनुमानित लागत भी प्लान के चुनाव पर असर डालते हैं।

इस प्रयोग में सिर्फ़ पढ़ने वाली क्वेरी मापी गई। `FOR UPDATE SKIP LOCKED` से काम लेने, उनकी स्थिति बदलने और कई वर्कर एक साथ चलाने के लिए अलग माप चाहिए। [दो सत्रों में SKIP LOCKED से काम लें](../2026-11-26-postgres-skip-locked-queue/)
