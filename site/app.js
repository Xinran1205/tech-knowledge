const $ = selector => document.querySelector(selector)
const menu = $('details')
const narrow = matchMedia('(max-width:965px)')
const links = [...document.querySelectorAll('nav a')]
const sections = links.map(link => document.getElementById(link.hash.slice(1)))
const key = 'tech-knowledge.c01.'
let current

function read(name) {
  try { return localStorage.getItem(key+name) } catch { return null }
}
function save(name,value) {
  try {
    if (value === null) localStorage.removeItem(key+name)
    else localStorage.setItem(key+name,value)
    return true
  } catch {
    $('#notice').textContent = '当前浏览器无法保存，请使用浏览器书签。'
    return false
  }
}

let pinned = links.find(link=>link.hash === read('bookmark'))
function renderBookmark() {
  const same = pinned === current
  $('#mark').setAttribute('aria-pressed',String(same))
  $('#mark span').textContent = same ? '移除书签' : '记住本节'
  $('#mark').title = (same ? '移除书签' : '在本机记住') + ' · ' + current.textContent
  $('#resume').hidden = !pinned
  if (pinned) {
    $('#resume').href = pinned.hash
    $('#resume').textContent = '继续读 · ' + pinned.textContent
  }
}
function locate() {
  const head = $('header').getBoundingClientRect().bottom + 44
  const last = innerHeight + scrollY >= document.documentElement.scrollHeight - 2
  // 最后两节可能已同时在视口里。直达其中一节时优先尊重显式位置。
  const target = last ? links.findIndex(link=>link.hash === location.hash) : -1
  const active = target >= 0 && sections[target].getBoundingClientRect().top >= 0
  const index = active ? target : last ? sections.length-1 :
    Math.max(0,sections.findLastIndex(section=>section.getBoundingClientRect().top <= head))
  if (current === links[index]) return
  current?.removeAttribute('aria-current')
  current = links[index]
  current.setAttribute('aria-current','location')
  renderBookmark()
}
$('#mark').onclick = () => {
  const next = current === pinned ? null : current
  if (!save('bookmark',next?.hash ?? null)) return
  pinned = next
  renderBookmark()
}
const steps = [15,16,17,18,19,20,21]
let size = Number(read('fontsize'))
if (!steps.includes(size)) size = 17
function setSize(delta) {
  size += delta
  document.documentElement.style.setProperty('--type',size+'px')
  $('#smaller').disabled = size === steps[0]
  $('#larger').disabled = size === steps.at(-1)
  if (delta) save('fontsize',size)
  locate()
}
$('#smaller').onclick = () => setSize(-1)
$('#larger').onclick = () => setSize(1)
$('.tools').hidden = false
menu.open = !narrow.matches
narrow.addEventListener('change',()=>{ menu.open = !narrow.matches })
menu.addEventListener('click',event=>{
  if (narrow.matches && event.target.closest('a')) menu.open = false
})
window.addEventListener('scroll',locate,{passive:true})
window.addEventListener('resize',locate)
window.addEventListener('hashchange',locate)

// 每次按课堂题设从空队列算 30 秒，不承接上一次选择的积压。
const rateRows = [...document.querySelectorAll('.rate')]
const format = new Intl.NumberFormat('zh-CN')
function throughput() {
  const app = Number($('[name=replicas]').value)*50
  const db = Number($('[name=writes]').value)
  const completed = Math.min(500,app,db)
  const pending = (500-completed)*30
  const rates = [app,db,completed]
  rateRows.forEach((row,i)=>{
    row.querySelector('i').style.width = rates[i]/10+'%'
    row.querySelector('b').textContent = format.format(rates[i])+' 笔/秒'
  })
  const reason = pending ? (app < db ? '应用能力受限。' : '写入能力受限。') :
    app === 500 ? '应用刚好满载。' : '应用与数据库都能接住到达量。'
  $('output').textContent = reason + '30 秒后积压 (500 − '+completed+') × 30 = '+format.format(pending)+' 笔。'
}
$('.choices').hidden = false
$('.choices').addEventListener('change',throughput)
throughput()

setSize(0)
// 仅保留原首课已有的两个入口，退出的专题不会被误标为已学习。
const legacy = {'#lesson/replicas':'#order-capacity','#lesson/replicas/lab':'#throughput'}
if (legacy[location.hash]) location.replace(legacy[location.hash])
