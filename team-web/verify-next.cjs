// Exercise the real Next router in CI, including the mobile fall-through.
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
        if (key==='home') assert.match(html,/--img-oocystis/,url)
        if (['home','learning','team','collab','overview','feeds'].includes(key)) {
          const phone = await request(url,mobile)
          assert.equal(phone.status,200,url)
          const legacy = await phone.text()
          assert.ok(legacy.includes('粤ICP备2026098454号') && !legacy.includes('/team-web/site-'),url)
        }
      }
      for (const slug of ['news','outputs','contact','privacy']) {
        const res = await request('/'+locale+'/'+slug)
        assert.equal(res.status,200,slug)
        await res.text()
      }
    }
    const photo = await request('/team-assets/oocystis.webp')
    assert.ok(photo.ok)
    assert.match(photo.headers.get('content-type')||'',/image\/webp/)
    assert.ok((await photo.arrayBuffer()).byteLength>0)
    console.log('Next.js routing passed for both languages, mobile, legacy pages and the Oocystis image.')
  } finally {
    child.kill('SIGTERM')
  }
}
if (process.env.CI || process.argv.includes('--run')) {
  verify().catch(error=>{console.error(error);process.exitCode=1})
}
