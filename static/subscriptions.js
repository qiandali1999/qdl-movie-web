const limit = 4 * 1024 * 1024

export function secureUrl(value, base) {
  try {
    if (typeof value !== 'string' || !value.trim() || /[|\r\n]/.test(value)) return ''
    const url = new URL(value.trim(), base)
    if (url.protocol !== 'https:' || url.username || url.password) return ''
    url.hash = ''
    return url.href
  } catch { return '' }
}

export function parseList(text, base) {
  if (text.length > limit) throw new Error('列表超过 4 MB，请拆分后再导入')
  if (/^#EXT-X-(STREAM-INF|TARGETDURATION|MEDIA-SEQUENCE|PART):/im.test(text)) {
    throw new Error('这是单频道 HLS 播放清单，请使用「单个频道」添加播放地址')
  }
  const channels = []
  let pending, group = '', skipped = 0
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim()
    if (!line) continue
    if (/^#EXTINF:/i.test(line)) {
      const parts = line.match(/^#EXTINF:((?:"[^"]*"|[^",])*),(.*)$/i)
      const attributes = parts?.[1] || ''
      pending = {
        name: parts?.[2].trim() || attributes.match(/tvg-name="([^"]+)"/i)?.[1],
        group: attributes.match(/group-title="([^"]+)"/i)?.[1] || ''
      }
      continue
    }
    if (/^#EXTGRP:/i.test(line) && pending) pending.group = line.slice(8).trim()
    if (line.startsWith('#')) continue
    let address = line
    if (!pending) {
      const comma = line.indexOf(',')
      if (comma < 1) continue
      const name = line.slice(0, comma).trim()
      address = line.slice(comma + 1).trim()
      if (address === '#genre#') { group = name; continue }
      pending = { name, group }
    }
    const url = secureUrl(address, base)
    if (url && pending.name) {
      channels.push({ name: pending.name.slice(0, 100), group: pending.group.slice(0, 60) || '其他', url })
    } else skipped++
    pending = null
  }
  if (!channels.length) throw new Error('未找到可用的 HTTPS 频道，请检查列表格式和地址')
  return { channels, skipped }
}

export function tvBox(text, base) {
  let config
  try { config = JSON.parse(text) } catch { throw new Error('无法解析 JSON，请检查文件格式') }
  if (!Array.isArray(config?.lives)) throw new Error('配置中没有 lives 直播列表')
  return config.lives.map((entry, index) => ({
    name: String(entry?.name || `订阅 ${index + 1}`).slice(0, 60),
    url: secureUrl(entry?.url, base)
  }))
}

export async function download(url, signal) {
  if (!secureUrl(url)) throw new Error('请使用不带用户名和密码的 HTTPS 地址')
  const controller = new AbortController()
  const cancel = () => controller.abort()
  if (signal.aborted) throw new Error('已取消')
  signal.addEventListener('abort', cancel)
  const timer = setTimeout(cancel, 15000)
  try {
    const response = await fetch(url, {
      signal: controller.signal, credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store'
    })
    if (!response.ok) throw new Error(`列表读取失败（HTTP ${response.status}）`)
    if (!response.body) throw new Error('未收到列表内容')
    const reader = response.body.getReader()
    const decoder = new TextDecoder()
    let size = 0, text = ''
    while (true) {
      const { value, done } = await reader.read()
      if (done) break
      size += value.length
      if (size > limit) {
        cancel()
        throw new Error('列表超过 4 MB，请拆分后再导入')
      }
      text += decoder.decode(value, { stream: true })
    }
    return { text: text + decoder.decode(), base: response.url }
  } catch (error) {
    if (error.name === 'AbortError') throw new Error('读取超时或已取消')
    if (error instanceof TypeError) throw new Error('网络或跨域限制导致读取失败，可下载列表后导入文件')
    throw error
  } finally {
    clearTimeout(timer)
    signal.removeEventListener('abort', cancel)
  }
}

export function mergeChannels(sources) {
  const catalog = new Map()
  for (const source of sources) {
    if (source.disabled) continue
    for (const channel of source.channels) {
      const key = channel.name.trim().normalize('NFKC').toLowerCase()
      if (!catalog.has(key)) catalog.set(key, { name: channel.name, groups: new Set(), lines: new Map() })
      const station = catalog.get(key)
      station.groups.add(channel.group)
      if (!station.lines.has(channel.url)) station.lines.set(channel.url, source.name)
    }
  }
  return [...catalog.values()]
}
