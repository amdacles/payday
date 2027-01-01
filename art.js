// The peso sign as one filled shape: a real hole in the P, two bars that stick out on both sides. Middle at x y.
(function () {
'use strict'
const peso = (x, y, k) => { const p = (a, b) => `${+(x + a * k).toFixed(2)} ${+(y + b * k).toFixed(2)}`, bar = (a, b, c, d) => `M${p(a, b)}L${p(c, b)}L${p(c, d)}L${p(a, d)}Z`
  return `M${p(-4.9, -9)}L${p(.9, -9)}C${p(8.4, -9)} ${p(8.4, 3.2)} ${p(.9, 3.2)}L${p(-1.5, 3.2)}L${p(-1.5, 9)}L${p(-4.9, 9)}Z` +      // the P, drawn one way round
    `M${p(-1.5, -6)}L${p(-1.5, .2)}L${p(.7, .2)}C${p(4, .2)} ${p(4, -6)} ${p(.7, -6)}Z` +                                            // its hole, drawn the other way round, so it stays open
    bar(-7.8, -5.9, -4.4, -4.2) + bar(-7.8, -1.6, -4.4, .1) + bar(5, -5.9, 8.6, -4.2) + bar(5, -1.6, 8.6, .1) }
window.Art = { peso }
})()
