/** Recorded fact corrections for published technical translations.
 *
 * The approved draft keeps passing the strict comparison with its pinned English source.
 * A record lists the exact text replaced on top of that draft, so an edition can differ
 * from the source only where the record says so.
 */
import {readFile,readdir,realpath} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {parse} from 'yaml';
import {markdownToMdast} from 'satteri';
import {readerMarkdown} from '../src/lib/reader-markdown.ts';
import {technicalCorrectionSchema} from '../src/lib/technical-correction-schema.ts';

export const correctionsDirectory='.pipeline/technical-translations/corrections';
const sha=raw=>createHash('sha256').update(raw).digest('hex');
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const occurrences=(text,part)=>text.split(part).length-1;
const number=/(?<![\p{L}\p{N}])[-−]?\p{N}+(?:[.,:\-/]\p{N}+)*|\p{N}+(?:[.,:\-/]\p{N}+)*/gu;
// Invisible characters can reorder text or join two numbers. Hindi spelling needs joiners between letters.
const control=/(?![\u200c\u200d])\p{Cf}|(?<=\p{N})\p{Default_Ignorable_Code_Point}|\p{Default_Ignorable_Code_Point}(?=\p{N})/gu;

/** Numbers and invisible controls of one text, merged with `marks` by position. */
function textFacts(text,marks=[]){
  return [...marks,
    ...Array.from(text.matchAll(number),match=>({at:match.index,value:match[0]})),
    ...Array.from(text.matchAll(control),match=>({at:match.index,value:`[U+${match[0].codePointAt(0).toString(16).toUpperCase().padStart(4,'0')}]`})),
  ].sort((a,b)=>a.at-b.at).map(({value})=>value);
}

function parts(raw){
  const match=/^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(raw);
  if(!match)throw new Error('Missing Markdown frontmatter');
  return {header:match[1],meta:parse(match[1]),body:match[2]};
}

/** Read a manuscript as readers get it, with the site's own clean-up and Markdown parser.
 * `facts` lists numbers, link targets, inline code and structure in document order.
 * `fixed` lists code blocks, images and raw HTML, which a correction must not touch.
 */
export function readFacts(raw){
  const {meta,body}=parts(raw),content=readContent(body);
  return {...content,facts:[...['title','description'].flatMap(field=>[`[${field}]`,...textFacts(String(meta[field]??''))]),...content.facts]};
}
export function readContent(body){
  const facts=[],fixed=[],links=new Set();
  const keep=({position,...content})=>fixed.push(content);
  // Text is joined across formatting, so `3.1**6.1**` reads as the 3.16.1 a visitor sees.
  const inline=(node,run)=>{
    const {type,children=[]}=node,mark=value=>run.marks.push({at:run.text.length,value});
    const inside=()=>children.forEach(child=>inline(child,run));
    if(type==='text')run.text+=node.value;
    else if(type==='break')run.text+='\n';
    else if(type==='inlineCode'){mark(`\`${node.value}\``);run.text+='\ufffc';}
    else if(['html','image','imageReference'].includes(type)){keep(node);mark(`[${type}]`);run.text+='\ufffc';}
    else if(type==='link'){
      mark(node.url);links.add(node.url);
      for(const value of textFacts(node.title??''))mark(value);
      // A bare URL is its own label.
      if(children.length===1&&children[0].value===node.url)run.text+='\ufffc';
      else{inside();mark('[/link]');}
    }else if(type==='emphasis'||type==='strong')inside();
    else{
      mark(node.identifier?`[${type}:${node.identifier}]`:`[${type}]`);
      if(children.length){inside();mark(`[/${type}]`);}
    }
  };
  const block=node=>{
    const {type,children=[]}=node;
    if(['paragraph','heading','tableCell'].includes(type)){
      facts.push(type==='heading'?`[h${node.depth}]`:type==='tableCell'?'[cell]':'[paragraph]');
      const run={text:'',marks:[]};
      children.forEach(child=>inline(child,run));
      facts.push(...textFacts(run.text,run.marks));
    }else if(['code','html'].includes(type)){keep(node);facts.push(`[${type}]`);}
    else if(type==='definition'){facts.push(node.url,...textFacts(node.title??''));links.add(node.url);}
    else if(type==='table'||type==='tableRow'){
      facts.push(type==='table'?'[table]':`[table row:${children.length}]`);
      children.forEach(block);
    }else if(type==='root')children.forEach(block);
    else{
      const detail=type==='list'&&node.ordered?`:${node.start}`:typeof node.checked==='boolean'?`:${node.checked?'x':' '}`:'';
      facts.push(`[${type}${detail}]`);
      if(children.length){children.forEach(block);facts.push(`[/${type}]`);}
    }
  };
  block(markdownToMdast(readerMarkdown(body)));
  return {facts,fixed,links};
}
/** Values that leave and enter an ordered list. A value that only moves appears on both sides. */
export function listChanges(before,after){
  let start=0,end=0;
  while(start<before.length&&start<after.length&&before[start]===after[start])start++;
  while(end<before.length-start&&end<after.length-start&&before.at(-1-end)===after.at(-1-end))end++;
  const a=before.slice(start,before.length-end),b=after.slice(start,after.length-end);
  const common=Array.from({length:a.length+1},()=>new Array(b.length+1).fill(0));
  for(let i=a.length-1;i>=0;i--)for(let j=b.length-1;j>=0;j--)
    common[i][j]=a[i]===b[j]?common[i+1][j+1]+1:Math.max(common[i+1][j],common[i][j+1]);
  const removed=[],added=[];
  for(let i=0,j=0;i<a.length||j<b.length;){
    if(i<a.length&&j<b.length&&a[i]===b[j]){i++;j++;}
    else if(j===b.length||(i<a.length&&common[i+1][j]>=common[i][j+1]))removed.push(a[i++]);
    else added.push(b[j++]);
  }
  return {removed,added};
}

