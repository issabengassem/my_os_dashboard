const {test}=require('node:test');
const assert=require('node:assert/strict');
const express=require('express');
const fs=require('fs');
const os=require('os');
const path=require('path');
const {decodeImage,localReference}=require('../lib/media_validation');
const mount=require('../lib/design_routes');
const websites=require('../websites_service');
const PNG='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lXcAAAAASUVORK5CYII=';
test('documented Kie IDs and settings are normalized; incompatible settings fail before spending',()=>{
  const {buildInput}=require('../lib/kie_contracts');
  let result=buildInput('qwen/image-2.1','test prompt',{resolution:'1k',aspect_ratio:'16:9'});
  assert.equal(result.model,'qwen2-1/text-to-image');assert.equal(result.input.resolution,'1K');
  assert.throws(()=>buildInput('qwen/image-2.1','test prompt',{resolution:'4k'}),/resolution/);
  result=buildInput('kling/kling-3.0','test prompt',{duration:'8s',aspect_ratio:'16:9'});
  assert.equal(result.input.duration,'8');assert.equal(result.input.sound,false);
  assert.throws(()=>buildInput('black-forest-labs/flux-3','test prompt'),/not verified/);
});
test('reference validation rejects executable formats, malformed base64 and MIME mismatch',()=>{
  assert.equal(decodeImage('data:image/png;base64,'+PNG).ext,'png');
  for(const value of [null,{},'hello','data:image/svg+xml;base64,PHN2Zz4=','data:image/jpeg;base64,'+PNG]) assert.throws(()=>decodeImage(value));
});
test('reference lookup prevents encoded traversal',()=>{
  assert.throws(()=>localReference('/media/%2e%2e/%2e%2e/server.js',process.cwd(),process.cwd()));
});
test('website previews escape editable copy and reject CSS injection',()=>{
  const html=websites.renderSiteHtml({id:'audit-site',name:'<script>bad()</script>',copy:{hero:{line1:'<img src=x onerror=bad()>'}},design:{colors:{bg:'red;</style><script>bad()</script>'}}});
  assert.ok(html.includes('&lt;script&gt;bad()&lt;/script&gt;'));
  assert.ok(html.includes('&lt;img src=x onerror=bad()&gt;'));
  assert.ok(html.includes('--bg: #050708;'));
  assert.ok(!html.includes('<script>bad()</script>'));
});
test('website save records a restorable content snapshot in an isolated directory',t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'website-audit-'));
  const original=process.env.WEBSITES_DIR;
  process.env.WEBSITES_DIR=dir;
  delete require.cache[require.resolve('../websites_service')];
  const isolated=require('../websites_service');
  t.after(()=>{if(original===undefined)delete process.env.WEBSITES_DIR;else process.env.WEBSITES_DIR=original;delete require.cache[require.resolve('../websites_service')];fs.rmSync(dir,{recursive:true,force:true});});
  fs.writeFileSync(path.join(dir,'sample.json'),JSON.stringify({id:'sample',name:'Sample',version:1,copy:{hero:{line1:'Before'}},previewOverrides:{copy:{'hero.line1':'Before'},graphics:{}}}));
  const updated=isolated.saveWebsite('sample',{copy:{hero:{line1:'After'}}});
  assert.equal(updated.version,2);
  assert.equal(updated.versions.find(v=>v.version===1).snapshot.copy.hero.line1,'Before');
  assert.equal(updated.versions.find(v=>v.version===1).snapshot.previewOverrides.copy['hero.line1'],'Before');
  assert.equal(isolated.getWebsite('sample').copy.hero.line1,'After');
});
test('generation and polling report real success/failure and never fabricate output', async t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'dashboard-test-'));
  let fail=false, status='success', calls=0, saved=0, submitted;
  const library=[];
  const kie={getApiKey:()=> 'test',uploadReference:async()=> 'https://example.com/reference.png',createTask:async opts=>{calls++;submitted=opts;if(fail)throw new Error('Quota exceeded');return {taskId:'test-task'};},getTaskInfo:async()=>({data:{state:status,failMsg:'Generation rejected',resultUrls: status==='success'?['https://example.com/video.mp4']:[]}}),extractResultUrl:d=>d.resultUrls[0]};
  const hf={getMediaLibrary:()=>library,saveMediaLocally:async x=>{saved++;const asset={id:x.requestId,provider:x.provider,localPath:'/media/video.mp4',type:x.type};library.push(asset);return asset;}};
  const app=express();app.use(express.json({limit:'14mb'}));mount(app,{kie,hf,root,storePublic:root,log:()=>{}});
  const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
  t.after(()=>{server.close();fs.rmSync(root,{recursive:true,force:true});});
  const base=`http://127.0.0.1:${server.address().port}`;
  const post=(url,body)=>fetch(base+url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  const payload={provider:'kie',model:'qwen/text-to-image',mode:'video',prompt:'A test',duration:'8s'};
  for(const extra of [{prompt:[]},{model:'https://bad.test'},{reference_images:{}},{duration:'99s'},{provider:'unknown'}]) {
    const res=await post('/api/design/generate',{...payload,...extra});assert.equal(res.status,400);
  }
  assert.equal(calls,0);
  const upload=await (await post('/api/design/upload-reference',{dataUrl:'data:image/png;base64,'+PNG})).json();
  assert.equal(upload.ok,true);assert.match(upload.url,/\.png$/);
  let res=await (await post('/api/design/generate',{...payload,image_url:upload.url})).json();
  assert.equal(res.taskId,'test-task');assert.equal(submitted.input.image_url,'https://example.com/reference.png');
  res=await (await fetch(base+'/api/design/status/kie/test-task')).json();
  assert.equal(res.status,'completed');assert.equal(res.localAsset.type,'video');
  await fetch(base+'/api/design/status/kie/test-task');assert.equal(saved,1);
  status='fail';res=await (await fetch(base+'/api/design/status/kie/test-task')).json();assert.equal(res.status,'failed');
  fail=true;const failure=await post('/api/design/generate',payload);assert.equal(failure.status,502);
  res=await failure.json();assert.equal(res.ok,false);assert.equal(res.localAsset,undefined);assert.equal(saved,1);
});
