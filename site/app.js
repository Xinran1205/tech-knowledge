'use strict'

const { topics, lessons } = window.COURSE
const byId = new Map(lessons.map(lesson => [lesson.id, lesson]))
const topicOf = lesson => topics.find(t => t.id === lesson.topic)
const inTopic = id => lessons.filter(lesson => lesson.topic === id)
const $ = selector => document.querySelector(selector)
const main = $('#main')
const escapeHTML = text => String(text).replace(/[&<>"']/g, c => ({
  '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
}[c]))
const paths = {
  cloud:'M7 19h11a5 5 0 0 0 1-10 7 7 0 0 0-13-1 5.5 5.5 0 0 0 1 11Zm2-6 3-3 3 3m-3-2v5',
  java:'M4 6c0-4 16-4 16 0s-16 4-16 0v12c0 4 16 4 16 0V6M4 12c0 4 16 4 16 0',
  agent:'M5 7h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2Zm7 0V3m-2 0h4m-6 9v2m8-2v2m-6 2h4',
  distributed:'M9 3h6v5H9zM3 16h6v5H3zm12 0h6v5h-6zM6 16v-4h12v4m-6-8v4',
  models:'M3 19h18M3 5v14m2-3c9 0 5-10 15-10M6 10h2m8 4h2',
  infra:'M5 5h14v14H5zM9 9h6v6H9zm0-7v3m6-3v3M9 19v3m6-3v3M2 9h3m-3 6h3m14-6h3m-3 6h3',
  arrow:'M4 12h15m-6-6 6 6-6 6',
  saved:'M6 3h12a1 1 0 0 1 1 1v17l-7-4-7 4V4a1 1 0 0 1 1-1z',
  lab:'M9 3h6m-5 0v7L4 20a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1l-6-10V3M8 14h8'
}
function icon(name) {
  return `<svg class="icon" aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[name] || paths.cloud}"/></svg>`
}
const lessonLink = item => '#lesson/' + item.id
const topicLink = id => '#topic/' + id
const heading = text => `<h1>${escapeHTML(text)}</h1>`
const number = n => String(n+1).padStart(2,'0')
const launch = (url, label) => `<a class="primary" href="${url}">${escapeHTML(label)} ${icon('arrow')}</a>`

// Only an explicit bookmark or a reader font preference is written to this browser.
function readSetting(key, fallback) {
  try { return JSON.parse(localStorage.getItem('tech-knowledge:'+key)) ?? fallback }
  catch { return fallback }
}
function saveSetting(key, value) {
  try {
    localStorage.setItem('tech-knowledge:'+key, JSON.stringify(value))
    return true
  } catch { return false }
}
const stored = readSetting('saved',[])
const saved = new Set(Array.isArray(stored) ? stored.filter(id=>byId.has(id)) : [])
let fontSize = Number(readSetting('size',17))
if (![16,17,18,19,20].includes(fontSize)) fontSize = 17

