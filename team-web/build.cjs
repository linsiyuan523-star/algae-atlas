// Build the bilingual pages before Next indexes public assets.
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const { createHash } = require('node:crypto')
const assert = require('node:assert/strict')
const routes = require('./routes.json')
const read = file => fs.readFileSync(path.join(__dirname, file), 'utf8')
const out = path.join(__dirname, '../public/team-web')
const assets = path.join(__dirname, '../public/team-assets')
const cataloguePath = require('../catalog/build.cjs')(out)
const copepodPath = require('../copepods/build.cjs')(out)
const plankton = require('../zooplankton/build.cjs')(out)
const feedPaths = {copepods:copepodPath,rotifers:plankton.rotifers,cladocerans:plankton.cladocerans}
for (const [key,src] of Object.entries(feedPaths)) {
  assert.match(src,new RegExp('^/team-web/'+key+'-[a-zA-Z0-9]+/index[.]html$'))
  assert.ok(fs.existsSync(path.join(__dirname,'../public',src)),src)
}
const files = fs.readdirSync(assets).filter(f => f.endsWith('.webp')).sort()
const imageVars = files.map(f => `--img-${f.slice(0,-5)}:url("/team-assets/${f}");`).join('\n')
const styles = ['ui', 'inner', 'lab', 'resources', 'sim', 'update', 'training', 'editions', 'research']
const css = ':root{\n' + imageVars + '\n}\n' + styles.map(f => read(f+'.css')).join('\n')
const combine = prefix => JSON.stringify(Object.assign({},
  ...['basic','optics','field'].map(k => JSON.parse(read(prefix+k+'.json')))))
const source = [
  '"use strict";',
  'const pagePaths='+JSON.stringify(routes)+';',
  "const linkPath=(key,locale=choose('zh','en'))=>'/'+locale+(pagePaths[key]?'/'+pagePaths[key]:'');",
  'const cataloguePath='+JSON.stringify(cataloguePath)+';',
  'const feedPaths='+JSON.stringify(feedPaths)+';',
  read('site.js'),
  'const lab='+read('lab-more.json')+';',
  read('instruments.js'), read('additions.js'),
  'const moreQ='+combine('q')+',moreRefs='+combine('r')+';',
  'const summaryDB='+read('aggregate.json')+';',
  ...['record','pages','study','walk','run','trainer','areas','ocean','sim','resources','explore','bench','toolbox','editions','research'].map(k => read(k+'.js'))
].join('\n')
const js = source + '\n' + read('events.js')
new vm.Script(js)
const ctx = vm.createContext({})
vm.runInContext(source, ctx)
const evaluate = expr => vm.runInContext(expr, ctx)
const pages = Array.from(evaluate('[...Object.keys(labels), ...Object.keys(research), ...labKeys]'))
assert.deepEqual(pages.sort(),Object.keys(routes).sort())
assert.equal(new Set(Object.values(routes)).size, pages.length)
assert.equal(evaluate('labKeys.length'),12)
assert.ok(evaluate('labKeys.every(k=>bank[k].length===10)'))
for (const key of evaluate('Object.keys(media)')) assert.ok(files.includes(key+'.webp'),key)
fs.mkdirSync(out, { recursive: true })
function bundle(text, ext) {
  const file = 'site-'+createHash('sha256').update(text).digest('hex').slice(0,12)+'.'+ext
  fs.writeFileSync(path.join(out, file), text)
  return '/team-web/'+file
}
const researchBuild = require('./research-build.cjs')
const libraries = {uncultured:cataloguePath,...feedPaths}
const catalog = evaluate('catalog')
const records = researchBuild(out,libraries,catalog,evaluate('labels'))
const links = researchBuild.links(out,libraries,catalog)
const ids = new Set(records.map(r=>r.id))
assert.ok(links.every(x=>ids.has(x.from)&&ids.has(x.to)))
fs.writeFileSync(path.join(out,'research-index.json.gz'),require('node:zlib').gzipSync(
  JSON.stringify({schema:1,records,links}),{level:9}))
