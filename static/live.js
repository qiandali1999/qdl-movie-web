import { button, element, find, message } from './ui.js'
import { watchLive } from './player.js'
import { download, mergeChannels, parseList, secureUrl, tvBox } from './subscriptions.js'

const storageKey = 'qdl.live.v1'

function readSources() {
  try {
    const stored = JSON.parse(localStorage.getItem(storageKey) || '[]')
    return stored.filter(source => typeof source?.name === 'string' && Array.isArray(source.channels)
      && source.channels.every(channel => typeof channel?.name === 'string' && secureUrl(channel.url)))
  } catch { return [] }
}

export function showLive(main, navigate) {
  const sources = readSources()
  const stations = mergeChannels(sources)
  const panel = element('section', 'live')
  main.replaceChildren(panel)
  const heading = element('div', 'bar')
  const manage = () => navigate('manage')
  heading.append(element('h1', '', '电视直播'), button('资源管理', manage, null, 'pill'))
  panel.append(heading)
  if (!stations.length) {
    const empty = element('section', 'live-empty')
    const enabled = sources.length > 0
    empty.append(element('h2', '', enabled ? '当前没有启用的订阅' : '添加你的第一个频道'),
      element('p', '', enabled ? '启用订阅后，频道会出现在这里。' : '支持 M3U、TXT 和 TVBox 直播列表，也可添加单个频道。'),
      button(enabled ? '管理订阅' : '添加订阅', manage, null, 'pill primary'))
    if (find('[data-category="直播"]')) empty.append(button('查看原站直播', () => navigate('category', '直播'), 'next', 'more'))
    panel.append(empty)
    return
  }
  const filters = element('div', 'live-filters')
  const search = element('input')
  search.type = 'search'
  search.placeholder = '搜索频道'
  search.setAttribute('aria-label', search.placeholder)
  const groups = element('select')
  groups.setAttribute('aria-label', '频道分组')
  groups.add(new Option('全部分组', ''))
  for (const group of new Set(stations.flatMap(item => [...item.groups]))) groups.add(new Option(group, group))
  const count = element('p')
  const list = element('div', 'stations')
  const more = button('加载更多', () => render(false), null, 'pill')
  filters.append(groups, search)
  panel.append(filters, count, list, more)
  let matches = [], offset = 0
  function render(reset = true) {
    if (reset) {
      const term = search.value.trim().toLowerCase()
      matches = stations.filter(item => (!groups.value || item.groups.has(groups.value)) && item.name.toLowerCase().includes(term))
      offset = 0
      list.replaceChildren()
      count.textContent = matches.length ? `${matches.length} 个频道 · ${sources.filter(item => !item.disabled).length} 个已启用资源` : '没有匹配的频道，试试其他分组或关键词。'
    }
    for (const station of matches.slice(offset, offset + 60)) {
      const control = button(station.name, () => watchLive(station), 'play', 'station', true)
      const info = element('span')
      info.append(element('strong', '', station.name), element('small', '', `${[...station.groups].join(' / ')} · ${station.lines.size} 条线路`))
      control.append(info)
      list.append(control)
    }
    offset += 60
    more.hidden = offset >= matches.length
  }
  search.oninput = groups.onchange = () => render()
  render()
}

