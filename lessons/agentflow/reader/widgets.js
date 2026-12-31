// 交互只推演正文给出的简化条件。练习内容只留在当前页面内，导出由读者主动触发。
const drafts = new Map()
const $ = (q, root = document) => root.querySelector(q)
const $$ = (q, root = document) => [...root.querySelectorAll(q)]
function addLab(anchor, title, html) {
  const box = document.createElement('section')
  box.className = 'lab'
  box.innerHTML = '<h3>' + title + '</h3>' + html
  anchor.before(box)
  return box
}
function choices(title, name, items, chosen) {
  return '<label>' + title + ' <select name="' + name + '">' +
    items.map(k => '<option' + (k === chosen ? ' selected' : '') + '>' + k + '</option>').join('') +
    '</select></label>'
}
function band(style, ms, total) {
  return '<span class="' + style + '" style="width:' + ms * 100 / total + '%"></span>'
}
// 明细是可切换的教学样本。切换章节时只在本页保留样本，选择由阅读器统一恢复。
let senderSample = -1
function senderLab(anchor) {
  const samples = [['乙','乙'], ['甲','乙']]
  const box = addLab(anchor, '两笔请求该记在谁名下？',
    '<p>R17 先后交给甲和乙，最后采纳了乙的报告。有人说两人各发了一笔。试着改掉第一笔，原记录还能成立吗？没有把握就选“未知”。</p>' +
    '<div class="case-pair">' + ['第 1 笔 · 限流', '第 2 笔 · 成功'].map((title, i) =>
      '<label><span>' + title + '</span><select name="sender' + (i+1) + '">' +
      '<option>未知</option><option>甲</option><option>乙</option></select><small class="case-source"></small></label>'
    ).join('') + '</div>' +
    '<div class="case-counts" aria-label="按你的选择统计">' + ['甲','乙'].map(name =>
      '<div data-sender="' + name + '"><b>' + name + '</b><span class="case-marks" aria-hidden="true">' +
      '<i></i><i></i></span><strong></strong></div>'
    ).join('') + '</div>' +
    '<div class="controls"><button type="button" class="case-evidence"></button>' +
    '<button type="button" class="clear">重新推演</button></div><output aria-live="polite"></output>')
  box.classList.add('case-lab')
  const inputs = $$('select', box)
  const reveal = $('.case-evidence', box)
  const result = $('output', box)
  function explain(kind, text) {
    result.dataset.kind = kind
    result.textContent = text
  }
  function update() {
    const sample = samples[senderSample]
    const picks = inputs.map(el => el.value)
    const unknown = picks.includes('未知')
    reveal.textContent = sample ? '换一组明细' : '补看发送明细'
    $$('.case-source', box).forEach((source, i) => {
      source.textContent = sample ? '请求号对应' + sample[i] : '原记录无署名'
    })
    for (const row of $$('[data-sender]', box)) {
      const hits = picks.map(value => value === row.dataset.sender)
      $$('i', row).forEach((mark, i) => { mark.dataset.hit = hits[i] })
      const count = hits.filter(Boolean).length
      $('strong', row).textContent = unknown ? (count ? '至少 1 笔' : '未定') : count + ' 笔'
    }
    if (!sample) {
      if (unknown) return explain('info', '两次授权、两笔请求和一份报告。哪一行记录能把请求和发送者连起来？')
      if (picks[1] === '甲') return explain('check', '成功的请求记给了甲，报告却由乙交付。乙怎样拿到正文？三行记录里还缺这段经过。')
      return explain('info', (picks[0] === '甲' ? '甲遇到限流，乙接手后成功。' : '甲没发就退出，乙遇到限流后重试成功。') +
        '这能解释三行记录。只换第 1 笔的发送者，还解释得通吗？')
    }
    // 一份被采纳的报告不能反推成功请求的发送者。只有补入逐笔关联时才核对答案。
    const mismatch = picks.findIndex((value, i) => value !== '未知' && value !== sample[i])
    if (mismatch >= 0) return explain('check', '第 ' + (mismatch+1) + ' 笔的请求号在' + sample[mismatch] +
      '的发送明细里。按请求号核对每一笔，光看总数会漏掉什么？')
    if (unknown) return explain('info', '这组明细用请求号对上了两端的记录。现在能补上未知的发送者吗？')
    explain('correct', (sample[0] === '甲' ? '甲乙各发一笔。' : '这两笔都来自乙。') +
      '归属已核实。限流那笔要付钱吗？还得查实际用量、计价约定和客户合同。')
  }
  box.onchange = update
  reveal.onclick = () => { senderSample = (senderSample + 1) % samples.length; update() }
  $('.clear', box).onclick = () => {
    senderSample = -1
    for (const input of inputs) input.value = '未知'
    update()
  }
  update()
}
function threadLab(anchor) {
  const box = addLab(anchor, '把第 11 份请求的等待画出来',
    '<p>12 份请求同时到达，按编号排队。每份先拿线程，写完 120 秒才归还。把写作名额改为 6，猜猜线程从 10 增到 12 后，第 11 份会早交吗？</p>' +
    '<div class="controls">' + choices('请求线程', 'threads', [1, 2, 10, 12], 10) +
    choices('写作名额', 'writers', [2, 6, 12], 12) + '</div>' +
    '<div class="legend"><i class="thread"></i>等线程<i class="writer"></i>等写作名额<i class="running"></i>写作</div>' +
    '<div class="bars" aria-label="十二份请求的时间线"></div><output aria-live="polite"></output>' +
    '<p class="compare"></p>')
  function schedule(threads, writers) {
    const jobs = []
    // 处理时间相同且两层均先到先服务，每次释放的位置可直接由前序请求找到。
    for (let i = 0; i < 12; i++) {
      const admit = jobs[i - threads]?.finish || 0
      const start = Math.max(admit, jobs[i - writers]?.finish || 0)
      jobs.push({ admit, start, finish: start + 120 })
    }
    return jobs
  }
  function update() {
    const threads = +$('[name=threads]', box).value
    const writers = +$('[name=writers]', box).value
    const jobs = schedule(threads, writers)
    const end = jobs.at(-1).finish
    $('.bars', box).innerHTML = jobs.map(({admit, start, finish}, i) => {
      const title = '第 ' + (i+1) + ' 份等线程 ' + admit + ' 秒，等写作名额 ' + (start-admit) + ' 秒，第 ' + finish + ' 秒完成'
      return '<div class="row" role="img" title="' + title + '" aria-label="' + title + '"><b>' + (i+1) +
        '</b><div class="track">' + band('thread', admit, end) + band('writer', start-admit, end) +
        band('running', 120, end) + '</div><span>' + finish + ' 秒</span></div>'
    }).join('')
    const {admit, start, finish} = jobs[10]
    $('output', box).textContent = '第 11 份等线程 ' + admit + ' 秒，等写作名额 ' + (start-admit) +
      ' 秒，再写 120 秒，到第 ' + finish + ' 秒交付。' +
      '每行从 0 秒起，右边界为整批完成时刻 ' + end + ' 秒。'
    const other = threads === 12 ? 10 : 12
    const alt = schedule(other, writers)[10]
    const delta = alt.finish - finish
    $('.compare', box).textContent = '保持 ' + writers + ' 个写作名额，只把线程改到 ' + other + ' 个。第 11 份' +
      (delta ? '会在第 ' + alt.finish + ' 秒交付，' + (delta < 0 ? '提前' : '晚了') + Math.abs(delta) + ' 秒。' :
        '仍在第 ' + finish + ' 秒交付。等线程变成 ' + alt.admit + ' 秒，等写作名额变成 ' + (alt.start-alt.admit) + ' 秒。等待换了地方。')
  }
  box.addEventListener('change', update)
  update()
}
function orderLab(anchor) {
  const box = addLab(anchor, '只挪一毫秒，能赶上哪次空位？',
    '<p>每 100 毫秒一次选择机会。长报告在第 1 毫秒到达。试试让它在第 500 毫秒以前完成。</p>' +
    choices('保护阈值（毫秒）', 'limit', [99, 100, 199, 200, 299, 300], 200) +
    '<div class="window" aria-hidden="true"><div class="track"></div><div class="deadline"></div></div>' +
    '<div class="legend"><i class="writer"></i>短问答<i class="running"></i>报告（含工具）</div>' +
    '<output aria-live="polite"></output>')
  function update() {
    const threshold = +$('select', box).value
    const start = Math.ceil((threshold + 1) / 100) * 100
    const finish = start + 310
    $('.track', box).innerHTML = band('writer', 100, 800).repeat(start/100) + band('running', 310, 800)
    $('output', box).textContent = '第 ' + (threshold+1) + ' 毫秒起满足保护条件。第 ' + start +
      ' 毫秒领取，已等 ' + (start-1) + ' 毫秒。第 ' + finish + ' 毫秒完成，' +
      (finish > 500 ? '晚了 ' : '提前了 ') + Math.abs(finish-500) + ' 毫秒。'
  }
  box.addEventListener('change', update)
  update()
}
// 直接读取正文中的样本。只改变合格线，不重排任务，也不推算整批结果。
function deadlineLab(sheet) {
  const rows = $$('tbody tr', sheet).map(row => {
    const [name, before, after] = Array.from(row.cells, cell => cell.textContent.trim())
    if (!name || ![before,after].every(n => /^\d+\.\d{3}$/.test(n))) throw Error('请核对写作排序表的毫秒数')
    return { name, before:+before, after:+after }
  })
  const limits = [...new Set([45,55,65,...rows.flatMap(r => [r.before,r.after])])].sort((a,b) => a-b)
  const box = addLab(sheet.nextElementSibling, '只换期限，哪份报告会改变判定？',
    choices('每份报告的期限（毫秒）', 'deadline', limits, 55) +
    '<output aria-live="polite"></output><small>只复算表中两份报告，恰好到期算按期。两次运行的耗时保持原值。</small>')
  function update() {
    const ms = +$('select', box).value
    const onTime = key => rows.filter(r => r[key] <= ms).map(r => r.name)
    const a = onTime('before'), b = onTime('after')
    const gained = b.filter(id => !a.includes(id)), lost = a.filter(id => !b.includes(id))
    const changes = []
    if (gained.length) changes.push(gained.join('、') + ' 由迟交变按期')
    if (lost.length) changes.push(lost.join('、') + ' 由按期变迟交')
    $('output', box).textContent = '按期份数从 ' + a.length + ' 变为 ' + b.length + '。' +
      (changes.join('，') || '两份报告各自的判定都没变') + '。'
  }
  box.addEventListener('change', update)
  update()
}
function worksheet(anchor, name, prompts = []) {
  const title = name === 'REVIEW.md' ? '写下这一次的设计决定' :
    name === 'DECISION.md' ? '独立评审意见' : '给通知模块的第一版委托'
  const fields = prompts.length ? prompts.map(label =>
    '<label>' + label + '<textarea rows="3"></textarea></label>').join('') :
    '<textarea rows="7" aria-label="' + title +
    '" placeholder="我的决定是……依据是……如果发生……应该拒绝……我还要看到……"></textarea>'
  const box = addLab(anchor, title, fields +
    '<div class="controls"><button type="button" disabled>导出草稿</button><small>当前标签页内可切换章节。关闭或刷新前请导出。</small></div>')
  const inputs = $$('textarea', box)
  const save = $('button', box)
  inputs.forEach((el,i) => { el.value = drafts.get(name)?.[i] || '' })
  const changed = () => {
    drafts.set(name, inputs.map(el => el.value))
    save.disabled = !inputs.some(el => el.value.trim())
  }
  box.addEventListener('input', changed)
  changed()
  save.onclick = () => {
    const body = inputs.map((el,i) => (prompts[i] ? prompts[i] + '\n' : '') + el.value).join('\n\n')
    const url = URL.createObjectURL(new Blob(['\uFEFF' + title + '\n\n' + body], {type:'text/plain;charset=utf-8'}))
    const a = document.createElement('a')
    a.href = url
    a.download = title + '.txt'
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1500)
  }
}

