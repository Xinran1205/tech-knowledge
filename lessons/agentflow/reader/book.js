const { pages, chapters, groups, architecture = [], agentCourse } = JSON.parse($('#bundle').textContent)
const menu = $('#menu')
const panel = $('#toc')
const main = $('main')
const article = $('article')
const viewer = $('#viewer')
const narrow = matchMedia('(max-width: 900px)')
const number = n => String(n).padStart(2, '0')
let current, inSeries, outline = [], selected
const sections = $('#sections')
const wide = matchMedia('(min-width: 1270px)')
const route = $('#route')
const historyView = new Map()
history.scrollRestoration = 'manual'

// 每一道复习题只有一个正文回链。沿这条链接反向归入篇末，避免维护第二份答案。
const recap = new Map()
const bank = document.createElement('template')
bank.innerHTML = pages['PRINCIPLES.md']?.html || ''
for (const row of $$('details', bank.content)) {
  const file = $('a', row).getAttribute('href').slice(1).split('/')[0]
  if (!recap.has(file)) recap.set(file, [])
  recap.get(file).push(row)
}
for (const [file, questions] of recap) {
  pages[file].contents.push({ id:'recall', title:'本篇自测 · ' + questions.length + ' 题' })
}
function addRecap(page) {
  const rows = recap.get(page.name)
  if (!rows) return
  const section = document.createElement('section')
  section.className = 'recap'
  const heading = document.createElement('h2')
  heading.id = 'recall'
  heading.textContent = page.contents.at(-1).title
  section.append(heading, ...rows.map(row => row.cloneNode(true)))
  link('PRINCIPLES.md', '按主题复习全书', section)
  article.append(section)
}

// 逐题练习沿用篇末题目和答案，回到原文时仍可用浏览器后退复原同一道题。
const rehearsals = new Map()
function setupRehearsal(page) {
  const section = $('.recap', article)
  if (!section) return
  const items = $$('details', section)
  const head = document.createElement('div')
  head.className = 'practice-head'
  head.innerHTML = '<span>先说出结论，再改一个条件，看结论是否还成立。</span>' +
    '<button type="button">逐题练习</button>'
  $('#recall', section).after(head)
  const actions = document.createElement('div')
  actions.className = 'practice-actions'
  actions.innerHTML = '<span role="status"></span><button type="button">对照解答</button>' +
    '<button type="button">留到最后再练</button><button type="button">下一题</button>'
  items.at(-1).after(actions)
  const mode = $('button', head)
  const [reveal, retry, next] = $$('button', actions)
  const status = $('span', actions)
  let round = rehearsals.get(page.name)
  const item = () => round && items[round.queue[round.index]]
  function update() {
    const row = item()
    head.classList.toggle('practising', !!round)
    mode.textContent = round ? '看全部题' : '逐题练习'
    actions.hidden = !round
    items.forEach(e => { e.hidden = !!round && e !== row })
    if (!round) return
    status.textContent = row ? '第 ' + (round.index + 1) + ' / ' + round.queue.length + ' 题' :
      round.later.length ? '本轮结束。你留了 ' + round.later.length + ' 题，合上解答再讲一次。' : '本轮结束。下次换个例子，看看同一条判断还成立吗？'
    reveal.hidden = !row || row.open
    next.hidden = !!row && !row.open
    retry.hidden = row ? !row.open : !round.later.length
    retry.textContent = row ? '留到最后再练' : '重练留下的题'
    next.textContent = !row ? '再来一轮' : round.index + 1 === round.queue.length ? '结束本轮' : '下一题'
  }
  function present(queue) {
    if (queue) {
      round = {queue, index:0, later:[]}
      rehearsals.set(page.name, round)
    }
    const row = item()
    if (row) row.open = false
    update()
    const focus = row ? $('summary', row) : !retry.hidden ? retry : next
    focus.focus({preventScroll:true})
    $('#recall', section).scrollIntoView()
    progress()
  }
  const start = () => present(items.map((_, i) => i))
  mode.onclick = () => {
    if (!round) return start()
    rehearsals.delete(page.name)
    round = undefined
    update()
    progress()
  }
  reveal.onclick = () => {
    const row = item()
    row.open = true
    update()
    $('summary', row).focus({preventScroll:true})
  }
  retry.onclick = () => {
    if (!item()) return present(round.later)
    round.later.push(round.queue[round.index++])
    present()
  }
  next.onclick = () => {
    if (!item()) return start()
    round.index++
    present()
  }
  section.addEventListener('toggle', event => {
    if (event.target === item()) update()
  }, true)
  update()
}

