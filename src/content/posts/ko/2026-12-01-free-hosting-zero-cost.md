---
{
  "title": "웹사이트를 월 0원으로 시작하기 — GitHub Pages, Cloudflare, 무료 DB 조합",
  "description": "블로그에는 정적 호스팅, 저장이 필요한 앱에는 Workers와 D1 또는 Neon을 선택하고 무료 한도와 백업 시점을 확인합니다.",
  "language": "ko",
  "translationKey": "2026-12-01-free-hosting-zero-cost",
  "routeSlug": "2026-12-01-free-hosting-zero-cost",
  "kind": "post",
  "publishedAt": "2026-12-01T00:14:59+09:00",
  "categories": [
    "tips"
  ],
  "tags": [
    "deployment",
    "hosting",
    "postgresql"
  ],
  "reviewedAt": "2026-12-01",
  "reviewStatus": "source-audited",
  "reviewScope": "공식 문서와 요금표에서 무료 한도를 확인했습니다. 저장 응답 예제는 로컬에서 실행했습니다.",
  "reviewSources": [
    "https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages",
    "https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits",
    "https://developers.cloudflare.com/pages/platform/limits/",
    "https://developers.cloudflare.com/d1/",
    "https://developers.cloudflare.com/workers/platform/limits/",
    "https://developers.cloudflare.com/pages/functions/pricing/",
    "https://developers.cloudflare.com/d1/platform/pricing/",
    "https://developers.cloudflare.com/d1/platform/limits/",
    "https://neon.com/docs/introduction/plans",
    "https://neon.com/pricing",
    "https://developers.cloudflare.com/workers/configuration/secrets/",
    "https://developers.cloudflare.com/d1/best-practices/import-export-data/",
    "https://developers.cloudflare.com/pages/get-started/git-integration/"
  ]
}
---

개인 블로그·문서·포트폴리오는 **GitHub Pages 또는 Cloudflare Pages** 하나로 시작할 수 있습니다. 메모나 즐겨찾기를 저장하려면 **Cloudflare Pages + Workers Free + D1 Free**, 이미 PostgreSQL을 쓰는 앱이라면 **Cloudflare Pages + Workers Free + Neon Free**를 검토하세요.

서비스가 제공하는 주소를 쓰면 도메인 구입비를 아낄 수 있습니다. 무료 빌드 한도에 닿으면 다음 배포가 밀릴 수 있습니다. API나 DB의 한도에 닿으면 이미 배포한 앱에서도 사용자의 저장 요청이 실패할 수 있습니다.

| 구성 | 먼저 볼 지표 |
| --- | --- |
| GitHub Pages 또는 Cloudflare Pages | 빌드 횟수와 사용 조건 |
| Cloudflare Pages + Workers Free + D1 Free | 일일 API 요청 수와 읽기·쓰기 행 수 |
| Cloudflare Pages + Workers Free + Neon Free | 일일 API 요청 수와 월간 DB 컴퓨팅·전송량 |

**확인 기준은 2026년 12월 1일입니다.** 아래 사용량은 계산 예시입니다. 새 클라우드 배포나 부하 시험은 수행하지 않았습니다.

## 1. 블로그·문서는 정적 호스팅 하나로

