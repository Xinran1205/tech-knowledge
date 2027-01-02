// 各实验只计算本页给定的情形，切换文章时恢复初值。
// 模板仅使用课程常量和由选项算出的数字，不插入网址、搜索词或外部数据。
(() => {
  const number = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 3 })
  const percent = new Intl.NumberFormat('zh-CN', { style: 'percent', minimumFractionDigits: 1, maximumFractionDigits: 1 })
  const n = value => number.format(value)

  function segment(size, tone = 'blue') {
    return `<i class="tk-lab-${tone}" style="width:${size * 100}%"></i>`
  }
  function bar(name, strips, value) {
    return `<div class="tk-lab-bar">
      <span>${name}</span><span class="tk-lab-track">${strips}</span><b>${value}</b>
    </div>`
  }
  function step(name, value, status = 'blue') {
    return `<div class="tk-lab-step tk-lab-${status}"><b>${name}</b><span>${value}</span></div>`
  }

  const labs = {
    replicas: {
      title: '促销开始后，哪一段先忙不过来？',
      hint: '每秒来 500 笔订单，每台每秒处理 50 笔，每笔写入一次。部署总数里包括临时下线的机器。',
      fields: [
        ['replicas', '部署副本', ['10 台', '12 台', '8 台', '11 台']],
        ['down', '临时下线', ['0 台', '1 台']],
        ['writes', '写入上限', ['300 笔/秒', '600 笔/秒']]
      ],
      compute([size, lost, sink]) {
        const count = [10, 12, 8, 11][size] - lost
        const writes = [300, 600][sink]
        const app = count * 50
        const rate = Math.min(500, app, writes)
        const gap = 500 - rate
        const resource = app < writes ? '应用' : '数据库'
        return {
          plot: bar('请求到达', segment(500 / 600, 'slate'), '500')
            + bar('应用上限', segment(app / 600), app)
            + bar('写入上限', segment(writes / 600, 'teal'), writes)
            + bar('最多完成', segment(rate / 600, 'teal') + segment(gap / 600, 'loss'), rate)
            + `<div class="tk-lab-note">统一刻度为 0 到 600 笔/秒。${gap ? '斜纹部分是当秒来不及完成的订单。' : '全部到达请求都有处理额度。'}</div>`,
          answer: `在线 ${count} 台，应用上限为 ${count} × 50 = ${app} 笔/秒。${gap
            ? `${resource}先达到上限，每秒最多完成 ${rate} 笔。30 秒后积压 (500 − ${rate}) × 30 = ${n(gap * 30)} 笔。`
            : `每秒能完成 500 笔，30 秒后积压 0 笔。${app === 500 ? '应用刚好满载，再少一台就跟不上。' : '应用和数据库的容量都有余量。'}`}`,
          limit: '从空队列开始，按恒定速率估算，未计启动、拒绝、超时和流量波动。'
        }
      }
    },

    'tool-loop': {
      title: '有运单号，客服就能回答“已发货”吗？',
      hint: '顾客想知道订单 O17 是否已交给承运商。比较“只查订单”和允许查物流却超时，哪一步停了下来？',
      fields: [
        ['waybill', '订单系统', ['有运单 Y8', '无运单号']],
        ['access', '查询权限', ['订单和物流', '只查订单', '均未授权']],
        ['carrier', '若能查物流', ['已揽收', '仅已建单', '查询超时']]
      ],
      compute([missing, access, carrier]) {
        const canRead = access !== 2
        const canTrace = !missing && access === 0
        const received = canTrace && carrier === 0
        const count = Number(canRead) + Number(canTrace)
        const order = !canRead ? '无权限，未发请求' : missing ? 'O17 尚无运单号' : 'O17 对应运单 Y8'
        const tracking = !canRead || missing ? '没有可用的运单号，未发请求'
          : !canTrace ? '无权限，未发请求'
          : ['承运商记录了揽收', '承运商只登记了运单', '请求已发，未收到结果'][carrier]
        const reason = !canRead ? '先核实能否查看这笔订单。'
          : missing ? '需要补充运单号或另一份交接记录。'
          : !canTrace ? '请有权限的同事核对运单 Y8 的揽收记录。'
          : ['可以答复顾客“承运商已揽收 Y8”。',
              '只能确认已建单，还缺快递接手包裹的记录。',
              '物流查询超时。不能据此告诉顾客包裹还没有发出。'][carrier]
        return {
          plot: step('查订单', order, canRead ? 'blue' : 'slate')
            + step('查物流', tracking, canTrace ? 'blue' : 'slate')
            + step('能确认的事', received ? '已揽收' : '揽收状态仍待确认', received ? 'teal' : 'warning'),
          description: `${order}。${canTrace ? tracking + '。' : ''}`,
          answer: `按当前条件会发起 ${count} 次查询。${reason}`,
          limit: '纸上演练。每项查询最多发一次，没有真实订单或网络请求。未发出的查询不会提供证据。'
        }
      }
    },

    retry: {
      title: '第一次下单超时，第二次按提交会多一单吗？',
      hint: '第一次用键 K1 买一把伞。换键会发送 K2，改购物车会把数量从一把改成两把。',
      fields: [
        ['first', '第一次', ['提交成功，回信丢失', '请求没送到']],
        ['retry', '第二次', ['原键，原购物车', '换键，原购物车', '原键，改购物车']],
        ['policy', '服务端处理', ['按键去重并核对内容', '每次都建单']]
      ],
      compute([unseen, edit, alwaysCreate]) {
        const hasRecord = !unseen && !alwaysCreate && edit !== 1
        const conflict = hasRecord && edit === 2
        const count = 1 - unseen + Number(!hasRecord)
        const request = edit === 1 ? '新键 K2' : '原键 K1'
        const result = conflict ? '拒绝，购物车内容变了'
          : hasRecord ? '找回原单，不再写入' : '新建订单'
        const effect = count === 2 ? (edit === 2 ? '两份不同的购物车都被提交了。' : '同一份购物车下了两次单。')
          : conflict ? '原订单保留。要调整数量，需另走改单流程。'
          : hasRecord ? '第二次取回了第一次的订单号。'
          : '首次没到达，第二次才真正创建订单。'
        return {
          plot: step('首次 · K1', unseen ? '未到达，0 单' : '已写入 1 单，回信丢失', unseen ? 'slate' : 'blue')
            + step('再次提交', `${request} · ${edit === 2 ? '新' : '原'}购物车`)
            + step('服务端', result, conflict || count > 1 ? 'warning' : 'teal'),
          answer: `共 ${count} 笔订单。${effect}${!hasRecord && !unseen
            ? alwaysCreate ? '服务端没有用键去重，沿用原键也拦不住。' : '换了键，服务把这当作另一次购买。'
            : ''}`,
          limit: '只讨论串行建单，第二次请求与回信均送达。开启去重时，键、购物车内容和订单在同一事务中保存，记录尚未过期。'
        }
      }
    },

    'db-pool': {
      title: '等会员服务时，还需要占用连接吗？',
      hint: '每秒 500 个请求，每笔订单写入并提交用 10 毫秒。试着先还连接，再等会员服务。',
      fields: [
        ['pool', '池中连接', ['10 条', '5 条', '20 条']],
        ['wait', '外部等待', ['30 ms', '10 ms', '90 ms']],
        ['scope', '归还连接', ['等待后', '等待前']]
      ],
      compute([size, delay, early]) {
        const pool = [10, 5, 20][size]
        const wait = [30, 10, 90][delay]
        const total = 10 + wait
        const hold = early ? 10 : total
        const need = 500 * hold / 1000
        const upper = 1000 * pool / hold
        const shortage = 500 - upper
        return {
          plot: bar('请求用时', segment(10 / 100) + segment(wait / 100, 'slate'), `${total} ms`)
            + bar('持有连接', segment(hold / 100, 'teal'), `${hold} ms`)
            + '<div class="tk-lab-note">横轴固定为 100 毫秒。两行都从借到连接开始。上方先保存订单，再等会员服务。</div>',
          description: `请求用时 ${total} 毫秒，持有连接 ${hold} 毫秒。`,
          answer: `连接池理论上限为 ${pool} × 1,000 ÷ ${hold} = ${n(upper)} 次/秒。要接下每秒 500 次，平均需要 ${need} 条连接。${shortage > 0
            ? `每秒有 ${shortage} 次超出上限。`
            : shortage === 0 ? '当前刚好满载，没有波动余量。' : '池有余量，实际完成量仍受流量和其他资源限制。'}`,
          limit: '每个请求借一次连接，忽略排队和切换时间。提前归还的前提是事务可以结束，后续工作不依赖这条连接。'
        }
      }
    },

    softmax: {
      title: '概率最高的意图一定会被选中吗？',
      hint: '分数按查件、退款、开票排列。指针落在哪段，就选哪个意图。切换温度保留同一次抽样。',
      fields: [
        ['logits', '三个原始分数', ['2、1、0', '12、11、10', '1、2、0']],
        ['temperature', '温度', ['1', '0.5', '2']],
        ['sample', '抽样值', ['0.71', '0.2', '0.95']]
      ],
      compute([scores, t, sample]) {
        const logits = [[2, 1, 0], [12, 11, 10], [1, 2, 0]][scores]
        const temperature = [1, 0.5, 2][t]
        const draw = [0.71, 0.2, 0.95][sample]
        const weights = logits.map(z => Math.exp((z - Math.max(...logits)) / temperature))
        const sum = weights.reduce((a, b) => a + b, 0)
        const probabilities = weights.map(weight => weight / sum)
        const selected = draw < probabilities[0] ? 0 : draw < probabilities[0] + probabilities[1] ? 1 : 2
        const intents = ['查件', '退款', '开票']
        const colors = ['blue', 'teal', 'warning']
        return {
          plot: `<div class="tk-lab-keys">${probabilities.map((p, i) =>
            `<span class="tk-lab-${colors[i]}">${intents[i]} ${percent.format(p)}</span>`).join('')}</div>
            <div class="tk-lab-rule">
              <div class="tk-lab-track">${probabilities.map((p, i) => segment(p, colors[i])).join('')}</div>
              <b style="left:${draw * 100}%">${n(draw)}</b>
            </div>`,
          description: probabilities.map((p, i) => intents[i] + ' ' + percent.format(p)).join('，') + '。',
          answer: `抽到 ${n(draw)}，选中${intents[selected]}。分界点约为 ${n(probabilities[0])} 和 ${n(probabilities[0] + probabilities[1])}。${scores === 1
            ? '三项各加 10 后分数差不变，概率也不变。'
            : selected === logits.indexOf(Math.max(...logits)) ? '这次恰好落在概率最高的区间。' : '区间较窄，仍有机会被抽中。'}`,
          limit: '这里只比较三项，按完整精度划分左闭右开区间，显示值经过四舍五入。模型的偏好不能证明顾客的真实意图。'
        }
      }
    },

    'kv-cache': {
      title: '第九条会话还能放进显存吗？',
      hint: '每个词元要保存 128 KiB 的键和值。调整预算时，观察每条会话需要的显存和能容纳的会话数。',
      fields: [
        ['tokens', '每条会话的词元', ['8,192', '4,096', '16,384']],
        ['batch', '并发会话', ['8 条', '9 条', '4 条', '16 条']],
        ['memory', '缓存可用显存', ['8 GiB', '4 GiB', '12 GiB']]
      ],
      compute([size, batch, memory]) {
        const tokens = [8192, 4096, 16384][size]
        const sessions = [8, 9, 4, 16][batch]
        const budget = [8, 4, 12][memory]
        const perSession = tokens * 128 / (1024 * 1024)
        const total = perSession * sessions
        const capacity = Math.floor(budget / perSession)
        const scale = Math.max(budget, total)
        const pieces = Array.from({ length: sessions }, (_, i) =>
          segment(perSession / scale, i < capacity ? 'blue' : 'loss')).join('')
        return {
          plot: bar('可用显存', segment(budget / scale, 'teal'), `${budget} GiB`)
            + bar('会话需求', pieces, `${total} GiB`)
            + `<div class="tk-lab-note">每一格对应一条会话的缓存，${n(tokens)} × 128 KiB = ${n(perSession)} GiB。${total > budget ? '斜纹是超出预算的部分。' : ''}</div>`,
          answer: `${sessions} 条会话共需 ${total} GiB，${total > budget ? '超出 ' + (total - budget) + ' GiB'
            : total === budget ? '刚好占满' : '还剩 ' + (budget - total) + ' GiB'}。按当前长度，最多能放 ${capacity} 条同样长的会话。`,
          limit: '只算独立、等长的稠密 KV 缓存。预算已扣除其他开销，未计共享、碎片或后续生成。'
        }
      }
    }
  }

  window.mountLab = (el, lab) => {
    if (!Object.hasOwn(labs, lab)) throw new Error('实验不存在，请核对课程目录')
    const { title, hint, fields, compute } = labs[lab]
    el.innerHTML = `<section class="tk-lab" aria-label="${title}">
      <div class="tk-lab-head"><b>${title}</b><button type="button">重置实验</button></div>
      <div class="tk-lab-hint">${hint}</div>
      <div class="tk-lab-fields"></div>
      <div class="tk-lab-plot" aria-hidden="true"></div>
      <output aria-live="polite" aria-atomic="true"></output>
      <div class="tk-lab-limit"></div>
    </section>`
    const controls = el.querySelector('.tk-lab-fields')
    const plot = el.querySelector('.tk-lab-plot')
    const result = el.querySelector('output')
    const selects = fields.map(([name, label, items]) => {
      const field = document.createElement('label')
      const select = document.createElement('select')
      select.name = name
      select.autocomplete = 'off'
      for (const item of items) select.add(new Option(item))
      field.append(label, select)
      controls.append(field)
      return select
    })
    function render() {
      const view = compute(selects.map(field => field.selectedIndex))
      plot.innerHTML = view.plot
      // 图中已有的数字和观察只需给读屏软件补一份文字。
      const description = document.createElement('span')
      description.className = 'tk-lab-description'
      description.textContent = view.description || ''
      result.replaceChildren(description, view.answer)
      el.querySelector('.tk-lab-limit').textContent = view.limit
    }
    controls.addEventListener('change', render)
    el.querySelector('button').addEventListener('click', () => {
      selects.forEach(field => { field.selectedIndex = 0 })
      render()
    })
    render()
  }
})()
