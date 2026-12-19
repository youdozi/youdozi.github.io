#!/usr/bin/env node
/** Verify root-only negotiation and explicit language choices with telemetry blocked. */
import assert from 'node:assert/strict';
import {readFile,stat} from 'node:fs/promises';
import {createServer} from 'node:http';
import {resolve,join,sep} from 'node:path';
import {parseArgs} from 'node:util';
import {chromium} from 'playwright-core';
import {isolatedContext} from './browser/isolated-context.mjs';
import {chromePath} from './browser/chrome.mjs';

const {values}=parseArgs({options:{url:{type:'string'},width:{type:'string'},group:{type:'string'}}});
assert.ok(values.width===undefined||['320','1360'].includes(values.width),'Use --width 320 or --width 1360');
assert.ok(values.group===undefined||(values.width&&!values.url&&['manual','automatic'].includes(values.group)),
  'Use --group manual or --group automatic with a local single-width check');
const widths=values.width?[Number(values.width)]:[320,1360];
const navigation=values.group?{waitUntil:'domcontentloaded'}:undefined;
const languages=['en','ko','zh-CN','ja','de','fr','ru','es','hi'];
const key='youdozi.language';
let server,base;
if(values.url){
  const url=new URL(values.url);
  assert.ok(['http:','https:'].includes(url.protocol)&&['youdozi.github.io','127.0.0.1','localhost'].includes(url.hostname)&&!url.username&&!url.password&&!url.search&&!url.hash&&url.pathname==='/','Use a clean site origin');
  base=url.origin;
}else{
  const dist=resolve('dist'),mime={html:'text/html',css:'text/css',js:'text/javascript',json:'application/json',svg:'image/svg+xml'};
  server=createServer(async(req,res)=>{
    try{
      let path=resolve(dist,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname));
      if(path!==dist&&!path.startsWith(dist+sep)){res.writeHead(403).end();return;}
      if((await stat(path)).isDirectory())path=join(path,'index.html');
      res.writeHead(200,{'Content-Type':mime[path.split('.').at(-1)]??'application/octet-stream'}).end(await readFile(path));
    }catch{res.writeHead(404).end();}
  });
  await new Promise(done=>server.listen(0,'127.0.0.1',done));base='http://127.0.0.1:'+server.address().port;
}
let browser;
const checks=[];
async function run(name,options,body,init){
  const {context,summary}=await isolatedContext(browser,options);
  try{
    if(init)await context.addInitScript(init);
    const page=await context.newPage(),errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await body(page,context);
    assert.deepEqual(errors,[],name+' must not throw');
    checks.push({name,passed:true,isolation:summary()});
  }finally{await context.close();}
}
async function root(page,language,suffix=''){
  await page.goto(base+'/'+suffix,navigation);
  await page.waitForURL(url=>url.pathname===`/${language}/`,navigation);
  assert.equal(await page.locator('html').getAttribute('lang'),language);
  assert.equal(await page.locator('link[rel=canonical]').getAttribute('href'),`https://youdozi.github.io/${language}/`);
}
async function choose(page,language,keyboard=false){
  await page.locator('.language-menu summary').click();
  const link=page.locator(`.language-menu a[data-language-choice="${language}"]`);
  if(keyboard)await link.press('Enter');else await link.click();
}
try{
  browser=await chromium.launch({executablePath:await chromePath(),headless:true});
  const [english,korean,hindi]=await Promise.all(['en','ko','hi'].map(async language=>{
    const response=await fetch(base+'/'+language+'/search-index.json');
    assert.equal(response.status,200);
    return new Set((await response.json()).map(entry=>entry.url.slice(language.length+1)));
  }));
  const untranslated=[...english].find(path=>korean.has(path)&&!hindi.has(path));
  assert.ok(untranslated,'Missing English/Korean article for the unavailable Hindi edition check');
  async function detection(width){
    const locales=[['en-GB','en'],['ko-KR','ko'],['zh-CN','zh-CN'],['ja-JP','ja'],['de-AT','de'],['fr-CA','fr'],['ru-RU','ru'],['es-419','es'],['hi-IN','hi'],['pt-BR','en'],['zh-TW','en']];
    const detect=([locale,expected])=>run(`browser-${locale}-${width}`,{locale,viewport:{width,height:950}},async page=>{
      await root(page,expected,'?from=language-test#main');
      assert.equal(new URL(page.url()).searchParams.get('from'),'language-test');assert.equal(new URL(page.url()).hash,'#main');
      assert.equal(await page.evaluate(key=>localStorage.getItem(key),key),null,'detection must not overwrite manual preferences');
      await page.locator('.language-menu summary').click();
      assert.equal(await page.locator('.language-menu a[data-language-choice]').count(),languages.length);
      assert.equal(await page.locator('.language-menu a[aria-current=page]').getAttribute('data-language-choice'),expected);
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
    });
    const batch=values.width && !values.url ? 3 : 1;
    for(let i=0;i<locales.length;i+=batch){
      const results=await Promise.allSettled(locales.slice(i,i+batch).map(detect));
      const failure=results.find(result=>result.status==='rejected');
      if(failure)throw failure.reason;
    }
  }
  async function manual(width){
    const options={locale:'ja-JP',viewport:{width,height:950}};
    async function homeChoices(page){
      for(const language of languages){
        // Explicit URLs must win even after a different manual choice was saved.
        await page.goto(base+'/en/');
        assert.equal(new URL(page.url()).pathname,'/en/');
        await choose(page,language,language==='ko');
        await page.waitForURL(url=>url.pathname===`/${language}/`);
        assert.equal(await page.evaluate(key=>localStorage.getItem(key),key),language);
        await root(page,language);
      }
    }
    async function hindiArticles(page){
      for(const slug of ['2026-11-26-astro-clean-checkout','2026-11-26-postgres-skip-locked-queue','2026-11-27-docker-desktop-mac-disk-space','2023-09-19-springboot-test-webclient']){
        const path='/posts/'+slug+'/';
        await page.goto(base+'/en'+path);
        assert.equal(new URL(page.url()).pathname,'/en'+path);
        await choose(page,'hi');
        await page.waitForURL(url=>url.pathname==='/hi'+path);
        assert.match(await page.locator('h1').innerText(),/\p{Script=Devanagari}/u);
        const image=page.locator('.prose img').first();
        await image.scrollIntoViewIfNeeded();
        await image.evaluate(img=>img.decode());
        assert.match(await image.getAttribute('alt'),/\p{Script=Devanagari}/u);
        assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
        await choose(page,'en');
        await page.waitForURL(url=>url.pathname==='/en'+path);
      }
    }
    async function historyAndSearch(page){
      const article='/en'+untranslated;
      await page.goto(base+article);
      assert.equal(new URL(page.url()).pathname,article);
      assert.equal(await page.locator('a[data-language-choice=hi], link[hreflang=hi]').count(),0);
      await choose(page,'ko',true);
      await page.waitForURL(url=>url.pathname===article.replace('/en/','/ko/'));
      await root(page,'ko');
      await page.goto(base+article);
      assert.equal(new URL(page.url()).pathname,article);
      await root(page,'ko');
      await page.goBack();
      assert.equal(new URL(page.url()).pathname,article,'root replace must not create a redirect loop on Back');
      await page.goto(base+'/ko/search/?q=WebClient');
      await page.locator('#results a').first().waitFor();
      await choose(page,'ko');
      assert.equal(new URL(page.url()).searchParams.get('q'),'WebClient','selecting the current language preserves search state');
    }
    if(values.group==='manual'){
      // Match the saved preferences left by the preceding checks in the serial run.
      const saved=language=>({...options,storageState:{
        cookies:[],origins:[{origin:base,localStorage:[{name:key,value:language}]}],
      }});
      const results=await Promise.allSettled([
        run(`manual-choices-${width}`,options,homeChoices),
        run(`hindi-articles-${width}`,saved('hi'),hindiArticles),
        run(`history-and-search-${width}`,saved('en'),historyAndSearch),
      ]);
      const failure=results.find(result=>result.status==='rejected');
      if(failure)throw failure.reason;
    }else{
      await run(`manual-choices-${width}`,options,async page=>{
        await homeChoices(page);
        await hindiArticles(page);
        await historyAndSearch(page);
      });
    }
  }
  function digest(width){
    return run(`digest-listing-choices-${width}`,{viewport:{width,height:950},hasTouch:width===320},async page=>{
      const first='/ko/digest/';
      assert.equal((await page.goto(base+first,navigation)).status(),200);
      const editions=await page.locator('link[hreflang]:not([hreflang="x-default"])').evaluateAll(links=>links.map(link=>link.hreflang));
      for(const [source,language] of [[first,'en'],[first+'page/2/','en'],[first+'page/3/','de'],[first+'page/3/','ja'],[first+'page/2/','zh-CN'],['/en/digest/page/2/','ko']]){
        assert.equal((await page.goto(base+source,navigation)).status(),200,source);
        assert.equal(await page.locator('link[rel=canonical]').getAttribute('href'),'https://youdozi.github.io'+source);
        if(source.includes('/page/'))assert.equal(await page.locator('link[hreflang]').count(),0,'page slices are not alternate editions');
        assert.equal(await page.locator('.language-menu a[aria-current=page]').getAttribute('href'),source);
        for(const edition of editions.filter(edition=>edition!==source.split('/')[1])){
          assert.equal(await page.locator(`.language-menu a[data-language-choice="${edition}"]`).getAttribute('href'),`/${edition}/digest/`);
        }
        if(!editions.includes('hi'))assert.equal(await page.locator('.language-menu a[data-language-choice=hi]').count(),0);
        const destination=`/${language}/digest/`;
        const response=page.waitForResponse(response=>new URL(response.url()).pathname===destination&&response.request().isNavigationRequest());
        await choose(page,language);
        assert.equal((await response).status(),200,destination);
        await page.waitForURL(url=>url.pathname===destination,navigation);
        assert.equal(await page.locator('html').getAttribute('lang'),language);
        assert.ok(await page.locator('[data-article-listing] .entry-card').count(),destination);
        assert.equal(await page.locator('link[rel=canonical]').getAttribute('href'),'https://youdozi.github.io'+destination);
      }
    });
  }
  async function fallbacks(){
    await run('priority-and-saved-validation',{locale:'en-US'},async page=>{
      await root(page,'fr');
      await page.evaluate(key=>localStorage.setItem(key,'../../review'),key);
      await root(page,'fr');
      await page.evaluate(key=>localStorage.setItem(key,'de'),key);
      await root(page,'de');
    },()=>Object.defineProperty(navigator,'languages',{get:()=>['pt-BR','fr-CA','ko-KR']}));
    await run('storage-blocked',{locale:'ko-KR'},async page=>{
      await root(page,'ko');await choose(page,'ja');await page.waitForURL(url=>url.pathname==='/ja/');
      await root(page,'ko');
    },()=>Object.defineProperty(window,'localStorage',{get(){throw new DOMException('blocked','SecurityError');}}));
    await run('javascript-disabled',{locale:'ko-KR',javaScriptEnabled:false},async page=>{
      await page.goto(base+'/');await page.waitForURL(url=>url.pathname==='/en/');
      await choose(page,'ko');await page.waitForURL(url=>url.pathname==='/ko/');
    });
    await run('entry-script-blocked',{locale:'ko-KR'},async page=>{
      await page.route('**/*',async route=>route.request().resourceType()==='script'?route.abort():route.continue());
      await page.goto(base+'/');assert.equal(new URL(page.url()).pathname,'/');
      assert.equal(await page.locator('a[data-language-choice]').count(),languages.length);
      assert.equal(await page.locator('meta[name=robots]').getAttribute('content'),'noindex,follow');
      assert.equal(await page.locator('link[rel=canonical]').getAttribute('href'),'https://youdozi.github.io/en/');
      await page.locator('a[data-language-choice=ko]').click();await page.waitForURL(url=>url.pathname==='/ko/');
    });
  }
  await Promise.all(widths.map(async width=>{
    if(values.group==='manual') await manual(width);
    else if(values.group==='automatic'){
      const results=await Promise.allSettled([detection(width),digest(width),...(width===320?[fallbacks()]:[])]);
      const failure=results.find(result=>result.status==='rejected');
      if(failure)throw failure.reason;
    }else if(values.width&&!values.url) await Promise.all([detection(width),manual(width),digest(width)]);
    else {await detection(width);await manual(width);await digest(width);}
  }));
  if(values.group===undefined&&widths.includes(320))await fallbacks();
}finally{
  if(browser)await browser.close();if(server)await new Promise(done=>server.close(done));
}
console.log(JSON.stringify({passed:true,cases:checks.length,checks}));
