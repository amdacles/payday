// Payday for iPhone: the sums and dates. Same rules and same file shape as app/Core.swift on the Mac (test/parity checks both against each other).
// Money is kept in centavos (whole numbers). No screens, no saving, no internet here.
(function (root) {
'use strict'
const pad = n => String(n).padStart(2, '0')
const uid = () => (root.crypto && root.crypto.randomUUID ? root.crypto.randomUUID() : 'x' + Date.now().toString(16) + Math.random().toString(16).slice(2)).toUpperCase()

// ---- a calendar day without a clock, always "2027-01-15"
const Day = {
  len: (y, m) => [31, (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0 ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1],
  of: (y, m, d) => String(y).padStart(4, '0') + '-' + pad(m) + '-' + pad(d),
  parts: s => s.split('-').map(Number),
  ok: s => { if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false; const [y, m, d] = Day.parts(s); return y >= 1900 && m >= 1 && m <= 12 && d >= 1 && d <= Day.len(y, m) },
  now: (t = new Date()) => Day.of(t.getFullYear(), t.getMonth() + 1, t.getDate()),
  num: s => { const [y, m, d] = Day.parts(s); return Math.round(Date.UTC(y, m - 1, d) / 864e5) },
  from: n => { const t = new Date(n * 864e5); return Day.of(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate()) },
  plus: (s, n) => Day.from(Day.num(s) + n),
  between: (a, b) => Day.num(b) - Day.num(a),
  weekday: s => (Day.num(s) + 4) % 7,                                  // 0 = Sunday
  // n months later on the day he means: 31 Jan → 28 Feb → 31 Mar
  plusMonths: (s, n, anchor) => { const [y, m] = Day.parts(s), t = y * 12 + m - 1 + n, yy = Math.floor(t / 12), mm = t % 12 + 1; return Day.of(yy, mm, Math.min(anchor, Day.len(yy, mm))) }
}

const KINDS = ['bill', 'subscription', 'loan'], EVERY = ['week', 'twoWeeks', 'month', 'threeMonths', 'sixMonths', 'year', 'once']
const MONTHS = { month: 1, threeMonths: 3, sixMonths: 6, year: 12 }
const div = (a, b) => Math.trunc(a / b)
const monthly = (e, c) => ({ week: div(c * 52, 12), twoWeeks: div(c * 26, 12), month: c, threeMonths: div(c, 3), sixMonths: div(c, 6), year: div(c, 12), once: 0 })[e]
const yearly = (e, c) => ({ week: c * 52, twoWeeks: c * 26, month: c * 12, threeMonths: c * 4, sixMonths: c * 2, year: c, once: 0 })[e]

// ---- one bill, subscription or loan
const Item = {
  // card: it is charged to his credit card. He sends the money himself, so it never pays itself · on: which card, when he has more than one (nothing here = the first one) · about: the amount changes each time, so it is a guess until paid (0 = not known yet) · who: someone pays this back · pay: the payday he pays it from, when that is not the one before its due day · part: already paid for this due day
  make: ({ kind = 'bill', name = '', amount = 0, due, every = 'month', left = null, auto = false, about = false, who = '' }) => {
    const it = { id: uid(), kind, name, amount, due, every, anchor: Day.parts(due)[2], auto, done: false }; if (about) it.about = true; if (who) it.who = who
    if (kind === 'loan' && left != null) { it.left = left; it.total = left }
    return it
  },
  next: (it, d) => it.every === 'once' ? null : MONTHS[it.every] ? Day.plusMonths(d, MONTHS[it.every], it.anchor) : Day.plus(d, it.every === 'week' ? 7 : 14),
  loanLeft: it => it.kind === 'loan' ? Math.max(0, (it.left ?? 0) * it.amount - Math.min(it.amount, it.part ?? 0)) : 0,
  last: it => { if (it.kind !== 'loan' || !(it.left > 0)) return null; const k = it.left - 1; return it.every === 'once' ? it.due : MONTHS[it.every] ? Day.plusMonths(it.due, k * MONTHS[it.every], it.anchor) : Day.plus(it.due, k * (it.every === 'week' ? 7 : 14)) },
  settle: (it, today) => it.auto && it.due < today ? { ...it, due: Item.upTo({ ...it, left: null }, today)[1] ?? it.due } : it,
  // how many times it falls due before a day, and the first time on or after it (null: none left)
  upTo: (it, day) => {
    const most = it.left ?? Infinity; let n = 0, d = it.due
    if (d < day && (it.every === 'week' || it.every === 'twoWeeks')) { const s = it.every === 'week' ? 7 : 14; n = Math.min(most, Math.ceil(Day.between(d, day) / s)); d = Day.plus(d, n * s) }
    else while (d && d < day && n < most) { n++; d = Item.next(it, d) }
    return [n, n < most ? d : null]
  },
  when: it => it.pay ?? it.due,
  // moved to an earlier payday that is over now: that money was kept, so it never comes out of this one
  kept: (it, start) => it.pay != null && it.pay < it.due && it.pay < start,
  // how many payments come out of the money before a day, and how much that is
  need: (it, start, z) => {
    const n = Item.upTo(it, z)[0], first = it.pay == null ? (n > 0 ? 1 : 0) : !Item.kept(it, start) && it.pay < z ? 1 : 0, all = first + n - (it.due < z ? 1 : 0)
    return [all, all * it.amount - (first ? Math.min(it.amount, it.part ?? 0) : 0)]
  },
  rest: it => Math.max(0, it.amount - (it.part ?? 0)),
  // this payday's money pays it (or one of its payments), or its money was kept and it is due now
  isNow: (it, p) => Item.kept(it, p.start) ? it.due < p.next : Item.need(it, p.start, p.next)[0] > 0,
  // it paid itself, but nobody knows how much yet: it waits for the amount
  asks: (it, today) => !!(it.auto && it.about && !it.amount && !it.done && it.due <= today)
}

// ---- when money comes in. rule: { twice: { _0: 15, _1: 30 } } · { monthly: { _0: 25 } } · { everyTwoWeeks | weekly | once: { _0: "2027-01-08" } }
const Income = {
  make: ({ name = 'Salary', amount = 0, rule = { twice: { _0: 15, _1: 30 } } }) => ({ id: uid(), name, amount, rule }),
  type: inc => Object.keys(inc.rule)[0],
  DIFF: 'This Time Only', less: x => x.name === Income.DIFF && Income.type(x) === 'once',                 // one payday brought more or less than usual
  days: (inc, a, b) => {
    if (a > b) return []
    const t = Income.type(inc), v = inc.rule[t]
    if (t === 'once') return v._0 >= a && v._0 <= b ? [v._0] : []
    if (t === 'weekly' || t === 'everyTwoWeeks') {
      const step = t === 'weekly' ? 7 : 14, out = []
      for (let d = Day.plus(v._0, Math.ceil(Day.between(v._0, a) / step) * step); d <= b; d = Day.plus(d, step)) if (d >= a) out.push(d)
      return out
    }
    const set = new Set(); let [y, m] = Day.parts(a); const [by, bm] = Day.parts(b)
    while (y < by || (y === by && m <= bm)) {
      const L = Day.len(y, m); set.add(Day.of(y, m, Math.min(v._0, L))); if (t === 'twice') set.add(Day.of(y, m, Math.min(v._1, L)))
      if (++m > 12) { m = 1; y++ }
    }
    return [...set].filter(d => d >= a && d <= b).sort()
  }
}

const sum = (l, f) => l.reduce((n, x) => n + f(x), 0)
// ---- the whole book
const Book = {
  empty: () => ({ version: 1, items: [], income: [], budgets: [], goals: [], log: [], owed: [], prefs: { phone: false, before: 2, hour: 19, minute: 30, amounts: false } }),
  isEmpty: b => !b.items.length && !b.income.length && !b.budgets.length && !b.goals.length,
  // one payment: the due day moves on, a loan gets smaller. actual: what it really cost this time, when that is not the amount in the book
  pay: (b, id, day, auto = false, actual = null) => {
    const it = b.items.find(x => x.id === id); if (!it || it.done) return null
    const whole = actual ?? it.amount, e = { id: uid(), day, what: 'paid', ref: id, name: it.name, amount: Math.max(0, whole - (it.part ?? 0)), due: it.due }; if (auto) e.auto = true; Book.cover(e, it)
    if (it.part) e.had = it.part; if (it.about && whole !== it.amount) { e.was = it.amount; it.amount = whole }
    b.log.push(e); if (it.who && whole > 0) b.owed.push({ id: uid(), ref: e.id, name: it.name, who: it.who, amount: whole, day }); if (it.left != null) it.left = Math.max(0, it.left - 1)
    const n = Item.next(it, it.due); delete it.pay; delete it.part; if (it.left === 0) it.done = true; else if (n) it.due = n; else it.done = true
    return e
  },
  // a part of it: the rest stays open
  part: (b, id, c, day) => {
    const it = b.items.find(x => x.id === id); if (!it || it.done || !(c > 0)) return null
    const e = { id: uid(), day, what: 'paid', ref: id, name: it.name, amount: c, due: it.due, part: true }; Book.cover(e, it); b.log.push(e); it.part = (it.part ?? 0) + c; return e
  },
  // the payday a payment was moved to. kept: only this much of it was put aside there, because it cost more than expected
  cover: (e, it) => { if (!it.pay) return; e.pay = it.pay; if (it.pay < it.due && e.amount > Item.rest(it)) e.kept = Item.rest(it) },
  // not this time: it moves on and nothing is paid. A loan still has as many payments left
  skip: (b, id) => { const it = b.items.find(x => x.id === id), n = it && !it.done && !it.part && Item.next(it, it.due); if (!n) return false; it.due = n; delete it.pay; return true },
  // pay it from the payday that starts on `start` (the one after it is `next`). Its due day stays the same. What pays itself is charged on its day, so a later payday can't pay it
  move: (b, id, start, next) => { const it = b.items.find(x => x.id === id); if (!it || it.done || (it.auto && start > it.due)) return; if (it.due >= start && it.due < next) delete it.pay; else it.pay = start },
  // the money of a payment comes from the payday it was moved to, when that was earlier
  from: e => e.pay && e.due && e.pay < e.due && e.pay <= e.day ? e.pay : e.day,
  // how much of a payment comes out of the pay period that starts on `start`
  out: (e, start) => Book.from(e) >= start ? e.amount : e.day >= start && e.kept != null ? e.amount - e.kept : 0,
  // the whole price, with the parts paid before
  whole: e => e.amount + (e.had ?? 0),
  // his credit cards. Until he adds a second one there is one, without a name, and nothing about it is saved
  cards: b => b.cards?.length ? b.cards : [{ id: 'card', name: '' }],
  // the card a bill is charged to (null: none). A bill that doesn't say which, or names one that is gone, is on the first
  cardOf: (b, x) => { if (!x.card) return null; const l = Book.cards(b); return (l.find(c => c.id === x.on) ?? l[0]).id },
  // the list as he left it: new names, a new card, one taken away. The bills of a card that is gone stay in the book, on no card
  setCards: (b, l) => { const at = b.items.map(x => [x, Book.cardOf(b, x)]); b.cards = l.map(c => ({ id: c.id, name: c.name })); for (const [x, c] of at) if (c == null) continue; else if (l.some(y => y.id === c)) x.on = c; else { delete x.card; delete x.on } },
  // these bills go on this card, the others don't. One that was on another card moves. What is on a card waits for his tick: he sends the money
  onCard: (b, ids, card = Book.cards(b)[0].id) => { const many = b.cards?.length > 0; for (const x of b.items) if (x.done) continue; else if (ids.includes(x.id)) { x.card = true; x.auto = false; if (many) x.on = card } else if (Book.cardOf(b, x) === card) { delete x.card; delete x.on } },
  // one tap: the money of every bill on this card is sent, for this payday. What has no amount yet stays open
  send: (b, today, card = Book.cards(b)[0].id) => { const p = Plan.now(b, today); if (!p) return 0; let n = 0; for (const it of Book.open(b).filter(x => Book.cardOf(b, x) === card && x.amount > 0)) for (let i = 0; i < 400 && !it.done && Item.isNow(it, p); i++) { Book.pay(b, it.id, today); n++ } return n },
  lend: (b, name, who, c, day, ref = '') => { if (c > 0) b.owed.push({ id: uid(), ref, name, who, amount: c, day }) },
  // he got it back, or a part of it: then it is money in again
  back: (b, id, c, day) => { const o = b.owed.find(x => x.id === id); if (!o || o.back || !(c > 0)) return; if (c < o.amount) { o.amount -= c; b.owed.push({ ...o, id: uid(), amount: c, back: day }) } else o.back = day },
  // it did not come back after all: it waits again, together with the rest of it
  unback: (b, id) => { const o = b.owed.find(x => x.id === id); if (!o || !o.back) return; delete o.back; const y = b.owed.find(x => x !== o && !x.back && x.ref === o.ref && x.name === o.name && x.who === o.who && x.day === o.day); if (y) { y.amount += o.amount; b.owed = b.owed.filter(x => x !== o) } },
  // take back something he spent: what someone gave back for it goes too, because then it never happened
  unspend: (b, id) => { const e = b.log.find(x => x.id === id); if (!e || e.what === 'paid') return; b.log = b.log.filter(x => x !== e); b.owed = b.owed.filter(x => x.ref !== id); const g = e.what === 'saved' && b.goals.find(x => x.id === e.ref); if (g) g.saved = Math.max(0, g.saved - e.amount) },
  // take one payment back: only the newest one of that bill, so the dates stay in order
  canUnpay: (b, e) => e.what === 'paid' && e.due != null && b.items.some(x => x.id === e.ref) && b.log.filter(x => x.what === 'paid' && x.ref === e.ref).at(-1)?.id === e.id,
  unpay: (b, id) => {
    const e = b.log.find(x => x.id === id); if (!e || !Book.canUnpay(b, e)) return null
    const it = b.items.find(x => x.id === e.ref); b.log = b.log.filter(x => x.id !== id); b.owed = b.owed.filter(x => x.ref !== id)
    if (e.part) { it.part = Math.max(0, (it.part ?? 0) - e.amount); if (!it.part) delete it.part; return e }
    it.due = e.due; it.done = false; if (it.left != null) it.left++; if (e.pay) it.pay = e.pay; else delete it.pay
    if (e.had) it.part = e.had; else delete it.part; if (e.was != null && it.amount === Book.whole(e)) it.amount = e.was; return e
  },
  // the last payment was really another amount. always: the next ones too (a guess always learns)
  correct: (b, id, c, always) => {
    const e = b.log.find(x => x.id === id); if (!e || !(c > 0) || !Book.canUnpay(b, e)) return; const it = b.items.find(x => x.id === e.ref), put = e.kept ?? e.amount, o = b.owed.filter(x => x.ref === id)
    e.amount = Math.max(0, c - (e.had ?? 0)); delete e.kept; if (e.pay && e.pay < e.due && e.amount > put) e.kept = put
    if (o.length === 1 && !o[0].back) o[0].amount = c; if (it.about || always) { if (it.about && e.was == null && c !== it.amount) e.was = it.amount; it.amount = c }
  },
  // things that charge by themselves are moved on once their day has passed. Not when nobody knows the amount: that one asks him
  runAutomatic: (b, today) => {
    const out = []
    for (const id of b.items.filter(x => x.auto && !x.done).map(x => x.id)) for (let g = 0; g < 400; g++) {
      const it = b.items.find(x => x.id === id); if (!it || it.done || it.due > today || (it.about && !it.amount) || out.length >= 5000) break; const e = Book.pay(b, id, it.due, true); if (e) out.push(e)
    }
    return out
  },
  save: (b, id, c, day) => { const g = b.goals.find(x => x.id === id); if (!g || !c) return; g.saved = Math.max(0, g.saved + c); b.log.push({ id: uid(), day, what: 'saved', ref: id, name: g.name, amount: c }) },
  spend: (b, id, c, day) => { const x = b.budgets.find(v => v.id === id); if (!x || !c) return; b.log.push({ id: uid(), day, what: 'spent', ref: id, name: x.name, amount: c }) },
  // something bought outside the budgets
  buy: (b, name, c, day) => { if (c) b.log.push({ id: uid(), day, what: 'spent', ref: 'other', name, amount: c }) },
  // already in the list? The same name and the same amount, or a guess with that name. One that is finished counts when he pastes the same ticked line, or the same loan, again
  twin: (b, x, paid) => b.items.some(y => (!y.done || y.kind === 'loan' || (paid && y.every === 'once')) && y.name.trim().toLowerCase() === x.name.trim().toLowerCase() && (y.amount === x.amount || !!y.about || !!x.about)),
  // his pay changes or goes: what really came in on a payday he corrected stays the same
  setIncome: (b, x) => { const i = b.income.findIndex(y => y.id === x.id); if (i < 0) { b.income.push(x); return } const old = b.income[i], on = (y, d) => y.amount * Income.days(y, d, d).length; for (const z of b.income) if (Income.less(z) && Income.type(old) !== 'once') { const d = z.rule.once._0, c = on(old, d); if (c) z.amount += c - on(x, d) } b.income[i] = x; b.income = b.income.filter(z => !(Income.less(z) && !z.amount)) },
  dropIncome: (b, id) => { const x = b.income.find(y => y.id === id); if (!x) return; b.income = b.income.filter(y => y !== x); if (Income.type(x) !== 'once') b.income = b.income.filter(z => !(Income.less(z) && Income.days(x, z.rule.once._0, z.rule.once._0).length && !b.income.some(y => Income.type(y) !== 'once' && Income.days(y, z.rule.once._0, z.rule.once._0).length))) },
  // puts a typed or pasted list in the book. A line he marked as paid is noted on its due day (today when that is still to come), so a bill of the last payday never comes out of this one. The next one waits
  take: (b, got, today) => {
    for (const x of got.items) { const paid = got.paid.includes(x.id), it = paid || got.ask.includes(x.id) ? { ...x } : Item.settle({ ...x }, today); if (paid && it.left != null) it.left++; b.items.push(it); if (paid) Book.pay(b, it.id, it.due < today ? it.due : today) }
    b.budgets.push(...got.budgets.map(x => ({ ...x }))); b.goals.push(...got.goals.map(x => ({ ...x })))
  },
  open: b => b.items.filter(x => !x.done).sort((x, y) => x.due < y.due ? -1 : x.due > y.due ? 1 : x.name.toLowerCase() < y.name.toLowerCase() ? -1 : x.name.toLowerCase() > y.name.toLowerCase() ? 1 : 0),
  loansLeft: b => sum(b.items.filter(x => !x.done), Item.loanLeft),
  loansEnd: b => b.items.filter(x => !x.done).map(Item.last).filter(Boolean).sort().at(-1) ?? null,
  monthly: (b, k) => sum(b.items.filter(x => !x.done && (!k || x.kind === k)), x => monthly(x.every, x.amount)),
  yearly: (b, k) => sum(b.items.filter(x => !x.done && x.kind === k), x => yearly(x.every, x.amount)),
  // bills paid on or before their day, in a row, newest first. Automatic ones don't count: nobody had to remember them
  onTime: b => { let n = 0; for (const e of b.log.filter(x => x.what === 'paid' && x.due && !x.auto && !x.part).reverse()) { if (e.day > e.due) break; n++ } return n }
}

// ---- one pay period: from the last payday up to the day before the next one
const big = b => { const pays = b.income.filter(x => Income.type(x) !== 'once'), top = Math.max(...pays.map(x => x.amount)); return pays.filter(x => x.amount * 2 >= top) }      // a small side income is not a payday
const total = (b, w, id, from) => sum(b.log.filter(x => x.what === w && x.ref === id && x.day >= from), x => x.amount)
const Plan = {
  now: (b, today) => {
    const main = big(b), near = (a, z) => main.flatMap(x => Income.days(x, a, z)).sort(); if (!main.length) return null
    const start = near(Day.plus(today, -62), today).at(-1), next = near(Day.plus(today, 1), Day.plus(today, 62))[0]
    if (!start || !next) return null
    const end = Day.plus(next, -1), p = { start, next, income: 0, bills: 0, paid: 0, savings: 0, budgets: 0, coming: 0, nextAmount: 0, toPay: 0, left: 0 }
    p.income = sum(b.income, x => x.amount * Income.days(x, start, today).length) + sum(b.owed.filter(x => x.back && x.back >= start && x.back <= today), x => x.amount)                 // only what is in already
    p.coming = sum(b.income, x => x.amount * Income.days(x, Day.plus(today, 1), end).length)
    p.nextAmount = sum(b.income, x => x.amount * Income.days(x, next, next).length)
    p.paid = sum(b.log.filter(x => x.what === 'paid' && x.day <= today), x => Book.out(x, start))
    for (const it of b.items) if (!it.done) p.toPay += Item.need(it, start, next)[1]
    p.bills = p.paid + p.toPay
    for (const g of b.goals) { const put = total(b, 'saved', g.id, start); p.savings += Math.max(put, g.target > 0 ? Math.min(g.per, Math.max(0, g.target - g.saved + put)) : g.per) }
    for (const x of b.budgets) p.budgets += Math.max(x.amount, total(b, 'spent', x.id, start))
    // spent outside the budgets, or put in a budget or goal that was deleted since: that money is gone all the same
    const has = new Set([...b.goals, ...b.budgets].map(x => x.id)), lost = w => Math.max(0, sum(b.log.filter(x => x.what === w && x.day >= start && !has.has(x.ref)), x => x.amount)); p.savings += lost('saved'); p.budgets += lost('spent')
    p.left = p.income - p.bills - p.savings - p.budgets
    return p
  },
  spent: (b, id, from) => total(b, 'spent', id, from), put: (b, id, from) => total(b, 'saved', id, from),
  // what goes out on each day from today up to the next payday (late bills count as today); the last day is the payday itself
  road: (b, today, next, start = today) => {
    const put = (o, it, c) => { if (c <= 0 && it.part) return; o.amount += c; o.names.push(it.name) }
    const out = Array.from({ length: Math.max(0, Day.between(today, next)) + 1 }, (_, i) => ({ day: Day.plus(today, i), amount: 0, late: false, names: [] }))
    for (const it of Book.open(b)) {
      let [n, d] = Item.upTo(it, today), l = (it.left ?? Infinity) - n, own = it.pay != null || it.part > 0          // moved or partly paid: the first one is counted by itself
      if (own) {
        if (!Item.kept(it, start) && Item.when(it) < next) { const late = it.due < today, day = late || Item.when(it) < today ? today : Item.when(it); put(out[Day.between(today, day)], it, Item.rest(it)); if (late) out[0].late = true }
        if (n) n--; else { d = Item.next(it, d); l-- }
      }
      if (n) { put(out[0], it, it.amount * n); out[0].late = true }
      for (; d && d < next && l > 0; d = Item.next(it, d), l--) put(out[Day.between(today, d)], it, it.amount)
    }
    return out
  },
  // one of his credit cards in this pay period: the bills to send money for, how much that is together, what was sent already, and what the next payday sends
  card: (b, today, card = Book.cards(b)[0].id) => {
    const p = Plan.now(b, today), mine = x => Book.cardOf(b, x) === card, on = Book.open(b).filter(mine), ids = new Set(b.items.filter(mine).map(x => x.id)); if (!p) return { now: [], next: [], soon: 0, send: 0, sent: [], done: 0 }
    const now = on.filter(x => Item.isNow(x, p)), sent = b.log.filter(e => e.what === 'paid' && ids.has(e.ref) && e.day <= today && Book.out(e, p.start) > 0)
    const turn = (Plan.ahead(b, today, 1)[1]?.items ?? []).filter(x => x[1] > 0 && on.some(y => y.id === x[0] && !now.includes(y)))
    return { now, next: turn.map(x => on.find(y => y.id === x[0])), soon: sum(turn, x => x[2]), send: sum(now, x => x.amount * (Math.max(1, Item.need(x, p.start, p.next)[0]) - 1) + Item.rest(x)), sent, done: sum(sent, e => Book.out(e, p.start)) }
  },
  // every payday between two days
  days: (b, a, z) => [...new Set(big(b).flatMap(x => Income.days(x, a, z)))].sort(),
  // this payday and the next ones, each with what comes in, what goes out and what is left
  ahead: (b, today, count) => {
    const p = Plan.now(b, today); if (!p) return []
    const days = [...new Set(big(b).flatMap(x => Income.days(x, p.next, Day.plus(p.next, 32 * (count + 1)))))].sort(), open = Book.open(b), out = [{ start: p.start, next: p.next, income: p.income + p.coming, bills: p.bills, savings: p.savings, budgets: p.budgets, left: p.left + p.coming, items: open.map(it => [it.id, ...Item.need(it, p.start, p.next), Item.when(it) < p.next && !Item.kept(it, p.start)]).filter(x => x[1] > 0) }]
    const saved = b.goals.map(g => { const put = Math.max(0, total(b, 'saved', g.id, p.start)), c = Math.max(0, g.per - put); return g.saved + (g.target > 0 ? Math.min(c, Math.max(0, g.target - g.saved)) : c) }), budgets = sum(b.budgets, x => x.amount)
    for (let i = 0; i < count && i + 1 < days.length; i++) {
      const start = days[i], next = days[i + 1], end = Day.plus(next, -1), q = { start, next, income: sum(b.income, x => x.amount * Income.days(x, start, end).length), bills: 0, savings: 0, budgets, left: 0, items: [] }
      for (const it of open) { const a = Item.need(it, p.start, start), z = Item.need(it, p.start, next); if (z[0] > a[0]) q.items.push([it.id, z[0] - a[0], z[1] - a[1], a[0] === 0 && !Item.kept(it, p.start)]); q.bills += z[1] - a[1] }
      b.goals.forEach((g, j) => { const c = g.target > 0 ? Math.min(g.per, Math.max(0, g.target - saved[j])) : g.per; saved[j] += c; q.savings += c })
      q.left = q.income - q.bills - q.savings - q.budgets; out.push(q)
    }
    return out
  },
  // which of these paydays pays the next payment of a bill (-1: its money was kept before), and which ones could. Every week is too often to move, and what pays itself can't wait
  payer: (it, l) => !l.length || Item.kept(it, l[0].start) ? -1 : l.findIndex(x => Item.when(it) < x.next),
  choices: (it, l) => { const c = it.every === 'week' ? [] : it.auto ? l.filter(x => x.start <= it.due) : l; return c.length > 1 ? c : [] },
  // the payday a goal is reached when he keeps setting aside the same. null: no goal, nothing set aside, or more than ten years away
  reach: (b, g, today) => {
    const p = Plan.now(b, today); if (!p || !(g.per > 0) || !(g.target > g.saved)) return null
    const need = g.target - g.saved - Math.max(0, g.per - Math.max(0, total(b, 'saved', g.id, p.start))); if (need <= 0) return p.start
    const days = [...new Set(big(b).flatMap(x => Income.days(x, p.next, Day.plus(p.next, 3650))))].sort(); return days[Math.ceil(need / g.per) - 1] ?? null
  },
  // one month as a calendar: what was paid, what is still to come, and the paydays
  month: (b, y, mo) => {
    const a = Day.of(y, mo, 1), z = Day.of(y, mo, Day.len(y, mo)), out = {}, at = d => out[d] ??= { bills: [], pays: [] }
    for (const e of b.log) if (e.what === 'paid' && !e.part) { const d = e.due ?? e.day; if (d >= a && d <= z) at(d).bills.push({ name: e.name, amount: Book.whole(e), paid: true, day: e.day, ref: e.ref }) }
    for (const it of Book.open(b)) { let d = it.due, l = it.left ?? Infinity, first = true; if (d < a && (it.every === 'week' || it.every === 'twoWeeks')) { const n = Item.upTo({ ...it, left: null }, a); l -= n[0]; d = n[1]; first = false } for (; d && d <= z && l > 0; d = Item.next(it, d), l--, first = false) if (d >= a) at(d).bills.push({ name: it.name, amount: first ? Item.rest(it) : it.amount, paid: false, ref: it.id, kind: it.kind }) }
    for (const x of b.income) if (x.amount > 0) for (const d of Income.days(x, a, z)) at(d).pays.push({ name: x.name, amount: x.amount })
    return out
  },
  // what is still to pay up to the end of a month, late bills too
  monthLeft: (b, y, mo) => { const z = Day.plus(Day.of(y, mo, Day.len(y, mo)), 1); return sum(Book.open(b), it => Math.max(0, Item.upTo(it, z)[0] * it.amount - Math.min(it.amount, it.part ?? 0))) },
  // in payments: the worst thing it does to any of the next paydays. was and then: the same paydays without and with it
  parts: (was, then) => {
    const l = then.map(x => ({ day: x.start, left: x.left, before: was.find(y => y.start === x.start)?.left ?? 0 })), low = k => k.reduce((a, x) => x.left < a.left ? x : a, k[0]), broke = l.filter(x => x.left < 0 && x.before >= 0), short = l.filter(x => x.left < 0), tight = l.filter(x => x.left * 2 < x.before)
    return broke.length ? { answer: 'no', ...low(broke) } : short.length ? { answer: 'already', ...low(short) } : tight.length ? { answer: 'tight', ...low(tight) } : { answer: 'yes' }
  },
  // "Can I buy it?": what a price does to the days until payday
  buy: (p, today, price) => {
    const days = Math.max(1, Day.between(today, p.next)), was = div(Math.max(0, p.left), days), left = p.left - price, per = div(Math.max(0, left), days)
    return { days, was, left, per, answer: left < 0 ? 'no' : price > 0 && per * 2 < was ? 'tight' : 'yes' }
  }
}

// ---- things worth knowing, most useful first. Only facts from the book
const Notes = (b, today) => {
  const out = [], ahead = Plan.ahead(b, today, 7).filter(x => Day.between(today, x.start) <= 92), open = Book.open(b)
  const short = ahead.slice(1).find(x => x.left < 0); if (short) out.push({ k: 'short', day: short.start, by: -short.left, move: short.items.some(([id, , , first]) => first && Plan.choices(open.find(x => x.id === id), ahead).length > 0) })
  const blank = open.filter(x => x.about && !x.amount && ahead[0] && Item.need(x, ahead[0].start, ahead[0].next)[0] > 0); if (blank.length) out.push({ k: 'blank', names: blank.map(x => x.name) })
  for (const it of b.items) {
    const sums = b.log.filter(e => e.what === 'paid' && e.ref === it.id && !e.part).map(e => ({ c: Book.whole(e), day: e.day }))
    if (sums.length < 2) continue; const [was, now] = sums.slice(-2), by = now.c - was.c; if (Day.between(now.day, today) <= 35 && was.c > 0 && Math.abs(by) >= 10000 && Math.abs(by) * 10 >= was.c) out.push({ k: by > 0 ? 'up' : 'down', name: it.name, by: Math.abs(by) })
  }
  const ends = open.map(x => [x, Item.last(x)]).filter(x => x[1] && Day.between(today, x[1]) <= 62 && Day.between(today, x[1]) >= 0); if (ends.length) out.push({ k: 'ends', names: ends.map(x => x[0].name), day: ends.map(x => x[1]).sort().at(-1), free: sum(ends, x => monthly(x[0].every, x[0].amount)) })
  if (!short && ahead.length > 1 && ahead[1].bills > 0 && ahead[1].bills * 4 > ahead[0].bills * 5) out.push({ k: 'heavy', day: ahead[1].start, by: ahead[1].bills - ahead[0].bills })
  const top = big(b), [y, mo] = Day.parts(today); for (const i of [0, 1]) { const t0 = y * 12 + mo - 1 + i, yy = Math.floor(t0 / 12), mm = t0 % 12 + 1, n = top.length === 1 && Income.type(top[0]) === 'everyTwoWeeks' ? Income.days(top[0], Day.of(yy, mm, 1), Day.of(yy, mm, Day.len(yy, mm))).length : 0; if (n === 3) { out.push({ k: 'three', day: Day.of(yy, mm, 1), now: i === 0 }); break } }
  const renew = open.filter(x => x.kind === 'subscription' && x.every === 'year' && Day.between(today, x.due) >= 0 && Day.between(today, x.due) <= 30)[0]; if (renew) out.push({ k: 'renew', name: renew.name, day: renew.due, by: renew.amount })
  return out
}

// ---- money as text. The sign is his choice (Settings)
const Money = {
  sign: '₱',
  // "10,843.69" · "₱2,400" · "1.5k" → centavos. Anything unclear → null, never a guess
  parse: raw => {
    let s = String(raw).trim().toLowerCase(); for (const x of ['₱', '$', '€', '£', '¥', 'php', ' ']) s = s.split(x).join(''); const own = Money.sign.toLowerCase(); if (s.startsWith(own)) s = s.slice(own.length); else if (own !== 'k' && s.endsWith(own)) s = s.slice(0, -own.length)
    if (/^p\d/.test(s)) s = s.slice(1); let times = 1; if (s.endsWith('k')) { s = s.slice(0, -1); times = 1000 }
    if (!/^(\d{1,3}(,\d{3})+|\d+)(\.\d{1,2})?$/.test(s) || s.length > 14) return null
    const [w, c] = s.replaceAll(',', '').split('.'); const n = (Number(w) * 100 + (c ? Number(c.length === 1 ? c + '0' : c) : 0)) * times; return n <= 1e11 ? n : null      // over 1 billion pesos is a typing slip
  },
  text: (c, cents) => {
    const a = Math.abs(c), show = cents ?? a % 100 !== 0, w = String(show ? Math.trunc(a / 100) : Math.trunc((a + 50) / 100)).replace(/\B(?=(\d{3})+$)/g, ',')
    return (c < 0 ? '−' : '') + Money.sign + w + (show ? '.' + pad(a % 100) : '')
  },
  plain: c => c === 0 ? '' : Money.text(Math.abs(c)).slice(Money.sign.length)
}

// ---- one typed line → one item. "Electricity 2400 every 4th" · "Phone loan 2500 on 5, 8 left" · "Music app 149 yearly Mar 9". No names of banks, lenders or brands in here: only everyday words
const SUBS = /\b(subscriptions?|memberships?|streaming|premium|gym)\b/, LOANS = /\b(loans?|utang|install?ments?|hulugan|amortization|mortgage)\b/
// a line that is only a title: "Loans:" · "First paycheck" · "Savings goals"
const TITLE = /^[\s#*_=\-–—•]*((?:my|this|next|first|second|1st|2nd|monthly|fixed|other|weekly)\s+)*(bills?|expenses?|loans?|install?ments?|utang|subscriptions?|subs|budgets?|savings?|goals?|payday|paycheck|pay\s?day|cut-?off|sweldo|sahod|to\s?do|checklist)(?:\s+(?:bills?|expenses?|goals?|list|checklist|budget|plan))?[\s:*_=\-–—]*$/i
const MON = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'], MONW = '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)'
const Line = {
  twice: /(?<=\s)(\d{1,2})(?:st|nd|rd|th)?\s*(?:and|&)\s*(?:the\s+)?(\d{1,2})(?:st|nd|rd|th)(?=[\s,.]|$)/i,
  // told: what else the line said. day: he typed a day · paid: ticked or "paid" · budget: for each payday · goal: something to save for · income: his own pay, which goes somewhere else
  parse: (raw, today, told = {}, by = today) => {
    Object.assign(told, { day: false, paid: false, budget: false, goal: false, income: false })
    let s = ' ' + String(raw).replace(/\uFE0F/g, '').replace(/[\t|]/g, ' ').replace(/^\s*\d{1,2}[.)]\s+(?=\S)/, '').replace(/~\s*(?=[^\s\d]{0,3}\d)/g, ' about ').replace(/(\d)\s*\/\s*(mo|month|yr|year|y)\b/gi, '$1 /$2') + ' '
    const take = re => { const m = re.exec(s); if (!m) return null; s = s.slice(0, m.index) + ' ' + s.slice(m.index + m[0].length); return m.map(x => x ?? '') }
    take(/[☐⬜◻□]|\[\s?\]/); const some = /(?<=[\s,(])(\d[\d,]*(?:\.\d+)?)\s+paid(?=[\s,.)!])/i.exec(s), un = take(/(?<=[\s,(])(?:(?:un|not\s+(?:yet\s+)?|(?:to|will|must|should)\s+be\s+|gets?\s+)paid|paid(?=\s+(?:every|each|weekly|monthly|quarterly|yearly|by|via|with|through|per)\s))(?=[\s,.)!])/i); if (take(/[✓✔✅☑]|\[\s*[x✓✔]\s*\]/i) || (!un && take(/(?<=[\s,(])(?:already\s+)?paid(?=[\s,.):!])/i))) told.paid = true
    if (!un && some) { const n = Money.parse(some[1].replace(/[,.]+$/, '')); if (n > 3100 && [...s.matchAll(/(?<=\s)(\d{1,3}(?:,\d{3})+|\d{1,6})(?:\.\d{1,2})?(?=[\s,.)])/g)].some(x => Money.parse(x[0]) > n)) return null }     // "8000, 5000 paid": only a part of it, so never marked as paid
    if (take(/(?<=[\s\d])(?:\/|per|each|every)\s*(?:payday|pay\s?day|paycheck|cut-?off|sweldo|sahod)(?=[\s,.)])/i)) told.budget = true
    if (Line.twice.test(s)) return null                                                              // two days in one line: Line.many makes two bills of it
    let g, left = null, of = null, every = 'month', day = null, month = null, year = null, amount = 0
    const about = [/(?<=[\s(])(?:variable|varies|vary|tba|tbd|unknown|not\s+sure|estimated?|est\.?|approx(?:imately|\.)?|around|roughly)(?=[\s,.)])/i, /(?<=\s)about(?=\s+[^\s\d]{0,3}\d)/i, /(?<=\s)\?(?=\s)/].map(x => take(x)).some(Boolean)
    if (!/\d\s*(?:\/|of)\s*\d/.test(s) && (g = take(/(?<=\s)(?:for|x)\s+(\d{1,3})\s*(?:months?|payments?|mos?)(?=[\s,.)])/i))) left = +g[1]
    if (left != null) { } else if ((g = take(/(?<=[\s,(])(\d{1,3})\s*(?:more\s+)?(?:payments?|months?|hulog|x)?\s*(?:left|to go|remaining)(?=[\s,.)])/i))) left = +g[1]
    else if ((g = take(/(?<=[\s,(])(\d{1,3})\s*(?:\/|of)\s*(\d{1,3})(?=[\s,.)])/i)) && +g[1] <= +g[2]) { left = +g[2] - Math.max(0, +g[1] - (told.paid ? 0 : 1)); of = +g[2] }     // 7/9 beside an amount to pay: this is payment 7 of 9, so 3 are left with this one. Ticked: 2 are left
    if (take(/(?<=\s)(every\s+(?:2|two)\s+weeks|bi-?weekly)(?=[\s,.])/i)) every = 'twoWeeks'
    else if (take(/(?<=\s)(every\s+week|weekly)(?=[\s,.])/i)) every = 'week'
    else if (take(/(?<=\s)(every\s+(?:3|three)\s+months|quarterly)(?=[\s,.])/i)) every = 'threeMonths'
    else if (take(/(?<=\s)(every\s+(?:6|six)\s+months)(?=[\s,.])/i)) every = 'sixMonths'
    else if (take(/(?<=\s)(every\s+year|yearly|annual(?:ly)?|a\s+year|per\s+year|\/\s*y(?:ea)?r)(?=[\s,.])/i)) every = 'year'
    else if (take(/(?<=\s)(one\s*-?\s*time|once)(?=[\s,.])/i)) every = 'once'
    else take(/(?<=\s)(every\s+month|monthly|a\s+month|per\s+month|\/\s*mo(?:nth)?)(?=[\s,.])/i)
    const mon = MONW, which = t => MON.indexOf(t.toLowerCase().slice(0, 3)) + 1, end = '(?=[\\s)]|[.,](?!\\d)|$)', num = '(\\d{1,3}(?:,\\d{3})+(?:\\.\\d{1,2})?|\\d+(?:\\.\\d{1,2})?)(k?)'
    if ((g = take(/(?<=\s)(20\d\d)-(\d{1,2})-(\d{1,2})(?=[\s,.])/i))) { year = +g[1]; month = +g[2]; day = +g[3] }
    else if ((g = take(new RegExp(`(?<=\\s)${mon}\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s+(20\\d\\d))?(?=[\\s,.])`, 'i')))) { month = which(g[1]); day = +g[2]; year = g[3] ? +g[3] : null }
    else if ((g = take(new RegExp(`(?<=\\s)(\\d{1,2})(?:st|nd|rd|th)?\\s+${mon}(?:,?\\s+(20\\d\\d))?(?=[\\s,.])`, 'i')))) { day = +g[1]; month = which(g[2]); year = g[3] ? +g[3] : null }
    else if ((g = take(/(?<=\s)(?:due\s+|on\s+|every\s+|the\s+|tuwing\s+)*(\d{1,2})(?:st|nd|rd|th)(?=[\s,.])/i))) day = +g[1]
    else if ((g = take(/(?<=\s)(?:due|on|every|day|tuwing)\s+(?:the\s+)?(\d{1,2})(?=[\s,.])/i))) day = +g[1]
    if ((g = take(new RegExp(`(?:[₱$€£¥]|php|(?<=\\s)p|${/^\p{L}/u.test(Money.sign) ? '(?<=\\s)' : ''}${Money.sign.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})\\s*${num}${end}`, 'i')))) amount = Money.parse(g[1] + g[2]) ?? 0
    else {
      let all = [...s.matchAll(new RegExp(`(?<=\\s)${num}${end}`, 'gi'))].map(m => [m.index, m[0].length, Money.parse(m[0]), /^\d{7,}$/.test(m[0])]).filter(x => x[2] != null)
      if (all.some(x => !x[3])) all = all.filter(x => !x[3])                                         // 7 digits or more with no comma, beside another number: an account number
      if (all.length) { const best = all.reduce((m, x) => x[2] > m[2] ? x : m); amount = best[2]; s = s.slice(0, best[0]) + ' ' + s.slice(best[0] + best[1]) }
    }
    const name = s.replace(/(?<=\s)(due|on|every|the|at|for)(?=\s)/gi, ' ').replace(/[,;:–—\-•*()]+(?=\s)|(?<=\s)[,;:–—\-•*()]+/g, ' ').replace(/\s+/g, ' ').replace(/^[ .,-]+|[ .,-]+$/g, '')
    if (!name || (left === 0 && !(of && told.paid)) || name.length > 80 || !(amount > 0 || about)) return null
    const low = name.toLowerCase(); if (/^(?:my\s+)?(?:salary|sahod|sweldo|income|take[- ]?home|net\s+pay|paycheck)\b/.test(low)) { told.income = true; return null }
    told.goal = amount > 0 && day == null && left == null && !told.budget && /\b(?:target|goal)\b/.test(low)
    const kind = left != null || LOANS.test(low) ? 'loan' : SUBS.test(low) ? 'subscription' : 'bill'
    const it = { id: uid(), kind, name: /^[a-z][A-Z]/.test(name) ? name : name[0].toUpperCase() + name.slice(1), amount, due: today, every, anchor: 0, auto: kind === 'subscription', done: false }; if (about) it.about = true
    const [ty, tm, td] = Day.parts(today)
    if (day >= 1 && day <= 31 && !(month != null && (month < 1 || month > 12))) {
      told.day = true
      if (month) {
        const on = y => Day.of(y, month, Math.min(day, Day.len(y, month))); let x = on(year ?? ty)
        if (year == null) {                                                                          // no year: "Dec 28" typed on 3 Jan is the one just gone, so a monthly bill goes on from there
          if (x < today) x = on(ty + 1); const was = on(Day.parts(x)[0] - 1), ago = Day.between(was, today)
          if (every === 'once') { if (ago <= 31) x = was } else if (told.paid) x = Line.ticked(every, day, on(ty), today, Day.plus(today, 31)); else if (every !== 'year' && ago < Day.between(today, x)) { x = was; while (x < today) x = Item.next({ every, anchor: day }, x) }
        } else if (told.paid && every !== 'once') x = Line.ticked(every, day, x, today, x)
        it.due = x
      }
      else { const x = Day.of(ty, tm, Math.min(day, Day.len(ty, tm))); it.due = told.paid ? Line.ticked(every, day, x, today, by > Day.plus(today, 7) ? by : Day.plus(today, 7)) : x >= today ? x : Day.plusMonths(today, 1, day) }
      it.anchor = day
    } else if (it.auto) { it.anchor = td; it.due = Item.next(it, today) ?? today }                     // pays itself, no day typed: never charged on the day it is added
    else { it.due = told.paid ? today : by; it.anchor = Day.parts(it.due)[2] }                          // no day typed: the last day before the next payday, so nothing shows as late tomorrow
    if (left != null) { it.left = left; it.total = of ?? left }
    return it
  },
  // a ticked line: the due day he paid is the newest one up to the end of this pay period (never fewer than a few days ahead), so the next one stays open
  ticked: (every, day, d, today, last) => {
    const n = MONTHS[every] ?? (every === 'once' ? 1 : 0); if (last < today) last = today; if (!n) last = Day.plus(today, every === 'week' ? 3 : 7); const go = (x, k) => n ? Day.plusMonths(x, n * k, day) : Day.plus(x, (every === 'week' ? 7 : 14) * k)
    while (d > last) d = go(d, -1); while (go(d, 1) <= last) d = go(d, 1); return d
  },
  // a whole list. by: the last day before the next payday; by2: the last day before the one after that (for a part named "second paycheck")
  many: (text, today, by = today, by2 = by) => {
    const out = { items: [], budgets: [], goals: [], paid: [], ask: [], bad: [], dayless: [], income: [] }; let kind = null, day = by, goals = false
    for (const l of text.split(/\r?\n|\r/).map(x => x.trim()).filter(x => /[\p{L}\p{N}]/u.test(x))) {
      const h = TITLE.exec(l); if (h) { const w = l.toLowerCase(); kind = LOANS.test(w) ? 'loan' : /\bsub(s|scriptions?)\b/.test(w) ? 'subscription' : null; goals = /\b(goals?|savings?)\b/.test(w); if (/\b(first|1st|this)\b/.test(w)) day = by; else if (/\b(second|2nd|next)\b/.test(w)) day = by2; continue }
      const g = Line.twice.exec(' ' + l), two = g ? [g[1], g[2]].map(d => (' ' + l).replace(Line.twice, d + 'th')) : null
      for (const x of two && two.every(y => { const i = Line.parse(y, today); return i && i.left == null }) ? two : [l]) {
        const told = {}, i = Line.parse(x, today, told, day); if (!i) { (told.income ? out.income : out.bad).push(x); continue }
        if (told.budget && i.amount > 0) { out.budgets.push({ id: i.id, name: i.name, amount: i.amount }); continue }
        if (told.goal || (goals && i.amount > 0 && !told.day && i.left == null)) { const n = i.name.replace(/\s*\b(?:target|goal)\b\s*/gi, ' ').trim() || i.name; out.goals.push({ id: i.id, name: n[0].toUpperCase() + n.slice(1), target: i.amount, saved: 0, per: 0 }); continue }
        if (kind && i.kind === 'bill') { i.kind = kind; if (kind === 'subscription') { i.auto = true; if (!told.day) { i.anchor = Day.parts(today)[2]; i.due = Item.next(i, today) ?? today } } }
        if (told.paid && !i.amount) { out.ask.push(i.id); if (i.left != null) i.left++ } else if (told.paid) out.paid.push(i.id); out.items.push(i);          // ticked, but nobody knows how much: it stays open and asks
        if (!told.day) out.dayless.push(i)
      }
    }
    return out
  }
}

