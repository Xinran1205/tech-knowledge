// 每一处推演只改变当前页的教学假设。保留本标签页内的操作，离开书页即丢弃。
// 选项由共享阅读器按字段名恢复。练习纸只需保留四个草稿值。
const drafts = []
function exercise(page) {
  const el = document.createElement('section')
  el.className = 'lab'
  el.setAttribute('aria-labelledby','lab-title')
  el.innerHTML = '<h3 id="lab-title"></h3><p></p><div class="controls"></div><output aria-live="polite"></output>'
  $('h3',el).textContent = page.lab[1]
  const output = $('output',el)
  const explain = text => $('p',el).textContent = text
  function choose(name,label,options) {
    const field = document.createElement('label')
    field.textContent = label
    const select = document.createElement('select')
    select.name = name
    select.autocomplete = 'off'
    options.forEach(value => select.add(new Option(value)))
    field.append(select)
    $('.controls',el).append(field)
    return () => select.selectedIndex
  }
  // 每条刻度都沿用正文的 0 到 1 区间。文字结果提供等价读法，避免重复播报。
  function scale(title, labels) {
    const box = document.createElement('div')
    box.className = 'distribution'
    box.setAttribute('aria-hidden','true')
    const caption = document.createElement('div')
    const strip = document.createElement('div')
    strip.className = 'strip'
    const pin = document.createElement('i')
    const bars = labels.map(() => strip.appendChild(document.createElement('span')))
    strip.append(pin)
    box.append(caption,strip)
    output.before(box)
    return (values, draw) => {
      caption.textContent = title
      labels.forEach((label,i) => {
        bars[i].style.flexGrow = values[i] || 0
        const key = document.createElement('span')
        key.textContent = label + ' ' + (values[i] === 0 ? '移除' :
          draw === undefined ? values[i].toFixed(3) : (100*values[i]).toFixed(1)+'%')
        caption.append(key)
      })
      pin.hidden = draw === undefined
      if (!pin.hidden) {
        pin.style.left = (draw*100)+'%'
        pin.textContent = draw
      }
    }
  }
  if (page.name === 'ATTENTION.md') {
    explain('用上文的两行数做实验。先只改提问，再恢复周日，只对调公告里的时间。比较位置权重和取回的向量。')
    const day = choose('day','问哪天',['周日','周六'])
    const swap = choose('swap','公告',['周六 18，周日 16','周六 16，周日 18'])
    const weightScale = scale('按位置分配', ['甲 · 周六','乙 · 周日'])
    const valueScale = scale('按时间读回', ['18 点','16 点'])
    const same = choose('same','两个键',['能区分日期','都写成 (1, 0)'])
    el.onchange = () => {
      const a = day(), b = same() ? a : 1 - a
      const first = Math.exp(a) / (Math.exp(a) + Math.exp(b))
      weightScale([first, 1-first])
      const time = swap() ? 1-first : first
      valueScale([time, 1-time])
      const pair = x => '(' + x.toFixed(3) + ', ' + (1-x).toFixed(3) + ')'
      output.textContent = '缩放分数 ('+a+', '+b+')。位置权重（甲、乙）为 '+pair(first)+
        '。取回的向量（18、16）为 '+pair(time)+'。'+
        (same() ? '两个键相同，换问题也分不出日期。' :
          '权重较大的是'+(day() ? '甲' : '乙')+'，它带回的是 '+(day() === swap() ? '16' : '18')+' 点的线索。还没到选词这一步。')
    }
  } else if (page.name === 'INFERENCE.md') {
    explain('先固定抽到的小数，只调温度。再让模型把周六的 18 点排在前面，看看降低温度还能不能帮忙。')
    const words = ['16','18','结束']
    const ruler = scale('从 0 到 1', words)
    const temp = choose('temperature','温度',['1','0.5','2'])
    const pick = choose('draw','抽到的小数',['0.71','0.38','0.95'])
    const wrong = choose('wrong','原始分数（16、18、结束）',['2、1、0','1、2、0'])
    const top = choose('top','保留的候选',['全部','累计概率达到 85%'])
    el.onchange = () => {
      // 温度为正，两种模式下均先按分数从高到低排列再截取。
      const ranking = wrong() ? [1,0,2] : [0,1,2]
      const weights = [2,1,0].map(x => Math.exp(x / [1,0.5,2][temp()]))
      const sum = xs => xs.reduce((a,b)=>a+b,0)
      const keep = top() ? weights.findIndex((_,i)=>sum(weights.slice(0,i+1))>=0.85*sum(weights))+1 : 3
      const active = weights.slice(0,keep)
      const probs = Array(words.length).fill(0)
      active.forEach((weight, i) => { probs[ranking[i]] = weight / sum(active) })
      // 数轴沿正文词表顺序展示，移除项留在原地、占用长度为零。
      const draw = [0.71,0.38,0.95][pick()]
      const which = probs.findIndex((_,i)=>sum(probs.slice(0,i+1)) > draw)
      ruler(probs,draw)
      output.textContent = '保留 '+keep+' 项。'+words.flatMap((word,i)=>probs[i] ? [word+' 占 '+(100*probs[i]).toFixed(1)+'%'] : []).join('，')+
        '。抽到 '+draw+'，选中 '+words[which]+'。'+
        (wrong() ? '原公告是周日 16 点。降低温度会让排错的 18 更容易被选中。' :
          '三项里没有 14，调整采样也不会带回更正通知。')
    }
  } else if (page.name === '01-task.md') {
    explain('模拟验收。原单有九个不同问题。先假定所有必需引用有效，再试着让总行数掩盖一次漏查。')
    const rows = choose('last','最后一行',['问题 9','又答问题 8','留空'])
    const extra = choose('extra','额外引用',['没有','有一处尚未复核'])
    el.onchange = () => {
      const count = rows() ? 8 : 9
      output.textContent = (rows() === 2 ? 8 : 9) + ' 行回答，覆盖 ' + count + '/9。' +
      (rows() ? '缺第 9 问。' + (rows() === 1 ? '第 8 问出现两次，能唯一对应的只剩 7/9。' : '唯一作答 8/9。') : '') +
        (extra() ? '还需回读额外出处。' : '') +
        (rows() || extra() ? '暂不接收。' : '进入语义复核。覆盖数无法说明解释有没有写反。')
    }
  } else if (page.name === '05-versions.md') {
    explain('纸上推演。假定两版沿用所选构造方式，首个数组可读。先预测哪一版会因尾随内容拒绝，再撤走一份证据。')
    const reader = choose('reader','读取时用的对象',['新建后沿用默认','without 返回值','with 返回值','外部传入，配置未知'])
    const input = choose('payload','同一份输入',['[1] [2]','[1]'])
    const source = choose('source','新版开关检查',['有字符串路径','仅有解析器路径'])
    el.onchange = () => {
      if (source()) {
        output.textContent = '停止推断。缺少字符串重载的检查分支，补查 _bindAndClose。' +
          (reader() === 3 ? '还要核对传入对象的配置。' : '保留已知的读取器构造方式。')
        return
      }
      if (reader() === 3) {
        output.textContent = '配置未知。先查对象创建与注入。' + (input() ? '只给一个数组也区分不了开关。' : '不能从配置文件预填预期结果。')
        return
      }
      const scope = reader() ? '默认变化不适用。' : '有条件风险。'
      output.textContent = scope + (input() ? '没有第二个数组，两版都不应因尾随内容拒绝。补一份双数组样本。' : [
        '旧版可能只读第一份，新版可能拒绝。先核对旧消息的兼容要求。',
        '两版都可能只读第一份。核对是否漏记第二份，暂缓因默认值而改动。',
        '两版都可能拒绝。验证拒绝原因和账本状态，别归因于默认值变化。'
      ][reader()])
    }
  } else if (page.name === '06-planning.md') {
    explain('假设构建已经选了 2.0。只剩一次读取机会。先预测下一项，再替换刚收到的记录。')
    const version = choose('observation','运行清单',['同批 2.1','同批 2.0','别批 2.1','没有原件'])
    const grant = choose('access','读取权限',['有效','已撤回'])
    const decision = choose('decision','策略选择',['继续取证','主动停止'])
    el.onchange = () => output.textContent = grant() ? '停止。新增读取 0 次。隔离旧结果，交回受影响的问题。' :
      decision() ? (version() === 0 ? '应用已撤回版本一致的假设。' : '保留已知观察。') +
        '规划器主动停止。即使下一步已经出现在候选里，也没有实际追查。' : [
      '改查 2.1 的适用规则。2.0 的构建事实保留。清单仍无法证明实际加载。',
      '查 2.0 的精确规则和覆盖条件。版本相符仍不能排除代码绕行。',
      '先定位同批清单，禁止把异批 2.1 代入。若无获准来源，交回补证请求。',
      '列出尚缺的部署记录及批次。不能从构建版本推定运行版本。'
    ][version()]
  } else if (page.name === 'RETRIEVAL.md') {
    explain('纸上检索。要核对默认行为和显式例外。三份候选按顺序为默认规则、它的副本、同版例外。每份占一格。')
    const slots = choose('slots','窗口容量',['两段','一段','三段'])
    const strategy = choose('strategy','装入顺序',['按原顺序','先按内容去重'])
    const version = choose('edition','要核对的版本',['2.0，有三份候选','2.1，无同版原件'])
    el.onchange = () => {
      if (version()) {
        output.textContent = '停止外推。没有 2.1 的原件，扩大窗口或调整排序都不能证明新版行为。'
        return
      }
      const candidates = ['默认','默认','例外']
      const ordered = strategy() ? [...new Set(candidates)] : candidates
      const shown = ordered.slice(0, [2,1,3][slots()])
      const covered = new Set(shown).size
      output.textContent = '可见内容为' + shown.join('、') + '。证据覆盖 ' + covered + '/2。' +
        (covered === 2 ? '还要核实调用方是否显式覆盖。' : '缺少例外。' +
          (slots() === 1 ? '去重后也只有一格，需要分次读取。' : '先去重能给例外腾出一格。'))
    }
  } else if (page.name === 'DIRECT.md') {
    explain('纸上推演。某入口应拒绝甲或乙。新实现漏掉了对乙的检查。只改一份请求，观察测试能否抓住错误。')
    const headers = choose('headers','禁用请求头',['甲和乙都有','只有乙','只有甲','两项都没有'])
    const state = choose('prerequisite','前置检查',['身份合法','身份无效，提前拒绝'])
    el.onchange = () => {
      if (state()) {
        output.textContent = '在身份检查处停止。两版都会拒绝，测试还没经过请求头判断。'
        return
      }
      const a = headers() === 0 || headers() === 2
      const b = headers() === 0 || headers() === 1
      const expected = a || b
      const actual = a
      output.textContent = '约定应' + (expected ? '拒绝' : '放行') + '，错误实现' + (actual ? '拒绝' : '放行') + '。' +
        (actual !== expected ? '抓到了遗漏。还应核对有没有写入。' :
          a ? '第一项已足以拒绝，缺少第二项检查仍能通过这个用例。' : '合法对照能通过，仍须单独触发乙。')
    }
  } else if (page.name === '07-recovery.md') {
    explain('假设已有一次计费，第二笔 B2 只留了意图。总额度两次。切换你能独立查到的事实。')
    const receipt = choose('receipt','原请求',['是否受理未知','确认未发且旧进程已退出','找到有效答复','已受理，仍在处理'])
    const permission = choose('authority','当前权限',['有效','已撤回'])
    el.onchange = () => output.textContent = permission() ? '新增生成 0 次。停止使用受限材料，不能靠昨天的进度恢复授权。' : [
      '新增生成 0 次。服务可能已收 1 或 2 次。先核对，无法确认就保留未决。',
      '核对版本和剩余额度后，可首次发送 B2。若服务受理，总计 2 次。',
      '新增生成 0 次。总计 2 次。复用可核对的答复，只补进度并核对引用。',
      '新增生成 0 次。按原标识等候或查状态，不能把等待当作失败。'
    ][receipt()]
  } else {
    explain('每次只写下一项能推翻自己判断的证据。草稿仅留在当前打开的页内，刷新或关闭前请自行复制。')
    $('.controls',el).remove()
    output.remove()
    for (const [i,label] of ['我能承诺什么，什么仍不能确认','两种解释第一次出现差别的记录','给 AI 的一项禁令与验收反例','换一个条件后，我会撤掉什么'].entries()) {
      const field = document.createElement('label')
      field.textContent = label
      const area = document.createElement('textarea')
      area.rows = 3
      area.name = 'draft-' + i
      area.autocomplete = 'off'
      area.value = drafts[i] || ''
      area.oninput = () => { drafts[i] = area.value }
      field.append(area)
      el.append(field)
    }
  }
  el.onchange?.()
  return el
}
