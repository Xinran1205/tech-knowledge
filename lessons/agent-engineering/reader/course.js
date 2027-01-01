'use strict'
const $ = (selector, root=document) => root.querySelector(selector)
const all = (selector, root=document) => [...root.querySelectorAll(selector)]
const pages = JSON.parse($('#bundle').textContent)
const article = $('article'), finder = $('#finder'), viewer = $('#viewer')
const narrow = matchMedia('(max-width:900px)'), wide = matchMedia('(min-width:1270px)')
const byFile = name => pages.find(p => p.file === name)
const mark = 'agent-engineering:bookmark-v1'
let current, outline, spot, timer, pinned = '', size = 18
try { pinned = localStorage.getItem(mark) || '' } catch {}
function link(root,path,label,cls='') {
  const el = document.createElement('a')
  el.href = '#' + path
  el.textContent = label
  el.className = cls
  root.append(el)
  return el
}
function panel(open) {
  $('#menu').setAttribute('aria-expanded',open)
  $('#toc').inert = !open
  $('main').inert = open && narrow.matches
  $('#scrim').hidden = !$('main').inert
  document.body.classList.toggle('expanded',open)
}
function message(text) {
  clearTimeout(timer)
  $('#notice').textContent = text
  timer = setTimeout(() => $('#notice').textContent = '',2600)
}
function bookmark() {
  const [name,id] = pinned.split('/')
  const page = byFile(name)
  const valid = page && (!id || page.headings.includes(id) || (id === 'lab' && page.lab))
  $('#resume').hidden = !valid
  if (valid) {
    $('#resume').href = '#' + pinned
    $('#resume').textContent = '接着读　' + page.short
  }
  $('#pin').setAttribute('aria-pressed',String(pinned === spot))
}
$('#pin').onclick = () => {
  pinned = pinned === spot ? '' : spot
  bookmark()
  try {
    localStorage.setItem(mark,pinned)
    message(pinned ? '已记住这一节，再按一次取消。' : '已取消书签。')
  } catch { message('无法使用浏览器存储，书签仅在此页有效。') }
}
$('#menu').onclick = () => panel($('#toc').inert)
$('#scrim').onclick = () => panel(false)
narrow.onchange = () => panel(!narrow.matches)
panel(!narrow.matches)
for (const [i,p] of pages.entries()) {
  if (p.group !== pages[i-1]?.group) {
    const h = document.createElement('h2')
    h.textContent = p.group
    $('#list').append(h)
  }
  const a = link($('#list'),p.file,p.short)
  if (/^\d/.test(p.file)) {
    const n = document.createElement('span')
    n.textContent = p.file.slice(0,2)
    a.prepend(n)
  } else a.className = 'intro'
}
function cover() {
  const box = document.createElement('div')
  box.className = 'opening'
  const title = $('h1',article)
  const lead = title.nextElementSibling
  title.before(box)
  box.append(title,lead)
  box.insertAdjacentHTML('beforeend',
    '<svg class="report-map" aria-hidden="true" viewBox="0 0 210 180" fill="none">' +
    '<rect x="18" y="15" width="129" height="71" rx="7" fill="white" stroke="#678eb6" stroke-width="2"/>' +
    '<path d="M33 33h54M33 43h90M33 53h49" stroke="#b7cfe6" stroke-width="3" stroke-linecap="round"/>' +
    '<rect x="61" y="95" width="129" height="70" rx="7" fill="#fff" stroke="#18776c" stroke-width="2"/>' +
    '<path d="M77 113h83m-83 10h51" stroke="#9ccbc6" stroke-width="3" stroke-linecap="round"/>' +
    '<path d="M21 75v50q0 12 12 12h25m-11-8 11 8-11 8" stroke="#3175a2" stroke-width="2.5"/>' +
    '<g font-size="25" font-family="Consolas,monospace" font-weight="bold"><text x="89" y="75" fill="#185f99">2.0</text>' +
    '<text x="76" y="152" fill="#08766b">2.1</text></g>' +
    '<g stroke="#174d73" stroke-width="6"><circle cx="161" cy="61" r="27" fill="#ffffffba"/><path d="m181 81 20 20" stroke-linecap="round"/></g>' +
    '<path d="M153 54a9 9 0 1 1 15 7q-6 4-6 7m0 6v1" stroke="#18776c" stroke-width="4" stroke-linecap="round"/></svg>')
  const actions = document.createElement('div')
  actions.className = 'start-reading'
  link(actions,'01-task.md','从第一章开始','try-it')
  link(actions,'README.md/start-here','试做开篇题')
  box.append(actions)
}
function display(page) {
  current = page
  document.title = page.title + ' · Agent 工程课'
  $('#where').textContent = page.short
  const idx = pages.indexOf(page)
  $('.eyebrow').textContent = (/^\d/.test(page.file) ? '第 ' + Number(page.file.slice(0,2)) + ' 章　/　' : '') + page.group
  article.innerHTML = page.html
  if (!idx) cover()
  if (page.lab) $('#'+page.lab[0],article).before(exercise(page))
  const figures = all('figure',article)
  figures.forEach((fig,i) => {
    fig.id = 'figure-'+i
    $('button',fig).onclick = () => viewFigure(i)
    $('svg',fig).onclick = () => viewFigure(i)
  })
  if (figures.length || page.lab) {
    const tools = document.createElement('nav')
    tools.className = 'chapter-tools'
    tools.setAttribute('aria-label','本篇练习与图解')
    if (figures.length) link(tools,page.file+'/figure-0',figures.length+' 张图解')
    if (page.lab) link(tools,page.file+'/lab',page.lab[1])
    $('h1',article).after(tools)
  }
  $('#sections').innerHTML = '<details><summary>本篇目录<span></span></summary><div class="section-list"></div></details>'
  const sections = $('#sections details')
  sections.open = wide.matches
  const list = $('.section-list',sections)
  outline = all('h2[id],h3[id]:not(#lab-title),section.lab',article).map(el => {
    const item = link(list,page.file + '/' + el.id,el.id === 'lab' ? '动手推演' : el.textContent,
      el.matches('h3') ? 'sub' : '')
    return {el,item}
  })
  for (const a of all('#list a')) {
    if (a.hash === '#'+page.file) a.setAttribute('aria-current','page')
    else a.removeAttribute('aria-current')
  }
  $('.step').replaceChildren()
  if (idx) link($('.step'),pages[idx-1].file,'← '+pages[idx-1].short)
  const next = pages[idx+1] || pages[0]
  link($('.step'),next.file,next.short+' →')
}
wide.onchange = () => $('#sections details').open = wide.matches
function navigate() {
  const [name,id] = location.hash.slice(1).split('/')
  const page = byFile(name) || pages[0]
  if (narrow.matches) panel(false)
  if (viewer.open) viewer.close()
  if (finder.open) finder.close()
  if (page !== current) display(page)
  if (!wide.matches) $('#sections details').open = false
  const target = id && document.getElementById(id)
  if (target && article.contains(target)) {
    target.tabIndex = -1
    target.focus({preventScroll:true})
    target.scrollIntoView()
  } else {
    $('main').focus({preventScroll:true})
    window.scrollTo(0,0)
  }
  scrollState()
}
let scheduled = false
function scrollState() {
  scheduled = false
  const max = document.documentElement.scrollHeight - innerHeight
  // 页尾的小节可能永远滚不到顶栏下方，优先保留读者明确跳转的落点。
  const end = max > 0 && scrollY >= max - 1
  const at = end
    ? outline.find(({el,item}) => item.hash === location.hash && el.getBoundingClientRect().top >= 78) || outline.at(-1)
    : outline.findLast(({el}) => el.getBoundingClientRect().top < 124)
  const progress = max > 0 ? Math.min(1,scrollY/max) : 1
  const here = $('#sections summary span')
  const label = at?.item.textContent || ''
  if (here.textContent !== label) here.textContent = label
  for (const entry of outline) {
    if (entry === at) entry.item.setAttribute('aria-current','location')
    else entry.item.removeAttribute('aria-current')
  }
  $('#progress').style.transform = 'scaleX(' + progress + ')'
  spot = current.file + (at ? '/'+at.el.id : '')
  bookmark()
}
function refresh() { if (!scheduled) { scheduled = true; requestAnimationFrame(scrollState) } }
window.addEventListener('scroll',refresh,{passive:true})
window.addEventListener('resize',refresh)
article.addEventListener('toggle',refresh,true)
window.addEventListener('hashchange',navigate)
document.addEventListener('click',e => {
  const a = e.target.closest('a')
  if (!a || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return
  if (a.hash === '#body') {
    e.preventDefault()
    $('main').focus()
  } else if (a.hash && a.hash === location.hash) {
    e.preventDefault()
    navigate()
  }
})
$('#review').onclick = () => { location.hash = 'REVIEW.md/lab'; navigate() }
for (const [id,delta] of [['#grow',1],['#shrink',-1]]) $(id).onclick = () => {
  const first = all('article h1,article p,article h2,article .sheet,article .lab').find(el => el.getBoundingClientRect().bottom >= 90)
  const top = first?.getBoundingClientRect().top
  size = Math.max(15,Math.min(24,size+delta))
  document.documentElement.style.setProperty('--type',size + 'px')
  $('#grow').disabled = size === 24
  $('#shrink').disabled = size === 15
  if (first) window.scrollBy(0,first.getBoundingClientRect().top-top)
  refresh()
}

// 只索引静态题面与正文。草稿、交互选项和折叠答案均不进入检索。
const catalog = {text:[],figures:[],labs:[]}
for (const page of pages) {
  const template = document.createElement('template')
  template.innerHTML = page.html
  const content = template.content
  for (const d of all('details',content)) d.replaceWith($('summary',d))
  all('figure',content).forEach((fig,i) => {
    const lines = all('svg desc,svg text',fig).map(el=>el.textContent.trim())
    catalog.figures.push({page,id:'figure-'+i,title:$('figcaption',fig).firstChild.textContent,lines})
    fig.remove()
  })
  if (page.lab) catalog.labs.push({page,id:'lab',title:page.lab[1]})
  let group
  for (const el of all('h1,h2,h3,p,li,tr,summary,pre',content)) {
    if (el.matches('h1,h2,h3')) {
      group = {page,id:el.id,title:el.textContent,lines:[]}
      catalog.text.push(group)
    } else group.lines.push(el.textContent.trim().replace(/\s+/g,' '))
  }
}
let mode = 'text'
const query = $('#finder input'), results = $('#finder nav')
function excerpt(lines,words) {
  let best, score = 0
  for (const line of lines) {
    const lower = line.toLowerCase()
    const hits = words.filter(w => lower.includes(w))
    if (!hits.length) continue
    // 多词同现优先。分散在不同图节点或段落时，先展示更具体的长词。
    if (hits.length > score || (hits.length === score && hits[0].length > best.word.length)) {
      score = hits.length
      best = {line,word:hits[0],start:lower.indexOf(hits[0])}
      if (score === words.length) break
    }
  }
  if (!best) return
  const {line,word,start} = best
  const span = document.createElement('span'), mark = document.createElement('mark')
  const end = start + word.length
  mark.textContent = line.slice(start,end)
  span.append((start > 18 ? '…' : '') + line.slice(Math.max(0,start-18),start),
    mark,line.slice(end,end+60) + (end+60 < line.length ? '…' : ''))
  return span
}
function search() {
  results.replaceChildren()
  const words = query.value.toLowerCase().trim().split(/\s+/).filter(Boolean).sort((a,b)=>b.length-a.length)
  const hint = $('#finder small')
  if (!words.length && mode === 'text') {
    hint.textContent = '输入主题或原文。搜索范围不含折叠答案和草稿。'
    return
  }
  for (const {page,id,title,lines=[]} of catalog[mode]) {
    const text = [page.short,title,...lines].join(' ').toLowerCase()
    if (!words.every(w => text.includes(w))) continue
    const item = link(results,page.file+(id ? '/'+id : ''),'')
    const name = document.createElement('small')
    name.textContent = page.short
    const heading = document.createElement('strong')
    heading.textContent = title
    item.append(name,heading)
    const span = words.length && excerpt(lines,words)
    if (span) item.append(span)
  }
  hint.textContent = results.childElementCount ? '共 '+results.childElementCount+' 项，按 Enter 打开第一项。' : '未找到，试试减少关键词。'
  results.scrollTop = 0
}
function lookup(next) {
  mode = next
  query.value = ''
  query.placeholder = {text:'用空格分词，如“调用 分支”…',figures:'搜图名、说明或节点，如“审计 readReceipt”…',labs:'输入题目，如“恢复”…'}[mode]
  $('.suggestions',finder).hidden = mode !== 'text'
  all('[data-mode]',finder).forEach(b=>b.setAttribute('aria-pressed',b.dataset.mode===mode))
  search()
  if (!finder.open) finder.showModal()
  query.focus()
}
for (const b of all('[data-mode],[data-browse]')) b.onclick = () => lookup(b.dataset.mode || b.dataset.browse)
for (const b of all('.suggestions button')) b.onclick = () => { query.value = b.textContent; search(); query.focus() }
$('#lookup').onclick = $('#mobile-search').onclick = () => lookup('text')
$('#finder .toolbar button').onclick = () => finder.close()
results.onclick = e => { if (e.target.closest('a')) finder.close() }
query.oninput = search
finder.onkeydown = e => {
  if (e.isComposing) return
  if (e.key === 'Escape') {
    e.preventDefault()
    e.stopPropagation()
    finder.close()
    return
  }
  if (e.key === 'Enter' && e.target === query) $('a',results)?.click()
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault()
    const row = e.target.closest('a')
    if (e.key === 'ArrowDown') (row ? row.nextElementSibling : $('a',results))?.focus()
    else (row?.previousElementSibling || query).focus()
  }
}

