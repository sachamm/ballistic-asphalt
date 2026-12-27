// SPDX-License-Identifier: GPL-3.0-only
// A stand-in for a longer language (issue #821). Every word grows by at least 40% and stays one unbroken word, the
// way German compounds do, so the rendered check can measure whether a translated sheet still fits. It is not a
// translation, and it changes only text a reader sees: a `{placeholder}`, an HTML entity, a number, a field name
// and an id come through as they were. Pure and import-free, so its rules are tested in Node.

const GROWTH=0.4,FILLER="ungsschaftlichkeiten";
const KEPT=/\{[^}]+\}|&#?\w+;/g;

// One word, at least 40% longer. The added letters follow the word's case, so capitals stay capitals.
export function pseudoWord(word) {
  const letters=[...word],add=Math.ceil(letters.length*GROWTH),upper=letters.length>1&&word===word.toUpperCase()&&word!==word.toLowerCase();
  const tail=Array.from({length:add},(_,index)=>FILLER[index%FILLER.length]).join("");
  return word+(upper?tail.toUpperCase():tail);
}

// A line of prose with every word grown. Placeholders and entities are kept whole.
export function pseudoText(text) {
  let out="",last=0;
  const grow=part=>part.replace(/\p{L}+/gu,pseudoWord);
  for(const kept of text.matchAll(KEPT)){out+=grow(text.slice(last,kept.index))+kept[0];last=kept.index+kept[0].length;}
  return out+grow(text.slice(last));
}

// A language file: every string grown, with its keys and placeholders unchanged.
export function pseudoStrings(tree) {
  if(typeof tree==="string")return pseudoText(tree);
  if(Array.isArray(tree))return tree.map(pseudoStrings);
  if(tree&&typeof tree==="object")return Object.fromEntries(Object.entries(tree).map(([key,value])=>[key,pseudoStrings(value)]));
  return tree;
}

// A Handlebars template's own prose. Tags, their attributes and every `{{…}}` expression are left alone; only text
// between tags grows. A tag may be split by expressions (`<option value="{{value}}"{{#if selected}} selected{{/if}}>`),
// so being inside a tag is tracked across them.
export function pseudoTemplate(source) {
  let out="",text="",tag=false,quote="",index=0;
  const flush=()=>{out+=pseudoText(text);text="";};
  while(index<source.length) {
    if(source.startsWith("{{",index)) {
      const comment=source.startsWith("{{!--",index),close=comment?"--}}":source.startsWith("{{{",index)?"}}}":"}}";
      const end=source.indexOf(close,index+2),stop=end<0?source.length:end+close.length;
      flush();out+=source.slice(index,stop);index=stop;continue;
    }
    const character=source[index++];
    // A `>` inside a quoted attribute value does not end the tag.
    if(tag){out+=character;if(quote){if(character===quote)quote="";}else if(character==='"'||character==="'")quote=character;else if(character===">")tag=false;continue;}
    // A `<` that opens no tag (a bare less-than sign in prose) stays text.
    if(character==="<"&&/^[a-zA-Z/!]/.test(source[index]??"")){flush();out+=character;tag=true;continue;}
    text+=character;
  }
  flush();
  return out;
}

// What a fixture holds besides prose: identifiers, field names, option values and the like, by key and by shape.
const CODE_KEY=/^(id|uuid|key|ref|value|action|type|kind|template|classes|mode|role|facing|mount|corner|side|position)$|Id$|Ids$|Uuid$|Key$/;
const PROSE_KEY=/^(label|text|title|summary|status|error|note|hint|help|legend|caption|description)$|Label$|Text$|Title$|Status$|Help$|Summary$|Note$/;
const codeLike=value=>/^(fx|fw)-|^system\.|[._/#=]|[a-z][A-Z]|^\d|^$/.test(value);

// A fixture's context with its prose grown. A string is prose when it has a space in it, or sits under a key that
// names display text and does not look like an identifier. A one-word `name` may be a field's name, so it is left alone.
// Everything else, and every key, is unchanged.
export function pseudoContext(value,key="") {
  if(typeof value==="string") {
    if(CODE_KEY.test(key))return value;
    // Several identifiers in one string (a list of ids for aria-describedby) are still identifiers.
    const words=value.trim().split(/\s+/);
    return (words.length>1&&!words.every(codeLike))||(PROSE_KEY.test(key)&&!codeLike(value))?pseudoText(value):value;
  }
  if(Array.isArray(value))return value.map(entry=>pseudoContext(entry,key));
  if(value&&typeof value==="object")return Object.fromEntries(Object.entries(value).map(([name,entry])=>[name,pseudoContext(entry,name)]));
  return value;
}
