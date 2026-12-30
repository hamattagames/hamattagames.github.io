/* 将棋のルールとコンピュータ。画面とは別にして、検算（perft）できるようにしている
 * 盤: 81マス、i = 段(0=一段目, 上) * 9 + 列(0=9筋, 左)。先手は下から上へ進む
 * 駒: 正の数=先手、負の数=後手。1歩 2香 3桂 4銀 5金 6角 7飛 8玉 9と 10成香 11成桂 12成銀 13馬 14龍
 * 持ち駒: hand[0]=先手、hand[1]=後手。添字は1〜7
 */
;(() => {
  const FU = 1, KY = 2, KE = 3, GI = 4, KI = 5, KA = 6, HI = 7, OU = 8
  const PROMO = { 1: 9, 2: 10, 3: 11, 4: 12, 6: 13, 7: 14 }
  const BASE = { 9: 1, 10: 2, 11: 3, 12: 4, 13: 6, 14: 7 }
  const GOLD = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, 0]]
  const KING = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]]
  // 先手から見た1マスの動き
  const STEP = {
    1: [[-1, 0]], 3: [[-2, -1], [-2, 1]], 4: [[-1, -1], [-1, 0], [-1, 1], [1, -1], [1, 1]], 5: GOLD, 8: KING,
    9: GOLD, 10: GOLD, 11: GOLD, 12: GOLD, 13: [[-1, 0], [0, -1], [0, 1], [1, 0]], 14: [[-1, -1], [-1, 1], [1, -1], [1, 1]],
  }
  const DIAG = [[-1, -1], [-1, 1], [1, -1], [1, 1]], ORTH = [[-1, 0], [1, 0], [0, -1], [0, 1]]
  const SLIDE = { 2: [[-1, 0]], 6: DIAG, 13: DIAG, 7: ORTH, 14: ORTH }
  const VAL = [0, 90, 315, 405, 495, 540, 855, 990, 0, 540, 540, 540, 540, 945, 1395]
  const HANDV = [0, 100, 350, 450, 550, 600, 950, 1100]
  const sideOf = (p) => (p > 0 ? 0 : 1) // 0=先手
  const typeOf = (p) => (p > 0 ? p : -p)

  function initial() {
    const b = new Array(81).fill(0)
    const back = [KY, KE, GI, KI, OU, KI, GI, KE, KY]
    for (let c = 0; c < 9; c++) {
      b[c] = -back[c]
      b[72 + c] = back[c]
      b[18 + c] = -FU
      b[54 + c] = FU
    }
    b[10] = -HI; b[16] = -KA // 後手: 飛は8筋（左から2列目…後手から見て右）
    b[64] = KA; b[70] = HI // 先手: 角は8筋、飛は2筋
    return { b, hand: [new Array(8).fill(0), new Array(8).fill(0)], turn: 0, ply: 0 }
  }
  const clone = (P) => ({ b: P.b.slice(), hand: [P.hand[0].slice(), P.hand[1].slice()], turn: P.turn, ply: P.ply })

  /** s のマスに、side 側の駒が利いているか */
  function attacked(P, s, side) {
    const b = P.b, r0 = (s / 9) | 0, c0 = s % 9
    const sg = side === 0 ? 1 : -1 // side の駒の符号
    const fwd = side === 0 ? 1 : -1 // side の駒から見た向きに直す
    for (const [dr, dc] of KING) {
      // 1マス先
      let r = r0 + dr, c = c0 + dc, dist = 1
      while (r >= 0 && r < 9 && c >= 0 && c < 9) {
        const p = b[r * 9 + c]
        if (p) {
          if (p * sg > 0) {
            const t = typeOf(p)
            // その駒から s への動き（その駒から見た向き）
            const mr = -dr * fwd, mc = -dc
            if (dist === 1 && STEP[t] && STEP[t].some(([a, bb]) => a === mr && bb === mc)) return true
            if (SLIDE[t] && SLIDE[t].some(([a, bb]) => a === mr && bb === mc)) return true
          }
          break
        }
        r += dr; c += dc; dist++
      }
    }
    // 桂馬
    for (const dc of [-1, 1]) {
      const r = r0 + 2 * fwd, c = c0 + dc
      if (r >= 0 && r < 9 && c >= 0 && c < 9 && b[r * 9 + c] === KE * sg) return true
    }
    return false
  }
  const kingSq = (P, side) => P.b.indexOf(side === 0 ? OU : -OU)
  const inCheck = (P, side = P.turn) => { const k = kingSq(P, side); return k >= 0 && attacked(P, k, 1 - side) }

  const inZone = (r, side) => (side === 0 ? r <= 2 : r >= 6)
  const mustPromote = (t, r, side) => {
    const rr = side === 0 ? r : 8 - r
    return ((t === FU || t === KY) && rr === 0) || (t === KE && rr <= 1)
  }

  function pseudo(P, capsOnly = false) {
    const b = P.b, us = P.turn, sg = us === 0 ? 1 : -1, fwd = us === 0 ? 1 : -1, out = []
    for (let s = 0; s < 81; s++) {
      const p = b[s]
      if (!p || p * sg < 0) continue
      const t = typeOf(p), r0 = (s / 9) | 0, c0 = s % 9
      const push = (to, r) => {
        const cap = b[to]
        if (capsOnly && !cap) return
        const can = PROMO[t] && (inZone(r0, us) || inZone(r, us))
        if (can) out.push({ from: s, to, cap, promo: true, piece: p })
        if (!can || !mustPromote(t, r, us)) out.push({ from: s, to, cap, promo: false, piece: p })
      }
      if (STEP[t]) for (const [dr, dc] of STEP[t]) {
        const r = r0 + dr * fwd, c = c0 + dc
        if (r < 0 || r > 8 || c < 0 || c > 8) continue
        const q = b[r * 9 + c]
        if (q * sg > 0) continue
        push(r * 9 + c, r)
      }
      if (SLIDE[t]) for (const [dr, dc] of SLIDE[t]) {
        let r = r0 + dr * fwd, c = c0 + dc
        while (r >= 0 && r < 9 && c >= 0 && c < 9) {
          const q = b[r * 9 + c]
          if (q * sg > 0) break
          push(r * 9 + c, r)
          if (q) break
          r += dr * fwd; c += dc
        }
      }
    }
    if (capsOnly) return out
    // 打つ手
    const h = P.hand[us]
    const fuCols = new Array(9).fill(false)
    for (let s = 0; s < 81; s++) if (b[s] === FU * sg) fuCols[s % 9] = true
    for (let t = 1; t <= 7; t++) {
      if (!h[t]) continue
      for (let s = 0; s < 81; s++) {
        if (b[s]) continue
        const r = (s / 9) | 0
        if (mustPromote(t, r, us)) continue
        if (t === FU && fuCols[s % 9]) continue // 二歩
        out.push({ from: -1, to: s, drop: t, cap: 0, promo: false, piece: t * sg })
      }
    }
    return out
  }

  function make(P, m) {
    const us = P.turn, sg = us === 0 ? 1 : -1
    if (m.drop) {
      P.hand[us][m.drop]--
      P.b[m.to] = m.drop * sg
    } else {
      if (m.cap) { const t = typeOf(m.cap); P.hand[us][BASE[t] || t]++ }
      P.b[m.to] = m.promo ? PROMO[typeOf(m.piece)] * sg : m.piece
      P.b[m.from] = 0
    }
    P.turn = 1 - us
    P.ply++
  }
  function unmake(P, m) {
    P.turn = 1 - P.turn
    P.ply--
    const us = P.turn
    if (m.drop) {
      P.hand[us][m.drop]++
      P.b[m.to] = 0
    } else {
      P.b[m.from] = m.piece
      P.b[m.to] = m.cap
      if (m.cap) { const t = typeOf(m.cap); P.hand[us][BASE[t] || t]-- }
    }
  }
  function legal(P, capsOnly = false, checkUchifu = true) {
    const us = P.turn, out = []
    for (const m of pseudo(P, capsOnly)) {
      make(P, m)
      const ok = !attacked(P, kingSq(P, us), 1 - us)
      // 打ち歩詰め（歩を打って詰ませるのは反則）
      let bad = false
      if (ok && checkUchifu && m.drop === FU && inCheck(P, P.turn)) bad = !legal(P, false, false).length
      unmake(P, m)
      if (ok && !bad) out.push(m)
    }
    return out
  }
  function perft(P, d) {
    if (d === 0) return 1
    let n = 0
    for (const m of legal(P)) { make(P, m); n += perft(P, d - 1); unmake(P, m) }
    return n
  }

  // ── 評価と探索 ──
  function evaluate(P) {
    let s = 0
    const b = P.b
    for (let i = 0; i < 81; i++) {
      const p = b[i]
      if (!p) continue
      const t = typeOf(p), w = p > 0 ? 1 : -1
      let v = VAL[t]
      const r = (i / 9) | 0, adv = p > 0 ? 8 - r : r
      if (t === FU) v += adv * 3
      if (t === GI || t === KI) v += adv <= 2 ? 10 : 0
      s += w * v
    }
    for (let t = 1; t <= 7; t++) s += (P.hand[0][t] - P.hand[1][t]) * HANDV[t]
    // 玉のまわりの守り
    for (const side of [0, 1]) {
      const k = kingSq(P, side)
      if (k < 0) continue
      const r0 = (k / 9) | 0, c0 = k % 9, sg = side === 0 ? 1 : -1
      let g = 0
      for (const [dr, dc] of KING) {
        const r = r0 + dr, c = c0 + dc
        if (r < 0 || r > 8 || c < 0 || c > 8) continue
        const q = b[r * 9 + c] * sg
        if (q === KI || q === GI) g += 18
        if (attacked(P, r * 9 + c, 1 - side)) g -= 12
      }
      s += sg * g
    }
    return P.turn === 0 ? s : -s
  }
  const score = (m) => (m.cap ? 10 * VAL[typeOf(m.cap)] - VAL[typeOf(m.piece)] + 2000 : 0) + (m.promo ? 600 : 0) + (m.drop ? -50 : 0)
  const order = (ms) => ms.sort((a, b) => score(b) - score(a))
  const MATE = 100000
  function searcher(deadline) {
    let nodes = 0, stop = false
    const timeUp = () => (++nodes & 511) === 0 && performance.now() > deadline
    function qs(P, a, beta, d) {
      const sp = evaluate(P)
      if (sp >= beta || d >= 4) return sp
      if (sp > a) a = sp
      for (const m of order(legal(P, true))) {
        make(P, m)
        const v = -qs(P, -beta, -a, d + 1)
        unmake(P, m)
        if (v >= beta) return v
        if (v > a) a = v
      }
      return a
    }
    function ab(P, d, a, beta, ply) {
      if (stop || timeUp()) { stop = true; return 0 }
      if (d <= 0) return qs(P, a, beta, 0)
      const ms = legal(P)
      if (!ms.length) return -MATE + ply
      order(ms)
      for (const m of ms) {
        make(P, m)
        const v = -ab(P, d - 1, -beta, -a, ply + 1)
        unmake(P, m)
        if (v >= beta) return v
        if (v > a) a = v
      }
      return a
    }
    return { ab, stopped: () => stop }
  }
  function bestMove(P, level) {
    const ms = order(legal(P))
    if (!ms.length) return null
    const maxD = level === 1 ? 1 : level === 2 ? 2 : 4
    const deadline = performance.now() + (level === 3 ? 2500 : 1500)
    const noise = level === 1 ? 120 : level === 2 ? 15 : 0
    let best = ms[0]
    for (let d = 1; d <= maxD; d++) {
      const S = searcher(deadline)
      let bv = -Infinity, bm = null
      ms.sort((a, b) => (b === best) - (a === best))
      for (const m of ms) {
        make(P, m)
        const v = -S.ab(P, d - 1, -Infinity, -(bv - noise), 1) + Math.random() * noise
        unmake(P, m)
        if (S.stopped()) break
        if (v > bv) { bv = v; bm = m }
      }
      if (S.stopped()) break
      best = bm
      if (bv > MATE - 100) break
    }
    return best
  }
  const key = (P) => P.b.join(',') + '|' + P.hand[0].join('') + P.hand[1].join('') + P.turn

  window.Shogi = { initial, clone, legal, make, unmake, inCheck, kingSq, perft, bestMove, key, typeOf, sideOf, PROMO, BASE, FU, OU }
})()
