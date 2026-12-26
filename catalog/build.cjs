// Reassemble the versioned catalogue and its attributed web previews. Parts
// contain only the seven compressed tables/pages and approved browser assets.
const fs = require('node:fs')
const path = require('node:path')
const {images,digest} = require('./unpack.cjs')
const supp = require('./supplement.json')
const {gunzipSync} = require('node:zlib')
const assert = require('node:assert/strict')
const vm = require('node:vm')
const manifest = require('./manifest.json')
const read = name => fs.readFileSync(path.join(__dirname,name))


module.exports = function buildCatalogue(out) {
  const buf = Buffer.concat(manifest.chunks.map((name,i)=>{
    assert.equal(name,'part-'+String(i).padStart(2,'0')+'.bin')
    return read(name)
  }))
  assert.equal(digest(buf),manifest.sha256)
  const app=read('viewer.js').toString()+'\n'+read('app.js').toString()
  new vm.Script(app)
  const doc=read('index.html').toString()
  const dirName='v4-'+digest(manifest.sha256+app+doc+JSON.stringify(supp)+read('extra.json')+read('original.json')+read('build.cjs')+read('unpack.cjs')).slice(0,12)
  const folder=path.join(out,dirName)
  fs.mkdirSync(path.join(folder,'images'),{recursive:true})
  let offset=0, db
  function next(length) {
    assert.ok(Number.isSafeInteger(length) && length>0 && offset+length<=buf.length)
    const b=buf.subarray(offset,offset+length)
    offset+=length
    return b
  }
  assert.deepEqual(Object.keys(manifest.sizes).sort(),['gl1.bin','gl2.bin','gl3.bin','gl4.bin','loc11src.bin','payload.bin','vw11src.bin'])
  for(const [file,[length,hash]] of Object.entries(manifest.sizes)){
    const b=next(length)
    assert.equal(digest(b),hash,file)
    const data=gunzipSync(b)
    if(file==='payload.bin')db=JSON.parse(data)
    fs.writeFileSync(path.join(folder,file),b)
  }
  assert.equal(db.arr.length,8228)
  assert.equal(new Set(db.arr.map(x=>x.id)).size,8228)
  assert.deepEqual(db.metrics,[7297,1929,6819,1451])
  assert.equal(db.arr.filter(x=>x.st==='主选').length,7297)
  const photos=Object.keys(manifest.photos)
  assert.equal(photos.length,530)
  const refs=new Set(Object.entries(db.pics).filter(([,r])=>r.has).map(([k,r])=>r.photoKey||k))
  assert.equal(refs.size,846)
  for(const id of photos){
    assert.ok(/^[A-Za-z0-9]+$/.test(id) && refs.has(id))
    const b=next(manifest.photos[id])
    assert.equal(b.toString('ascii',8,12),'WEBP')
    fs.writeFileSync(path.join(folder,'images',id+'.webp'),b)
  }
  assert.equal(offset,buf.length)
  const {pics,links,related}=supp
  const moreIds=new Set(Object.keys(pics))
  assert.equal(moreIds.size,57)
  for(const [id,v] of Object.entries(pics)) {
    assert.ok(!refs.has(id) && !db.pics[id] && v.credit && v.license && v.source && v.license_url)
    assert.match(v.source,/^https:\/\//)
    assert.match(v.license_url,/^https:\/\//)
  }
  const all=new Set([...photos,...moreIds])
  const publicKey=k=>all.has(db.pics[k]?.photoKey||k)
  let total=0,added=0
  for(const x of db.arr){
    const before=x.ps.some(([k])=>publicKey(k))
    const extra=links[x.id]
    if(extra) {
      assert.ok(!before && publicKey(extra[0]),x.id)
      if(extra[1]==='属')assert.equal((pics[extra[0]]||db.pics[extra[0]]).taxon.split(' ')[0],x.tax[1])
      added++
    }
    if(before||extra)total++
  }
  assert.equal(added,2561)
  assert.equal(Object.keys(links).length,added)
  assert.equal(total,6407)
  for(const [k,v] of Object.entries(related))assert.ok(publicKey(k)&&v.every(publicKey))
  images(__dirname,'extra',path.join(folder,'images'),moreIds,true)
  const originalExt=images(__dirname,'original',path.join(folder,'originals'),all)
  const inject='const webPhotos=new Set('+JSON.stringify([...all])+'), originalExt='+JSON.stringify(originalExt)+';\n'+
    'const {pics:suppImages,links:suppIndex,related:extraViews}='+JSON.stringify(supp)+';\n'
  new vm.Script(inject+app)
  fs.writeFileSync(path.join(folder,'index.html'),doc)
  fs.writeFileSync(path.join(folder,'app.js'),inject+app)
  console.log('Verified 8,228 records, 7,297 primary candidates, 6,407 illustrated records and 587 thumbnail/original pairs.')
  return '/team-web/'+dirName+'/index.html'
}