// The drawing uses the first lesson's steady-load example, not live measurements.
function pipeline() {
  const server = y => `<g transform="translate(272,${y})">
    <path d="m-66 0 66-30 66 30v20L0 50l-66-30z" fill="#2364cd"/>
    <path d="M0 30 66 0v20L0 50Z" fill="#0c428d"/>
    <path d="m-66 0 66-30L66 0 0 30Z" fill="#94beff"/>
    <path d="m-58 10 38 17" stroke="#a6cffe" stroke-width="3"/>
    <path d="m-13 30 5 2" stroke="#fff" stroke-width="3"/>
    <path d="m8 32 5-2m5-2 5-2" stroke="#64e8d7" stroke-width="3"/>
  </g>`
  return `<div class="preview">
    <svg viewBox="0 0 544 223" role="img" aria-label="第一课的示例。每秒五百笔订单到达入口，经过十台应用服务器，写入数据库。">
      <defs>
        <pattern id="guide" width="48" height="24" patternUnits="userSpaceOnUse"><path d="M0 0 48 24M48 0 0 24" fill="none" stroke="#dee9f7"/></pattern>
        <linearGradient id="drum"><stop stop-color="#13b6aa"/><stop offset=".5" stop-color="#00a192"/><stop offset="1" stop-color="#037067"/></linearGradient>
      </defs>
      <path fill="url(#guide)" d="M0 95 184 3h178l182 91v77l-101 51-168-26-155 26L0 162Z"/>
      <path d="M94 144 272 55l178 89" stroke="#acc6eb" stroke-width="11" fill="none"/>
      <path d="M94 144 272 55l178 89" stroke="#155ad4" stroke-width="2.4" stroke-dasharray="7 6" fill="none"/>
      <path d="m155 106 14 1-8 11m214-21 0 13 12-3" stroke="#124892" stroke-width="3" stroke-linejoin="round" fill="none"/>
      <g class="unit" data-unit="0">
        <path d="m17 168 61-31 72 36-61 31z" fill="#c9d9ed"/>
        <path d="m18 159 60-30 72 36v6l-60 30-72-36z" fill="#81a6d3"/>
        <path d="m18 159 60-30 72 36-60 30z" fill="#fff" stroke="#244d83" stroke-width="1.8" stroke-linejoin="round"/>
        <path d="m31 101 9-5 86 43v34l-9 5-86-43z" fill="#2458a9"/>
        <path d="M31 69q0-4 4-2l82 41q3 1 3 5v64l-89-44z" fill="#fff" stroke="#254f83" stroke-width="2"/>
        <path d="m32 69 87 43v13L32 82z" fill="#254f83"/>
        <path d="m40 78 1 1m6 2 1 1m6 2 1 1" stroke="#fff" stroke-linecap="round" stroke-width="3"/>
        <g transform="translate(42 94) skewY(26.56)">
          <rect width="22" height="24" rx="2" fill="#a9cdff"/>
          <path d="M4 12 10 18 19 6" fill="none" stroke="#0852b2" stroke-width="2.4"/>
          <path d="M30 6h34m-34 8h25M0 33h65" stroke="#7797bc" stroke-width="4"/>
        </g>
      </g>
      <g class="unit" data-unit="1">
        <path d="m192 129 80-40 80 40-80 40z" fill="#c3d8fb"/>
        ${[94,67,40].map(server).join('')}
        <path d="m247 40 25-12 25 12-25 12z" fill="none" stroke="white" stroke-width="2"/>
        <path d="m258 40 14-7 14 7-14 7z" fill="#fff"/>
      </g>
      <g class="unit" data-unit="2">
        <ellipse cx="452" cy="171" rx="70" ry="31" fill="#c4e6e7"/>
        ${[147,119,91].map(y=>`<g transform="translate(452,${y})"><path d="M-51 0a51 22 0 0 1 102 0v21a51 22 0 0 1-102 0Z" fill="url(#drum)"/>
        <ellipse rx="51" ry="22" fill="#91e6db" stroke="#098778" stroke-width="1.6"/><path d="M-39 27v5m7-2v5" stroke="#c8fdf3" stroke-width="3"/></g>`).join('')}
        <ellipse cx="452" cy="91" rx="35" ry="13" fill="#49c4b7"/>
      </g>
    </svg>
    <div class="pick" role="group" aria-label="点选图解中的环节">
      ${['订单入口','应用服务','数据库'].map((title,i)=>`<button type="button" aria-pressed="${i===2}" data-stage="${i}">${title}</button>`).join('')}
    </div>
    <div class="hint" aria-live="polite"></div>
  </div>`
}
function inspectStage(selected) {
  document.querySelectorAll('[data-stage]').forEach(b => b.setAttribute('aria-pressed',b.dataset.stage===selected))
  document.querySelectorAll('[data-unit]').forEach(node => node.classList.toggle('chosen',node.dataset.unit===selected))
  $('.preview .hint').textContent = [
    '促销时每秒下单 500 笔，30 秒内共提交 15,000 笔。',
    '每秒到 500 笔，每台能处理 50 笔，均分后刚好用满十台。',
    '每秒到 500 笔，数据库只能写 300 笔，30 秒积压 6,000 笔。'
  ][Number(selected)]
}
function topicBadge(topic) {
  return `<span class="badge" data-topic="${topic.id}">${icon(topic.id)}</span>`
}
function home() {
  main.innerHTML = `<section class="cover"><div class="wide">
    <div>${heading('图解后端与 AI 系统')}
      <p>订单高峰该加几台机器？请求超时要不要重试？从一次请求开始，跟着图解拆开系统，在小实验里验证自己的判断。</p>
      <div class="actions">${launch(lessonLink(lessons[0]),'从第一课开始')}<a href="#route">查看学习路线 ${icon('arrow')}</a></div>
    </div>
    ${pipeline()}
  </div></section>
  <section class="wide domains">
    <div class="section-heading"><h2>技术领域</h2><a href="#map">${icon('distributed')} 探索知识地图</a></div>
    <div class="domain-grid">${topics.map(t=>{
      const items=inTopic(t.id)
      return `<section>
        <a class="subject" href="${topicLink(t.id)}">${topicBadge(t)}<h3>${escapeHTML(t.title)}</h3></a>
        <p>${escapeHTML(t.summary)}</p>
        ${items.map(item=>`<a class="headline" href="${lessonLink(item)}">${escapeHTML(item.title)} ${icon('arrow')}</a>`).join('')}
      </section>`
    }).join('')}</div>
  </section>`
  inspectStage('2')
}

