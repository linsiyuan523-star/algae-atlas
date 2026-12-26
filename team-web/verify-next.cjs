// Exercise the real Next router in CI, on both desktop and mobile.
const {spawn} = require('node:child_process')
const net = require('node:net')
const {once} = require('node:events')
const {setTimeout: sleep} = require('node:timers/promises')
const assert = require('node:assert/strict')
const routes = require('./routes.json')

async function verify() {
  const host = '127.0.0.1'
  const listener = net.createServer().listen(0, host)
  await once(listener, 'listening')
  const {port} = listener.address()
  await new Promise(resolve => listener.close(resolve))
  const cli = require.resolve('next/dist/bin/next')
  const child = spawn(process.execPath, [cli, 'start', '-H', host, '-p', String(port)], {
    stdio: 'inherit'
  })
  const desktop = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
  const mobile = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) Mobile/15E148'
  const base = 'http://'+host+':'+port
  const request = (url, agent = desktop) => fetch(base+url, {
    headers:{'user-agent':agent,accept:'text/html'},
    signal:AbortSignal.timeout(10000)
  })
  try {
    for (let i=0; i<100; i++) {
      if (child.exitCode !== null) throw Error('Next terminated during startup')
      try {
        const res = await request('/zh')
        await res.text()
        break
      } catch {
        await sleep(200)
      }
    }
    for (const locale of ['zh','en']) {
      for (const [key,slug] of Object.entries(routes)) {
        const url = '/'+locale+(slug?'/'+slug:'')
        const res = await request(url)
        assert.equal(res.status,200,url)
        assert.match(res.headers.get('content-type')||'',/text\/html/,url)
        const html = await res.text()
        assert.ok(html.includes('href="https://sycszy.icu'+url+'"'),url)
        assert.ok(html.includes('/team-web/site-') && html.includes('粤ICP备2026098454号'),url)
        assert.ok(html.includes('src="/team-assets/oocystis-mark.webp"'),url)
        if(key==='feeds'){
          for(const k of ['copepods','rotifers','cladocerans']){
            assert.ok(html.includes('href="/'+locale+'/resources/'+k+'" data-open="'+k+'"'),k)
          }
        }
        if(key==='rotifers'||key==='cladocerans'){
          const frame=html.match(/<iframe class="candidateFrame" src="([^"]+)"/)[1]
          assert.ok(frame.startsWith('/team-web/'+key+'-') && frame.endsWith('/index.html?lang='+locale),frame)
          const catalog=await request(frame)
          assert.equal(catalog.status,200,frame)
          assert.match(catalog.headers.get('content-type')||'',/text\/html/,frame)
          const page=await catalog.text()
          assert.ok(page.includes('id="count"') && page.includes('id="dialog"'),frame)
          const folder=frame.slice(0,frame.lastIndexOf('/')+1)
          const data=await request(folder+'db.json')
          assert.equal(data.status,200,folder)
          const {db}=await data.json()
          assert.equal(db.length,key==='rotifers'?2047:775)
          const app=await request(folder+'app.js')
          assert.equal(app.status,200,folder)
          assert.ok((await app.text()).trim().length>0,folder)
          const id='p'+db.find(r=>r.img).img
          for(const dir of ['images','originals']){
            const photo=await request(folder+dir+'/'+id+'.webp')
            assert.equal(photo.status,200,dir)
            assert.equal(Buffer.from(await photo.arrayBuffer()).toString('ascii',8,12),'WEBP')
          }
        }
        if(key==='copepods'||key==='uncultured'){
          const frame=html.match(/<iframe class="candidateFrame" src="([^"]+)"/)[1]
          const base=frame.slice(0,frame.lastIndexOf('/')+1)
          const files=key==='copepods'?['index.html','app.js','db.bin','conditions.bin','geoData.bin','imageIndex.bin','lex.bin','images/w82263.webp','originals/w82263.webp']:['images/P1150.webp','originals/P1150.webp','images/R6cee8740.webp','originals/R6cee8740.png']
          assert.ok(frame.endsWith('?lang='+locale))
          for(const file of files) {
            const r=await request(base+file)
            assert.equal(r.status,200,file)
            const bytes=Buffer.from(await r.arrayBuffer())
            if(file.endsWith('.bin'))assert.equal(bytes.readUInt16BE(0),0x1f8b,file)
            if(file.endsWith('.webp'))assert.equal(bytes.toString('ascii',8,12),'WEBP')
            if(file.endsWith('.png'))assert.equal(bytes.readUInt32BE(0),0x89504e47)
          }
        }
        if(key==='uncultured'){
          const frame=html.match(/<iframe class="candidateFrame" src="([^"]+)"/)[1]
          assert.ok(frame.endsWith('?lang='+locale))
          const catalog=await request(frame)
          assert.equal(catalog.status,200)
          assert.ok((await catalog.text()).includes('id="scope"'))
          for(const file of ['app.js','payload.bin','gl1.bin','gl2.bin','gl3.bin','gl4.bin','loc11src.bin','vw11src.bin']){
            const r=await request(frame.slice(0,frame.lastIndexOf('/')+1)+file)
            assert.equal(r.status,200,file)
            const bytes=Buffer.from(await r.arrayBuffer())
            if(file.endsWith('.bin'))assert.equal(bytes.readUInt16BE(0),0x1f8b,file)
          }
        }
        if (key==='home') assert.match(html,/--img-oocystis/,url)
        assert.doesNotMatch(html, /href="[^"]*\/(?:zh|en)\/(?:news|outputs|about|contact|privacy)\b/,url)
        const phone = await request(url,mobile)
        assert.equal(phone.status,200,url)
        assert.ok(await phone.text() === html,'Different mobile content: '+url)
      }
      for (const [slug,target] of Object.entries({
        news:'team', 'news/old-entry':'team', outputs:'research',
        contact:'collaboration', privacy:'learning-privacy', about:'image-credits',
        algae:'resources/strains', 'algae/old-record':'resources/strains',
        'team/former':'team','live-feeds/old':'live-feeds',
        'tutorials/old':'tutorials','collaboration/past':'collaboration',
        'research/microalgae':'research/micro','research/algal-blooms':'research/blooms',
        'insights/old':'research','applications/old':'research','projects/old':'research'
      })) {
        const res = await request('/'+locale+'/'+slug)
        assert.ok(res.redirected,slug)
        assert.equal(new URL(res.url).pathname,'/'+locale+'/'+target,slug)
        assert.equal(res.status,200,slug)
        assert.ok((await res.text()).includes('/team-web/site-'),slug)
      }
    }
    const sitemap = await request('/sitemap.xml')
    assert.equal(sitemap.status,200)
    const xml = await sitemap.text()
    assert.equal((xml.match(/<loc>/g)||[]).length,2*Object.keys(routes).length)
    for (const locale of ['zh','en']) {
      for (const slug of Object.values(routes)) {
        assert.ok(xml.includes('<loc>https://sycszy.icu/'+locale+(slug?'/'+slug:'')+'</loc>'),slug)
      }
    }
    const mark = await request('/team-assets/oocystis-mark.webp')
    assert.equal(mark.status,200)
    assert.equal(Buffer.from(await mark.arrayBuffer()).toString('ascii',8,12),'WEBP')
    const photo = await request('/team-assets/oocystis.webp')
    assert.ok(photo.ok)
    assert.match(photo.headers.get('content-type')||'',/image\/webp/)
    assert.ok((await photo.arrayBuffer()).byteLength>0)
    console.log('Next.js routing passed for both languages, mobile, retired page redirects, sitemap and the Oocystis image.')
  } finally {
    child.kill('SIGTERM')
  }
}
if (process.env.CI || process.argv.includes('--run')) {
  verify().catch(error=>{console.error(error);process.exitCode=1})
}
