// 只索引静态书稿。草稿、实验选择和展开后的答案都不送入搜索。
function setupFinder(dialog, pages, chapters) {
  const input = $('input', dialog)
  const results = $('nav', dialog)
  const status = $('small', dialog)
  let index
  function sectionsFor(name) {
    const page = pages[name]
    const fragment = document.createElement('template')
    // 图用标题检索，跳过 SVG 内部标签及其样式。
    fragment.innerHTML = page.html.replace(/<svg\b[\s\S]*?<\/svg>/g, '')
    const groups = []
    let question = 0
    for (const el of $$('h1,h2,h3,p,li,summary,figcaption,tr,pre', fragment.content)) {
      if (el.closest('details') && el.tagName !== 'SUMMARY') continue
      if (el.matches('li:has(p)')) continue
      const text = el.textContent.replace(/\s+/g,' ').replace(/放大查看$/,'').trim()
      if (!text) continue
      if (name === 'PRINCIPLES.md' && el.matches('summary')) {
        groups.push({page,id:'question-' + question++,title:text,lines:[]})
      } else if (el.matches('h1,h2[id],h3[id]')) {
        groups.push({page, id:el.id || 'start', title:text, lines:[]})
      } else groups.at(-1).lines.push(text)
    }
    for (const group of groups) group.body = (group.title + ' ' + group.lines.join(' ')).toLowerCase()
    return groups
  }
  function match(section, words) {
    if (!words.every(word => section.body.includes(word))) return
    const score = text => words.filter(word => text.toLowerCase().includes(word)).length
    const head = score(section.title)
    let count = 0, line = ''
    for (const text of section.lines) {
      const hits = score(text)
      if (hits > count) { line = text; count = hits }
    }
    const guide = section.page.name === 'README.md' ? 1 : 0
    return { ...section, score:head*4 + count - guide, line }
  }
  function excerpt(parent, line, words) {
    if (!line) return
    const offset = Math.min(...words.map(w => line.toLowerCase().indexOf(w)).filter(i => i>=0))
    const start = Math.max(0,offset-26)
    const span = document.createElement('span')
    let rest = line.slice(start,start+93)
    if (start) span.append('…')
    while (rest) {
      const lower = rest.toLowerCase()
      const [hit] = words.map(w => ({at:lower.indexOf(w),length:w.length})).filter(h => h.at>=0).sort((a,b) => a.at-b.at)
      if (!hit) { span.append(rest); break }
      const mark = document.createElement('mark')
      mark.textContent = rest.slice(hit.at,hit.at+hit.length)
      span.append(rest.slice(0,hit.at),mark)
      rest = rest.slice(hit.at+hit.length)
    }
    if (start+93 < line.length) span.append('…')
    parent.append(span)
  }
  function search() {
    results.replaceChildren()
    const words = [...new Set(input.value.trim().toLowerCase().split(/\s+/).filter(Boolean))]
    if (!words.length) {
      status.textContent = '查正文、图题和自测题面。折叠答案不参与搜索。'
      return
    }
    index ||= ['README.md',...chapters,'TRANSFER.md','REVIEW.md','PRINCIPLES.md'].flatMap(sectionsFor)
    const matches = index.map(section => match(section,words)).filter(Boolean).sort((a,b) => b.score-a.score)
    status.textContent = matches.length ? '找到 ' + matches.length + ' 节，按 Enter 打开第一项' : '未找到。试试减少关键词，或改用题面中的词。'
    for (const m of matches) {
      const route = inSeries && m.page.architecture ? '/series/' : '/'
      const a = link(m.page.name + route + m.id, '', results)
      const section = document.createElement('small')
      section.textContent = m.page.short || (m.page.name === 'README.md' ? '全书导读' : m.page.title)
      const title = document.createElement('strong')
      title.textContent = m.title
      a.append(section,title)
      excerpt(a,m.line,words)
    }
    results.scrollTop = 0
  }
  function open() {
    dialog.showModal()
    input.select()
    search()
  }
  $('#lookup').onclick = open
  $('.toolbar button',dialog).onclick = () => dialog.close()
  dialog.onkeydown = e => {
    if (e.key === 'Escape' && !e.isComposing) {
      e.preventDefault()
      e.stopPropagation()
      dialog.close()
    }
  }
  input.oninput = search
  input.onkeydown = e => {
    if (e.key === 'Enter' && !e.isComposing) $('a',results)?.click()
    if (e.key === 'ArrowDown' && !e.isComposing) {
      e.preventDefault()
      $('a',results)?.focus()
    }
  }
  for (const preset of $$('.suggestions button',dialog)) preset.onclick = () => {
    input.value = preset.textContent
    input.focus()
    search()
  }
  results.onclick = e => {
    const a = e.target.closest('a')
    if (!a || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return
    e.preventDefault()
    dialog.close()
    if (narrow.matches) showPanel(false)
    if (a.hash === location.hash) navigate()
    else location.hash = a.hash
  }
  document.addEventListener('keydown', e => {
    if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey || e.isComposing ||
        e.target.matches('input,textarea,select,[contenteditable]') || $('dialog[open]')) return
    e.preventDefault()
    open()
  })
}
