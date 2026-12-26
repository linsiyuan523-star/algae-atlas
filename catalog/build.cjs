// Reassemble the versioned catalogue and its attributed web previews. Parts
// contain only the seven compressed tables/pages and approved browser assets.
const fs = require('node:fs')
const path = require('node:path')
const {createHash} = require('node:crypto')
const {gunzipSync} = require('node:zlib')
const assert = require('node:assert/strict')
const vm = require('node:vm')
const manifest = require('./manifest.json')
const read = name => fs.readFileSync(path.join(__dirname,name))
const digest = b => createHash('sha256').update(b).digest('hex')

module.exports = function buildCatalogue(out) {
  const buf = Buffer.concat(manifest.chunks.map((name,i)=>{
    assert.equal(name,'part-'+String(i).padStart(2,'0')+'.bin')
    return read(name)
  }))
  assert.equal(digest(buf),manifest.sha256)
  const app=read('app.js').toString()
  new vm.Script(app)
  const doc=read('index.html').toString()
  const dirName='v4-'+digest(manifest.sha256+app+doc).slice(0,12)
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
  fs.writeFileSync(path.join(folder,'index.html'),doc)
  fs.writeFileSync(path.join(folder,'app.js'),'const webPhotos = new Set('+JSON.stringify(photos)+');\n'+app)
  console.log('Verified 8,228 records, 7,297 primary candidates and 530 licensed previews.')
  return '/team-web/'+dirName+'/index.html'
}
