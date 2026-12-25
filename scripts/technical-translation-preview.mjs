#!/usr/bin/env node
/** Render both pending news and technical editions in a disposable committed snapshot. */
import {readFile,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {withSnapshot,root,releases,checks,fixturePlan,stageFixtures,checkSnapshot,reportFailure} from './translation-preview.mjs';

/** Every check of the news preview, plus the technical one when technical editions are pending. */
export const technicalCommands=pending=>[...checks,...(pending===0?[]:[['python3',['-B','scripts/check_technical_preview.py']]])];

export async function previewTechnicalTranslations(base=root){
  const result=await withSnapshot(base,async(sandbox)=>{
    const {inspectTechnicalBatches,technicalFixturePlan,stageTechnicalFixtures,checkTechnicalPublications}=await import(pathToFileURL(join(sandbox,'scripts/technical-publication.mjs')).href);
    const {inspectRelease}=await import(pathToFileURL(join(sandbox,'scripts/translation-release.mjs')).href);
    const {translationSchema}=await import(pathToFileURL(join(sandbox,'src/lib/translation-schema.ts')).href);
    const batch=await inspectTechnicalBatches(sandbox),existing=await checkTechnicalPublications(sandbox);
    const published=new Set(existing.records.map(r=>`${r.data.language}-${r.data.translationKey}`));
    const at=new Date().toISOString();
    const technical=technicalFixturePlan(batch,at).filter(r=>!published.has(r.key));
    const reports=[];for(const manifest of releases)reports.push(await inspectRelease(manifest,sandbox));
    // Separate synthetic timestamps exercise a feed containing both kinds of entry.
    const news=fixturePlan(reports,new Date(new Date(at).getTime()-1000).toISOString());
    const markerPath=join(sandbox,'.translation-preview-fixture.json');
    const marker=JSON.parse(await readFile(markerPath,'utf8'));
    await writeFile(markerPath,JSON.stringify({...marker,technicalFixtureKeys:technical.map(r=>r.key),fixtureKeys:news.records.map(r=>r.path.split('/').at(-1).replace(/\.json$/,''))}));
    await stageTechnicalFixtures(sandbox,base,technical);
    await stageFixtures(sandbox,base,news.records,data=>translationSchema.parse(data));
    const {summaries,seconds}=await checkSnapshot(sandbox,technicalCommands(technical.length),news.records);
    const indexes={};
    for(const lang of Object.keys(JSON.parse(await readFile(join(sandbox,'src/lib/locales.json'),'utf8')).locales))indexes[lang]=JSON.parse(await readFile(join(sandbox,`dist/${lang}/search-index.json`),'utf8')).length;
    const sitemap=await readFile(join(sandbox,'dist/sitemap.xml'),'utf8');
    return {technicalFixtureEditions:technical.length,existingTechnicalPublications:existing.approvedEditions,newsFixtureEditions:news.records.length,
      previewArticlesByLanguage:indexes,previewArticles:Object.values(indexes).reduce((a,b)=>a+b,0),previewSitemapURLs:(sitemap.match(/<loc>/g)??[]).length,
      checks:summaries,seconds,realUserApprovalRecorded:false,workingPublicationFilesChanged:false,workingDistChanged:false};
  });
  return {...result,temporarySnapshotRemoved:true};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)previewTechnicalTranslations().then(r=>console.log(JSON.stringify(r,null,2))).catch(reportFailure);
