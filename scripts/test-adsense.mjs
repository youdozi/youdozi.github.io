import {strict as assert} from "node:assert";
import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";

const ownershipMeta = '<meta name="google-adsense-account" content="ca-pub-2488826942326109">';
const adsLoader = "https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-2488826942326109";
const analyticsLoader = "https://www.googletagmanager.com/gtag/js?id=G-XZVJ0K06M9";
const denied = {ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied", analytics_storage: "denied"};
const consentRegions = "AT BE BG CH CY CZ DE DK EE ES FI FR GB GR HR HU IE IS IT LI LT LU LV MT NL NO PL PT RO SE SI SK".split(" ");

function runGoogleScripts(html, hostname, analyticsDisabled = false) {
  const window = {dataLayer: [], addEventListener() {}};
  const appended = [];
  // Script insertion is recorded in the VM without loading any remote code.
  const sandbox = {window, location: {hostname}, localStorage: {getItem: () => String(analyticsDisabled)}, document: {
    createElement: () => ({}),
    head: {append: element => appended.push({element, commands: window.dataLayer.length})},
  }};
  for (const [, script] of html.matchAll(/<script>([\s\S]*?)<\/script>/g)) {
    if (/dataLayer|googletagmanager\.com\/gtag\/js|pagead\/js\/adsbygoogle\.js/.test(script)) runInNewContext(script, sandbox);
  }
  return {window, appended};
}

function checkGoogleScripts(html, path, {ads = false, analytics = true} = {}) {
  for (const hostname of ["youdozi.github.io", "localhost", "preview.example.com"]) {
    const {window, appended} = runGoogleScripts(html, hostname);
    const live = hostname === "youdozi.github.io";
    const commands = window.dataLayer.map(command => [...command]);
    assert.deepEqual(appended.map(({element}) => element.src), live ? [
      ...(ads ? [adsLoader] : []), ...(analytics ? [analyticsLoader] : []),
    ] : [], `${path}: ${hostname}`);
    if (!live || !analytics) {
      assert.deepEqual(commands, [], path);
      continue;
    }
    assert.deepEqual(commands.map(([name, action]) => name === "consent" ? [name, action] : [name]), [
      ["consent", "default"], ["js"], ["config"],
    ], path);
    assert.equal(commands[2][1], "G-XZVJ0K06M9", path);
    const {region, wait_for_update, ...signals} = commands[0][2];
    assert.deepEqual(signals, denied, path);
    assert.deepEqual([...region].sort(), consentRegions, path);
    assert.equal(wait_for_update, 500, path);
    if (ads) {
      assert.equal(appended[0].commands, 1, path);
      assert.deepEqual({...appended[0].element}, {async: true, src: adsLoader, crossOrigin: "anonymous"}, path);
    }
    assert.equal(appended.at(-1).commands, 3, path);
  }
}

assert.equal(readFileSync("dist/ads.txt", "utf8"), "google.com, pub-2488826942326109, DIRECT, f08c47fec0942fa0\n");
const privacy = JSON.parse(readFileSync("src/lib/privacy.json", "utf8"));
for (const [lang, copy] of Object.entries(privacy)) {
  const homepage = readFileSync(`dist/${lang}/index.html`, "utf8");
  const page = readFileSync(`dist/${lang}/privacy/index.html`, "utf8");
  const article = page.match(/<article class="privacy prose"[^>]*>([\s\S]*?)<\/article>/)?.[1] || "";
  assert.ok(homepage.includes(`href="/${lang}/privacy/"`), `${lang}: footer link`);
  assert.ok(article.includes(`>${copy.title}</h1>`), `${lang}: heading`);
  for (const disclosure of [copy.analytics, copy.consent, copy.ads]) {
    assert.ok(article.includes(`>${disclosure}</p>`), `${lang}: disclosure`);
  }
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
  checkGoogleScripts(html, path, {analytics: !["dist/index.html", "dist/review/index.html"].includes(path)});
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
  checkGoogleScripts(html, path, {ads: true});
}

const article = readFileSync("dist/ko/digest/2026-04-27/index.html", "utf8");
const noCmp = readFileSync("dist/en/about/index.html", "utf8");
const host = "youdozi.github.io";
const firstVisit = runGoogleScripts(article, host).window;
const wait = firstVisit.dataLayer[0][2].wait_for_update;
const accepted = {...denied, analytics_storage: "granted"};
// Model Google's documented tag behavior and inject only CMP-originated choices.
function measurementState({dataLayer}, country, elapsed) {
  const update = dataLayer.findLast(([command, action]) => command === "consent" && action === "update");
  if (update) return update[2];
  const {region, wait_for_update, ...defaults} = dataLayer[0][2];
  if (!region.includes(country)) return undefined;
  return elapsed < wait_for_update ? "waiting" : defaults;
}
for (const country of ["DE", "NO", "GB", "CH"]) {
  assert.equal(measurementState(firstVisit, country, wait - 1), "waiting");
  assert.deepEqual(measurementState(firstVisit, country, wait), denied);
}
assert.equal(measurementState(firstVisit, "KR", 0), undefined);
assert.equal(measurementState(firstVisit, "US", 0), undefined);
firstVisit.gtag("consent", "update", accepted);
assert.deepEqual(measurementState(firstVisit, "GB", wait + 1), accepted);

const revisit = runGoogleScripts(article, host).window;
revisit.gtag("consent", "update", accepted);
assert.deepEqual(measurementState(revisit, "GB", 100), accepted);
revisit.gtag("consent", "update", denied);
assert.deepEqual(measurementState(revisit, "GB", wait), denied);
const afterRevocation = runGoogleScripts(article, host).window;
afterRevocation.gtag("consent", "update", denied);
assert.deepEqual(measurementState(afterRevocation, "GB", 100), denied);
const decline = runGoogleScripts(article, host).window;
decline.gtag("consent", "update", denied);
assert.deepEqual(measurementState(decline, "GB", 100), denied);
const loaderFree = runGoogleScripts(noCmp, host);
assert.deepEqual(loaderFree.appended.map(({element}) => element.src), [analyticsLoader]);
assert.deepEqual(measurementState(loaderFree.window, "GB", wait), denied);
const optedOut = runGoogleScripts(article, host, true);
assert.deepEqual(optedOut.appended.map(({element}) => element.src), [adsLoader]);
assert.deepEqual(optedOut.window.dataLayer.map(([name, action]) => [name, action]), [["consent", "default"]]);
console.log("AdSense and Consent Mode output verified without network requests");
