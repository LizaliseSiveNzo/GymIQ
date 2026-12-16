// Word-level suggestions come from the same names, brands and aliases as the
// picker. Never apply spelling edits to numbers, units or preparation states.
import {normalizeFood} from './foodSearch.js';

const states=new Set('raw uncooked dry cooked boiled baked roasted fried grilled steamed smoked microwaved'.split(' '));
const small='zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ');
const tens='zero ten twenty thirty forty fifty sixty seventy eighty ninety'.split(' ');
const numberPattern=new RegExp('\\b((?:(?:'+[...small,...tens.slice(2),'hundred','thousand','and'].join('|')+')[ -]+){1,8})(?=(?:g|grams?|kg|kilograms?|ml|millilitres?|milliliters?)\\b)','gi');

function numberValue(phrase){
 const parts=phrase.trim().toLowerCase().split(/[ -]+/);
 let value=0;
 if(parts[0]==='one'&&parts[1]==='thousand'){parts.splice(0,2);value=1000;}
 if(parts[1]==='hundred'&&small.indexOf(parts[0])>0&&small.indexOf(parts[0])<10){
   value+=small.indexOf(parts.shift())*100;parts.shift();
 }
 if(value&&parts[0]==='and'&&parts.length>1)parts.shift();
 const ten=tens.indexOf(parts[0]);
 if(ten>1){parts.shift();value+=ten*10;}
 if(!parts.length)return value;
 const n=small.indexOf(parts[0]);
 return parts.length===1&&n>=0&&n<(ten>1?10:20)?value+n:null;
}
export function normalizeMeasures(text){
 return text.replace(/\b(?:half (?:a |an? )?|1\/2\s*)(kg|kilograms?|litres?|liters?)\b/gi,'0.5 $1')
   .replace(/\ba hundred\b/gi,'one hundred').replace(numberPattern,phrase=>{
   const n=numberValue(phrase);
   return n===null?phrase:n+' ';
 });
}

export const foodKey=text=>normalizeFood(text).replace(/['’]/g,'').replace(/&/g,' and ')
 .replace(/[^a-z0-9%]+/g,' ').trim();

function distance(a,b,limit){
 if(Math.abs(a.length-b.length)>limit)return Infinity;
 // Bounded Damerau-Levenshtein, including transposed letters.
 let prev=Array.from({length:b.length+1},(_,i)=>i),older;
 for(let i=1;i<=a.length;i++){
   const row=[i];
   let best=i;
   for(let j=1;j<=b.length;j++){
     let d=Math.min(prev[j]+1,row[j-1]+1,prev[j-1]+Number(a[i-1]!==b[j-1]));
     if(i>1&&j>1&&a[i-1]===b[j-2]&&a[i-2]===b[j-1])d=Math.min(d,older[j-2]+1);
     row.push(d);best=Math.min(best,d);
   }
   if(best>limit)return Infinity;
   older=prev;prev=row;
 }
 return prev[b.length];
}

export function commandIndex(catalogue){
 const byName=new Map(),byAlias=new Map(),dictionary=new Set();
 for(const food of catalogue){
   const key=foodKey(food.name);
   if(!byName.has(key))byName.set(key,[]);
   byName.get(key).push(food);
   for(const alias of food.synonyms||[]){
     const key=foodKey(alias);
     if(!byAlias.has(key))byAlias.set(key,[]);
     byAlias.get(key).push(food);
   }
   for(const name of [food.name,food.brand,...(food.synonyms||[])]){
     for(const word of foodKey(name).split(' '))if(/^[a-z]{4,}$/.test(word)&&!states.has(word))dictionary.add(word);
   }
 }
 const known=new Set([...dictionary,...states,...'ground minced yogurt yoghurt peanutbutter tinned canned coke plain regular fresh white whole baby marrow'.split(' ')]);
 const suggestions=new Map();
 for(const word of dictionary){
   suggestions.set(word,word);
   if(!word.endsWith('s'))suggestions.set(word+'s',word);
 }
 function replacements(token){
   if(/^(?:carats?|karats?|karots?|carotts?|carottts?)$/.test(token))return ['carrot'];
   if(known.has(token)||!/^[a-z]{4,25}$/.test(token))return [token];
   if(suggestions.has(token))return [token];
   let best=token.length>=7?2:1;
   const choices=new Set();
   for(const [spelling,base] of suggestions){
     const score=distance(token,spelling,best);
     if(score>best||score===2&&token[0]!==base[0])continue;
     if(score<best){best=score;choices.clear();}
     choices.add(base);
   }
   return choices.size>0&&choices.size<=3?[...choices]:[token];
 }
 function alternatives(query){
   const words=foodKey(query).split(' ');
   if(words.length>10)return [];
   let phrases=[''];
   for(const word of words){
     const next=replacements(word);
     phrases=phrases.flatMap(p=>next.map(t=>(p+' '+t).trim())).slice(0,6);
   }
   return phrases.filter(p=>p!==words.join(' '));
 }
 return {exact:text=>byName.get(foodKey(text))??byAlias.get(foodKey(text)),alternatives};
}
