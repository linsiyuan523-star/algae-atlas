// Source: Team website public edition V1, SHA-256
// ed4c66b5904b2e8dd8c42314dd7f13208091a43a55766ba2924387584ba12988.
// Never add the personal research edition or fetch the link-only images.
const fs=require('node:fs')
const path=require('node:path')
const assert=require('node:assert/strict')
const vm=require('node:vm')
const {gunzipSync}=require('node:zlib')
const {digest,unpack,images}=require('../catalog/unpack.cjs')
const read=name=>fs.readFileSync(path.join(__dirname,name),'utf8')
module.exports=function buildCopepods(out){
  const doc=read('index.html')
  const js=read('../catalog/viewer.js')+'\n'+read('app.js')
  new vm.Script(js)
  const fingerprint=digest(doc+js+['data.json','plates.json','thumbs.json','build.cjs','../catalog/unpack.cjs'].map(read).join('\n'))
  const dir='copepods-'+fingerprint.slice(0,12), folder=path.join(out,dir)
  fs.mkdirSync(folder,{recursive:true})
  const keys=new Set(['conditions','db','geoData','imageIndex','lex'])
  const ids=new Set()
  unpack(__dirname,'data',(key,hash,b)=>{
    assert.ok(keys.delete(key))
    const raw=gunzipSync(b)
    assert.equal(digest(raw),hash)
    const parsed=JSON.parse(raw)
    if(key==='imageIndex'){
      const references=Object.values(parsed[0])
      assert.equal(references.length,1512)
      for(const group of references) for(const [id,,credit,license,url] of group){
        assert.ok(credit && license && url)
        ids.add(id)
      }
    }
    if(key==='db')assert.equal(parsed[0].length,15187)
    if(key==='geoData')assert.equal(Object.keys(parsed[2]).length,9372)
    fs.writeFileSync(path.join(folder,key+'.bin'),b)
  })
  assert.equal(keys.size,0)
  assert.equal(ids.size,2081)
  images(__dirname,'plates',path.join(folder,'originals'),ids,true)
  images(__dirname,'thumbs',path.join(folder,'images'),ids,true)
  fs.writeFileSync(path.join(folder,'index.html'),doc)
  fs.writeFileSync(path.join(folder,'app.js'),js)
  console.log('Verified 15,187 Copepoda entries, 9,372 distribution profiles and 2,081 attributed images.')
  return '/team-web/'+dir+'/index.html'
}
