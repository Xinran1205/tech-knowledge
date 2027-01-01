'use strict'
const $ = (selector, root=document) => root.querySelector(selector)
const $$ = (selector, root=document) => [...root.querySelectorAll(selector)]

// 本课只定目录、封面和推演位置。阅读、书签与图解沿用共享阅读器。
function courseDirectory(list) {
  let previous
  for (const file of chapters) {
    const page = pages[file]
    if (page.group !== previous) {
      const h = document.createElement('h2')
      h.textContent = page.group
      previous = page.group
      list.append(h)
    }
    const a = link(file, page.short, list)
    if (page.order) {
      const n = document.createElement('span')
      n.textContent = number(page.order)
      a.prepend(n)
    } else a.className = 'intro'
  }
}
function widgets(page, article) {
  if (page.lab) $('#'+page.lab[0],article).before(exercise(page))
}
function courseCover(box) {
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
  link('01-task.md','从第一章开始',actions,'try-it')
  link('README.md/start-here','试做开篇题',actions)
  box.append(actions)
}
