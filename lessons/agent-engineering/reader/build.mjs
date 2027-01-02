// 复用架构课的排版依赖、样式和模板。两本书分别构建，不读取对方的书稿或发布配置。
import { readFileSync, readdirSync, writeFileSync, renameSync, rmSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { createRequire } from 'node:module'
import { openBrowser, dependency, stampRevision, prepareDiagrams, drawDiagram } from '../../agentflow/reader/environment.mjs'
import { catalog } from './catalog.mjs'
import { verify } from './verify.mjs'

const root = resolve(import.meta.dirname, '..')
const read = path => readFileSync(join(root, path),'utf8').replaceAll('\r\n','\n')
const shared = file => read('../agentflow/reader/' + file)
const MarkdownIt = createRequire(import.meta.url)(dependency('markdown-it'))
const md = new MarkdownIt({ html:false, linkify:false })
const esc = md.utils.escapeHtml
const diagrams = [], links = [], pages = []
const files = readdirSync(root).filter(name => name.endsWith('.md') && name !== 'AGENTS.md').sort()
if (catalog.map(([file]) => file).sort().join() !== files.join()) throw Error('书稿与目录不一致')
// 每个推演放在所列小节之前，回看题设会定位到刚读完的小节。
const labs = {
  'ATTENTION.md': ['projection','换问题和换时间，哪一组数会变'],
  'INFERENCE.md': ['prefill','固定同一个随机数，选中的词元会变吗'],
  '01-task.md': ['independent-review','九问有九行就能签收吗'],
  '05-versions.md': ['commands','换一个读取器，换不换回归建议'],
  '06-planning.md': ['replan','只剩一次机会，查哪个版本'],
  'RETRIEVAL.md': ['context','两段窗口，能装下规则和例外吗'],
  'DIRECT.md': ['feedback','怎样测出只剩一半的校验'],
  '07-recovery.md': ['checkpoint','恢复时会多花一次钱吗'],
  'REVIEW.md': ['proposal','先写自己的评审意见']
}
md.renderer.rules.link_open = (tokens, i, _, env) => {
  const href = tokens[i].attrGet('href')
  if (/^https:\/\//.test(href)) return '<a rel="noreferrer noopener" target="_blank" href="' + esc(href) + '">'
  const [name,id] = href.split('#')
  links.push([env.file,name || env.file,id])
  return '<a href="#' + esc(name || env.file) + (id ? '/' + esc(id) : '') + '">'
}
md.renderer.rules.image = () => { throw Error('离线书不加载外部图片') }
md.renderer.rules.table_open = () => '<div class="sheet" role="region" tabindex="0" aria-label="表格，可横向滚动"><table>'
md.renderer.rules.table_close = () => '</table></div>'
const fence = md.renderer.rules.fence
md.renderer.rules.fence = (tokens, i, options, env, self) => {
  if (tokens[i].info.trim() !== 'mermaid') return fence(tokens,i,options,env,self)
  const source = tokens[i].content
  const title = source.match(/^\s*accTitle:\s*(.+)$/m)?.[1]
  if (!title || !/^\s*accDescr:\s*.+/m.test(source)) throw Error(env.file + ' 图缺标题或描述')
  const id = 'chart' + diagrams.length
  diagrams.push({id,source,file:env.file})
  return '<figure><figcaption>' + esc(title) + '<button data-zoom="' + id + '" type="button">放大查看</button></figcaption><!--' + id + '--></figure>'
}
for (const [file,short,group] of catalog) {
  const raw = read(file).trim()
  const titles = md.parse(raw,{}).filter(t => t.type === 'heading_open' && t.tag === 'h1')
  const title = /^# (.+)$/m.exec(raw)?.[1]
  if (!title || titles.length !== 1 || /[ \t]+$/m.test(raw)) throw Error(file + ' 标题或行尾有误')
  let anchor = '', folded = false, folds = 0, sections = 0
  const contents = []
  const parts = raw.split(/(^<a id="[a-z][a-z0-9-]*"><\/a>$|^#{2,3} .+$|^<details>\n<summary>.+?<\/summary>$|^<\/details>$)/gm)
  const html = parts.map(part => {
    if (!part.trim()) return ''
    const heading = /^(#{2,3}) (.+)$/.exec(part)
    if (heading) {
      const tag = 'h' + heading[1].length
      // 二级标题的旧书签不随新增的小节改变。
      if (tag === 'h2') sections++
      const id = anchor || (tag === 'h2' ? 's'+sections : 'sub'+contents.length)
      if (folded || /^(start|lab|lab-title|figure-\d+)$/.test(id) || contents.some(item => item.id === id)) throw Error(file + ' 标题位置或锚点冲突 ' + id)
      contents.push({id, title:heading[2], sub:tag === 'h3'})
      anchor = ''
      return '<' + tag + ' id="' + id + '">' + esc(heading[2]) + '</' + tag + '>'
    }
    if (anchor) throw Error(file + ' 锚点应放在二、三级标题前')
    if (part.startsWith('<a id="')) { anchor = part.split('"')[1]; return '' }
    if (part.startsWith('<details>\n')) {
      if (folded) throw Error(file + ' 不嵌套折叠题')
      folded = true
      folds++
      return '<details><summary>' + esc(part.match(/<summary>(.+)<\/summary>/)[1]) + '</summary>'
    }
    if (part === '</details>') {
      if (!folded) throw Error(file + ' 缺题面')
      folded = false
      return part
    }
    if (/^\s*<(?:\/?(?:details|summary)\b|a id=)/m.test(part)) throw Error(file + ' 题面或锚点格式有误')
    return md.render(part.trim(), {file})
  }).join('\n')
  if (anchor || folded || !contents.length || (file.match(/^\d/) && !folds)) throw Error(file + ' 缺小节、习题或标记未闭合')
  const lab = labs[file]
  if (lab && !contents.some(item => item.id === lab[0])) throw Error(file + ' 找不到练习落点 ' + lab[0])
  pages.push({name:file, short, group, title, html, contents, folds, lab,
    order:/^\d/.test(file) ? Number(file.slice(0,2)) : 0, labs:lab ? [lab[1]] : [], figures:[]})
}
for (const [from,name,id] of links) {
  const target = pages.find(p => p.name === name)
  if (!target || (id && !target.contents.some(item => item.id === id))) throw Error(from + ' 无法回读 ' + name + '#' + id)
}

async function render(tab) {
  await prepareDiagrams(tab)
  for (const diagram of diagrams) {
    const page = pages.find(p => p.name === diagram.file)
    const {svg,labels} = await drawDiagram(tab, diagram)
    page.figures.push(labels)
    page.html = page.html.replace('<!--' + diagram.id + '-->', () => svg)
  }
}

async function template(tab) {
  // 仅取共享页面结构，书名、入口、封面、示例词由本课定义。
  return tab.evaluate(({source,title}) => {
    const doc = new DOMParser().parseFromString(source, 'text/html')
    const get = selector => doc.querySelector(selector)
    doc.title = title
    get('.brand span').textContent = 'Agent 工程课'
    get('footer').textContent = 'AgentFlow Cloud  ·  技术升级调查'
    get('#route').href = '#LAB.md'
    get('#route').textContent = '本机实验'
    get('#review').title = '打开独立评审练习纸'
    get('#finder input').placeholder = '用空格分词，如“版本 反证”…'
    doc.querySelectorAll('.suggestions button').forEach((el,i) => {
      el.textContent = ['调用 分支','证据 版本','检查点'][i]
    })
    get('#finder input').dataset.figures = '搜图名、说明或节点，如“审计 readReceipt”…'
    get('#finder input').dataset.labs = '输入题目，如“恢复”…'
    get('#cover').remove()
    return '<!doctype html>\n' + doc.documentElement.outerHTML
  },{source:shared('template.html'),title:pages[0].title})
}

const browser = await openBrowser()
const preview = join(root,'preview-' + process.pid + '.html')
try {
  const tab = await browser.newPage()
  await render(tab)
  const data = {pages:Object.fromEntries(pages.map(page => [page.name,page])),
    chapters:pages.map(page => page.name), agentCourse:true}
  const html = stampRevision(await template(tab))
    .replace('/*STYLE*/', () => shared('book.css') + '\n' + read('reader/course.css'))
    .replace('/*DATA*/', () => JSON.stringify(data).replaceAll('<','\\u003c'))
    .replace('/*SCRIPT*/', () => [
      read('reader/course.js'), read('reader/labs.js'), shared('finder.js'), shared('book.js')
    ].join('\n'))
  await tab.close()
  writeFileSync(preview,html,{flag:'wx'})
  try {
    await verify(browser,pathToFileURL(preview).href,pages,diagrams.length)
    renameSync(preview,join(root,'index.html'))
  } catch (error) {
    rmSync(preview,{force:true})
    throw error
  }
  console.log('离线阅读页通过检查',pages.length,'篇',diagrams.length,'张图',pages.reduce((s,p)=>s+p.folds,0),'道折叠题',Object.keys(labs).length,'处互动')
} finally {
  await browser.close()
}
