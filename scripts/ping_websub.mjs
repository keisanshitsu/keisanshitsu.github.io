// WebSub のハブ（Google が運営する pubsubhubbub.appspot.com）へ feed.xml の更新を通知する。
//   node scripts/ping_websub.mjs --publish   通知を送り、ハブの topic-details を読む
//   node scripts/ping_websub.mjs --status    送らずに topic-details だけ読む
// 引数なし・未知の引数では何も送らない（2026-09-28 の IndexNow の事故: 既定を「送る」側に置かない）。
//
// なぜ（2026-12-20 週次）: Google の sitemap の文書は「Atom や RSS を使うなら、WebSub で
// Google を含む検索エンジンに変更を通知できる」と書く。Google への経路は 137日間0本で、
// 唯一の確実な入口（Search Console の sitemap 送信）は人間の作業が要る。
//   一次情報: https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap
//
// ⚠ 204 は「ハブが受け付けた」であって「Google 検索が購読した・索引した」ではない。
// topic-details の「最後に取得した時刻」は、Google のハブが当ホストの feed を実際に取りに来たかを示すだけ。
// Google 検索がこのフィードを購読しているかは、ここからは分からない。

import { readFileSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const HUB = "https://pubsubhubbub.appspot.com/";
const pipeline = JSON.parse(readFileSync(join(ROOT, "state", "pipeline.json"), "utf8"));
const base = String(pipeline.site?.published_url ?? "").replace(/\/+$/, "");
const feed = `${base}/feed.xml`;

const args = process.argv.slice(2);
const mode = args.length === 1 && ["--publish", "--status"].includes(args[0]) ? args[0] : null;
if (!mode || !base) {
  console.log("使い方: node scripts/ping_websub.mjs --publish | --status（何も送っていない）");
  process.exit(mode ? 1 : 0);
}

// fetch の後に process.exit を呼ぶと、Windows の Node が UV_HANDLE_CLOSING のアサーションで落ちる（12/20 実測）。
// fetch の後は exitCode を立てて関数から抜ける。
async function main() {
const live = await fetch(`${feed}?nc=${Date.now()}`);
const body = await live.text();
if (live.status !== 200 || !body.includes('rel="hub"')) {
  console.log(`feed が配信されていない（HTTP ${live.status}）。push と配信を先に確かめる。送っていない`);
  process.exitCode = 1;
  return;
}

const out = { feed, feed_http: live.status, hub: HUB };
if (mode === "--publish") {
  const r = await fetch(HUB, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ "hub.mode": "publish", "hub.url": feed }).toString(),
  });
  out.publish_http = r.status;
  out.publish_meaning = r.status === 204 ? "ハブが受け付けた（索引ではない）" : `想定外の応答: ${(await r.text()).slice(0, 200)}`;
}
const d = await fetch(`${HUB}topic-details?hub.url=${encodeURIComponent(feed)}`);
const text = (await d.text()).replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, "")
  .replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
out.topic_details_http = d.status;
out.topic_details = text.slice(text.search(/Topic|Last/i), text.search(/Topic|Last/i) + 600);
out.proves_google_indexed = false;
console.log(JSON.stringify(out, null, 2));
}
await main();
