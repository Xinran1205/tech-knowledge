import assert from 'node:assert/strict'

export async function verify(browser, url, pages, diagrams) {
  const tab = await browser.newPage()
  tab.setDefaultTimeout(6000)
  const errors = []
  tab.on('pageerror', e => errors.push(e.message))
  tab.on('request', r => { if (!r.url().startsWith('file:')) errors.push('意外的网络请求 ' + r.url()) })
  await tab.context().setOffline(true)
  await tab.goto(url)
  assert.equal(await tab.locator('meta[name=book-revision]').getAttribute('content'), process.env.GITHUB_SHA || 'local')
  assert.deepEqual(errors, [])
  assert.equal(await tab.locator('article h1').textContent(), pages.get('README.md').title)
  assert.equal(await tab.locator('article a[href="#SYSTEM.md/series"]').innerText(), '架构连读')
  const first = [...pages.values()].find(p => p.order === 1)
  await tab.locator('article a[href="#' + first.name + '"]').first().click()
  await tab.waitForFunction(t => document.querySelector('article h1').textContent === t, first.title)
  const reviews = new Map()
  assert.equal(await tab.locator('article h1').textContent(), first.title)
  async function open(name) {
    await tab.evaluate(name => { location.hash = name }, name)
    await tab.waitForFunction(t => document.querySelector('h1')?.textContent === t, pages.get(name).title, { timeout:3000 })
  }
  for (const width of [1440, 390, 320]) {
    await tab.setViewportSize({width, height:860})
    for (const [name, page] of pages) {
      await open(name)
      assert.deepEqual(errors, [], name + ' 交互初始化失败 ' + errors.join(', '))
      const review = !!page.group
      assert.equal(await tab.locator('#sections a').count(), page.contents.length + Number(review), name)
      if (review && width === 1440) {
        const summaries = await tab.locator('article .recap summary').allTextContents()
        assert.ok(summaries.length, name + ' 缺少对应的复习题')
        reviews.set(name, summaries)
      }
      const expected = diagrams.filter(d => d.file === name).length
      const result = await tab.evaluate(() => {
        document.querySelectorAll('article details').forEach(d => { d.open = true })
        const graphs = [...document.querySelectorAll('figure svg')]
        return {
          width:Math.max(document.documentElement.scrollWidth, document.querySelector('header').scrollWidth), height:document.querySelector('article').offsetHeight,
          bad:[...document.querySelectorAll('figure,p,li,summary,pre,.lab')].filter(e => e.scrollWidth > e.clientWidth + 3)
            .map(e => e.textContent.slice(0,20)),
          collision:[...document.querySelectorAll('.shift-scale')].some(scale =>
            scale.querySelector('span').getBoundingClientRect().right + 5 > scale.querySelector('b').getBoundingClientRect().left),
          spill:[...document.querySelectorAll('.lab select')].some(el => {
            const lab = el.closest('.lab').getBoundingClientRect()
            const select = el.getBoundingClientRect()
            return select.right > lab.right - 4 || select.left < lab.left + 4
          }),
          figures:graphs.filter(g => g.clientHeight > 0 && g.querySelector('title') && g.querySelector('desc')).length,
          broken:[...document.querySelectorAll('article details')].some(d => !d.querySelector('summary') || !d.querySelector('p'))
        }
      })
      assert.ok(result.height > 400 && result.width <= width + 1 && result.figures === expected && !result.broken &&
        !result.collision && !result.spill && !result.bad.length, name + ' / ' + width + ' ' + JSON.stringify(result))
      if ((page.order || page.architecture || page.example) && width === 1440) {
        await tab.locator('[data-zoom]').first().click()
        const fig = tab.locator('dialog svg')
        const start = (await fig.boundingBox()).width
        await tab.locator('#plus').click()
        assert.ok((await fig.boundingBox()).width > start)
        await tab.keyboard.press('Escape')
        await tab.waitForFunction(n => document.querySelectorAll('article figure svg').length === n, expected)
      }
    }
  }
  const finder = tab.locator('#finder')
  const searchBook = finder.getByRole('searchbox')
  await tab.locator('#menu').click()
  await tab.locator('#lookup').click()
  await searchBook.fill('缺失 用量')
  assert.ok(await finder.locator('nav a').count() > 0)
  assert.ok(await finder.evaluate(el => el.scrollWidth <= el.clientWidth && el.getBoundingClientRect().right <= innerWidth))
  await searchBook.fill('我会带 C、D、G')
  assert.equal(await finder.locator('nav a').count(),0)
  await searchBook.fill('先挑三组')
  assert.equal(await finder.locator('nav a').first().getAttribute('href'),'#PROOF.md/topic-test-selection')
  await searchBook.press('Enter')
  await tab.waitForSelector('#topic-test-selection:focus')
  assert.ok(!await finder.isVisible())
  await tab.keyboard.press('/')
  for (const [n, expected] of ['#08-recovery.md/topic-recovery-choice','#04-submission.md/topic-idempotency','#11-observations.md/topic-reported'].entries()) {
    await finder.locator('.suggestions button').nth(n).click()
    assert.equal(await finder.locator('nav a').first().getAttribute('href'), expected)
  }
  await tab.keyboard.press('Escape')
  await tab.locator('#route').click()
  await tab.waitForURL('**#SYSTEM.md/series')
  const cut = tab.locator('select[name=cut]')
  for (const [index,state] of ['waiting','running','running','running','succeeded'].entries()) {
    await cut.selectOption({ index })
    assert.ok((await tab.locator('output').innerText()).includes(state))
  }
  await tab.locator('#route').click()
  await tab.waitForFunction(() => document.querySelector('#route').textContent === '架构连读')
  assert.equal(await cut.evaluate(el => el.selectedIndex), 4)
  await tab.locator('#route').click()
  await tab.waitForFunction(() => document.querySelector('#route').textContent === '返回全书')
  await tab.locator('#sections summary').click()
  await tab.locator('#sections a').nth(1).click()
  await tab.waitForSelector('article h2:focus')
  assert.ok((await tab.locator('article h2:focus').boundingBox()).y >= 56)
  for (const name of ['DATA.md','WORKER.md','ROUTING.md','GROWTH.md']) {
    await tab.locator('.step a:last-child').click()
    await tab.waitForURL('**#' + name + '/series')
    await tab.waitForFunction(t => document.querySelector('h1')?.textContent === t, pages.get(name).title)
  }
  await tab.locator('#route').click()
  await tab.waitForURL('**#GROWTH.md')
  await tab.waitForFunction(() => document.querySelector('#route').textContent === '架构连读')
  await tab.locator('#menu').click()
  await tab.locator('#list a[href="#02-threads.md"]').click()
  await tab.locator('select[name=writers]').waitFor()
  const output = tab.locator('output')
  assert.match(await output.innerText(), /等线程 120 秒，等写作名额 0 秒.*240 秒/)
  await tab.locator('[name=writers]').selectOption('2')
  assert.match(await output.innerText(), /等线程 120 秒，等写作名额 480 秒.*720 秒/)
  await tab.locator('[name=threads]').selectOption('12')
  assert.match(await output.innerText(), /等线程 0 秒，等写作名额 600 秒.*720 秒/)
  await open('SYSTEM.md')
  assert.equal(await cut.evaluate(el => el.selectedIndex), 4)
  assert.ok((await output.innerText()).includes('succeeded'))
  await open('02-threads.md')
  assert.match(await output.innerText(), /等线程 0 秒，等写作名额 600 秒.*720 秒/)
  await open('11-observations.md')
  await tab.locator('.step a[href="#PROOF.md"]').click()
  const probes = tab.locator('.samples input')
  await probes.first().waitFor()
  const run = tab.locator('.lab button').first()
  assert.ok(await run.isDisabled())
  const probeCases = await tab.evaluate(() => {
    const samples = [...document.querySelectorAll('.samples input')]
    const extra = document.querySelector('.extra input')
    const compare = document.querySelector('.lab button')
    const lines = []
    for (const extended of [false,true]) {
      if (extended !== extra.checked) extra.click()
      for (let mask = 1; mask < 128; mask++) {
        samples.forEach((input, i) => { if (input.checked !== Boolean(mask & 1<<i)) input.click() })
        compare.click()
        const [ref, errors] = document.querySelectorAll('.comparison')
        lines.push({ extended, ids:samples.filter(n=>n.checked).map(n=>n.value).join(''),
          hits:errors ? errors.querySelectorAll('div').length : 0,
          refs:[...ref.querySelectorAll('div')].map(n=>n.textContent.slice(2)) })
      }
    }
    return lines
  })
  const expectedSets = ['BCF','C','D','D','G','E','F']
  const answers = {A:'1、0、0、22',B:'2、0、0、59',C:'2、0、0、44',D:'1、1、0、未知',
    E:'1、0、0、0',F:'1、0、1、22',G:'拒绝汇总'}
  for (const {extended,ids,hits,refs} of probeCases) {
    const detects = expectedSets.slice(0,extended?7:5).filter(group => [...ids].some(id => group.includes(id)))
    assert.equal(hits,detects.length,ids)
    assert.deepEqual(refs,[...ids].map(id => answers[id]),ids)
  }
  for (const [extended,n] of [[false,5],[true,7]]) {
    const sets = probeCases.filter(test => test.extended === extended && test.hits === n)
    const shortest = Math.min(...sets.map(test => test.ids.length))
    assert.deepEqual(sets.filter(test => test.ids.length === shortest).map(test => test.ids),[extended?'CDEFG':'CDG'])
  }
  await tab.locator('.lab .clear').click()
  assert.ok(await run.isDisabled())
  for (const id of ['C','D','G']) await tab.locator('.samples [value=' + id + ']').check()
  await run.click()
  assert.match(await output.innerText(), /本轮列出的全部错误/)
  await tab.locator('.extra input').check()
  assert.equal(await tab.locator('.comparison').count(), 0)
  await run.click()
  assert.match(await output.innerText(), /把明确的零看作缺失、为空调用补一笔发送/)
  await tab.locator('.step a[href="#12-stream.md"]').click()
  await tab.waitForFunction(t => document.querySelector('h1').textContent === t, pages.get('12-stream.md').title)
  await open('PROOF.md')
  assert.equal(await tab.locator('.samples :checked').count(),3)
  assert.match(await output.innerText(), /把明确的零看作缺失、为空调用补一笔发送/)
  await open('13-budget.md')
  for (const [index,check] of ['名额还在占用','额度还差 44','可以放行','额度还差 1'].entries()) {
    await tab.locator('[name=finish]').selectOption({index})
    assert.ok((await output.innerText()).includes(check))
  }
  await open('ROUTING.md')
  for (const name of ['PERMITS.md','POOL.md','14-capacity.md','DELIVERY.md','15-order.md']) {
    await tab.locator('.step a:last-child').click()
    await tab.waitForURL('**#' + name)
    await tab.waitForFunction(t => document.querySelector('article h1')?.textContent === t, pages.get(name).title)
    if (name === 'PERMITS.md') {
      for (let index = 0; index < 4; index++) {
        await tab.locator('[name=evidence]').selectOption({index})
        assert.equal(await tab.locator('[name=remedy]').evaluate(s => s.selectedIndex), 0)
        for (let answer = 1; answer <= 4; answer++) {
          await tab.locator('[name=remedy]').selectOption({index:answer})
          assert.equal((await output.innerText()).startsWith('判断成立'), answer === index + 1)
        }
      }
    }
    if (name === 'POOL.md') {
      for (const [meter,first,used] of [[65,0,87],[65,1,109],[64,0,108],[64,1,108],[17,0,61],[17,1,61]]) {
        await tab.locator('[name=meter]').selectOption(String(meter))
        await tab.locator('[name=firstCommit]').selectOption({index:first})
        const body = await output.innerText()
        assert.ok(body.includes('已用 ' + used + '，账面剩余 ' + (256-used)))
        assert.equal(body.includes('不可继续开工'), meter > 64)
      }
    }
    if (name === 'DELIVERY.md') {
      for (const [ms, single, dual] of [[0,'申请失败','130 ms 完成，按期'],[50,'申请失败','180 ms 完成，按期'],
        [71,'131 ms 完成，按期','201 ms 完成，迟到'],[80,'140 ms 完成，按期','210 ms 完成，迟到'],
        [140,'200 ms 完成，按期','270 ms 完成，迟到'],[150,'210 ms 完成，迟到','280 ms 完成，迟到']]) {
        await tab.locator('[name=retrieve]').selectOption(String(ms))
        const body = await output.innerText()
        assert.ok(body.includes(single) && body.includes(dual))
        assert.equal(await tab.locator('.shift .refused').count(), ms < 70 ? 1 : 0)
        assert.equal(await tab.locator('.shift .running').count(), ms < 70 ? 1 : 2)
      }
    }
  }
  for (const [threshold, end] of [[99,410],[100,510],[200,610],[300,710]]) {
    await tab.locator('[name=limit]').selectOption(String(threshold))
    assert.ok((await tab.locator('.lab:has([name=limit]) output').innerText()).includes('第 ' + end + ' 毫秒完成'))
  }
  const deadline = tab.locator('select[name=deadline]')
  const verdict = tab.locator('.lab:has([name=deadline]) output')
  assert.equal(await deadline.inputValue(), '55')
  assert.match(await verdict.innerText(), /从 1 变为 1。r4 由迟交变按期，r7 由按期变迟交/)
  for (const [ms, result] of [[45,/从 0 变为 0/],[53.225,/从 0 变为 1。r4/],
    [54.71,/从 1 变为 1。r4.*r7/],[55.669,/从 1 变为 2。r4 由迟交变按期。$/],
    [57.208,/从 2 变为 2/],[65,/从 2 变为 2/]]) {
    await deadline.selectOption(String(ms))
    assert.match(await verdict.innerText(), result)
  }
  await open('11-observations.md')
  await open('15-order.md')
  assert.equal(await deadline.inputValue(), '65')
  assert.match(await verdict.innerText(), /从 2 变为 2/)
  assert.match(await tab.locator('.lab:has([name=limit]) output').innerText(), /第 710 毫秒完成/)
  await tab.locator('.step a:last-child').click()
  await tab.waitForURL('**#GROWTH.md')
  await tab.locator('.step a[href="#STUDIO.md"]').click()
  await tab.locator('.step a[href="#16-review.md"]').waitFor()
  assert.equal(await tab.locator('h1').innerText(), pages.get('STUDIO.md').title)
  await tab.locator('.step a:last-child').click()
  const field = tab.locator('textarea')
  await field.fill('先核对受理记录')
  await tab.locator('.step a[href="#DECISION.md"]').click()
  await tab.locator('[name=ready]').waitFor()
  assert.equal(await field.count(), 3)
  const notes = ['先小范围试验','K2 仍可独立取消','旧计算迟到时不能污染新结果']
  for (const [i,text] of notes.entries()) await field.nth(i).fill(text)
  const costs = tab.locator('.costs b')
  assert.equal(await costs.count(), 0)
  assert.match(await tab.locator('.lab output').innerText(), /选定第二组/)
  await tab.locator('[name=overlap]').selectOption('100')
  assert.deepEqual(await costs.allTextContents(), ['10000','9200','9500'])
  for (const [ready,waiting,b,c,ties] of [[120,130,10000,10000,3],[121,130,9990,9990,2],
    [121,131,9990,9980,0],[40,150,10800,10600,0],[0,0,11200,12500,0],[40,240,10800,9700,0]]) {
    await tab.locator('[name=ready]').selectOption(String(ready))
    await tab.locator('[name=overlap]').selectOption(String(waiting))
    assert.deepEqual(await costs.allTextContents(), ['10000',String(b),String(c)])
    assert.equal(await tab.locator('.costs small').filter({ hasText:'并列最低' }).count(), ties)
  }
  assert.ok((await tab.locator('.lab output').innerText()).includes('总成本减少 1100'))
  await tab.locator('.step a[href="#REVIEW.md"]').click()
  await tab.waitForFunction(() => document.querySelectorAll('textarea').length === 1)
  assert.equal(await field.inputValue(), '')
  await open('DECISION.md')
  assert.deepEqual(await field.evaluateAll(nodes => nodes.map(n => n.value)), notes)
  assert.deepEqual(await costs.allTextContents(), ['10000','10800','9700'])
  const [draft] = await Promise.all([tab.waitForEvent('download'), tab.locator('.lab button').click()])
  const bytes = []
  for await (const part of await draft.createReadStream()) bytes.push(part)
  const body = Buffer.concat(bytes).toString('utf8')
  assert.ok(notes.every(line => body.includes(line)) && !body.includes('先核对受理记录'))
  await draft.delete()
  await open('PERMITS.md')
  assert.equal(await tab.locator('[name=evidence]').evaluate(el => el.selectedIndex), 3)
  assert.equal(await tab.locator('[name=remedy]').evaluate(el => el.selectedIndex), 4)
  assert.ok((await output.innerText()).startsWith('判断成立'))
  await tab.locator('#review').click()
  await tab.waitForFunction(t => document.querySelector('h1').textContent === t, pages.get('REVIEW.md').title)
  assert.equal(await field.inputValue(), '')
  await open('16-review.md')
  assert.equal(await field.inputValue(), '先核对受理记录')
  const [file] = await Promise.all([tab.waitForEvent('download'), tab.locator('.lab button').click()])
  assert.equal(await file.failure(), null)
  const data = []
  for await (const part of await file.createReadStream()) data.push(part)
  assert.ok(Buffer.concat(data).toString('utf8').endsWith('先核对受理记录'))
  await file.delete()
  assert.match(await tab.locator('.lab + details summary').innerText(), /第一版委托/)

  await open('ROUTING.md')
  const allocation = tab.locator('.lab output')
  assert.match(await allocation.innerText(), /超出 20/)
  await tab.locator('[name=costB]').selectOption('40')
  await tab.locator('[name=share]').selectOption('60')
  assert.match(await allocation.innerText(), /预分 60 与 40.*合计 100/)
  assert.match(await allocation.innerText(), /共享预留.*合计 100/)
  await tab.locator('[name=coordinator]').selectOption({ index:1 })
  assert.match(await allocation.innerText(), /共享预留.*合计 0/)
  assert.match(await allocation.innerText(), /预分 60 与 40.*合计 100/)

  await tab.setViewportSize({ width:1440, height:860 })
  await tab.locator('#list a[href="#PRINCIPLES.md"]').click()
  const fieldSearch = tab.getByRole('searchbox')
  await fieldSearch.waitFor()
  const questions = tab.locator('article details')
  const rows = await questions.evaluateAll(nodes => nodes.map(row => ({
    title:row.querySelector('summary').textContent.trim(),
    links:[...row.querySelectorAll('a')].map(a => a.getAttribute('href'))
  })))
  assert.ok(rows.length > 0)
  assert.equal([...reviews.values()].flat().length, rows.length)
  for (const [name, summaries] of reviews)
    assert.deepEqual(summaries, rows.filter(row => row.links[0].startsWith('#' + name + '/')).map(row => row.title))
  // 逐题检查，允许不同问题回读同一段推导。相同目标只需验证一次滚动定位。
  const jumps = new Set()
  for (const { title, links } of rows) {
    assert.equal(links.length, 1, title + ' 需要一个正文链接')
    const [hash] = links
    const [fileName, id] = hash.slice(1).split('/')
    assert.ok(hash === '#' + fileName + '/' + id && pages.get(fileName)?.topics.includes(id),
      title + ' 小节链接无效 ' + hash)
    jumps.add(hash)
  }
  // 从当前题面取词，不限制同一检索词能命中多少题。
  const query = rows[0].title.toLowerCase().split(/\s+/).reverse().join(' ')
  await fieldSearch.fill(query)
  const matches = tab.locator('article details:visible')
  const sample = questions.first()
  assert.ok(await sample.isVisible())
  await sample.evaluate(el => el.open = true)
  await sample.locator('a').click()
  await tab.waitForURL('**' + rows[0].links[0])
  await tab.waitForSelector('article :is(h2,h3):focus')
  await tab.goBack()
  await fieldSearch.waitFor()
  assert.equal(await fieldSearch.inputValue(), query)
  assert.ok(await sample.isVisible() && await sample.evaluate(el => el.open))
  await fieldSearch.fill('no-such-question')
  assert.equal(await matches.count(), 0)
  await tab.locator('.topic-search button').click()
  assert.equal(await matches.count(), rows.length)
  for (const hash of jumps) {
    const id = hash.split('/')[1]
    await tab.evaluate(target => location.hash = target, hash)
    await tab.waitForFunction(id => document.activeElement.id === id, id)
    const top = (await tab.locator('#' + id).boundingBox()).y
    assert.ok(top >= 58 && top < 860, hash + ' 小节定位错误')
  }
  await tab.evaluate(() => location.hash = 'SYSTEM.md/series/part-0')
  await tab.waitForSelector('article h2:focus')
  assert.equal(await tab.locator('article h2:focus').innerText(), pages.get('SYSTEM.md').contents[0].title)

  await tab.locator('#sections a[href="#SYSTEM.md/series/recall"]').click()
  await tab.waitForSelector('article #recall:focus')
  await tab.locator('.recap details').first().evaluate(el => el.open = true)
  const explain = tab.locator('.recap details a').first()
  const backId = (await explain.getAttribute('href')).split('/').at(-1)
  assert.ok((await explain.getAttribute('href')).endsWith('/series/' + backId))
  await explain.click()
  await tab.waitForFunction(id => document.activeElement.id === id, backId)
  await tab.goBack()
  await tab.waitForFunction(() => document.activeElement.id === 'recall')
  await tab.keyboard.press('/')
  await searchBook.fill('服务直接派发')
  assert.ok((await finder.locator('nav a').first().getAttribute('href')).includes('SYSTEM.md/series/'))
  await searchBook.fill('变异测试')
  await finder.locator('a[href*="question-"]').first().click()
  await tab.waitForSelector('article details summary:focus')
  assert.match(await tab.locator('summary:focus').innerText(), /变异测试/)
  await open('REVIEW.md')
  await field.fill('private-draft-123')
  await field.press('/')
  assert.ok(!await finder.isVisible())
  await tab.locator('#lookup').click()
  await searchBook.fill('private-draft-123')
  assert.equal(await finder.locator('nav a').count(),0)
  await tab.keyboard.press('Escape')
  assert.deepEqual(errors, [])
  await tab.close()
}
