// sitemap.xml と robots.txt の Sitemap 行を生成する。
//   node scripts/gen_sitemap.mjs
//
// 公開URL（state/pipeline.json の site.published_url）が確定して初めて動く。
// sitemap は絶対URLを要求するため、URLが無い状態では正しく作れない。
//
// ⚠ base は必ずスキーム付きの絶対URLにすること（2026-08-07 のドライランでバグ検出）
// pipeline.site.custom_domain は "keisanshitsu.com" のような**スキーム無しの裸のドメイン**。
// これをそのまま連結すると <loc>keisanshitsu.com/</loc> という不正な sitemap と、
// スキーム欠落の Sitemap 行を持つ robots.txt が生成される。どちらも無効で、
// しかも見た目は正常なので気づきにくい。normalizeBase() で必ず正規化する。
//
// robots.txt は **ホストのルートにあるものしか読まれない**。
// 独自ドメイン（サイトのルート = ドメインのルート）なら docs/robots.txt が有効になる。
// プロジェクトサイト配信のままだと無視されるので、その場合は警告を出す。

import { readdirSync, readFileSync, writeFileSync, statSync, existsSync } from "node:fs";
import { join, dirname, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const SITE = join(ROOT, "docs");   // GitHub Pages の配信元（main ブランチの /docs）

const pipeline = JSON.parse(readFileSync(join(ROOT, "state", "pipeline.json"), "utf8"));

/** 裸のドメインでもURLでも受け取り、必ず "https://host[/path]" の形（末尾スラッシュ無し）にする */
function normalizeBase(value) {
  const v = (value ?? "").trim();
  if (!v) return "";
  const withScheme = /^https?:\/\//i.test(v) ? v : `https://${v}`;
  try {
    const u = new URL(withScheme);
    if (u.protocol !== "https:" && u.protocol !== "http:") return "";
    return (u.origin + u.pathname).replace(/\/+$/, "");
  } catch {
    return "";
  }
}

const base = normalizeBase(pipeline.site?.custom_domain) ||
             normalizeBase(pipeline.site?.published_url);

if (!base) {
  console.log("公開URLが未設定。公開経路の接続（SETUP_HUMAN STEP 1）が先。");
  process.exit(0);
}

const walk = (dir, acc = []) => {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, acc);
    else if (name.endsWith(".html")) acc.push(p);
  }
  return acc;
};

const pages = walk(SITE)
  .filter((p) => !/name=["']robots["'][^>]*noindex/i.test(readFileSync(p, "utf8")))
  .map((p) => {
    const rel = relative(SITE, p).replaceAll("\\", "/");
    const loc = rel === "index.html" ? "/" : "/" + rel.replace(/\/index\.html$/, "/");
    const lastmod = statSync(p).mtime.toISOString().slice(0, 10);
    const title = (readFileSync(p, "utf8").match(/<title>([^<]*)<\/title>/) || [])[1] ?? loc;
    return { loc: `${base}${loc}`, lastmod, title };
  });
const urls = pages.map((u) => `  <url><loc>${u.loc}</loc><lastmod>${u.lastmod}</lastmod></url>`);

writeFileSync(join(SITE, "sitemap.xml"),
  `<?xml version="1.0" encoding="UTF-8"?>\n` +
  `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>\n`,
  "utf8");

writeFileSync(join(SITE, "robots.txt"),
  `User-agent: *\nAllow: /\n\nSitemap: ${base}/sitemap.xml\n`, "utf8");

console.log(`sitemap.xml を生成: ${urls.length} URL (${base}/)`);

// feed.xml（Atom 1.0）。sitemap と同じ一覧から作り、出典を1つに保つ。
// なぜ（2026-12-20 週次）: Google の sitemap の文書は「Atom や RSS を使うなら、WebSub で
// Google を含む検索エンジンに変更を通知できる」と書く。sitemap 送信（人間の作業）を待たずに
// Google の側へ通知できる、人間の作業ゼロの経路はこれしか見つかっていない。
//   一次情報: https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap
// rel="hub" は Google の運営するハブ。通知は scripts/ping_websub.mjs --publish で送る。
// ⚠ ハブが受け取ることは、Google 検索が購読・索引することの証明ではない。
const esc = (s) => s.replace(/&(?!(?:amp|lt|gt|quot|#\d+);)/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const newest = pages.map((u) => u.lastmod).sort().at(-1);
const entries = [...pages]
  .sort((a, b) => b.lastmod.localeCompare(a.lastmod) || a.loc.localeCompare(b.loc))
  .map((u) =>
    `  <entry>\n    <title>${esc(u.title)}</title>\n    <link href="${u.loc}"/>\n` +
    `    <id>${u.loc}</id>\n    <updated>${u.lastmod}T00:00:00Z</updated>\n  </entry>`);
writeFileSync(join(SITE, "feed.xml"),
  `<?xml version="1.0" encoding="UTF-8"?>\n` +
  `<feed xmlns="http://www.w3.org/2005/Atom" xml:lang="ja">\n` +
  `  <title>くらしの計算室</title>\n  <id>${base}/feed.xml</id>\n  <updated>${newest}T00:00:00Z</updated>\n` +
  `  <author><name>くらしの計算室</name></author>\n` +
  `  <link rel="self" href="${base}/feed.xml"/>\n` +
  `  <link rel="hub" href="https://pubsubhubbub.appspot.com/"/>\n` +
  `  <link rel="alternate" type="text/html" href="${base}/"/>\n` +
  `${entries.join("\n")}\n</feed>\n`, "utf8");
console.log(`feed.xml を生成: ${entries.length} 件`);

// サイトのルートがドメインのルートと一致しない配信（プロジェクトサイト等）では
// docs/robots.txt はクローラに読まれない。その場合だけ手動送信を促す。
if (new URL(base).pathname !== "/")
  console.log("注意: サブディレクトリ配信のため docs/robots.txt はクローラに読まれない。"
    + `sitemap は Search Console から直接送信すること → ${base}/sitemap.xml`);