export function manageSources(main, navigate, signal) {
  main.replaceChildren(find('#manage-template').content.cloneNode(true))
  const status = find('#source-status')
  const list = find('#source-list')
  const add = find('#add-source')
  const kind = find('#kind')
  const input = find('#source-data')
  const name = find('#source-name')
  const file = find('#source-file')
  const choices = find('#choices')
  const controls = Array.from(main.querySelectorAll('.import-panel button, .import-panel input, .import-panel textarea, .import-panel select'))
  let sources = readSources()
  let options = []
  find('#to-live').onclick = () => navigate('live')

  function save(next) {
    if (signal.aborted) return
    try { localStorage.setItem(storageKey, JSON.stringify(next)) }
    catch { throw new Error('本机存储不可用或空间不足，未保存修改') }
    sources = next
    draw()
  }

  async function run(action) {
    status.textContent = '处理中…'
    list.inert = true
    choices.inert = true
    controls.forEach(control => { control.disabled = true })
    try { status.textContent = await action() }
    catch (error) { status.textContent = error.message }
    finally {
      controls.forEach(control => { control.disabled = false })
      list.inert = false
      choices.inert = false
    }
  }

  function store(source) {
    const existing = sources.find(item => source.url ? item.url === source.url : !item.url && item.name === source.name)
    if (existing && !source.url && !confirm(`替换已有的「${existing.name}」？`)) return '已取消'
    const entry = { ...source, updated: Date.now(), disabled: existing?.disabled || false }
    save(existing ? sources.map(item => item === existing ? entry : item) : [...sources, entry])
    return `${entry.name} 已保存 ${source.channels.length} 条线路${source.skipped ? `，跳过 ${source.skipped} 条` : ''}`
  }

  async function refresh(source) {
    const { text, base } = await download(source.url, signal)
    return store({ ...source, ...parseList(text, base) })
  }

  function draw() {
    list.replaceChildren()
    if (!sources.length) list.append(message('还没有添加资源'))
    sources.forEach((source, index) => {
      const row = element('article', 'live-resource')
      const details = element('div')
      const state = source.disabled ? '已停用' : `优先级 ${index + 1}`
      details.append(element('strong', '', source.name), element('p', '', `${state} · ${source.channels.length} 条线路 · ${new Date(source.updated).toLocaleString()}`))
      const actions = element('div', 'actions')
      const move = direction => run(() => {
        const next = sources.slice()
        next.splice(index, 1)
        next.splice(index + direction, 0, source)
        save(next)
        return '已更新线路优先级'
      })
      if (index) actions.append(button('上移', () => move(-1)))
      if (index + 1 < sources.length) actions.append(button('下移', () => move(1)))
      if (source.url) actions.append(button('检测更新', () => run(() => refresh(source))))
      actions.append(button(source.disabled ? '启用' : '停用', () => run(() => {
        save(sources.map(item => item === source ? { ...item, disabled: !item.disabled } : item))
        return source.disabled ? '已启用' : '已停用'
      })), button('删除', () => {
        if (confirm(`删除「${source.name}」及其本机频道？`)) run(() => {
          save(sources.filter(item => item !== source))
          return '已删除'
        })
      }))
      row.append(details, actions)
      list.append(row)
    })
  }

  function resetChoices() {
    choices.replaceChildren()
    options = []
    add.textContent = kind.value === 'channel' ? '添加频道' : '读取并添加'
  }

  function preview(entries) {
    if (!entries.length) throw new Error('配置中没有直播列表')
    options = entries.map(entry => {
      const label = element('label')
      const check = element('input')
      check.type = 'checkbox'
      check.disabled = !entry.url
      label.append(check, element('span', '', `${entry.name} · ${entry.url ? new URL(entry.url).hostname : '不支持此地址，仅限 HTTPS'}`))
      choices.append(label)
      return { check, entry }
    })
    add.textContent = '导入所选订阅'
    return `已识别 ${entries.length} 份列表，请勾选需要的订阅`
  }

  input.oninput = resetChoices
  kind.onchange = () => {
    resetChoices()
    const single = kind.value === 'channel'
    find('#load-file').hidden = single
    find('#source-help').hidden = single
    name.placeholder = single ? '频道名称（必填）' : '资源名称（订阅可选填）'
    input.placeholder = single ? '粘贴 HTTPS 播放地址' : '粘贴 HTTPS 订阅地址、频道列表或 TVBox JSON'
  }
  find('#load-file').onclick = () => file.click()
  file.onchange = () => {
    const selected = file.files[0]
    if (!selected) return
    file.value = ''
    run(async () => {
      if (selected.size > 4 * 1024 * 1024) throw new Error('文件超过 4 MB，请拆分后导入')
      input.value = await selected.text()
      name.value = selected.name.slice(0, 60)
      resetChoices()
      return '文件已读取，点击「读取并添加」继续'
    })
  }
  add.onclick = () => run(async () => {
    if (options.length) {
      const selected = options.filter(option => option.check.checked)
      if (!selected.length) return '请先勾选订阅'
      const results = []
      for (const { entry, check } of selected) {
        if (signal.aborted) break
        status.textContent = `正在读取 ${entry.name}…`
        try { results.push(await refresh(entry)); check.checked = false }
        catch (error) { results.push(`${entry.name} · ${error.message}`) }
      }
      return results.join('\n')
    }
    const raw = input.value.trim()
    const title = name.value.trim()
    if (!raw || raw.length > 4 * 1024 * 1024) throw new Error('请输入地址或不超过 4 MB 的列表')
    let result
    if (kind.value === 'channel') {
      const url = secureUrl(raw)
      if (!url || !title) throw new Error('请输入频道名称和有效的 HTTPS 播放地址')
      result = store({ name: title, channels: [{ name: title, group: '自选', url }] })
    } else {
      const url = /^https?:\/\//i.test(raw) ? secureUrl(raw) : ''
      const { text, base } = url ? await download(url, signal) : { text: raw }
      if (text.trimStart().startsWith('{')) return preview(tvBox(text, base))
      const parsed = parseList(text, base)
      result = store({ name: title || (url ? new URL(url).hostname : parsed.channels[0].name), url, ...parsed })
    }
    if (result !== '已取消') input.value = name.value = ''
    return result
  })
  draw()
}