function decisionLab(anchor) {
  const box = addLab(anchor, '换一组数字，哪种方案最省钱',
    '<p>每天 1,000 份。两组请求互不重叠，其余必须独立计算。先猜哪种最便宜，再对照模拟的每日总成本。</p>' +
    '<div class="controls">' + choices('已有可用清单', 'ready', [0,40,120,121,200,300], 200) +
    choices('仅有在途检查可等', 'overlap', ['请选择',0,100,130,131,150,240], '请选择') + '</div>' +
    '<output aria-live="polite"></output>')
  function update() {
    const ready = +$('[name=ready]', box).value
    const overlap = +$('[name=overlap]', box).value
    if (!Number.isFinite(overlap)) {
      $('output', box).textContent = '选定第二组份数后显示对照。原题为 200 和 100。'
      return
    }
    const names = ['各自计算','只取已有清单','再合并在途检查']
    const checks = [1000, 1000-ready, 1000-ready-overlap]
    const costs = checks.map((count,i) => count * 10 + [0,1200,2500][i])
    const min = Math.min(...costs)
    const winners = names.filter((_,i) => costs[i] === min)
    const lines = names.map((name,i) => {
      const diff = costs[i]-min
      return '<div><span>' + name + ' · ' + checks[i] + ' 次</span> <b>' + costs[i] + '</b>' +
        '<small>' + (diff ? '多花 ' + diff : winners.length > 1 ? '并列最低' : '最低') + '</small></div>'
    })
    const delta = costs[2]-costs[1]
    $('output', box).innerHTML = '<div class="costs">' + lines.join('') + '</div>' +
      '相比只取已有清单，合并在途检查每天少算 ' + overlap + ' 次，' +
      (delta ? '总成本' + (delta > 0 ? '增加 ' : '减少 ') + Math.abs(delta) : '总成本不变') +
      '。' + (winners.length > 1 ? '费用相同时，比较额外的故障处理和交付收益。' : '')
  }
  box.addEventListener('change', update)
  update()
}
// 固定 R17 的一次成功路径，观察 Java 在不同提交点退出。外部结果不从任务状态推算。
function restartLab(anchor) {
  const events = [
    ['刚受理，尚未领取', 'waiting · 0', '问题与版本已保存。', '匹配的 Worker 仍能来领。'],
    ['领取已提交，响应丢失', 'running · 1', '授权已写入。Worker 没有收到输入。', '先查授权。普通轮询不会把这份工作再领一次。'],
    ['写作进行中', 'running · 1', '只能确定任务仍处于第一次授权。', '本机写作或外部请求可能继续，另查执行与收件。'],
    ['发布事务中断，确定回滚', 'running · 1', '上次授权和已经提交的观测仍在，没有发布编号。', '先核对原授权。它仍有效且保留了结果时，可以再次提交同一份结论。'],
    ['发布已提交，响应丢失', 'succeeded · 1', '报告与发布编号 P17 都已保存。', '直接查 R17。原尝试重放相同结论仍取回 P17，不再生成报告。']
  ]
  const box = addLab(anchor, '移动重启时刻，观察同一个 R17',
    '<p>假设运行库完好。没有租约、交接或恢复扫描，重启后先暂停所有新写入，立即查询。</p>' +
    choices('中断位置', 'cut', events.map(e => e[0]), events[2][0]) +
    '<output aria-live="polite"></output>')
  const select = $('select', box)
  const update = () => {
    const [,state, persisted, next] = events[select.selectedIndex]
    $('output', box).innerHTML = '<strong>状态与尝试号　' + state + '</strong><p>' + persisted + '</p>' + next
  }
  select.onchange = update
  update()
}

