import { api, button, element, favorite, find, message, progress, update } from './ui.js'

const dialog = find('dialog')
const screen = find('#screen')
const pageSize = 50
let detail, stream, movie, sources, selected, episode, reversed, page

function stop() {
  stream?.abort()
  stream = null
  screen.replaceChildren()
}

function leave() {
  detail?.abort()
  stop()
  dialog.close()
}

window.addEventListener('popstate', () => { if (dialog.open) leave() })
find('#back').onclick = () => history.back()
dialog.oncancel = event => {
  event.preventDefault()
  history.back()
}

function episodes(source) {
  return String(source.url || '').split('#').flatMap((part, index) => {
    if (!part.trim()) return []
    const label = part.includes('$') ? part.split('$')[0].trim() : ''
    return [{ index, label: label || `第${index + 1}集` }]
  })
}

function drawEpisodes() {
  const items = selected.episodes
  const order = reversed ? [...items].reverse() : items
  find('#total').textContent = `共 ${items.length} 集`
  find('#order').hidden = items.length < 2
  find('#order').textContent = reversed ? '正序' : '倒序'
  const groups = find('#groups')
  groups.replaceChildren()
  if (items.length > pageSize) {
    for (let offset = 0; offset < items.length; offset += pageSize) {
      const group = offset / pageSize
      const label = `${offset + 1}–${Math.min(offset + pageSize, items.length)}`
      groups.append(button(label, () => { page = group; drawEpisodes() }, null, group === page ? 'active' : ''))
    }
  }
  const list = order.slice(page * pageSize, (page + 1) * pageSize)
  const grid = find('#episodes')
  grid.classList.toggle('wide', list.some(item => item.label.length > 4))
  grid.replaceChildren(...list.map(item => {
    const control = button(item.label, () => play(item), null, item === episode ? 'active' : '')
    control.title = item.label
    return control
  }))
}

function locateEpisode() {
  const position = selected.episodes.indexOf(episode)
  page = Math.floor((reversed ? selected.episodes.length - 1 - position : position) / pageSize)
  drawEpisodes()
}

find('#order').onclick = () => { reversed = !reversed; locateEpisode() }

function choose(source, auto, previous) {
  const match = source.episodes.find(item => item.label === previous)
  selected = source
  episode = match || source.episodes[0]
  find('#sources').replaceChildren(...sources.map((item, index) => {
    const control = button(item.name || item.code || `线路 ${index + 1}`, () => {
      if (selected !== item) choose(item, movie.live || Boolean(stream), episode.label)
    }, null, item === source ? 'active' : '')
    control.disabled = !item.episodes.length
    return control
  }))
  if (auto && (!previous || match || source.episodes.length === 1)) return play(episode)
  stop()
  find('#now').textContent = ''
  locateEpisode()
  if (previous && !match && source.episodes.length > 1) {
    screen.append(message('这个播放源的集名不同，请重新选集'))
    return
  }
  const playLabel = progress(movie)?.episode === episode.label ? '继续播放' : '播放'
  const poster = element('img', 'preview')
  poster.alt = ''
  if (movie.vod_pic) poster.src = movie.vod_pic
  poster.onerror = () => poster.remove()
  screen.append(poster, button(`${playLabel} · ${episode.label}`, () => play(episode), 'play', 'pill primary'))
}

function openPlayer(item, live) {
  detail?.abort()
  stop()
  if (!dialog.open) {
    history.pushState({ player: true }, '')
    dialog.showModal()
  }
  dialog.scrollTop = 0
  find('aside').scrollTop = 0
  find('#title').textContent = item.vod_name
  find('#selection').hidden = live
  find('#live-status').hidden = !live
  find('#save').replaceChildren()
  if (!live) find('#save').append(favorite(item))
  find('#now').textContent = ''
}

export function watchLive(station) {
  movie = { vod_name: station.name, live: true }
  openPlayer(movie, true)
  find('aside').hidden = false
  sources = Array.from(station.lines, ([direct, name], index) => ({
    direct, name: `${index + 1} · ${name}`, episodes: [{ label: '直播', index: 0 }]
  }))
  choose(sources[0], true)
}

