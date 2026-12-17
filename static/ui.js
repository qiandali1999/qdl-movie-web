export const find = selector => document.querySelector(selector)

export function element(tag, className = '', text = '') {
  const node = document.createElement(tag)
  node.className = className
  node.textContent = text
  return node
}

export function button(label, action, icon, className = '', iconOnly = false) {
  const control = element('button', className, iconOnly ? '' : label)
  control.setAttribute('aria-label', label)
  if (icon) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    const use = document.createElementNS(svg.namespaceURI, 'use')
    use.setAttribute('href', `#${icon}`)
    svg.append(use)
    control.prepend(svg)
  }
  control.onclick = action
  return control
}

export function message(text, retry) {
  const box = element('div', 'message', text)
  box.setAttribute('role', 'status')
  if (retry) box.append(button('重试', retry, null, 'pill'))
  return box
}

export async function api(path, options) {
  const response = await fetch(`/api/${path}`, options)
  if (!response.ok) throw new Error('请求失败')
  const result = await response.json()
  if (Number(result.code) === 0 || result.error) throw new Error('数据暂不可用')
  return result
}

function read(key) {
  try {
    const data = JSON.parse(localStorage.getItem(`qdl.${key}`))
    if (Array.isArray(data)) return data.filter(item => item?.vod_id != null)
  } catch {}
  return []
}

export const library = { favorites: read('favorites'), history: read('history') }
export const same = (first, second) => String(first.vod_id) === String(second.vod_id)
export const progress = movie => library.history.find(record => same(record, movie))

export function update(key, movie, fields = {}) {
  const { vod_id, vod_name, vod_pic, vod_remarks } = movie
  const items = library[key].filter(item => !same(item, movie))
  if (fields) items.unshift({ vod_id, vod_name, vod_pic, vod_remarks, ...fields })
  library[key] = key === 'history' ? items.slice(0, 100) : items
  try { localStorage.setItem(`qdl.${key}`, JSON.stringify(library[key])) } catch {}
}

export function favorite(movie) {
  const saved = () => library.favorites.some(item => same(item, movie))
  const control = button('收藏', () => {
    update('favorites', movie, saved() ? null : {})
    refresh()
  }, 'heart', 'pill favorite')
  function refresh() {
    const active = saved()
    control.lastChild.textContent = active ? '已收藏' : '收藏'
    control.setAttribute('aria-pressed', active)
  }
  refresh()
  return control
}
