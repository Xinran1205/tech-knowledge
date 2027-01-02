import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { chromium } from 'playwright-core'

const args = process.argv.slice(2)
const online = args[0] === '--online'
assert.ok(!args.length || (online && args.length === 2 && /^[a-f0-9]{40}$/.test(args[1])),
  'node site/verify.mjs [--online <完整提交 SHA>]')
const revision = online ? args[1] : process.env.GITHUB_SHA || 'local'
const home = online ? 'https://xinran1205.github.io/tech-knowledge/' : new URL('./dist/index.html', import.meta.url).href
const { lessons } = JSON.parse(readFileSync(new URL('./content/catalog.json', import.meta.url), 'utf8'))

// 每课改变一个关键条件，核对业务结果，避免只测到控件变色。
const cases = {
  replicas: ['writes', '600 笔/秒', '积压 0 笔'],
  'db-pool': ['scope', '等待前', '平均需要 5 条连接'],
  retry: ['retry', '换键，原购物车', '共 2 笔订单'],
  'tool-loop': ['access', '只查订单', '发起 1 次查询'],
  softmax: ['temperature', '0.5', '选中查件'],
  'kv-cache': ['batch', '9 条', '超出 1 GiB']
}
const browser = await chromium.launch(process.env.BOOK_BROWSER
  ? { executablePath: process.env.BOOK_BROWSER } : { channel: 'chrome' })
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' })
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  page.setDefaultTimeout(8000)
  page.setDefaultNavigationTimeout(30000)
  const fit = async () => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    '页面出现横向溢出 ' + page.url())
  const nav = id => page.click(`header nav a[href="#${id}"]`)
  await page.goto(home)
  assert.equal(await page.getAttribute('meta[name=site-revision]', 'content'), revision)
  assert.equal(await page.locator('.domain-grid .headline').count(), lessons.length)
  await page.click('[data-stage="0"]')
  assert.match(await page.innerText('.preview .hint'), /15,000/)
  await fit()

  for (const width of [1440, 360]) {
    await page.setViewportSize({ width, height: 800 })
    await fit()
    for (const { id, title, lab } of lessons) {
      await nav('route')
      await page.click(`.lesson-list a[href="#lesson/${id}/lab"]`)
      await page.waitForSelector('[data-lab]:focus output')
      assert.equal(await page.innerText('article h1'), title)
      const [name, option, expected] = cases[lab]
      const field = page.locator(`[data-lab] select[name="${name}"]`)
      const output = page.locator('[data-lab] output')
      const initial = await output.textContent()
      const first = await field.inputValue()
      await field.selectOption({ label: option })
      assert.notEqual(await output.textContent(), initial, id)
      assert.ok((await output.textContent()).includes(expected), id + ' 应得到 ' + expected)
      await fit()
      await page.getByRole('button', { name: '重置实验' }).click()
      assert.equal(await output.textContent(), initial, id)
      assert.equal(await field.inputValue(), first)
    }
    await nav('home')
    await page.waitForSelector('.domain-grid')
  }

  await page.keyboard.press('/')
  await page.fill('#filter', 'JDBC')
  await page.click('#matches a[href="#lesson/db-pool"]')
  await page.click('#save')
  await page.reload()
  await nav('saved')
  await page.waitForSelector('.lesson-list a[href="#lesson/db-pool"]')
  await nav('map')
  await page.click('.atlas nav a[href="#map/db-pool"]')
  await page.click('.branch a[href="#map/replicas"]')
  await page.waitForSelector('.focus-lesson a[href="#lesson/replicas"]')
  await fit()

  // 拦截新站响应。片段只在浏览器可见，必须核对最终地址。
  const academy = 'https://xinran1205.github.io/AgentFlow-Academy/'
  await page.route(academy + '**', route => route.fulfill({ contentType: 'text/html', body: 'ok' }))
  for (const path of ['agent-engineering/?x=1#06-planning.md/observed', 'agentflow/#SYSTEM.md/series']) {
    const old = new URL(path, home)
    if (!online) old.pathname += 'index.html'
    await page.goto(old.href, { waitUntil: 'commit' })
    await page.waitForURL(academy + path)
  }
  assert.deepEqual(errors, [])
  console.log(home, revision, lessons.length, '篇课程与实验、两种屏宽、搜索、书签、知识地图、旧书签跳转通过')
} finally {
  await browser.close()
}