function intro(title, subtitle) {
  return `<div class="intro">${heading(title)}<p>${escapeHTML(subtitle)}</p></div>`
}
function listItem(item, sequence=false) {
  return `<li>
    ${sequence?`<span class="order">${number(lessons.indexOf(item))}</span>`:topicBadge(topicOf(item))}
    <div>
      <a class="topic-name" href="${topicLink(item.topic)}">${escapeHTML(topicOf(item).title)}</a>
      <h2><a href="${lessonLink(item)}">${escapeHTML(item.title)}</a></h2>
      <p>${escapeHTML(item.lead)}</p>
    </div>
    <a class="run" href="${lessonLink(item)}/lab">${icon('lab')} 做实验</a>
  </li>`
}
function list(title, subtitle, items, sequence=false) {
  main.innerHTML = `<div class="column">
    ${intro(title,subtitle)}
    ${items.length?`<ol class="lesson-list">${items.map(l=>listItem(l,sequence)).join('')}</ol>`:
      `<div class="empty">${icon('saved')}<p>还没有收藏。打开课程，点击「加书签」后，就能在这里找到它。</p>${launch('#route','按路线选课')}</div>`}
  </div>`
}

// The map is a neighbourhood view. It shows immediate prerequisites and direct follow-ups
// only; the reading route above remains a separate editorial order.
function knowledgeMap(selected) {
  const before = selected.prerequisites.map(id=>byId.get(id))
  const after = lessons.filter(l=>l.prerequisites.includes(selected.id))
  const branch = (title,items,empty)=>`<section class="branch"><h2>${title}</h2>
    ${items.length?items.map(l=>`<a href="#map/${l.id}">${icon(l.topic)} ${escapeHTML(l.title)}</a>`).join(''):`<p>${empty}</p>`}
    </section>`
  main.innerHTML = `<div class="wide atlas">
    ${intro('知识地图','选一课，查看哪些原理会用在这里，哪些问题还会用到它。点相邻的课程可以沿关系继续探索。')}
    <nav aria-label="选择中心课程">${lessons.map((l,i)=>`<a href="#map/${l.id}" ${l===selected?'aria-current="true"':''}>${number(i)} ${escapeHTML(topicOf(l).title)}</a>`).join('')}</nav>
    <div class="relations">
      ${branch('先了解',before,'这课从案例开始，无需先修。')}
      ${icon('arrow')}
      <div class="focus-lesson">
        ${topicBadge(topicOf(selected))}
        <h2>${escapeHTML(selected.title)}</h2>
        <p>${escapeHTML(selected.lead)}</p>
        ${launch(lessonLink(selected),'阅读这一课')}
      </div>
      ${icon('arrow')}
      ${branch('接着探索',after,'已到这条分支的末端，可以换个问题继续。')}
    </div>
  </div>`
}

let active
let sectionNodes = []
let currentSection
function updateOutline() {
  if (!active) return
  const line = $('.mast').offsetHeight + 70
  const atEnd = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 1
  const current = atEnd ? sectionNodes.at(-1) : sectionNodes.findLast(node=>node.getBoundingClientRect().top<=line)
  if (current===currentSection) return
  currentSection=current
  const hash = current && lessonLink(active)+'/'+(current.id || 'lab')
  for (const link of document.querySelectorAll('.outline a')) {
    if (link.hash===hash) link.setAttribute('aria-current','location')
    else link.removeAttribute('aria-current')
  }
}
window.addEventListener('scroll',updateOutline,{passive:true})
window.addEventListener('resize',updateOutline)

