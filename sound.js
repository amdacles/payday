// Payday's sounds. Made on the phone itself, note by note: no sound files, nothing to download.
// The idea: a kulintang, the row of small gongs from the south of the Philippines. Five notes only (C D E G A), so nothing ever clashes.
// Quiet and short. They play beside your music, never over it, and the phone's silent mode mutes them.
(function () {
'use strict'
const F = { G3: 196, C4: 261.63, E4: 329.63, G4: 392, A4: 440, C5: 523.25, D5: 587.33, E5: 659.25, G5: 783.99, A5: 880, C6: 1046.5, D6: 1174.7, E6: 1318.5, G6: 1568 }
// one tone that starts at once and fades away
const ring = (x, out, t, f, v, len, f2) => { const o = x.createOscillator(), g = x.createGain(); o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + len); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .005); g.gain.exponentialRampToValueAtTime(.0001, t + len); g.gain.setValueAtTime(0, t + len); o.connect(g).connect(out); o.start(t); o.stop(t + len + .02) }
// a small gong: the note, and three softer ones above it that fade sooner
const gong = (x, out, t, n, v = .2, len = .75) => [[1, 1, 1], [2.01, .32, .6], [3.03, .15, .36], [4.62, .05, .2]].forEach(([k, a, l]) => ring(x, out, t, F[n] * k, v * a, len * l))
const coin = (x, out, t, n, v = .1) => [[1, 1, .3], [2.76, .42, .18], [5.4, .15, .09]].forEach(([k, a, l]) => ring(x, out, t, F[n] * k, v * a, l))
const pop = (x, out, t, up = true, v = .16) => ring(x, out, t, up ? 300 : 620, v, .09, up ? 640 : 290)
// a soft crunch: a breath of noise through a narrow door
const crunch = (x, out, t, v = .22) => { const n = Math.round(x.sampleRate * .07), b = x.createBuffer(1, n, x.sampleRate), d = b.getChannelData(0); let s = 7; for (let i = 0; i < n; i++) { s = s * 16807 % 2147483647; d[i] = (s / 1073741823.5 - 1) * (1 - i / n) ** 2 } const a = x.createBufferSource(), f = x.createBiquadFilter(), g = x.createGain(); a.buffer = b; f.type = 'bandpass'; f.frequency.value = 1250; f.Q.value = .9; g.gain.value = v; a.connect(f).connect(g).connect(out); a.start(t) }
const LIST = {
  paid: { say: 'Bill Paid', len: 1.3, go: (x, o, t) => { crunch(x, o, t); crunch(x, o, t + .15, .18); gong(x, o, t + .32, 'G5', .17, .7); gong(x, o, t + .42, 'C6', .14, .8) } },
  added: { say: 'Bill Added', len: .7, go: (x, o, t) => { pop(x, o, t); gong(x, o, t + .07, 'E5', .15, .55) } },
  saved: { say: 'Money Saved', len: 1.1, go: (x, o, t) => { ['C5', 'E5', 'G5'].forEach((n, i) => gong(x, o, t + i * .11, n, .15, .8)) } },
  spent: { say: 'Money Spent', len: .6, go: (x, o, t) => { coin(x, o, t, 'E6'); coin(x, o, t + .1, 'C6') } },
  undo: { say: 'Undo', len: .2, go: (x, o, t) => { pop(x, o, t, false) } },
  yes: { say: 'Yes, Buy It', len: .9, go: (x, o, t) => { gong(x, o, t, 'E5', .15, .55); gong(x, o, t + .12, 'A5', .15, .7) } },
  tight: { say: 'It Gets Tight', len: .8, go: (x, o, t) => { gong(x, o, t, 'D5', .15, .45); gong(x, o, t + .16, 'D5', .11, .55) } },
  no: { say: 'Better After Payday', len: 1, go: (x, o, t) => { gong(x, o, t, 'G4', .17, .55); gong(x, o, t + .18, 'E4', .17, .75) } },
  payday: { say: 'It’s Payday', len: 2.2, go: (x, o, t) => { gong(x, o, t, 'C4', .16, 1.3); ['C5', 'E5', 'G5', 'A5'].forEach((n, i) => gong(x, o, t + i * .13, n, .14, .7)); gong(x, o, t + .58, 'G4', .1, 1.4); gong(x, o, t + .58, 'E5', .1, 1.4); gong(x, o, t + .58, 'C6', .14, 1.5) } },
  done: { say: 'Loan Paid Off', len: 2.4, go: (x, o, t) => { LIST.payday.go(x, o, t); ['E6', 'G6', 'E6', 'G6'].forEach((n, i) => coin(x, o, t + .8 + i * .12, n, .05)) } }
}
let ctx, out
const Sound = {
  on: true, LIST, last: '',
  play(name) {
    Sound.last = name; if (!Sound.on || document.hidden) return
    try {
      if (!ctx) { const A = window.AudioContext || window.webkitAudioContext; if (!A) return; if (navigator.audioSession) navigator.audioSession.type = 'ambient'; ctx = new A(); out = ctx.createGain(); out.gain.value = .8; out.connect(ctx.destination) }
      const go = () => LIST[name].go(ctx, out, ctx.currentTime + .02); ctx.state === 'running' ? go() : ctx.resume().then(go, () => { }); clearTimeout(Sound.t); Sound.t = setTimeout(() => ctx.suspend().catch(() => { }), LIST[name].len * 1000 + 900)          // the speaker rests again right after
    } catch { }
  },
  // the same sound as plain numbers, for the tests
  async numbers(name) { const x = new OfflineAudioContext(1, Math.ceil(LIST[name].len * 44100), 44100); LIST[name].go(x, x.destination, .02); return (await x.startRendering()).getChannelData(0) }
}
window.Sound = Sound
})()
