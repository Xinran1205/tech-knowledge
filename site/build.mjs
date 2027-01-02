// 发布目录只接受审核过的前端和课程。不会遍历课堂笔记或复制仓库。
import assert from 'node:assert/strict'
import { lstatSync, mkdirSync, readFileSync, writeFileSync, mkdtempSync, renameSync, rmSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import MarkdownIt from 'markdown-it'

const root = import.meta.dirname
const final = join(root, 'dist')
const files = new Map()
const read = name => {
  const path = join(root,name)
  assert.ok(lstatSync(path).isFile(), name)
  return readFileSync(path,'utf8').replaceAll('\r\n','\n')
}
const write = (name,text) => files.set(name,text)
const revision = process.env.GITHUB_SHA || 'local'
assert.match(revision,/^(?:[0-9a-f]{40}|local)$/)
const md = new MarkdownIt({html:false, linkify:false})
const id = /^[a-z][a-z0-9-]*$/
const raw = name => read('content/'+name)
const catalog = JSON.parse(raw('catalog.json'))
function entry(row,keys) {
  assert.deepEqual(Object.keys(row).sort(),keys.sort(),row.id)
  assert.match(row.id,id)
  for (const key of keys) if(key!=='prerequisites') assert.ok(typeof row[key]==='string' && row[key].trim(),key)
}
const topics = new Set()
const known = new Set()
const links = []
for(const topic of catalog.topics) {
  entry(topic,['id','title','summary'])
  assert.ok(!topics.has(topic.id))
  topics.add(topic.id)
}
assert.ok(lstatSync(join(root,'content')).isDirectory())
md.renderer.rules.image = () => { throw Error('课程图片应使用经审核的本地图解') }
md.renderer.rules.link_open = (tokens,i) => {
  const href=tokens[i].attrGet('href')
  if(href.startsWith('#lesson/')) {
    links.push(href.slice(8).split('/')[0])
    return '<a href="'+md.utils.escapeHtml(href)+'">'
  }
  assert.equal(new URL(href).protocol,'https:')
  return '<a target="_blank" rel="noreferrer noopener" href="'+md.utils.escapeHtml(href)+'">'
}
const lessons = catalog.lessons.map(row=>{
  entry(row,['id','topic','title','lead','prerequisites','lab'])
  assert.match(row.lab,id)
  assert.ok(topics.has(row.topic) && !known.has(row.id),row.id)
  assert.ok(Array.isArray(row.prerequisites) && row.prerequisites.every(prev=>known.has(prev)),row.id+' 的前置课程须排在本课之前')
  known.add(row.id)
  const source = raw(row.id+'.md')
  const parts = source.split(/^<!--lab-->\s*$/m)
  assert.equal(parts.length,2,row.id+' 需一处独立实验入口')
  let count=0
  const text=[]
  const html = parts.map(part=>{
    const tokens=md.parse(part,{})
    for (const token of tokens) {
      if(token.type==='heading_open'){
        assert.ok(['h2','h3'].includes(token.tag),row.id)
        token.attrSet('id','section-'+(++count))
      }
      if(token.type==='inline') text.push(token.children.map(t=>t.content).join(''))
    }
    return md.renderer.render(tokens,md.options,{})
  }).join('<div data-lab></div>')
  assert.ok(count>0 && text.length>0,row.id)
  return {...row,html,text:text.join(' ')}
})
for(const target of links)assert.ok(known.has(target),target)
for(const key of topics)assert.ok(lessons.some(l=>l.topic===key),key)
for(const name of ['app.js','style.css','labs.js','labs.css']) write(name,read(name))
const home=read('index.html')
assert.ok(home.includes('</head>'))
write('index.html',home.replace('</head>','<meta name="site-revision" content="'+revision+'">\n</head>'))
write('data.js','window.COURSE = '+JSON.stringify({topics:catalog.topics,lessons}).replaceAll('<','\\u003c')+';\n')

// 旧书签带章节片段。仅前往固定站点，保留原查询参数和完整片段。
for (const [slug,title] of [['agent-engineering','从零设计一个企业级 AI Agent'],['agentflow','跟着一份报告学架构']]) {
  const url = 'https://xinran1205.github.io/AgentFlow-Academy/'+slug+'/'
  write(slug+'/index.html',`<!doctype html>
<html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>《${title}》已迁至 AgentFlow Academy</title>
<p>教材已迁移。<a href="${url}">进入《${title}》</a></p>
<script>const a=document.querySelector('a');a.search=location.search;a.hash=location.hash;location.replace(a.href)</script></html>`)
}
const temp = mkdtempSync(join(root, '.preview-'))
try {
  for (const [name,body] of files) {
    if (name.includes('/')) mkdirSync(join(temp,name.split('/')[0]))
    writeFileSync(join(temp,name),body,{flag:'wx'})
  }
  if(existsSync(final)){
    assert.ok(lstatSync(final).isDirectory())
    rmSync(final,{recursive:true})
  }
  renameSync(temp,final)
} finally {
  rmSync(temp,{recursive:true,force:true})
}
console.log('技术课程',topics.size,'个领域',lessons.length,'篇，构建版本',revision)
