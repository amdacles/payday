// The top of the first screen: the sky, the road to payday and Kaloy on it. Each bundle of hay is what is due that day.
// The sky goes from night to sunrise as payday gets closer. The sun is the coin he walks to. Drag along the road to look at a day.
(function () {
'use strict'
const A = window.Art, { Day } = window.Core, NS = 'http://www.w3.org/2000/svg', r1 = n => +n.toFixed(1)
const s = (t, a = {}, ...kids) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); e.append(...kids); return e }
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches
const STARS = [[.07, .2, 1.3], [.16, .36, .9], [.24, .13, 1], [.36, .46, .9], [.44, .17, 1.3], [.53, .4, 1], [.6, .11, .9], [.68, .5, 1.2], [.78, .3, .9], [.86, .42, 1.3], [.93, .24, 1], [.97, .55, .9], [.1, .56, 1]]
const bundle = (x, y, k, late) => {                                                             // a sheaf of rice straw, tied in the middle
  const g = s('g', { transform: `translate(${r1(x)} ${r1(y)}) scale(${r1(k * 10) / 10})` })
  g.append(s('path', { class: 'hay', d: 'M-11 0C-8 -6 -6 -9 -6 -13C-8 -19 -13 -24 -15 -29C-8 -33 8 -33 15 -29C13 -24 8 -19 6 -13C6 -9 8 -6 11 0Z' }), s('path', { class: 'haylines', d: 'M-8 -29L-3 -15M0 -31L0 -15M8 -29L3 -15M-4 -11L-6 -2M4 -11L6 -2' }), s('path', { class: late ? 'tie late' : 'tie', d: 'M-7.5 -16L7.5 -16L7.5 -11L-7.5 -11Z' }))
  return g
}
const rice = (x, y, k) => s('path', { class: 'tuft', d: `M${r1(x)} ${y}C${r1(x - 1 * k)} ${y - 6 * k} ${r1(x - 4 * k)} ${y - 9 * k} ${r1(x - 7 * k)} ${y - 10 * k}M${r1(x)} ${y}C${r1(x)} ${y - 7 * k} ${r1(x + 1 * k)} ${y - 11 * k} ${r1(x + 2 * k)} ${y - 13 * k}M${r1(x)} ${y}C${r1(x + 1 * k)} ${y - 5 * k} ${r1(x + 5 * k)} ${y - 8 * k} ${r1(x + 8 * k)} ${y - 8 * k}` })

