import test from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import YAML from 'yaml';
import { crossCategoryKeys } from '../src/lib/technical-guides.ts';
import { readArticle } from './technical-publication.mjs';
import { createHash } from 'node:crypto';
import { convertPost } from './migrate-jekyll.mjs';

test('each original post retains its provenance and a unique language route after review', async () => {
  const routes = new Set(); const sources = new Set(); const translations = new Set();
  const files = await readdir('src/content/posts/ko');
  for (const file of files) {
    const source = await readFile(`src/content/posts/ko/${file}`, 'utf8');
    const [, front, body] = source.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
    const data = YAML.parse(front);
    if (data.legacySource) {
      const original = await readFile(data.legacySource,'utf8');
      const expected = convertPost(original, data.legacySource);
      if (data.reviewedAt) {
        assert.equal(data.archiveBodySha256, createHash('sha256').update(expected.body).digest('hex'), data.legacySource);
        assert.ok(data.reviewScope && data.reviewSources.length > 0, data.legacySource);
        assert.ok(body.trim().length > 0);
      } else assert.equal(body, expected.body, data.legacySource);
      assert.equal(data.routeSlug, expected.metadata.routeSlug);
      assert.ok(!sources.has(data.legacySource)); sources.add(data.legacySource);
    } else {
      assert.equal(data.legacyUrl, undefined, 'New posts do not invent legacy routes');
      assert.equal(data.archiveBodySha256, undefined, 'New posts do not invent archive hashes');
      assert.ok(body.trim().length > 0 && data.description && data.reviewScope && data.reviewSources.length > 0);
    }
    assert.equal(data.language, 'ko');
    assert.equal(typeof data.routeSlug, 'string');
    const route = `/ko/${data.kind === 'digest' ? 'digest' : 'posts'}/${data.routeSlug}/`;
    assert.ok(!routes.has(route), `duplicate ${route}`); routes.add(route);
    assert.ok(!translations.has(data.translationKey)); translations.add(data.translationKey);
  }
  async function originals(dir) {
    return (await Promise.all((await readdir(dir,{withFileTypes:true})).map(e => e.isDirectory() ? originals(`${dir}/${e.name}`) : Promise.resolve(e.name.endsWith('.markdown') ? [`${dir}/${e.name}`] : [])))).flat();
  }
  assert.deepEqual([...sources].sort(), (await originals('_posts')).sort(), 'Every original source retains exactly one reviewed Korean edition');
});

test('migration converts prose attributes and image spaces while preserving code', () => {
  const content = '---\ntitle: Example\ndate: 2026-01-01 00:00:00 +0900\ncategories: [java]\ntags: []\n---\n![image](/assets/my image.png){:width="40%"}\n```sh\necho "{:literal}"\n```\n';
  const post = convertPost(content,'_posts/2026-01-01-example.markdown');
  assert.match(post.body,/my%20image.png/);
  assert.ok(!post.body.includes('width="40%"'));
  assert.ok(post.body.includes('echo "{:literal}"'));
  assert.equal(post.metadata.legacyUrl,'/java/example/');
  assert.equal(post.metadata.publishedAt,'2025-12-31T15:00:00.000Z');
});

test('automation creates a draft review PR and reusable validation cannot deploy', async () => {
  const pipeline = YAML.parse(await readFile('.github/workflows/dev-content-pipeline.yml','utf8'));
  assert.equal(pipeline.on.workflow_dispatch.inputs.preview.default,false);
  assert.equal(pipeline.jobs.publish, undefined);
  assert.equal(pipeline.jobs.generate.if, "github.ref == 'refs/heads/main'");
  assert.equal(pipeline.jobs.validate.uses,'./.github/workflows/site-checks.yml');
  assert.equal(pipeline.jobs.validate.with.ref,'${{ needs.generate.outputs.commit_sha }}');
  assert.deepEqual(pipeline.jobs.review.needs,['generate','validate']);
  assert.equal(pipeline.jobs.generate.permissions['pages'], undefined);
  assert.equal(pipeline.jobs.review.permissions['pages'], undefined);
  const commit = pipeline.jobs.generate.steps.find(step=>step.id==='commit').run;
  assert.match(commit,/git push origin "HEAD:refs\/heads\/\$branch"/);
  assert.ok(!/git push[^\n]*main/.test(commit));
  const review = pipeline.jobs.review.steps.at(-1).with.script;
  assert.match(review,/draft: true/);
  assert.match(review,/createWorkflowDispatch/);
  assert.match(review,/workflow_id: 'site-quality-gates.yml', ref: process.env.REVIEW_BRANCH/);
  assert.equal(pipeline.jobs.review.permissions.actions,'write');
  assert.ok(!/pulls\.merge|enableAutoMerge|auto_merge/.test(review));
  const pending = pipeline.jobs.generate.steps.find(step=>step.id==='pending').with.script;
  const output = {};
  const AsyncFunction = Object.getPrototypeOf(async function(){}).constructor;
  const runPending = new AsyncFunction('github','context','core',pending);
  const context = {repo:{owner:'youdozi',repo:'youdozi.github.io'}};
  const github = {rest:{pulls:{list(){}}},paginate:async()=>[{html_url:'review-url',head:{repo:{full_name:'youdozi/youdozi.github.io'},ref:'content/digest-review-1'}}]};
  const core = {setOutput:(key,value)=>output[key]=value,summary:{addRaw(){return this;},async write(){}}};
  await runPending(github,context,core);
  assert.equal(output.exists,true);
  github.paginate=async()=>[];
  await runPending(github,context,core);
  assert.equal(output.exists,false);
  assert.equal(pipeline.jobs.generate.steps.find(step=>step.id==='digest').if, "steps.pending.outputs.exists != 'true'");
  const site = YAML.parse(await readFile('.github/workflows/site-quality-gates.yml','utf8'));
  assert.equal(site.on.workflow_call,undefined);
  assert.equal(site.jobs.build.uses,'./.github/workflows/site-checks.yml');
  assert.match(site.jobs.deploy.if,/github.ref == 'refs\/heads\/main'/);
  assert.match(site.jobs.deploy.if,/github.event_name == 'push'/);
  assert.ok(site.jobs.deploy.steps.some(s=>s.uses==='actions/deploy-pages@v4'));
  const checks = YAML.parse(await readFile('.github/workflows/site-checks.yml','utf8'));
  assert.deepEqual(Object.keys(checks.jobs),['build']);
  assert.deepEqual(checks.permissions,{contents:'read'});
  assert.equal(checks.jobs.build.steps[0].with.ref,'${{ inputs.ref }}');
  assert.equal(checks.on.workflow_call.inputs.pages_artifact.default,false);

});

test('HTTP client cache is seeded only on main and never replaces the published example check', async () => {
  const seed = YAML.parse(await readFile('.github/workflows/http-client-cache.yml', 'utf8'));
  const checks = YAML.parse(await readFile('.github/workflows/site-checks.yml', 'utf8'));
  assert.deepEqual(seed.on.push.branches, ['main']);
  assert.equal(seed.jobs.warm.if, "github.ref == 'refs/heads/main'");
  assert.deepEqual(seed.permissions, {contents: 'read'});
  const writer = seed.jobs.warm.steps.find(step => step.id === 'modules');
  const steps = checks.jobs.build.steps;
  const restore = steps.find(step => step.id === 'http_client_modules');
  const check = steps.find(step => step.id === 'example_http_client_comparison');
  assert.equal(writer.uses, 'actions/cache@v4');
  assert.equal(restore.uses, 'actions/cache/restore@v4');
  assert.deepEqual(restore.with, writer.with);
  assert.match(writer.with.path, /http-client-cache\/modules-2$/);
  assert.ok(steps.indexOf(restore) < steps.indexOf(check));
  assert.equal(restore.if, check.if);
  assert.doesNotMatch(check.if, /cache-hit/);
  assert.match(check.run, /GRADLE_RO_DEP_CACHE/);
  assert.equal(check.run.trim().split('\n').at(-1), 'python3 -B scripts/check_http_client_comparison.py');
});

