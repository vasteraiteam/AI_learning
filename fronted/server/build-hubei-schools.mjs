import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { createHash } from 'node:crypto'

// Rebuild from the explicitly downloaded source snapshots; never crawl at startup.
const root = process.argv[2] || 'tmp/hubei-schools'
const read = name => readFileSync(`${root}/${name}`, 'utf8')
const collectedAt = '2026-11-27'
const sources = [
  ['primary', '2776215', '小学'], ['junior', '2776216', '初中'], ['senior', '2776219', '高中'],
].map(([key, page, stage]) => ({key, stage, url:`https://jyj.wuhan.gov.cn/zfxxgk/fdzdgknr/qtzdgknr/gjgljy/202606/t20260611_${page}.shtml`}))
const plain = html => html.replace(/<[^>]*>/g, '').replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&nbsp;|&#160;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim()
const schools = new Map()
for (const source of sources) {
  let district = ''
  let count = 0
  for (const row of read(`wuhan-${source.key}.html`).matchAll(/<tr\b[^>]*>[\s\S]*?<\/tr>/gi)) {
    const cells = [...row[0].matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map(m => plain(m[1]))
    if (cells.length < 6) continue
    if (/^\d+[、．.]/.test(cells[1])) { district = cells[1].replace(/^\d+[、．.]\s*/, ''); continue }
    if (!/^\d{10}$/.test(cells[0])) continue
    if (!district || !cells[1]) throw new Error(`Missing district/name: ${cells}`)
    const id = `hubei-wh-2025-${cells[0]}`
    const existing = schools.get(id)
    if (existing && (existing.school !== cells[1] || existing.district !== district)) throw new Error(`Conflicting school code: ${id}`)
    schools.set(id, existing ? {...existing, stages:[...new Set([...existing.stages, source.stage])], sourceUrls:[...new Set([...existing.sourceUrls, source.url])]} : {
      id, country:'中国', province:'湖北省', city:'武汉市', district, school:cells[1], schoolCode:cells[0],
      stages:[source.stage], source:'武汉市教育局 · 2025年分校一览表', sourceUrls:[source.url],
      sourceYear:2025, verified:true, verifiedAt:collectedAt, collectedAt,
    })
    count++
  }
  if (count < 50) throw new Error(`Unexpectedly small official table: ${source.key} (${count})`)
  source.rows = count
}
const officialNames = new Set([...schools.values()].map(s => s.city+'|'+s.school.replace(/[\s（）()]/g,'')))
let excluded = 0
const communityUrl = 'https://github.com/ZsTs119/china-university-database/blob/main/public/中小学.json'
const candidates = JSON.parse(read('community-schools.json')).filter(s => s.province === '湖北省')
for (const row of candidates) {
  const name = row.name.trim()
  // Keep only school-name/location facts. No contacts, coordinates or copied descriptions.
  if (!/(小学|中学|学校|初中|高中|附小|附中|[一二三四五六七八九十]中)/.test(name) || /幼儿|培训|驾校|大学\(|大学（|职业|技工|工业学校|专修|成人/.test(name)) { excluded++; continue }
  let city = row.city === '黄冈市开发区' ? '黄冈市' : row.city
  let district = row.area === '监利县' ? '监利市' : row.area
  if (['仙桃市','潜江市','天门市','神农架林区'].includes(city)) { district = city; city = '省直辖县级行政区划' }
  if (!district) { excluded++; continue }
  if (officialNames.has(city+'|'+name.replace(/[\s（）()]/g,''))) continue
  const key = [city,district,name].join('|')
  const id = 'hubei-public-'+createHash('sha256').update(key).digest('hex').slice(0,20)
  if (schools.has(id)) continue
  schools.set(id, {id,country:'中国',province:'湖北省',city,district,school:name,
    source:'公开学校目录 · 待核对',sourceUrls:[communityUrl],stages:[],verified:false,verifiedAt:'未核实',collectedAt})
}
const list = [...schools.values()].sort((a,b)=>[a.city,a.district,a.school].join().localeCompare([b.city,b.district,b.school].join(),'zh-CN'))
const counts = {}
for (const s of list) {
  const area = s.city === '省直辖县级行政区划' ? s.district : s.city
  counts[area] ??= {total:0,official:0,unverified:0,districts:[]}
  counts[area].total++; counts[area][s.verified ? 'official' : 'unverified']++
  if (!counts[area].districts.includes(s.district)) counts[area].districts.push(s.district)
}
mkdirSync('server/data',{recursive:true})
writeFileSync('server/data/hubei-schools.json',JSON.stringify({schools:list},null,2)+'\n')
const coverage = {collectedAt,complete:false,scope:'普通中小学；武汉官方2025年小学、初中、高中名录，其他条目为未核实公开目录。未保证覆盖全部学校、校区或学段。',total:list.length,official:list.filter(s=>s.verified).length,unverified:list.filter(s=>!s.verified).length,excluded,sources,communityUrl,cities:counts}
writeFileSync('server/data/hubei-schools-coverage.json',JSON.stringify(coverage,null,2)+'\n')
console.log(JSON.stringify(coverage,null,2))