// 固定同一笔预留，切换最终能拿到的两种证据。并发和用量各有单独的约束。
function budgetLab(anchor) {
  const box = addLab(anchor, '只改变第一笔请求的结束证据',
    '<p>整批 84 个 Token，一个并发槽。第一笔已预留 64，下一笔也需要 64。</p>' +
    choices('第一笔', 'finish', ['中断，结束时间未知','确认结束，用量未知','确认结束，实耗 20','确认结束，实耗 21'], '确认结束，用量未知') +
    '<div class="track budget" aria-hidden="true"></div><output aria-live="polite"></output>')
  const select = $('select', box)
  function update() {
    const status = select.selectedIndex
    const ended = status > 0
    const actual = [null, null, 20, 21][status]
    const confirmed = actual ?? 0
    const reserved = actual == null ? 64 : 0
    const available = 84 - confirmed - reserved
    const decision = !ended ? '暂不放行。名额还在占用，额度也不足。' :
      available < 64 ? '暂不放行。名额已空，额度还差 ' + (64 - available) + '。' :
        '可以放行。余额恰好够下一笔预留。'
    $('.budget', box).innerHTML = band('applied', confirmed, 84) + band('held', reserved, 84) + band('free', available, 84)
    $('output', box).innerHTML = '<div class="ledger"><span>已确认 ' + confirmed +
      '</span><span>仍预留 ' + reserved + '</span><span>可分配 ' + available + '</span></div>' +
      '<strong>' + decision + '</strong>' + (actual == null ? '<p>已确认数为零，实际消耗仍未知。</p>' : '')
  }
  select.onchange = update
  update()
}
// 申请顺序固定。只比较额度分配，假定每笔费用事先已知且没有在途调用。
function allocationLab(anchor) {
  const box = addLab(anchor, '同一笔 100，怎样分给两台机器',
    '<p>先处理 A，再处理 B。把 B 的费用改到 40，再试试两台机器都联系不上共享账本时，谁还能继续。</p>' +
    '<div class="controls">' + choices('A 需要', 'costA', [40, 60, 80], 60) +
    choices('B 需要', 'costB', [20, 40, 60], 60) +
    choices('预分给 A', 'share', [20, 40, 50, 60, 80], 50) +
    choices('共享账本', 'coordinator', ['正常','不可达'], '正常') +
    '</div><output aria-live="polite"></output>')
  const select = key => $('select[name=' + key + ']', box)
  function update() {
    const a = +select('costA').value
    const b = +select('costB').value
    const share = +select('share').value
    const online = !select('coordinator').selectedIndex
    const line = (name, x, y) => {
      const total = x + y
      const status = total > 100 ? '超出 ' + (total-100) : '剩余 ' + (100-total)
      return '<p><strong>' + name + '</strong>　A ' + x + '，B ' + y + '。合计 ' + total + '，' + status + '。</p>'
    }
    const left = a <= share ? a : 0
    const right = b <= 100-share ? b : 0
    $('output', box).innerHTML = line('各记 100', a, b) +
      line('预分 ' + share + ' 与 ' + (100-share), left, right) +
      line('共享预留', online ? a : 0, online && b <= 100-a ? b : 0) +
      (online ? '改变预分比例，看看空余额在哪一侧。单次没有超支，不能证明复制余额安全。'
        : '共享方案在本轮开始前已失联，没有预先授权可用。预分方案仍可使用各自已获的份额。')
  }
  box.addEventListener('change', update)
  update()
}

