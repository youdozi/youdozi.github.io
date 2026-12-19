#!/usr/bin/env node
import assert from 'node:assert/strict';
import {readFile,stat} from 'node:fs/promises';
import {createServer} from 'node:http';
import {resolve,join,sep} from 'node:path';
import {chromium} from 'playwright-core';
import {chromePath} from './browser/chrome.mjs';
import {isolatedContext} from './browser/isolated-context.mjs';

const dist=resolve('dist'),mime={html:'text/html',css:'text/css',js:'text/javascript',json:'application/json',svg:'image/svg+xml'};
const server=createServer(async(req,res)=>{
  try{
    let path=resolve(dist,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname));
    if(path!==dist&&!path.startsWith(dist+sep)){res.writeHead(403).end();return;}
    if((await stat(path)).isDirectory())path=join(path,'index.html');
    res.writeHead(200,{'Content-Type':mime[path.split('.').at(-1)]??'application/octet-stream'}).end(await readFile(path));
  }catch{res.writeHead(404).end();}
});
await new Promise(done=>server.listen(0,'127.0.0.1',done));
const base='http://127.0.0.1:'+server.address().port;
const samples=['/en/posts/2026-11-02-ai-assisted-attack-defense/','/ko/posts/2026-11-02-ai-assisted-tdd/','/de/posts/2023-09-19-springboot-test-webclient/','/ja/','/hi/posts/2026-11-26-postgres-skip-locked-queue/'];
let browser;
async function checkPages(width,paths){
  const checks=[];
  for(const path of paths){
    const {context,summary}=await isolatedContext(browser,{viewport:{width,height:800}});
    try{
      const page=await context.newPage(),errors=[];
      page.on('pageerror',error=>errors.push(error.message));
      const response=await page.goto(base+path,{waitUntil:'networkidle'});
      assert.equal(response.status(),200);
      assert.deepEqual(errors,[],path+' script errors');
      const result=await page.evaluate(()=>{
        const h=e=>e.getBoundingClientRect().height;
        const targets=[...document.querySelectorAll('.site-header nav>a,.language-menu summary,.code-tools button,.footer-links>a')];
        return {overflow:document.documentElement.scrollWidth>innerWidth,
          smallTargets:targets.filter(e=>h(e)<43.5).map(e=>e.textContent),
          code:[...document.querySelectorAll('.prose pre')].map(e=>({focusable:e.tabIndex===0,name:!!(e.getAttribute('aria-label')||e.getAttribute('aria-labelledby'))})),
          unnamedLinks:[...document.querySelectorAll('a')].filter(e=>!e.textContent.trim()&&!e.getAttribute('aria-label')&&!e.querySelector('img[alt]')).length,
          navigationMs:Math.round(performance.getEntriesByType('navigation')[0].duration),
          inlineScriptBytes:[...document.scripts].filter(e=>!e.src&&(!e.type||['module','text/javascript'].includes(e.type))).reduce((n,e)=>n+new TextEncoder().encode(e.textContent).length,0),
          scriptBytes:performance.getEntriesByType('resource').filter(e=>/\.m?js$/.test(new URL(e.name).pathname)).reduce((n,e)=>n+e.decodedBodySize,0)};
      });
      assert.equal(result.overflow,false,path+' horizontal overflow');
      assert.deepEqual(result.smallTargets,[],path+' touch targets');
      assert.equal(result.unnamedLinks,0,path+' unnamed links');
      assert.ok(result.code.every(e=>e.focusable&&e.name),path+' keyboard-accessible code');
      // A project budget for reader scripts; this is not a Core Web Vitals threshold.
      assert.ok(result.scriptBytes+result.inlineScriptBytes<64*1024,path+' reader script budget');
      await page.locator('.skip-link').focus();await page.keyboard.press('Enter');
      assert.equal(await page.evaluate(()=>document.activeElement.id),'main',path+' skip link focus');
      const menu=page.locator('.language-menu');
      await menu.locator('summary').focus();await page.keyboard.press('Space');
      assert.equal(await menu.getAttribute('open'),'');
      const languages=(await menu.getAttribute('data-language-options')).split(',');
      const hasHindi=await page.locator('link[hreflang="hi"]').count()>0;
      assert.deepEqual(await menu.locator('a[data-language-choice]').evaluateAll(links=>links.map(a=>a.dataset.languageChoice)),languages.filter(lang=>lang!=='hi'||hasHindi));
      const menuFits=await menu.locator('ul').evaluate(e=>{const b=e.getBoundingClientRect();return b.left>=0&&b.right<=innerWidth;});
      assert.ok(menuFits,path+' language menu fits viewport');
      checks.push({path,width,...result,isolation:summary()});
    }finally{await context.close();}
  }
  return checks;
}
async function checkDigestReturn(){
  const digestList='/ko/digest/page/3/';
  const width=320;
  const {context,summary}=await isolatedContext(browser,{viewport:{width,height:800},hasTouch:true,isMobile:true});
  try{
    await context.route('**/*',route=>new URL(route.request().url()).origin===base?route.fallback():route.abort());
    const page=await context.newPage();
    assert.equal((await page.goto(base+digestList)).status(),200);
    const article=page.locator('[data-article-listing] .entry-card h2 a').first();
    const articlePath=await article.getAttribute('href');
    await article.tap();
    await page.waitForURL(base+articlePath);
    const backLink=page.locator('.article-heading .eyebrow');
    assert.equal(await backLink.getAttribute('href'),digestList,'digest article returns to the list page it was opened from');
    await backLink.tap();
    await page.waitForURL(base+digestList);
    return [{path:digestList,width,isolation:summary()}];
  }finally{await context.close();}
}
try{
  browser=await chromium.launch({executablePath:await chromePath(),headless:true});
  const first=samples.slice(0,3),second=samples.slice(3);
  const results=await Promise.allSettled([
    checkPages(320,first),checkPages(320,second),
    checkPages(360,first),checkPages(360,second),
    checkDigestReturn(),
  ]);
  const failure=results.find(result=>result.status==='rejected');
  if(failure)throw failure.reason;
  const checks=results.flatMap(result=>result.value);
  console.log(JSON.stringify({scope:'Local mobile reading regression and synthetic resource budget; no field Core Web Vitals or complete WCAG conformance claim',checks},null,2));
}finally{if(browser)await browser.close();await new Promise(done=>server.close(done));}