export async function watch(item, auto) {
  openPlayer(item, false)
  find('aside').hidden = true
  screen.replaceChildren(message('正在获取播放源…'))
  detail = new AbortController()
  const { signal } = detail
  try {
    const { data } = await api(`detail?id=${encodeURIComponent(item.vod_id)}`, { signal })
    if (signal.aborted) return
    movie = item
    sources = (data.vod_info.vod_url_with_player || []).map(source => ({ ...source, episodes: episodes(source) }))
    const record = progress(movie)
    const source = sources.find(item => item.code === record?.source && item.episodes.length)
      || sources.find(item => item.episodes.length)
    if (!source) return screen.replaceChildren(message('暂无可用播放源'))
    reversed = false
    find('aside').hidden = false
    choose(source, auto, record?.episode)
  } catch {
    if (!signal.aborted) screen.replaceChildren(message('播放源加载失败', () => watch(item, auto)))
  }
}

function remember(video, signal) {
  const entry = movie
  const label = episode.label
  const source = selected.code
  let started = false
  let lastSaved = 0
  function save() {
    if (!started) return
    const duration = video.duration
    const time = !video.ended && Number.isFinite(duration) ? Math.floor(video.currentTime) : 0
    const percent = duration > 0 ? Math.floor(time / duration * 100) : 0
    update('history', entry, { source, episode: label, time, percent })
    lastSaved = Date.now()
  }
  video.onloadedmetadata = () => {
    const record = progress(entry)
    if (record?.episode === label && record.time && Number.isFinite(video.duration) && record.time < video.duration - 5) {
      video.currentTime = record.time
    }
  }
  video.onplaying = () => { started = true; save() }
  video.ontimeupdate = () => { if (Date.now() - lastSaved > 5000) save() }
  video.onpause = video.onended = save
  window.addEventListener('pagehide', save, { signal })
  signal.addEventListener('abort', () => { save(); started = false })
}

async function play(item, retryHls = false) {
  stop()
  stream = new AbortController()
  const { signal } = stream
  episode = item
  if (!movie.live) locateEpisode()
  find('#now').textContent = `${selected.name || selected.code} · ${item.label}`
  const { episodes: list, ...player } = selected
  const fail = (text = '播放失败，请重试或切换播放源') => {
    if (signal.aborted) return
    stop()
    if (movie.live) find('#live-status').textContent = '连接失败，可选择其他线路'
    screen.append(message(text, () => play(item)))
  }
  const timer = setTimeout(() => fail('播放超时，请切换播放源'), 30000)
  const ready = () => clearTimeout(timer)
  signal.addEventListener('abort', ready)
  try {
    const live = movie.live
    if (live) find('#live-status').textContent = '正在连接频道…'
    const result = live ? { url: selected.direct } : await api('resolve', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, signal,
      body: JSON.stringify({ item: player, vod_id: movie.vod_id, episode_index: item.index, token: '' })
    })
    if (signal.aborted) return
    if (!/^https?:\/\//i.test(result.url)) return fail()
    const video = element('video')
    video.controls = video.playsInline = true
    video.oncanplay = ready
    const playlist = retryHls || result.type === 'm3u8' || /\.m3u8(?:$|[?#])/i.test(result.url)
    const nativeHls = video.canPlayType('application/vnd.apple.mpegurl')
    let canRetry = live && !playlist && !nativeHls && !/\.(mp4|webm|ogg|wav)(?:$|[?#])/i.test(result.url)
    const handleError = () => {
      if (signal.aborted) return
      if (canRetry && window.Hls?.isSupported()) return play(item, true)
      fail()
    }
    video.onerror = handleError
    if (live) {
      video.addEventListener('playing', () => {
        canRetry = false
        if (!signal.aborted) find('#live-status').textContent = '正在播放'
      })
    } else remember(video, signal)
    let hls
    signal.addEventListener('abort', () => {
      video.pause()
      hls?.destroy()
      video.removeAttribute('src')
      video.load()
    })
    screen.append(video)
    if (playlist && !nativeHls) {
      if (!window.Hls?.isSupported()) return fail('HLS 播放器未就绪，请重试')
      hls = new window.Hls()
      hls.on(window.Hls.Events.ERROR, (event, error) => { if (error.fatal) fail() })
      hls.loadSource(result.url)
      hls.attachMedia(video)
    } else video.src = result.url
    video.play().catch(error => {
      if (error.name !== 'NotAllowedError' && error.name !== 'AbortError') handleError()
    })
  } catch { fail() }
}