let lastSearch = ''
function questionSearch(article) {
  const headings = $$('h2', article)
  const items = $$('details', article)
  items.forEach((row,i) => { row.id = 'question-' + i })
  const bar = document.createElement('div')
  bar.className = 'topic-search'
  bar.innerHTML = '<input type="search" aria-label="查找原理与面试题" placeholder="搜索题目或解答，可用空格分词">' +
    '<span role="status"></span><button type="button">清除</button>'
  headings[0].before(bar)
  const field = $('input', bar)
  field.value = lastSearch
  const groups = headings.map(heading => {
    const questions = []
    for (let row = heading.nextElementSibling; row?.matches('details'); row = row.nextElementSibling)
      questions.push({ row, text: (heading.textContent + ' ' + row.textContent).toLowerCase() })
    return { heading, questions }
  })
  function filter() {
    lastSearch = field.value
    const words = lastSearch.toLowerCase().trim().split(/\s+/)
    let count = 0
    for (const { heading, questions } of groups) {
      for (const { row, text } of questions) {
        row.hidden = !words.every(word => text.includes(word))
        if (!row.hidden) count++
      }
      heading.hidden = questions.every(({ row }) => row.hidden)
      const a = $('a[href="#PRINCIPLES.md/' + heading.id + '"]', sections)
      a.hidden = heading.hidden
    }
    sections.hidden = !count
    $('span', bar).textContent = count ? count + ' / ' + items.length + ' 题' : '没有匹配，试试更短的词'
    $('button', bar).disabled = !field.value
    progress()
  }
  field.oninput = filter
  $('button', bar).onclick = () => { field.value = ''; filter(); field.focus() }
  filter()
}
// 选中要做的动作后才揭示反例。收件持久化与业务发布是两条独立证据。
function permitLab(anchor) {
  const states = [
    ['已送出，尚未领取', 1, '只在撤销事务赢得竞争并提交后归还槽和预留。若端点抢先领取，重新读取结果。'],
    ['已领取，结束未提交', 2, '槽和 64 仍然占用。进程退出不能替代原收件的结束证据。'],
    ['回包丢失，已查实 37', 3, '核销后按 37 记账，退回 27。重复核对不能再还一次，原失败收据不变。'],
    ['429 已结束，用量未知', 4, '归还槽，保留 64。只有核销记录，仍不能证明转发器完整读回了原始响应。']
  ]
  const box = addLab(anchor, '现场判断 · 能否把槽交给下一笔',
    '<p>单槽，当前一笔预留 64。控制服务已记录失败，试着按本机格式 6 判断。此处“已查实”指核对到原收件的结束和用量。</p>' +
    '<div class="controls">' + choices('恢复时看到', 'evidence', states.map(row => row[0]), states[0][0]) +
    choices('你的决定', 'remedy', ['先选一个动作','尝试撤销未领许可','保留占用，继续核对','核销并按实耗记账','只还槽，保留用量上界'], '先选一个动作') +
    '</div><output aria-live="polite"></output>')
  const evidence = $('[name=evidence]', box)
  const remedy = $('[name=remedy]', box)
  evidence.onchange = () => { remedy.selectedIndex = 0; update() }
  remedy.onchange = update
  function update() {
    const [, correct, reason] = states[evidence.selectedIndex]
    const pick = remedy.selectedIndex
    $('output', box).textContent = !pick ? '先判断还有没有未来开工的可能，再找结束和用量证据。' :
      pick === correct ? '判断成立。' + reason :
      pick === 1 ? '端点已取得许可，撤销无法再使它失效。' :
      pick === 2 ? '保留占用不会多放行，但现有证据已允许再走一步。' :
      correct < 3 ? '仍缺结束证据，直接还槽可能造成两笔同时工作。' :
      correct === 4 ? '用量还没到，不能把未知当成实耗零。' : '已经拿到原笔实耗，可以把差额算清。'
  }
  update()
}

