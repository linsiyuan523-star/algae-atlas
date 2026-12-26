// A code-only deploy checks out a clean release. When production uses the
// workbench, carry its published snapshot into this new release before Next
// reads it. Do not copy site code, environment files, credentials or drafts.
const fs = require('node:fs')
const path = require('node:path')
const assert = require('node:assert/strict')
const {execFileSync} = require('node:child_process')

function plainTree(dir) {
  assert.equal(fs.realpathSync(dir),dir,'Content path must be a real directory')
  assert.ok(fs.lstatSync(dir).isDirectory())
  for (const entry of fs.readdirSync(dir,{withFileTypes:true})) {
    const file=path.join(dir,entry.name)
    if(entry.isDirectory()) plainTree(file)
    else assert.ok(entry.isFile() && fs.lstatSync(file).nlink===1, 'Non-regular content entry')
  }
}

function preserve(base, target) {
  const releases=path.join(base,'releases')
  if (path.dirname(target)!==releases || !/^\d{14}$/.test(path.basename(target))) return false
  assert.equal(fs.realpathSync(target),target)
  const checkedOut=fs.readFileSync(path.join(target,'.release-sha'),'utf8').trim()
  assert.match(checkedOut,/^[0-9a-f]{40}$/)
  const link=path.join(base,'current')
  const current=fs.realpathSync(link)
  assert.equal(path.dirname(current),releases)
  assert.notEqual(current,target,'Cannot build over the active site')
  const prior=path.join(base,'previous')
  if (fs.existsSync(prior)) assert.notEqual(fs.realpathSync(prior),target)
  const marker=path.join(current,'.content-sha')
  if(!fs.existsSync(marker)){
    assert.ok(!fs.existsSync(path.join(current,'.env.production.local')),'Missing published content version')
    return false
  }
  assert.ok(fs.lstatSync(marker).isFile())
  const version=fs.readFileSync(marker,'utf8').trim()
  assert.match(version,/^[0-9a-f]{40}$/)
  const override=path.join(target,'.env.production.local')
  const newMarker=path.join(target,'.content-sha')
  assert.ok(!fs.existsSync(override) && !fs.existsSync(newMarker),'Expected a fresh code release')
  const dirs=['content','public/images/uploads']
  const staging=fs.mkdtempSync(path.join(target,'.incoming-content-'))
  for(const dir of dirs){
    const src=path.join(current,dir)
    const dest=path.join(target,dir)
    plainTree(src)
    // A clean website checkout has public/images but no workbench upload
    // directory. Only create the missing destination, never a missing source.
    if (dir==='public/images/uploads' && !fs.existsSync(dest)) {
      const parent=path.dirname(dest)
      assert.equal(fs.realpathSync(parent),parent)
      fs.mkdirSync(dest)
    }
    plainTree(dest)
    const tmp=path.join(staging,path.basename(dir))
    fs.cpSync(src,tmp,{recursive:true,force:false,errorOnExist:true})
    plainTree(tmp)
    // Move aside only the seed files in the new checkout. The previous
    // and active releases are never modified, even if validation fails.
    fs.renameSync(dest,tmp+'-seed')
    fs.renameSync(tmp,dest)
  }
  fs.writeFileSync(override,'CONTENT_REPOSITORY_SOURCE=overlay\n',{flag:'wx'})
  fs.writeFileSync(newMarker,version+'\n',{flag:'wx'})
  fs.rmSync(staging,{recursive:true})
  assert.equal(fs.realpathSync(link),current,'Published content changed during staging')
  return version
}

module.exports={preserve}
if (require.main===module) {
  const target=fs.realpathSync(path.join(__dirname,'..'))
  const version=preserve('/srv/algae-atlas',target)
  if (version) {
    execFileSync('npm',['run','content:validate'],{
      cwd:target,stdio:'inherit',env:{...process.env,CONTENT_REPOSITORY_SOURCE:'overlay'}
    })
    console.log('Preserved the active workbench content version',version)
  }
}
