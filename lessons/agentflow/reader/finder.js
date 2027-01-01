// 只索引静态书稿。草稿、实验选择和展开后的答案都不送入搜索。
function setupFinder(dialog, pages, chapters) {
  const input = $('input', dialog)
  const results = $('nav', dialog)
  const status = $('.query small', dialog)
  const modes = $$('.find-modes [data-mode]', dialog)
  const prompts = {
    text: input.placeholder,
    figures: input.dataset.figures || '查图题、说明、图中文字或篇名，如“Worker 领取”…',
    labs: input.dataset.labs || '查推演题目或篇名，例如“线程”…'
  }
  let mode = 'text', index
  function chapter(page) {
    const prefix = page.order ? '第 ' + page.order + ' 章 · ' : ''
    return prefix + (page.short || (page.name === 'README.md' ? '全书导读' : page.title))
  }
  function buildIndex() {
    const catalog = { text:[], figures:[], labs:[] }
    for (const name of chapters) {
      const page = pages[name]
      const fragment = document.createElement('template')
      // 图内文字已在构建时提取，只在图解模式使用。
      fragment.innerHTML = page.html.replace(/<svg\b[\s\S]*?<\/svg>/g, '')
      catalog.text.push(...sectionsFor(page, fragment.content))
      const entry = (id, title, lines = []) => ({
        page, id, title, lines, body:[chapter(page),title,...lines].join(' ').toLowerCase()
      })
      // 锚点按正文中的全部图编号，跳过折叠解答时仍保留原来的序号。
      $$('figure', fragment.content).forEach((fig, i) => {
        if (fig.closest('details')) return
        const title = $('figcaption', fig).firstChild.textContent.trim()
        catalog.figures.push(entry('figure-' + i, title, page.figures[i]))
      })
      page.labs.forEach((title, i) => catalog.labs.push(entry(labId(i), title)))
    }
    return catalog
  }
  function sectionsFor(page, fragment) {
    const groups = []
    let question = 0
    for (const el of $$('h1,h2,h3,p,li,summary,figcaption,tr,pre', fragment)) {
      if (el.closest('details') && el.tagName !== 'SUMMARY') continue
      if (el.matches('li:has(p)')) continue
      const text = el.textContent.replace(/\s+/g,' ').replace(/放大查看$/,'').trim()
      if (!text) continue
      if (page.name === 'PRINCIPLES.md' && el.matches('summary')) {
        groups.push({page,id:'question-' + question++,title:text,lines:[]})
      } else if (el.matches('h1,h2[id],h3[id]')) {
        groups.push({page, id:el.id || 'start', title:text, lines:[]})
      } else groups.at(-1).lines.push(text)
    }
    // 书目中的简称可能和正文的提问式标题完全不同，只给篇首增加这个入口。
    for (const group of groups) {
      const name = group.id === 'start' ? chapter(page) : ''
      group.body = [name, group.title, ...group.lines].join(' ').toLowerCase()
    }
    return groups
  }
  function match(section, words) {
    if (!words.every(word => section.body.includes(word))) return
    const title = section.title.toLowerCase()
    const head = words.filter(word => title.includes(word)).length
    let count = 0, longest = 0, line = ''
    // 同样多的词分散在不同段落时，优先展示方法名等更具体的长词。
    for (const text of section.lines) {
      const lower = text.toLowerCase()
      const hits = words.filter(word => lower.includes(word))
      if (!hits.length) continue
      if (hits.length > count || (hits.length === count && hits[0].length > longest)) {
        line = text
        count = hits.length
        longest = hits[0].length
      }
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
    const words = [...new Set(input.value.trim().toLowerCase().split(/\s+/).filter(Boolean))].sort((a,b) => b.length-a.length)
    if (mode === 'text' && !words.length) {
      status.textContent = '查正文、图题和自测题面。折叠答案不参与搜索。'
      return
    }
    index ||= buildIndex()
    const entries = index[mode]
    const matches = words.length ? entries.map(section => match(section, words)).filter(Boolean) : entries
    if (mode === 'text') matches.sort((a,b) => b.score-a.score)
    if (mode === 'text') {
      status.textContent = matches.length ? '找到 ' + matches.length + ' 节，按 Enter 打开第一项' : '未找到。试试减少关键词，或改用题面中的词。'
    } else {
      const total = words.length ? '找到 ' + matches.length + ' / ' : '共 '
      const unit = mode === 'figures' ? ' 张图，不含折叠解答中的图。' : ' 个推演与练习，按课程顺序排列。'
      status.textContent = total + entries.length + unit + (matches.length ? '' : '清空关键词查看全部。')
    }
    for (const m of matches) {
      const route = inSeries && m.page.architecture ? '/series/' : '/'
      const a = link(m.page.name + route + m.id, '', results)
      const section = document.createElement('small')
      section.textContent = chapter(m.page)
      const title = document.createElement('strong')
      title.textContent = m.title
      a.append(section,title)
      excerpt(a,m.line,words)
    }
    results.scrollTop = 0
  }
  function chooseMode(next) {
    mode = next
    for (const button of modes) button.setAttribute('aria-pressed', String(button.dataset.mode === mode))
    input.placeholder = prompts[mode]
    $('.suggestions', dialog).hidden = mode !== 'text'
    search()
  }
  function open(next = 'text') {
    if (next !== 'text' || mode !== 'text') input.value = ''
    chooseMode(next)
    // 手机上直接浏览图解或推演时，把空间留给目录，点输入框再调起键盘。
    input.autofocus = next === 'text'
    dialog.showModal()
    if (next === 'text') input.select()
    else $('.find-modes [aria-pressed=true]', dialog).focus()
  }
  for (const button of modes) button.onclick = () => chooseMode(button.dataset.mode)
  $('#lookup').onclick = () => open()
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
  results.onkeydown = e => {
    const row = e.target.closest('a')
    if (!row || e.isComposing || !['ArrowDown', 'ArrowUp'].includes(e.key)) return
    e.preventDefault()
    if (e.key === 'ArrowUp') (row.previousElementSibling || input).focus()
    else row.nextElementSibling?.focus()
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
  return open
}
