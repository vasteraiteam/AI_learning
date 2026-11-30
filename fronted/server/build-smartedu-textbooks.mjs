import { readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'

const root = process.argv[2] || 'tmp/textbook-sources'
const version = JSON.parse(readFileSync(`${root}/smartedu-version.json`,'utf8'))
const verifiedAt = '2026-11-27'
const gradeRanges = {
  '高中年级':['高一','高二','高三'], '高一年级':['高一'], '高二年级':['高二'],
  '七至九年级':['七年级','八年级','九年级'], '一至二年级':['一年级','二年级'],
  '三至四年级':['三年级','四年级'], '五至六年级':['五年级','六年级'],
}
const ordinaryGrades = ['一年级','二年级','三年级','四年级','五年级','六年级','七年级','八年级','九年级']
const rows = new Map(), skipped = {}, seenIds = new Set()
const skip = reason => {skipped[reason]=(skipped[reason]||0)+1}
for(const url of version.urls.split(',')) {
  const resources = JSON.parse(readFileSync(`${root}/${new URL(url).pathname.split('/').pop()}`,'utf8'))
  if(!Array.isArray(resources))throw new Error('Invalid source catalogue')
  for(const resource of resources) {
    if(seenIds.has(resource.id))throw new Error('Duplicate source ID')
    seenIds.add(resource.id)
    const tag = dim => resource.tag_list?.find(t=>t.tag_dimension_id===dim)?.tag_name || ''
    const stage=tag('zxxxd'),rawGrade=tag('zxxnj'),subject=tag('zxxxk'),series=tag('zxxbb'),volume=tag('zxxcc')
    const title=resource.title || resource.global_title?.['zh-CN'] || ''
    if(resource.status!=='ONLINE'){skip('not_online');continue}
    if(!['小学','初中','高中'].includes(stage) || /五[•·・四\s]*四学制/.test(title)){skip('other_school_system_or_special');continue}
    const applicableGrades=gradeRanges[rawGrade] || (ordinaryGrades.includes(rawGrade) ? [rawGrade] : [])
    if(!applicableGrades.length){skip('non_grade_or_teacher_material');continue}
    // Resource provider can be an aggregator. Require an explicitly named publisher.
    const publishers=(resource.provider_list || []).map(p=>p.name).filter(p=>/出版社/.test(p))
    if(!publishers.length || !title || !subject || !series || !volume){skip('missing_publisher_or_tags');continue}
    const publisher=[...new Set(publishers)].join(' / ')
    const revision=title.match(/(?:根据)?(20\d{2})年版课程标准修订/)
    const curriculumStandard=revision ? `${revision[1]}年课标修订` : ''
    const edition=curriculumStandard || '版次待核对'
    const grade=applicableGrades.length===1 ? applicableGrades[0] : rawGrade
    const key=JSON.stringify([subject,series,publisher,grade,volume,title,edition])
    const existing=rows.get(key)
    if(existing){existing.sourceResourceIds.push(resource.id);continue}
    rows.set(key,{
      id:`smartedu-${version.module_version}-${createHash('sha256').update(key).digest('hex').slice(0,20)}`,
      subject,title,publisher,series,grade,applicableGrades,stage,schoolSystem:stage==='高中'?'普通高中':'六三学制',
      volume,edition,curriculumStandard,isbn:'',country:'中国',
      source:'国家中小学智慧教育平台 · 电子教材目录',sourceUrl:url,sourceResourceIds:[resource.id],
      sourceModuleVersion:version.module_version,metadataUpdatedAt:resource.update_time,
      verified:true,verifiedScope:'catalog_metadata',verifiedAt,
    })
  }
}
const textbooks=[...rows.values()].sort((a,b)=>Number(Boolean(b.curriculumStandard))-Number(Boolean(a.curriculumStandard)) || a.subject.localeCompare(b.subject,'zh-CN') || a.series.localeCompare(b.series,'zh-CN'))
if(textbooks.length<1000)throw new Error('Source catalogue unexpectedly small')
writeFileSync('server/data/smartedu-textbooks.json',JSON.stringify({textbooks},null,2)+'\n')
const coverage={verifiedAt,moduleVersion:version.module_version,sourceUrls:version.urls.split(','),sourceRows:seenIds.size,imported:textbooks.length,series:[...new Set(textbooks.map(b=>b.series))].sort(),publishers:[...new Set(textbooks.map(b=>b.publisher))].sort(),grades:[...new Set(textbooks.flatMap(b=>b.applicableGrades))],explicitCurriculumRevision:textbooks.filter(b=>b.curriculumStandard).length,skipped,schoolUsageVerified:false,scope:'核对目录中的版本、提供方出版社、年级范围和册次；不证明武汉学校采用，不认定平台更新时间为版次，不下载教材正文。六三学制和普通高中；未纳入五四学制及特殊教育。'}
writeFileSync('server/data/smartedu-textbooks-coverage.json',JSON.stringify(coverage,null,2)+'\n')
console.log(JSON.stringify({imported:coverage.imported,series:coverage.series.length,publishers:coverage.publishers.length,explicitCurriculumRevision:coverage.explicitCurriculumRevision,skipped},null,2))
