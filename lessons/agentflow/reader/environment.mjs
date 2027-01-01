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
