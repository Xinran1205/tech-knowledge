// Node 22.12+。构建时预排版，打开教材时无需 Node 或网络。
import { readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { createRequire } from 'node:module'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { verify } from './verify.mjs'
import { architecture, cases, chapters, dependency, openBrowser, pages as sources } from './environment.mjs'

const root = resolve(import.meta.dirname, '..')
const read = file => readFileSync(file, 'utf8').replaceAll('\r\n', '\n')
const local = file => read(join(import.meta.dirname, file))
const require = createRequire(import.meta.url)
const MarkdownIt = require(dependency('markdown-it'))
const engine = dependency('mermaid/dist/mermaid.min.js')
const md = new MarkdownIt({ html: false, linkify: false })
const escape = md.utils.escapeHtml
const diagrams = []
const pages = new Map()
for (const file of sources) {
  pages.set(file, { name: file, title: '', contents: [], figures: [], example: cases.indexOf(file) + 1, order: chapters.indexOf(file) + 1, architecture: architecture.indexOf(file) + 1 })
}

// 只开放案例使用的两种折叠标签。其余 Markdown 原始 HTML 仍按文本显示。
md.block.ruler.before('html_block', 'study-fold', (state, start, end, silent) => {
  const line = state.src.slice(state.bMarks[start], state.eMarks[start]).trim()
  const summary = /^<summary>(.+)<\/summary>$/.exec(line)
  if (!summary && !['<details>', '</details>'].includes(line)) return false
  if (silent) return true
  const token = state.push('html_block', '', 0)
  token.content = (summary ? '<summary>' + escape(summary[1]) + '</summary>' : line) + '\n'
  state.line = start + 1
  return true
}, { alt: ['paragraph'] })

// 仅识别紧挨二、三级标题的教材锚点。将标识交给标题，不接受任意 HTML。
md.block.ruler.before('study-fold', 'topic-anchor', (state, start, end, silent) => {
  const line = state.src.slice(state.bMarks[start], state.eMarks[start]).trim()
  const topic = /^<a id="(topic-[a-z0-9-]+)"><\/a>$/.exec(line)?.[1]
  if (!topic) return false
  if (silent) return true
  const token = state.push('html_block', '', 0)
  token.meta = { topic }
  state.line = start + 1
  return true
}, { alt: ['paragraph'] })
// 数据表在书稿预处理和真实阅读时共用同一层可滚动容器。
md.renderer.rules.table_open = () => '<div class="sheet" tabindex="0" role="region" aria-label="数据表，可横向滚动"><table>\n'
md.renderer.rules.table_close = () => '</table></div>\n'
const topicLinks = []
const fence = md.renderer.rules.fence
md.renderer.rules.fence = (tokens, i, options, env, renderer) => {
  const token = tokens[i]
  if (token.info.trim() !== 'mermaid') return fence(tokens, i, options, env, renderer)
  const id = 'fig-' + diagrams.length
  const label = token.content.match(/^[ \t]*accTitle:(.*)$/m)?.[1]?.trim()
  const desc = token.content.match(/^[ \t]*accDescr:(.*)$/m)?.[1]?.trim()
  const location = env.name + ':' + (token.map[0] + 1)
  if (!label || !desc) throw Error(location + ' 需要 accTitle 和 accDescr')
  diagrams.push({ id, label, desc, file: env.name, location, source: token.content })
  return '<figure id="' + id + '"><figcaption>' + escape(label) +
    '<button data-zoom="' + id + '" type="button">放大查看</button></figcaption><!--' + id +
    '--></figure>'
}

// 目录和分组只取自课程入口。章节文件名决定顺序，漏列、重复或乱序都要中止构建。
const groups = []
const listed = []
for (const [name, page] of pages) {
  const tokens = md.parse(read(join(root, name)), page)
  let group, part = 0
  for (const [i, token] of tokens.entries()) {
    if (token.meta?.topic) {
      const id = token.meta.topic
      const next = tokens[i+1]
      if (next?.type !== 'heading_open' || !['h2','h3'].includes(next.tag))
        throw Error(name + ' 锚点缺少小节标题 ' + id)
      next.attrSet('id', id)
    }
    if (token.type !== 'inline') continue
    const heading = tokens[i - 1]
    if (heading?.type === 'heading_open') {
      if (heading.tag === 'h1') {
        if (page.title) throw Error(name + ' 有多个标题')
        page.title = token.content
      }
      if (heading.tag === 'h2' || heading.tag === 'h3') {
        // 二级标题沿用原序号。三级按题名定位，插入或移动其他小节不改变书签。
        const sub = heading.tag === 'h3'
        const id = heading.attrGet('id') || (sub
          ? 'sub-' + createHash('sha256').update(token.content).digest('hex').slice(0,12)
          : 'part-' + part)
        if (page.contents.some(item => item.id === id)) throw Error(name + ' 重复小节，请指定不同锚点 ' + token.content)
        heading.attrSet('id', id)
        page.contents.push({ id, title: token.content, sub })
        if (!sub) {
          part++
          group = { name: token.content, items: [] }
        }
      }
    }
    for (const [n, t] of token.children.entries()) {
      if (t.type !== 'link_open') continue
      const link = t.attrGet('href')
      if (/^https:\/\//.test(link)) {
        t.attrSet('target', '_blank')
        t.attrSet('rel', 'noopener noreferrer')
        continue
      }
      const [file, topic, ...extra] = link.split('#')
      const target = pages.get(file)
      if (topic !== undefined) {
        if (!topic || extra.length) throw Error(name + ' 无效小节链接 ' + link)
        topicLinks.push({ name, file, topic })
      }
      if (!target) throw Error(name + ' 找不到内页 ' + link)
      if (name === 'README.md' && !topic && group && heading?.type === 'paragraph_open' && tokens[i-2]?.type === 'list_item_open') {
        if (!group.items.length) groups.push(group)
        group.items.push(link)
        target.group = group.name
        target.short = token.children[n+1].content
        listed.push(link)
      }
      const route = name === 'README.md' && target.architecture && token.children[n+1].content === '架构连读'
      t.attrSet('href', '#' + file + (route ? '/series' : '') + (topic ? '/' + topic : ''))
    }
  }
  if (!page.title) throw Error(name + ' 缺少标题')
  page.html = md.renderer.render(tokens, md.options, page)
}
for (const { name, file, topic } of topicLinks) {
  if (!pages.get(file).contents.some(item => item.id === topic)) throw Error(name + ' 找不到小节 ' + file + '#' + topic)
}
if (!listed.length || listed.filter(n => pages.get(n).order).join('|') !== chapters.join('|') ||
    listed.filter(n => pages.get(n).architecture).join('|') !== architecture.join('|') ||
    listed.filter(n => pages.get(n).example).join('|') !== cases.join('|') ||
    listed[listed.indexOf('11-observations.md') + 1] !== 'PROOF.md' ||
    listed.slice(-3).join('|') !== 'STUDIO.md|16-review.md|DECISION.md' || new Set(listed).size !== listed.length) throw Error('检查课程目录 ' + listed)

// 用实际实验组件提取入口，书稿、交互标题与搜索结果不再另列三份清单。
async function collectLabs(browser) {
  const tab = await browser.newPage()
  try {
    await tab.route('**/*', route => route.abort())
    await tab.addScriptTag({ content:local('widgets.js') })
    for (const page of pages.values()) {
      page.labs = await tab.evaluate(({name, html}) => {
        const article = document.createElement('article')
        article.innerHTML = html
        widgets({name}, article)
        return [...article.querySelectorAll('.lab')].map(box => {
          const title = box.querySelector('h3')?.textContent.trim()
          if (!title || box.closest('details')) throw Error(name + ' 推演需要公开的题面')
          return title
        })
      }, page)
    }
  } finally { await tab.close() }
}

async function render(browser) {
  const tab = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  await tab.route('**/*', route => route.abort())
  await tab.setContent('<!DOCTYPE html><html lang="zh-CN"><body></body></html>')
  await tab.addScriptTag({ path: engine })
  await tab.evaluate(() => window.mermaid.initialize({
    startOnLoad: false, securityLevel: 'strict', theme: 'base',
    fontFamily: 'Microsoft YaHei, sans-serif', htmlLabels: false,
    themeVariables: {
      primaryColor: '#eff5fb', primaryBorderColor: '#7898b9', primaryTextColor: '#193954',
      lineColor: '#536c85', edgeLabelBackground: '#ffffff', actorBkg: '#eff5fb',
      actorBorder: '#7898b9', actorTextColor: '#193954', actorLineColor: '#a4b8cd',
      signalColor: '#2c4866', signalTextColor: '#193954',
      noteBkgColor: '#eff8f4', noteBorderColor: '#84ae9e', noteTextColor: '#1d5444'
    },
    flowchart: { nodeSpacing: 26, rankSpacing: 40, padding: 12, wrappingWidth: 170 },
    sequence: { diagramMarginX: 18, actorMargin: 36, width: 120, height: 46, mirrorActors: false }
  }))
  for (const { id, source, location, file, label } of diagrams) {
    try {
      const result = await tab.evaluate(async ({ id, source }) => {
        const { svg } = await window.mermaid.render('diagram' + id, source)
        document.body.innerHTML = svg
        await document.fonts.ready
        const graph = document.querySelector('svg')
        const { width, height } = graph.viewBox.baseVal
        if (!graph.querySelector('title') || !graph.querySelector('desc')) throw Error('缺少图名或描述')
        // 只标记能逐条核实方向的流程图。时序图等仍用原图和描述，避免猜测连线语义。
        const nodes = new Map([...graph.querySelectorAll('g.node')].map(node =>
          [node.id.match(/-flowchart-([a-z0-9]+)-\d+$/i)?.[1], node]))
        const edges = [...graph.querySelectorAll('.edgePaths path')].map(path => {
          const [,from,to] = path.dataset.id?.match(/^L_([a-z0-9]+)_([a-z0-9]+)_\d+$/i) || []
          return {path,from,to}
        })
        if (edges.length && !nodes.has(undefined) && edges.every(({path,from,to}) =>
          nodes.has(from) && nodes.has(to) && path.hasAttribute('marker-end') && !path.hasAttribute('marker-start'))) {
          for (const [key,node] of nodes) node.dataset.point = key
          for (const {path,from,to} of edges) {
            path.dataset.from = from
            path.dataset.to = to
          }
        }
        graph.dataset.width = Math.ceil(width)
        if (!width || !height || graph.querySelector('.error-icon,script,foreignObject script')) throw Error('图无法显示')
        const bounds = graph.getBoundingClientRect()
        const clipped = [...graph.querySelectorAll('text,foreignObject')].filter(item => {
          const box = item.getBoundingClientRect()
          return box.width && (box.x < bounds.x - 2 || box.right > bounds.right + 2 ||
            box.y < bounds.y - 2 || box.bottom > bounds.bottom + 2)
        }).map(item => item.textContent)
        if (clipped.length) throw Error('图的文字越界 ' + clipped.join(', '))
        // 从实图提取可读文字，检索时无需再次解析整本书的 SVG。
        const labels = [...graph.querySelectorAll('desc,text')].map(el => el.textContent.trim()).filter(Boolean)
        return { svg: graph.outerHTML, width: Math.round(width), height: Math.round(height), labels }
      }, { id, source })
      const page = pages.get(file)
      page.figures.push(result.labels)
      page.html = page.html.replace('<!--' + id + '-->', () => result.svg)
      console.log(location, result.width + '×' + result.height, label)
    } catch (error) {
      throw Error(location + ' ' + error.message)
    }
  }
  await tab.close()
}

function compose() {
  const data = { pages: Object.fromEntries(pages), chapters:listed, groups, architecture }
  const revision = process.env.GITHUB_SHA || 'local'
  if (revision !== 'local' && !/^[0-9a-f]{40}$/.test(revision)) throw Error('构建提交号无效')
  return local('template.html')
    .replace('<!--REVISION-->', '<meta name="book-revision" content="' + revision + '">')
    .replace('/*STYLE*/', () => local('book.css'))
    .replace('/*DATA*/', () => JSON.stringify(data).replaceAll('<', '\\u003c'))
    .replace('/*SCRIPT*/', () => local('widgets.js') + '\n' + local('finder.js') + '\n' + local('book.js'))
}

const browser = await openBrowser()
try {
  await collectLabs(browser)
  await render(browser)
  const output = join(root, 'index.html')
  const build = join(root, 'preview-' + process.pid + '.html')
  writeFileSync(build, compose(), { flag: 'wx' })
  try {
    await verify(browser, pathToFileURL(build).href, pages, diagrams)
    renameSync(build, output)
  } catch (error) {
    rmSync(build, { force: true })
    throw error
  }
  console.log('阅读页通过浏览器检查', pages.size, '篇', diagrams.length, '张图', output)
} finally {
  await browser.close()
}