function link(file, label, container, cls = '') {
  const a = document.createElement('a')
  a.textContent = label
  a.href = '#' + file
  a.className = cls
  container.append(a)
  return a
}
function directory() {
  const list = $('#list')
  list.replaceChildren()
  if (agentCourse) return courseDirectory(list)
  link('README.md', '全书导读', list, 'intro')
  link('PRINCIPLES.md', '原理与面试追问', list, 'intro')
  if (inSeries) {
    const label = document.createElement('h2')
    label.textContent = '整体架构专题'
    list.append(label)
    for (const file of architecture) {
      const item = link(file + '/series', pages[file].short, list)
      const n = document.createElement('span')
      n.textContent = number(pages[file].architecture)
      item.prepend(n)
    }
    link(current, '回到本篇在全书中的位置', list, 'appendix')
    return
  }
  for (const group of groups) {
    const h = document.createElement('h2')
    h.textContent = group.name
    list.append(h)
    for (const file of group.items) {
      const page = pages[file]
      const a = link(file, page.short, list)
      const num = document.createElement('span')
      num.textContent = page.order ? number(page.order) : page.architecture ? 'A' + page.architecture : page.example ? '例' + page.example : file === 'DECISION.md' ? '审' : file === 'PROOF.md' ? '验' : '练'
      if (page.architecture) a.classList.add('atlas')
      a.prepend(num)
    }
  }
  link('TRANSFER.md', '选读 · 六道迁移题', list, 'appendix')
  link('REVIEW.md', '评审练习纸', list, 'workbook')
}
function showPanel(open) {
  menu.setAttribute('aria-expanded', String(open))
  document.body.classList.toggle('expanded', open)
  panel.inert = !open
  main.inert = open && narrow.matches
  $('#scrim').hidden = !main.inert
  activeLink()
}
function activeLink() {
  const a = $('#list [aria-current]', panel)
  if (!a || panel.inert) return
  const box = a.getBoundingClientRect()
  const list = $('#list')
  const scroller = list.scrollHeight > list.clientHeight ? list : panel
  const bounds = scroller.getBoundingClientRect()
  if (box.top < Math.max(bounds.top,$('#lookup').getBoundingClientRect().bottom) + 8 || box.bottom > bounds.bottom - 15)
    scroller.scrollTop += box.top - bounds.top - scroller.clientHeight / 2
}
// 书签只在读者明确点击时保存一处正文位置。筛选词、答题和实验选择不写入存储。
// 两本书沿用各自的存储键和原格式，旧版离线页也能继续读。
const bookmarkKey = agentCourse ? 'agent-engineering:bookmark-v1' : 'agentflow-reader:bookmark-v1'
let pinned, noticeTimer
const pin = $('#pin')
const resume = $('#resume')
// 给原来的二级标题补上手写锚点后，已有网址和本机书签仍按原来的二级序号找它。
function headingId(page, parts) {
  const direct = page.contents.find(item => parts.includes(item.id))
  if (direct) return direct.id
  const part = parts.find(id => /^part-\d+$/.test(id))
  if (part) return page.contents.find(item => item.legacy === part)?.id
}
function readPin() {
  try {
    const raw = localStorage.getItem(bookmarkKey)
    if (!raw) return
    const [file, anchor = 'start'] = raw.split('/')
    const item = agentCourse ? {file:coursePage(file, anchor), id:anchor} : JSON.parse(raw)
    if (!item || !Object.hasOwn(pages, item.file)) return
    const page = pages[item.file]
    const { id, series } = item
    const target = id === 'start' || page.labs.some((_, i) => id === labId(i)) ? id : headingId(page, [id])
    if (target) return { file:page.name, id:target, series:!!series }
  } catch { /* 禁用存储或书签过期时，仍可在本次阅读中使用。 */ }
}
const labId = index => agentCourse ? 'lab' : 'lab-' + index
function sectionPath(file, series, id) {
  return file + (series && pages[file].architecture ? '/series' : '') + '/' + id
}
function updatePin() {
  const id = selected?.heading.id || 'start'
  const same = pinned?.file === current && pinned.id === id && !!pinned.series === inSeries
  pin.setAttribute('aria-pressed', String(same))
  pin.title = (same ? '移除书签' : pinned ? '将书签移到本节' : '在本机记住本节') + ' · ' + (selected?.a.textContent || pages[current].title)
  pin.setAttribute('aria-label', pin.title)
  $('span', pin).textContent = same ? '已记住' : '记住本节'
}
function showPin() {
  resume.hidden = !pinned
  const again = $('#again')
  if (again) again.hidden = !pinned
  if (!pinned) return
  const page = pages[pinned.file]
  const path = sectionPath(pinned.file, pinned.series, pinned.id)
  const title = page.short || (pinned.file === 'README.md' ? '全书导读' : page.title)
  const section = page.contents.find(c => c.id === pinned.id)?.title ||
    page.labs.find((_, i) => pinned.id === labId(i))
  resume.href = '#' + path
  resume.textContent = '继续读 · ' + title
  resume.title = section || title
  if (again) {
    again.href = resume.href
    again.textContent = '回到书签 · ' + title + (section ? ' / ' + section : '')
  }
}
pin.onclick = () => {
  const removing = pin.getAttribute('aria-pressed') === 'true'
  pinned = removing ? undefined : {file:current, id:selected?.heading.id || 'start', series:inSeries}
  let message = removing ? '已移除书签' : '已记住本节。在这台设备的目录中可以继续读。'
  try {
    if (pinned) {
      const path = pinned.id === 'start' ? current : sectionPath(current, inSeries, pinned.id)
      localStorage.setItem(bookmarkKey, agentCourse ? path : JSON.stringify(pinned))
    } else localStorage.removeItem(bookmarkKey)
  } catch {
    message = removing ? '已移除本次阅读的书签' : '浏览器限制存储。书签只在本次阅读中可用。'
  }
  showPin()
  updatePin()
  clearTimeout(noticeTimer)
  $('#notice').textContent = message
  noticeTimer = setTimeout(() => { $('#notice').textContent = '' }, 3200)
}
function intro() {
  const heading = $('h1', article)
  const lead = heading.nextElementSibling
  const opening = document.createElement('div')
  opening.className = 'opening'
  heading.before(opening)
  opening.append(heading, lead)
  if (agentCourse) courseCover(opening)
  else {
    opening.append($('#cover').content.cloneNode(true))
    const actions = $('.start-reading', opening)
    link(chapters[0], '从请求原理读起', actions, 'try-it')
    link('README.md/topic-together', '两本书怎样合读', actions)
    $('.sheet', article).classList.add('evidence-table')
  }
  const again = link('', '', opening)
  again.id = 'again'
  again.hidden = true
}
function chapterTools(page, path) {
  const old = $('.chapter-tools', article)
  old?.remove()
  const tools = document.createElement('nav')
  tools.className = 'chapter-tools'
  tools.setAttribute('aria-label', '本篇练习与图解')
  const figures = $$('figcaption', article).filter(el => !el.closest('details'))
  if (figures.length) link(path + '/' + figures[0].id, figures.length + ' 张图解', tools)
  if (page.labs.length) link(path + '/' + labId(0), '动手推演' + (page.labs.length > 1 ? ' × ' + page.labs.length : ''), tools)
  if (recap.has(page.name)) link(path + '/recall', '自测 ' + recap.get(page.name).length + ' 题', tools)
  if (tools.childElementCount && page.group) $('h1', article).after(tools)
}
function sectionList(page) {
  const path = page.name + (inSeries ? '/series' : '')
  $$('figcaption', article).forEach((e,i) => { e.id = 'figure-' + i })
  $$('.lab', article).forEach((e,i) => { e.id = labId(i) })
  // 直接进入实验时，给出原始条件所在的小节，避免靠猜测调参。
  let source = 'start'
  for (const el of $$('h2[id],h3[id]:not(.lab *),.lab', article)) {
    if (!el.matches('.lab')) { source = el.id; continue }
    $('.context', el)?.remove()
    const context = link(path + '/' + source, '回看题设', el, 'context')
    context.setAttribute('aria-label','回看题设 · ' + document.getElementById(source).textContent)
    el.prepend(context)
  }
  chapterTools(page, path)
  sections.replaceChildren()
  selected = undefined
  const caption = document.createElement('summary')
  caption.innerHTML = '本篇目录<span></span>'
  const fold = document.createElement('details')
  fold.append(caption)
  fold.open = wide.matches
  sections.append(fold)
  const contents = document.createElement('div')
  contents.className = 'section-list'
  fold.append(contents)
  outline = $$('h2[id],h3[id]:not(.lab *),.lab[id]', article).filter(e => !e.closest('details')).map(heading => {
    const lab = heading.matches('.lab')
    const text = lab ? $('h3', heading).textContent : heading.textContent
    const a = link(path + '/' + heading.id, text, contents, lab ? 'to-lab' : heading.matches('h3') ? 'sub' : '')
    heading.tabIndex = -1
    return { a, heading }
  })
  sections.hidden = !outline.length
  fold.ontoggle = () => {
    if (fold.open && !wide.matches && selected) contents.scrollTop = selected.a.offsetTop - 28
  }
  showPin()
  updatePin()
}
function progress() {
  // 短小节靠近页尾时无法滚到页首，仍应允许定位和收藏最后一节。
  const end = scrollY > 0 && scrollY + innerHeight >= document.documentElement.scrollHeight - 1
  const target = end && outline.find(({a, heading}) => a.hash === location.hash && heading.getBoundingClientRect().top >= 78)
  const active = target || outline.findLast(({heading}) => !heading.hidden && heading.getClientRects().length &&
    (end || heading.getBoundingClientRect().top <= 142))
  if (selected !== active) {
    selected?.a.removeAttribute('aria-current')
    active?.a.setAttribute('aria-current', 'location')
    selected = active
    $('summary span', sections).textContent = selected?.a.textContent || ''
    if (wide.matches && selected && !sections.matches(':hover,:focus-within')) {
      const box = selected.a.getBoundingClientRect()
      const bounds = sections.getBoundingClientRect()
      if (box.top < bounds.top || box.bottom > bounds.bottom) sections.scrollTop += box.top - bounds.top - 48
    }
    updatePin()
  }
  const range = document.documentElement.scrollHeight - innerHeight
  $('#progress').style.transform = 'scaleX(' + (range > 0 ? Math.min(1, Math.max(0, scrollY/range)) : 1) + ')'
}

