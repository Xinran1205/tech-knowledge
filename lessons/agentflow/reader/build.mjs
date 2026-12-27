// Node 22.12+。构建时预排版，打开教材时无需 Node 或网络。
import { existsSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { verify } from './verify.mjs'

const root = resolve(import.meta.dirname, '..')
const reference = resolve(root, '../../../AgentFlow-Cloud')
const read = file => readFileSync(file, 'utf8').replaceAll('\r\n', '\n')
const local = file => read(join(import.meta.dirname, file))
const lookup = [import.meta.dirname, join(reference, 'tools/quality'), join(reference, '.local/diagram-proof')]
const require = createRequire(import.meta.url)
const dependency = name => require.resolve(name, { paths: lookup })
const { chromium } = require(dependency('playwright-core'))
const MarkdownIt = require(dependency('markdown-it'))
const engine = dependency('mermaid/dist/mermaid.min.js')
const browserPath = process.env.BOOK_BROWSER || [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/chromium', '/usr/bin/google-chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
].find(file => existsSync(file))
if (!browserPath) throw Error('请用 BOOK_BROWSER 指定已安装的 Chrome、Chromium 或 Edge 可执行文件')
const md = new MarkdownIt({ html: false, linkify: false })
const escape = md.utils.escapeHtml
const diagrams = []
const pages = new Map()
const chapters = readdirSync(root).filter(file => /^\d\d-[a-z-]+\.md$/.test(file)).sort()
const architecture = ['SYSTEM.md', 'DATA.md', 'WORKER.md', 'ROUTING.md', 'GROWTH.md']
const cases = ['PERMITS.md', 'POOL.md', 'DELIVERY.md']
for (const file of ['README.md', ...chapters, ...architecture, ...cases, 'PROOF.md', 'STUDIO.md', 'DECISION.md', 'TRANSFER.md', 'PRINCIPLES.md', 'REVIEW.md', 'AUTHORING.md']) {
  pages.set(file, { name: file, title: '', contents: [], topics: [], example: cases.indexOf(file) + 1, order: chapters.indexOf(file) + 1, architecture: architecture.indexOf(file) + 1 })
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
  let group
  for (const [i, token] of tokens.entries()) {
    if (token.meta?.topic) {
      const id = token.meta.topic
      const next = tokens[i+1]
      if (next?.type !== 'heading_open' || !['h2','h3'].includes(next.tag) || page.topics.includes(id))
        throw Error(name + ' 锚点重复或缺少小节标题 ' + id)
      next.attrSet('id', id)
      page.topics.push(id)
    }
    if (token.type !== 'inline') continue
    const heading = tokens[i - 1]
    if (heading?.type === 'heading_open') {
      if (heading.tag === 'h1') {
        if (page.title) throw Error(name + ' 有多个标题')
        page.title = token.content
      }
      if (heading.tag === 'h2') {
        const id = heading.attrGet('id') || 'part-' + page.contents.length
        heading.attrSet('id', id)
        page.contents.push({ id, title: token.content })
        group = { name: token.content, items: [] }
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
  if (!pages.get(file).topics.includes(topic)) throw Error(name + ' 找不到小节 ' + file + '#' + topic)
}
if (!listed.length || listed.filter(n => pages.get(n).order).join('|') !== chapters.join('|') ||
    listed.filter(n => pages.get(n).architecture).join('|') !== architecture.join('|') ||
    listed.filter(n => pages.get(n).example).join('|') !== cases.join('|') ||
    listed[listed.indexOf('11-observations.md') + 1] !== 'PROOF.md' ||
    listed.slice(-3).join('|') !== 'STUDIO.md|16-review.md|DECISION.md' || new Set(listed).size !== listed.length) throw Error('检查课程目录 ' + listed)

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
        graph.dataset.width = Math.ceil(width)
        if (!width || !height || graph.querySelector('.error-icon,script,foreignObject script')) throw Error('图无法显示')
        const bounds = graph.getBoundingClientRect()
        const clipped = [...graph.querySelectorAll('text,foreignObject')].filter(item => {
          const box = item.getBoundingClientRect()
          return box.width && (box.x < bounds.x - 2 || box.right > bounds.right + 2 ||
            box.y < bounds.y - 2 || box.bottom > bounds.bottom + 2)
        }).map(item => item.textContent)
        if (clipped.length) throw Error('图的文字越界 ' + clipped.join(', '))
        return { svg: graph.outerHTML, width: Math.round(width), height: Math.round(height) }
      }, { id, source })
      const page = pages.get(file)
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
  return local('template.html')
    .replace('/*STYLE*/', () => local('book.css'))
    .replace('/*DATA*/', () => JSON.stringify(data).replaceAll('<', '\\u003c'))
    .replace('/*SCRIPT*/', () => local('widgets.js') + '\n' + local('finder.js') + '\n' + local('book.js'))
}

const browser = await chromium.launch({ executablePath: browserPath, headless: true })
try {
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
