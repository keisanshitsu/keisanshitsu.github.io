// 公開前ゲート — 無人実行できる形の品質検証
//
//   node scripts/verify.mjs
//
// 設計方針: 「ブラウザで目視確認」は headless の自動実行では物理的に不可能である。
// 実行できない規則を憲法に書くと、毎晩破られて憲法全体が形骸化する。
// そこで目視を、機械が実行できる検査に置き換えたのが本スクリプト。
//
// 375px の実レンダリングは、インストール済みの Chrome / Edge を DevTools Protocol で
// 直接操作して検証する（scripts/render_check.mjs・依存ゼロ）。
// ブラウザが無い場合は静的検査のみで続行し、「測定不能」と明示する。
//
// 終了コード: 0 = 公開可 / 1 = ERROR あり（push 禁止）

import { readdirSync, readFileSync, statSync, existsSync } from "node:fs";
import { join, dirname, relative, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { spawnSync } from "node:child_process";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
// 公開されるフォルダ。GitHub Pages が「main ブランチの /docs」を配信するため
// この名前でなければならない（CLAUDE.md「公開の仕組み」参照）。
const SITE = join(ROOT, "docs");
const pipeline = JSON.parse(readFileSync(join(ROOT, "state", "pipeline.json"), "utf8"));

// canonical URL の期待値。公開URLとファイルの位置から機械的に決まるので、
// 人が手で書くと必ずずれる。ずれた canonical は「別ページの複製」と解釈されうる。
const canonicalFor = (file) => {
  const base = (pipeline.site?.published_url ?? "").replace(/\/+$/, "");
  if (!base) return null;
  const rel = relative(SITE, file).replaceAll("\\", "/");
  if (rel === "index.html") return base + "/";
  if (rel.endsWith("/index.html")) return base + "/" + rel.slice(0, -"index.html".length);
  return base + "/" + rel;
};

const errors = [];
const warns = [];
const err = (f, m) => errors.push(`${f}: ${m}`);
const warn = (f, m) => warns.push(`${f}: ${m}`);

function walk(dir, ext, acc = []) {
  if (!existsSync(dir)) return acc;
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, ext, acc);
    else if (name.endsWith(ext)) acc.push(p);
  }
  return acc;
}

// ── 1. HTML の静的検査 ────────────────────────────────────────────────
const pages = walk(SITE, ".html");
if (pages.length === 0) err("docs/", "HTMLが1枚も無い");

