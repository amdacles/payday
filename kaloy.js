// Kaloy moves: real drawn pictures, swapped like a flip book. He blinks, walks, hops, eats, leans over cards and falls asleep.
// Nothing runs all the time: every move is short, and he rests when the screen is hidden.
(function () {
'use strict'
// sizes of the pictures; written by kaloy/cut.py (kaloy/out/info.json). build-phone.mjs stops when they differ
const INFO = {"size":[515,624],"lean":{"lean":{"w":402,"h":420,"line":0.8942,"face":0.5126},"point":{"w":406,"h":448,"line":0.8383,"face":0.5374},"peek":{"w":425,"h":303,"line":0.9075,"face":0.4917},"left-lean":{"w":402,"h":420,"line":0.8942,"face":0.4884},"left-point":{"w":406,"h":448,"line":0.8383,"face":0.4683},"left-peek":{"w":398,"h":301,"line":0.9067,"face":0.4863}}}
const [W, H] = INFO.size, FACE = .485, WAIST = .665, BLINK = new Set(['stand', 'lean', 'walk2']), calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches, wait = ms => new Promise(r => setTimeout(r, ms))
const src = n => window.KALOY_SRC ? window.KALOY_SRC(n) : `kaloy/${n}.webp`
// which picture goes with which mood: standing in the field or leaning over a card
const LOOK = {
  full: { ok: 'stand', happy: 'wave', yes: 'jump', worry: 'worry', think: 'think', sleep: 'sleep', eat: 'eat' },
  over: { ok: 'lean', happy: 'jump', yes: 'jump', worry: 'worry', think: 'think', sleep: 'lean-blink', point: 'point', peek: 'peek', wave: 'wave', eat: 'eat' }
}
// he looks to the middle of the screen: on the left side he faces right, on the right side he faces left (1 Jan 2027). Each has its own drawing, never
// a mirror: his short horn and his long horn stay on their own side
const LEFT = new Set(['stand', 'stand-blink', 'walk1', 'walk2', 'walk2-blink', 'wave', 'jump', 'eat', 'think', 'worry', 'lean', 'lean-blink', 'point', 'peek'])
// the space he needs behind a card: every picture, his hands below the edge, and his soft shadow
const AREA = k => { const L = Object.values(INFO.lean), p = 10, x = Math.max(W * FACE, ...L.map(l => l.w * l.face)) * k + p, y = Math.max(H * WAIST, ...L.map(l => l.h * l.line)) * k + p; return { x, y, w: x + Math.max(W * (1 - FACE), ...L.map(l => l.w * (1 - l.face))) * k + p, h: y + Math.max(...L.map(l => l.h * (1 - l.line))) * k + p } }
// a Kaloy that left the screen gives his drawing space back (an iPhone has little of it); he is drawn again when he returns
const all = new Set(); let later = 0
const tidy = () => { clearTimeout(later); later = setTimeout(() => { for (const k of all) if (!k.el.isConnected) { k.in.width = k.in.height = 0; k.shown = null; all.delete(k) } }, 1500) }
const again = () => { if (!document.hidden) for (const k of all) if (k.el.isConnected && k.shown) { k.fit(); k.paint(k.now) } }          // the iPhone may forget a drawing while the app is away
document.addEventListener('visibilitychange', again); window.addEventListener('pageshow', e => { if (e.persisted) again() })
class Kaloy {
  // over: how tall he is when he stands behind the edge of a card (his head is the same size in every picture)
  // He is drawn into ONE canvas with a real size, always on its own layer. Never pictures on top of each other in a box without a size, and no CSS
  // filter or clip-path on him: on a real iPhone (1 Jan 2027) that repainted only a part of him, so his face and hands went missing.
  constructor({ over = 0, left = false, label = 'Kaloy the carabao' } = {}) {
    this.kind = over ? 'over' : 'full'; this.left = left; this.el = document.createElement('span'); this.el.className = 'kaloy ' + this.kind
    if (label) { this.el.setAttribute('role', 'img'); this.el.setAttribute('aria-label', label) } else this.el.setAttribute('aria-hidden', 'true')
    this.in = document.createElement('canvas'); this.in.className = 'k-in'; this.el.append(this.in); this.pics = {}
    if (over) { this.hit = document.createElement('span'); this.hit.className = 'k-hit'; this.el.append(this.hit); this.size(over) } else this.fit()
    all.add(this); tidy(); this.mood('ok')
  }
  // how tall he would be standing; what shows is the part above the card
  size(over) { if (this.k === over / H) return; this.k = over / H; const b = this.box = AREA(this.k), s = this.in.style; Object.assign(this.hit.style, { left: `${-b.x * .7}px`, width: `${b.w * .7}px`, top: `${-b.y * .9}px`, height: `${b.y * .9}px` }); Object.assign(s, { left: `${-b.x}px`, top: `${-b.y}px`, width: `${b.w}px`, height: `${b.h}px`, transformOrigin: `${b.x}px ${b.y}px` }); this.fit(); if (this.now) this.show(this.now) }
  fit() { const d = this.dpr = Math.min(3, window.devicePixelRatio || 1), b = this.box, f = window.KALOY_SRC ? 1 : .62; this.in.width = Math.round(b ? b.w * d : W * f); this.in.height = Math.round(b ? b.h * d : H * f); this.ctx = this.in.getContext('2d'); this.ctx.imageSmoothingQuality = 'high'; this.shown = null }
  // the drawing for the way he looks: lean-blink → left-lean-blink
  side(n) { return this.left && LEFT.has(n) ? 'left-' + n : n }
  // he turns to the other side, in the same pose
  turn(left) { if (this.left === !!left) return; this.left = !!left; if (this.now) this.show(this.now) }
  pic(n) { if (this.pics[n]) return this.pics[n]; const i = this.pics[n] = new Image(); i.decoding = 'sync'; i.src = src(n); return i }
  // draws one picture. The card's top edge is zero: his body stays above it, his hands come over it
  paint(n) {
    if (!this.in.width) { this.fit(); all.add(this) } const f0 = this.side(n), i = this.pic(f0), c = this.ctx, b = this.box, cv = this.in; c.clearRect(0, 0, cv.width, cv.height); c.save()
    if (!b) c.drawImage(i, 0, 0, cv.width, cv.height)
    else { const d = this.dpr, k = this.k, l = INFO.lean[f0.replace('-blink', '')], w = l ? l.w : W, h = l ? l.h : H, line = l ? l.line : WAIST, f = l ? l.face : FACE; if (!l) { c.beginPath(); c.rect(0, 0, cv.width, b.y * d); c.clip() } c.shadowColor = 'rgba(20,16,30,.22)'; c.shadowBlur = c.shadowOffsetY = 3 * d; c.drawImage(i, (b.x - w * f * k) * d, (b.y - h * line * k) * d, w * k * d, h * k * d) }
    c.restore(); this.shown = this.el.dataset.on = f0
  }
  // shows one picture. The old one stays until the new one is really there, so he never flickers
  show(n) {
    const f = this.side(n); if (this.now === n && this.shown === f && this.in.width) return; this.now = n; const i = this.pic(f), turn = () => { if (this.now === n && this.side(n) === f && i.naturalWidth) this.paint(n) }
    i.complete && i.naturalWidth ? turn() : i.decode().then(turn, turn)
  }
  ready(...names) { names.forEach(n => this.pic(this.side(n))); return this }
  rest() { this.show(LOOK[this.kind][this.m] || LOOK[this.kind].ok) }
  mood(m) { this.m = m; clearTimeout(this.back); this.rest(); return this }
  // a picture for a moment, then back to how he was
  act(n, ms) { clearTimeout(this.back); this.show(n); this.back = setTimeout(() => { if (this.next) { this.m = this.next; this.next = null } this.rest() }, ms) }
  move(frames, ms, o = {}) { if (calm() || document.hidden || !this.el.isConnected) return Promise.resolve(); return Promise.race([this.in.animate(frames, { duration: ms, easing: 'ease-in-out', ...o }).finished.catch(() => { }), wait(ms * (o.iterations || 1) + 80)]) }
  blink() { const n = this.now; if (!BLINK.has(n) || calm()) return; this.show(n + '-blink'); setTimeout(() => { if (this.now === n + '-blink') this.show(n) }, 130) }
  breathe() { this.move([{ transform: 'scale(1,1)' }, { transform: 'scale(1.012,.984)' }, { transform: 'scale(1,1)' }], 1300) }
  // Behind a card only his upper half is drawn. So there he never jumps, lifts or turns: that showed where he is cut (1 Jan 2027). He sways, ducks and
  // stretches with his lower edge held on the card. glued() gives those moves; each one is measured in test/phone.mjs
  glued(name) { const s = (x, y, k = 0) => ({ transform: `skewX(${k}deg) scale(${x},${y})` }), M = { tilt: [[s(1, 1), s(1, 1, 2), s(1, 1, -1.4), s(1, 1)], 900], hop: [[s(1, 1), s(1.02, .95), s(.992, 1.025), s(1, 1)], 420], nod: [[s(1, 1), s(1.02, .96), s(1, 1), s(1.014, .972), s(1, 1)], 520], shake: [[s(1, 1), s(1, 1, 3.2), s(1, 1, -3.2), s(1, 1, 2.4), s(1, 1)], 520] }; return this.move(...M[name]) }
  tilt() { if (this.box) return this.glued('tilt'); return this.move([{ transform: 'rotate(0)' }, { transform: 'rotate(-2.4deg)' }, { transform: 'rotate(1.6deg)' }, { transform: 'rotate(0)' }], 900) }
  hop(n = 1) { if (this.box) return this.glued('hop'); if (!this.walking) this.act('jump', 560 * n + 240); return this.move([{ transform: 'translateY(0) scale(1,1)' }, { transform: 'translateY(2%) scale(1.05,.93)', offset: .16 }, { transform: 'translateY(-17%) scale(.97,1.04)', offset: .5, easing: 'ease-in' }, { transform: 'translateY(1%) scale(1.06,.93)', offset: .84 }, { transform: 'translateY(0) scale(1,1)' }], 560, { iterations: n }) }
  nod() { if (this.box) return this.glued('nod'); return this.move([{ transform: 'translateY(0) scale(1,1)' }, { transform: 'translateY(2%) scale(1.02,.96)' }, { transform: 'translateY(0) scale(1,1)' }, { transform: 'translateY(1.4%) scale(1.014,.972)' }, { transform: 'translateY(0) scale(1,1)' }], 520) }
  shake() { if (this.box) return this.glued('shake'); return this.move([{ transform: 'rotate(0)' }, { transform: 'rotate(-4deg)' }, { transform: 'rotate(4deg)' }, { transform: 'rotate(-3deg)' }, { transform: 'rotate(0)' }], 520) }
  pop() { return this.move([{ transform: 'translateY(0) scale(.94,.72)' }, { transform: 'translateY(0) scale(.99,1.06)', offset: .6 }, { transform: 'translateY(0) scale(1,1)' }], 340, { easing: 'cubic-bezier(.22,1,.36,1)' }) }
  // two walking pictures, one after the other, with a small bounce on each step
  stride(on) {
    if (on === !!this.walking) return; clearInterval(this.walking); this.walking = 0; if (!on || calm()) { this.rest(); return }
    clearTimeout(this.back); let i = 0; const step = () => { this.show(i++ % 2 ? 'walk2' : 'walk1'); this.move([{ transform: 'translateY(0)' }, { transform: 'translateY(-3%)' }, { transform: 'translateY(0)' }], 150) }; step(); this.walking = setInterval(step, 160)
  }
  async munch() { this.act('eat', 1500); await this.move([{ transform: 'scale(1,1)' }, { transform: 'scale(1.03,.95)' }, { transform: 'scale(1,1)' }], 230, { iterations: 4 }) }
  // small signs of life, 3 to 7 seconds apart; after 45 quiet seconds he sleeps and nothing moves at all
  live(still = () => false) {
    const again = () => { clearTimeout(this.t); this.t = setTimeout(beat, 3000 + Math.random() * 4000) }
    const beat = () => { if (!this.el.isConnected) return; if (!document.hidden && !still()) { const r = Math.random(); this.blink(); if (r < .35) this.breathe(); else if (r < .5) this.tilt() } if (Date.now() - this.touch > 45000 && this.m === 'ok' && !this.walking) { this.mood('sleep'); this.slept = true; return } again() }
    this.wake = () => { this.touch = Date.now(); if (this.slept) { this.slept = false; this.mood('ok'); this.nod() } again() }; this.wake(); return this
  }
}
Kaloy.INFO = INFO; Kaloy.src = src; window.Kaloy = Kaloy
})()
