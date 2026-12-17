import { api, button, element, favorite, find, library, message, progress, update } from './ui.js'
import { watch } from './player.js'

const main = find('main')
const query = find('input')
const categories = Array.from(document.querySelectorAll('[data-category]'), node => node.dataset.category)
let view, value, refreshFeature, pageController
const lazy = new IntersectionObserver(entries => {
  for (const entry of entries) {
    if (!entry.isIntersecting) continue
    lazy.unobserve(entry.target)
    entry.target.load()
  }
}, { rootMargin: '180px' })

function image(movie, eager = false) {
  const poster = element('img')
  poster.alt = ''
  poster.loading = eager ? 'eager' : 'lazy'
  poster.onerror = () => poster.remove()
  if (/^(https?:)?\/\//i.test(movie.vod_pic)) poster.src = movie.vod_pic
  return poster
}

function card(movie, collection) {
  const record = collection === 'history'
  const box = element('article')
  const open = button(movie.vod_name, () => watch(movie, record), null, 'card', true)
  const cover = element('span', 'cover')
  cover.append(element('span', 'fallback', movie.vod_name), image(movie), element('span', 'playMark', '▶'))
  const badge = record ? movie.episode : movie.vod_remarks
  if (badge) cover.append(element('span', 'badge', badge))
  if (record && movie.percent) {
    const meter = element('span', 'progress')
    meter.style.width = `${movie.percent}%`
    cover.append(meter)
  }
  open.append(cover, element('span', 'name', movie.vod_name))
  box.append(open)
  if (collection && view !== 'home') {
    box.append(button('移除记录', () => {
      update(collection, movie, null)
      box.remove()
      if (!library[collection].length) showLibrary()
    }, 'close', 'remove', true))
  }
  return box
}

function feature(container, movies) {
  const picks = movies.filter(movie => movie.vod_pic && !/_www\d{1,3}-/i.test(movie.vod_pic)).slice(0, 5)
  for (const movie of movies) {
    if (picks.length === 5) break
    if (!picks.includes(movie)) picks.push(movie)
  }
  let index = 0
  const art = element('div', 'art')
  const copy = element('div', 'copy')
  const controls = element('div', 'controls')
  const dots = element('div', 'dots')
  const count = element('span', 'count')
  const select = (position, retries = 0) => {
    index = (position + picks.length) % picks.length
    const movie = picks[index]
    const backdrop = image(movie, true)
    const fallback = () => {
      if (!art.contains(backdrop)) return
      backdrop.remove()
      if (retries > 0) select(index + 1, retries - 1)
    }
    backdrop.onerror = fallback
    backdrop.onload = () => {
      if (backdrop.naturalWidth < 360 && retries) fallback()
    }
    backdrop.fetchPriority = 'high'
    art.replaceChildren(backdrop)
    const actions = element('div', 'actions')
    const play = progress(movie)?.time ? '继续播放' : '立即播放'
    actions.append(button(play, () => watch(movie, true), 'play', 'pill primary'), favorite(movie))
    const meta = ['电影精选', movie.vod_remarks].filter(Boolean).join('  ·  ')
    copy.replaceChildren(element('div', 'kicker', meta), element('h1', '', movie.vod_name), actions)
    count.textContent = `0${index + 1}  /  0${picks.length}`
    Array.from(dots.children).forEach((dot, number) => dot.setAttribute('aria-pressed', index === number))
  }
  picks.forEach((movie, position) => dots.append(button(movie.vod_name, () => select(position), null, 'dot', true)))
  controls.append(count, dots, button('上一部', () => select(index - 1), 'previous', 'circle', true),
    button('下一部', () => select(index + 1), 'next', 'circle', true))
  let start
  container.ontouchstart = event => { start = event.touches[0] }
  container.ontouchend = event => {
    const end = event.changedTouches[0]
    const distance = start.clientX - end.clientX
    if (Math.abs(distance) > Math.max(45, Math.abs(start.clientY - end.clientY))) select(index + Math.sign(distance))
  }
  container.replaceChildren(art, copy)
  if (picks.length > 1) container.append(controls)
  refreshFeature = () => select(index)
  select(0, picks.length - 1)
  return picks
}

function rail(section, title, movies, category) {
  const heading = element('div', 'bar')
  const row = element('div', 'rail')
  const actions = element('div', 'actions')
  actions.append(button('查看全部', () => category ? navigate('category', category) : navigate('history'), 'next', 'more'))
  for (const direction of [-1, 1]) {
    const move = () => row.scrollBy({ left: direction * row.clientWidth * .9, behavior: 'smooth' })
    actions.append(button(direction < 0 ? '向左' : '向右', move, direction < 0 ? 'previous' : 'next', 'circle', true))
  }
  function arrows() {
    actions.children[1].disabled = row.scrollLeft < 1
    actions.children[2].disabled = row.scrollLeft + row.clientWidth >= row.scrollWidth - 1
  }
  row.onscroll = arrows
  heading.append(element('h2', '', title), actions)
  row.append(...movies.map(movie => card(movie, category ? null : 'history')))
  section.replaceChildren(heading, row)
  requestAnimationFrame(arrows)
}

function recent() {
  const section = find('#recent')
  section.hidden = !library.history.length
  if (!section.hidden) rail(section, '继续观看', library.history.slice(0, 12))
}

function skeleton() {
  const row = element('div', 'rail')
  for (let index = 0; index < 8; index++) row.append(element('div', 'cover loading'))
  return row
}

function home() {
  const hero = element('section', 'hero')
  const historyRow = element('section', 'shelf')
  historyRow.id = 'recent'
  main.append(hero, historyRow)
  recent()
  const labels = { 电影: '值得一看', 剧集: '热门剧集', 综艺: '综艺精选', 动漫: '动漫放映厅' }
  for (const category of categories.slice(0, 4)) {
    const shelf = element('section', 'shelf')
    main.append(shelf)
    shelf.load = async () => {
      shelf.replaceChildren(element('h2', '', labels[category] || category), skeleton())
      try {
        const { data } = await api(`list?${new URLSearchParams({ cat: category })}`)
        if (!shelf.isConnected) return
        if (!data?.length) throw new Error()
        let cards = data
        if (category === '电影') {
          hero.hidden = false
          const picks = feature(hero, data)
          if (data.length > 10) cards = data.filter(movie => !picks.includes(movie))
        }
        rail(shelf, labels[category] || category, cards, category)
      } catch {
        if (category === '电影') hero.hidden = true
        shelf.replaceChildren(message(`${category}暂时加载失败`, shelf.load))
      }
    }
    if (category === '电影') shelf.load()
    else lazy.observe(shelf)
  }
}

function showLibrary() {
  const name = view === 'favorites' ? '我的收藏' : '观看历史'
  const grid = element('div', 'grid')
  const movies = library[view]
  grid.append(...movies.map(movie => card(movie, view)))
  main.replaceChildren(element('h1', '', name), movies.length ? grid : message(`本机暂无${name.slice(2)}记录`))
}

function browse() {
  const search = view === 'search'
  const grid = element('div', 'grid')
  const footer = element('div', 'footer')
  main.append(element('h1', '', search ? `“${value}” 的搜索结果` : value), grid, footer)
  const displayed = new Set()
  const params = new URLSearchParams(search ? { wd: value } : { cat: value })
  async function load(page) {
    params.set('page', page)
    footer.replaceChildren(page === 1 ? skeleton() : message('加载中…'))
    try {
      const { data, pagecount } = await api(`${search ? 'search' : 'list'}?${params}`)
      if (!grid.isConnected) return
      const before = displayed.size
      for (const movie of data) {
        if (displayed.has(movie.vod_id)) continue
        displayed.add(movie.vod_id)
        grid.append(card(movie))
      }
      footer.replaceChildren()
      if (!displayed.size) footer.append(message(search ? '没有找到影片，换个片名试试' : '暂无影片'))
      else if (before < displayed.size && (!pagecount || page < Number(pagecount))) {
        footer.append(button('加载更多', () => load(page + 1), null, 'pill'))
      }
    } catch {
      footer.replaceChildren(message('影片加载失败', () => load(page)))
    }
  }
  load(1)
}

function navigate(next, term = '') {
  pageController?.abort()
  pageController = new AbortController()
  view = next
  value = term
  refreshFeature = null
  lazy.disconnect()
  main.replaceChildren()
  document.body.classList.toggle('home', view === 'home')
  query.value = view === 'search' ? value : ''
  for (const tab of document.querySelectorAll('[data-view]')) {
    const active = view === tab.dataset.view && (!tab.dataset.category || value === tab.dataset.category)
    tab.setAttribute('aria-current', active ? 'page' : 'false')
    if (active && tab.closest('nav')) tab.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }
  if (view === 'home') home()
  else if (view === 'live' || view === 'manage') {
    const { signal } = pageController
    main.append(message('正在打开直播…'))
    import('./live.js').then(({ showLive, manageSources }) => {
      if (signal.aborted) return
      if (next === 'live') showLive(main, navigate)
      else manageSources(main, navigate, signal)
    }).catch(() => {
      if (!signal.aborted) main.replaceChildren(message('直播页面加载失败，请刷新页面重试'))
    })
  }
  else if (library[view]) showLibrary()
  else browse()
  window.scrollTo(0, 0)
}

document.querySelectorAll('[data-view]').forEach(tab => {
  tab.onclick = () => navigate(tab.dataset.view, tab.dataset.category)
})
find('form').onsubmit = event => {
  event.preventDefault()
  if (query.value.trim()) navigate('search', query.value.trim())
  query.blur()
}
find('dialog').onclose = () => {
  if (view === 'home') {
    recent()
    refreshFeature?.()
  } else if (library[view]) showLibrary()
}
window.onscroll = () => document.body.classList.toggle('scrolled', window.scrollY > 30)
navigate('home')
