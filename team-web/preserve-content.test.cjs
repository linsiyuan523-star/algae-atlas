const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const {preserve} = require('./preserve-content.cjs')

function fixture(t) {
  const base=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'team-publish-')))
  t.after(()=>fs.rmSync(base,{recursive:true,force:true}))
  const current=path.join(base,'releases','20260720000100')
  const target=path.join(base,'releases','20261226000100')
  for(const dir of [current,target]){
    fs.mkdirSync(path.join(dir,'content/records'),{recursive:true})
    fs.mkdirSync(path.join(dir,'public/images/uploads'),{recursive:true})
    fs.writeFileSync(path.join(dir,'.release-sha'),(dir===current?'a':'b').repeat(40))
  }
  fs.symlinkSync(current,path.join(base,'current'),'dir')
  fs.writeFileSync(path.join(current,'.content-sha'),'c'.repeat(40))
  fs.writeFileSync(path.join(current,'content/records/news.md'),'published')
  fs.writeFileSync(path.join(current,'public/images/uploads/image.webp'),'photo')
  fs.writeFileSync(path.join(current,'.env.production.local'),'SAMPLE=keep-private')
  return {base,current,target}
}
test('keeps live records and uploads but takes site code and config from the new build', t=>{
  const {base,current,target}=fixture(t)
  fs.writeFileSync(path.join(target,'content/records/seed.md'),'seed')
  assert.equal(preserve(base,target),'c'.repeat(40))
  assert.equal(fs.realpathSync(path.join(base,'current')),current)
  assert.equal(fs.readFileSync(path.join(target,'.release-sha'),'utf8'),'b'.repeat(40))
  assert.equal(fs.readFileSync(path.join(target,'.content-sha'),'utf8').trim(),'c'.repeat(40))
  assert.equal(fs.readFileSync(path.join(target,'.env.production.local'),'utf8'),'CONTENT_REPOSITORY_SOURCE=overlay\n')
  assert.equal(fs.readFileSync(path.join(target,'content/records/news.md'),'utf8'),'published')
  assert.equal(fs.readFileSync(path.join(target,'public/images/uploads/image.webp'),'utf8'),'photo')
  assert.equal(fs.existsSync(path.join(target,'content/records/seed.md')),false)
  assert.throws(()=>preserve(base,target))
  assert.throws(()=>preserve(base,current))
  assert.equal(preserve(base,path.join(base,'releases','.candidate-publish-001')),false)
  assert.equal(fs.readFileSync(path.join(current,'.env.production.local'),'utf8'),'SAMPLE=keep-private')
})
test('aborts on links and on missing content metadata', t=>{
  const {base,current,target}=fixture(t)
  fs.symlinkSync(path.join(current,'.env.production.local'),path.join(current,'content/records/bad'))
  assert.throws(()=>preserve(base,target))
  fs.unlinkSync(path.join(current,'.content-sha'))
  assert.throws(()=>preserve(base,target))
  assert.ok(!fs.existsSync(path.join(target,'.content-sha')))
})
test('a clean main checkout can receive an existing uploads tree', t=>{
  const {base,current,target}=fixture(t)
  fs.rmdirSync(path.join(target,'public/images/uploads'))
  assert.equal(preserve(base,target),'c'.repeat(40))
  for (const file of ['public/images/uploads/image.webp','content/records/news.md']) {
    assert.deepEqual(fs.readFileSync(path.join(target,file)),fs.readFileSync(path.join(current,file)))
  }
  assert.equal(fs.realpathSync(path.join(base,'current')),current)
})
test('a missing source upload directory still stops a release', t=>{
  const {base,current,target}=fixture(t)
  fs.rmSync(path.join(current,'public/images/uploads'),{recursive:true})
  assert.throws(()=>preserve(base,target),{code:'ENOENT'})
  assert.ok(!fs.existsSync(path.join(target,'.content-sha')))
})