function poolLab(anchor) {
  const box = addLab(anchor, '交换两次提交 · 只看前三次 POST',
    '<p>第一笔返回 429，重试成功用 22。第三笔已预留并到达，若能生成也用 22。以下是固定条件的手算。</p>' +
    '<div class="controls">' + choices('首笔补报', 'meter', [17,64,65], 65) +
    choices('谁先提交', 'firstCommit', ['端点补报','第三笔领取'], '端点补报') +
    '</div><output aria-live="polite"></output>')
  function update() {
    const late = +$('[name=meter]', box).value
    const early = !$('[name=firstCommit]', box).selectedIndex
    const stop = late > 64
    const allow = !stop || !early
    const used = late + 22 + (allow ? 22 : 0)
    const position = early ? '补报 ' + late + ' → ' + (allow ? '领取成功' : '领取被拒') :
      '领取成功 → 补报 ' + late
    const note = !allow ? '第三笔还占槽。这里假定随后显式撤销成功。' : stop ?
      '已获权的工作可以完成。池仍然停止。' : '未超过 64。池仍开放，下一笔仍要检查额度。'
    $('output', box).innerHTML = '<strong>' + position + '</strong><p>' + note + '</p>' +
      '到达 3 次，领取 ' + (allow ? 3 : 2) + ' 次，生成 ' + (allow ? 2 : 1) + ' 次。全部核清后已用 ' +
      used + '，账面剩余 ' + (256 - used) + (stop ? '，不可继续开工。' : '。')
  }
  box.onchange = update
  update()
}