// 回读由本次标签页的浏览历史复原，按历史条目区分同一篇内的多次跳转。
const visits = new Map()
let visit, nextVisit = Date.now()
function changeVisit() {
  const id = history.state?.readerVisit
  if (visit && id === visit) return // 搜索再次打开当前小节
  if (visit) {
    const el = document.activeElement
    const pos = { y:scrollY, query:$('.topic-search input', article)?.value }
    if (article.contains(el)) {
      const rect = el.getBoundingClientRect()
      if (rect.top < innerHeight && rect.bottom > $('header').offsetHeight) {
        // 换章会重建正文，记录同类元素中的位置，不保留整棵 DOM。
        pos.tag = el.localName
        pos.index = $$(pos.tag, article).indexOf(el)
        pos.top = rect.top
      }
    }
    visits.set(visit, pos)
  }
  if (visits.has(id)) {
    visit = id
    return visits.get(id)
  }
  try {
    visit = ++nextVisit
    history.replaceState({ ...history.state, readerVisit:visit }, '')
  } catch {
    // 浏览器限制历史写入时仍可按原有章节链接阅读。
    visit = undefined
  }
}
function restoreVisit(pos) {
  const search = $('.topic-search input', article)
  if (search && search.value !== pos.query) {
    search.value = pos.query || ''
    search.dispatchEvent(new Event('input', {bubbles:true}))
  }
  const el = pos.tag && $$(pos.tag, article)[pos.index]
  if (el?.matches('a')) {
    const answer = el.closest('details')
    if (answer) answer.open = true
  }
  if (el?.getClientRects().length) {
    if (el.tabIndex < 0) el.tabIndex = -1
    el.focus({ preventScroll:true })
    const top = Math.min(pos.top, innerHeight - 60)
    scrollBy(0, el.getBoundingClientRect().top - top)
  } else {
    main.focus({ preventScroll:true })
    scrollTo(0, pos.y)
  }
  progress()
}
function chapterLabel(page) {
  if (page.order) return '第 ' + number(page.order) + ' 章   /   ' + page.group
  if (agentCourse) return page.group
  if (page.architecture) return '整体架构　' + page.architecture + ' / ' + architecture.length
  if (page.example) return '案例 ' + page.example + '   /   ' + page.group
  return {
    'PRINCIPLES.md':'按主题复习', 'TRANSFER.md':'选读   /   六道迁移题',
    'PROOF.md':'验收练习   /   样本与证据', 'DECISION.md':'独立评审   /   复用和成本',
    'STUDIO.md':'白板课   /   从需求推到模块', 'README.md':'全书导读', 'REVIEW.md':'独立练习'
  }[page.name] || '写给备课者'
}
function navigate() {
  if (viewer.open) viewer.close()
  if (finder.open) finder.close()
  const returning = changeVisit()
  const [key, ...parts] = location.hash.slice(1).split('/')
  const file = Object.hasOwn(pages, key) ? key : 'README.md'
  const name = agentCourse ? coursePage(file, parts[0]) : file
  const page = pages[name]
  const series = !!page.architecture && parts.includes('series')
  const target = headingId(page, parts) ||
    parts.find(id => /^figure-\d+$/.test(id) || page.labs.some((_, i) => id === labId(i))) ||
    (name === 'PRINCIPLES.md' && parts.find(id => /^question-\d+$/.test(id))) ||
    (parts.includes('start') && 'start')
  if (name === current) {
    if (series !== inSeries) {
      // 切换路线不重建正文，保留实验参数和展开的回答。
      inSeries = series
      navigation(page)
      progress()
    } else {
      if (narrow.matches) showPanel(false)
      if (!target && !returning) scrollTo(0, 0)
    }
    if (returning) restoreVisit(returning)
    else if (target) jump(target)
    return
  }
  if (current) historyView.set(current, {
    y:scrollY, unfolded:$$('details', article).map(e => e.open),
    choices: new Map($$('.lab select', article).map(el => [el.name, el.value]))
  })
  const saved = historyView.get(name)
  current = name
  inSeries = series
  document.title = page.title + ' · ' + (agentCourse ? 'Agent 工程课' : 'AgentFlow 架构设计课')
  $('#where').textContent = page.short || (name === 'PRINCIPLES.md' ? page.title : '跟着一份报告学架构')
  $('.eyebrow').textContent = chapterLabel(page)
  article.innerHTML = page.html
  $('h1', article).id = 'start'
  addRecap(page)
  if (name === 'README.md') intro()
  $$('details', article).forEach((e,i) => { e.open = !!saved?.unfolded[i] })
  widgets(page, article)
  setupRehearsal(page)
  // 按表单顺序恢复上游条件和下游选择，例如先恢复收件证据，再恢复处置意见。
  if (saved) for (const el of $$('.lab select', article)) {
    if (!saved.choices.has(el.name)) continue
    el.value = saved.choices.get(el.name)
    el.dispatchEvent(new Event('change', {bubbles:true}))
  }
  navigation(page)
  main.focus({ preventScroll:true })
  if (returning) restoreVisit(returning)
  else if (target) jump(target)
  else scrollTo(0, saved?.y || 0)
  progress()
}
function navigation(page) {
  const name = page.name
  directory()
  if (architecture.length) {
    route.href = '#' + (inSeries ? name : (page.architecture ? name : architecture[0]) + '/series')
    route.textContent = inSeries ? '返回全书' : '架构连读'
  }
  for (const a of $$('a', panel)) {
    if (a.hash === '#' + name + (inSeries ? '/series' : '')) a.setAttribute('aria-current', 'page')
  }
  sectionList(page)
  for (const a of $$('.recap details a', article)) {
    const target = a.hash.split('/').at(-1)
    a.href = '#' + name + (inSeries ? '/series/' : '/') + target
  }
  if (name === 'PRINCIPLES.md') questionSearch(article)
  if (narrow.matches) showPanel(false)
  activeLink()
  const step = $('.step')
  step.replaceChildren()
  const sequence = inSeries ? architecture : chapters
  const index = sequence.indexOf(name)
  const before = index > 0 ? sequence[index-1] : 'README.md'
  const last = agentCourse ? 'README.md' : inSeries ? 'STUDIO.md' : 'REVIEW.md'
  const after = index < 0 ? sequence[0] : sequence[index+1] || last
  const path = key => key + (inSeries && pages[key].architecture ? '/series' : '')
  if (name !== 'README.md') link(path(before), '← ' + (pages[before].short || '全书导读'), step)
  link(path(after), (index >= 0 ? '' : '从头读起 · ') + (pages[after].short || '评审练习纸') + ' →', step)
}
function jump(id) {
  const element = document.getElementById(id)
  if (!element || !article.contains(element) || element.closest('details:not([open])') && !element.matches('details')) return
  if (!wide.matches) $('details', sections).open = false
  if (element.hidden && current === 'PRINCIPLES.md') $('.topic-search button', article).click()
  const focus = element.matches('details') ? $('summary',element) : element
  if (focus === element) element.tabIndex = -1
  focus.focus({ preventScroll:true })
  if (id === 'start') scrollTo(0, 0)
  else element.scrollIntoView()
  progress()
}
wide.addEventListener('change', () => { $('details', sections).open = wide.matches })
// 从长章中间调字号或收起目录时，保留正在读的段落，避免上方内容换行后跳到别的小节。
function keepParagraph(change) {
  const line = Math.max($('header').offsetHeight, wide.matches ? 0 : sections.getBoundingClientRect().bottom) + 12
  const anchor = scrollY > 0 && [...article.children].find(el => el.getBoundingClientRect().bottom > line)
  const top = anchor && anchor.getBoundingClientRect().top
  change()
  if (anchor) scrollBy(0, anchor.getBoundingClientRect().top - top)
  progress()
}
menu.onclick = () => {
  if (narrow.matches) showPanel(panel.inert)
  else keepParagraph(() => showPanel(panel.inert))
  if (!panel.inert && narrow.matches) ($('[aria-current]', panel) || $('a', panel)).focus()
}
$('#review').onclick = () => {
  const path = agentCourse ? '#REVIEW.md/lab' : '#REVIEW.md'
  if (narrow.matches) showPanel(false)
  if (location.hash === path) navigate()
  else location.hash = path
}
$('#scrim').onclick = () => showPanel(false)
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && !finder.open && narrow.matches && !panel.inert && !viewer.open) {
    showPanel(false)
    menu.focus()
  }
})
document.addEventListener('click', e => {
  const a = e.target.closest('a')
  if (!a || e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return
  if (a.hash === location.hash && a.hash.includes('/') && (a.closest('#sections,article') || a === resume)) {
    e.preventDefault()
    if (narrow.matches) showPanel(false)
    jump(a.hash.split('/').at(-1))
    return
  }
  if (a.classList.contains('skip') || (a.hash === location.hash && a.closest('#list'))) {
    e.preventDefault()
    if (narrow.matches) showPanel(false)
    main.focus({ preventScroll:true })
    scrollTo(0, 0)
  }
})
// 窄屏的本篇目录随正文移动。在目录之外点按或按 Escape 收起。
document.addEventListener('click', event => {
  if (!wide.matches && !sections.contains(event.target)) $('details', sections).open = false
})
sections.addEventListener('keydown', event => {
  if (event.key !== 'Escape' || wide.matches) return
  $('details', sections).open = false
  $('summary', sections).focus()
})
// 窄屏的字号工具移到目录中，同一组控件继续保留键盘状态。
const compact = matchMedia('(max-width: 540px)')
function moveFontTools() {
  const buttons = [$('#shrink'), $('#grow')]
  if (compact.matches) $('#mobile-type').append(...buttons)
  else $('#review').before(...buttons)
}
compact.addEventListener('change', moveFontTools)
moveFontTools()
let fontSize = parseInt(getComputedStyle(document.documentElement).getPropertyValue('--type'))
function font(delta) {
  fontSize = Math.min(23, Math.max(15, fontSize + delta))
  keepParagraph(() => document.documentElement.style.setProperty('--type', fontSize + 'px'))
  $('#grow').disabled = fontSize >= 23
  $('#shrink').disabled = fontSize <= 15
}
$('#grow').onclick = () => font(1)
$('#shrink').onclick = () => font(-1)

// 只显示图中直接相邻的箭头，方向的含义由这张图的图题和说明给出。
function traceFigure(graph, center) {
  const select = $('#trace-node')
  const list = $('#connections')
  const points = new Map($$('[data-point]',graph).map(el => [el.dataset.point,el]))
  const labels = new Map($$('.edgeLabel [data-id]', graph).map(el => [el.dataset.id,el.closest('.edgeLabel')]))
  const edges = $$('.edgePaths path[data-from]',graph)
  function name(el) {
    const lines = $$('.text-outer-tspan',el)
    return (lines.length ? lines.map(line => line.textContent).join(' · ') : el.textContent).trim()
  }
  select.replaceChildren(new Option('全部节点 · 可点图选择', ''))
  for (const [key,node] of points) select.add(new Option(name(node), key))
  $('#trace-picker').hidden = !points.size

  function follow(key, clear = false) {
    select.value = key
    list.replaceChildren()
    const keep = new Set([key])
    for (const edge of edges) {
      const {id,from,to} = edge.dataset
      const label = labels.get(id)
      const adjacent = from === key || to === key
      edge.classList.toggle('tracing', adjacent)
      edge.classList.toggle('faded', !!key && !adjacent)
      label?.classList.toggle('faded', !!key && !adjacent)
      if (!adjacent) continue
      const target = from === key ? to : from
      keep.add(target)
      const row = document.createElement('div')
      const direction = document.createElement('b')
      direction.textContent = from === key ? '指向' : '来自'
      const button = document.createElement('button')
      button.type = 'button'
      button.textContent = name(points.get(target))
      if (label && name(label)) {
        const hint = document.createElement('span')
        hint.textContent = name(label)
        button.append(hint)
      }
      button.onclick = () => { follow(target); select.focus({preventScroll:true}) }
      row.append(direction,button)
      list.append(row)
    }
    for (const [id,node] of points) {
      node.classList.toggle('faded', !!key && !keep.has(id))
      node.classList.toggle('tracing', id === key)
    }
    list.hidden = !list.childElementCount
    list.scrollTop = 0
    if (!clear) center(points.get(key))
  }
  select.onchange = () => follow(select.value)
  graph.onclick = event => {
    const key = event.target.closest('[data-point]')?.dataset.point
    if (key) follow(select.value === key ? '' : key)
  }
  return () => {
    graph.onclick = select.onchange = null
    follow('', true)
  }
}

// 移动原图，避免重复 SVG id。原处保留等比例空间，翻图后仍能回到最初读到的段落。
function setupFigures() {
  const canvas = $('.canvas', viewer)
  const info = $('#figure-info')
  const notes = $('#figure-notes')
  const toggle = $('#toggle-notes')
  const full = $('#full-screen')
  // 浏览器只允许普通元素请求全屏。保留原生对话框的焦点和退出行为。
  const root = document.documentElement
  let entered = false
  full.hidden = !document.fullscreenEnabled
  document.addEventListener('fullscreenchange', () => {
    if (!document.fullscreenElement) entered = false
    full.textContent = document.fullscreenElement ? '退出全屏' : '全屏'
  })
  function leaveFullScreen() {
    if (entered && document.fullscreenElement === root) document.exitFullscreen().catch(() => {})
  }
  full.onclick = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else {
        await root.requestFullscreen()
        entered = true
        if (!viewer.open) leaveFullScreen()
      }
    } catch {
      full.textContent = '无法全屏'
      full.disabled = true
    }
  }
  function showNotes(open) {
    toggle.setAttribute('aria-expanded', String(open))
    toggle.textContent = open ? '收起讲解' : '展开讲解'
  }
  toggle.onclick = () => showNotes(toggle.getAttribute('aria-expanded') !== 'true')
  $('#read-figure').onclick = () => {
    const id = $('figcaption', figures[index]).id
    viewer.close()
    const hash = '#' + sectionPath(current, inSeries, id)
    if (location.hash === hash) jump(id)
    else location.hash = hash
  }
  const prev = $('#prev-figure'), next = $('#next-figure')
  const minus = $('#minus'), plus = $('#plus')
  let figures, index, graph, space, scale, fitting, drag, untrace, autoZoom

  function restore() {
    if (!graph) return
    endDrag()
    untrace()
    untrace = null
    graph.style.removeProperty('width')
    space.replaceWith(graph)
    graph = space = null
  }
  function resize(zoom, point) {
    const { width, height } = graph.viewBox.baseVal
    const fit = Math.max(.01, Math.min(1.8, (canvas.offsetWidth - 20) / width, (canvas.offsetHeight - 20) / height))
    const min = Math.min(.5, fit)
    fitting = zoom === 'fit'
    // 按钮围绕视野中心缩放，双击则以读者指向的节点为中心。
    const before = graph.getBoundingClientRect()
    const bounds = canvas.getBoundingClientRect()
    const x = (point?.clientX ?? bounds.left + canvas.clientWidth / 2) - before.left
    const y = (point?.clientY ?? bounds.top + canvas.clientHeight / 2) - before.top
    scale = fitting ? fit : Math.max(min, Math.min(4, zoom))
    graph.style.width = width * scale + 'px'
    const after = graph.getBoundingClientRect()
    canvas.scrollTo(fitting ? 0 : x / before.width * after.width - canvas.clientWidth / 2,
      fitting ? 0 : y / before.height * after.height - canvas.clientHeight / 2)
    canvas.classList.toggle('pannable', canvas.scrollWidth > canvas.clientWidth || canvas.scrollHeight > canvas.clientHeight)
    $('#zoom-level').textContent = Math.round(scale * 100) + '%'
    minus.disabled = scale <= min
    plus.disabled = scale >= 4
  }
  function show(i) {
    if (!figures[i]) return
    restore()
    index = i
    const figure = figures[i]
    graph = $('svg', figure)
    const { width, height } = graph.viewBox.baseVal
    space = document.createElement('div')
    space.style.aspectRatio = width + ' / ' + height
    space.style.maxWidth = graph.style.maxWidth
    graph.replaceWith(space)
    canvas.append(graph)
    autoZoom = false
    untrace = traceFigure(graph, node => {
      if (node) {
        showNotes(true)
        notes.scrollTop = 0
        const picker = $('#trace-picker')
        const row = $('#connections>div')
        if (row && row.getBoundingClientRect().bottom > notes.getBoundingClientRect().bottom)
          notes.scrollTop = picker.getBoundingClientRect().top - notes.getBoundingClientRect().top - 12
      }
      // 高窄图缩成全图时节点只有几像素，点选后恢复可读字号并居中。
      if (node && fitting && scale < 1) {
        resize(1)
        autoZoom = true
      }
      if (!node && autoZoom) resize('fit')
      node?.scrollIntoView({block:'center',inline:'center'})
    })
    const lead = figure.previousElementSibling
    const prompt = $('#figure-lead')
    prompt.hidden = !lead?.matches('p,h2,h3')
    if (!prompt.hidden) {
      const text = lead.textContent.trim()
      $('strong', prompt).textContent = text.endsWith('？') ? '带着问题看图' : '读图背景'
      $('p', prompt).textContent = text
    }
    notes.scrollTop = 0
    $('#caption').textContent = $('figcaption', figure).firstChild.textContent
    $('#figure-desc').textContent = $('desc', graph).textContent
    info.scrollTop = 0
    $('#figure-count').textContent = (i + 1) + ' / ' + figures.length
    prev.disabled = i === 0
    next.disabled = i === figures.length - 1
    if (!viewer.open) {
      info.open = false
      viewer.showModal()
    }
    resize('fit')
    canvas.focus({ preventScroll:true })
  }
  article.addEventListener('click', e => {
    const button = e.target.closest('[data-zoom]') || e.target.closest('figure svg')?.closest('figure').querySelector('[data-zoom]')
    if (!button) return
    // 不从相邻图跳进尚未展开的答案。
    figures = $$('figure', article).filter(figure => !figure.closest('details:not([open])'))
    button.focus({ preventScroll:true })
    show(figures.indexOf(button.closest('figure')))
  })
  // 切章会先关闭弹窗。旧的 close 事件可能晚于读者再次打开另一张图。
  viewer.addEventListener('beforetoggle', e => { if (e.newState === 'closed') restore() })
  viewer.onclose = () => {
    if (viewer.open) return
    restore()
    leaveFullScreen()
    figures = null
  }
  new ResizeObserver(() => {
    if (viewer.open && graph) resize(fitting ? 'fit' : scale)
  }).observe(canvas, { box:'border-box' })

  prev.onclick = () => show(index - 1)
  next.onclick = () => show(index + 1)
  function manualZoom(zoom, event) {
    autoZoom = false
    resize(zoom, event)
  }
  minus.onclick = () => manualZoom(scale / 1.25)
  plus.onclick = () => manualZoom(scale * 1.25)
  $('#fit').onclick = () => manualZoom('fit')
  $('#actual').onclick = () => manualZoom(1)
  $('#dismiss').onclick = () => viewer.close()
  const keys = new Map([['[', prev], [']', next], ['-', minus], ['+', plus], ['=', plus],
    ['0', $('#fit')], ['1', $('#actual')]])
  viewer.onkeydown = e => {
    if (e.ctrlKey || e.altKey || e.metaKey || e.isComposing || !keys.has(e.key) ||
        (e.target.matches('select') && !['[',']'].includes(e.key))) return
    e.preventDefault()
    keys.get(e.key).click()
  }
  canvas.ondblclick = e => {
    if (!e.target.closest('[data-point]')) manualZoom(fitting ? Math.max(1, scale * 2) : 'fit', e)
  }
  // 触屏使用浏览器原生滚动和缩放，鼠标支持按住平移。
  canvas.onpointerdown = e => {
    if (e.pointerType === 'touch' || e.button || !canvas.classList.contains('pannable')) return
    drag = { startX:e.clientX, startY:e.clientY, x:canvas.scrollLeft, y:canvas.scrollTop }
  }
  canvas.onpointermove = e => {
    if (!drag || !e.buttons) return
    const dx = e.clientX - drag.startX, dy = e.clientY - drag.startY
    if (!canvas.hasPointerCapture(e.pointerId)) {
      if (Math.hypot(dx,dy) < 5) return
      canvas.setPointerCapture(e.pointerId)
      canvas.classList.add('dragging')
    }
    canvas.scrollTo(drag.x - dx, drag.y - dy)
  }
  function endDrag() {
    drag = null
    canvas.classList.remove('dragging')
  }
  canvas.onlostpointercapture = canvas.onpointerup = canvas.onpointercancel = endDrag
}
setupFigures()
narrow.addEventListener('change', () => showPanel(!narrow.matches))
addEventListener('scroll', progress, { passive:true })
addEventListener('resize', progress)
addEventListener('hashchange', navigate)
article.addEventListener('toggle', progress, true)
const finder = $('#finder')
const openFinder = setupFinder(finder, pages, agentCourse ? chapters :
  ['README.md', ...chapters, 'TRANSFER.md', 'REVIEW.md', 'PRINCIPLES.md'])
$('#mobile-search').onclick = () => openFinder('text')
for (const b of $$('[data-browse]')) b.onclick = () => openFinder(b.dataset.browse)
pinned = readPin()
showPanel(!narrow.matches)
navigate()
