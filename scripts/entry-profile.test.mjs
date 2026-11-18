import test from 'node:test';
import assert from 'node:assert/strict';
import {prepareProfile,WORLD_KEY,PREPARED_KEY} from '../dist/entry-profile-model.mjs';
const storage=raw=>{const values=new Map(raw===undefined?[]:[[WORLD_KEY,raw]]);return {getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,value)};};
test('MAIN profile selection preserves acquired items, recordings and every unrelated world field',()=>{
 const before={entered:false,profile:{inst:'gayageum',medium:'pencil',char:'06',custom:7},items:[{state:'bag',mine:false,id:'sample'}],recs:[{id:'r'}],wishes:['wish'],laps:3,big:true,unknown:{keep:true}};
 const world=storage(JSON.stringify(before)),session=storage();
 assert.equal(prepareProfile(world,session,{role:'art',char:'02',outfit:'2',nick:' 서면친구 '}),true);
 const after=JSON.parse(world.getItem(WORLD_KEY));
 assert.deepEqual({...after,profile:before.profile},before);
 assert.deepEqual(after.profile,{...before.profile,role:'art',char:'02',outfit:2,nick:'서면친구'});
 assert.equal(session.getItem(PREPARED_KEY),'yes');
});
test('first entry has valid world defaults without claiming the player already entered',()=>{
 const world=storage();assert.equal(prepareProfile(world,storage(),{role:'music',char:'07',outfit:'1',nick:'테스트'}),true);
 const data=JSON.parse(world.getItem(WORLD_KEY));assert.equal(data.entered,undefined);assert.equal(data.profile.inst,'piano');assert.equal(data.profile.medium,'brush');assert.equal(data.profile.char,'07');
});
test('bad or denied storage never destroys an existing world or signals a prepared profile',()=>{
 for(const raw of ['{','null','[]']){const world=storage(raw),session=storage();assert.equal(prepareProfile(world,session,{}),false);assert.equal(world.getItem(WORLD_KEY),raw);assert.equal(session.getItem(PREPARED_KEY),null);}
 const world={getItem:()=>'{"items":[1]}',setItem:()=>{throw Error('quota');}},session=storage();assert.equal(prepareProfile(world,session,{}),false);assert.equal(session.getItem(PREPARED_KEY),null);
});
