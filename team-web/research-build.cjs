'use strict'

// Only read the public payloads already built for this release. No draft files,
// raw sequences, sample tables, photos or HTML enter the common index.
const fs = require('node:fs')
const path = require('node:path')
const { gunzipSync } = require('node:zlib')

function reader(out, paths) {
  return function read(key, file) {
    const dir = /^\/team-web\/([a-zA-Z0-9_-]+)\/index\.html$/.exec(paths[key])?.[1]
    if (!dir) throw new Error('Invalid catalogue path for ' + key)
    const data = fs.readFileSync(path.join(out, dir, file))
    return JSON.parse(file.endsWith('.bin') ? gunzipSync(data) : data)
  }
}

const clean = text => String(text ?? '').replace(/\s+/g, ' ').trim()
const join = (parts, sep = ' · ') => [...new Set(parts.map(clean).filter(Boolean))].join(sep)
const aliases = (names, title, latin) => join(names.filter(x => x !== title && x !== latin), ' / ')
const sourceFor = id => /^\d+$/.test(id) ? 'WoRMS · AphiaID ' + id : String(id)

function strainRecords(catalog, labels) {
  return Object.entries(catalog).map(([key, x]) => {
    const title = labels[key][0], latin = x.latin
    return {
      id: 'strains:' + key, title, latin,
      group: join([['绿藻', '硅藻'][x.group], ['保存记载', '供样记载', '研究使用'][x.kind]]),
      region: x.place[0], aliases: aliases([x.id, labels[key][1]], title, latin),
      summary: x.desc[0], source: x.ref[0]
    }
  })
}

function candidates({ arr, rules, issues11 }) {
  return arr.map(x => {
    const [clade, clue, hierarchy, dataset] = x.tax
    const sites = Object.keys(x.r)
    const regions = Object.entries(x.w).flatMap(([area, values]) => [area, ...String(values[1] || '').split('|')])
    // Presence in a sample does not identify a species or a preserved strain.
    return {
      id: 'uncultured:' + x.id, title: '候选序列型 ' + x.id, latin: clean(clue),
      group: join([...x.ranks, clade]),
      region: join([...sites.map(s => rules[s]?.[0]), ...sites, ...(x.up11 || []), ...regions, ...(x.ad12 || [])]),
      // x.ac belongs to the comparison material, not to this candidate.
      aliases: clean(x.a),
      summary: join([x.st, issues11[x.id] ? '分类待核，未据此定种' : '分类线索，未据此定种', hierarchy,
        ...sites.map(s => rules[s]?.[1]), x.ac ? '比对参考 ' + x.ac : '']),
      source: join(['18S V4', dataset])
    }
  })
}

function copepods(read) {
  const [rows] = read('copepods', 'db.bin')
  const lex = read('copepods', 'lex.bin')
  const [places, , observations] = read('copepods', 'geoData.bin')
  const rankName = rank => lex[rank]?.[3]?.find(([, kind]) => kind === '名录' || kind === '文献')?.[0]
  return rows.map(([id, latin, auth, order, family, genus, bits, , synonyms, zh]) => {
    const title = zh[0]?.[0] || latin
    const habitats = ['淡水', '半咸水', '海水', '陆生'].filter((_, i) => bits & (1 << i))
    const region = []
    // A Chinese-name match or a second-hand citation is not a primary locality.
    for (const [type, pos] of observations[id] || []) {
      if (type === 'S' || type === 'C') continue
      const [area, country, province, city, site, ocean, sea] = places[pos]
      region.push(province, city, country === '中国' ? site : '', country, sea, ocean, area)
    }
    return {
      id: 'copepods:' + id, title, latin,
      group: join([order, family, genus].flatMap(r => [rankName(r), r])),
      region: join(region),
      aliases: aliases([...zh.map(z => z[0]), ...synonyms.map(a => a[1])], title, latin),
      summary: join([auth, ...habitats]), source: sourceFor(id)
    }
  })
}

function plankton(key, { db, hi, regions }) {
  return db.map(x => {
    const names = x.z.map(([name, source]) => /暂译/.test(source) ? name + '〔暂译〕' : name)
    const title = names[0] || x.n
    const region = [
      ...x.d.flatMap(([province, site]) => [province, site]),
      ...(x.extra || []).flatMap(row => row.slice(0, 3)),
      ...x.gb.flatMap(([code]) => regions[code] || [])
    ]
    return {
      id: key + ':' + x.id, title, latin: x.n,
      group: join([x.c, x.o, x.f, x.g].flatMap(r => [hi[r]?.[0], r])),
      region: join(region),
      aliases: aliases([...names, ...x.s], title, x.n),
      summary: join([x.a, ...x.h]), source: sourceFor(x.id)
    }
  })
}

module.exports = function researchBuild(out, paths, catalog, labels) {
  const read = reader(out, paths)
  const records = [
    ...strainRecords(catalog, labels),
    ...candidates(read('uncultured', 'payload.bin')),
    ...copepods(read),
    ...plankton('rotifers', read('rotifers', 'db.json')),
    ...plankton('cladocerans', read('cladocerans', 'db.json'))
  ]
  const ids = new Set()
  for (const record of records) {
    const { id, title } = record
    if (!/^[a-z]+:[A-Za-z0-9:-]+$/.test(id) || /:(?:undefined|null)$/.test(id) || ids.has(id) || !title)
      throw new Error('Invalid or duplicate catalogue record ' + id)
    ids.add(id)
    for (const key of Object.keys(record)) record[key] = clean(record[key])
  }
  return records
}

// Restrict relationships to explicit, reproducible matches in the published
// fields. References support a match, never an inference of species identity.
module.exports.links = function links(out, paths, catalog) {
  const read = reader(out, paths)
  const links = new Map(), papers = new Map()
  function add(from, to, relation, source) {
    const key = [from, to, relation].join('|')
    if (!links.has(key)) links.set(key, { from, to, relation, source: clean(source).slice(0, 500) })
  }
  for (const x of read('uncultured', 'payload.bin').arr) {
    const clue = clean(x.tax[1])
    if (!/^[A-Z][a-z]+$/.test(clue)) continue
    for (const [key, strain] of Object.entries(catalog)) {
      if (clue === strain.latin.split(/\s+/)[0])
        add('uncultured:' + x.id, 'strains:' + key, '属名线索相同，不能确认同种或同株',
          join(['18S V4', x.id, x.tax[3], clue, strain.latin]))
    }
  }

  function study(key, id, feed, title, url) {
    const from = key + ':' + id
    if (catalog.chluse && /小球藻|\bChlorella\b/i.test(feed) && (title || url))
      add(from, 'strains:chluse', '原库资料提及小球藻，未确认同株', join([from, title, url]))
    const doi = clean(url).match(/^https?:\/\/[^/]+\/(?:doi\/(?:full\/)?|article\/)?(10\.\d{4,9}\/[^?#\s]+)(?:[?#].*)?$/i)?.[1]?.toLowerCase()
    if (!doi) return
    if (!papers.has(doi)) papers.set(doi, new Set())
    const refs = papers.get(doi)
    for (const to of refs) {
      if (!to.startsWith(key + ':')) add(to, from, '原库引用同一篇文献', 'https://doi.org/' + doi)
    }
    refs.add(from)
  }
  for (const row of read('copepods', 'db.bin')[0])
    for (const e of row[10]) study('copepods', row[0], e[3], e[4], e[5])
  for (const key of ['rotifers', 'cladocerans'])
    for (const x of read(key, 'db.json').db)
      for (const e of x.e) study(key, x.id, e.f, e.t, e.u)
  return [...links.values()]
}