for (const page of pages) {
  const rel = relative(ROOT, page).replaceAll("\\", "/");
  const html = readFileSync(page, "utf8");
  const isTool = rel.includes("/tools/");
  const noindex = /name=["']robots["'][^>]*noindex/i.test(html);

  if (!/<html[^>]+lang=["']ja["']/i.test(html)) err(rel, "<html lang='ja'> が無い");
  if (!/name=["']viewport["'][^>]*width=device-width/i.test(html))
    err(rel, "viewport メタタグが無い。スマホで崩れる");

  const title = html.match(/<title>([\s\S]*?)<\/title>/i)?.[1].trim();
  if (!title) err(rel, "<title> が無い");
  else if (title.length > 62) warn(rel, `title が長い(${title.length}字)。検索結果で切れる`);

  const desc = html.match(/name=["']description["'][^>]*content=["']([^"']*)["']/i)?.[1];
  if (!desc && !noindex) err(rel, "meta description が無い");
  else if (desc && (desc.length < 50 || desc.length > 160))
    warn(rel, `description が ${desc.length}字（推奨 50〜160）`);

  const h1 = html.match(/<h1[\s>]/gi)?.length ?? 0;
  if (h1 === 0) err(rel, "<h1> が無い。SEO上の基本欠落");
  if (h1 > 1) warn(rel, `<h1> が ${h1} 個ある。1個にする`);

  for (const bad of ["TODO", "FIXME", "XXX", "lorem ipsum", "ダミー", "仮の値"])
    if (html.toLowerCase().includes(bad.toLowerCase()))
      err(rel, `未完成マーカー "${bad}" が残っている`);

  // 内部リンクの死活。
  // 配信先はプロジェクトサイト（https://<user>.github.io/<repo>/）であり、
  // サイトのルートがドメインのルートと一致しない。したがって "/privacy.html" のような
  // ルート絶対パスは他人のサイト（HG Analytics）を指して404する。
  // 相対パスのみを許可し、ページの位置から解決して実在を確認する。
  const pageDir = dirname(page);
  for (const m of html.matchAll(/\b(?:href|src)=["']([^"']+)["']/g)) {
    const raw = m[1].trim();
    if (/^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(raw)) continue; // 外部URL・mailto・ページ内アンカー
    if (raw.startsWith("/")) {
      err(rel, `ルート絶対リンク ${raw} — 配信先がサブディレクトリなので404する。相対パスにすること`);
      continue;
    }
    let t = raw.split("#")[0].split("?")[0];
    if (t === "") continue;
    if (t.endsWith("/")) t += "index.html";
    const target = resolve(pageDir, t);
    if (!target.startsWith(SITE)) err(rel, `docs の外を指すリンク: ${raw}`);
    else if (!existsSync(target)) err(rel, `内部リンク切れ: ${raw}`);
  }

  // YMYL 必須表記
  if (isTool) {
    if (!/概算/.test(html)) err(rel, "YMYL必須: 「概算」の明示が無い（ドクトリン違反）");
    if (!/出典|根拠/.test(html)) err(rel, "YMYL必須: 出典の記載が無い（ドクトリン違反）");
    if (!/専門家|税務署|年金事務所/.test(html))
      err(rel, "YMYL必須: 最終判断を専門家に委ねる旨の記載が無い");
  }

  // canonical / OGP / 構造化データ（2026-09-10 追加）
  // これらは **初回クロール前に入っていることに価値がある**。したがって
  // 意思決定ルール #4（公開2週間・表示回数0）の発火を待たずに必須とする。
  // 後から足しても、最初のクロールで拾われた形は上書きしにくい。
  const expectedCanon = canonicalFor(page);
  const canonMatch = html.match(/<link[^>]+rel=["']canonical["'][^>]*href=["']([^"']+)["']/i);
  if (expectedCanon) {
    if (!canonMatch) err(rel, `canonical が無い（期待値 ${expectedCanon}）`);
    else if (canonMatch[1] !== expectedCanon)
      err(rel, `canonical が ${canonMatch[1]}。期待値は ${expectedCanon}`);
  }

  if (!noindex) {
    for (const prop of ["og:title", "og:description", "og:url"]) {
      if (!new RegExp(`property=["']${prop}["']`, "i").test(html))
        err(rel, `OGP ${prop} が無い。SNSで共有されたときの表示が壊れる`);
    }
    const ogUrl = html.match(/property=["']og:url["'][^>]*content=["']([^"']+)["']/i);
    if (ogUrl && expectedCanon && ogUrl[1] !== expectedCanon)
      err(rel, `og:url(${ogUrl[1]}) が canonical と食い違う`);
  }

  // JSON-LD は壊れていても画面には出ないので、機械で見るしかない
  for (const m of html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    try { JSON.parse(m[1]); }
    catch (e) { err(rel, `JSON-LD が壊れている: ${e.message}`); }
  }

  // 横スクロールを生みやすい書き方の検出（静的ヒューリスティック）
  // max-width は可変なので除外し、固定 width / min-width だけを見る
  for (const m of html.matchAll(/(?<!max-)\b(?:min-)?width\s*:\s*(\d{3,})px/gi))
    if (Number(m[1]) > 375) warn(rel, `固定幅 ${m[0].trim()}。375pxで溢れる恐れ`);
  if (/<table/i.test(html) && !/overflow-x\s*:\s*auto/i.test(html))
    warn(rel, "table があるが overflow-x:auto が無い。狭幅で横スクロールが出る");
}

// ── 2. 計算ロジックのテスト ──────────────────────────────────────────
// 各ツールは *.test.mjs を同居させる。テストの無いツールは公開できない。
const toolDirs = existsSync(join(SITE, "tools"))
  ? readdirSync(join(SITE, "tools")).filter((d) => statSync(join(SITE, "tools", d)).isDirectory())
  : [];

let assertions = 0;
for (const dir of toolDirs) {
  const abs = join(SITE, "tools", dir);
  const tests = walk(abs, ".test.mjs");
  if (tests.length === 0) {
    err(`docs/tools/${dir}`, "計算ロジックのテストが無い（公開前ゲート1を通過できない）");
    continue;
  }
  for (const t of tests) {
    const rel = relative(ROOT, t).replaceAll("\\", "/");
    try {
      const mod = await import(pathToFileURL(t).href);
      const cases = mod.default ?? mod.cases;
      if (typeof cases !== "function") { err(rel, "default export が関数でない"); continue; }
      const results = await cases();
      for (const r of results) {
        assertions++;
        if (!r.ok) err(rel, `失敗: ${r.name} — 期待 ${r.expected} / 実際 ${r.actual}`);
      }
    } catch (e) {
      err(rel, `テスト実行時エラー: ${e.message}`);
    }
  }
}

// ── 3. サイト全体の SEO 基盤 ────────────────────────────────────────
if (!existsSync(join(SITE, "robots.txt"))) err("docs/robots.txt", "存在しない");

const published = pipeline.site?.published_url;
if (published && !existsSync(join(SITE, "sitemap.xml")))
  err("docs/sitemap.xml", "公開URLが確定しているのに sitemap が無い。node scripts/gen_sitemap.mjs");

// 独自ドメインを使うなら docs/CNAME が必須。これが無いと GitHub Pages は
// カスタムドメインを配信せず、名前入りの <user>.github.io URL のまま公開される。
// 「設定したつもりで名前が出ていた」を機械的に防ぐ。
const domain = pipeline.site?.custom_domain;
const cnamePath = join(SITE, "CNAME");
if (domain) {
  if (!existsSync(cnamePath)) {
    err("docs/CNAME", `独自ドメイン ${domain} を使う設定だが CNAME が無い。node scripts/set_domain.mjs ${domain}`);
  } else {
    const cname = readFileSync(cnamePath, "utf8").trim();
    if (cname !== domain)
      err("docs/CNAME", `内容 "${cname}" が pipeline.json の custom_domain "${domain}" と一致しない`);
  }
} else if (existsSync(cnamePath)) {
  warn("docs/CNAME", "CNAME があるのに pipeline.json の custom_domain が未設定。どちらが正か確認する");
}

// Search Console の所有権確認タグ。pipeline.json を正とし、HTML と一致させる。
// これが黙って消えると所有権確認が外れ、計測が止まる。しかも
// 「サイトは見えているのに数字だけ来ない」という気づきにくい壊れ方をするので、
// 機械で守る（2026-09-10 追加）。
const gscToken = pipeline.site?.gsc_verification_token;
if (gscToken) {
  const home = join(SITE, "index.html");
  if (!existsSync(home)) err("docs/index.html", "存在しない");
  else if (!readFileSync(home, "utf8").includes(gscToken))
    err("docs/index.html",
      `Search Console の確認タグ（${gscToken.slice(0, 8)}…）が消えている。所有権確認が外れ計測が止まる`);
}

// ── 3.5. インフラのテスト（計測スクリプト） ──────────────────────────
// 2026-09-09 追加。公開されるツールにはテストを強制していたのに、
// **意思決定の入力そのものを作る fetch_metrics.py には1本も無かった。**
// 実際、35日間その成功経路は一度も実行されず、成功時に "sessions" を
// 出力しない（＝取得成功と未計測が下流から区別できない）欠陥が残っていた。
//
// テストは「書いた」だけでは腐るので、公開前ゲートから毎回実行する。
// ただし Python が無い環境では WARN に留める。この検査のために push は止めない
// （ツールの正しさとは独立した検査であり、止めると verify そのものが迂回される）。
let infraAssertions = 0;
let infraStatus = "未実行";
for (const t of [join(ROOT, "scripts", "fetch_metrics.test.py")]) {
  const rel = relative(ROOT, t).replaceAll("\\", "/");
  if (!existsSync(t)) { err(rel, "インフラのテストが見つからない"); continue; }

  const candidates = process.platform === "win32"
    ? [["py", ["-3", t]], ["python", [t]]]
    : [["python3", [t]], ["python", [t]]];
  let r = null;
  for (const [cmd, args] of candidates) {
    r = spawnSync(cmd, args, {
      encoding: "utf8", env: { ...process.env, PYTHONIOENCODING: "utf-8" },
    });
    if (!r.error) break;
  }
  if (!r || r.error) {
    warn(rel, "Python を実行できないため未検査（py -3 / python3 が無い）");
    infraStatus = "スキップ（Python 未検出）";
    continue;
  }

  const out = `${r.stdout ?? ""}${r.stderr ?? ""}`;
  const total = out.match(/(\d+)\/(\d+) PASS/);
  if (r.status === 0) {
    infraAssertions += total ? Number(total[2]) : 0;
    infraStatus = `アサーション ${infraAssertions}件`;
  } else {
    const fails = out.split(/\r?\n/).filter((l) => l.includes("[FAIL]")).map((l) => l.trim());
    err(rel, `失敗: ${fails.join(" / ") || out.trim().slice(0, 300)}`);
    // 「失敗」を「スキップ」と表示しない。検査が落ちたことを要約行から隠さない。
    infraStatus = `失敗 ${fails.length || 1}件`;
  }
}

// ── 3.6. インフラのテスト（通知の到達判定） ──────────────────────────
// 2026-09-10 追加。9/08 に notify_human.ps1 の境界テストを4件書いたが、
// **その場で走らせただけでコミットしなかった**ため、9/10 に同じ向きの欠陥が再発した
// （プロジェクト側の掲示が自分の処理系に触られ「読まれた」と誤判定していた）。
// 判定器の誤りは「もう催促しなくてよい」という方向に効くので、静かに私を黙らせる。
// 走らせ続けない検査は無いのと同じなので、ここから毎回実行する。
let notifyStatus = "未実行";
{
  const t = join(ROOT, "scripts", "notify_human.test.ps1");
  const rel = relative(ROOT, t).replaceAll("\\", "/");
  if (!existsSync(t)) {
    err(rel, "通知判定のテストが見つからない");
    notifyStatus = "欠落";
  } else if (process.platform !== "win32") {
    warn(rel, "Windows 以外のため未検査（PowerShell 5.1 前提）");
    notifyStatus = "スキップ（非Windows）";
  } else {
    const r = spawnSync("powershell",
      ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", t], { encoding: "utf8" });
    if (r.error) {
      warn(rel, "PowerShell を実行できないため未検査");
      notifyStatus = "スキップ（PowerShell 未検出）";
    } else {
      const out = `${r.stdout ?? ""}${r.stderr ?? ""}`;
      const m = out.match(/(\d+)\/(\d+) PASS/);
      if (r.status === 0) {
        notifyStatus = `アサーション ${m ? m[2] : "?"}件`;
      } else {
        const fails = out.split(/\r?\n/).filter((l) => l.includes("[FAIL]")).map((l) => l.trim());
        err(rel, `失敗: ${fails.join(" / ") || out.trim().slice(0, 300)}`);
        notifyStatus = `失敗 ${fails.length || 1}件`;
      }
    }
  }
}

// ── 3.7. 人間キューの整合（記録と実体の突き合わせ） ──────────────────
// 2026-09-11 追加。2026-09-10 の決定ログには「sitemap 送信の手順を人間キューに
// 戻した」と書いてあったが、実際の SETUP_HUMAN.md には「sitemap」の語が1つも無かった。
// 同じ日に同ファイルを2回書き換えており、2回目の節ごとの差し替えで消えていた。
//
// **この欠落は git では見えない。** SETUP_HUMAN.md は .gitignore 済みで未追跡なので、
// 削除は diff にもコミットにも現れない。決定ログとファイルが食い違っても、
// 突き合わせる仕組みが無ければ誰も気づかない。
//
// 誤りの向きが最悪である: 記録上は「依頼済み・あとは人間待ち」に見えるため、
// 私は催促もせずに待つ側へ倒れる。人間から見れば依頼は存在しない。
// sitemap 送信は discovery の実測で「Google への唯一の確実な入口」と分かっているため、
// これが静かに消えることは流入そのものが永久に始まらないことを意味する。
let queueStatus = "対象外";
{
  const rel = "SETUP_HUMAN.md";
  const queuePath = join(ROOT, rel);
  const submitted = pipeline.discovery?.sitemap_submitted_on ?? null;
  const task = (pipeline.blocked_on_human ?? []).find((t) => t?.id === "STEP1.5-5");
  const needsStep = !submitted && task?.status === "pending";

  if (!needsStep) {
    queueStatus = submitted ? `sitemap 送信済み(${submitted}) — 検査対象外` : "対象外";
  } else if (!existsSync(queuePath)) {
    // ファイルごと無い場合は WARN に留める。今回実際に起きた壊れ方は
    // 「ファイルはあるが手順だけ消える」であり、そちらを確実に止める側へ倒す。
    warn(rel, "人間キューのファイルが見つからない（唯一の依頼経路である）");
    queueStatus = "スキップ（ファイル無し）";
  } else {
    const q = readFileSync(queuePath, "utf8");
    const missing = [];
    if (!/sitemap|サイトマップ/i.test(q)) missing.push("sitemap 送信の手順");
    if (!/search\.google\.com\/search-console|Search Console/i.test(q))
      missing.push("Search Console への導線");
    if (missing.length)
      err(rel,
        `sitemap が未送信なのに人間キューに ${missing.join(" と ")} が無い。` +
        `記録上は依頼済みに見えるが実体が存在しない（2026-09-11 に実際に起きた壊れ方）`);

    // 9/10 に一次情報で誤りと確認した主張。決定ログだけ訂正して
    // 人間が読む文書に残していると、間違った理由が間違った行動リストを生む。
    //
    // ⚠ この検査は初版で自分の訂正文に誤爆した。誤りを撤回するには誤りを引用する
    // 必要があるため、文字列の一致だけでは「主張」と「その撤回」を区別できない。
    // そこで一致箇所の周囲を見て、訂正の目印があれば主張とみなさない。
    // 誤りの向きは「見逃す側」に倒してある——訂正文を ERROR にすると、
    // 直した人間（私）が検査を黙らせるために訂正そのものを消す方向に圧力がかかり、
    // 記録が痩せる。見逃せば次に気づいた者が直せばよい。
    const claimRe = /(登録|STEP\s*1\.5)[^。\n]{0,20}(が?済めば|すれば)[^。\n]{0,12}索引[^。\n]{0,8}(始まり|進み)/g;
    const isRetracted = (text, at) => {
      const ctx = text.slice(Math.max(0, at - 160), at + 260);
      return /誤り|訂正|間違い|ではありません|でした[』」]?\s*$|書いていましたが/.test(ctx);
    };
    for (const m of q.matchAll(claimRe)) {
      if (isRetracted(q, m.index)) continue;
      err(rel,
        "『登録すれば索引が始まる』という記述が残っている。2026-09-10 に一次情報で否定済み" +
        "（索引を始動させるのは sitemap 送信か被リンク）");
      break;
    }

    queueStatus = missing.length ? "不整合" : "整合";
  }
}

// ── 3.8. 状態ファイル自身の整合 ──────────────────────────────────────
// 2026-09-12 追加。3.7 は「決定ログと人間向け文書」の食い違いを止める検査だが、
// 同じ食い違いが **pipeline.json の内部** で起きていた。
//
// 2026-09-10 の discovery 実測は「robots.txt の Sitemap 宣言は発見経路ではない」
// 「paths_to_google = 0」を一次情報つきで確定させた。しかし同じファイルの末尾に
// 9/09 に書いた sitemap_submission が生き残っており、そこには
// 「自動発見に任せる」「L1 の期限(10/07)まで impressions が 0 のままなら人間キューに積め」
// と書かれていた。訂正は新しい節に書かれ、古い節は消されなかった。
//
// 誤りの向きが悪い: 古い節は「あと25日待て」と読める。pipeline.json は
// CLAUDE.md が「機械が読むのはこちら」と定めた正であり、記憶を持たずに起動した
// 私が最初に読む場所である。そこに受動side へ倒す指示が残ることは、
// 3.7 が防いだ「依頼が消える」と同じだけ流入を止める。
//
// 一般化はしない。実際に起きた2つの壊れ方だけを止める:
//   (a) 未送信なのに「自動発見に任せる」と書いてある
//   (b) 参照先の人間タスクIDが実在しない（宛先の無い案内）
// ⚠ 初版は自分の訂正文に誤爆した。3.7 が既に書いているとおり、
// **誤りを撤回するには誤りを引用しなければならない**ので、文字列の一致だけでは
// 「主張」と「その撤回」を区別できない。節をまるごと JSON.stringify して見ると
// 訂正の記録を書いた瞬間に ERROR になり、検査を黙らせるために訂正を消す圧力がかかる。
// そこで葉（1本の文字列）単位で見て、その葉自身に撤回の目印があれば主張とみなさない。
// 誤りの向きは 3.7 と同じく「見逃す側」に倒してある。
const RETRACTED = /誤り|訂正|否定済み|旧記述|superseded|obsolete|成立しな|存在しな|実在しな|書いていたが|書いてあったが|であって|ではない/;
function leaves(node, path = "", acc = []) {
  if (typeof node === "string") acc.push([path, node]);
  else if (Array.isArray(node)) node.forEach((v, i) => leaves(v, `${path}[${i}]`, acc));
  else if (node && typeof node === "object")
    for (const [k, v] of Object.entries(node)) leaves(v, path ? `${path}.${k}` : k, acc);
  return acc;
}

let stateStatus = "整合";
{
  const rel = "state/pipeline.json";
  const submitted = pipeline.discovery?.sitemap_submitted_on ?? null;
  const all = leaves(pipeline);
  const before = errors.length;

  // (a) 送信が済んでいないあいだ、どの節も「待てばよい」と言ってはならない。
  if (!submitted) {
    for (const [path, text] of all) {
      if (!/自動発見に任せる|自動発見で足りる/.test(text)) continue;
      if (RETRACTED.test(text)) continue;              // 撤回の記録は主張ではない
      err(rel,
        `${path} が sitemap を「自動発見に任せる」と書いている。2026-09-10 に一次情報で否定済み` +
        `（robots.txt の Sitemap 宣言はホストが既知であることが前提であり、発見経路ではない）`);
    }
  }

  // (b) 宛先の実在。2026-09-11 に「SETUP_HUMAN.md STEP1.5 の手順5」を指していた
  // 記述が、指し先の節ごと消えていた（discovery に dangling と記録済み）。
  // 同じ形の宛先違いが subdirectory_constraints にも残っていた（STEP 1.5-6）。
  const knownIds = new Set([
    ...(pipeline.blocked_on_human ?? []),
    ...(pipeline.resolved_human_tasks ?? []),
    ...(pipeline.deferred_options ?? []),
  ].map((t) => String(t?.id ?? "").replace(/\s+/g, "")));
  for (const [path, text] of all) {
    if (RETRACTED.test(text)) continue;
    for (const m of text.matchAll(/STEP\s?1\.5-\d+/g)) {
      const id = m[0].replace(/\s+/g, "");
      if (knownIds.has(id)) continue;
      err(rel,
        `${path} が ${id} を案内しているが、その ID は blocked_on_human にも ` +
        `resolved_human_tasks にも実在しない。宛先の無い案内は「依頼済み」に見えて` +
        `人間には届かない（2026-09-11 に実際に起きた壊れ方）`);
    }
  }
  if (errors.length > before) stateStatus = "不整合";
}

// ── 3.9. 「公開済み」の実体確認 ──────────────────────────────────────
// 2026-09-16 追加。3.7 は「人間向け文書」の、3.8 は「pipeline.json 内部」の
// 食い違いを止める検査だった。同じ食い違いが **pipeline.json と本番サイトの間** で起きた。
//
// 2026-09-15 は3本目のツール（T004）を作り、tools[].published_on に 2026-09-15 と
// 記録した。だがコミットも push もされておらず、翌朝 GET したら 404 だった。
// published_on という名前のフィールドに、実際には「書き終えた日」が入っていた。
//
// なぜ既存の検査が素通りしたか: verify.mjs はローカルのファイルしか見ない。
// docs/tools/<slug>/index.html はディスク上に存在し、テストも通り、
// canonical も OGP も正しい。**ローカルから見えるものは全て正常だった。**
// 欠けていたのは「その正常なファイルが配信元に届いているか」だけである。
//
// 誤りの向きが悪い: 意思決定ルール #3 は「公開済みツールが3本未満なら1本作る」。
// published_on が3本埋まっていれば #3 は発火せず、私は #4 以降へ進む。
// つまり **1本も増えていないのに増えたことにして次の段階へ行く。**
// 3.7 の「依頼が消える」と同じで、記録のほうが実体より先に進んでいる。
//
// 検査: published_on が入っているツールは、その index.html が origin/main の
// ツリーに存在しなければならない。verify は push の【前】に走るので、
// 作ったばかりのツールは published_on: null であるべきであり、誤検出しない。
// つまりこの検査は「published_on を書く前に push しろ」を強制する。
//
// 誤りの向き: origin/main は fetch しない限り古くなりうるが、古い ref は
// 実体より【遅れる】ので、出る誤りは「本当は届いているのに ERROR」側になる。
// 黙って見逃す側には倒れない。ref が無い環境（remote 未設定）は WARN 止まり。
let publishStatus = "対象外";
{
  const rel = "state/pipeline.json";
  const git = (args) =>
    spawnSync("git", args, { cwd: ROOT, encoding: "utf8", windowsHide: true });

  const claimed = (pipeline.tools ?? []).filter((t) => t?.published_on);
  if (!claimed.length) {
    publishStatus = "対象外（published_on を持つツールが無い）";
  } else if (git(["rev-parse", "--verify", "--quiet", "origin/main"]).status !== 0) {
    warn(rel, "origin/main が見つからないため「公開済み」の実体を確認できない");
    publishStatus = "スキップ（origin/main 無し）";
  } else {
    const missing = [];
    for (const t of claimed) {
      // path は "docs/tools/<slug>/" 形式。末尾の / を落として index.html を足す。
      const dir = String(t.path ?? `docs/tools/${t.slug}/`).replace(/\/+$/, "");
      const entry = `${dir}/index.html`;
      if (git(["cat-file", "-e", `origin/main:${entry}`]).status !== 0)
        missing.push(`${t.id ?? t.slug}（${entry}）`);
    }
    if (missing.length)
      err(rel,
        `published_on が入っているのに origin/main に存在しないツールがある: ` +
        `${missing.join(" / ")}。記録は「公開済み」だが配信元には届いておらず、` +
        `本番は 404 を返す（2026-09-15 に実際に起きた壊れ方）。` +
        `push してから published_on を書くこと`);
    publishStatus = missing.length ? `不整合 ${missing.length}件` : `整合（${claimed.length}本）`;

    // 逆向き（2026-11-27 追加）: origin/main に届いているのに tools[] に published_on が無いツール。
    // 11/26 は T030 を push した直後にセッション上限で止まり、tools[]・台帳・決定ログが1行も書かれなかった。
    // 翌朝の verify は exit 0 だった——3.9 は published_on を持つツールしか見ず、3.13（台帳の網羅）も
    // tools[] に載ったツールしか見ないので、載っていないツールは両方を素通りする。
    // 公開日の流れ（docs だけを先に push し、本番の確認と IndexNow の後に記録をコミットする）を止めないよう、
    // 対象は origin/main に既にあるものだけにする。push の前の verify では誤検出しない。
    // 誤りの向き: origin/main が古ければ見逃す側（ただし翌日の fetch 後には止まる）。
    const toolsRoot = join(SITE, "tools");
    const recorded = new Set(
      (pipeline.tools ?? []).filter((t) => t?.published_on)
        .map((t) => String(t.path ?? `docs/tools/${t.slug}/`).replace(/\/+$/, "")));
    const unrecorded = [];
    if (existsSync(toolsRoot)) {
      for (const d of readdirSync(toolsRoot, { withFileTypes: true })) {
        if (!d.isDirectory()) continue;
        const dir = `docs/tools/${d.name}`;
        if (recorded.has(dir)) continue;
        if (git(["cat-file", "-e", `origin/main:${dir}/index.html`]).status === 0) unrecorded.push(dir);
      }
    }
    if (unrecorded.length)
      err(rel,
        `origin/main に公開済みなのに tools[] に published_on が無いツールがある: ${unrecorded.join(" / ")}。` +
        `記録が公開に追いついておらず、台帳の網羅（3.13）もこのツールを見ていない` +
        `（2026-11-26 に実際に起きた壊れ方）。tools[] と facts_to_recheck に記録すること`);
    if (unrecorded.length) publishStatus += ` ／ 未記録 ${unrecorded.length}件`;
  }
}

// ── 3.10. 孤立したツールページの検出 ─────────────────────────────────
// 2026-09-21 追加。9/18 に作られた T006（block-wall）は、ディスク上に揃っていて
// テストも全て通り、canonical も OGP も JSON-LD も正しく、**ゲートは exit 0 を返した。**
// だが docs/index.html からリンクされておらず、docs/sitemap.xml にも載っていなかった。
//
// つまり「配信はされるが、サイトのどこからも辿り着けないページ」を、
// 公開可と判定していた。これは 2026-09-10 に一次情報で確認した
// 「Google が URL を見つける経路は (1) 既知ページからのリンク (2) sitemap の送信 の2つだけ」
// という事実に照らすと、**発見経路がゼロのページを増やす**ことに等しい。
// 本ドクトリンの一般則「『公開した』と『見つけられる』は別である」の、
// サイト内部版にあたる。
//
// 既存の検査が素通りした理由: 1 は各HTMLを個別に見て内部リンクの【解決先】が
// 実在するかを確かめるが、**そのページ自身が誰かから指されているか**は見ていない。
// リンクは向きを持つので、出ていくリンクを何本数えても入ってくるリンクの証拠にならない。
//
// 誤りの向き: docs/tools/ 配下に index.html があるものだけを対象にし、
// 判定はトップからのリンクと sitemap の【両方】を要求する。
// 作りかけのツールは index.html を置いた時点で ERROR になるが、
// それは「導線を張るまで push するな」という意図どおりの向きであり、
// 黙って孤立ページを公開する側には倒れない。
let orphanStatus = "対象外";
{
  const toolsDir = join(SITE, "tools");
  if (!existsSync(toolsDir)) {
    orphanStatus = "対象外（docs/tools が無い）";
  } else {
    const slugs = readdirSync(toolsDir, { withFileTypes: true })
      .filter((d) => d.isDirectory() && existsSync(join(toolsDir, d.name, "index.html")))
      .map((d) => d.name);

    const home = existsSync(join(SITE, "index.html"))
      ? readFileSync(join(SITE, "index.html"), "utf8")
      : "";
    const sitemapPath = join(SITE, "sitemap.xml");
    const sitemap = existsSync(sitemapPath) ? readFileSync(sitemapPath, "utf8") : "";

    const problems = [];
    for (const slug of slugs) {
      // トップからの相対リンクは "tools/<slug>/" の形で書かれている。
      const linked = new RegExp(`href=["']\\.?/?tools/${slug}/["']`).test(home);
      // sitemap は絶対URL。末尾スラッシュまで含めて一致を要求する。
      const inSitemap = new RegExp(`/tools/${slug}/<`).test(sitemap);
      if (!linked || !inSitemap) {
        const lack = [!linked && "トップからのリンク", !inSitemap && "sitemap への収録"]
          .filter(Boolean).join(" と ");
        problems.push(`${slug}（${lack} が無い）`);
      }
    }
    if (problems.length)
      err("docs/tools",
        `サイト内のどこからも辿り着けないツールページがある: ${problems.join(" / ")}。` +
        `Google が URL を見つける経路は「既知ページからのリンク」と「sitemap の送信」の` +
        `2つだけなので、どちらも無いページは配信されていても発見されない` +
        `（2026-09-18 に実際に起きた壊れ方）`);
    orphanStatus = problems.length
      ? `孤立 ${problems.length}件`
      : `整合（ツール ${slugs.length}本すべてトップと sitemap に載っている）`;
  }
}

// ── 3.11. インフラのテスト（IndexNow の送信） ────────────────────────
// 2026-09-22 追加。submit_indexnow.mjs は「発見経路が開いたか」を判定する。
// これは 3.5 の fetch_metrics.py と同じ種類のスクリプト——つまり
// **意思決定の入力そのもの**であり、2026-09-09 の教訓に照らしてテストが要る。
//
// とくに固定したいのは 202 の扱いである。IndexNow の 202 は仕様上
// "URL received. IndexNow key validation pending." であって、鍵の検証すら
// 終わっていない。これを 200 と同じ「成功」に畳むと「送った＝届いた」と
// 記録してしまい、**私を黙らせる向き**に誤る（9/08 の判定器と同じ壊れ方）。
//
// あわせて pipeline.json の鍵と docs/<key>.txt の中身の一致も検査する。
// 片方だけ書き換えると本番は 403 を返すが、その原因はログからは読み取れない。
let indexnowStatus = "未実行";
{
  const t = join(ROOT, "scripts", "submit_indexnow.test.mjs");
  const rel = relative(ROOT, t).replaceAll("\\", "/");
  if (!existsSync(t)) {
    err(rel, "IndexNow のテストが見つからない");
    indexnowStatus = "欠落";
  } else {
    const r = spawnSync(process.execPath, [t], { cwd: ROOT, encoding: "utf8" });
    const out = `${r.stdout ?? ""}${r.stderr ?? ""}`;
    const m = out.match(/(\d+)\/(\d+) PASS/);
    if (r.status === 0) {
      indexnowStatus = `アサーション ${m ? m[2] : "?"}件`;
    } else {
      const fails = out.split(/\r?\n/).filter((l) => l.includes("[FAIL]")).map((l) => l.trim());
      err(rel, `失敗: ${fails.join(" / ") || out.trim().slice(0, 300)}`);
      indexnowStatus = `失敗 ${fails.length || 1}件`;
    }
  }
}

// ── 3.12. インフラのテスト（索引状態の測定） ─────────────────────────
// 2026-09-23 追加。probe_index.mjs は「非Googleの検索エンジンが当サイトを
// 索引したか」を判定する。これも意思決定の入力であり（保留の解除条件(b)を
// 判定するのはこのスクリプトである）、テストが要る。
//
// 固定したいのは **対照実験の扱い**である。索引状態の測定は 9/10・9/12・9/23 と
// 3回壊れており、壊れ方はいつも同じ——HTTP 200 が返り、結果らしき HTML も返るが、
// クエリと無関係。件数だけを見る判定器はこれを「索引されていない」と読む。
// 誤りの向きが悪い（私を諦めさせる側）ので、detector_broken と not_found を
// 別の値として保つことをテストで縛る。
let probeStatus = "未実行";
{
  const t = join(ROOT, "scripts", "probe_index.test.mjs");
  const rel = relative(ROOT, t).replaceAll("\\", "/");
  if (!existsSync(t)) {
    err(rel, "索引プローブのテストが見つからない");
    probeStatus = "欠落";
  } else {
    const r = spawnSync(process.execPath, [t], { cwd: ROOT, encoding: "utf8" });
    const out = `${r.stdout ?? ""}${r.stderr ?? ""}`;
    const m = out.match(/(\d+)\/(\d+) PASS/);
    if (r.status === 0) {
      probeStatus = `アサーション ${m ? m[2] : "?"}件`;
    } else {
      const fails = out.split(/\r?\n/).filter((l) => l.includes("[FAIL]")).map((l) => l.trim());
      err(rel, `失敗: ${fails.join(" / ") || out.trim().slice(0, 300)}`);
      probeStatus = `失敗 ${fails.length || 1}件`;
    }
  }
}

// ── 3.15. インフラのテスト（法令の版の突き合わせ） ─────────────────────
// 2026-11-29 週次で追加。sweep_law_revisions.mjs は「台帳の e-Gov の項目を、条を比べずに期限だけ
// 進めてよいか」を判定する。停止中を除く75件のうち59件が 2027-03-15〜04-30 に集まり、その窓では
// この判定に頼って期限を進めることになる。誤って「差分なし」を出すと、改正された条を比べないまま
// 4/1 を越える（私を黙らせる向き）ので、テストで縛る。
// テストは実データも見る: 台帳に出てくる法令IDが版の一覧（state/law_revisions_seen.json）に無ければ
// FAIL（台帳に法令を積んだ日は --write を回す）。ネットワークには触らない。
let sweepStatus = "未実行";
{
  const t = join(ROOT, "scripts", "sweep_law_revisions.test.mjs");
  const rel = relative(ROOT, t).replaceAll("\\", "/");
  if (!existsSync(t)) {
    err(rel, "法令の版の突き合わせのテストが見つからない");
    sweepStatus = "欠落";
  } else {
    const r = spawnSync(process.execPath, [t], { cwd: ROOT, encoding: "utf8" });
    const out = `${r.stdout ?? ""}${r.stderr ?? ""}`;
    const m = out.match(/(\d+)\/(\d+) PASS/);
    if (r.status === 0) {
      sweepStatus = `アサーション ${m ? m[2] : "?"}件`;
    } else {
      const fails = out.split(/\r?\n/).filter((l) => l.includes("[FAIL]")).map((l) => l.trim());
      err(rel, `失敗: ${fails.join(" / ") || out.trim().slice(0, 300)}`);
      sweepStatus = `失敗 ${fails.length || 1}件`;
    }
  }
}

// ── 3.13. 再検証の台帳の網羅（公開ツールが引く法令が台帳にあるか） ─────────
// 2026-11-08 週次で追加。CLAUDE.md は 10/11 から「法令の根拠は公開日に facts_to_recheck にも積む」と
// 書いているが、守られているかを機械で見る検査が無かった。11/08 の週次で突き合わせると、
// T014 が本文で引く車庫法（337AC0000000145）が台帳に1件も無かった。
// 見るのは「法令IDが台帳のどこかに出てくるか」だけで、条まで見ない（T022 の民法 第140・143条のように、
// 同じ法令の別の条を別のツールが台帳に載せていると通ってしまう）。条の網羅は週次の手順で見る。
// 誤りの向き: 見逃す側（法令名だけで e-Gov のリンクも basis の URL も無い根拠は数えられない）。
let ledgerStatus = "未実行";
{
  const ledgerText = JSON.stringify(pipeline.facts_to_recheck ?? []);
  // 法令ID: 129AC0000000089（法律）・418CO0000000379（政令）・411M50000100037（省令）の形
  const lawIdRe = /laws\.e-gov\.go\.jp\/[^"'\s<>]*?(\d{3}(?:[A-Z]{2}\d{10}|M\d{11}))/g;
  let checked = 0, missingCount = 0;
  for (const t of (pipeline.tools ?? []).filter((x) => x.published_url && x.path)) {
    const page = join(ROOT, t.path, "index.html");
    const text = (existsSync(page) ? readFileSync(page, "utf8") : "") + JSON.stringify(t.basis ?? []);
    const ids = [...new Set([...text.matchAll(lawIdRe)].map((m) => m[1]))];
    checked += ids.length;
    for (const id of ids) {
      if (!ledgerText.includes(id)) {
        missingCount++;
        err(`${t.path}index.html`, `${t.id} が引く法令 ${id} が facts_to_recheck に無い（公開日に台帳へ積む規則・CLAUDE.md 絶対原則）`);
      }
    }
  }
  ledgerStatus = missingCount ? `台帳に無い法令 ${missingCount}件` : `法令ID ${checked}件すべて台帳にあり`;
}

// ── 3.14. 再検証の期限切れ（facts_to_recheck の recheck_by） ──────────────
// 2026-11-22 週次で追加。台帳の期限は週次の手順（項目4）でしか見ておらず、期限を過ぎても
// どの検査も止めなかった。週次は日曜に3回落ちている（10/18・10/25・11/15）うえ、11/22 時点で
// 停止中を除く45件のうち37件が 2027-02〜04 に、32件が 2027-04 に集まっている。
// 期限を過ぎたら止める。解き方は「再検証して期限を進める」か「できない理由を書いて延ばす」で、
// どちらも台帳に書くことになる（T018 の YKK AP のように、相手のサイトが止まっていれば延ばしてよい）。
// 停止中（recheck_suspended_on あり＝支えるツールが0本）の項目は見ない。
// VERIFY_TODAY は欠陥注入の確認用（期限を過ぎた日を作るため）。日次・週次のランナーは設定しない。
// 誤りの向き: 止める側（期限の日付の書き間違いでも止まる）。
let recheckStatus = "未実行";
{
  const today = process.env.VERIFY_TODAY || new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
  let active = 0, overdue = 0;
  for (const f of pipeline.facts_to_recheck ?? []) {
    if (f.recheck_suspended_on) continue;
    active++;
    const by = String(f.recheck_by ?? "");
    const tool = (String(f.backs_shipped_tool ?? "").match(/T\d{3}/) ?? ["ツール不明"])[0];
    const label = `${String(f.topic ?? "").slice(0, 40)}（${tool}）`;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(by)) {
      overdue++;
      err("state/pipeline.json", `facts_to_recheck の ${label} に再検証期限（recheck_by: YYYY-MM-DD）が無い`);
    } else if (by < today) {
      overdue++;
      err("state/pipeline.json", `${label} の再検証期限 ${by} を過ぎている（本日 ${today}）。再検証して期限を進めるか、できない理由を書いて延ばす（CLAUDE.md 絶対原則）`);
    }
  }
  recheckStatus = overdue ? `期限切れ・期限なし ${overdue}件` : `${active}件すべて期限内（本日 ${today}）`;
}

// ── 4. 実レンダリング検証（インストール済み Chrome / Edge を直接操作） ──
// 2026-10-01 置き換え。旧実装は puppeteer 前提で、node_modules を作らない方針のため
// 一度も実行されなかった（6本すべて静的検査のみで公開）。render_check.mjs は依存ゼロ。
// 先に検査器のテスト（欠陥注入）を走らせ、検査器が壊れている日は結果を信用しない。
// ブラウザが無い環境では WARN で続行する（測れなかった、を溢れていない、と書かない）。
let renderStatus = "未実行";
{
  const t = join(ROOT, "scripts", "render_check.test.mjs");
  const rel = relative(ROOT, t).replaceAll("\\", "/");
  const r = existsSync(t) ? spawnSync(process.execPath, [t], { cwd: ROOT, encoding: "utf8", timeout: 120000 }) : null;
  const out = r ? `${r.stdout ?? ""}${r.stderr ?? ""}` : "";
  if (!r) {
    err(rel, "実レンダリング検査器のテストが見つからない");
    renderStatus = "欠落";
  } else if (r.status === 2) {
    warn(rel, `測定不能: ${out.trim().slice(0, 200)}`);
    renderStatus = "スキップ（ブラウザ無し・測定不能。溢れていないとは読まない）";
  } else if (r.status !== 0) {
    const fails = out.split(/\r?\n/).filter((l) => l.includes("[FAIL]")).map((l) => l.trim());
    err(rel, `検査器が欠陥を検出できない: ${fails.join(" / ") || out.trim().slice(0, 300)}`);
    renderStatus = "検査器が壊れている";
  } else {
    const { measureOverflow, VIEWPORT } = await import(pathToFileURL(join(ROOT, "scripts", "render_check.mjs")).href);
    // 2026-10-02: 初期表示に加え、select 全選択肢・ボタン・数値の大きい値を操作した後も測る
    const m = await measureOverflow(pages, { exercise: true });
    if (!m.available) {
      warn("scripts/render_check.mjs", `測定不能: ${m.reason}`);
      renderStatus = "スキップ（測定不能）";
    } else {
      let steps = 0;
      for (const x of m.results) {
        const prel = relative(ROOT, x.file).replaceAll("\\", "/");
        const e = x.exercised;
        steps += e.steps;
        if (x.clientWidth !== VIEWPORT.width) err(prel, `375px 端末で表示幅が ${x.clientWidth}px になる（viewport 宣言の欠落か誤り）`);
        else if (x.overflow > 1) err(prel, `375px で ${x.overflow}px 横に溢れている`);
        else if (e.worst.overflow > 1) err(prel, `375px で操作後に ${e.worst.overflow}px 横に溢れる（${e.worst.action}）`);
        // ツールなのに操作しても表示が変わらない＝運動させられていない。溢れていないとは読まない
        if (prel.startsWith("docs/tools/") && e.distinct < 2) warn(prel, `操作しても表示が変わらず、結果表示の幅を測れていない（操作 ${e.steps}回）`);
      }
      const am = out.match(/(\d+)\/(\d+) PASS/);
      renderStatus = `実施 ${m.results.length}枚・操作後 ${steps}状態（検査器の欠陥注入テスト ${am ? am[2] : "?"}件 PASS）`;
    }
  }
}

// ── 結果 ─────────────────────────────────────────────────────────────
console.log(`検査: HTML ${pages.length}枚 / ツール ${toolDirs.length}本 / アサーション ${assertions}件`);
console.log(`インフラ検査: fetch_metrics.py — ${infraStatus}`);
console.log(`インフラ検査: notify_human.ps1 — ${notifyStatus}`);
console.log(`インフラ検査: submit_indexnow.mjs — ${indexnowStatus}`);
console.log(`インフラ検査: probe_index.mjs — ${probeStatus}`);
console.log(`インフラ検査: sweep_law_revisions.mjs — ${sweepStatus}`);
console.log(`人間キューの整合: SETUP_HUMAN.md — ${queueStatus}`);
console.log(`再検証の台帳の網羅: facts_to_recheck — ${ledgerStatus}`);
console.log(`再検証の期限: facts_to_recheck — ${recheckStatus}`);
console.log(`状態ファイルの整合: state/pipeline.json — ${stateStatus}`);
console.log(`「公開済み」の実体: origin/main と突き合わせ — ${publishStatus}`);
console.log(`サイト内の到達性: トップ＋sitemap と突き合わせ — ${orphanStatus}`);
console.log(`375px 実レンダリング検証: ${renderStatus}`);

for (const w of warns) console.log(`  WARN  ${w}`);
for (const e of errors) console.log(`  ERROR ${e}`);

if (errors.length) {
  console.log(`\n公開不可: ERROR ${errors.length}件。修正するまで push しないこと。`);
  process.exit(1);
}
console.log(`\n公開可（WARN ${warns.length}件）`);
