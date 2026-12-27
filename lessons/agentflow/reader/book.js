const { pages, chapters, groups, architecture } = JSON.parse($('#bundle').textContent)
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
bank.innerHTML = pages['PRINCIPLES.md'].html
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
  const a = $('[aria-current]', panel)
  if (!a || panel.inert) return
  const box = a.getBoundingClientRect()
  const bounds = panel.getBoundingClientRect()
  if (box.top < $('#lookup').getBoundingClientRect().bottom + 8 || box.bottom > bounds.bottom - 15)
    panel.scrollTop = Math.max(0, a.offsetTop - panel.clientHeight / 2)
}
function sectionList(page) {
  sections.replaceChildren()
  selected = undefined
  const caption = document.createElement('summary')
  caption.textContent = '本篇目录'
  const fold = document.createElement('details')
  fold.append(caption)
  fold.open = wide.matches
  sections.append(fold)
  const path = page.name + (inSeries ? '/series' : '')
  outline = page.contents.map(({ id, title }) => {
    const a = link(path + '/' + id, title, fold)
    const heading = document.getElementById(id)
    heading.tabIndex = -1
    return { a, heading }
  })
  sections.hidden = !outline.length
}
function progress() {
  const active = outline.findLast(item => !item.heading.hidden && item.heading.getBoundingClientRect().top <= 116)
  if (selected !== active) {
    selected?.a.removeAttribute('aria-current')
    active?.a.setAttribute('aria-current', 'location')
    selected = active
  }
  const range = document.documentElement.scrollHeight - innerHeight
  $('#progress').style.transform = 'scaleX(' + (range > 0 ? Math.min(1, Math.max(0, scrollY/range)) : 1) + ')'
}
function navigate() {
  if (viewer.open) viewer.close()
  if (finder.open) finder.close()
  const [key, ...parts] = location.hash.slice(1).split('/')
  const name = Object.hasOwn(pages, key) ? key : 'README.md'
  const page = pages[name]
  const series = !!page.architecture && parts.includes('series')
  const section = parts.find(id => /^part-\d+$/.test(id))
  const target = page.topics.find(id => parts.includes(id)) ||
    (name === 'PRINCIPLES.md' && parts.find(id => /^question-\d+$/.test(id))) ||
    (parts.includes('start') && 'start') ||
    (recap.has(name) && parts.includes('recall') && 'recall') ||
    (section && page.contents[Number(section.slice(5))]?.id)
  if (name === current) {
    if (series !== inSeries) {
      // 切换路线不重建正文，保留实验参数和展开的回答。
      inSeries = series
      navigation(page)
      progress()
    } else {
      if (narrow.matches) showPanel(false)
      if (!target) scrollTo(0, 0)
    }
    if (target) jump(target)
    return
  }
  if (current) historyView.set(current, {
    y:scrollY, unfolded:$$('details', article).map(e => e.open),
    choices: new Map($$('.lab select', article).map(el => [el.name, el.value]))
  })
  const saved = historyView.get(name)
  current = name
  inSeries = series
  document.title = page.title + ' · AgentFlow 架构设计课'
  $('#where').textContent = page.short || (name === 'PRINCIPLES.md' ? page.title : '跟着一份报告学架构')
  $('.eyebrow').textContent = page.architecture ? '整体架构　' + page.architecture + ' / ' + architecture.length : page.order ? '第 ' + number(page.order) + ' 章   /   ' + page.group :
    page.example ? '案例 ' + page.example + '   /   ' + page.group : name === 'PRINCIPLES.md' ? '按主题复习' : name === 'TRANSFER.md' ? '选读   /   六道迁移题' : name === 'PROOF.md' ? '验收练习   /   样本与证据' : name === 'DECISION.md' ? '独立评审   /   复用和成本' : name === 'STUDIO.md' ? '白板课   /   从需求推到模块' : name === 'README.md' ? '全书导读' : name === 'REVIEW.md' ? '独立练习' : '写给备课者'
  article.innerHTML = page.html
  $('h1', article).id = 'start'
  addRecap(page)
  for (const table of $$('table', article)) {
    const rail = document.createElement('div')
    rail.className = 'sheet'
    table.before(rail)
    rail.append(table)
    rail.tabIndex = 0
    rail.setAttribute('role', 'region')
    rail.setAttribute('aria-label', '数据表，可横向滚动')
  }
  $$('details', article).forEach((e,i) => { e.open = !!saved?.unfolded[i] })
  widgets(page, article)
  // 按表单顺序恢复上游条件和下游选择，例如先恢复收件证据，再恢复处置意见。
  if (saved) for (const el of $$('.lab select', article)) {
    if (!saved.choices.has(el.name)) continue
    el.value = saved.choices.get(el.name)
    el.dispatchEvent(new Event('change', {bubbles:true}))
  }
  navigation(page)
  main.focus({ preventScroll:true })
  if (target) jump(target)
  else scrollTo(0, saved?.y || 0)
  progress()
}
function navigation(page) {
  const name = page.name
  directory()
  route.href = '#' + (inSeries ? name : (page.architecture ? name : architecture[0]) + '/series')
  route.textContent = inSeries ? '返回全书' : '架构连读'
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
  const after = index >= 0 ? sequence[index+1] || (inSeries ? 'STUDIO.md' : 'REVIEW.md') : sequence[0]
  const path = key => key + (inSeries && pages[key].architecture ? '/series' : '')
  if (name !== 'README.md') link(path(before), '← ' + (pages[before].short || '全书导读'), step)
  link(path(after), (index >= 0 ? '' : '从头读起 · ') + (pages[after].short || '评审练习纸') + ' →', step)
}
function jump(id) {
  const element = document.getElementById(id)
  if (!element) return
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
menu.onclick = () => {
  showPanel(panel.inert)
  if (!panel.inert && narrow.matches) ($('[aria-current]', panel) || $('a', panel)).focus()
}
$('#review').onclick = () => { location.hash = 'REVIEW.md'; if (narrow.matches) showPanel(false) }
$('#scrim').onclick = () => showPanel(false)
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && !finder.open && narrow.matches && !panel.inert && !viewer.open) {
    showPanel(false)
    menu.focus()
  }
})
document.addEventListener('click', e => {
  const a = e.target.closest('a')
  if (!a) return
  if ((a.closest('#sections') || a.closest('.recap')) && a.hash === location.hash && a.hash.includes('/')) {
    e.preventDefault()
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
let fontSize = 18
function font(delta) {
  fontSize = Math.min(23, Math.max(15, fontSize + delta))
  document.documentElement.style.setProperty('--type', fontSize + 'px')
  $('#grow').disabled = fontSize >= 23
  $('#shrink').disabled = fontSize <= 15
  progress()
}
$('#grow').onclick = () => font(1)
$('#shrink').onclick = () => font(-1)

// 移动原图，避免同时出现两组相同的 SVG id 与箭头引用。
const canvas = $('.canvas')
let graph, home, scale
function resizeDiagram(factor) {
  scale = Math.min(4, Math.max(.5, scale * factor))
  graph.style.width = Math.round(scale * Number(graph.dataset.width)) + 'px'
  $('#minus').disabled = scale <= .5
  $('#plus').disabled = scale >= 4
}
article.addEventListener('click', e => {
  const button = e.target.closest('[data-zoom]')
  if (!button) return
  home = button.closest('figure')
  graph = $('svg', home)
  $('#caption').textContent = $('figcaption', home).firstChild.textContent
  canvas.append(graph)
  viewer.showModal()
  scale = Math.max(1, Math.min(1.6, (canvas.clientWidth - 30)/Number(graph.dataset.width)))
  resizeDiagram(1)
  canvas.scrollTo(0, 0)
})
$('#minus').onclick = () => resizeDiagram(.8)
$('#plus').onclick = () => resizeDiagram(1.25)
$('#dismiss').onclick = () => viewer.close()
viewer.onclose = () => {
  graph.style.removeProperty('width')
  home.append(graph)
}
narrow.addEventListener('change', () => showPanel(!narrow.matches))
addEventListener('scroll', progress, { passive:true })
addEventListener('resize', progress)
addEventListener('hashchange', navigate)
article.addEventListener('toggle', progress, true)
const finder = $('#finder')
setupFinder(finder, pages, chapters)
showPanel(!narrow.matches)
navigate()
