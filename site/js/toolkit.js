// guia's pieces on the bench: where each lies, which cable plugs it in and when, what it shows as the words reach it,
// and the core's life: the step of a booklet, with its new parts pulled out of the mounts and set back in.
// js/bench.js, the same on each toolkit's site, reads this. Nothing here is fetched and nothing is kept.
window.BENCH = (() => {
  'use strict'
  const LIFT = 60
  const f = n => n.toFixed(1)

  // The step's drawing, in the units it is drawn in: the new parts (the motors) are pulled out by `lift`, 0 to 1 of 60,
  // and a dashed line says where each one goes. The tag follows the motor.
  function geometry (lift) {
    const up = lift * LIFT
    return {
      motors: `translate(0 ${f(-up)})`,
      leadA: `M240 ${f(176 - up)}V176`,
      leadB: `M430 ${f(102 - up)}V102`,
      tag: `translate(146 ${f(54 + (125 - up) * 0.7 - 14)})`
    }
  }
  function draw (core, lift) {
    const g = geometry(lift)
    core.querySelector('.lift').setAttribute('transform', g.motors)
    core.querySelector('.lead-a').setAttribute('d', g.leadA)
    core.querySelector('.lead-b').setAttribute('d', g.leadB)
    core.querySelector('.tag-g').setAttribute('transform', g.tag)
    const out = lift > 0.5
    core.querySelector('[data-verdict]').textContent = out ? 'Step 3 of 5: the new parts, pulled out' : 'Step 3 of 5: the new parts, in place'
    core.classList.toggle('busy', lift > 0.02 && lift < 0.98)
  }

  function alive (core) {
    const ease = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)
    // One turn: the new parts are out, come down onto the mounts, stay, and come out again. Seconds.
    const OUT = 1.8, DOWN = 1.5, IN = 1.2, UP = 1.5, TURN = OUT + DOWN + IN + UP
    let raf = 0, t0 = 0
    function tick (now) {
      const t = ((now - t0) / 1000) % TURN
      const lift = t < OUT ? 1 : t < OUT + DOWN ? 1 - ease((t - OUT) / DOWN) : t < OUT + DOWN + IN ? 0 : ease((t - OUT - DOWN - IN) / UP)
      draw(core, lift)
      raf = requestAnimationFrame(tick)
    }
    return {
      start () { t0 = performance.now(); raf = requestAnimationFrame(tick) },
      stop () { cancelAnimationFrame(raf); draw(core, 1) }
    }
  }

  // Ticks: a screw ticked at 2, then needed at 4.
  const ticksTo = (api, n) => {
    const el = api.el('ticks')
    el.dataset.state = n
    api.$('[data-qty]', el).textContent = n ? '4×' : '2×'
    api.$('[data-said]', el).textContent = n ? 'had 2, needs 4' : 'in hand'
    api.$('[data-meter-says]', el).textContent = n ? '2 of 7 in hand' : '3 of 7 in hand'
    api.$('.grown .tick', el).classList.toggle('has', !n)
  }

  // Pegs: the step on show, with its words.
  const STEPS = [
    ['Chassis on the bench', 'Lay it flat, mounting side up.'],
    ['Motor mounts', 'One M3×8 from above into each.'],
    ['Motors into the mounts', 'Shaft outward. Two screws each, from below.'],
    ['Controller', 'Press the board into its clips.'],
    ['Wheels', 'Push each wheel onto its shaft.']
  ]
  const pegsTo = (api, n) => {
    const el = api.el('pegs')
    el.dataset.now = n
    api.$$('.pegs li', el).forEach((li, i) => { li.className = i + 1 < n ? 'done' : i + 1 === n ? 'now' : '' })
    api.$('[data-step-no]', el).textContent = n
    api.$('[data-step-title]', el).textContent = STEPS[n - 1][0]
    api.$('[data-step-words]', el).textContent = STEPS[n - 1][1]
  }

  // Builds: the booklet read the chassis before it was built again; Rebuild reads it anew.
  const staleTo = (api, n) => {
    const el = api.el('stale')
    el.dataset.at = n
    api.$('[data-booklet-says]', el).textContent = n === 1 ? 'Rebuilding' : n === 2 ? 'Built, of #13' : 'Out of date'
  }

  return {
    core: 'booklet',
    board: [1180, 1040],
    geometry,
    lay: {
      booklet: { x: 330, y: 330, cx: 550, cy: 537, r: 0, s: 1 },
      list: { x: 30, y: 20, cx: 480, cy: 510, r: -6, s: 0.82 },
      ticks: { x: 30, y: 440, cx: 470, cy: 565, r: 4, s: 0.82 },
      stale: { x: 30, y: 640, cx: 500, cy: 555, r: -3, s: 0.82 },
      pegs: { x: 400, y: 30, cx: 560, cy: 500, r: 2, s: 0.82 },
      folheto: { x: 850, y: 20, cx: 630, cy: 510, r: 5, s: 0.82 },
      yours: { x: 850, y: 395, cx: 590, cy: 580, r: -2, s: 0.82 },
      map: { x: 850, y: 715, cx: 640, cy: 565, r: 4, s: 0.82 },
      molda: { x: 420, y: 930, cx: 550, cy: 975, r: 0, s: 1 }
    },
    order: ['list', 'ticks', 'pegs', 'yours', 'stale', 'folheto', 'map'],
    cables: [
      { from: 'list', fs: 'right', fa: 0.5, to: 'booklet', ts: 'left', ta: 0.14, at: 1 },
      { from: 'ticks', fs: 'right', fa: 0.5, to: 'booklet', ts: 'left', ta: 0.5, at: 2 },
      { from: 'pegs', fs: 'bottom', fa: 0.5, to: 'booklet', ts: 'top', ta: 0.5, at: 3 },
      { from: 'yours', fs: 'left', fa: 0.5, to: 'booklet', ts: 'right', ta: 0.5, at: 4 },
      { from: 'stale', fs: 'right', fa: 0.5, to: 'booklet', ts: 'left', ta: 0.86, at: 5, check: true },
      { from: 'folheto', fs: 'left', fa: 0.5, to: 'booklet', ts: 'right', ta: 0.14, at: 6 },
      { from: 'map', fs: 'left', fa: 0.5, to: 'booklet', ts: 'right', ta: 0.86, at: 7 }
    ],
    focus: [['booklet'], ['list'], ['ticks'], ['pegs'], ['yours'], ['stale'], ['folheto'], ['map'], ['molda', 'booklet']],
    checkAt: 5.3,
    alive,

    step (s, set, api) {
      set('ticks', s < 2.05 ? 0 : 1, n => ticksTo(api, n))
      set('pegs', s < 2.95 ? 2 : s < 3.2 ? 3 : 4, n => pegsTo(api, n))
      set('stale', s < 5.05 ? 0 : s < 5.3 ? 1 : 2, n => staleTo(api, n))
    },
    reset (api) { ticksTo(api, 1); pegsTo(api, 3); staleTo(api, 0) },
    seen (id, on, api) {
      if (!on) return this.reset(api)
      if (id === 'ticks') api.play(id, [[10, () => ticksTo(api, 0)], [1800, () => ticksTo(api, 1)], [3000, () => {}]])
      if (id === 'pegs') api.play(id, [[1600, () => pegsTo(api, 4)], [1600, () => pegsTo(api, 3)], [1600, () => pegsTo(api, 2)], [1600, () => pegsTo(api, 3)]])
      if (id === 'stale') api.play(id, [[10, () => staleTo(api, 0)], [1800, () => staleTo(api, 1)], [1200, () => staleTo(api, 2)], [3000, () => {}]])
    }
  }
})()
