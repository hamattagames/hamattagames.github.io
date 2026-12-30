/* Hamattaの内蔵ゲームの共通の道具。window.K に置く */
;(() => {
  const qs = new URLSearchParams(location.search)
  const parts = location.pathname.split('/').filter(Boolean)
  const slug = parts[parts.length - 1] === 'index.html' ? parts[parts.length - 2] : parts[parts.length - 1]
  const ns = `asobidana:g:${slug || 'game'}:`
  const K = {}
  K.slug = slug
  K.cover = qs.has('cover')
  const root = document.documentElement
  root.dataset.g = slug || ''
  if (K.cover) root.classList.add('cover')

  /* 見た目（ダーク・ライト）。Hamattaの設定（?theme= か、この端末の設定）に合わせる。表紙の撮影はいつもダーク */
  const pref = () => {
    const q = qs.get('theme')
    if (q) return q
    try {
      return localStorage.getItem('asobidana:theme') || 'light'
    } catch {
      return 'light'
    }
  }
  const mq = matchMedia('(prefers-color-scheme: light)')
  const applyTheme = () => {
    const t = pref()
    root.classList.toggle('light', !K.cover && (t === 'light' || (t === 'system' && mq.matches)))
  }
  applyTheme()
  mq.addEventListener?.('change', applyTheme)
  addEventListener('storage', (e) => e.key === 'asobidana:theme' && applyTheme())

  /* 効果音。音のファイルは使わず、その場で作る。iPhone ではマナーモードのときは鳴らない */
  const SKEY = 'asobidana:sound'
  K.soundOn = () => {
    try {
      return localStorage.getItem(SKEY) !== 'off'
    } catch {
      return true
    }
  }
  K.setSound = (on) => {
    try {
      localStorage.setItem(SKEY, on ? 'on' : 'off')
    } catch {
      /* 保存できなくても、この画面の中では切り替える */
    }
    soundMem = on
  }
  let soundMem = null
  const soundOn = () => (soundMem ?? K.soundOn())
  let ac = null
  let master = null
  let noiseBuf = null
  const ctx = () => {
    if (!ac) {
      const C = window.AudioContext || window.webkitAudioContext
      if (!C) return null
      try {
        if (navigator.audioSession) navigator.audioSession.type = 'ambient'
      } catch {
        /* 古い端末では設定できない */
      }
      ac = new C()
      master = ac.createGain()
      master.gain.value = 0.55
      master.connect(ac.destination)
      noiseBuf = ac.createBuffer(1, ac.sampleRate * 0.2, ac.sampleRate)
      const d = noiseBuf.getChannelData(0)
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
    }
    if (ac.state === 'suspended') ac.resume().catch(() => {})
    return ac
  }
  addEventListener('pointerdown', () => soundOn() && ctx(), { capture: true })
  const tone = (f, t, dur, { type = 'sine', gain = 0.2, to = 0, attack = 0.005 } = {}) => {
    const o = ac.createOscillator()
    const g = ac.createGain()
    o.type = type
    o.frequency.setValueAtTime(f, t)
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur)
    g.gain.setValueAtTime(0.0001, t)
    g.gain.linearRampToValueAtTime(gain, t + attack)
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    o.connect(g)
    g.connect(master)
    o.start(t)
    o.stop(t + dur + 0.03)
  }
  const tick = (t, dur, gain, freq) => {
    const s = ac.createBufferSource()
    const f = ac.createBiquadFilter()
    const g = ac.createGain()
    s.buffer = noiseBuf
    f.type = 'bandpass'
    f.frequency.value = freq
    f.Q.value = 1.4
    g.gain.setValueAtTime(gain, t)
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    s.connect(f)
    f.connect(g)
    g.connect(master)
    s.start(t)
    s.stop(t + dur + 0.02)
  }
  const C5 = 523.25, E5 = 659.25, G5 = 783.99
  const SFX = {
    // 駒を置く「コトッ」
    place: (t) => {
      const v = 1 + (Math.random() - 0.5) * 0.14
      tone(380 * v, t, 0.1, { gain: 0.24, to: 210 * v })
      tick(t, 0.035, 0.18, 2600 * v)
    },
    ui: (t) => tick(t, 0.025, 0.08, 4200),
    start: (t) => {
      tone(C5, t, 0.18, { type: 'triangle', gain: 0.11 })
      tone(G5, t + 0.09, 0.26, { type: 'triangle', gain: 0.11 })
    },
    note: (t) => tone(880, t, 0.14, { gain: 0.05 }),
    win: (t) => {
      ;[C5, E5, G5, C5 * 2].forEach((f, i) => tone(f, t + i * 0.09, 0.34, { type: 'triangle', gain: 0.12 }))
      tone(2093, t + 0.36, 0.6, { gain: 0.035 })
      tone(2637, t + 0.44, 0.5, { gain: 0.025 })
    },
    lose: (t) => [392, 329.63, 261.63].forEach((f, i) => tone(f, t + i * 0.15, 0.4, { gain: 0.09 })),
    draw: (t) => {
      tone(E5, t, 0.2, { type: 'triangle', gain: 0.09 })
      tone(E5, t + 0.17, 0.3, { type: 'triangle', gain: 0.09 })
    },
  }
  let lastPlace = 0
  /** 効果音を鳴らす。name: place, ui, start, note, win, lose, draw */
  K.sfx = (name) => {
    if (K.cover || !soundOn()) return
    const a = ctx()
    if (!a) return
    const now = a.currentTime
    if (name === 'place') {
      if (now - lastPlace < 0.075) return
      lastPlace = now
    }
    // 始めた直後の盤の描き直しでは「コトッ」を鳴らさない
    if (name === 'start') lastPlace = now + 0.35
    try {
      SFX[name]?.(now + 0.01)
    } catch {
      /* 音が出せなくてもゲームは続ける */
    }
  }
  // ボタンを押したときの小さな音
  addEventListener('click', (e) => e.target.closest?.('.b, .seg button') && K.sfx('ui'), { capture: true })
  // 盤の上が変わったら「コトッ」（自分の手もコンピュータの手も）
  const watchBoard = () => {
    const st = document.querySelector('.stage')
    if (!st || K.cover) return
    let armed = false
    let tm = 0
    setTimeout(() => (armed = true), 700)
    let sv = 0
    new MutationObserver(() => {
      if (!armed) return
      clearTimeout(sv)
      sv = setTimeout(() => K.resume.save(), 400)
      if (document.querySelector('.dlg')) return
      clearTimeout(tm)
      tm = setTimeout(() => K.sfx('place'), 12)
    }).observe(st, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] })
  }
  if (document.readyState === 'loading') addEventListener('DOMContentLoaded', watchBoard)
  else queueMicrotask(watchBoard)

  /* 途中の保存（つづきから）。手を進めるたびと、画面を離れるときに保存する。Map・Set も保存でき、画面の部品は保存しない */
  const enc = (v) => JSON.stringify(v, (k, x) => (x instanceof Map ? { __m: [...x] } : x instanceof Set ? { __s: [...x] } : x instanceof Node ? undefined : x))
  const dec = (s) => JSON.parse(s, (k, x) => (x && typeof x === 'object' && x.__m ? new Map(x.__m) : x && typeof x === 'object' && x.__s ? new Set(x.__s) : x))
  let saveGet = null
  K.resume = {
    /** 保存してある途中の状態（なければ null）。_el は、それまでにかかった時間（ミリ秒） */
    load() {
      try {
        const s = localStorage.getItem(ns + 'resume')
        return s ? dec(s) : null
      } catch {
        return null
      }
    },
    clear() {
      try {
        localStorage.removeItem(ns + 'resume')
      } catch {
        /* 保存できない場面 */
      }
    },
    save() {
      if (!saveGet || K.cover) return
      try {
        const s = saveGet()
        if (s) localStorage.setItem(ns + 'resume', enc({ ...s, _el: s.started ? performance.now() - s.started : 0, busy: false, sel: null }))
        else localStorage.removeItem(ns + 'resume')
      } catch {
        /* 保存できなくてもゲームは続ける */
      }
    },
  }
  /** get: いま保存したい状態（終わった・まだ1手も指していないときは null） */
  K.autosave = (get) => {
    saveGet = get
  }
  addEventListener('pagehide', () => K.resume.save())
  document.addEventListener('visibilitychange', () => document.hidden && K.resume.save())

  /* 勝ったときの紙吹雪 */
  const confetti = () => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const cv = K.h('canvas', { class: 'confetti', 'aria-hidden': 'true' })
    document.body.append(cv)
    const dpr = Math.min(2, devicePixelRatio || 1)
    const W = (cv.width = innerWidth * dpr)
    const H = (cv.height = innerHeight * dpr)
    const c = cv.getContext('2d')
    const cs = getComputedStyle(root)
    const cols = [cs.getPropertyValue('--acc').trim() || '#ff7347', cs.getPropertyValue('--a2').trim() || '#5aa9ff', '#ffd166', '#ff7347', '#ffffff']
    const P = Array.from({ length: 150 }, (_, i) => ({
      x: W * (0.5 + (Math.random() - 0.5) * 0.3),
      y: H * 0.42,
      vx: (Math.random() - 0.5) * 18 * dpr,
      vy: (-10 - Math.random() * 14) * dpr,
      r: Math.random() * Math.PI,
      vr: (Math.random() - 0.5) * 0.4,
      w: (5 + Math.random() * 6) * dpr,
      h: (8 + Math.random() * 8) * dpr,
      col: cols[i % cols.length],
    }))
    const t0 = performance.now()
    const step = (now) => {
      const el = now - t0
      c.clearRect(0, 0, W, H)
      c.globalAlpha = Math.max(0, 1 - Math.max(0, el - 1600) / 900)
      for (const p of P) {
        p.vy += 0.42 * dpr
        p.vx *= 0.985
        p.vy *= 0.985
        p.x += p.vx
        p.y += p.vy
        p.r += p.vr
        c.save()
        c.translate(p.x, p.y)
        c.rotate(p.r)
        c.scale(1, Math.cos(p.r * 2.3))
        c.fillStyle = p.col
        c.fillRect(-p.w / 2, -p.h / 2, p.w, p.h)
        c.restore()
      }
      if (el < 2500) requestAnimationFrame(step)
      else cv.remove()
    }
    requestAnimationFrame(step)
  }
  /** 終わり方の見分け（題名から）。win・best は祝う、lose は静かに */
  const moodOf = (title, body) => {
    const t = String(title || '')
    const b = typeof body === 'string' ? body : ''
    if (/引き分け/.test(t)) return 'draw'
    if (/コンピュータの勝ち|地雷を踏み|ぶつかり|ゲームオーバー|もう動かせ/.test(t)) return /ベスト更新|新記録/.test(b) ? 'best' : 'lose'
    if (/勝ち|クリア|完成|そろいました|消えました/.test(t)) return 'win'
    return 'end'
  }

  /** 要素を作る。h('button', {class:'b', onclick}, '文字') */
  K.h = (tag, props, ...kids) => {
    const e = document.createElement(tag)
    for (const [k, v] of Object.entries(props || {})) {
      if (v == null || v === false) continue
      if (k.startsWith('on')) e.addEventListener(k.slice(2), v)
      else if (k === 'html') e.innerHTML = v
      else if (k === 'style' && typeof v === 'object') {
        for (const [sk, sv] of Object.entries(v)) {
          if (sk.startsWith('--')) e.style.setProperty(sk, sv)
          else e.style[sk] = sv
        }
      }
      else e.setAttribute(k, v === true ? '' : v)
    }
    for (const c of kids.flat()) if (c != null && c !== false) e.append(c instanceof Node ? c : document.createTextNode(String(c)))
    return e
  }
  K.$ = (s, r = document) => r.querySelector(s)

  /** この端末にだけ保存する（保存できない環境でも止まらない） */
  K.store = {
    get(k, d) {
      try {
        const v = localStorage.getItem(ns + k)
        return v == null ? d : JSON.parse(v)
      } catch {
        return d
      }
    },
    set(k, v) {
      try {
        localStorage.setItem(ns + k, JSON.stringify(v))
      } catch {
        /* 保存できなくても続ける */
      }
    },
  }

  K.sleep = (ms) => new Promise((r) => setTimeout(r, ms))
  K.rand = (n) => Math.floor(Math.random() * n)
  K.shuffle = (a) => {
    for (let i = a.length - 1; i > 0; i--) {
      const j = K.rand(i + 1)
      ;[a[i], a[j]] = [a[j], a[i]]
    }
    return a
  }
  /** 考える処理の前に、画面を一度描かせる */
  K.frame = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)))

  let open = null
  /**
   * ダイアログ。buttons: [{label, value, primary}]。閉じたときの値を返す
   * body: 文字列（HTML）か要素
   */
  /** 棚に戻る。Hamattaの遊ぶ画面の中なら、外の画面に知らせて閉じてもらう */
  K.embedded = window.parent !== window
  K.exit = () => {
    if (K.embedded) window.parent.postMessage({ type: 'asobidana:exit' }, location.origin === 'null' ? '*' : location.origin)
    else location.href = '../../'
  }

  K.dialog = ({ title, body, big, buttons = [{ label: 'とじる', value: null, primary: true }], dismiss = true, end = false, hero = null, mood = null }) =>
    new Promise((resolve) => {
      if (open) open.close(undefined)
      const card = K.h('div', { class: 'card', role: 'dialog', 'aria-modal': 'true', 'aria-label': title })
      if (hero) {
        const img = K.h('img', { src: hero, alt: '', onerror: () => img.parentNode?.remove() })
        card.append(K.h('div', { class: 'hero', 'aria-hidden': 'true' }, img))
      }
      const m = mood || (end ? moodOf(title, body) : null)
      if (m) card.classList.add('m-' + m)
      if (title) card.append(K.h('h2', {}, title))
      if (big != null) card.append(K.h('div', { class: 'big' }, big))
      if (typeof body === 'string') card.append(K.h('div', { html: body }))
      else if (body) card.append(body)
      const btns = K.h('div', { class: 'btns' })
      const wrap = K.h('div', { class: 'dlg' }, card)
      const close = (v) => {
        wrap.remove()
        document.removeEventListener('keydown', onKey)
        open = null
        resolve(v)
      }
      const onKey = (e) => {
        if (e.key === 'Escape' && dismiss) close(null)
      }
      for (const b of buttons) btns.append(K.h('button', { class: `b${b.primary ? ' p' : ''}`, type: 'button', onclick: () => close(b.value) }, b.label))
      // ゲームが終わったときは、すぐ棚に戻れるように
      if (end) btns.append(K.h('button', { class: 'b exit', type: 'button', onclick: () => { close(null); K.exit() } }, '棚へ戻る'))
      card.append(btns)
      if (dismiss) wrap.addEventListener('click', (e) => e.target === wrap && close(null))
      document.addEventListener('keydown', onKey)
      document.body.append(wrap)
      open = { close }
      // ダイアログ自体に焦点を移す（キーボードでは Tab でボタンへ）
      card.setAttribute('tabindex', '-1')
      card.focus({ preventScroll: true })
      if (m) {
        K.sfx(m === 'win' || m === 'best' ? 'win' : m === 'lose' ? 'lose' : m === 'draw' ? 'draw' : 'note')
        if (m === 'win' || m === 'best') confetti()
      }
    })

  /**
   * 始める前の設定。fields: [{key, label, choices: [[値, 表示]], def}]
   * 前回の選択を覚えておく。選んだ値のオブジェクトを返す（やめたら null）
   */
  K.setup = async ({ title = '新しく始める', fields, start = '始める', note, resume = false }) => {
    const saved = K.store.get('setup', {})
    const val = {}
    const body = K.h('div')
    if (note) body.append(K.h('p', {}, note))
    for (const f of fields) {
      const ok = f.choices.some(([v]) => v === saved[f.key])
      val[f.key] = ok ? saved[f.key] : f.def ?? f.choices[0][0]
      const seg = K.h('div', { class: 'seg', role: 'group', 'aria-label': f.label })
      const draw = () => {
        for (const b of seg.children) b.setAttribute('aria-pressed', String(b.dataset.v === String(val[f.key])))
        for (const g of fields) if (g.when) body.querySelector(`[data-f="${g.key}"]`).style.display = g.when(val) ? '' : 'none'
      }
      for (const [v, l] of f.choices)
        seg.append(K.h('button', { type: 'button', 'data-v': String(v), onclick: () => ((val[f.key] = v), draw()) }, l))
      body.append(K.h('div', { class: 'fld', 'data-f': f.key }, K.h('span', {}, f.label), seg))
      queueMicrotask(draw)
    }
    if (resume) body.prepend(K.h('p', { class: 'resume-note' }, '前に遊んだ続きがあります。'))
    const buttons = resume
      ? [{ label: 'つづきから', value: 'resume', primary: true }, { label: '新しく始める', value: true }, { label: 'やめる', value: null }]
      : [{ label: start, value: true, primary: true }, { label: 'やめる', value: null }]
    const r = await K.dialog({ title, body, hero: 'cover.jpg', buttons })
    if (r === 'resume') {
      K.sfx('start')
      return { resume: true }
    }
    if (!r) return null
    K.sfx('start')
    K.store.set('setup', val)
    return val
  }

  /** 遊び方。下に効果音のオン・オフ */
  K.help = (title, html) => {
    const body = K.h('div', { html })
    const seg = K.h('div', { class: 'seg', role: 'group', 'aria-label': '効果音' })
    const draw = () => {
      for (const b of seg.children) b.setAttribute('aria-pressed', String((b.dataset.v === 'on') === soundOn()))
    }
    for (const [v, l] of [['on', 'オン'], ['off', 'オフ']])
      seg.append(K.h('button', { type: 'button', 'data-v': v, onclick: () => (K.setSound(v === 'on'), draw(), K.sfx('ui')) }, l))
    draw()
    body.append(K.h('div', { class: 'sound' }, K.h('span', {}, '効果音'), seg))
    return K.dialog({ title, body })
  }

  let tt = 0
  K.toast = (msg, ms = 1600) => {
    document.querySelectorAll('.toast').forEach((t) => t.remove())
    const t = K.h('div', { class: 'toast', role: 'status' }, msg)
    document.body.append(t)
    K.sfx('note')
    clearTimeout(tt)
    tt = setTimeout(() => t.remove(), ms)
  }

  /** 記録（いちばん良い値）を残す。better(a,b) が true なら a のほうが良い */
  K.best = (key, v, better = (a, b) => a > b) => {
    const cur = K.store.get('best:' + key, null)
    if (cur == null || better(v, cur)) {
      K.store.set('best:' + key, v)
      return { best: v, isNew: true, prev: cur }
    }
    return { best: cur, isNew: false, prev: cur }
  }
  K.getBest = (key) => K.store.get('best:' + key, null)

  /** 秒を m:ss に */
  K.clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

  /** スワイプの向き（指・マウス・矢印キー）を受け取る */
  K.swipe = (el, cb) => {
    let x0 = 0, y0 = 0, on = false
    el.addEventListener('pointerdown', (e) => ((on = true), (x0 = e.clientX), (y0 = e.clientY)))
    el.addEventListener('pointerup', (e) => {
      if (!on) return
      on = false
      const dx = e.clientX - x0, dy = e.clientY - y0
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return
      cb(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up')
    })
    el.addEventListener('pointercancel', () => (on = false))
    addEventListener('keydown', (e) => {
      const m = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', a: 'left', d: 'right', w: 'up', s: 'down' }[e.key]
      if (m) {
        e.preventDefault()
        cb(m)
      }
    })
  }

  // 対戦ゲームでよく使う設定
  K.VS = [
    { key: 'mode', label: 'あいて', choices: [['cpu', 'コンピュータ'], ['two', 'ふたりで']], def: 'cpu' },
    { key: 'level', label: 'つよさ', choices: [[1, 'やさしい'], [2, 'ふつう'], [3, 'つよい']], def: 2, when: (v) => v.mode === 'cpu' },
    { key: 'side', label: 'あなたは', choices: [['first', '先手'], ['second', '後手'], ['random', 'おまかせ']], def: 'first', when: (v) => v.mode === 'cpu' },
  ]
  /** side の設定から、あなたが先手か（おまかせなら乱数） */
  K.youFirst = (s) => (s.side === 'random' ? Math.random() < 0.5 : s.side !== 'second')

  window.K = K
})()
