import test from 'node:test';
import assert from 'node:assert/strict';
import {WORDS,pickWord} from './words.mjs';
const plain=word=>word.normalize('NFD').replace(/[\u0300-\u036f]/g,'');
test('catalog has broad unique valid words across all challenge levels',()=>{
 assert(WORDS.length>=300);
 assert.equal(new Set(WORDS.map(x=>plain(x.word))).size,WORDS.length);
 for(const item of WORDS){assert(item.category);assert(item.word.length<=24);assert.match(plain(item.word),/^[A-Z]+(?:[ -][A-Z]+)*$/);assert(Number.isInteger(item.difficulty)&&item.difficulty>=1&&item.difficulty<=30);}
 for(let level=1;level<=30;level++)assert(WORDS.filter(x=>x.difficulty===level).length>=3);
});
test('selection advances through levels without repeating excluded words',()=>{
 const used=[];
 for(let level=1;level<=30;level++){const word=pickWord(()=>0,{difficulty:level,exclude:used});assert(word.difficulty>=level);assert(!used.includes(word.word));used.push(word.word);}
});
test('category selection remains compatible and random extremes stay valid',()=>{
 for(const random of [()=>0,()=>1,()=>NaN,()=>-1]){const item=pickWord(random,WORDS[0].category);assert.equal(item.category,WORDS[0].category);assert(WORDS.some(x=>x.word===item.word));}
});