// ---- reading a saved copy. Never trust a file: every field is checked, anything strange is refused with null
const Check = book => {
  try {
    const near = d => Day.ok(d) && d >= '2000-01-01' && d <= '2199-12-31', int = (n, lo = 0, hi = 1e11) => Number.isSafeInteger(n) && n >= lo && n <= hi, str = s => typeof s === 'string' && s.length <= 300, arr = (a, n) => Array.isArray(a) && a.length <= n
    if (!book || typeof book !== 'object' || book.version !== 1 || !arr(book.items, 3000) || !arr(book.income, 1000) || !arr(book.budgets, 500) || !arr(book.goals, 500) || !arr(book.log, 40000) || !arr(book.owed ?? [], 5000) || !arr(book.cards ?? [], 50)) return null
    const ids = new Set(), id = s => { if (!str(s) || !s || s.includes(':') || ids.has(s)) return false; ids.add(s); return true }, out = Book.empty()
    for (const x of book.cards ?? []) { if (!id(x.id) || !str(x.name)) return null; (out.cards ??= []).push({ id: x.id, name: x.name }) }
    for (const x of book.items) {
      if (!id(x.id) || !KINDS.includes(x.kind) || !str(x.name) || !int(x.amount) || !near(x.due) || !EVERY.includes(x.every) || !int(x.anchor, 1, 31) || (x.left != null && !int(x.left, 0, 999)) || (x.total != null && !int(x.total, 0, 999)) || (x.pay != null && !near(x.pay)) || (x.part != null && !int(x.part)) || (x.who != null && !str(x.who)) || (x.on != null && !str(x.on))) return null
      const it = { id: x.id, kind: x.kind, name: x.name, amount: x.amount, due: x.due, every: x.every, anchor: x.anchor, auto: !!x.auto, done: !!x.done }; if (x.left != null) it.left = x.left; if (x.total != null) it.total = x.total; if (x.about) it.about = true; if (x.pay != null) it.pay = x.pay; if (x.part) it.part = x.part; if (x.who) it.who = x.who; if (x.card) { it.card = true; it.auto = false; if (x.on) it.on = x.on } out.items.push(it)
    }
    for (const x of book.income) {
      const t = x.rule && Object.keys(x.rule)[0], v = t && x.rule[t]; if (!id(x.id) || !str(x.name) || !int(x.amount, t === 'once' ? -1e11 : 0) || !v) return null         // once: a pay that was smaller than usual
      if (t === 'twice' ? !(int(v._0, 1, 31) && int(v._1, 1, 31)) : t === 'monthly' ? !int(v._0, 1, 31) : ['weekly', 'everyTwoWeeks', 'once'].includes(t) ? !near(v._0) : true) return null
      out.income.push({ id: x.id, name: x.name, amount: x.amount, rule: { [t]: t === 'twice' ? { _0: v._0, _1: v._1 } : { _0: v._0 } } })
    }
    for (const x of book.budgets) { if (!id(x.id) || !str(x.name) || !int(x.amount)) return null; out.budgets.push({ id: x.id, name: x.name, amount: x.amount }) }
    for (const x of book.goals) { if (!id(x.id) || !str(x.name) || !int(x.target) || !int(x.saved) || !int(x.per)) return null; out.goals.push({ id: x.id, name: x.name, target: x.target, saved: x.saved, per: x.per }) }
    for (const x of book.log) {
      if (!id(x.id) || !near(x.day) || !['paid', 'saved', 'spent'].includes(x.what) || !str(x.ref) || !str(x.name) || !int(x.amount, -1e11) || (x.due != null && !near(x.due)) || (x.pay != null && !near(x.pay)) || [x.kept, x.had, x.was].some(n => n != null && !int(n))) return null
      const e = { id: x.id, day: x.day, what: x.what, ref: x.ref, name: x.name, amount: x.amount }; if (x.due != null) e.due = x.due; if (x.auto) e.auto = true; if (x.pay != null) e.pay = x.pay; if (x.part) e.part = true; for (const k of ['kept', 'had', 'was']) if (x[k] != null) e[k] = x[k]; out.log.push(e)
    }
    for (const x of book.owed ?? []) { if (!id(x.id) || !str(x.ref) || !str(x.name) || !str(x.who) || !int(x.amount) || !near(x.day) || (x.back != null && !near(x.back))) return null; const o = { id: x.id, ref: x.ref, name: x.name, who: x.who, amount: x.amount, day: x.day }; if (x.back != null) o.back = x.back; out.owed.push(o) }
    if (book.at != null) { if (!int(book.at, 0, 1e13)) return null; out.at = book.at }
    const p = book.prefs || {}; out.prefs = { phone: !!p.phone, before: int(p.before, 0, 30) ? p.before : 2, hour: int(p.hour, 0, 23) ? p.hour : 19, minute: int(p.minute, 0, 59) ? p.minute : 30, amounts: !!p.amounts }; if (typeof p.sign === 'string' && /^[^\d\s.,\-−<>&"']{1,4}$/u.test(p.sign) && p.sign !== '₱') out.prefs.sign = p.sign
    return out
  } catch { return null }
}

const Sample = t => {
  const on = n => Day.plus(t, n), b = Book.empty(), I = (name, amount, n, o = {}) => { const { total: of, ...x } = o, it = Item.make({ name, amount, due: on(n), ...x }); if (of) it.total = of; b.items.push(it) }
  I('Internet', 169900, 1); I('Phone Loan', 250000, 4, { kind: 'loan', left: 8, total: 12 }); I('Electricity', 240000, -1, { about: true }); I('Water', 45000, 9); I('Laptop Installment', 320000, 12, { kind: 'loan', left: 5, total: 12 }); I('Phone Plan', 99900, 17)
  I('Movie App', 54900, 6, { kind: 'subscription', auto: true }); I('Photo Storage', 14900, 11, { kind: 'subscription', auto: true }); I('Design App', 149000, 67, { kind: 'subscription', every: 'year', auto: true })
  b.income = [Income.make({ amount: 2200000, rule: { everyTwoWeeks: { _0: on(-((Day.weekday(t) + 2) % 7 || 7)) } } }), Income.make({ name: 'Logo Project', amount: 350000, rule: { once: { _0: on(-1) } } })]
  b.budgets = [{ id: uid(), name: 'Food', amount: 350000 }, { id: uid(), name: 'Transport', amount: 120000 }]
  b.goals = [{ id: uid(), name: 'Emergency Fund', target: 5000000, saved: 1850000, per: 150000 }, { id: uid(), name: 'New Lens', target: 2400000, saved: 600000, per: 100000 }]
  Book.spend(b, b.budgets[0].id, 128000, t); Book.spend(b, b.budgets[1].id, 40000, t); Book.lend(b, 'Team lunch', 'Work', 85000, t)
  return b
}

const api = { Day, Item, Income, Book, Plan, Notes, Money, Line, Check, Sample, KINDS, EVERY, monthly, yearly, uid }
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Core = api
})(typeof globalThis !== 'undefined' ? globalThis : this)
