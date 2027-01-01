// Kaloy moves: real drawn pictures, swapped like a flip book. He blinks, walks, hops, eats, leans over cards and falls asleep.
// Nothing runs all the time: every move is short, and he rests when the screen is hidden.
(function () {
'use strict'
// sizes of the pictures; written by kaloy/cut.py (kaloy/out/info.json). build-phone.mjs stops when they differ
const INFO = {"size":[515,624],"lean":{"lean":{"w":402,"h":420,"line":0.8942,"face":0.5126},"point":{"w":406,"h":448,"line":0.8383,"face":0.5374},"peek":{"w":425,"h":303,"line":0.9075,"face":0.4917}}}
const [W, H] = INFO.size, FACE = .485, WAIST = .665, BLINK = new Set(['stand', 'lean', 'walk2']), calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches, wait = ms => new Promise(r => setTimeout(r, ms))
const src = n => window.KALOY_SRC ? window.KALOY_SRC(n) : `kaloy/${n}.webp`
// which picture goes with which mood: standing in the field or leaning over a card
const LOOK = {
  full: { ok: 'stand', happy: 'wave', yes: 'jump', worry: 'worry', think: 'think', sleep: 'sleep', eat: 'eat' },
  over: { ok: 'lean', happy: 'jump', yes: 'jump', worry: 'worry', think: 'think', sleep: 'lean-blink', point: 'point', peek: 'peek', wave: 'wave', eat: 'eat' }
}
class Kaloy {
  // over: how tall he is when he stands behind the edge of a card (his head is the same size in every picture)
  constructor({ over = 0, label = 'Kaloy the carabao' } = {}) {
    this.kind = over ? 'over' : 'full'; this.k = over / H; this.el = document.createElement('span'); this.el.className = 'kaloy ' + this.kind
    if (label) { this.el.setAttribute('role', 'img'); this.el.setAttribute('aria-label', label) } else this.el.setAttribute('aria-hidden', 'true')
    this.in = document.createElement('span'); this.in.className = 'k-in'; this.el.append(this.in); this.pics = {}; this.mood('ok')
  }
  pic(n) {
    if (this.pics[n]) return this.pics[n]; const i = this.pics[n] = new Image(); i.alt = ''; i.draggable = false; i.decoding = 'sync'; i.src = src(n)
    if (this.k) {                                                                              // the card's top edge is zero: his body stays above it, his hands come over it
      const base = n.replace('-blink', ''), l = INFO.lean[base], w = l ? l.w : W, h = l ? l.h : H, line = l ? l.line : WAIST, f = l ? l.face : FACE
      Object.assign(i.style, { width: `${w * this.k}px`, height: `${h * this.k}px`, left: `${-w * f * this.k}px`, top: `${-h * line * this.k}px` }); if (!l) i.style.clipPath = `inset(-9px -9px ${(1 - line) * 100}% -9px)`
    }
    this.in.append(i); return i
  }
  // shows one picture. The old one stays until the new one is really there, so he never flickers
  show(n) {
    if (this.now === n) return; this.now = n; const i = this.pic(n), turn = () => { if (this.now !== n) return; for (const k in this.pics) this.pics[k].classList.toggle('on', k === n) }
    i.complete && i.naturalWidth ? turn() : i.decode().then(turn, turn)
  }
  ready(...names) { names.forEach(n => this.pic(n)); return this }
  rest() { this.show(LOOK[this.kind][this.m] || LOOK[this.kind].ok) }
  mood(m) { this.m = m; clearTimeout(this.back); this.rest(); return this }
  // a picture for a moment, then back to how he was
  act(n, ms) { clearTimeout(this.back); this.show(n); this.back = setTimeout(() => { if (this.next) { this.m = this.next; this.next = null } this.rest() }, ms) }
  move(frames, ms, o = {}) { if (calm() || document.hidden || !this.el.isConnected) return Promise.resolve(); return Promise.race([this.in.animate(frames, { duration: ms, easing: 'ease-in-out', ...o }).finished.catch(() => { }), wait(ms * (o.iterations || 1) + 80)]) }
  blink() { const n = this.now; if (!BLINK.has(n) || calm()) return; this.show(n + '-blink'); setTimeout(() => { if (this.now === n + '-blink') this.show(n) }, 130) }
  breathe() { this.move([{ transform: 'scale(1,1)' }, { transform: 'scale(1.012,.984)' }, { transform: 'scale(1,1)' }], 1300) }
  tilt() { this.move([{ transform: 'rotate(0)' }, { transform: 'rotate(-2.4deg)' }, { transform: 'rotate(1.6deg)' }, { transform: 'rotate(0)' }], 900) }
  hop(n = 1) { if (this.kind === 'full' && !this.walking) this.act('jump', 560 * n + 240); return this.move([{ transform: 'translateY(0) scale(1,1)' }, { transform: 'translateY(2%) scale(1.05,.93)', offset: .16 }, { transform: 'translateY(-17%) scale(.97,1.04)', offset: .5, easing: 'ease-in' }, { transform: 'translateY(1%) scale(1.06,.93)', offset: .84 }, { transform: 'translateY(0) scale(1,1)' }], 560, { iterations: n }) }
  nod() { return this.move([{ transform: 'translateY(0) scale(1,1)' }, { transform: 'translateY(2%) scale(1.02,.96)' }, { transform: 'translateY(0) scale(1,1)' }, { transform: 'translateY(1.4%) scale(1.014,.972)' }, { transform: 'translateY(0) scale(1,1)' }], 520) }
  shake() { return this.move([{ transform: 'rotate(0)' }, { transform: 'rotate(-4deg)' }, { transform: 'rotate(4deg)' }, { transform: 'rotate(-3deg)' }, { transform: 'rotate(0)' }], 520) }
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
