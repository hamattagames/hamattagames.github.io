// 公開中の作品ごとに games/<ID>.html を作る。XやLINEにリンクを貼ったときに、その作品の表紙と名前が出るようにするため。
// 中身は index.html と同じで、頭の説明だけが作品ごとに違う（人が開けば、いつもの作品のページになる）。
// 使い方: node share-pages.mjs サイトのフォルダ [games.json]
//   games.json がないときは、Supabase から公開中の作品を読む（SUPABASE_URL と SUPABASE_KEY。どちらもサイトで公開している値）
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const SITE = 'https://hamattagames.github.io'
const [dir, file] = process.argv.slice(2)
if (!dir) throw new Error('サイトのフォルダを指定してください')
const SB = process.env.SUPABASE_URL ?? 'https://ktrlvzkutujrnarzrjqc.supabase.co'

async function load() {
  if (file) return JSON.parse(readFileSync(file, 'utf8'))
  const r = await fetch(`${SB}/rest/v1/game_cards?select=id,title,summary,genre,cover_path,age_rating&status=eq.published&order=id`, {
    headers: { apikey: process.env.SUPABASE_KEY ?? '' },
  })
  if (!r.ok) throw new Error(`作品を読めませんでした（${r.status}）`)
  return r.json()
}

const esc = (s) => String(s).replace(/\s+/g, ' ').trim().replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
const cover = (g) => {
  if (!g.cover_path || g.age_rating >= 18) return `${SITE}/ogp.png`
  if (g.cover_path.startsWith('/g/')) return SITE + g.cover_path
  return `${SB}/storage/v1/object/public/covers/${g.cover_path.split('/').map(encodeURIComponent).join('/')}`
}

const base = readFileSync(join(dir, 'index.html'), 'utf8')
function page(g) {
  const url = `${SITE}/games/${g.id}`
  const lead = (g.summary || g.genre || '').trim()
  const text = `${lead}${lead && !/[。！？!?]$/.test(lead) ? '。' : ''}ブラウザで無料で遊べます。`
  let html = base
  // 決めた場所が見つからなければ止める（index.html の形が変わったのに、気づかず古い説明を配らないため）
  const put = (re, to) => {
    if (!re.test(html)) throw new Error(`index.html に ${re} がありません`)
    html = html.replace(re, () => to)
  }
  put(/<title>[^<]*<\/title>/, `<title>${esc(g.title)} - Hamatta</title>\n    <link rel="canonical" href="${url}" />`)
  put(/<meta name="description" content="[^"]*" \/>/, `<meta name="description" content="${esc(text)}" />`)
  put(/<meta property="og:title" content="[^"]*" \/>/, `<meta property="og:title" content="${esc(g.title)}" />`)
  put(/<meta property="og:description" content="[^"]*" \/>/, `<meta property="og:description" content="${esc(text)}" />`)
  put(/<meta property="og:url" content="[^"]*" \/>/, `<meta property="og:url" content="${url}" />`)
  put(/<meta property="og:image" content="[^"]*" \/>/, `<meta property="og:image" content="${esc(cover(g))}" />`)
  return html
}

const games = (await load()).filter((g) => /^[0-9a-f-]{36}$/.test(g.id) && g.title)
if (!games.length) throw new Error('公開中の作品が1本もありません。何も変えずに止めます')
const out = join(dir, 'games')
mkdirSync(out, { recursive: true })
const keep = new Set(games.map((g) => `${g.id}.html`))
for (const f of readdirSync(out)) if (f.endsWith('.html') && !keep.has(f)) rmSync(join(out, f))
for (const g of games) writeFileSync(join(out, `${g.id}.html`), page(g))
console.log(`${games.length}本のページを作りました`)