function reader(item) {
  const idx = lessons.indexOf(item)
  const neighbor = (relative, label)=>{
    const next = lessons[idx+relative]
    return next ? `<a href="${lessonLink(next)}"><small>${label}</small>${escapeHTML(next.title)}</a>` :
      `<a href="#route"><small>学习路线</small>查看全部课程</a>`
  }
  main.innerHTML = `<div class="reader">
    <aside><nav aria-label="课程目录">
      <a href="#route" class="toc-label">学习路线 ${icon('arrow')}</a>
      ${lessons.map((l,i)=>`<a href="${lessonLink(l)}" ${l===item?'aria-current="page"':''}><span>${number(i)}</span>${escapeHTML(l.title)}</a>`).join('')}
      <a href="#map/${item.id}" class="toc-label">${icon('distributed')} 在知识地图中查看</a>
    </nav></aside>
    <article>
      <div class="read-tools">
        <a href="${topicLink(item.topic)}">${escapeHTML(topicOf(item).title)}</a>
        <button type="button" aria-label="缩小正文字号" data-size="-1">A−</button>
        <button type="button" aria-label="增大正文字号" data-size="1">A+</button>
        <button type="button" id="save" aria-pressed="${saved.has(item.id)}"></button>
      </div>
      <div id="book-note" role="status"></div>
      ${heading(item.title)}
      <p class="lead">${escapeHTML(item.lead)}</p>
      <details class="small-toc"><summary>本课目录</summary></details>
      <div class="prose">${item.html}</div>
      <nav aria-label="相邻课程" class="adjacent">${neighbor(-1,'上一课')}${neighbor(1,'下一课')}</nav>
    </article>
    <aside><nav aria-label="本课目录"><strong class="toc-label">本课目录</strong></nav></aside>
  </div>`
  const article = $('article')
  const lab = article.querySelector('[data-lab]')
  const toc = document.createElement('div')
  toc.className = 'outline'
  sectionNodes = [...article.querySelectorAll('.prose h2,.prose h3,.prose [data-lab]')]
  for (const section of sectionNodes) {
    const link = document.createElement('a')
    const isLab = section === lab
    link.textContent = isLab ? '动手实验' : section.textContent
    link.href = lessonLink(item)+'/'+(isLab ? 'lab' : section.id)
    link.className = isLab ? 'experiment' : section.localName
    section.tabIndex = -1
    toc.append(link)
  }
  $('.reader aside:last-child nav').append(toc)
  $('.small-toc').append(toc.cloneNode(true))
  for (const table of article.querySelectorAll('.prose table')) {
    if (table.closest('.table-scroll')) continue
    const wrap = document.createElement('div')
    wrap.className = 'table-scroll'
    wrap.setAttribute('role','region')
    wrap.setAttribute('aria-label','数据表，可横向滚动')
    wrap.tabIndex=0
    table.before(wrap)
    wrap.append(table)
  }
  window.mountLab(lab,item.lab)
  function size() {
    $('.prose').style.fontSize = fontSize+'px'
    $('[data-size="-1"]').disabled = fontSize<=16
    $('[data-size="1"]').disabled = fontSize>=20
  }
  function mark() {
    const picked = saved.has(item.id)
    $('#save').setAttribute('aria-pressed',String(picked))
    $('#save').innerHTML = icon('saved') + (picked?'已收藏':'加书签')
  }
  mark()
  size()
  $('#save').onclick = () => {
    const picked = saved.has(item.id)
    if(picked) saved.delete(item.id)
    else saved.add(item.id)
    mark()
    $('#book-note').textContent = saveSetting('saved',[...saved]) ? '' : '浏览器限制存储，书签只能保留到刷新前。'
  }
  for(const button of article.querySelectorAll('[data-size]')){
    button.onclick = () => {
      fontSize+=Number(button.dataset.size)
      size()
      saveSetting('size',fontSize)
    }
  }
}