let index = 0, original = 0, zoom = 1
const canvas = $('.canvas')
function scale(n) {
  zoom = Math.min(4,Math.max(.1,n))
  $('svg',canvas).style.width = original*zoom + 'px'
  $('#zoom-level').textContent = Math.round(zoom*100)+'%'
}
function fit() {
  const {width,height} = $('svg',canvas).viewBox.baseVal
  scale(Math.min((canvas.clientWidth-24)/width,(canvas.clientHeight-24)/height,1.5))
}
function viewFigure(i) {
  const figs = all('figure',article)
  index = (i+figs.length)%figs.length
  const fig = figs[index]
  const svg = $('svg',fig)
  if (!viewer.open) viewer.showModal()
  $('#caption').textContent = $('figcaption',fig).firstChild.textContent
  $('#figure-count').textContent = (index+1)+' / '+figs.length
  $('#prev-figure').disabled = $('#next-figure').disabled = figs.length===1
  $('#figure-lead strong').textContent = '沿图核对'
  $('#figure-lead p').textContent = $('desc',svg).textContent
  original = svg.viewBox.baseVal.width
  canvas.replaceChildren(svg.cloneNode(true))
  fit()
  canvas.focus()
}
$('#prev-figure').onclick = () => viewFigure(index-1)
$('#next-figure').onclick = () => viewFigure(index+1)
$('#minus').onclick = () => scale(zoom/1.2)
$('#plus').onclick = () => scale(zoom*1.2)
$('#actual').onclick = () => scale(1)
$('#fit').onclick = fit
$('#toggle-notes').onclick = () => {
  const hidden = $('#figure-notes').hidden = !$('#figure-notes').hidden
  $('#toggle-notes').setAttribute('aria-expanded',!hidden)
  $('#toggle-notes').textContent = hidden ? '展开讲解' : '收起讲解'
  fit()
}
$('#dismiss').onclick = () => viewer.close()
$('#read-figure').onclick = () => { viewer.close(); location.hash = current.file + '/figure-' + index }
viewer.onclose = () => canvas.replaceChildren()
viewer.onkeydown = e => {
  const action = {'[':'#prev-figure',']':'#next-figure','0':'#fit','1':'#actual','+':'#plus','-':'#minus'}[e.key]
  if (action) $(action).click()
}
document.addEventListener('keydown',e => {
  if (viewer.open || finder.open || e.metaKey || e.ctrlKey || e.altKey || e.isComposing || e.target.matches('input,textarea,select')) return
  if (e.key === '/') { e.preventDefault(); lookup('text') }
  if (e.key === 'Escape' && !wide.matches && $('#sections details').open) {
    $('#sections details').open = false
    $('#sections summary').focus()
  } else if (e.key === 'Escape' && narrow.matches) { panel(false); $('#menu').focus() }
})
navigate()
