// Validate versioned static media before Next collects the public directory.
// Source files are split to fit the repository writer's per-blob limit.
// Browsers only fetch individual files from the generated directories.
const fs = require('node:fs')
const path = require('node:path')
const assert = require('node:assert/strict')
const {createHash} = require('node:crypto')
const digest = b => createHash('sha256').update(b).digest('hex')

function unpack(root, prefix, write) {
  const {n, sizes, sha256} = JSON.parse(fs.readFileSync(path.join(root,prefix+'.json')))
  assert.ok(Number.isSafeInteger(n) && n > 0 && n < 1000)
  const hash = createHash('sha256')
  let index = 0, rest = Buffer.alloc(0)
  for (const [key,[length,meta]] of Object.entries(sizes)) {
    assert.match(key, /^[A-Za-z0-9_-]+$/)
    assert.ok(Number.isSafeInteger(length) && length > 0)
    const parts = []
    let todo = length
    while (todo > 0) {
      if (!rest.length) {
        assert.ok(index < n, 'End of '+prefix)
        rest = fs.readFileSync(path.join(root,prefix+'-'+String(index++).padStart(3,'0')+'.bin'))
        assert.ok(rest.length)
        hash.update(rest)
      }
      const piece = rest.subarray(0,todo)
      parts.push(piece)
      todo -= piece.length
      rest = rest.subarray(piece.length)
    }
    write(key,meta,parts.length===1 ? parts[0] : Buffer.concat(parts))
  }
  assert.equal(rest.length,0)
  assert.equal(index,n)
  assert.equal(hash.digest('hex'),sha256)
}
function images(root,prefix,out,ids,webpOnly=false) {
  fs.mkdirSync(out,{recursive:true})
  const ext = Object.create(null)
  unpack(root,prefix,(id,type,bytes)=>{
    assert.ok(ids.has(id),id)
    if (webpOnly) assert.equal(type,'webp')
    assert.ok(['png','webp','jpg'].includes(type))
    if (type === 'webp') {
      assert.equal(bytes.toString('ascii',0,4),'RIFF')
      assert.equal(bytes.toString('ascii',8,12),'WEBP')
    } else {
      assert.equal(bytes.toString('hex',0,type==='png'?8:3),type==='png'?'89504e470d0a1a0a':'ffd8ff')
    }
    ext[id]=type
    fs.writeFileSync(path.join(out,id+'.'+type),bytes)
  })
  assert.equal(Object.keys(ext).length,ids.size)
  return ext
}
module.exports={digest,unpack,images}
