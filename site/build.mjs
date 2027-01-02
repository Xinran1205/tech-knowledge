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
md.renderer.rules.table_open = () => '<div class="scroll" tabindex="0" role="region" aria-label="数据表，可横向滚动"><table>'
md.renderer.rules.table_close = () => '</table></div>'
assert.ok(lstatSync(join(root,'content')).isDirectory())
const figures = new Map()
for (const block of read('figures.html').trim().split(/\n\n+/)) {
  const key = block.match(/^<figure id="([a-z-]+)">/)?.[1]
  assert.ok(key && !figures.has(key), '图名缺失或重复')
  figures.set(key,block)
}

// 只编译明确选定的公开课。图解按位置插入，目录直接取正文锚点和标题。
const source = read('content/c01.md')
const title = source.match(/^# ([^\n]+)\n/)?.[1]
assert.ok(title)
const toc = new Map()
const escape = md.utils.escapeHtml
const article = source.split(/(^<a name="[a-z-]+"><\/a>\n## [^\n]+$|^<!--[a-z-]+-->$)/m).map(part=>{
  const section = part.match(/^<a name="([a-z-]+)"><\/a>\n## (.+)$/)
  if (section) {
    const [,anchor,heading] = section
    assert.ok(!toc.has(anchor),anchor)
    toc.set(anchor,heading)
    return '<h2 id="'+anchor+'">'+escape(heading)+'</h2>'
  }
  const figure = part.match(/^<!--([a-z-]+)-->$/)
  if (figure) {
    const html = figures.get(figure[1])
    assert.ok(html,figure[1])
    figures.delete(figure[1])
    return html
  }
  assert.doesNotMatch(part,/^## |^<a name=|^<!--/m,'请检查章节锚点和图解标记')
  return md.render(part)
}).join('\n')
assert.ok(toc.size && !figures.size)
const links = Array.from(toc,([id,label])=>'<a href="#'+id+'">'+escape(label)+'</a>').join('\n')
const fields = {revision,title:escape(title),article,toc:links}
const home = read('index.html').replace(/{{(\w+)}}/g, (_,key)=>{
  assert.ok(Object.hasOwn(fields,key))
  return fields[key]
})
write('index.html',home)
for (const name of ['app.js','style.css']) write(name,read(name))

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
console.log(title, toc.size, '节，构建版本',revision)