test('Astro renders paired editions, reciprocal language links, and escapes source titles', async () => {
  const { writeFile, unlink } = await import('node:fs/promises');
  const { spawnSync } = await import('node:child_process');
  const result = spawnSync('python3', ['-B', '-c', "import sys,json;sys.path.insert(0,'scripts');from test_bilingual_digest import article;a=article();a['publishedAt']='2000-01-01T00:00:00+09:00';a['editions']['en']['title']='Literal {{ 7 | times: 7 }} <script>alert(1)</script>';print(json.dumps({'date':'2000-01-01','publishedAt':'2000-01-01T01:00:00+09:00','articles':[a]}))"], {encoding:'utf8'});
  assert.equal(result.status,0,result.stderr);
  const fixture='src/content/digests/2000-01-01.json';
  const metadataFixture='src/content/posts/en/2000-01-02-metadata-fixture.md';
  const metadataTitle='Literal <tag> & "</script><script>window.__metadataProbe=1</script>" \\u003c';
  let metadataCreated=false;
  const {publishBatch,checkPublished}=await import('./translations.mjs');
  const batch=JSON.parse(await readFile('.pipeline/translations/batches/pilot-001.json','utf8'));
  const spanishBatch=JSON.parse(await readFile('.pipeline/translations/batches/spanish-001.json','utf8'));
  const source=JSON.parse(await readFile(`src/content/renewals/${batch.translations[0].renewalId}.json`,'utf8'));
  const translationFiles=[];
  const existingTranslations=new Map();
  function recentFeedItem(feed,url,updatedAt){
    const items=feed.match(/<item>[\s\S]*?<\/item>/g)||[];
    assert.ok(items.length<=30);
    const cutoff=Math.min(...items.map(item=>Date.parse(item.match(/<atom:updated>(.*?)<\/atom:updated>/)[1])));
    const item=items.find(item=>item.includes(`<guid isPermaLink="true">${url}</guid>`));
    if(items.length<30||Date.parse(updatedAt)>cutoff)assert.ok(item,`Recent article omitted from RSS: ${url}`);
    if(items.length===30&&Date.parse(updatedAt)<cutoff)assert.equal(item,undefined,'Older articles stay outside the latest30 RSS entries');
    return item;
  }

  try {
    await writeFile(fixture,result.stdout,{flag:'wx'});
    await writeFile(metadataFixture,'---\n'+YAML.stringify({
      title:metadataTitle,description:'Literal <summary> & "quotes"',language:'en',
      translationKey:'metadata-regression-fixture',routeSlug:'2000-01-02-metadata-fixture',kind:'post',
      publishedAt:'2000-01-02T00:00:00Z',updatedAt:'2000-01-03T00:00:00Z',categories:['springboot'],tags:[],
    })+'---\nTemporary metadata test text.\n',{flag:'wx'});
    metadataCreated=true;
    const records=[],missing=[];
    for(const draft of [...batch.translations,...spanishBatch.translations]){
      const path=`src/content/translations/${draft.language}-${draft.renewalId}.json`;
      let bytes;
      try{bytes=await readFile(path,'utf8');}catch(error){if(error.code!=='ENOENT')throw error;}
      if(bytes===undefined){missing.push(draft);continue;}
      existingTranslations.set(path,bytes);
      const record=JSON.parse(bytes);
      assert.deepEqual(record.edition,draft.edition,'Published pilot must match its reviewed draft');
      assert.equal(record.reviewFocus,draft.reviewFocus);
      records.push(record);
    }
    if(missing.length){
      const created=await publishBatch({...batch,translations:missing},{reviewedBy:'Build test fixture',pullRequest:1,basis:'Temporary integration fixture, removed after test'});
      translationFiles.push(...created.map(t=>`src/content/translations/${t.language}-${t.renewalId}.json`));
      records.push(...created);
    }
    const published=records.filter(record=>record.renewalId===source.id);
    await checkPublished();
    const approvedTranslations=await Promise.all((await readdir('src/content/translations')).filter(file=>file.endsWith('.json')).map(async file=>JSON.parse(await readFile(`src/content/translations/${file}`,'utf8'))));

    const assets=spawnSync(process.execPath,['scripts/prepare-public.mjs'],{encoding:'utf8'});assert.equal(assets.status,0,assets.stderr);
    const build=spawnSync(process.execPath,['node_modules/astro/bin/astro.mjs','build'],{encoding:'utf8',maxBuffer:8*1024*1024});
    assert.equal(build.status,0,build.stderr);
    const checked=spawnSync('python3',['-B','scripts/check_dist_parallel.py',
      'scripts/check_site.py','scripts/check_seo.py','scripts/check_metadata.py','scripts/check_discovery.py'
    ],{encoding:'utf8'});
    assert.equal(checked.status,0,checked.stdout+checked.stderr);
    const metadataHtml=await readFile('dist/en/posts/2000-01-02-metadata-fixture/index.html','utf8');
    const metadataRaw=metadataHtml.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1];
    assert.equal(JSON.parse(metadataRaw).find(item=>item['@type']==='BlogPosting').headline,metadataTitle);
    assert.ok(!metadataRaw.includes('<'));
    assert.ok(!metadataHtml.includes('hreflang="ja"'),'An untranslated fixture must not invent a Japanese counterpart');
    const metadataHeading=metadataHtml.match(/<h1>([\s\S]*?)<\/h1>/)[1];
    assert.ok(!metadataHeading.includes('<script>'));
    assert.ok(metadataHeading.includes('&lt;script&gt;'));
    const en=await readFile('dist/en/digest/2000-01-01/index.html','utf8');
    const ko=await readFile('dist/ko/digest/2000-01-01/index.html','utf8');
    assert.match(en,/<html lang="en">/);assert.match(ko,/<html lang="ko">/);
    assert.match(en,/hreflang="ko" href="https:\/\/youdozi.github.io\/ko\/digest\/2000-01-01\/"/);
    assert.match(ko,/hreflang="en" href="https:\/\/youdozi.github.io\/en\/digest\/2000-01-01\/"/);
    assert.match(en,/Literal \{\{ 7 \| times: 7 \}\}/);
    assert.ok(!en.includes('<script>alert(1)</script>'));
    assert.match(en,/&lt;script&gt;/);
    const fixtureGraph=JSON.parse(en.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
    assert.ok(!JSON.stringify(fixtureGraph).includes('\\u003c'));
    assert.ok(!en.includes('Source evidence'));assert.ok(!ko.includes('원문 인용 근거'));
    for(const [lang,html] of [['en',en],['ko',ko]]){
      const article=JSON.parse(result.stdout).articles[0];
      assert.ok(html.includes(article.url));
      for(const claim of article.editions[lang].claims)assert.ok(html.includes(claim.text));
    }
    const englishIndex=JSON.parse(await readFile('dist/en/search-index.json','utf8'));
    assert.ok(englishIndex.some(entry => entry.url === '/en/digest/2000-01-01/'));
    assert.ok(englishIndex.some(entry => entry.url === '/en/posts/2023-09-19-springboot-test-webclient/'));
    const koreanIndex=JSON.parse(await readFile('dist/ko/search-index.json','utf8'));
    assert.ok(!koreanIndex.some(entry=>entry.url==='/ko/digest/2026-03-16/'));
    const sample=await readFile('dist/ko/digest/2026-03-16/index.html','utf8');
    assert.match(sample,/noindex,follow/);assert.match(sample,/예제 데이터/);
    assert.ok(!sample.includes('<details class="article-toc"'));
    const sitemap=await readFile('dist/sitemap.xml','utf8');
    const rootEntry=await readFile('dist/index.html','utf8');
    assert.match(rootEntry,/<noscript><meta http-equiv="refresh" content="0;url=\/en\/"[^>]*><\/noscript>/);
    assert.ok(rootEntry.includes('data-published-languages="en,ko,zh-CN,ja,de,fr,ru,es,hi"'));
    assert.ok(rootEntry.includes('noindex,follow'));
    assert.ok(rootEntry.includes('rel="canonical" href="https://youdozi.github.io/en/"'));
    assert.ok(!sitemap.includes('<loc>https://youdozi.github.io/</loc>'));
    for(const lang of ['en','ko','zh-CN','ja','de','fr','ru','es','hi']) {
      const archive=await readFile('dist/'+lang+'/archive/index.html','utf8');
      const index=JSON.parse(await readFile('dist/'+lang+'/search-index.json','utf8'));
      const graph=JSON.parse(archive.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
      const list=graph.find(item=>item['@type']==='ItemList');
      const collection=graph.find(item=>item['@type']==='CollectionPage');
      assert.equal(list.numberOfItems,index.length);
      assert.deepEqual(list.itemListElement.map(item=>item.url).sort(),index.map(item=>'https://youdozi.github.io'+item.url).sort());
      assert.deepEqual(list.itemListElement.map(item=>item.position),Array.from({length:index.length},(_,i)=>i+1));
      assert.ok(sitemap.includes('<loc>https://youdozi.github.io/'+lang+'/archive/</loc><lastmod>'+collection.dateModified+'</lastmod>'));
      const home=await readFile('dist/'+lang+'/index.html','utf8');
      assert.ok(home.includes('href="/'+lang+'/archive/"'));
      if(!['en','ko'].includes(lang)) {
        const header=home.match(/<header class="site-header[^>]*>([\s\S]*?)<\/header>/)[1];
        const footer=home.match(/<footer class="site-footer[^>]*>([\s\S]*?)<\/footer>/)[1];
        const hasPosts=index.some(entry=>entry.url.startsWith('/'+lang+'/posts/'));
        assert.equal(header.includes('href="/'+lang+'/posts/"'),hasPosts);
        assert.equal(footer.includes('href="/'+lang+'/tags/"'),hasPosts);
        for(const kind of ['posts','tags']) {
          const listing=await readFile('dist/'+lang+'/'+kind+'/index.html','utf8');
          assert.equal(listing.includes('class="empty"'),!hasPosts);
          if(!hasPosts)assert.ok(listing.includes('href="/'+lang+'/archive/"'));
        }
      }
      const notFound=await readFile('dist/404.html','utf8');
      assert.ok(notFound.includes('href="/'+lang+'/archive/" lang="'+lang+'"'));
    }
    for(const lang of ['en','ko','zh-CN','ja','de','fr','ru','es','hi']) {
      const search=await readFile(`dist/${lang}/search/index.html`,'utf8');
      assert.ok(search.includes('noindex,follow'));
      assert.ok(search.includes('aria-controls="results"'));
      assert.ok(search.includes('data-loading='));assert.ok(search.includes('data-count='));
      assert.match(search,/<button[^>]*id="search-retry"[^>]*hidden/);
      const fallback=search.match(/<noscript>([\s\S]*?)<\/noscript>/)?.[1];
      assert.ok(fallback?.includes(`href="/${lang}/archive/"`));
      assert.ok(!sitemap.includes(`<loc>https://youdozi.github.io/${lang}/search/</loc>`));
    }
    const postLanguages=['en','ko','zh-CN','ja','de','fr','ru','es','hi'];
    const availability=Object.fromEntries(await Promise.all(postLanguages.map(async lang=>{
      const index=JSON.parse(await readFile(`dist/${lang}/search-index.json`,'utf8'));
      return [lang,index.some(entry=>entry.url.startsWith(`/${lang}/posts/`))];
    })));
    for (const lang of postLanguages) {
      const listing=await readFile(`dist/${lang}/posts/index.html`,'utf8');
      assert.equal(listing.includes('noindex,follow'),!availability[lang]);
      assert.equal(sitemap.includes(`<loc>https://youdozi.github.io/${lang}/posts/</loc>`),availability[lang]);
      if(availability[lang])for(const other of postLanguages)assert.equal(listing.includes(`hreflang="${other}" href="https://youdozi.github.io/${other}/posts/"`),availability[other]);
      else assert.ok(!listing.includes('hreflang='),'Empty post lists are not translation counterparts');
    }
    assert.ok(!sitemap.includes('/ko/digest/2026-03-16/'));
    const reviewShell=await readFile('dist/review/index.html','utf8');
    assert.match(reviewShell,/noindex,follow/);
    assert.match(reviewShell,/id="generate-draft"[^>]*href="https:\/\/github.com\/youdozi\/youdozi.github.io\/actions\/workflows\/dev-content-pipeline.yml"/);

    assert.ok(!sitemap.includes('/review/'));
    assert.ok(!reviewShell.includes('Spring Security OAuth scope update'));
    assert.ok(!reviewShell.includes('Literal {{ 7 | times: 7 }}'));
    assert.ok(!reviewShell.includes('utteranc.es'));

    const correctionCopy={
      en:/article URL and what should be corrected.*Issues are public.*personal information and secrets/s,
      ko:/글 URL과 고칠 부분.*공개.*개인정보나 API 키/s,
      hi:/लेख का URL.*इश्यू सार्वजनिक होते हैं.*निजी जानकारी या API कुंजी/s,
    };
    for(const [lang,copy] of Object.entries(correctionCopy)) {
      const path=`/${lang}/about/`;const profile=await readFile(`dist${path}index.html`,'utf8');
      const schema=JSON.parse(profile.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
      const data=schema.find(x=>x['@type']==='ProfilePage');
      assert.equal(data.mainEntity.name,'youdozi');assert.equal(data.mainEntity.url,'https://youdozi.github.io'+path);
      assert.equal(data.mainEntity['@id'],'https://youdozi.github.io/#author');
      assert.ok(profile.includes('rel="me"'));assert.ok(sitemap.includes(`<loc>https://youdozi.github.io${path}</loc><lastmod>${data.dateModified}</lastmod>`));
      assert.ok(!schema.some(x=>x['@type']==='BlogPosting'));
      const corrections=profile.match(/<section\b[^>]*\bid="corrections"[^>]*>([\s\S]*?)<\/section>/)?.[1];
      assert.ok(corrections?.includes('href="https://github.com/youdozi/youdozi.github.io/issues"'));
      assert.match(corrections,copy);
      const sample=await readFile(`dist/${lang}/posts/2023-09-19-springboot-test-webclient/index.html`,'utf8');
      assert.ok(sample.includes(`href="${path}" rel="author"`));
      const articleSchema=JSON.parse(sample.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
      const author=articleSchema.find(x=>x['@type']==='BlogPosting').author;
      assert.deepEqual(author,data.mainEntity);
    }
    for(const lang of ['ja','zh-CN','de','fr','ru','es']){
      const home=await readFile(`dist/${lang}/index.html`,'utf8');
      assert.ok(home.includes('href="/en/about/" lang="en"'));
      assert.ok(!sitemap.includes(`<loc>https://youdozi.github.io/${lang}/about/</loc>`));
    }
    const socialImage='https://youdozi.github.io/assets/img/social/mac-for-ai-agents.png';
    for(const lang of ['ko','en','zh-CN','ja','de','fr','ru','es']){
      const html=await readFile(`dist/${lang}/posts/2026-11-23-mac-for-ai-agents/index.html`,'utf8');
      assert.ok(html.includes(`property="og:image" content="${socialImage}"`));
      assert.ok(html.includes(`name="twitter:image" content="${socialImage}"`));
      assert.match(html, /property="og:image:alt" content="[^"]+"/);
      const data=JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
      assert.equal(data.find(item=>item['@type']==='BlogPosting').image,socialImage);
    }
    const fixturePage=await readFile('dist/en/posts/2000-01-02-metadata-fixture/index.html','utf8');
    assert.ok(fixturePage.includes('property="og:image" content="https://youdozi.github.io/assets/img/profile.jpg"'));
    const englishArticle=await readFile('dist/en/posts/2023-09-19-springboot-test-webclient/index.html','utf8');
    assert.match(englishArticle,/<html lang="en">/);
    assert.match(englishArticle,/rel="canonical" href="https:\/\/youdozi.github.io\/en\/posts\/2023-09-19-springboot-test-webclient\/"/);
    assert.match(englishArticle,/hreflang="ko" href="https:\/\/youdozi.github.io\/ko\/posts\/2023-09-19-springboot-test-webclient\/"/);
    const {checkTechnicalPublications}=await import('./technical-publication.mjs');
    const counterpartLanguages=new Set((await checkTechnicalPublications()).records
      .filter(record=>record.data.translationKey==='2023-09-19-springboot-test-webclient')
      .map(record=>record.data.language));
    for(const lang of ['ja','zh-CN','de','fr','ru','es']){
      const path=`/${lang}/posts/2023-09-19-springboot-test-webclient/`;
      const published=counterpartLanguages.has(lang);
      assert.equal(englishArticle.includes(`hreflang="${lang}" href="https://youdozi.github.io${path}"`),published);
      assert.ok(englishArticle.includes(`href="${published?path:`/${lang}/`}"`));
      if(published){
        const localized=await readFile(`dist${path}index.html`,'utf8');
        assert.ok(localized.includes('hreflang="en" href="https://youdozi.github.io/en/posts/2023-09-19-springboot-test-webclient/"'));
      }
    }
    const graph=JSON.parse(englishArticle.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
    const posting=graph.find(item=>item['@type']==='BlogPosting');
    assert.equal(posting.inLanguage,'en');assert.equal(posting.author.name,'youdozi');
    assert.ok(posting.datePublished && posting.dateModified);
    assert.ok(englishArticle.includes('<on-demand-comments'));
    assert.ok(englishArticle.includes('aria-controls="comment-widget"'));
    assert.ok(!/<script[^>]*src="https:\/\/utteranc\.es\/client\.js"/.test(englishArticle));
    assert.ok(englishArticle.includes('https://github.com/youdozi/youdozi.github.io/issues?'));
    const contents=englishArticle.match(/<details class="article-toc"[\s\S]*?<\/details>/)?.[0];
    assert.ok(contents,'The technical article exposes its contents');
    assert.ok(englishArticle.includes('id="why-status-and-decoding-are-checked-separately"'),'Existing external fragment links remain valid');
    assert.ok(englishArticle.includes('id="webtestclient"'),'The reader can jump directly to the endpoint exercise');
    assert.deepEqual([...contents.matchAll(/href="#([^"]+)"/g)].map(m=>decodeURIComponent(m[1])),[
      'processing-flow','set-up-a-standalone-test-project','test-eight-response-contracts',
      'test-your-own-endpoint-with-webtestclient','why-can-http-200-still-fail-response-validation',
    ]);
    for(const slug of [...contents.matchAll(/href="#([^"]+)"/g)].map(m=>decodeURIComponent(m[1])))assert.ok(englishArticle.includes(`id="${slug}"`));
    assert.ok(englishArticle.includes(`class="publication-date">Published: <time datetime="${posting.datePublished}"`));
    assert.ok(englishArticle.includes(`class="modification-date">Updated: <time datetime="${posting.dateModified}"`));

    assert.ok(graph.some(item=>item['@type']==='BreadcrumbList'));


    // Derive membership from source, independently of the rendered guide and its JSON-LD.
    const guideTerms=['coding-test','jdk','springboot','postgresql','linux','util','automation','jenkins','jekyll','security','tips'];
    for(const lang of ['en','ko']){
      const posts=[];
      const root=`src/content/posts/${lang}`;
      for(const file of await readdir(root,{recursive:true})){
        if(!file.endsWith('.md'))continue;
        const {data}=readArticle(await readFile(`${root}/${file}`,'utf8'));
        assert.equal(data.language,lang,file);
        if(data.kind==='post' && data.reviewStatus!=='example' && Date.parse(data.publishedAt)<=Date.now())posts.push(data);
      }
      const hubPath=`/${lang}/guides/`;
      const hub=await readFile(`dist${hubPath}index.html`,'utf8');
      const hubData=JSON.parse(hub.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
      const hubList=hubData.find(x=>x['@type']==='ItemList');
      assert.deepEqual(hubList.itemListElement.map(x=>x.url),guideTerms.map(term=>`https://youdozi.github.io/${lang}/categories/${term}/`));
      assert.equal(hubList.numberOfItems,guideTerms.length);
      assert.ok(!hubData.some(x=>x['@type']==='BlogPosting'));
      for(const term of guideTerms){
        const path=`/${lang}/categories/${term}/`;
        const html=await readFile(`dist${path}index.html`,'utf8');
        const data=JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
        const collection=data.find(x=>x['@type']==='CollectionPage');
        const list=data.find(x=>x['@type']==='ItemList');
        const expected=posts
          .filter(post=>post.categories?.includes(term) || crossCategoryKeys[term]?.includes(post.translationKey))
          .map(post=>`https://youdozi.github.io/${lang}/posts/${post.routeSlug}/`);
        assert.ok(expected.length>0,path);
        assert.equal(list.numberOfItems,expected.length,path);
        assert.deepEqual(list.itemListElement.map(item=>item.url).sort(),expected.sort(),path);
        assert.equal(collection.inLanguage,lang);
        const groups=html.match(/<div class="algorithm-groups"[^>]*>([\s\S]*?)<\/div>/)[1];
        const extras=html.match(/<section class="algorithm-extras"[^>]*>([\s\S]*?)<\/section>/)?.[1]||'';
        const visible=[...groups.matchAll(/href="([^"]+)"/g),
          ...extras.matchAll(/<h2\b[^>]*>\s*<a\b[^>]*href="([^"]+)"/g)]
          .map(m=>'https://youdozi.github.io'+m[1]);
        assert.deepEqual(visible,list.itemListElement.map(x=>x.url),'Visible order must match schema');
        assert.ok(html.includes(`href="${hubPath}"`));
        assert.ok(sitemap.includes(`<loc>https://youdozi.github.io${path}</loc><lastmod>${collection.dateModified}</lastmod>`));
        for(const item of list.itemListElement){
          const article=await readFile(`dist${item.url.replace('https://youdozi.github.io','')}index.html`,'utf8');
          assert.ok(article.includes(`href="${path}"`),'Each linked article returns to its category guide');
        }
      }
      assert.ok(hub.includes(`hreflang="x-default" href="https://youdozi.github.io/en/guides/"`));
      assert.ok(sitemap.includes(`<loc>https://youdozi.github.io${hubPath}</loc>`));
    }
    const coreRegistry=JSON.parse(await readFile('content/seo/core-articles.json','utf8'));
    const siteLanguages=['en','ko','zh-CN','ja','de','fr','ru','hi','es'];
    for(const lang of siteLanguages) {
      const home=await readFile(`dist/${lang}/index.html`,'utf8');
      const featured=home.match(/<section[^>]*data-guide-articles="core-articles"[^>]*>[\s\S]*?<\/section>/)?.[0];
      assert.ok(featured,'Each home exposes practical guides available in that language');
      const native=lang==='en'||lang==='ko';
      if(!native){
        const hub=await readFile(`dist/${lang}/guides/index.html`,'utf8');
        assert.ok(!hub.includes('/categories/postgresql/'));
        assert.ok(!sitemap.includes(`<loc>https://youdozi.github.io/${lang}/categories/postgresql/</loc>`));
      }
      const keys=[
        '2026-11-29-spring-postgres-rollback',
        '2026-10-30-webclient-timeout-retry',
        ...(native?['2026-11-28-spring-boot-request-validation']:[]),
        ...(native?coreRegistry.articles.map(a=>a.key):[]),
      ];
      assert.deepEqual([...featured.matchAll(/href="([^"]+)"/g)].map(m=>m[1]),keys.map(key=>`/${lang}/posts/${key}/`));
      assert.equal([...featured.matchAll(/<p(?:\s[^>]*)?>/g)].length,native?3:2);
    }
    for(const day of ['2026-10-24','2026-10-25','2026-10-26']){
      const {editorNote,articles}=JSON.parse(await readFile(`src/content/digests/${day}.json`,'utf8'));
      for(const lang of ['ko','en']){
        const article=await readFile(`dist/${lang}/digest/${day}/index.html`,'utf8');
        assert.ok(article.includes(`<h1>${editorNote[lang].title}</h1>`));
        assert.ok(article.includes(editorNote[lang].body));
        for(const {url} of [...editorNote.sources,...articles])assert.ok(article.includes(`href="${url.replaceAll('&','&amp;')}"`));
        for(const counterpart of ['ko','en'])assert.ok(article.includes(`hreflang="${counterpart}" href="https://youdozi.github.io/${counterpart}/digest/${day}/"`));
      }
    }
    const hostingGuides=['2026-11-28-free-deployment-guide','2026-12-01-free-hosting-zero-cost','2026-11-28-cloudflare-workers-neon-notes'];
    for(const lang of siteLanguages)for(const guide of hostingGuides){
      const article=await readFile(`dist/${lang}/posts/${guide}/index.html`,'utf8');
      for(const counterpart of siteLanguages)assert.ok(article.includes(`hreflang="${counterpart}" href="https://youdozi.github.io/${counterpart}/posts/${guide}/"`));
      for(const related of hostingGuides.filter(key=>key!==guide))assert.ok(article.includes(`href="../${related}/"`)||article.includes(`href="/${lang}/posts/${related}/"`));
    }
    const priorityRegistry=JSON.parse(await readFile('content/seo/priority-articles.json','utf8'));
    for(const lang of siteLanguages){
      const home=await readFile(`dist/${lang}/index.html`,'utf8');
      const featured=home.match(/<section[^>]*data-guide-articles="priority-articles"[^>]*>[\s\S]*?<\/section>/)?.[0];
      assert.deepEqual([...(featured??'').matchAll(/href="([^"]+)"/g)].map(m=>m[1]),(priorityRegistry.homes[lang]??[]).map(key=>`/${lang}/posts/${key}/`));
    }
    const runtimeRegistry=JSON.parse(await readFile('content/seo/runtime-articles.json','utf8'));
    assert.equal(runtimeRegistry.articles.length,6);
    for(const lang of ['en','ko','zh-CN','ja','de','fr','ru','es']){
      const home=await readFile(`dist/${lang}/index.html`,'utf8');
      const featured=home.match(/<section[^>]*data-guide-articles="runtime-articles"[^>]*>[\s\S]*?<\/section>/)?.[0];
      assert.ok(featured,'Published runtime guides remain visible beyond the latest-entry page');
      assert.deepEqual([...featured.matchAll(/href="([^"]+)"/g)].map(m=>m[1]),runtimeRegistry.articles.map(a=>`/${lang}/posts/${a.key}/`));
    }
    const japaneseHome=await readFile('dist/ja/index.html','utf8');
    assert.equal(japaneseHome.includes('href="/ja/guides/"'),sitemap.includes('<loc>https://youdozi.github.io/ja/guides/</loc>'),'Guide index links follow actual published availability');


    const renewals=await readdir('src/content/renewals');
    const manifest=JSON.parse(await readFile('.pipeline/archive-renewal/manifest.json','utf8'));
    assert.deepEqual(renewals.map(f=>f.replace(/\.json$/,'')).sort(),manifest.items.filter(r=>r.status==='published').map(r=>r.id).sort());
    const renewalUpdates={
      'fb47d93f2cc47316': {file:'cloudflare-post-quantum-authentication-roadmap-ko.md',languages:['en','ko']},
      '87db18d4899cc26c': {file:'dynatrace-github-runtime-alert-context-ko.md',languages:['en','ko']},
      'b4cc1e300a7d9c1b': {file:'github-code-security-risk-assessment-ko.md',languages:['en','ko']},
      '46983b9e8a1cf49c': {file:'cloudflare-copy-fail-response-ko.md',languages:['en','ko']},
      'ecc191be72688d94': {file:'arm-metis-repository-context-ko.md',languages:['en','ko']},
      '92303a0e5010240e': {file:'athena-coalition-and-disclosure-conditions-ko.md',languages:['en','ko']},
      '4380abffaf1a31e0': {file:'gitlab-security-features-and-upgrade-prerequisites-ko.md',languages:['en','ko']},
      '0a337adda878feca': {file:'copilot-credit-pools-and-additional-spending-ko.md',languages:['en','ko']},
      'd123262315e62321': {file:'npm-installation-defaults-and-token-restrictions-ko.md',languages:['en','ko']},
      '7c3a8ce4dcd53d2b': {file:'multi-region-replication-and-failover-trade-offs-ko.md',languages:['en','ko']},
      '68e2ee5d21f7dc1b': {file:'cloudflare-inference-cost-optimization-ko.md',languages:['en','ko']},
      '4a59615041b968ae': {file:'php-patching-and-waf-protection-ko.md',languages:['en','ko']},
      'f05ff63990b375e2': {file:'spring-boot-client-network-and-telemetry-ko.md',languages:['en','ko']},
      '942a88912e2e412f': {file:'time-series-identity-and-cardinality-ko.md',languages:['en','ko']},
      '38bfcb4310c98b8d': {file:'workers-on-demand-profiling-ko.md',languages:['en','ko']},
      'ad44e1abd30ad1f2': {file:'spring-security-releases-and-support-ko.md',languages:['en','ko']},
      '2b6f4abe346a373d': {file:'spring-security-report-triage-ko.md',languages:['en','ko']},
      '81aa0c8f7db4aee1': {file:'aws-finops-agent-preview-scope-ko.md',languages:['en','ko']},
      'eea31f00e6ce7be1': {file:'ai-security-panel-identity-and-testing-ko.md',languages:['en','ko']},
      '568305543e6754fa': {file:'spring-boot-42-ko.md',languages:['en','ko']},
      '9d263cda22c982a1': {file:'spring-boot-and-ai-platform-baselines-ko.md',languages:['en','ko']},
      '6ad4fb7dea8c6f87': {file:'cost-center-user-budgets-and-membership-ko.md',languages:['en','ko']},
      '097c455a9b953f24': {file:'codeql-sanitizer-and-validator-models-ko.md',languages:['en','ko']},
      '0915f64eb6629c85': {file:'copilot-grok-code-fast-retirement-ko.md',languages:['en','ko']},
      '52ee7abbb037f678': {file:'azure-devops-autofix-preview-and-billing-ko.md',languages:['en','ko']},
      '27d181b6a4903b28': {file:'ai-code-scanning-preview-and-general-availability-ko.md',languages:['en','ko']},
      '50b97c32c1d2c027': {file:'buildkite-scoped-secrets-and-validation-ko.md',languages:['en','ko'],sources:["https://buildkite.com/resources/changelog/414-manage-secrets-from-pipeline-settings/","https://github.com/buildkite/buildkite-mcp-server/releases/tag/v1.23.0"]},
      '59c87ea544e0e5db': {file:'cloudflare-waf-response-rule-limits-ko.md',languages:['en','ko']},
      'bb5be26c24786b21': {file:'cncf-kusari-supply-chain-review-ko.md',languages:['en','ko']},
      'fecc68bc1f0f9da3': {file:'kubernetes-1-36-admission-and-user-namespaces-ko.md',languages:['en','ko']},
      '973739bcb859e5ab': {file:'copilot-cloud-agent-model-multipliers-ko.md',languages:['en','ko']},
      'c2532ba4f69bf1ba': {file:'microsoft-mdash-preview-and-model-ensemble-ko.md',languages:['en','ko']},
      '5fe80662057aa753': {file:'github-advanced-security-hard-budget-limits-ko.md',languages:['en','ko']},
      '9aee971925826c50': {file:'badhost-starlette-authorization-and-proxy-conditions-ko.md',languages:['en','ko']},
      'c505a5c997b12684': {file:'tracking-service-schemas-and-delivery-ko.md',languages:['en','ko']},
      '72477d086944244f': {file:'netscaler-patching-and-origin-controls-ko.md',languages:['en','ko']},
      'c78cf468160e1a45': {file:'emudhra-certificate-trust-review-ko.md',languages:['en','ko']},
      'd9492522fb4514ef': {file:'claude-code-language-benchmark-conditions-ko.md',languages:['en','ko']},
      '3e483be55bb45ecb': {file:'copilot-gpt-retirement-date-corrections-ko.md',languages:['en','ko']},
      'be1017688a0667ca': {file:'copilot-gpt-4-1-retirement-ko.md',languages:['en','ko']},
      '9efda109fcdd4210': {file:'copilot-claude-sonnet-4-retirement-ko.md',languages:['en','ko']},
      '09e0d0ec5ed64f8a': {file:'copilot-grok-code-fast-retirement-confirmation-ko.md',languages:['en','ko']},
      '28ede0247b95214f': {file:'copilot-model-retirement-and-code-review-exception-ko.md',languages:['en','ko']},
      'c12b394bcd713139': {file:'dependabot-alert-retention-and-archives-ko.md',languages:['en','ko']},
      'd92a8a6927fa76ff': {file:'copilot-gemini-retirement-and-alternatives-ko.md',languages:['en','ko']},
      'e858b2ec6331d84e': {file:'cloudflare-mcp-identity-and-governance-ko.md',languages:['en','ko']},
      '3f90329447f77e33': {file:'third-party-coding-agent-security-validation-ko.md',languages:['en','ko']},
      'db11f89181439d98': {file:'security-insights-batching-and-adaptive-scheduling-ko.md',languages:['en','ko']},
      'ce26c7555a2bf537': {file:'windows-agent-containment-and-audit-mode-ko.md',languages:['en','ko']},
      '7067e48d153e8525': {file:'argo-cd-release-candidate-security-configuration-ko.md',languages:['en','ko']},
      'e467e85426c883ef': {file:'ai-security-course-announcement-scope-ko.md',languages:['en','ko']},
      'd17b2ae1f047cf94': {file:'cloud-security-podcast-isolation-and-learning-ko.md',languages:['en','ko']},
      'e458b053b5a9f878': {file:'innersource-advisories-and-remediation-ko.md',languages:['en','ko']},
      '1e8ba1d86d179142': {file:'copilot-risk-assessment-context-ko.md',languages:['en','ko']},
      '7ec61f556fb8d2c3': {file:'cloudflare-security-overview-scope-ko.md',languages:['en','ko']},
      '1c1c9e6c82aad3a4': {file:'github-security-advisory-search-ko.md',languages:['en','ko']},
      '6944923e55b6bbd0': {file:'teamcity-on-premises-security-advisory-ko.md',languages:['en','ko']},
      'c4a7f428da738696': {file:'copilot-cli-security-review-preview-ko.md',languages:['en','ko']},
      'fe469724f5828fb0': {file:'copilot-app-security-review-preview-ko.md',languages:['en','ko']},
    };
    for(const file of renewals){
      const article=JSON.parse(await readFile(`src/content/renewals/${file}`,'utf8'));
      const release=renewalUpdates[article.id];
      const releaseUpdate=release
        ? YAML.parse((await readFile(`src/content/renewal-updates/${release.file}`,'utf8')).split('---\n')[1])
        : undefined;
      for(const lang of ['en','ko']){
        const editionUpdate=lang==='en' && release?.languages.includes(lang)
          ? YAML.parse((await readFile(`src/content/renewal-updates/${release.file.replace(/-ko\.md$/,'-en.md')}`,'utf8')).split('---\n')[1])
          : releaseUpdate;
        const updatedAt=new Date(release?.languages.includes(lang) ? editionUpdate.updatedAt ?? releaseUpdate.updatedAt : article.updatedAt);
        const url=`https://youdozi.github.io/${lang}/digest/${article.slug}/`;
        const html=await readFile(`dist/${lang}/digest/${article.slug}/index.html`,'utf8');
        assert.ok(html.includes(`rel="canonical" href="${url}"`));
        for(const language of ['en','ko'])assert.ok(html.includes(`hreflang="${language}" href="https://youdozi.github.io/${language}/digest/${article.slug}/"`));
        assert.ok(html.includes(`hreflang="x-default" href="https://youdozi.github.io/en/digest/${article.slug}/"`));
        assert.ok(html.includes(`data-archive-date="${article.archiveDate}"`));
        assert.ok(!html.includes('noindex,follow'));
        const sources=release?.sources ?? article.documents.map(document=>document.url);
        for(const source of sources)assert.ok(html.includes(`href="${source.replaceAll('&','&amp;')}"`),'Reader source links must remain available');
        const data=JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]).find(item=>item['@type']==='BlogPosting');
        assert.deepEqual(data.citation,sources);
        if(release?.sources)for(const document of article.documents)assert.ok(!html.includes(document.url),'A superseded source must not be emitted');
        assert.equal(data.datePublished,new Date(article.editionPublishedAt[lang]).toISOString());
        assert.equal(data.dateModified,updatedAt.toISOString());
        assert.equal(data.inLanguage,lang);assert.equal(data.temporalCoverage,article.archiveDate);
        assert.ok(sitemap.includes(`<loc>${url}</loc>`));
        const feed=await readFile(`dist/${lang}/feed.xml`,'utf8');
        const feedItems=feed.match(/<item>[\s\S]*?<\/item>/g)||[];
        assert.ok(feedItems.length<=30);
        const cutoff=Math.min(...feedItems.map(item=>Date.parse(item.match(/<atom:updated>(.*?)<\/atom:updated>/)[1])));
        const feedItem=feedItems.find(item=>item.includes(`<guid isPermaLink="true">${url}</guid>`));
        if(feedItems.length<30 || updatedAt.getTime()>cutoff)assert.ok(feedItem,`latest renewal omitted from RSS: ${url}`);
        if(feedItem){
          assert.ok(feedItem.includes(`<pubDate>${new Date(article.editionPublishedAt[lang]).toUTCString()}</pubDate>`));
          assert.ok(feedItem.includes(`<atom:updated>${updatedAt.toISOString()}</atom:updated>`));
        }
        const index=lang==='en'?englishIndex:koreanIndex;
        assert.ok(index.some(e=>e.url===`/${lang}/digest/${article.slug}/` && e.content.includes(article.editions[lang].claims[0].text)));
      }
    }
    const revisedLegacy=await readFile('dist/ko/digest/2026-10-20/index.html','utf8');
    assert.ok(revisedLegacy.includes('정정 요약'));
    assert.ok(!revisedLegacy.includes('32사'));
    for(const internal of ['기존 아카이브 글입니다.','검토·보강:','활용 가이드','검토 기록 —','검토 초점 · 직접 적용 결과가 아닌 편집 제안','검토 시점 후속 확인'])assert.ok(!revisedLegacy.includes(internal));
    const legacyIndex=koreanIndex.find(entry=>entry.url==='/ko/digest/2026-10-20/');
    assert.ok(legacyIndex);
    for(const internal of ['활용 가이드','검토 기록 —','직접 적용 결과가 아닌 편집 제안'])assert.ok(!legacyIndex.content.includes(internal));
    assert.ok(!sitemap.includes('pilot-001'));

    const supplementDates=new Map();
    for(const file of await readdir('src/content/renewal-supplements')){
      if(!file.endsWith('.md'))continue;
      const markdown=await readFile(`src/content/renewal-supplements/${file}`,'utf8');
      const {updatedAt}=YAML.parse(markdown.split('---\n')[1]);
      const [,slug,lang]=file.match(/^(.+)-(zh-CN|[a-z]{2})\.md$/);
      const route=`/${lang}/digest/${slug}/`;
      const html=await readFile(`dist${route}index.html`,'utf8');
      const posting=JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]).find(item=>item['@type']==='BlogPosting');
      assert.equal(posting.dateModified,new Date(updatedAt).toISOString());
      assert.ok(Date.parse(posting.datePublished)<Date.parse(updatedAt));
      assert.ok(html.includes(markdown.match(/^## (.+)$/m)[1]),route);
      const feed=await readFile(`dist/${lang}/feed.xml`,'utf8');
      const item=recentFeedItem(feed,`https://youdozi.github.io${route}`,updatedAt);
      if(item)assert.ok(item.includes(`<atom:updated>${posting.dateModified}</atom:updated>`));
      supplementDates.set(route,posting.dateModified);
    }
    for(const record of published){
      const lang=record.language,url=`https://youdozi.github.io/${lang}/digest/${source.slug}/`;
      const html=await readFile(`dist/${lang}/digest/${source.slug}/index.html`,'utf8');
      assert.ok(html.includes(`<html lang="${lang}">`));
      const policy=JSON.parse(await readFile('src/lib/locales.json','utf8'));
      assert.ok(html.includes(`property="og:locale" content="${policy.locales[lang].ogLocale}"`));
      assert.ok(html.includes(`rel="canonical" href="${url}"`));
      assert.ok(!html.includes('noindex,follow'));
      for(const other of ['en','ko',...published.map(t=>t.language)]){
        const counterpart=await readFile(`dist/${other}/digest/${source.slug}/index.html`,'utf8');
        assert.ok(html.includes(`hreflang="${other}" href="https://youdozi.github.io/${other}/digest/${source.slug}/"`));
        assert.ok(counterpart.includes(`hreflang="${lang}" href="${url}"`));
      }
      assert.ok(html.includes(`hreflang="x-default" href="https://youdozi.github.io/en/digest/${source.slug}/"`));
      const graph=JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
      const posting=graph.find(item=>item['@type']==='BlogPosting');
      assert.equal(posting.inLanguage,lang);assert.equal(posting.datePublished,record.publishedAt);
      const modified=supplementDates.get(new URL(url).pathname) ?? record.updatedAt;
      assert.equal(posting.dateModified,modified);
      assert.ok(!html.includes(source.editions.en.claims[0].evidence[0].quote));
      assert.ok(!html.includes(record.reviewFocus));
      assert.ok(html.includes(source.url));
      const index=JSON.parse(await readFile(`dist/${lang}/search-index.json`,'utf8'));
      assert.equal(index.filter(entry=>entry.url.startsWith(`/${lang}/digest/`)).length,approvedTranslations.filter(t=>t.language===lang).length);
      assert.ok(index.find(entry=>entry.url===`/${lang}/digest/${source.slug}/`)?.content.includes(record.edition.claims[0]));
      const feed=await readFile(`dist/${lang}/feed.xml`,'utf8');
      assert.ok(feed.includes(`<language>${lang}</language>`));
      const item=recentFeedItem(feed,url,modified);
      if(item)assert.ok(item.includes(record.edition.claims[0].replaceAll('&','&amp;').replaceAll("'",'&apos;')));
      assert.ok(sitemap.includes(`<loc>${url}</loc>`));
      assert.equal(sitemap.includes(`<loc>https://youdozi.github.io/${lang}/posts/</loc>`),availability[lang]);
      assert.ok(!(await readFile(`dist/${lang}/index.html`,'utf8')).includes('noindex,follow'));
      const tagsPage=await readFile(`dist/${lang}/tags/index.html`,'utf8');
      assert.ok(!tagsPage.includes('archive-renewal'));
      assert.equal(tagsPage.includes('noindex,follow'),!availability[lang]);
      assert.equal(tagsPage.includes('hreflang='),availability[lang]);
      assert.equal(sitemap.includes(`<loc>https://youdozi.github.io/${lang}/tags/</loc>`),availability[lang]);
      assert.equal((await readFile(`dist/${lang}/posts/index.html`,'utf8')).includes('noindex,follow'),!availability[lang]);
    }
    const esIndex=JSON.parse(await readFile('dist/es/search-index.json','utf8'));
    const esFeed=await readFile('dist/es/feed.xml','utf8');
    for(const draft of spanishBatch.translations){
      const original=JSON.parse(await readFile(`src/content/renewals/${draft.renewalId}.json`,'utf8'));
      const route=`/es/digest/${original.slug}/`,url=`https://youdozi.github.io${route}`;
      const html=await readFile(`dist${route}index.html`,'utf8');
      assert.ok(html.includes('<html lang="es">'));
      assert.ok(html.includes(`rel="canonical" href="${url}"`));
      assert.ok(html.includes('property="og:locale" content="es_ES"'));
      assert.ok(esIndex.some(entry=>entry.url===route&&entry.content.includes(draft.edition.claims[0])));
      const record=approvedTranslations.find(item=>item.language==='es'&&item.renewalId===draft.renewalId);
      assert.ok(record);
      recentFeedItem(esFeed,url,supplementDates.get(route) ?? record.updatedAt);
      assert.ok(sitemap.includes(`<loc>${url}</loc>`));
      for(const lang of ['en','ko','zh-CN','ja','de','fr','ru']){
        const counterpart=await readFile(`dist/${lang}/digest/${original.slug}/index.html`,'utf8');
        assert.ok(html.includes(`hreflang="${lang}" href="https://youdozi.github.io/${lang}/digest/${original.slug}/"`));
        assert.ok(counterpart.includes(`hreflang="es" href="${url}"`));
      }
    }

    const tags=await readFile('dist/ko/tags/index.html','utf8');
    const upper=tags.match(/href="([^"]+)"[^>]*>SpringBoot /)?.[1];
    const lower=tags.match(/href="([^"]+)"[^>]*>springboot /)?.[1];
    assert.ok(upper && lower);assert.notEqual(upper,lower);
    assert.ok((await readFile(`dist${decodeURIComponent(upper)}index.html`,'utf8')).includes('Gradle'));

  } finally {
    await unlink(fixture);
    if(metadataCreated)await unlink(metadataFixture);
    await Promise.all(translationFiles.map(file=>unlink(file)));
    for(const [file,bytes] of existingTranslations)assert.equal(await readFile(file,'utf8'),bytes,'Build tests must preserve real publication records');
  }
});

test('draft notification mentions the owner once and rejects non-review PRs', async () => {
  const notification=YAML.parse(await readFile('.github/workflows/digest-review-notification.yml','utf8'));
  const pipeline=YAML.parse(await readFile('.github/workflows/dev-content-pipeline.yml','utf8'));
  assert.equal(pipeline.jobs.notify.needs,'review');
  assert.equal(pipeline.jobs.notify.uses,'./.github/workflows/digest-review-notification.yml');
  assert.equal(notification.permissions.pages,undefined);
  assert.equal(notification.jobs.notify.if,"github.ref == 'refs/heads/main'");
  const run = new (Object.getPrototypeOf(async function(){}).constructor)('github','context','core','process',notification.jobs.notify.steps[0].with.script);
  const pr={state:'open',draft:true,base:{ref:'main'},head:{repo:{full_name:'youdozi/youdozi.github.io'},ref:'content/digest-review-123'},html_url:'https://github.com/youdozi/youdozi.github.io/pull/20'};
  let comments=[];const sent=[];
  const github={rest:{pulls:{get:async()=>({data:pr})},issues:{listComments(){},createComment:async(data)=>sent.push(data)}},paginate:async()=>comments};
  const context={repo:{owner:'youdozi',repo:'youdozi.github.io'}};
  const core={info(){},summary:{addRaw(){return this},async write(){}}};
  const process={env:{PR_NUMBER:'20'}};
  await run(github,context,core,process);
  assert.equal(sent.length,1);assert.equal(sent[0].issue_number,20);
  assert.match(sent[0].body,/https:\/\/youdozi.github.io\/review\/\?pr=20/);
  assert.match(sent[0].body,/@youdozi/);assert.match(sent[0].body,/아직 사이트에는 게시되지/);
  comments=[{user:{login:'github-actions[bot]'},body:sent[0].body}];
  await run(github,context,core,process);assert.equal(sent.length,1);
  comments=[];pr.draft=false;
  await assert.rejects(run(github,context,core,process),/Only an open digest review draft/);
  assert.equal(sent.length,1);
});

test('generation and browser schemas agree on malformed saved content', async () => {
  const { spawnSync } = await import('node:child_process');
  const { digestSchema } = await import('../src/lib/digest-schema.ts');
  const original=JSON.parse(await readFile('src/content/digests/2026-10-24.json','utf8'));
  const cases={valid:original};
  function change(name,mutate){const data=structuredClone(original);mutate(data);cases[name]=data;}
  function withEditorial(data){
    const a=data.articles[0];
    a.selection={audience:'java-spring-backend',method:'keyword-rules-v1',relevance:'direct',priority:'normal',reasons:['jvm-spring']};
    a.editorial={opinion:{en:'',ko:''},experiment:{status:'not_tested',reportUrl:null,environment:{en:'',ko:''},result:{en:'',ko:''}}};
    for(const lang of ['en','ko'])a.editions[lang].review={keyChange:[0],affectedAudience:[],conditions:[1]};
  }
  change('valid_editorial',withEditorial);
  change('invalid_title_comparison',d=>{withEditorial(d);d.articles[0].editions.en.title+=' 100x faster';});
  change('invalid_bilingual_component',d=>{withEditorial(d);const e=d.articles[0].editions.ko;e.claims[0].text=e.claims[0].text.replaceAll('Node.js','런타임');e.summary=e.claims.map(c=>c.text).join(' ');});
  change('invalid_bilingual_number',d=>{withEditorial(d);const e=d.articles[0].editions.ko;e.claims[1].text=e.claims[1].text.replace('5개','9개');e.summary=e.claims.map(c=>c.text).join(' ');});
  change('invalid_bilingual_sections',d=>{withEditorial(d);d.articles[0].editions.ko.review.conditions=[];});
  change('invalid_review_reference',d=>{withEditorial(d);d.articles[0].editions.en.review.conditions=[99];});
  change('unproven_experiment',d=>{withEditorial(d);d.articles[0].editorial.experiment.status='tested';});
  change('invalid_selection_reason',d=>{withEditorial(d);d.articles[0].selection.reasons.push('constructor');});
  change('source',d=>d.articles[0].url='https://unapproved.example/news');
  change('future',d=>d.articles[0].publishedAt='2099-01-01T00:00:00+00:00');
  change('ko_length',d=>{const e=d.articles[0].editions.ko;e.claims[0].text='가'.repeat(300);e.claims[1].text='나'.repeat(200);e.summary=e.claims.map(c=>c.text).join(' ');});
  change('evidence',d=>d.articles[0].editions.en.claims[0].evidence[0].quote='short');
  change('duplicate',d=>d.articles[1].url=d.articles[0].url);
  change('tracking_duplicate',d=>{d.articles[1].source=d.articles[0].source;d.articles[1].url=d.articles[0].url+'?utm_source=test#fragment';});
  change('update_date',d=>d.updatedAt='2000-01-01T00:00:00+09:00');
  const response=spawnSync('python3',['-B','-c',"import json,sys;sys.path.insert(0,'scripts');from generate_digest import validate_digest;print(json.dumps({k:not bool(validate_digest(v)) for k,v in json.load(sys.stdin).items()}))"],{input:JSON.stringify(cases),encoding:'utf8'});
  assert.equal(response.status,0,response.stderr);
  const expected=JSON.parse(response.stdout);
  for(const [name,data] of Object.entries(cases)){
    assert.equal(expected[name],name.startsWith('valid'),name);
    assert.equal(digestSchema.safeParse(data).success,expected[name],name);
  }
  const pkg=JSON.parse(await readFile('package.json','utf8'));
  assert.ok(pkg.scripts.check.startsWith('npm run check:digests &&'));
  assert.ok(pkg.scripts.build.startsWith('npm run check:digests &&'));
});

test('RSS exposes every added article and update time without changing publication identity', async () => {
  const { digestSchema } = await import('../src/lib/digest-schema.ts');
  const { renderFeed } = await import('../src/lib/feed.ts');
  const data=digestSchema.parse(JSON.parse(await readFile('src/content/digests/2026-10-24.json','utf8')));
  const prior={...data,updatedAt:undefined,articles:data.articles.slice(0,3)};
  const post=d=>({title:`Dev digest · ${d.date}`,url:`/en/digest/${d.date}/`,description:d.articles[0].editions.en.summary,publishedAt:d.publishedAt,updatedAt:d.updatedAt,digest:{data:d}});
  for(const lang of ['en','ko']){
    const before=renderFeed([post(prior)],lang,new URL('https://youdozi.github.io/'),'Blog');
    const after=renderFeed([post(data)],lang,new URL('https://youdozi.github.io/'),'Blog');
    assert.notEqual(before,after);
    assert.equal(before.match(/<guid[^>]*>.*?<\/guid>/)[0],after.match(/<guid[^>]*>.*?<\/guid>/)[0]);
    assert.equal(before.match(/<pubDate>.*?<\/pubDate>/)[0],after.match(/<pubDate>.*?<\/pubDate>/)[0]);
    assert.ok(after.includes(data.updatedAt.toISOString()));
    assert.match(after,/<lastBuildDate>/);assert.match(after,/<content:encoded>/);
    for(const article of data.articles)assert.ok(after.includes(article.editions[lang].title.replaceAll('&','&amp;').replaceAll("'",'&apos;')));
  }
  const unsafe=structuredClone(data);unsafe.articles[0].editions.en.title='<img src=x onerror=alert(1)> &';
  const feed=renderFeed([post(unsafe)],'en',new URL('https://youdozi.github.io/'),'Blog');
  assert.ok(!feed.includes('<img'));assert.ok(feed.includes('&amp;lt;img'));
});

test('main protection requires Actions checks and PRs without granting bots a bypass', async () => {
  const protection=JSON.parse(await readFile('.github/main-protection.json','utf8'));
  const reviews=JSON.parse(await readFile('.github/main-review-ruleset.json','utf8'));
  assert.equal(protection.enforce_admins,true);
  assert.equal(protection.required_status_checks.strict,true);
  assert.deepEqual(protection.required_status_checks.checks,[{context:'build / build',app_id:15368}]);
  assert.ok(protection.required_pull_request_reviews);
  assert.equal(protection.allow_force_pushes,false);assert.equal(protection.allow_deletions,false);
  assert.equal(reviews.rules[0].parameters.required_approving_review_count,1);
  assert.equal(reviews.rules[0].parameters.dismiss_stale_reviews_on_push,true);
  assert.deepEqual(reviews.bypass_actors,[{actor_type:'RepositoryRole',actor_id:5,bypass_mode:'pull_request'}]);
});


test('archive schema accepts explicit legacy and stable extractor versions only', async () => {
  const {renewalSchema} = await import('../src/lib/renewal-schema.ts');
  const files = await readdir('src/content/renewals');
  const original = JSON.parse(await readFile(`src/content/renewals/${files[0]}`, 'utf8'));
  for (const version of ['article-parser-v1', 'article-parser-v2']) {
    const value = structuredClone(original);
    value.documents[0].extractorVersion = version;
    assert.equal(renewalSchema.safeParse(value).success, true);
  }
  original.documents[0].extractorVersion = 'unknown-extractor';
  assert.equal(renewalSchema.safeParse(original).success, false);
});

test('required build fails closed and runs regression checks exactly once per fresh build', async () => {
  const {spawnSync} = await import('node:child_process');
  const {jobs} = YAML.parse(await readFile('.github/workflows/site-quality-gates.yml', 'utf8'));
  const checks = YAML.parse(await readFile('.github/workflows/site-checks.yml', 'utf8'));
  assert.equal(jobs.build.name, 'site');
  assert.equal(jobs.required.name, 'build / build');
  const prJobs = ['regression', 'source', 'preview', 'render', 'verify'];
  assert.deepEqual(jobs.required.needs, ['build', ...prJobs]);
  assert.equal(jobs.required.if, 'always()');
  for (const name of prJobs) {
    assert.equal(jobs[name].if, "github.event_name == 'pull_request'");
    const checkout = jobs[name].steps.find(step => step.uses?.startsWith('actions/checkout'));
    if (name === 'verify') assert.equal(checkout, undefined);
    else assert.equal(checkout.with.ref, jobs.build.with.ref);
    assert.ok(jobs[name].steps.flatMap(step => step.parallel ?? [step]).every(step => !step['continue-on-error']));
  }
  const local = JSON.parse(await readFile('package.json', 'utf8')).scripts;
  assert.ok(local.check.startsWith('npm run check:digests &&'));
  // Both suites together hold every test file exactly once, and no other file runs beside this one.
  const suites = jobs.regression.strategy.matrix.suite;
  assert.deepEqual(suites, ['site', 'units']);
  assert.deepEqual(Object.keys(jobs.regression.strategy.matrix), ['suite']);
  assert.equal(jobs.regression.steps.filter(step => step.run === 'npm run test:${{ matrix.suite }}' && !step.if && !step.env).length, 1);
  assert.equal(local.test, 'npm run test:units && npm run test:site');
  const testFiles = Object.fromEntries(suites.map(suite => {
    assert.match(local[`test:${suite}`], /^node --test(?: scripts\/test-[\w-]+\.mjs)+$/);
    return [suite, local[`test:${suite}`].split(' ').slice(2)];
  }));
  assert.deepEqual(testFiles.site, ['scripts/test-site.mjs']);
  const buildTest = 'scripts/test-adsense.mjs';
  assert.ok(local.build.includes(`astro build && node ${buildTest} &&`));
  assert.deepEqual([...testFiles.site, ...testFiles.units, buildTest].sort(),
    (await readdir('scripts')).filter(file => /^test-.*\.mjs$/.test(file)).map(file => `scripts/${file}`).sort());
  const sourceCommands = jobs.source.steps.map(step => step.run);
  const prepare = sourceCommands.indexOf('node scripts/prepare-public.mjs');
  assert.ok(prepare >= 0 && prepare < sourceCommands.indexOf('npm run check'));
  const fallback = checks.jobs.build.steps;
  const fresh = "steps.find.outputs.reuse != 'true' && github.event_name != 'pull_request'";
  for (const command of ['npm run test:python', 'npm run check:browser-isolation', 'npm run check', 'npm run check:translation-review', 'npm run check:pending-translations']) {
    const runs = [...jobs.regression.steps, ...jobs.source.steps, ...jobs.preview.steps].filter(step => step.run === command && !step.if);
    assert.equal(runs.length, 1, command);
    assert.equal(fallback.find(step => step.run === command).if, fresh);
  }
  for (const command of ['npm test', 'npm run build']) assert.equal(fallback.find(step => step.run === command).if, fresh);
  const gate = jobs.required.steps[0];
  const expected = {SITE:'success', REGRESSION:'success', SOURCE:'success', RENDER:'success', VERIFY:'success', PREVIEW:'success'};
  for (const [key, job] of Object.entries({SITE:'build', REGRESSION:'regression', SOURCE:'source', RENDER:'render', VERIFY:'verify', PREVIEW:'preview'})) {
    assert.equal(gate.env[key], '${{ needs.' + job + '.result }}');
  }
  for (const event of ['pull_request', 'push', 'workflow_dispatch']) {
    const env = {...process.env, GITHUB_EVENT_NAME:event, ...expected, PREVIEW_NEEDED:'true', PREVIEW_OUTCOME:'checked'};
    if (event !== 'pull_request') for (const job of prJobs) env[job.toUpperCase()] = 'skipped';
    for (const key of Object.keys(expected)) {
      for (const outcome of ['success', 'failure', 'skipped', 'cancelled', '']) {
        const result = spawnSync('bash', ['-ec', gate.run], {env:{...env, [key]:outcome}});
        assert.equal(result.status === 0, outcome === env[key], `${event} ${key} ${outcome}`);
      }
    }
    // A successful preview job must also have done what the site job's plan asks for.
    for (const needed of ['true', 'false', '']) {
      for (const outcome of ['checked', 'not-needed', '']) {
        const result = spawnSync('bash', ['-ec', gate.run], {env:{...env, PREVIEW_NEEDED:needed, PREVIEW_OUTCOME:outcome}});
        const agreed = ['true:checked', 'false:checked', 'false:not-needed'].includes(`${needed}:${outcome}`);
        assert.equal(result.status === 0, event !== 'pull_request' || agreed, `${event} ${needed} ${outcome}`);
      }
    }
  }
  assert.equal(gate.env.PREVIEW_NEEDED, '${{ needs.build.outputs.previews }}');
  assert.equal(gate.env.PREVIEW_OUTCOME, '${{ needs.preview.outputs.outcome }}');
  assert.equal(checks.on.workflow_call.outputs.previews.value, '${{ jobs.build.outputs.previews }}');
  assert.equal(checks.jobs.build.outputs.previews, '${{ steps.plan.outputs.previews }}');
  const preview = jobs.preview.steps.find(step => step.id === 'preview');
  assert.equal(jobs.preview.outputs.outcome, '${{ steps.preview.outputs.outcome }}');
  assert.equal(preview.env.CI_BASE, '${{ github.event.pull_request.base.sha }}');
  assert.match(jobs.build.with.base, /github\.event\.pull_request\.base\.sha/);
});

test('Pages packages the verified site and fails if the site is missing', async t => {
  const { spawnSync } = await import('node:child_process');
  const { mkdir, mkdtemp, rm, writeFile } = await import('node:fs/promises');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const { jobs } = YAML.parse(await readFile('.github/workflows/site-checks.yml', 'utf8'));
  const steps = jobs.build.steps;
  const verify = steps.findIndex(step => step.run?.includes('ci_artifact.py verify'));
  const pack = steps.findIndex(step => step.name === 'Package the checked site for Pages');
  const upload = steps.findIndex(step => step.with?.name === 'github-pages');
  assert.ok(verify >= 0 && verify < pack && upload === pack + 1);
  for (const step of [steps[verify], steps[pack], steps[upload]]) {
    assert.equal(step['continue-on-error'], undefined);
  }
  assert.equal(steps[verify].if, "steps.find.outputs.reuse == 'true'");
  assert.ok(steps[verify].run.includes('--pages-tar "$RUNNER_TEMP/artifact.tar"'));
  assert.equal(steps[pack].if, "inputs.pages_artifact && steps.find.outputs.reuse != 'true'");
  assert.equal(steps[upload].if, 'inputs.pages_artifact');
  const push = "inputs.pages_artifact && github.event_name == 'push'";
  assert.equal(steps[0].with['sparse-checkout'], "${{ " + push + " && '/scripts/ci_artifact.py' || '' }}");
  assert.equal(steps[0].with['sparse-checkout-cone-mode'], false);
  assert.equal(steps.find(s => s.id === 'find').if, push);
  const restore = steps.findIndex(s => s.run === 'git sparse-checkout disable');
  assert.ok(verify < restore && restore < steps.findIndex(s => s.uses?.startsWith('actions/setup-node')));
  assert.equal(steps[restore].if, push + " && steps.find.outputs.reuse != 'true'");
  assert.equal(steps[restore]['continue-on-error'], undefined);
  assert.deepEqual(steps[upload].with, {
    name: 'github-pages',
    path: '${{ runner.temp }}/artifact.tar',
    'retention-days': 1,
    'compression-level': 1,
    'if-no-files-found': 'error',
  });

  const gnuTar = spawnSync('tar', ['--version'], { encoding: 'utf8' }).stdout?.includes('GNU tar');
  await t.test('preserves the Pages archive format', { skip: !gnuTar && 'requires GNU tar' }, async () => {
    const root = await mkdtemp(join(tmpdir(), 'pages-package-'));
    try {
      const options = { cwd: root, env: { ...process.env, RUNNER_TEMP: root }, encoding: 'utf8' };
      assert.notEqual(spawnSync('bash', ['-ec', steps[pack].run], options).status, 0);
      await mkdir(join(root, 'dist'));
      for (const [name, content] of Object.entries({
        'index.html': '<h1>Checked site</h1>',
        '.nojekyll': '',
        'file with spaces.txt': 'verified',
        '.git': 'excluded',
        '.github': 'excluded',
      })) {
        await writeFile(join(root, 'dist', name), content);
      }
      const result = spawnSync('bash', ['-ec', steps[pack].run], options);
      assert.equal(result.status, 0, result.stderr);
      const listing = spawnSync('tar', ['-tf', 'artifact.tar'], options);
      assert.equal(listing.status, 0, listing.stderr);
      assert.deepEqual(listing.stdout.trim().split('\n').sort(),
        ['./', './.nojekyll', './file with spaces.txt', './index.html']);
      const index = spawnSync('tar', ['-xOf', 'artifact.tar', './index.html'], options);
      assert.equal(index.status, 0, index.stderr);
      assert.equal(index.stdout, '<h1>Checked site</h1>');
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});

test('verification restores the exact render commit offline and rejects missing or mismatched inputs', async t => {
  const {execFileSync} = await import('node:child_process');
  const {mkdir, mkdtemp, rm, writeFile} = await import('node:fs/promises');
  const {tmpdir} = await import('node:os');
  const {join} = await import('node:path');
  const {jobs, env} = YAML.parse(await readFile('.github/workflows/site-quality-gates.yml', 'utf8'));
  const root = await mkdtemp(join(tmpdir(), 'verify-source-'));
  t.after(() => rm(root, {recursive:true, force:true}));
  const paths = env.VERIFY_PATHS.split(' ');
  assert.deepEqual(paths, ['.nvmrc', 'package.json', 'package-lock.json', 'scripts', 'src', 'content', '_posts']);
  const render = jobs.render.steps;
  const pack = render.find(step => step.id === 'pack_source');
  assert.equal(pack.background, true);
  assert.ok(render.some((step, i) => step.wait === pack.id && i < render.findIndex(s => s.id === 'seal')));
  const restore = jobs.verify.steps.find(step => step.run?.includes('git restore'));
  const git = (...args) => execFileSync('git', args, {encoding:'utf8'}).trim();
  const inputs = {...process.env, ...env, RUNNER_TEMP:root, GITHUB_SHA:git('rev-parse', 'HEAD'),
    EXPECTED_TREE:git('rev-parse', 'HEAD^{tree}')};
  execFileSync('bash', ['-ec', pack.run], {env:inputs});
  const bytes = await readFile(join(root, 'verify-source.pack'));
  inputs.SOURCE_DIGEST = createHash('sha256').update(bytes).digest('hex');
  const dir = join(root, 'verify-source');
  await mkdir(dir);
  const file = join(dir, 'verify-source.pack');
  const run = async (label, overrides = {}) => {
    const cwd = join(root, label);
    await mkdir(cwd);
    execFileSync('bash', ['-ec', restore.run], {cwd, env:{...inputs, ...overrides}, stdio:'pipe'});
  };
  await assert.rejects(run('missing'));
  await writeFile(file, bytes);
  await assert.rejects(run('other-commit', {GITHUB_SHA:'1'.repeat(40)}));
  await assert.rejects(run('other-tree', {EXPECTED_TREE:'2'.repeat(40)}));
  await run('valid');
  const valid = join(root, 'valid');
  assert.equal(git('-C', valid, 'remote'), '');
  assert.equal(git('-C', valid, 'rev-parse', 'HEAD'), inputs.GITHUB_SHA);
  assert.deepEqual((await readdir(valid)).sort(), ['.git', ...paths].sort());
  git('-C', valid, 'add', '-f', '--', ...paths);
  git('-C', valid, 'diff', '--cached', '--exit-code', 'HEAD', '--', ...paths);
  await assert.rejects(run('wrong-digest', {SOURCE_DIGEST:'0'.repeat(64)}));
  await writeFile(file, bytes.subarray(0, -1));
  await assert.rejects(run('truncated'));
});

test('parallel PR groups cover the normal build and browser checks on the sealed site', async () => {
  const {jobs} = YAML.parse(await readFile('.github/workflows/site-quality-gates.yml', 'utf8'));
  const fallback = YAML.parse(await readFile('.github/workflows/site-checks.yml', 'utf8')).jobs.build.steps;
  const scripts = JSON.parse(await readFile('package.json','utf8')).scripts;
  const render = jobs.render.steps;
  assert.ok(render.some(step => step.run === 'node scripts/prepare-public.mjs && node_modules/.bin/astro build'));
  assert.deepEqual(render.flatMap(step => step.parallel ?? [step])
    .filter(step => step.uses?.startsWith('actions/upload-artifact')).map(step => step.with.name),
    ['site-build-evidence','site-build-output','verify-source']);
  assert.equal(jobs.verify.needs, 'render');
  const steps = jobs.verify.steps;
  const download = steps.findIndex(step => step.uses?.startsWith('actions/download-artifact'));
  assert.equal(steps[download].with.name, 'site-build-output');
  assert.equal(steps[download].background, true);
  assert.equal(steps[download].with.path, '${{ runner.temp }}/checked-site');
  assert.equal(steps[download]['continue-on-error'], undefined);
  const source = steps.findIndex(step => step.with?.name === 'verify-source');
  const checkout = steps.findIndex(step => step.run?.includes('git restore'));
  assert.ok(download < source && source < checkout);
  assert.equal(steps[source].uses, 'actions/download-artifact@v4');
  assert.deepEqual(steps[checkout].env, {SOURCE_DIGEST:'${{ needs.render.outputs.source_digest }}', EXPECTED_TREE:'${{ needs.render.outputs.tree }}'});
  const wait = steps.findIndex(step => step.wait === steps[download].id);
  const verify = steps.findIndex(step => step.run?.includes('ci_artifact.py verify'));
  assert.ok(download < checkout && checkout < wait && wait < verify && verify < steps.length-1);
  assert.match(steps[verify].run, /--archive "\$RUNNER_TEMP\/checked-site\/site-dist\.tar\.zst"/);
  assert.deepEqual(steps[verify].env, {EXPECTED_TREE:'${{ needs.render.outputs.tree }}', EXPECTED_DIGEST:'${{ needs.render.outputs.digest }}'});
  const commands = steps.at(-1).run;
  const casePattern = /^  ([\w-]+)\)$/gm;
  const groups = [...commands.matchAll(casePattern)].map(match => match[1]);
  // Every group runs in exactly one job.
  assert.deepEqual(jobs.verify.strategy.matrix.pair.flatMap(pair => pair.split(' ')).sort(), [...groups].sort());
  const browserInstall = 'node scripts/install-browser-checks.mjs';
  const install = steps.findIndex(step => step.run === browserInstall);
  const node = steps.findIndex(step => step.uses?.startsWith('actions/setup-node'));
  const waitForNode = steps.findIndex(step => step.wait === steps[node].id);
  const waitForDigest = steps.findIndex(step => step.wait === steps[verify].id);
  assert.equal(steps[node].background, true);
  assert.equal(steps[verify].background, true);
  assert.ok(checkout < node && node < verify && verify < waitForNode && waitForNode < install);
  assert.ok(install < waitForDigest && waitForDigest < steps.length-1);
  for (const index of [verify, waitForNode, install, waitForDigest]) {
    assert.equal(steps[index].if, undefined);
    assert.equal(steps[index]['continue-on-error'], undefined);
  }
  const scriptsByGroup = commands.split(/^  [\w-]+\)$/m).slice(1);
  for (const step of steps.filter(step => step.uses?.startsWith('actions/setup-node') || step.run === browserInstall)) {
    assert.equal(step.if, undefined);
  }
  assert.ok(groups.length && commands.includes('*) exit 1'));
  const browser = fallback.find(step => step.run?.includes('check_search_navigation.mjs'));
  const files = text => [...new Set(text.match(/scripts\/[\w-]+\.(?:py|mjs)/g))]
    .filter(path => !path.endsWith('check_dist_parallel.py')).sort();
  assert.deepEqual(files(commands), files([scripts.build.split('astro build && ')[1],scripts['audit:content'],browser.run].join(' ')));
  for (const [device, width] of [['mobile', 320], ['desktop', 1360]]) {
    for (const [suffix, part] of [['', 1], ['-2', 2]]) {
      assert.ok(commands.includes(`  search-${device}${suffix})\n    node scripts/check_search_navigation.mjs --width ${width} --part ${part}\n`));
    }
    assert.ok(commands.includes(`  language-${device})\n    node scripts/check_language_preference.mjs --width ${width} --group automatic\n`));
    assert.ok(commands.includes(`  language-manual-${device})\n    node scripts/check_language_preference.mjs --width ${width} --group manual\n`));
  }
  assert.ok(commands.includes('check_technical_preview.py --published'));
  for (const [group, checks] of [
    ['content', ['check_listing_metadata.py', 'check_learning_paths.py']],
    ['article-content', ['check_reader_content.py', 'check_article_images.py']],
  ]) {
    const command = scriptsByGroup[groups.indexOf(group)];
    assert.deepEqual(command.match(/scripts\/check_[\w]+\.py/g),
      ['scripts/check_dist_parallel.py', ...checks.map(path => `scripts/${path}`)]);
  }
  const {spawnSync} = await import('node:child_process');
  const runPair = (pair, fail) => spawnSync('bash', ['-ec', `
    python3() { [[ "$*" != *"$FAIL"* ]]; }
    node() { [[ "$*" != *"$FAIL"* ]]; }
    ${commands}`], {env:{...process.env, PAIR:pair, FAIL:fail}}).status;
  // Each command of either group must fail the job, whichever finishes first.
  for (const pair of jobs.verify.strategy.matrix.pair) {
    assert.equal(runPair(pair, 'none'), 0, pair);
    for (const group of pair.split(' ')) {
      for (const [, command] of scriptsByGroup[groups.indexOf(group)].matchAll(/(?:python3 -B|node) (scripts\/[\w-]+\.(?:py|mjs))/g)) {
        assert.notEqual(runPair(pair, command), 0, `${pair}: ${command}`);
      }
    }
  }
  for (const pair of ['', 'unknown', 'links unknown', 'unknown links']) assert.notEqual(runPair(pair, 'none'), 0, pair);
  assert.ok(commands.includes('build_example_archives.py --check-dist dist'));
  assert.ok(!commands.includes('--submit'));
});