function moveTo(target) {
  target.focus({preventScroll:true})
  if (target===main) window.scrollTo(0,0)
  else target.scrollIntoView({block:'start'})
}
function navigate() {
  const [route,id,anchor] = location.hash.slice(1).split('/')
  const item = byId.get(id)
  const topic = topics.find(t=>t.id===id)
  let title, target=main
  const view=route||'home'
  if(view==='lesson' && item) {
    if(active!==item) reader(item)
    title=item.title
    if (anchor) {
      $('.small-toc').open = false
      const element = anchor==='lab'? $('[data-lab]') : document.getElementById(anchor)
      if(element?.closest('.prose')) target=element
    }
  } else if (view==='home'){
    home()
    title='图解后端与 AI 系统'
  } else if (view==='route'){
    title='学习路线'
    list(title,'跟着订单走过应用和数据库，再看智能客服怎样查询订单、生成答复。按顺序读，或直接进入每课的实验。',lessons,true)
  } else if (view==='topic' && topic) {
    title=topic.title
    list(title,topic.summary,inTopic(topic.id))
  } else if (view==='saved') {
    title='我的书签'
    list(title,'这里仅显示你在本浏览器收藏的课程。', [...saved].reverse().map(key=>byId.get(key)))
  } else if (view==='map') {
    title='知识地图'
    knowledgeMap(item||lessons.find(l=>l.prerequisites.length&&lessons.some(n=>n.prerequisites.includes(l.id)))||lessons[0])
    if(id) target=$('.atlas nav [aria-current]')||main
  } else {
    title='没有找到这一页'
    main.innerHTML=`<div class="column">${intro(title,'地址可能已经改变。可以从学习路线选择课程，或用搜索定位知识点。')}${launch('#route','查看学习路线')}</div>`
  }
  active=view==='lesson'?item:undefined
  if (!active) {
    sectionNodes=[]
    currentSection=undefined
  }
  const current=['lesson','topic'].includes(view)?'home':view
  for(const link of document.querySelectorAll('.mast nav a')) {
    if(link.hash==='#'+current) link.setAttribute('aria-current','page')
    else link.removeAttribute('aria-current')
  }
  document.title = title + ' · Tech Knowledge'
  if (target.closest('.atlas')) {
    target.focus({preventScroll:true})
    $('.focus-lesson').scrollIntoView({block:'nearest'})
  }
  else moveTo(target)
  updateOutline()
}

const finder = $('#finder')
const filter = $('#filter')
const matches = $('#matches')
function find() {
  const query = filter.value.trim().toLowerCase().split(/\s+/u).filter(Boolean)
  const items = lessons.filter(l=> {
    const body = [topicOf(l).title,l.title,l.lead,l.text].join(' ').toLowerCase()
    return query.every(word=>body.includes(word))
  })
  matches.replaceChildren()
  matches.scrollTop=0
  const status = document.createElement('p')
  status.textContent = !query.length ? '全部课程' : items.length?`找到 ${items.length} 篇课程` : '没有找到匹配的内容。试试“订单”“连接池”或“模型”。'
  matches.append(status)
  for(const item of items) {
    const result = document.createElement('a')
    result.href=lessonLink(item)
    const text = item.text.replace(/\s+/g,' ')
    const term = query.find(q=>text.toLowerCase().includes(q))
    const offset = term? Math.max(0,text.toLowerCase().indexOf(term)-25) : 0
    const sample = term? (offset?'…':'')+text.slice(offset,offset+82)+(text.length>offset+82?'…':'') : item.lead
    result.innerHTML = `<strong>${escapeHTML(item.title)}</strong><span>${escapeHTML(sample)}</span>`
    if (term) {
      const pos=sample.toLowerCase().indexOf(term)
      const mark=document.createElement('mark')
      mark.textContent=sample.slice(pos,pos+term.length)
      result.lastChild.replaceChildren(sample.slice(0,pos),mark,sample.slice(pos+term.length))
    }
    matches.append(result)
  }
}
function search() {
  if(finder.open) return
  filter.value=''
  find()
  finder.showModal()
  filter.focus()
}
filter.addEventListener('input', find)
$('#search').onclick=search
$('#close').onclick=()=>finder.close()
$('#finder form').onsubmit=event=>{
  event.preventDefault()
  matches.querySelector('a')?.click()
}
$('#top').onclick=()=>moveTo(main)
$('#skip').onclick=event=>{
  event.preventDefault()
  moveTo(main)
}
document.addEventListener('keydown', event=>{
  if (event.isComposing || event.repeat || event.altKey) return
  if(event.key==='/' && !event.ctrlKey && !event.metaKey && !event.target.closest('input,select,textarea,[contenteditable]')){
    event.preventDefault()
    search()
  }
})
document.addEventListener('click',event=>{
  const node=event.target.closest('[data-unit]')
  if(node) inspectStage(node.dataset.unit)
  const stage=event.target.closest('[data-stage]')
  if(stage) inspectStage(stage.dataset.stage)
  const link=event.target.closest('a[href^="#"]')
  if(!link||event.defaultPrevented||event.button!==0||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey) return
  if(finder.open) finder.close()
  if(link.hash===location.hash) {
    event.preventDefault()
    navigate()
  }
})
window.addEventListener('hashchange',navigate)
navigate()