function shiftLab(anchor) {
  const box = addLab(anchor, '短答会在哪一刻赶上',
    '<p>甲、乙、丙同时到达，生成各需 70、300、60 ms。两个执行位先给甲乙，甲先申请预算槽。满槽立即失败并让出执行位。丙拿到执行位后先检索再申请，最晚 200 ms 交付。图中只画丙，虚线是期限。试试检索恰好用 70 ms。</p>' +
    '<div class="controls">' + choices('丙的检索时间（ms）', 'retrieve', [0,50,70,71,80,140,150], 80) +
    '<div>' + choices('单槽第 70 ms', 'simultaneous', ['甲先归还','丙先申请'], '甲先归还') + '</div></div>' +
    '<div class="legend"><i class="thread"></i>等执行位<i class="writer"></i>检索<i class="running"></i>生成</div>' +
    '<div class="shift" aria-hidden="true"><div class="shift-scale">0 ms<span>200</span><b>300</b></div>' +
    '<div class="shift-row">单槽<div class="track"></div></div><div class="shift-row">双槽<div class="track"></div></div></div>' +
    '<output aria-live="polite"></output>')
  function update() {
    const wait = +$('[name=retrieve]', box).value
    const order = $('[name=simultaneous]', box)
    order.closest('div').hidden = wait !== 70
    const full = wait < 70 || (wait === 70 && order.value === '丙先申请')
    const finish = ms => ms + ' ms 完成，' + (ms <= 200 ? '按期' : '迟到 ' + (ms - 200) + ' ms')
    const single = full ? '甲仍占槽，申请失败' : finish(wait + 60)
    const [one, two] = $$('.shift-row .track', box)
    const search = band('writer', wait, 300)
    const generate = band('running', 60, 300)
    const refused = '<span class="refused" style="left:' + (wait/3) + '%">×</span>'
    one.innerHTML = search + (full ? refused : generate)
    two.innerHTML = band('thread', 70, 300) + search + generate
    const effect = wait === 70 ? '单槽下归还和申请同时发生，先后顺序决定丙能否开工。双槽下丙到第 70 ms 才开始检索，刚好按期完成。' :
      wait < 70 ? '多一个槽让丙避免了拒绝。' : wait <= 140 ?
      '丙原本能把检索和甲的生成重叠起来，双槽下却先等了 70 ms。' : '两种方案都错过目标。提前执行检索本身也不够。'
    $('output', box).innerHTML = '<strong>单槽</strong>　' + wait + ' ms 申请，' + single +
      '。<p><strong>双槽</strong>　' + (70+wait) + ' ms 申请，' + finish(130+wait) + '。</p>' + effect
  }
  box.onchange = update
  update()
}
// 只在浏览器中比较有限样本。输入来自正文表；不读取任何真实任务或外部服务。
const probeSession = { selected:new Set(), extended:false, compared:false }
function readProbe(row) {
  const [id, count, ...cells] = [...row.cells].map(cell => cell.textContent.trim())
  const attempts = []
  cells.forEach((value, i) => {
    const attempt = i + 1
    if (value === '整行缺失' || value === '未发生') return
    if (value === '有授权，无写作记录') attempts.push({attempt, call:null})
    else if (value === '仅报输入 2、输出 1') attempts.push({attempt, call:{input:2, output:1}})
    else if (/^\d+$/.test(value)) attempts.push({attempt, call:{total:Number(value)}})
    else throw Error('未识别的验收样本 ' + id)
  })
  return {id, count:Number(count), attempts, label:cells.slice(0,Number(count)).join(' → ')}
}
function probeResult({count, attempts}, fault) {
  const complete = attempts.length === count && attempts.every((row,i) => row.attempt === i+1)
  if (!complete && fault !== 'gap') return '拒绝汇总'
  let observed = 0, missing = 0, empty = 0
  let totals = []
  for (const {call,attempt} of attempts) {
    if (call === null && fault !== 'phantom') {
      empty++
      continue
    }
    observed++
    let total = call?.total
    if (fault === 'parts' && call?.input !== undefined) total = call.input + call.output
    if (fault === 'loseZero' && total === 0) total = undefined
    if (total === undefined) missing++
    else if (fault !== 'latest' || attempt === count) totals.push(total)
  }
  if (fault === 'distinct') totals = [...new Set(totals)]
  const sum = totals.length || fault === 'default' ? totals.reduce((a,b) => a+b, 0) : '未知'
  return [observed,missing,empty,sum].join('、')
}
function proofLab(anchor, article) {
  const samples = $$('tbody tr', $('#topic-test-selection ~ .sheet', article)).map(readProbe)
  const faults = [
    ['latest','只取最近一次的用量'], ['distinct','按总量数值去重'],
    ['default','没有总量就显示零'], ['parts','把分项相加补成总量'],
    ['gap','跳过缺失的授权行'], ['loseZero','把明确的零看作缺失'], ['phantom','为空调用补一笔发送']
  ]
  const box = addLab(anchor, '用你选的样本验收', '<fieldset><legend>每组都是一次独立试验，箭头按尝试顺序排列。</legend>' +
    '<div class="samples"></div></fieldset><label class="extra"><input type="checkbox">加入第二轮的两种错误</label>' +
    '<div class="controls"><button type="button">运行对照</button><button type="button" class="clear">清空选择</button></div>' +
    '<output aria-live="polite"></output>')
  const {selected} = probeSession
  const run = $('button', box)
  const reset = $('.clear', box)
  const result = $('output', box)
  const extra = $('.extra input', box)
  extra.checked = probeSession.extended
  for (const sample of samples) {
    const label = document.createElement('label')
    const check = document.createElement('input')
    check.type = 'checkbox'
    check.value = sample.id
    check.checked = selected.has(sample.id)
    label.append(check, sample.id + '　' + sample.label)
    $('.samples', box).append(label)
  }
  function update() {
    run.disabled = !selected.size
    reset.disabled = !selected.size && !extra.checked
    if (!probeSession.compared) {
      result.textContent = selected.size ? '已选 ' + [...selected].join('、') + '。先写预期，再运行。' :
        '先选一组正常样本，看看有哪些错误也能通过。'
      return
    }
    const chosen = samples.filter(s => selected.has(s.id))
    const observed = chosen.map(s => ({sample:s, reference:probeResult(s)}))
    const failures = [], passed = []
    for (const [fault, name] of faults.slice(0, extra.checked ? 7 : 5)) {
      const hit = observed.find(({sample,reference}) => probeResult(sample, fault) !== reference)
      if (!hit) passed.push(name)
      else failures.push(name + '。' + hit.sample.id + ' 组返回 ' + probeResult(hit.sample,fault))
    }
    const heading = document.createElement('strong')
    heading.textContent = passed.length ? '这些错误仍能通过' : '这组测试能识别本轮列出的全部错误'
    const list = document.createElement('div')
    list.textContent = passed.length ? passed.join('、') + '。试着只换一组样本。' :
      '试着移除一组，看看会漏掉哪种错误。再想想一次写作发出两次请求时怎么办。'
    result.replaceChildren(heading,list)
    const print = (title, rows) => {
      const group = document.createElement('div')
      group.className = 'comparison'
      const caption = document.createElement('b')
      caption.textContent = title
      group.append(caption)
      for (const text of rows) {
        const line = document.createElement('div')
        line.textContent = text
        group.append(line)
      }
      result.append(group)
    }
    print('参考结果 · 发送、缺总量、无调用、合计', observed.map(({sample,reference}) => sample.id + '　' + reference))
    if (failures.length) print('被识别的错误 · 各列一条反例', failures)
  }
  box.onchange = e => {
    if (e.target === extra) probeSession.extended = extra.checked
    else if (e.target.checked) selected.add(e.target.value)
    else selected.delete(e.target.value)
    probeSession.compared = false
    update()
  }
  run.onclick = () => { probeSession.compared = true; update() }
  reset.onclick = () => {
    selected.clear()
    for (const input of $$('input', box)) input.checked = false
    probeSession.extended = false
    probeSession.compared = false
    update()
  }
  update()
}

