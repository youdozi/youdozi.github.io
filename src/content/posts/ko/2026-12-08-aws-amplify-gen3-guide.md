---
{
  "title": "AWS Amplify Gen 3 입문 — GitHub의 React 앱 배포하기",
  "description": "GitHub의 React + Vite 앱을 Amplify Gen 3에 연결하고, 빌드 산출물과 브라우저 라우팅, Basic 플랜 한도를 확인합니다.",
  "language": "ko",
  "translationKey": "2026-12-08-aws-amplify-gen3-guide",
  "routeSlug": "2026-12-08-aws-amplify-gen3-guide",
  "kind": "post",
  "publishedAt": "2026-12-08T13:08:22+09:00",
  "categories": [
    "tips"
  ],
  "tags": [
    "aws",
    "deployment",
    "react",
    "vite"
  ],
  "reviewedAt": "2026-12-08",
  "reviewStatus": "source-audited",
  "reviewScope": "AWS 공식 문서를 대조하고 Node.js 24.13.0과 Vite 8.4.1에서 React 샘플의 로컬 빌드를 확인했습니다. 실제 AWS 계정에서 콘솔 배포와 GitHub 푸시에 따른 재배포는 실행하지 않았습니다.",
  "reviewSources": [
    "https://aws.amazon.com/about-aws/whats-new/2026/11/reintroducing-aws-amplify-for-web-apps/",
    "https://docs.aws.amazon.com/amplify/latest/userguide/deploy-your-app-app.html",
    "https://docs.aws.amazon.com/amplify/latest/userguide/amplify-gen3-vs-amplify-hosting.html",
    "https://docs.aws.amazon.com/amplify/latest/userguide/yml-specification-syntax.html#config-ref-deploy",
    "https://docs.aws.amazon.com/amplify/latest/userguide/redirects.html#redirects-example-spa",
    "https://aws.amazon.com/amplify/pricing/",
    "https://docs.aws.amazon.com/amplify/latest/userguide/pricing.html"
  ]
}
---

React 앱에서 `npm run build`를 실행하면 브라우저에 제공할 HTML, JavaScript, CSS가 만들어진다. AWS Amplify에 GitHub 저장소를 연결하면 이 빌드와 배포를 맡길 수 있다. 처음에는 Vite로 만든 React 앱 하나를 연결하고, `main`에 올린 변경이 공개 주소에 반영되는지 확인해 보자.

