import { existsSync, readdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join, resolve } from 'node:path'

const reference = resolve(import.meta.dirname, '../../../../AgentFlow-Cloud')
const lookup = [import.meta.dirname, join(reference, 'tools/quality'), join(reference, '.local/diagram-proof')]
const require = createRequire(import.meta.url)
export const dependency = name => require.resolve(name, { paths: lookup })

export function stampRevision(html) {
  const revision = process.env.GITHUB_SHA || 'local'
  if (revision !== 'local' && !/^[0-9a-f]{40}$/.test(revision)) throw Error('构建提交号无效')
  return html.replace('<!--REVISION-->', '<meta name="book-revision" content="' + revision + '">')
}

// 构建与发布共用同一份目录。编号章还须通过书内的目录顺序检查。
export const chapters = readdirSync(resolve(import.meta.dirname, '..')).filter(file => /^\d\d-[a-z-]+\.md$/.test(file)).sort()
export const architecture = ['SYSTEM.md', 'DATA.md', 'WORKER.md', 'ROUTING.md', 'GROWTH.md']
export const cases = ['PERMITS.md', 'POOL.md', 'DELIVERY.md']
export const pages = ['README.md', ...chapters, ...architecture, ...cases, 'PROOF.md', 'STUDIO.md',
  'DECISION.md', 'TRANSFER.md', 'PRINCIPLES.md', 'REVIEW.md', 'AUTHORING.md']

export function openBrowser() {
  const executablePath = process.env.BOOK_BROWSER || [
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    '/usr/bin/chromium', '/usr/bin/google-chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
  ].find(file => existsSync(file))
  if (!executablePath) throw Error('请用 BOOK_BROWSER 指定已安装的 Chrome、Chromium 或 Edge 可执行文件')
  const { chromium } = require(dependency('playwright-core'))
  return chromium.launch({ executablePath, headless:true })
}

// 两本书使用相同的图形排版和方向检查。搜索和读图只消费这次渲染得到的文字与连线。
export async function prepareDiagrams(tab) {
  await tab.route('**/*', route => route.abort())
  await tab.setContent('<!DOCTYPE html><html lang="zh-CN"><body></body></html>')
  await tab.addScriptTag({ path: dependency('mermaid/dist/mermaid.min.js') })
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
}

export function drawDiagram(tab, {id, source}) {
  return tab.evaluate(async ({ id, source }) => {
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
}