function widgets(page, article) {
  if (page.name === 'README.md') senderLab($('#topic-first-case ~ details', article))
  if (page.name === 'PROOF.md') proofLab($('#topic-test-selection ~ details', article), article)
  if (page.name === 'PERMITS.md') permitLab($('#topic-late-usage', article))
  if (page.name === 'POOL.md') poolLab($('#topic-pool-state', article))
  if (page.name === 'DELIVERY.md') shiftLab($('#topic-effective-cost', article))
  if (page.name === 'ROUTING.md') allocationLab($$('h3', article).find(h => h.textContent.includes('哪种设计在这里')))
  if (page.name === '13-budget.md') {
    const anchor = $$('h2', article).find(h => h.textContent.includes('预留的 64'))
    budgetLab(anchor)
  }
  if (page.name === 'SYSTEM.md') restartLab($('details', article))
  const answers = $$('details', article)
  if (page.name === '02-threads.md') threadLab(answers[0])
  if (page.name === '15-order.md') {
    orderLab(answers[0])
    deadlineLab($('#topic-ready-write ~ .sheet', article))
  }
  if (page.name === '16-review.md') worksheet(answers.find(d => d.querySelector('summary').textContent.includes('第一版委托')), page.name)
  if (page.name === 'DECISION.md') {
    worksheet(answers[0], page.name, ['我批准到哪一步', '哪一刻可能出错，成本怎么算', 'AI 要交什么证据，我才会改判'])
    decisionLab($('#topic-cutover', article))
  }
  if (page.name === 'REVIEW.md') worksheet($$('h2', article)[1], page.name)
}
