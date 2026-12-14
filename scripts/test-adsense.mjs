import {strict as assert} from "node:assert";
import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";

const ownershipMeta = '<meta name="google-adsense-account" content="ca-pub-2488826942326109">';
assert.equal(readFileSync("dist/ads.txt", "utf8"), "google.com, pub-2488826942326109, DIRECT, f08c47fec0942fa0\n");
const privacy = JSON.parse(readFileSync("src/lib/privacy.json", "utf8"));
for (const [lang, copy] of Object.entries(privacy)) {
  const homepage = readFileSync(`dist/${lang}/index.html`, "utf8");
  const page = readFileSync(`dist/${lang}/privacy/index.html`, "utf8");
  const article = page.match(/<article class="privacy prose"[^>]*>([\s\S]*?)<\/article>/)?.[1] || "";
  assert.ok(homepage.includes(`href="/${lang}/privacy/"`), `${lang}: footer link`);
  assert.ok(article.includes(`>${copy.title}</h1>`), `${lang}: heading`);
  assert.ok(article.includes(`>${copy.analytics}</p>`) && article.includes(`>${copy.ads}</p>`), `${lang}: disclosure`);
  assert.ok(article.includes('href="https://policies.google.com/technologies/partner-sites"'), `${lang}: Google link`);
}
const sourceSummaryDigests = ["2026-07-16", "2026-09-13", "2026-10-14"];
const withoutAds = [
  "dist/index.html", "dist/404.html", "dist/review/index.html",
  "dist/en/search/index.html", "dist/en/about/index.html", "dist/en/archive/index.html",
  "dist/en/guides/index.html", "dist/en/posts/index.html", "dist/ko/digest/index.html",
  "dist/ko/digest/page/2/index.html", "dist/ko/categories/index.html",
  "dist/ko/digest/2026-03-16/index.html",
  ...sourceSummaryDigests.map(date => `dist/ko/digest/${date}/index.html`),
  ...Object.keys(privacy).flatMap(lang => [`dist/${lang}/index.html`, `dist/${lang}/privacy/index.html`]),
];
for (const path of withoutAds) {
  const html = readFileSync(path, "utf8");
  assert.equal((html.match(/google-adsense-account/g) || []).length, 1, path);
  assert.ok(html.includes(ownershipMeta), path);
  assert.ok(!html.includes("pagead/js/adsbygoogle.js"), path);
}
const koreanSearch = JSON.parse(readFileSync("dist/ko/search-index.json", "utf8"));
for (const date of ["2026-04-27", ...sourceSummaryDigests]) {
  const url = `/ko/digest/${date}/`;
  const html = readFileSync(`dist${url}index.html`, "utf8");
  assert.ok(html.includes(`<link rel="canonical" href="https://youdozi.github.io${url}">`), url);
  assert.ok(!html.includes('content="noindex'), url);
  assert.ok(koreanSearch.some(entry => entry.url === url), url);
}
for (const path of [
  "dist/en/posts/2026-10-30-webclient-timeout-retry/index.html",
  "dist/ko/digest/2026-04-07/index.html",
  "dist/ko/digest/2026-04-12/index.html",
  "dist/ko/digest/2026-04-27/index.html",
  "dist/ko/digest/2026-04-28/index.html",
  "dist/ko/digest/2026-09-24/index.html",
  "dist/ko/digest/2026-10-24/index.html",
  "dist/en/digest/2026-10-24/index.html",
  "dist/en/digest/2026-12-01/index.html",
  "dist/en/digest/2026-04-08-dynatrace-github-runtime-alert-context/index.html",
]) {
  const html = readFileSync(path, "utf8");
  assert.equal((html.match(/google-adsense-account/g) || []).length, 1, path);
  assert.ok(html.includes(ownershipMeta), path);
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(match => match[1]).filter(script => script.includes("pagead/js/adsbygoogle.js"));
  assert.equal(scripts.length, 1, path);
  for (const hostname of ["youdozi.github.io", "localhost", "preview.example.com"]) {
    const appended = [];
    runInNewContext(scripts[0], {location: {hostname}, document: {createElement: () => ({}), head: {append: element => appended.push(element)}}});
    assert.equal(appended.length, hostname === "youdozi.github.io" ? 1 : 0, `${path}: ${hostname}`);
    if (appended.length) assert.deepEqual({...appended[0]}, {async: true, src: "https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-2488826942326109", crossOrigin: "anonymous"});
  }
}
console.log("AdSense output verified without network requests");