AWS가 2026년 11월 30일 발표한 **Amplify Gen 3**는 웹 호스팅에 PostgreSQL, 데이터 API, 사용자 인증을 추가할 수 있다. 이 글에서는 저장소 루트에 있는 React + Vite 앱을 **프런트엔드만** 배포한다. [AWS 공식 발표](https://aws.amazon.com/about-aws/whats-new/2026/11/reintroducing-aws-amplify-for-web-apps/)

## 1. 로컬에서 배포할 파일 확인하기

AWS 계정과 GitHub 저장소가 필요하다. 저장소 루트에 `package.json`과 `package-lock.json`을 커밋하고, 같은 위치에서 빌드를 실행한다.

![React + Vite 소스 → 로컬과 Amplify에서 빌드 → 산출물 dist/index.html → 공개 URL에 배포](/assets/img/architecture/amplify-gen3-deploy-ko.svg)

GitHub의 React + Vite 소스를 로컬에서 먼저 빌드해 산출물을 확인한다. 연결한 `main`의 소스를 Amplify가 다시 빌드하고 산출물을 공개 URL에 배포한다.

```bash
npm ci
npm run build
test -f dist/index.html && echo "dist/index.html"
```

Vite 기본 설정에서는 `dist`가 산출물 폴더다. 프로젝트에서 `build.outDir`을 바꿨다면 실제 출력 경로를 사용한다. Amplify가 배포에 사용하는 것은 이 폴더에 만들어진 파일이므로, 로컬에서 `index.html`의 위치를 먼저 확인하면 어떤 값을 써야 할지 알 수 있다. [AWS 앱 생성 및 배포 문서](https://docs.aws.amazon.com/amplify/latest/userguide/deploy-your-app-app.html)

## 2. GitHub 저장소 연결하고 배포하기

1. **Amplify Gen 3 콘솔**에서 **Deploy from GitHub**를 선택한다.
2. GitHub App 설치 화면에서 **Only select repositories**를 선택하고 배포할 저장소를 지정한다.
3. 저장소와 프로덕션 브랜치 `main`을 선택하고 **App name**을 입력한다. 앱이 저장소 루트에 있다면 **Root directory**는 `./`로 둔다.
4. 감지된 프레임워크와 빌드 설정을 확인한다. 이 예제의 설치 명령은 `npm ci`, 빌드 명령은 `npm run build`, 출력 폴더는 `dist`다. **Create and Deploy**를 누른다.
5. 배포가 끝나면 콘솔에 표시된 URL을 열어 첫 화면을 확인한다. 화면 문구 하나를 바꿔 `main`에 푸시한 뒤, 새 배포에서 문구가 바뀌면 GitHub 연결까지 확인한 셈이다. [GitHub 배포 절차](https://docs.aws.amazon.com/amplify/latest/userguide/deploy-your-app-app.html)

설정 파일을 다루는 문서를 찾을 때는 콘솔에서 사용하는 제품 이름도 확인한다. **Gen 3**의 저장소 설정은 `amplify.jsonc`를 사용한다. 기존 **Amplify Hosting**에서는 빌드 설정에 `amplify.yml`을 사용한다. Gen 3에서 출력 폴더를 지정할 때는 `deploy.output_directory`에 실제 경로를 넣는다. [Gen 3와 Amplify Hosting 비교](https://docs.aws.amazon.com/amplify/latest/userguide/amplify-gen3-vs-amplify-hosting.html) · [Gen 3 설정 레퍼런스](https://docs.aws.amazon.com/amplify/latest/userguide/yml-specification-syntax.html#config-ref-deploy)

## 3. 첫 화면은 열리는데 `/settings`에서 새로고침하면 404가 뜬다면

React Router로 만든 `/settings`는 앱이 로드된 뒤 브라우저에서 해석하는 경로다. 앱 안에서 링크를 누르면 화면이 열려도, 주소창에 `/settings`를 직접 입력하거나 새로고침하면 브라우저는 서버에 그 경로를 요청한다. 서버에 해당 파일이 없으면 404가 날 수 있다.

브라우저에서 라우팅하는 앱이라면 `amplify.jsonc` 최상위에 `"spa_fallback": "/index.html"`을 추가한다. 아래의 `react-demo`를 콘솔에서 정한 앱 이름으로 바꾼다.

```json
{
  "name": "react-demo",
  "deploy": {
    "install": "npm ci",
    "build": "npm run build",
    "output_directory": "dist"
  },
  "spa_fallback": "/index.html"
}
```

다시 배포한 뒤 **주소창에서 `/settings`를 바로 열고 새로고침**해 본다. 루트 화면과 내부 링크만 확인하면 이 문제를 놓치기 쉽다. [AWS의 SPA 경로 설정](https://docs.aws.amazon.com/amplify/latest/userguide/redirects.html#redirects-example-spa)

## 무료로 시작할 때 확인할 것

2026년 12월 8일 기준 Gen 3 **Basic**은 월 **$0**이며 빌드·컴퓨팅, 데이터 전송, CDN 요청에 사용량 한도가 있다. Basic에서 데이터 전송이나 CDN 요청 한도를 넘기면 한도가 갱신되거나 플랜을 올릴 때까지 사이트 제공이 중단된다. 연결한 S3, Route 53, CloudWatch Logs 등은 서비스별 요금이 적용될 수 있다. 개인 데모를 넘어 운영에 쓸 때는 월 요금과 함께 **한도에 도달하면 배포와 사이트 접속에 어떤 영향이 생기는지** 확인해 두는 편이 좋다. [Amplify 요금](https://aws.amazon.com/amplify/pricing/) · [사용량 한도와 초과 시 동작](https://docs.aws.amazon.com/amplify/latest/userguide/pricing.html)

---

*AWS 공식 문서를 대조하고 Node.js 24.13.0과 Vite 8.4.1에서 React 샘플의 로컬 빌드를 확인했습니다. 실제 AWS 계정에서 콘솔 배포와 GitHub 푸시에 따른 재배포는 실행하지 않았습니다.*