Astro나 Hugo가 빌드에서 만든 HTML·CSS·JavaScript를 게시합니다. 새 글은 Git에 커밋하고 재배포하면 됩니다. 이 방식에는 자체 DB가 필요 없습니다. 서비스가 제공하는 주소의 예는 `username.github.io`와 `project.pages.dev`입니다. Cloudflare Pages Free의 서비스 빌드 한도는 월 500회입니다. [GitHub Pages 개요](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages) · [Cloudflare Pages 한도](https://developers.cloudflare.com/pages/platform/limits/) · [Git 연동 배포](https://developers.cloudflare.com/pages/get-started/git-integration/)

GitHub Pages를 온라인 사업 운영이나 전자상거래 사이트 호스팅에 쓸 수 없습니다. 주로 상업 거래를 지원하거나 상용 SaaS를 제공하는 사이트도 제한됩니다. [GitHub Pages 사용 조건](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits)

## 2. 메모 저장은 Workers와 D1

Pages는 정적 화면을 제공하고 Worker는 `GET /api/notes`로 목록을 읽고 `POST /api/notes`로 저장합니다. 데이터는 SQLite 기반 D1에 둡니다. API에 장애가 나도 정적 화면은 열리도록 구성하고, 화면에서 목록 조회 실패와 저장을 확인할 수 없는 상태를 따로 표시하세요. [D1 개요](https://developers.cloudflare.com/d1/)

Workers Free는 계정당 하루 10만 요청을 허용합니다. Pages Functions 요청도 같은 한도에 포함되고, 매일 UTC 자정(한국 시간 오전 9시)에 초기화됩니다. 한도를 넘긴 Worker는 오류 `1027`을 반환합니다. [Workers 한도](https://developers.cloudflare.com/workers/platform/limits/) · [Pages Functions 요금](https://developers.cloudflare.com/pages/functions/pricing/)

D1 Free는 계정당 하루 읽기 500만 행, 쓰기 10만 행까지 허용합니다. 저장 공간은 DB당 500 MB, 계정 전체 5 GB입니다. 일일 읽기 또는 쓰기 한도에 닿으면 D1 쿼리에 오류가 납니다. 저장 한도에 닿으면 새 데이터를 넣기 전에 공간을 확보해야 합니다. [D1 요금](https://developers.cloudflare.com/d1/platform/pricing/) · [D1 한도](https://developers.cloudflare.com/d1/platform/limits/)

목록 요청이 하루 1,000회이고 쿼리당 평균 5,000행을 읽으면 하루에 500만 행을 읽습니다. 화면에 20행만 반환해도 그 수를 곧바로 읽기량으로 볼 수는 없습니다. 같은 조건으로 필터 인덱스를 적용하기 전후의 `meta.rows_read`를 비교하고, 인덱스 유지에 드는 추가 쓰기는 `meta.rows_written`에서 확인하세요. [D1 사용량 측정](https://developers.cloudflare.com/d1/platform/pricing/)

![메모 저장 요청에 HTTP 201이 오면 저장 완료, 다른 응답이나 네트워크 오류가 오면 저장 미확인으로 처리하는 흐름](/assets/img/architecture/free-hosting-zero-cost-ko.svg)

이 예제는 저장 흐름 중 화면의 응답 처리만 보여줍니다. API는 DB 저장을 완료한 뒤에만 HTTP 201을 반환한다고 가정합니다. 아래 코드를 `save-note.mjs`로 저장하고 Node.js 24에서 `node save-note.mjs`를 실행하면 됩니다. 실제 API 대신 HTTP 201·503 응답과 네트워크 오류를 주입합니다.

```javascript
async function saveNote(text, request = fetch) {
  try {
    const response = await request('/api/notes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }),
    });
    return response.status === 201 ? 'saved' : 'unconfirmed';
  } catch {
    return 'unconfirmed';
  }
}

for (const status of [201, 503]) {
  console.log(await saveNote('Read the limits', async () => new Response(null, { status })));
}
console.log(await saveNote('Read the limits', async () => {
  throw new TypeError('Network error');
}));
```

로컬에서 확인한 출력은 순서대로 `saved`, `unconfirmed`, `unconfirmed`입니다.

## 3. PostgreSQL을 이미 쓰고 있다면 Workers와 Neon

기존 PostgreSQL 마이그레이션과 쿼리, PostgreSQL 전용 기능을 유지해야 한다면 DB를 Neon에 두고 Workers에서 연결하세요. 접속 문자열은 Worker 시크릿에 저장합니다. [Workers 시크릿 설정](https://developers.cloudflare.com/workers/configuration/secrets/)

Neon Free는 프로젝트당 월 100 CU-hours, PostgreSQL 저장 공간 1 GB, 월 공개 네트워크 전송량 5 GB를 제공합니다. PostgreSQL 저장 공간은 계정 전체 20 GB까지입니다. 전송량은 프로젝트 내 Postgres·Object Storage·Neon Functions가 공유합니다. 0.25 CU로 4시간 실행하면 1 CU-hour를 씁니다. 5분 동안 유휴 상태면 컴퓨팅이 중지되므로 그 뒤 첫 요청의 응답 시간을 확인하세요. 컴퓨팅이나 전송 한도로 인스턴스가 중지되면 `pg_dump` 연결도 실패할 수 있습니다. [Neon 플랜과 한도](https://neon.com/docs/introduction/plans) · [Neon 요금표](https://neon.com/pricing)

## 배포 전 체크

- 제공 주소와 선택한 Free 플랜을 확인하세요. 별도로 쓰는 도메인·메일·스토리지의 요금 조건도 확인합니다.
- Workers 요청 수와 D1 읽기·쓰기 행 수 또는 Neon 컴퓨팅·전송량을 계측하세요. 저장을 확인한 경우에만 성공으로 표시합니다.
- 한도에 닿기 전에 D1은 `wrangler d1 export`, PostgreSQL은 `pg_dump`로 내보내세요. 별도 환경에 복원해 테이블과 대표 조회를 확인합니다. 허용할 수 있는 중단 시간과 실제 사용량을 기준으로 이전하거나 유료로 전환할 시점을 정하세요. [D1 내보내기·가져오기](https://developers.cloudflare.com/d1/best-practices/import-export-data/) · [Neon 내보내기 조건](https://neon.com/docs/introduction/plans)

정적 호스팅으로 시작하고, 방문자가 데이터를 저장해야 할 때 API와 DB를 추가하세요.

## 관련 글

- [무료 배포 환경 비교](/ko/posts/2026-11-28-free-deployment-guide/)
- [Cloudflare Workers와 Neon으로 메모 앱 만들기](/ko/posts/2026-11-28-cloudflare-workers-neon-notes/)
