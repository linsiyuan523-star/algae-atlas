// Publish only the public editions. Original artwork is never fetched from third parties.
// Packed WebP files and manifests use the same format as the copepod catalogue.
const fs = require('node:fs')
const path = require('node:path')
const assert = require('node:assert/strict')
const vm = require('node:vm')
const {gunzipSync} = require('node:zlib')
const {digest,unpack,images} = require('../catalog/unpack.cjs')

module.exports = function buildZooplankton(out) {
  const paths = {}
  const app = fs.readFileSync(path.join(__dirname,'app.js'),'utf8')
  new vm.Script(app)
  for(const [key,entries,direct,pictured,photos] of [
    ['rotifers',2047,32,522,860], ['cladocerans',775,37,223,409]
  ]){
    const root=path.join(__dirname,key)
    const read=f=>fs.readFileSync(path.join(root,f),'utf8')
    const doc=read('index.html')
    const version=digest(doc+app+['dataset.json','plates.json','thumbs.json'].map(read).join('\n')).slice(0,12)
    const dir=key+'-'+version
    const folder=path.join(out,dir)
    fs.mkdirSync(folder,{recursive:true})
    const ids=new Set()
    unpack(root,'dataset',(part,checksum,bytes)=>{
      assert.equal(part,'db')
      const raw=gunzipSync(bytes)
      assert.equal(digest(raw),checksum)
      const {stats,db}=JSON.parse(raw)
      assert.equal(stats.pub,true)
      assert.equal(db.length,entries)
      assert.equal(new Set(db.map(r=>r.id)).size,entries)
      assert.equal(db.filter(r=>r.dmatch).length,direct)
      assert.equal(db.filter(r=>r.inline).length,pictured)
      for(const r of db){
        assert.equal(r.img,r.inline?r.pic[0][0]:'')
        for(const [id,license,author,,,meta] of r.pic.slice(0,r.inline)){
          assert.match(license,/^(?:cc0|cc-by(?:-sa)?|CC0(?: 1.0)?|CC BY(?:-SA)?(?: [0-9]\.[0-9])?(?: de)?|PD|Public domain)$/)
          assert.ok(author && !ids.has('p'+id),id)
          if(meta)assert.ok(meta.licurl && meta.source)
          // A fixed prefix keeps numeric observation IDs in the original manifest order.
          ids.add('p'+id)
        }
      }
      fs.writeFileSync(path.join(folder,'db.json'),raw)
    })
    assert.equal(ids.size,photos)
    images(root,'plates',path.join(folder,'originals'),ids,true)
    images(root,'thumbs',path.join(folder,'images'),ids,true)
    fs.writeFileSync(path.join(folder,'index.html'),doc)
    fs.writeFileSync(path.join(folder,'app.js'),app)
    paths[key]='/team-web/'+dir+'/index.html'
    console.log('Verified',key,entries,'species and',photos,'credited images')
  }
  return paths
}
