// Payday for iPhone: keeps the book on this phone only. Saves after every change, keeps 14 daily copies, never sends anything.
(function () {
'use strict'
const { Day, Book, Check, Sample } = window.Core, KEY = 'payday.book', UI = 'payday.ui', AT = 'payday.at', KEEP = 14
const S = { book: Book.empty(), sample: false, today: Day.now(), ui: { hide: false, hideOpen: false, met: false, routine: '', backup: '', tip: 0, sound: true }, undo: [], problem: '', charged: [], draw: () => { }, tell: () => { } }
const get = k => { try { return localStorage.getItem(k) } catch { S.blocked = true; return null } }, NOROOM = 'Not saved: this phone has no room left for Payday. Make a backup in Settings now.'
const read = t => { try { return Check(JSON.parse(t)) } catch { return null } }

// the second home of the copies: the phone's own small database
const db = () => new Promise((ok, no) => { const r = indexedDB.open('payday', 1); r.onupgradeneeded = () => r.result.createObjectStore('copies'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); r.onblocked = () => no(new Error('busy')) })
const shop = async (mode, f) => { const d = await db(); try { return await new Promise((ok, no) => { const t = d.transaction('copies', mode), o = t.objectStore('copies'); let v; const r = f(o); if (r) r.onsuccess = () => { v = r.result }; t.oncomplete = () => ok(v); t.onerror = t.onabort = () => no(t.error) }) } finally { d.close() } }
const Copies = {
  put: async (day, text) => { await shop('readwrite', o => { o.put(text, day) }); const k = (await shop('readonly', o => o.getAllKeys())).filter(Day.ok).sort(); if (k.length > KEEP) await shop('readwrite', o => { k.slice(0, -KEEP).forEach(x => o.delete(x)) }) },
  days: async () => { try { return (await shop('readonly', o => o.getAllKeys())).filter(Day.ok).sort().reverse() } catch { return [] } },
  get: async day => { try { return read(await shop('readonly', o => o.get(day))) } catch { return null } },
  newest: async () => { for (const d of await Copies.days()) { const b = await Copies.get(d); if (b && !Book.isEmpty(b)) return { day: d, book: b } } return null },
  // when the main place is full, the newest numbers wait here, with the time they were written
  wait: x => shop('readwrite', o => { x ? o.put(x, 'ahead') : o.delete('ahead') }),
  ahead: async () => { try { return await Promise.race([shop('readonly', o => o.get('ahead')), new Promise(r => setTimeout(r, 900))]) } catch { return null } },
  // the numbers that were here when he opened another copy
  keep: t => shop('readwrite', o => { o.put(t, 'before') }),
  before: async () => { try { return read(await shop('readonly', o => o.get('before')) ?? '') } catch { return null } },
  wipe: () => shop('readwrite', o => { o.clear() })
}
let turn = Promise.resolve()
const write = () => {
  if (S.sample) return true; const t = JSON.stringify(S.book), at = Date.now(), put = () => { localStorage.setItem(KEY, t); localStorage.setItem(AT, at) }; let ok = true
  try { put() } catch { try { localStorage.removeItem('payday.damaged'); put() } catch { ok = false } }
  if (!ok) S.problem = NOROOM; else if (S.problem.startsWith('Not saved')) S.problem = ''
  const day = S.today; turn = turn.then(async () => { await Copies.put(day, t); if (!ok) { await Copies.wait({ at, t }); S.ahead = true } else if (S.ahead) { await Copies.wait(null); S.ahead = false } }).catch(() => { })
  return ok
}
Object.assign(S, {
  Copies, write, idle: () => turn,
  saveUI: () => { try { localStorage.setItem(UI, JSON.stringify(S.ui)) } catch { } },
  load: async () => {
    try { const u = JSON.parse(localStorage.getItem(UI) || '{}'); for (const k in S.ui) if (typeof u[k] === typeof S.ui[k]) S.ui[k] = u[k] } catch { }
    if (S.ui.hideOpen) S.ui.hide = true
    const raw = get(KEY), b = raw ? read(raw) : null, w = await Copies.ahead(), newer = w && w.at > Number(get(AT) || 0) ? read(w.t) : null
    if (w) S.ahead = true
    if (newer) { S.book = newer; write() }
    else if (b) S.book = b
    else if (S.blocked) S.problem = 'This browser does not let Payday save anything. Open Payday from your Home Screen.'
    else {                                                                   // nothing saved, or it can't be read: use the newest good daily copy. The damaged text is kept aside, never thrown away
      if (raw) try { localStorage.setItem('payday.damaged', raw) } catch { }
      const c = await Copies.newest(); if (c) { S.book = c.book; S.problem = `Your numbers could not be read, so the copy from ${c.day} is open now. Please check it.`; write() } else if (raw) S.problem = 'Your numbers could not be read. Open your last backup in Settings.'
    }
    S.auto(); if (!Book.isEmpty(S.book)) { navigator.storage?.persist?.().catch(() => { }); write() }
  },
  auto: () => { if (S.sample) return; const c = Book.runAutomatic(S.book, S.today); if (c.length) { S.charged = c; write() } },
  // every change goes through here: one undo step, one save, one redraw
  change: (say, f, later) => { S.refused = false; const old = JSON.stringify(S.book), b = JSON.parse(old); f(b); const now = JSON.stringify(b); if (now === old) return false; if (!Check(JSON.parse(now))) { S.refused = true; S.tell('That number is too big for Payday. Nothing was changed.'); return false } S.undo.push(old); if (S.undo.length > 50) S.undo.shift(); b.at = Date.now(); S.book = b; S.auto(); const ok = write(); if (!later) S.draw(); if (!ok) S.tell(S.problem); else if (say) S.tell(say, true); return true },
  back: () => { const o = S.undo.pop(); if (!o) return false; S.book = JSON.parse(o); S.book.at = Date.now(); S.auto(); write(); S.draw(); return true },
  swap: (b, say) => { if (S.sample) S.endSample(); const was = JSON.stringify(S.book); S.undo.push(was); if (!Book.isEmpty(S.book)) turn = turn.then(() => Copies.keep(was)).catch(() => { }); S.sample = false; S.book = b; S.problem = ''; S.ui.met = true; S.saveUI(); S.auto(); write(); S.draw(); if (say) S.tell(say, true) },
  startSample: () => { S.sample = true; S.undo = []; S.book = Sample(S.today) },
  endSample: () => { S.sample = false; S.undo = []; const r = get(KEY); S.book = (r && read(r)) || Book.empty(); S.auto() },
  erase: async () => { S.undo = []; S.sample = false; S.book = Book.empty(); S.problem = ''; S.ui = { hide: false, hideOpen: false, met: false, routine: '', backup: '', tip: 0, sound: true }; await turn; S.ahead = false; for (const k of [KEY, UI, AT, 'payday.damaged']) try { localStorage.removeItem(k) } catch { } await Copies.wipe().catch(() => { }) },
  read
})
window.S = S
})()
