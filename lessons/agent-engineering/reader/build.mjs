// 复用架构课的排版依赖、样式和模板。两本书分别构建，不读取对方的书稿或发布配置。
import { readFileSync, readdirSync, writeFileSync, renameSync, rmSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { createRequire } from 'node:module'
import { openBrowser, dependency } from '../../agentflow/reader/environment.mjs'
import { verify } from './verify.mjs'

const root = resolve(import.meta.dirname, '..')
const read = path => readFileSync(join(root, path),'utf8').replaceAll('\r\n','\n')
const shared = file => read('../agentflow/reader/' + file)
const MarkdownIt = createRequire(import.meta.url)(dependency('markdown-it'))
const md = new MarkdownIt({ html:false, linkify:false })
const esc = md.utils.escapeHtml
const diagrams = [], links = [], pages = []
const catalog = [
  ['README.md','全书导读','从哪里开始'],
  ['ROUTE.md','学习路线','从哪里开始'],
  ['01-task.md','怎样验收一份报告','先做一次调查'],
  ['02-evidence.md','谁能读哪些原件','先做一次调查'],
  ['03-dependencies.md','追到实际依赖','沿订单查证据'],
  ['04-calls.md','走过调用分支','沿订单查证据'],
  ['05-versions.md','对齐版本与条件','沿订单查证据'],
  ['LAB.md','在本机复查一笔订单','沿订单查证据'],
  ['06-planning.md','规划与上下文','让调查继续下去'],
  ['07-recovery.md','图执行与恢复 · 预习','让调查继续下去'],
  ['REVIEW.md','独立评审与练习纸','换个业务再设计'],
  ['AUTHORING.md','编写与验证','备课参考']
]
const files = readdirSync(root).filter(name => name.endsWith('.md') && name !== 'AGENTS.md').sort()
if (catalog.map(([file]) => file).sort().join() !== files.join()) throw Error('书稿与目录不一致')
const labs = {
  '01-task.md': ['nine-questions','九问有九行就能签收吗'],
  '05-versions.md': ['commands','换一个读取器，换不换回归建议'],
  '06-planning.md': ['replan','只剩一次机会，查哪个版本'],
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
  return '<figure><figcaption>' + esc(title) + '<button type="button">放大查看</button></figcaption><!--' + id + '--></figure>'
}
for (const [file,short,group] of catalog) {
  const raw = read(file).trim()
  const titles = md.parse(raw,{}).filter(t => t.type === 'heading_open' && t.tag === 'h1')
  const title = /^# (.+)$/m.exec(raw)?.[1]
  if (!title || titles.length !== 1 || /[ \t]+$/m.test(raw)) throw Error(file + ' 标题或行尾有误')
  let anchor = '', folded = false, folds = 0, sections = 0
  const headings = []
  const parts = raw.split(/(^<a id="[a-z][a-z0-9-]*"><\/a>$|^#{2,3} .+$|^<details>\n<summary>.+?<\/summary>$|^<\/details>$)/gm)
  const html = parts.map(part => {
    if (!part.trim()) return ''
    const heading = /^(#{2,3}) (.+)$/.exec(part)
    if (heading) {
      const tag = 'h' + heading[1].length
      // 二级标题的旧书签不随新增的小节改变。
      if (tag === 'h2') sections++
      const id = anchor || (tag === 'h2' ? 's'+sections : 'sub'+headings.length)
      if (folded || headings.includes(id)) throw Error(file + ' 标题位置或锚点重复 ' + id)
      headings.push(id)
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
  if (anchor || folded || !headings.length || (file.match(/^\d/) && !folds)) throw Error(file + ' 缺小节、习题或标记未闭合')
  const lab = labs[file]
  if (lab && !headings.includes(lab[0])) throw Error(file + ' 找不到练习落点 ' + lab[0])
  pages.push({file,short,group,title,html,headings,folds,lab})
}
for (const [from,name,id] of links) {
  const target = pages.find(p => p.file === name)
  if (!target || (id && !target.headings.includes(id))) throw Error(from + ' 无法回读 ' + name + '#' + id)
}

async function render(tab) {
  await tab.route('**/*', route => route.abort())
  await tab.addScriptTag({path:dependency('mermaid/dist/mermaid.min.js')})
  await tab.evaluate(() => window.mermaid.initialize({
    startOnLoad:false, securityLevel:'strict', theme:'base', htmlLabels:false,
    fontFamily:'Microsoft YaHei, sans-serif',
    themeVariables:{primaryColor:'#eff5fb',primaryTextColor:'#132942',primaryBorderColor:'#7898b9',
      edgeLabelBackground:'#fff',lineColor:'#52697e',actorBkg:'#eff5fb',actorBorder:'#7898b9',
      actorTextColor:'#132942',signalTextColor:'#132942',noteBkgColor:'#eef9f7',noteTextColor:'#105448'},
    flowchart:{padding:12,nodeSpacing:27,rankSpacing:38,wrappingWidth:168},
    sequence:{actorMargin:36,width:120,mirrorActors:false}
  }))
  for (const diagram of diagrams) {
    const svg = await tab.evaluate(async ({id,source}) => {
      const rendered = await window.mermaid.render(id,source)
      document.body.innerHTML = rendered.svg
      await document.fonts.ready
      const graph = document.querySelector('svg')
      const { width, height } = graph.viewBox.baseVal
      if (!width || !height || !graph.querySelector('title') || !graph.querySelector('desc') ||
          graph.querySelector('script,.error-icon')) throw Error(id + ' 图无效')
      const bounds = graph.getBoundingClientRect()
      for (const line of graph.querySelectorAll('text,foreignObject')) {
        const box = line.getBoundingClientRect()
        if (box.width && (box.left < bounds.left-2 || box.top < bounds.top-2 ||
            box.right > bounds.right+2 || box.bottom > bounds.bottom+2)) throw Error(id + ' 图形文字越界 ' + line.textContent)
      }
      return graph.outerHTML
    }, diagram)
    const page = pages.find(p => p.file === diagram.file)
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
    get('#cover').remove()
    get('#trace-picker').remove()
    get('#connections').remove()
    get('#figure-info').remove()
    return '<!doctype html>\n' + doc.documentElement.outerHTML
  },{source:shared('template.html'),title:pages[0].title})
}

const browser = await openBrowser()
const preview = join(root,'preview-' + process.pid + '.html')
try {
  const tab = await browser.newPage()
  await render(tab)
  const html = (await template(tab))
    .replace('<!--REVISION-->','')
    .replace('/*STYLE*/', () => shared('book.css') + '\n' + read('reader/course.css'))
    .replace('/*DATA*/', () => JSON.stringify(pages).replaceAll('<','\\u003c'))
    .replace('/*SCRIPT*/', () => read('reader/labs.js') + '\n' + read('reader/course.js'))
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
