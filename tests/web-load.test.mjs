import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';
import manifest from '../assets/court-mesh/index.mjs';
import * as source from '../assets/athlete-data.mjs';
import {loadMesh,unpackMesh} from '../assets/mesh-loader.mjs';

const read=async url=>gunzipSync(await readFile(url));
test('static hosting restores every vertex, weight, index, UV and bone exactly',async()=>{
  const model=await loadMesh(manifest,{read});
  assert.deepEqual(Object.keys(model).sort(),Object.keys(source).sort());
  for(const key of Object.keys(source))assert.deepEqual(model[key],source[key],key);
});
test('partial downloads retry only one piece and advance progress once per part',async()=>{
  const calls=[],progress=[];
  await loadMesh(manifest,{read:async url=>{
    calls.push(url.href);
    if(url.pathname.endsWith('/part-1.bin')&&!url.searchParams.has('retry'))throw Error('offline');
    return read(url);
  },onProgress:n=>progress.push(n)});
  assert.equal(calls.length,manifest.parts.length+1);
  assert.equal(calls.filter(s=>s.includes('retry=1')).length,1);
  assert.deepEqual(progress,manifest.parts.map((_,i)=>i+1));
});
test('a stalled piece is aborted and malformed data never reaches the renderer',async()=>{
  let aborted=false;
  await loadMesh(manifest,{timeout:50,read:(url,size,signal)=>{
    if(!url.pathname.endsWith('/part-0.bin')||url.searchParams.has('retry'))return read(url);
    return new Promise((_,reject)=>signal.addEventListener('abort',()=>{aborted=true;reject(Error('timeout'));}));
  }});
  assert.equal(aborted,true);
  assert.throws(()=>unpackMesh(manifest,[new Uint8Array(1)]),/不完整/);
});
test('Pages has a self-contained startup, and preloads resolve to the exact module URLs',async()=>{
  const html=await readFile(new URL('../index.html',import.meta.url),'utf8');
  const start=await readFile(new URL('../bootstrap.js',import.meta.url),'utf8');
  assert.equal(html.match(/<script id="court-start">([\s\S]*?)<\/script>/)[1].trim().replaceAll('\r',''),start.trim().replaceAll('\r',''));
  const {imports}=JSON.parse(html.match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]);
  const addon=await readFile(new URL('../vendor/three/addons/utils/BufferGeometryUtils.js',import.meta.url),'utf8');
  assert.ok(addon.includes("from '../../build/three.module.js'"),'the addon must share the mapped engine');
  for(const file of ['./game.js','./vendor/three/build/three.module.js','./assets/athlete-data.mjs']){
    assert.ok(html.includes('rel="modulepreload" href="'+imports[file]+'"'));
    assert.ok((await readFile(new URL('../'+imports[file],import.meta.url))).length);
  }
});
