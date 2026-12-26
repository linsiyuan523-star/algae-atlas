'use strict'

// Run after team-web/build.cjs, using the same four public catalogue paths.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const { gzipSync } = require('node:zlib')
const { test } = require('node:test')
const build = require('./research-build.cjs')

const out = path.resolve(__dirname, '../public/team-web')
const paths = Object.fromEntries(['uncultured', 'copepods', 'rotifers', 'cladocerans'].map(key => {
  const html = fs.readFileSync(path.join(out, 'zh', key + '.html'), 'utf8')
  return [key, html.match(/\/team-web\/[A-Za-z0-9_-]+\/index\.html/)[0]]
}))
const { labels, catalog } = vm.runInNewContext(
  fs.readFileSync(path.join(__dirname, 'resources.js'), 'utf8') + '\n;({labels, catalog})',
  { labels: {}, feedPaths: paths, routes: {}, litMarina: '', simPage() {} }
)

test('public index retains native IDs, evidence status, names and locations', t => {
  const rows = build(out, paths, catalog, labels)
  const byId = new Map(rows.map(x => [x.id, x]))
  assert.equal(byId.size, rows.length)
  const counts = {}
  for (const r of rows) {
    const key = r.id.split(':')[0]
    counts[key] = (counts[key] || 0) + 1
    assert.deepEqual(Object.keys(r), ['id', 'title', 'latin', 'group', 'region', 'aliases', 'summary', 'source'])
    assert.ok(r.title && r.source)
    for (const text of Object.values(r)) {
      assert.equal(typeof text, 'string')
      assert.doesNotMatch(text, /[ACGT]{25}|<\w|\[object Object\]|data:image/i)
    }
  }
  assert.deepEqual(counts, { strains: 4, uncultured: 8228, copepods: 15187, rotifers: 2047, cladocerans: 775 })
  assert.equal(byId.get('strains:gdou406').latin, 'Euchlorocystis marina')
  const candidate = byId.get('uncultured:V4C000202047')
  assert.equal(candidate.latin, 'Nannochloropsis')
  assert.equal(candidate.aliases, '18e060fbc5')
  assert.match(candidate.summary, /未据此定种.*比对参考 OP546058/)
  assert.match(candidate.region, /北部湾/)
  const pod = byId.get('copepods:355131')
  assert.equal(pod.title, '安氏伪镖水蚤')
  assert.match(pod.aliases, /Schmackeria dubia/)
  assert.match(pod.region, /广东省/)
  assert.match(pod.summary, /淡水.*半咸水.*海水/)
  assert.equal(byId.get('rotifers:134982').title, '褶皱臂尾轮虫')
  assert.equal(byId.get('cladocerans:148372').latin, 'Daphnia magna')
  assert.equal(byId.get('cladocerans:COL:M98KT').source, 'COL:M98KT')
  assert.ok(rows.some(x => x.title.endsWith('〔暂译〕')))
  const data = Buffer.from(JSON.stringify(rows))
  const compressed = gzipSync(data)
  t.diagnostic(rows.length + ' records, JSON bytes ' + data.length + ', gzip bytes ' + compressed.length)
  assert.ok(data.length < 12000000 && compressed.length < 2000000)

  const links = build.links(out, paths, catalog)
  const seen = new Set()
  const distribution = {}
  for (const { from, to, relation, source } of links) {
    assert.ok(byId.has(from) && byId.has(to))
    assert.ok(relation && relation.length <= 100 && source && source.length <= 500)
    assert.doesNotMatch(source + relation, /[<>]/)
    const key = [from, to, relation].join('|')
    assert.ok(!seen.has(key))
    seen.add(key)
    const group = from.split(':')[0]
    distribution[group] = (distribution[group] || 0) + 1
    if (group === 'uncultured') {
      assert.equal(byId.get(from).latin, byId.get(to).latin.split(' ')[0])
      assert.match(relation, /不能确认同种或同株/)
    } else {
      assert.equal(to, 'strains:chluse')
      assert.match(relation, /未确认同株/)
      assert.match(source, /https?:\/\//)
    }
  }
  assert.deepEqual(distribution, { uncultured: 10, copepods: 1, rotifers: 16, cladocerans: 24 })
})

test('shared DOI matching deduplicates evidence, skips weak clues and partial names', t => {
  const evidence = u => ({ u, f: 'Auxenochlorella', t: 'test' })
  const paper = evidence('https://doi.org/10.1234/test')
  const data = {
    uncultured: { arr: [{ id: 'a', tax: ['', 'Oocystis（弱）'] }] },
    copepods: [[]],
    rotifers: { db: [{ id: '1', e: [paper, paper] }, { id: '2', e: [evidence(paper.u + '2')] }] },
    cladocerans: { db: [{ id: '3', e: [evidence(paper.u.toUpperCase() + '?x=1'), paper] }] }
  }
  t.mock.method(fs, 'readFileSync', file => {
    const [key] = Object.keys(data).filter(k => file.includes(paths[k].split('/')[2]))
    const raw = JSON.stringify(data[key])
    return file.endsWith('.bin') ? gzipSync(raw) : Buffer.from(raw)
  })
  assert.deepEqual(build.links(out, paths, catalog), [{
    from: 'rotifers:1', to: 'cladocerans:3', relation: '原库引用同一篇文献', source: paper.u
  }])
  assert.throws(() => build.links(out, { ...paths, uncultured: '/team-web/../index.html' }, catalog), /Invalid catalogue/)
})
