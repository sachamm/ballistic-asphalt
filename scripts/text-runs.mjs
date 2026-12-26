// SPDX-License-Identifier: GPL-3.0-only
// Finds runs of words that project text shares with the reference books. The books, the
// allowed phrases and the coined names all stay in the external library, never in Git.
import {readFile,readdir,stat} from "node:fs/promises";
import {isAbsolute,relative,resolve} from "node:path";
import {fileURLToPath} from "node:url";

const root=fileURLToPath(new URL("../",import.meta.url));
export const library=resolve(process.env.BA_REFERENCE_LIBRARY||"C:/Users/sacha/Projects/references/ballistic-asphalt");
export const words=text=>text.toLowerCase().replace(/['’]/g,"").match(/[a-z]+|\d+/g)??[];
/** Books break words across lines; join them so the break does not hide a match. */
export const rejoined=text=>text.replace(/([A-Za-z])[-\u00ad\u2010\u2011]\s*\r?\n\s*([a-z])/g,"$1$2");
const exists=path=>stat(path).then(()=>true,()=>false);

/** The reference texts named, or the library's own. Null when there is no library on this computer. */
export async function referencePaths(named=[]) {
  if(!named.length) {
    const folder=resolve(library,"full-text");
    if(!await exists(folder))return null;
    named=[folder];
  }
  const paths=[];
  for(const name of named) {
    const path=resolve(name),inside=relative(root,path);
    if(!inside.startsWith("..")&&!isAbsolute(inside))throw new Error("Keep the reference outside the repository.");
    if(!(await stat(path)).isDirectory()){paths.push(path);continue;}
    const texts=(await readdir(path)).filter(text=>/\.txt$/i.test(text)).sort();
    if(!texts.length)throw new Error(`No .txt files in ${path}`);
    paths.push(...texts.map(text=>resolve(path,text)));
  }
  return paths;
}
/** One entry a line; blank lines and lines starting with # are ignored. */
export async function libraryList(name) {
  const path=resolve(library,"originality-lists",name);
  return await exists(path)?(await readFile(path,"utf8")).split(/\r?\n/).map(line=>line.trim()).filter(line=>line&&!line.startsWith("#")):[];
}

// An exact run, and a longer one whose middle word may differ, so changing a word does not hide a sentence.
const exactLength=9,looseLength=13,looseGap=6;
const shapes=[
  {length:exactLength,gap:-1,letters:7},
  {length:looseLength,gap:looseGap,letters:10}
];
// Two 26-bit hashes make one exact integer key, so a chance collision is very unlikely.
function windowKey(ids,start,{length,gap}) {
  let a=length,b=length*7;
  for(let index=0;index<length;index++) {
    const id=index===gap?0:ids[start+index];
    if(id<0)return-1;
    a=Math.imul(a^id,0x01000193)>>>0;b=(Math.imul(b,31)+Math.imul(id,0x9e3779b1))>>>0;b^=b>>>15;
  }
  return (a>>>6)*0x4000000+((b>>>0)>>>6);
}

/**
 * `texts` is a list of {name,text}. Returns the longest shared runs as {name,run,length,line}.
 * `allowed` holds phrases that may be shared, as plain text.
 */
export async function sharedRuns(texts,paths,{allowed=[]}={}) {
  const vocabulary=new Map(),wordNumber=word=>{let id=vocabulary.get(word);if(id===undefined)vocabulary.set(word,id=vocabulary.size+1);return id;};
  const entries=texts.map(({name,text})=>{const tokens=words(text);return {name,text,tokens,ids:Int32Array.from(tokens,wordNumber)};});
  const letters=new Uint8Array(vocabulary.size+1);
  for(const [word,id]of vocabulary)letters[id]=word.charCodeAt(0)>57?1:0;
  const found=shapes.map(()=>new Map());
  shapes.forEach((shape,index)=>{for(const {ids}of entries)for(let start=0;start+shape.length<=ids.length;start++) {
    let count=0;for(let offset=0;offset<shape.length;offset++)if(offset!==shape.gap)count+=letters[ids[start+offset]];
    if(count>=shape.letters)found[index].set(windowKey(ids,start,shape),false);
  }});
  for(const path of paths) {
    const book=await readFile(path,"utf8"),plain=words(book);
    // An image-only scan can leave an empty text file, which would pass without checking anything.
    if(plain.length<1000)throw new Error(`Too little text to check against: ${path}`);
    for(const tokens of [plain,words(rejoined(book))]) {
      const ids=Int32Array.from(tokens,word=>vocabulary.get(word)??-1);
      shapes.forEach((shape,index)=>{for(let start=0;start+shape.length<=ids.length;start++) {
        const key=windowKey(ids,start,shape);
        if(key>=0&&found[index].get(key)===false)found[index].set(key,true);
      }});
    }
  }
  const permitted=allowed.map(phrase=>` ${words(phrase).join(" ")} `),runs=[];
  for(const {name,text,tokens,ids}of entries) {
    const covered=new Uint8Array(tokens.length);let any=false;
    shapes.forEach((shape,index)=>{for(let start=0;start+shape.length<=ids.length;start++)if(found[index].get(windowKey(ids,start,shape))){covered.fill(1,start,start+shape.length);any=true;}});
    if(!any)continue;
    const lineOf=lineFinder(text);
    for(let start=0;start<tokens.length;start++) {
      if(!covered[start])continue;
      let end=start;while(covered[end])end++;
      const run=tokens.slice(start,end).join(" ");
      if(!permitted.some(phrase=>phrase.includes(` ${run} `)))runs.push({name,run,length:end-start,line:lineOf(start)});
      start=end;
    }
  }
  return runs.sort((a,b)=>b.length-a.length||a.name.localeCompare(b.name)||a.line-b.line);
}
function lineFinder(text) {
  const starts=[];let count=0;
  for(const line of text.split("\n")){starts.push(count);count+=words(line).length;}
  return token=>{let line=0;while(line+1<starts.length&&starts[line+1]<=token)line++;return line+1;};
}

/** Coined names from the books. A name of one word must match its capitals, because many are ordinary words. */
export function coinedNames(text,names) {
  const spaced=[text,text.replace(/['’]s\b/g,"")].map(version=>` ${words(version).join(" ")} `).join("");
  return names.filter(name=>{
    const parts=words(name);if(!parts.length)return false;
    if(!spaced.includes(` ${parts.join(" ")} `))return false;
    return parts.length>1||new RegExp(`(?<![A-Za-z0-9])${name.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")}(?![A-Za-z0-9])`).test(text);
  });
}
