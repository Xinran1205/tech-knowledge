// 每一处推演只改变当前页的教学假设。保留本标签页内的操作，离开书页即丢弃。
const activeLabs = new Map()
function exercise(page) {
  if (activeLabs.has(page.file)) return activeLabs.get(page.file)
  const el = document.createElement('section')
  el.className = 'lab'
  el.id = 'lab'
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
    options.forEach(value => select.add(new Option(value)))
    field.append(select)
    $('.controls',el).append(field)
    return () => select.selectedIndex
  }
  if (page.file === '01-task.md') {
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
  } else if (page.file === '05-versions.md') {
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
  } else if (page.file === '06-planning.md') {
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
  } else if (page.file === '07-recovery.md') {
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
      field.append(area)
      el.append(field)
    }
  }
  el.onchange?.()
  activeLabs.set(page.file,el)
  return el
}
