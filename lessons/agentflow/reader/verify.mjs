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
  const publicFigures = []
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
      const headings = await tab.locator('article :is(h2,h3):not(.lab *,details *)').evaluateAll(items =>
        items.map(h => [h.id,h.textContent,h.matches('h3')]))
      assert.deepEqual(await tab.locator('#sections a:not(.to-lab)').evaluateAll(links =>
        links.map(a => [a.hash.split('/').at(-1),a.textContent,a.matches('.sub')])), headings, name + ' 正文目录')
      assert.deepEqual(await tab.locator('#sections .to-lab').allTextContents(), page.labs, name + ' 推演目录')
      assert.deepEqual(await tab.locator('.lab>h3').allTextContents(), page.labs, name + ' 推演题面')
      assert.ok(await tab.locator('#sections a').evaluateAll(links =>
        links.every(a => document.getElementById(a.hash.split('/').at(-1)))), name + ' 目录定位')
      if (review && width === 1440) {
        const summaries = await tab.locator('article .recap summary').allTextContents()
        assert.ok(summaries.length, name + ' 缺少对应的复习题')
        reviews.set(name, summaries)
      }
      if (width === 1440) {
        const ids = await tab.locator('article figcaption').evaluateAll(figs =>
          figs.filter(el => !el.closest('details')).map(el => el.id))
        publicFigures.push(...ids.map(id => '#' + name + '/' + id))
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
            if (!el.getClientRects().length) return // 仅检索用时恰好 70 ms 时出现同刻顺序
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
  await tab.locator('#sections a:not(.sub):not(.to-lab)').nth(1).click()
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
  assert.ok(await tab.locator('.bars .row b').evaluateAll(labels =>
    labels.every(el => el.scrollWidth <= el.clientWidth && el.offsetHeight < 30)))
  assert.match(await tab.locator('.lab .compare').innerText(), /提前120 秒/)
  await tab.locator('[name=writers]').selectOption('6')
  assert.match(await tab.locator('.lab .compare').innerText(), /仍在第 240 秒交付.*等写作名额变成 120 秒/)
  assert.match(await output.innerText(), /等线程 120 秒，等写作名额 0 秒.*240 秒/)
  await tab.locator('[name=threads]').selectOption('12')
  assert.match(await output.innerText(), /等线程 0 秒，等写作名额 120 秒.*240 秒/)
  await tab.locator('[name=threads]').selectOption('10')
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
      const order = tab.locator('[name=simultaneous]')
      assert.ok(await order.isHidden())
      await tab.locator('[name=retrieve]').selectOption('70')
      assert.ok(await order.isVisible())
      assert.match(await output.innerText(), /130 ms 完成，按期[\s\S]*200 ms 完成，按期/)
      await order.selectOption('丙先申请')
      assert.match(await output.innerText(), /申请失败[\s\S]*200 ms 完成，按期/)
      assert.ok(await order.evaluate(el => el.getBoundingClientRect().right <= el.closest('.lab').getBoundingClientRect().right))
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
    assert.ok(hash === '#' + fileName + '/' + id && pages.get(fileName)?.contents.some(h => h.id === id),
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
  await tab.waitForSelector('.recap details a:focus')
  assert.ok(await explain.evaluate(a => a.closest('details').open && a.getBoundingClientRect().top < innerHeight))
  await tab.keyboard.press('/')
  await searchBook.fill('服务直接派发')
  assert.ok((await finder.locator('nav a').first().getAttribute('href')).includes('SYSTEM.md/series/'))
  // 没有手写锚点的三级标题也应能直接打开、跨刷新收藏。先核旧的手写锚点。
  for (const term of ['同一个脚本启动两次','谁真的拿到了问题']) {
    await searchBook.fill(term)
    await searchBook.press('Enter')
    const heading = tab.locator('article h3:focus')
    await heading.waitFor()
    const title = await heading.innerText()
    assert.ok(title.includes(term))
    assert.equal(await tab.locator('#sections [aria-current]').innerText(), title)
    await tab.locator('#pin').click()
    await tab.reload()
    await heading.waitFor()
    assert.equal(await tab.locator('#resume').getAttribute('title'), title)
    assert.equal(await tab.locator('#resume').getAttribute('href'), new URL(tab.url()).hash)
    await tab.locator('#pin').click()
    await tab.keyboard.press('/')
  }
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
  await verifyReading(tab, pages, publicFigures)
  assert.deepEqual(errors, [])
  await tab.close()
}

async function verifyReading(tab, pages, publicFigures) {
  const results = tab.locator('#finder nav a')
  await tab.locator('[data-browse=labs]').click()
  assert.equal(await results.count(), [...pages.values()].reduce((sum, p) => sum + p.labs.length, 0))
  await tab.locator('#finder a[href="#README.md/lab-0"]').click()
  await tab.waitForSelector('#lab-0:focus')
  const first = tab.locator('[name=sender1]')
  const kind = () => tab.locator('.case-lab output').getAttribute('data-kind')
  await first.selectOption('甲')
  await tab.locator('[name=sender2]').selectOption('乙')
  assert.equal(await kind(), 'info') // 仅三行记录时，不能判定归属
  await tab.locator('.case-evidence').click()
  assert.equal(await kind(), 'check')
  await first.selectOption('乙')
  assert.equal(await kind(), 'correct')
  await tab.locator('.case-evidence').click()
  assert.equal(await kind(), 'check')
  await first.selectOption('甲')
  assert.equal(await kind(), 'correct')
  await tab.locator('#pin').click()
  await tab.reload()
  await tab.waitForSelector('#lab-0:focus')
  assert.equal(await tab.locator('#resume').getAttribute('href'), '#README.md/lab-0')
  assert.equal(await first.inputValue(), '未知')
  await tab.locator('#pin').click()
  assert.ok(await tab.locator('#resume').isHidden())
  // 旧版按二级序号保存。添加三级标题、给该节补上主题锚点后，位置仍须相同。
  await tab.evaluate(() => localStorage.setItem('agentflow-reader:bookmark-v1',
    JSON.stringify({file:'10-writer.md',id:'part-8',series:false})))
  await tab.reload()
  const resume = tab.locator('#resume')
  assert.equal(await resume.getAttribute('href'), '#10-writer.md/topic-direct-review')
  await resume.click()
  await tab.waitForSelector('#topic-direct-review:focus')
  await tab.locator('#pin').click()
  assert.ok(await resume.isHidden())

  await tab.locator('[data-browse=figures]').click()
  assert.deepEqual((await results.evaluateAll(links => links.map(a => a.hash))).sort(), publicFigures.sort())
  const search = tab.locator('#finder input')
  await search.fill('被锁行')
  assert.ok(await tab.locator('#finder a[href="#05-claim.md/figure-0"] mark').isVisible())
  await search.fill('Worker 领取')
  for (const i of [0,1]) assert.ok(await tab.locator('#finder a[href="#SYSTEM.md/figure-' + i + '"] mark').first().isVisible())
  await tab.locator('#finder a[href="#SYSTEM.md/figure-0"]').click()
  await tab.waitForSelector('#figure-0:focus')
  await tab.locator('article figure svg').first().click()
  const graphWidth = () => tab.locator('.canvas').evaluate(el => el.clientWidth)
  const splitWidth = await graphWidth()
  assert.ok(await tab.locator('#figure-lead').isVisible())
  await tab.locator('#toggle-notes').click()
  assert.ok(await graphWidth() > splitWidth)
  await tab.locator('#toggle-notes').click()
  await tab.locator('#figure-info summary').click()
  const before = await tab.locator('#figure-desc').innerText()
  // 同一次领取，第一张图跟随请求，第二张图跟随问题文本，两张图上的方向相反。
  await tab.locator('.canvas [data-point=W]').click()
  const connections = tab.locator('#connections')
  assert.match(await connections.textContent(), /指向Java 控制服务.*领取/)
  await connections.locator('button').filter({hasText:'Java 控制服务'}).click()
  assert.match(await connections.textContent(), /来自Python Worker.*领取/)
  await tab.keyboard.press(']')
  assert.notEqual(await tab.locator('#figure-desc').innerText(), before)
  assert.ok(await connections.isHidden())
  await tab.locator('#trace-node').selectOption('W')
  assert.match(await connections.textContent(), /来自同一服务处理领取.*领取响应/)
  assert.equal(await tab.locator('.canvas path.tracing').count(), 2)
  await tab.keyboard.press('Escape')
  await tab.waitForSelector('#figure-0 [data-zoom]:focus')
  assert.equal(await tab.locator('article svg :is(.tracing,.faded)').count(), 0)

  await tab.locator('#figure-0 [data-zoom]').click()
  await tab.locator('#next-figure').click()
  await tab.locator('#read-figure').click()
  await tab.waitForSelector('#figure-1:focus')

  await tab.setViewportSize({width:1280,height:720})
  await tab.evaluate(() => location.hash = '02-threads.md/lab-0')
  await tab.waitForSelector('#lab-0:focus')
  const top = (await tab.locator('#lab-0').boundingBox()).y
  for (const control of ['#grow','#menu','#menu','#shrink']) {
    await tab.locator(control).click()
    assert.ok(Math.abs((await tab.locator('#lab-0').boundingBox()).y - top) < 3, control + ' 重排跳离正文')
  }

  await tab.setViewportSize({width:375,height:735})
  await tab.locator('#mobile-search').click()
  await tab.locator('#finder [data-mode=labs]').click()
  await tab.locator('#finder a[href="#02-threads.md/lab-0"]').click()
  await tab.waitForSelector('#lab-0:focus')
  await tab.locator('#sections summary').click()
  await tab.locator('#sections a[href$="/recall"]').click()
  await tab.waitForSelector('#recall:focus')
  const mode = tab.locator('.practice-head button')
  const actions = tab.locator('.practice-actions button')
  const all = tab.locator('.recap details')
  const total = await all.count()
  await mode.click()
  for (let i = 0; i < total; i++) {
    assert.equal(await tab.locator('.recap details:visible').count(), 1)
    assert.ok(await all.nth(i).isVisible())
    await actions.first().click()
    if (!i) {
      const source = all.first().locator('a')
      await source.click()
      await tab.waitForSelector('article :is(h2,h3):focus')
      await tab.goBack()
      await tab.waitForSelector('.recap details a:focus')
    }
    await actions.nth(i ? 2 : 1).click()
  }
  await actions.nth(1).click()
  assert.ok(await all.first().isVisible() && !await all.first().evaluate(el => el.open))
  assert.equal(await tab.locator('.recap details:visible').count(), 1)
  await mode.click()
  assert.equal(await tab.locator('.recap details:visible').count(), total)
}
