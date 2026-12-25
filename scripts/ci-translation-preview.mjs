#!/usr/bin/env node
/** Run the pending-translation previews a change needs, rendering the shared site only once. */
import {appendFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {planSince} from './ci-plan.mjs';
import {preview,reportFailure} from './translation-preview.mjs';
import {previewTechnicalTranslations} from './technical-translation-preview.mjs';

export async function runPreviews({previews,newsPreview},{technical=previewTechnicalTranslations,news=preview}={}){
  if(previews===false&&newsPreview===false)return {outcome:'not-needed',results:[]};
  // This snapshot holds every pending edition, both news and technical, and runs both sets of checks.
  const results=[await technical()];
  // Without pending technical editions a news-only snapshot would be the same site again.
  if(newsPreview!==false&&results[0].technicalFixtureEditions!==0)results.push(await news());
  return {outcome:'checked',results};
}

async function main(){
  const {outcome,results}=await runPreviews(planSince(process.env.CI_BASE));
  for(const result of results)console.log(JSON.stringify(result,null,2));
  console.log(`Pending translation previews: ${outcome}`);
  // The required gate compares this with the plan of the site job.
  if(process.env.GITHUB_OUTPUT)appendFileSync(process.env.GITHUB_OUTPUT,`outcome=${outcome}\n`);
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)main().catch(reportFailure);