const pageText = {}
const cssURL = bundle(css, 'css')
const jsURL = bundle(js, 'js')
const iconURL = '/team-assets/oocystis-mark.webp'
for (const locale of ['zh','en']) {
  const zh = locale==='zh'
  const dir = path.join(out,locale)
  fs.mkdirSync(dir, { recursive:true })
  const summary = zh ? '广东海洋大学藻类团队，微藻与大型海藻研究、生物饵料、近岸藻华、团队藻种资源库与交互式实验学习。'
    : 'Algae Research Team at Guangdong Ocean University. Explore microalgae, seaweeds, live feeds, coastal blooms, strain resources and interactive lab lessons.'
  for (const key of pages) {
    evaluate(`lang=${zh?0:1};page=${JSON.stringify(key)}`)
    const html = evaluate('render()')
    const body = html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/)?.[1]
    assert.ok(body,key)
    pageText[locale+'/'+key] = body.replace(/<[^>]+>/g,' ').replace(/&(?:nbsp|amp|lt|gt|quot|#39);/g,
      e=>({'&nbsp;':' ','&amp;':'&','&lt;':'<','&gt;':'>','&quot;':'"','&#39;':"'"}[e])).replace(/\s+/g,' ').trim()
    const title = evaluate("safe((page==='home'?'':nameOf(page)+' · ')+actualName())")
    const url = lang => 'https://sycszy.icu/'+lang+(routes[key]?'/'+routes[key]:'')
    assert.equal((html.match(/<h1[ >]/g)||[]).length,1,key)
    assert.ok(html.includes('粤ICP备2026098454号'),key)
    assert.doesNotMatch(html,/undefined|NaN|审阅稿|原站提供|noindex/)
    assert.equal((html.match(/src="\/team-assets\/oocystis-mark.webp"/g)||[]).length,2,key)
    assert.equal(html.includes('<iframe class="candidateFrame"'),key==='uncultured'||Object.hasOwn(feedPaths,key),key)
    if(key==='feeds'){
      const targets=Array.from(html.matchAll(/<a href="([^"]+)" data-open="[^"]+" class="btn dark"/g),m=>m[1])
      assert.deepEqual(targets,Object.keys(feedPaths).map(k=>'/'+locale+'/'+routes[k]))
    }
    if(Object.hasOwn(feedPaths,key)){
      assert.ok(html.includes(feedPaths[key]+'?lang='+locale))
      assert.ok(html.includes('data-open="feeds" aria-current="page"'))
    }
    if (key==='home') assert.match(html,/--img-oocystis/)
    for (const [,dest] of html.matchAll(/data-open="([^"]+)"/g)) {
      assert.ok(dest==='find'||Object.hasOwn(routes,dest),dest)
    }
    fs.writeFileSync(path.join(dir,key+'.html'),`<!doctype html>
<html lang="${zh?'zh-CN':'en'}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=1100">
<meta name="theme-color" content="#06271f">
<title>${title}</title>
<meta name="description" content="${key==='home'?'':title+' · '}${summary}">
<meta property="og:title" content="${title}">
<meta property="og:image" content="https://sycszy.icu/team-assets/hero.webp">
<link rel="canonical" href="${url(locale)}">
<link rel="alternate" hreflang="zh-CN" href="${url('zh')}">
<link rel="alternate" hreflang="en" href="${url('en')}">
<link rel="alternate" hreflang="x-default" href="${url('zh')}">
<link rel="icon" href="${iconURL}">
${key==='home'?'<link rel="preload" as="image" href="/team-assets/hero.webp">':''}
<link rel="stylesheet" href="${cssURL}">
<script defer src="${jsURL}"></script>
</head>
<body>
<div id="site">${html}</div>
<dialog id="modal" aria-labelledby="modalTitle"></dialog>
</body></html>
`)
  }
}
fs.writeFileSync(path.join(out,'search-pages.json'),JSON.stringify(pageText))
console.log('Built research index:', records.length, 'records,',links.length,'links')
console.log('Validated and built', 2*pages.length, 'bilingual pages, 12 lessons and 120 questions.')