class Scene {
  constructor({ say, poke }) {                                                                  // say(day number) → the words for that day · poke() → the next true fact
    this.say = say; this.land = s('svg', { class: 'land', 'aria-hidden': 'true' }); this.kaloy = new window.Kaloy({ label: '' }).ready('walk1', 'walk2', 'eat', 'jump', 'stand-blink', 'left-walk1', 'left-walk2', 'left-stand'); this.x = 0
    const el = (t, c, a = {}) => { const e = document.createElement(t); e.className = c; for (const k in a) e.setAttribute(k, a[k]); return e }
    this.el = el('div', 'world'); this.track = el('div', 'track', { role: 'slider', tabindex: '0', 'aria-label': 'The days until payday', 'aria-valuemin': '0' })
    this.him = el('button', 'him', { type: 'button', 'aria-label': 'Kaloy. Tap for a tip' }); this.him.append(this.kaloy.el); this.bubble = el('div', 'bubble', { role: 'status' }); this.words = el('span', ''); this.bubble.append(this.words)
    this.el.append(this.land, this.track, this.bubble, this.him)
    let from = null, moved = false, onHim = false
    const down = e => { if (e.button > 0 || !this.d) return; from = e.clientX; moved = false; onHim = e.currentTarget === this.him; e.currentTarget.setPointerCapture(e.pointerId) }
    const move = e => { if (from == null) return; if (!moved && Math.abs(e.clientX - from) < 7) return; moved = true; this.look(this.dayAt(e.clientX)) }
    const up = e => { if (from == null) return; from = null; if (e.type === 'pointercancel') { if (moved) this.back(); return } if (moved) this.back(1100); else if (onHim) { this.kaloy.wake?.(); this.kaloy.hop(); this.talk(poke()) } else { this.look(this.dayAt(e.clientX)); this.back(2600) } }
    for (const t of [this.track, this.him]) { t.addEventListener('pointerdown', down); t.addEventListener('pointermove', move); t.addEventListener('pointerup', up); t.addEventListener('pointercancel', up) }
    this.him.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); this.kaloy.hop(); this.talk(poke()) } })
    this.track.addEventListener('keydown', e => { const n = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key]; if (!n || !this.d) return; e.preventDefault(); this.look(Math.max(0, Math.min(this.d.days, (this.at ?? 0) + n))); this.back(4000) })
    this.track.addEventListener('blur', () => this.back())
    new ResizeObserver(() => { if (this.d && Math.abs(this.el.clientWidth - this.w) > 1) this.draw(this.d) }).observe(this.el)
    this.kaloy.live(() => this.busy)
  }
  // d: { days, load, sign, stage }   load = Plan.road()
  draw(d) {
    this.d = d; const W = this.w = this.el.clientWidth || 393, H = this.el.clientHeight || 400, g = H - 74, road = H - 47; this.g = g; this.land.setAttribute('viewBox', `0 0 ${W} ${H}`); this.land.replaceChildren()
    const kh = this.him.clientHeight || 112, kw = kh * 515 / 624; this.x0 = 6 + kw * .92; const xe = W - 34; this.step = (xe - this.x0) / Math.max(14, d.days || 14); this.px = this.x0 + this.step * (d.days || 14)
    const near = d.days == null ? .3 : d.stage === 4 ? 1.5 : 1 - Math.min(1, d.days / 15), L = this.land, sunY = g - 14 - near * 66
    if (d.stage < 2) { L.append(...STARS.map(([x, y, r]) => s('circle', { class: 'star', cx: r1(x * W), cy: r1(y * g), r }))); const mx = W * .8, my = g * .5; L.append(s('path', { class: 'moon', d: `M${mx - 3} ${my - 13}C${mx - 17} ${my - 9} ${mx - 17} ${my + 13} ${mx + 2} ${my + 14}C${mx + 8} ${my + 14} ${mx + 12} ${my + 11} ${mx + 14} ${my + 7}C${mx + 2} ${my + 9} ${mx - 8} ${my - 2} ${mx - 3} ${my - 13}Z` })) }
    if (d.days != null) L.append(s('circle', { class: 'glow', cx: r1(this.px), cy: r1(sunY), r: 48 }), s('circle', { class: 'sun', cx: r1(this.px), cy: r1(sunY), r: 25 }), s('path', { class: 'peso', d: A.peso(this.px, sunY, 1.55) }))
    L.append(s('path', { class: 'hill1', d: `M0 ${g - 30}C${W * .14} ${g - 62} ${W * .3} ${g - 66} ${W * .46} ${g - 32}C${W * .6} ${g - 6} ${W * .8} ${g - 52} ${W} ${g - 34}L${W} ${g + 6}L0 ${g + 6}Z` }))
    L.append(s('path', { class: 'hill2', d: `M0 ${g - 8}C${W * .2} ${g - 24} ${W * .34} ${g - 8} ${W * .5} ${g - 10}C${W * .7} ${g - 14} ${W * .8} ${g - 34} ${W} ${g - 16}L${W} ${g + 6}L0 ${g + 6}Z` }), s('path', { class: 'terrace', d: `M${W * .68} ${g - 15}C${W * .8} ${g - 24} ${W * .9} ${g - 23} ${W} ${g - 9}M${W * .62} ${g - 7}C${W * .78} ${g - 15} ${W * .9} ${g - 14} ${W} ${g - 1}` }))
    L.append(s('rect', { class: 'ground', x: 0, y: g, width: W, height: H - g }), s('rect', { class: 'road', x: 0, y: road - 9, width: W, height: 19 }))
    for (let i = 0; i < 7; i++) L.append(rice((i * .155 + .03) * W, g + 5, .8 + (i % 3) * .12))
    if (d.days != null) {
      for (let i = 0; i <= d.days; i++) L.append(s('circle', { class: 'dot', cx: r1(this.x0 + i * this.step), cy: road + 1, r: 1.6 }))
      const p = s('g', { class: 'sign', transform: `translate(${r1(this.px)} ${road - 4})` }); p.append(s('rect', { class: 'post', x: -2, y: -26, width: 4, height: 28 }), s('rect', { class: 'board', x: -17, y: -48, width: 34, height: 25, rx: 5 })); const t = s('text', { class: 'signtext', x: 0, y: -30.5, 'text-anchor': 'middle' }); t.textContent = d.sign; p.append(t); L.append(p)
      const most = Math.max(1, ...d.load.map(l => l.amount)); d.load.forEach((l, i) => { if (l.amount > 0 && i < d.days) { const b = bundle(this.x0 + Math.max(i, .35) * this.step, road + 3, .62 + .5 * Math.sqrt(l.amount / most), l.late); b.dataset.day = i; L.append(b) } })
    }
    this.track.setAttribute('aria-valuemax', d.days ?? 0); this.track.setAttribute('aria-valuenow', 0); this.track.setAttribute('aria-valuetext', d.days != null ? this.say(0) : 'No payday yet')
    if (!this.talking) { this.x = 0; this.rest() }
  }
  dayAt(cx) { const r = this.el.getBoundingClientRect(); return Math.max(0, Math.min(this.d.days ?? 0, Math.round((cx - r.left - this.x0) / this.step))) }
  place() { this.him.style.transform = `translateX(${r1(this.x)}px)`; if (this.bubble.classList.contains('on')) this.tail() }
  tail() { const w = this.bubble.offsetWidth, c = this.x + this.x0 * .56, l = Math.max(16, Math.min(this.w - 16 - w, c - w * .4)); this.bubble.style.transform = `translateX(${r1(l)}px)`; this.bubble.style.setProperty('--tail', `${r1(Math.max(18, Math.min(w - 18, c - l)))}px`) }
  // standing still he looks to the middle: right from the left half of the road, left from the right half
  rest() { this.kaloy.turn(this.x + this.him.clientWidth / 2 > this.w / 2); this.place() }
  // he walks to x with his legs moving; frames run only while he is on the way
  go(x) {
    this.goal = x; if (calm() || document.hidden) { this.x = x; this.rest(); return } if (this.busy) return; this.busy = true; this.kaloy.stride(true); let last = performance.now()
    const tick = now => {
      const dt = Math.min(.04, (now - last) / 1000), gap = this.goal - this.x, v = Math.max(90, Math.min(560, Math.abs(gap) * 5)); last = now
      if (Math.abs(gap) < 1.5) { this.x = this.goal; this.busy = false; this.rest(); this.kaloy.stride(false); return }
      this.kaloy.turn(gap < 0); this.x += Math.sign(gap) * Math.min(Math.abs(gap), v * dt); this.place(); requestAnimationFrame(tick)
    }; requestAnimationFrame(tick)
  }
  look(i) { if (this.d?.days == null) return; clearTimeout(this.home); this.kaloy.wake?.(); if (i !== this.at) { this.at = i; this.talk(this.say(i), 0); this.track.setAttribute('aria-valuenow', i); this.track.setAttribute('aria-valuetext', this.say(i)); this.land.querySelectorAll('[data-day]').forEach(b => b.classList.toggle('on', +b.dataset.day === i)) } this.go(Math.min(i * this.step, this.w - this.x0 - 8)) }
  back(wait = 0) { clearTimeout(this.home); this.home = setTimeout(() => { if (this.at == null) return; this.at = null; this.hush(); this.land.querySelectorAll('.on').forEach(b => b.classList.remove('on')); this.go(0) }, wait) }
  talk(text, ms = 6500) { if (!text) return; clearTimeout(this.quiet); this.words.textContent = text; this.bubble.style.width = ''; const r = document.createRange(); r.selectNodeContents(this.words); const tw = r.getBoundingClientRect().width; if (tw) this.bubble.style.width = `${Math.ceil(tw) + 29}px`; this.bubble.classList.add('on'); this.tail(); if (ms) this.quiet = setTimeout(() => this.hush(), ms) }
  hush() { clearTimeout(this.quiet); this.bubble.classList.remove('on') }
  mouth() { const r = this.him.getBoundingClientRect(); return { x: r.left + r.width * (this.kaloy.left ? .43 : .54), y: r.top + r.height * .44, seen: r.width > 0 && r.bottom > 60 && (this.el.closest('.screen')?.querySelector('.page').getBoundingClientRect().top ?? 1e4) > r.top + r.height * .6 } }
}
window.Scene = Scene
})()
