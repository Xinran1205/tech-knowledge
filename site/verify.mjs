import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'

const args = process.argv.slice(2)
const online = args[0] === '--online'
assert.ok(!args.length || (online && args.length === 2 && /^[a-f0-9]{40}$/.test(args[1])),
  'node site/verify.mjs [--online <完整提交 SHA>]')
const revision = online ? args[1] : process.env.GITHUB_SHA || 'local'
const home = online ? 'https://xinran1205.github.io/tech-knowledge/' : new URL('./dist/index.html', import.meta.url).href
const sections = ['order-capacity','order-write-limit','pricing-workers','control-data-planes','cloud-service-models','cloud-deployment']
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
  await page.goto(home)
  assert.equal(await page.getAttribute('meta[name=site-revision]', 'content'), revision)
  assert.equal(await page.innerText('h1'), '云计算卖的是什么？')
  assert.deepEqual(await page.locator('article h2').evaluateAll(items => items.map(h=>h.id)),sections)
  assert.deepEqual(await page.locator('nav a').evaluateAll(items => items.map(a=>a.hash.slice(1))),sections)
  assert.doesNotMatch(await page.innerText('article'),/\*\*|<!--|\{\{|<a name|C02|学习进度|学习日|复习队列/)
  assert.deepEqual(await page.locator('#usage b').allTextContents(),['7,200 台时','1,368 台时'])
  assert.deepEqual(await page.locator('table').first().locator('tbody tr td:last-child').allTextContents(),
    ['320 ms','320 ms','160 ms','160 ms','240 ms'])
  assert.equal(await page.locator('#planes .path').count(),2)
  for(const width of [1440,360,320]) {
    await page.setViewportSize({width,height:800})
    await fit()
    for(const id of sections) {
      if (width<966) await page.locator('details:not([open]) summary').click()
      await page.locator('nav a[href="#'+id+'"]').click()
      await page.waitForURL(home+'#'+id)
      await page.waitForFunction(id=>{
        const rect = document.getElementById(id).getBoundingClientRect()
        return rect.top>=document.querySelector('header').getBoundingClientRect().bottom-1 && rect.bottom<=innerHeight
      },id)
    }
    if(width>=360) assert.equal(await page.locator('.scroll').first().evaluate(el=>el.scrollWidth>el.clientWidth+1), false)
    await page.goto(home+'#throughput')
    for(const [count,writes,done,pending] of [
      [10,300,300,'6,000'], [20,300,300,'6,000'], [20,600,500,'0'],
      [10,600,500,'0'], [7,600,350,'4,500'], [7,300,300,'6,000']
    ]) {
      await page.selectOption('[name=replicas]',String(count))
      await page.selectOption('[name=writes]',String(writes))
      assert.equal(await page.locator('.rate b').last().innerText(),done+' 笔/秒')
      assert.ok((await page.innerText('output')).endsWith('= '+pending+' 笔。'))
    }
    await fit()
  }
  await page.goto(home+'#pricing-workers')
  await page.waitForSelector('a[aria-current][href="#pricing-workers"]',{state:'attached'})
  await page.click('#mark')
  await page.click('#larger')
  await page.reload()
  assert.equal(await page.getAttribute('#resume','href'),'#pricing-workers')
  assert.equal(await page.locator('article').evaluate(el=>getComputedStyle(el).fontSize),'18px')
  await page.click('.brand')
  await page.click('#resume')
  await page.waitForURL(home+'#pricing-workers')
  await fit()

  // 页面不依赖脚本才能读正文、看表和回查原始资料。
  const plain = await browser.newPage({javaScriptEnabled:false,viewport:{width:360,height:800}})
  await plain.goto(home)
  assert.equal(await plain.locator('article h2').count(),6)
  assert.ok((await plain.innerText('#planes')).includes('控制面'))
  await plain.close()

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
  console.log(home, revision, 'C01 六节、三种屏宽、写入瓶颈、字号与书签、无脚本阅读、旧教材跳转通过')
} finally {
  await browser.close()
}
