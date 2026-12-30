/* チェスのルールとコンピュータ。画面とは別にして、検算（perft）できるようにしている */
;(() => {
  const PV = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 }
  // 駒の位置の点（白から見た向き。黒は上下を反転して使う）
  const PST = {
    p: [0,0,0,0,0,0,0,0, 50,50,50,50,50,50,50,50, 10,10,20,30,30,20,10,10, 5,5,10,25,25,10,5,5, 0,0,0,20,20,0,0,0, 5,-5,-10,0,0,-10,-5,5, 5,10,10,-20,-20,10,10,5, 0,0,0,0,0,0,0,0],
    n: [-50,-40,-30,-30,-30,-30,-40,-50, -40,-20,0,0,0,0,-20,-40, -30,0,10,15,15,10,0,-30, -30,5,15,20,20,15,5,-30, -30,0,15,20,20,15,0,-30, -30,5,10,15,15,10,5,-30, -40,-20,0,5,5,0,-20,-40, -50,-40,-30,-30,-30,-30,-40,-50],
    b: [-20,-10,-10,-10,-10,-10,-10,-20, -10,0,0,0,0,0,0,-10, -10,0,5,10,10,5,0,-10, -10,5,5,10,10,5,5,-10, -10,0,10,10,10,10,0,-10, -10,10,10,10,10,10,10,-10, -10,5,0,0,0,0,5,-10, -20,-10,-10,-10,-10,-10,-10,-20],
    r: [0,0,0,0,0,0,0,0, 5,10,10,10,10,10,10,5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, 0,0,0,5,5,0,0,0],
    q: [-20,-10,-10,-5,-5,-10,-10,-20, -10,0,0,0,0,0,0,-10, -10,0,5,5,5,5,0,-10, -5,0,5,5,5,5,0,-5, 0,0,5,5,5,5,0,-5, -10,5,5,5,5,5,0,-10, -10,0,5,0,0,0,0,-10, -20,-10,-10,-5,-5,-10,-10,-20],
    k: [-30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -20,-30,-30,-40,-40,-30,-30,-20, -10,-20,-20,-20,-20,-20,-20,-10, 20,20,0,0,0,0,20,20, 20,30,10,0,0,10,30,20],
    ke: [-50,-40,-30,-20,-20,-30,-40,-50, -30,-20,-10,0,0,-10,-20,-30, -30,-10,20,30,30,20,-10,-30, -30,-10,30,40,40,30,-10,-30, -30,-10,30,40,40,30,-10,-30, -30,-10,20,30,30,20,-10,-30, -30,-30,0,0,0,0,-30,-30, -50,-30,-30,-30,-30,-30,-30,-50],
  }
  const KN = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]]
  const KG = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]]
  const DG = [[-1, -1], [-1, 1], [1, -1], [1, 1]]
  const OR = [[-1, 0], [1, 0], [0, -1], [0, 1]]
  const colorOf = (p) => (p ? (p < 'a' ? 'w' : 'b') : null)
  const lower = (p) => p.toLowerCase()
  const other = (c) => (c === 'w' ? 'b' : 'w')

  // 局面: b[64]（0=a8 … 63=h1、大文字=白）、turn、cast（1=白O-O 2=白O-O-O 4=黒O-O 8=黒O-O-O）、ep、half、full
  function fromFEN(fen) {
    const [rows, turn, cs, ep, half, full] = fen.split(' ')
    const b = []
    for (const ch of rows.replaceAll('/', '')) if (/\d/.test(ch)) for (let i = 0; i < +ch; i++) b.push(''); else b.push(ch)
    let cast = 0
    if (cs.includes('K')) cast |= 1
    if (cs.includes('Q')) cast |= 2
    if (cs.includes('k')) cast |= 4
    if (cs.includes('q')) cast |= 8
    const sq = (s) => (8 - +s[1]) * 8 + 'abcdefgh'.indexOf(s[0])
    return { b, turn, cast, ep: ep === '-' ? -1 : sq(ep), half: +half || 0, full: +full || 1 }
  }
  const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

  function attacked(P, s, by) {
    const b = P.b, r0 = s >> 3, c0 = s & 7
    // ポーン
    const pr = by === 'w' ? r0 + 1 : r0 - 1, pawn = by === 'w' ? 'P' : 'p'
    if (pr >= 0 && pr < 8) {
      if (c0 > 0 && b[pr * 8 + c0 - 1] === pawn) return true
      if (c0 < 7 && b[pr * 8 + c0 + 1] === pawn) return true
    }
    const N = by === 'w' ? 'N' : 'n', K = by === 'w' ? 'K' : 'k', Bq = by === 'w' ? 'BQ' : 'bq', Rq = by === 'w' ? 'RQ' : 'rq'
    for (const [dr, dc] of KN) { const r = r0 + dr, c = c0 + dc; if (r >= 0 && r < 8 && c >= 0 && c < 8 && b[r * 8 + c] === N) return true }
    for (const [dr, dc] of KG) { const r = r0 + dr, c = c0 + dc; if (r >= 0 && r < 8 && c >= 0 && c < 8 && b[r * 8 + c] === K) return true }
    for (const [dr, dc] of DG) {
      let r = r0 + dr, c = c0 + dc
      while (r >= 0 && r < 8 && c >= 0 && c < 8) { const p = b[r * 8 + c]; if (p) { if (Bq.includes(p)) return true; break } r += dr; c += dc }
    }
    for (const [dr, dc] of OR) {
      let r = r0 + dr, c = c0 + dc
      while (r >= 0 && r < 8 && c >= 0 && c < 8) { const p = b[r * 8 + c]; if (p) { if (Rq.includes(p)) return true; break } r += dr; c += dc }
    }
    return false
  }
  const kingSq = (P, c) => P.b.indexOf(c === 'w' ? 'K' : 'k')
  const inCheck = (P, c = P.turn) => attacked(P, kingSq(P, c), other(c))

  function pseudo(P, capsOnly = false) {
    const out = [], b = P.b, us = P.turn, them = other(us)
    const add = (from, to, extra) => out.push({ from, to, piece: b[from], cap: b[to], ...extra })
    for (let s = 0; s < 64; s++) {
      const p = b[s]
      if (!p || colorOf(p) !== us) continue
      const t = lower(p), r0 = s >> 3, c0 = s & 7
      if (t === 'p') {
        const dir = us === 'w' ? -1 : 1, start = us === 'w' ? 6 : 1, last = us === 'w' ? 0 : 7
        const r = r0 + dir
        if (r < 0 || r > 7) continue
        const promo = r === last
        const push = (to, extra = {}) => {
          if (promo) for (const q of 'qrbn') add(s, to, { ...extra, promo: q })
          else add(s, to, extra)
        }
        if (!b[r * 8 + c0] && (!capsOnly || promo)) {
          push(r * 8 + c0)
          if (r0 === start && !b[(r + dir) * 8 + c0] && !capsOnly) add(s, (r + dir) * 8 + c0, { dbl: true })
        }
        for (const dc of [-1, 1]) {
          const c = c0 + dc
          if (c < 0 || c > 7) continue
          const to = r * 8 + c
          if (b[to] && colorOf(b[to]) === them) push(to)
          else if (to === P.ep) add(s, to, { epc: true, cap: us === 'w' ? 'p' : 'P' })
        }
      } else if (t === 'n' || t === 'k') {
        for (const [dr, dc] of t === 'n' ? KN : KG) {
          const r = r0 + dr, c = c0 + dc
          if (r < 0 || r > 7 || c < 0 || c > 7) continue
          const to = r * 8 + c
          if (!b[to] ? !capsOnly : colorOf(b[to]) === them) add(s, to)
        }
        if (t === 'k' && !capsOnly) {
          const base = us === 'w' ? 60 : 4, kb = us === 'w' ? 1 : 4, qb = us === 'w' ? 2 : 8, R = us === 'w' ? 'R' : 'r'
          if (s === base && !attacked(P, base, them)) {
            if (P.cast & kb && !b[base + 1] && !b[base + 2] && b[base + 3] === R && !attacked(P, base + 1, them) && !attacked(P, base + 2, them))
              add(s, base + 2, { castle: 'k' })
            if (P.cast & qb && !b[base - 1] && !b[base - 2] && !b[base - 3] && b[base - 4] === R && !attacked(P, base - 1, them) && !attacked(P, base - 2, them))
              add(s, base - 2, { castle: 'q' })
          }
        }
      } else {
        const dirs = t === 'b' ? DG : t === 'r' ? OR : [...DG, ...OR]
        for (const [dr, dc] of dirs) {
          let r = r0 + dr, c = c0 + dc
          while (r >= 0 && r < 8 && c >= 0 && c < 8) {
            const to = r * 8 + c
            if (!b[to]) { if (!capsOnly) add(s, to) }
            else { if (colorOf(b[to]) === them) add(s, to); break }
            r += dr; c += dc
          }
        }
      }
    }
    return out
  }

  const CORNER = { 63: 1, 56: 2, 7: 4, 0: 8 }
  function make(P, m) {
    const b = P.b, us = P.turn
    const u = { m, cast: P.cast, ep: P.ep, half: P.half }
    b[m.to] = m.promo ? (us === 'w' ? m.promo.toUpperCase() : m.promo) : m.piece
    b[m.from] = ''
    if (m.epc) b[m.to + (us === 'w' ? 8 : -8)] = ''
    if (m.castle === 'k') { b[m.to - 1] = b[m.to + 1]; b[m.to + 1] = '' }
    if (m.castle === 'q') { b[m.to + 1] = b[m.to - 2]; b[m.to - 2] = '' }
    if (lower(m.piece) === 'k') P.cast &= us === 'w' ? ~3 : ~12
    P.cast &= ~(CORNER[m.from] || 0) & ~(CORNER[m.to] || 0)
    P.ep = m.dbl ? (m.from + m.to) >> 1 : -1
    P.half = lower(m.piece) === 'p' || m.cap ? 0 : P.half + 1
    if (us === 'b') P.full++
    P.turn = other(us)
    return u
  }
  function unmake(P, u) {
    const m = u.m, b = P.b
    P.turn = other(P.turn)
    const us = P.turn
    if (us === 'b') P.full--
    b[m.from] = m.piece
    b[m.to] = m.epc ? '' : m.cap || ''
    if (m.epc) b[m.to + (us === 'w' ? 8 : -8)] = m.cap
    if (m.castle === 'k') { b[m.to + 1] = b[m.to - 1]; b[m.to - 1] = '' }
    if (m.castle === 'q') { b[m.to - 2] = b[m.to + 1]; b[m.to + 1] = '' }
    P.cast = u.cast; P.ep = u.ep; P.half = u.half
  }
  function legal(P, capsOnly = false) {
    const us = P.turn, out = []
    for (const m of pseudo(P, capsOnly)) {
      const u = make(P, m)
      if (!attacked(P, kingSq(P, us), P.turn)) out.push(m)
      unmake(P, u)
    }
    return out
  }
  function perft(P, d) {
    if (d === 0) return 1
    let n = 0
    for (const m of legal(P)) { const u = make(P, m); n += perft(P, d - 1); unmake(P, u) }
    return n
  }

  // ── 評価と探索 ──
  function evaluate(P) {
    let s = 0, mat = 0
    for (let i = 0; i < 64; i++) { const p = P.b[i]; if (p && lower(p) !== 'p' && lower(p) !== 'k') mat += PV[lower(p)] }
    const endgame = mat <= 2600
    for (let i = 0; i < 64; i++) {
      const p = P.b[i]
      if (!p) continue
      const t = lower(p), w = p < 'a'
      const tbl = t === 'k' && endgame ? PST.ke : PST[t]
      const v = PV[t] + tbl[w ? i : (7 - (i >> 3)) * 8 + (i & 7)]
      s += w ? v : -v
    }
    return P.turn === 'w' ? s : -s
  }
  const order = (ms) => ms.sort((a, b) => (b.promo ? 800 : 0) + (b.cap ? 10 * PV[lower(b.cap)] - PV[lower(b.piece)] : 0) - ((a.promo ? 800 : 0) + (a.cap ? 10 * PV[lower(a.cap)] - PV[lower(a.piece)] : 0)))
  const MATE = 100000
  function makeSearcher(deadline) {
    let nodes = 0
    const timeUp = () => (++nodes & 1023) === 0 && performance.now() > deadline
    let stop = false
    function qs(P, a, beta, ply) {
      const sp = evaluate(P)
      if (sp >= beta) return sp
      if (sp > a) a = sp
      if (ply > 6) return a
      for (const m of order(legal(P, true))) {
        const u = make(P, m)
        const v = -qs(P, -beta, -a, ply + 1)
        unmake(P, u)
        if (v >= beta) return v
        if (v > a) a = v
      }
      return a
    }
    function ab(P, d, a, beta, ply) {
      if (stop || timeUp()) { stop = true; return 0 }
      if (P.half >= 100) return 0
      const ms = legal(P)
      if (!ms.length) return inCheck(P) ? -MATE + ply : 0
      if (d <= 0) return qs(P, a, beta, 0)
      order(ms)
      for (const m of ms) {
        const u = make(P, m)
        const v = -ab(P, d - 1, -beta, -a, ply + 1)
        unmake(P, u)
        if (v >= beta) return v
        if (v > a) a = v
      }
      return a
    }
    return { ab, stopped: () => stop }
  }
  /** level 1: 1手先＋迷い、2: 2手先、3: 時間いっぱい（最大4手先） */
  function bestMove(P, level) {
    const ms = order(legal(P))
    if (!ms.length) return null
    const maxD = level === 1 ? 1 : level === 2 ? 2 : 4
    const budget = level === 3 ? 1400 : 1200
    const deadline = performance.now() + budget
    const noise = level === 1 ? 70 : level === 2 ? 12 : 0
    let best = ms[0]
    for (let d = 1; d <= maxD; d++) {
      const S = makeSearcher(deadline)
      let bv = -Infinity, bm = null
      // 前の深さで一番良かった手から調べる
      ms.sort((a, b) => (b === best) - (a === best))
      for (const m of ms) {
        const u = make(P, m)
        const v = -S.ab(P, d - 1, -Infinity, -(bv - noise), 1) + Math.random() * noise
        unmake(P, u)
        if (S.stopped()) break
        if (v > bv) { bv = v; bm = m }
      }
      if (S.stopped()) break
      best = bm
      if (bv > MATE - 100) break
    }
    return best
  }

  window.Chess = { fromFEN, START, legal, make, unmake, inCheck, attacked, perft, bestMove, colorOf, other, kingSq, evaluate }
})()