export function applyCorrection(draftRaw,record){
  const label=`${record.language}-${record.translationKey}`;
  const fail=message=>{throw new Error(`${message}: ${label}`);};
  if(sha(draftRaw)!==record.draftSha256)fail('Correction names a different approved draft');
  const headerEnd=parts(draftRaw).header.length+4;
  const spans=record.changes.map(change=>{
    if(change.before===change.after)fail('Correction changes nothing');
    if(occurrences(draftRaw,change.before)!==1)fail('Corrected text must occur exactly once in the approved draft');
    const start=draftRaw.indexOf(change.before),end=start+change.before.length;
    if(start<headerEnd?end>headerEnd||/^-{3}/m.test(change.after):start<headerEnd+5)fail('Correction must stay inside the front matter or the body');
    return {change,start,end};
  }).sort((a,b)=>a.start-b.start);
  if(spans.some(({start},index)=>index&&start<spans[index-1].end))fail('Corrections overlap');
  // Apply one change at a time to the whole manuscript, so a value cannot hide at the edge of a passage.
  const original=readFacts(draftRaw);
  let corrected=draftRaw,current=original,offset=0,recorded=0;
  for(const {change,start,end} of spans){
    corrected=corrected.slice(0,start+offset)+change.after+corrected.slice(end+offset);
    offset+=change.after.length-change.before.length;
    const next=readFacts(corrected),actual=listChanges(current.facts,next.facts);
    if(!same({removed:change.removed,added:change.added},actual))fail(`Correction must list its changed values as ${JSON.stringify(actual)}`);
    if(actual.added.some(value=>next.links.has(value)&&!original.links.has(value)&&!/^(?:https:\/\/|\/(?!\/))/.test(value)))fail('Corrected links must be https or site-absolute');
    recorded+=actual.removed.length+actual.added.length;current=next;
  }
  if(!recorded)fail('Correction records no changed number, link, code or structure');
  const before=parts(draftRaw),after=parts(corrected);
  const identity=({title,description,...meta})=>meta;
  if(!same(identity(before.meta),identity(after.meta))||[after.meta.title,after.meta.description].some(text=>typeof text!=='string'||!text.trim()))fail('Corrections may change only the title, description and prose');
  if(!same(original.fixed,current.fixed))fail('Corrections must not change code blocks, images or raw HTML');
  return corrected;
}

/** Every record by edition key. An unreadable, misnamed or unknown file is an error. */
export async function readCorrections(base){
  const directory=resolve(await realpath(base),correctionsDirectory),records=new Map();
  let names;
  try{names=(await readdir(directory)).sort();}catch(error){if(error.code==='ENOENT')return records;throw error;}
  for(const name of names){
    const file=resolve(directory,name);
    if(await realpath(file)!==file)throw new Error(`Correction record must not be a symlink: ${name}`);
    const raw=await readFile(file,'utf8');
    let record;
    try{record=technicalCorrectionSchema.parse(JSON.parse(raw));}
    catch(cause){throw new Error(`Invalid correction record: ${name}\n${cause.message}`,{cause});}
    const key=`${record.language}-${record.translationKey}`;
    if(name!==`${key}.json`)throw new Error(`Correction record name and edition differ: ${name}`);
    records.set(key,{record,path:`${correctionsDirectory}/${name}`,sha256:sha(raw)});
  }
  return records;
}
