#!/usr/bin/env node
// e-Gov 法令API の版の一覧（law_revisions）を、前回の照会と突き合わせる。
//
// なぜ書くのか（2026-11-29 週次）:
// 台帳（facts_to_recheck）の再検証は、停止中を除く75件のうち59件が 2027-03-15〜04-30 に集まり、
// ツールが1本増えるごとに4〜5件ずつ増えている。うち約3分の2は e-Gov の法令である。
// 11/29 の週次で手で掃引したとき、いちばん時間を取ったのは各項目の confirmed_how を読んで
// 「どの版まで比べ済みか」を拾うところだった。しかも令和8年法律第23号の版は、
// 台帳では「2026-11-26 施行」と書かれたまま、e-Gov では版IDごと 2026-11-24 に変わっていた。
// 版の一覧を記録しておけば、「前回から何が増えた・動いたか」は機械で出せる。
//
// 何をするか:
//   1. 台帳（停止中を除く）に出てくる法令IDを拾い、law_revisions を照会する
//   2. state/law_revisions_seen.json（前回、条の比較まで済ませた時点の版の一覧）と突き合わせる
//   3. 条を比べるべき法令（新しい版・施行日の動いた版・現行／未施行の版の本文の更新）と、
//      その法令を引く台帳の項目を表示する
//
// 何をしないか: 条の本文は比べない（どの条を比べるかは台帳の項目ごとに違い、機械が持っていない）。
// 差分が出た法令は、台帳の recheck_how に従って条を比べ、済んだら --write で一覧を保存する。
//
// 使い方:
//   node scripts/sweep_law_revisions.mjs           照会して差分を表示（書き込まない）
//   node scripts/sweep_law_revisions.mjs --write   一覧に無い法令（台帳に新しく載った法令）と、差分の無い法令を保存する
//   node scripts/sweep_law_revisions.mjs --write --ack=325AC0000000201,343AC0000000100
//                                                  差分のあった法令は、条を比べ終えたものを --ack で名指ししたときだけ上書きする
// 終了コード: 0＝差分なし / 1＝条を比べるべき法令がある / 2＝照会できなかった法令がある（差分なしとは読まない）
//
// 誤りの向き: 比べる側に倒す。前回に無い版はすべて「比べる」、照会の失敗は「差分なし」ではなく「測れなかった」。
// 404 は改正法など law_revisions が版を持たないIDで、台帳には版IDの一部として出てくるので数えない。

import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const ENDPOINT = "https://laws.e-gov.go.jp/api/2/law_revisions/";
export const SEEN_PATH = join(ROOT, "state", "law_revisions_seen.json");

// ── 純関数（テスト対象。ネットワークに触らない） ───────────────────────

// 法令ID: 129AC0000000089（法律）・418CO0000000379（政令）・411M50000100037（省令）の形
const LAW_ID_RE = /\d{3}(?:[A-Z]{2}\d{10}|M\d{11})/g;

// 停止中（recheck_suspended_on あり）を除く台帳の項目から法令IDを拾う。id → 項目の番号の配列
export function extractLawIds(facts) {
  const map = new Map();
  (facts ?? []).forEach((f, i) => {
    if (f?.recheck_suspended_on) return;
    for (const id of new Set(JSON.stringify(f).match(LAW_ID_RE) ?? [])) {
      if (!map.has(id)) map.set(id, []);
      map.get(id).push(i);
    }
  });
  return map;
}

// 版IDの末尾は改正法のID（325AC0000000201_20261124_508AC0000000023 → 508AC0000000023）
export function amendmentOf(revisionId) {
  const m = String(revisionId ?? "").match(/^[^_]+_\d{8}_(.+)$/);
  return m ? m[1] : null;
}

export function summarize(revisions) {
  return (revisions ?? []).map((r) => ({
    id: r.law_revision_id,
    date: r.amendment_enforcement_date ?? null,
    status: r.current_revision_status ?? null,
    updated: r.updated ?? null,
  }));
}

const LIVE = new Set(["CurrentEnforced", "UnEnforced"]);

// 前回の一覧（seen）と今回（now）を比べる。どちらも summarize() の形。
// needsCompare が true なら、その法令を引く項目の条を比べ直す。
export function diffLaw(seen, now) {
  const before = new Map((seen ?? []).map((r) => [r.id, r]));
  const after = new Map((now ?? []).map((r) => [r.id, r]));
  const added = [...after.values()].filter((r) => !before.has(r.id));
  const removed = [...before.values()].filter((r) => !after.has(r.id));
  // 同じ改正法の版が、別の日付で入れ替わった＝施行日が動いた
  const dateShifted = [];
  for (const a of added) {
    const r = removed.find((x) => amendmentOf(x.id) && amendmentOf(x.id) === amendmentOf(a.id));
    if (r) dateShifted.push({ from: r.id, to: a.id, fromDate: r.date, toDate: a.date });
  }
  const statusChanged = [];
  const textUpdated = [];
  for (const [id, a] of after) {
    const b = before.get(id);
    if (!b) continue;
    if (b.status !== a.status) statusChanged.push({ id, from: b.status, to: a.status });
    // 現行・未施行の版の本文が e-Gov で直された。過去の版の更新はツールに効かないので数えない
    if (b.updated !== a.updated && LIVE.has(a.status)) textUpdated.push({ id, from: b.updated, to: a.updated });
  }
  const needsCompare = added.some((r) => LIVE.has(r.status)) || textUpdated.length > 0;
  return { added, removed, dateShifted, statusChanged, textUpdated, needsCompare };
}

// 照会の結果（id → {ok, status, revisions?}）をまとめて終了コードを決める
export function verdictOf(results, seenLaws) {
  const unmeasured = [], changed = [], baseline = [], notBase = [];
  for (const [id, r] of Object.entries(results)) {
    // 前回は版を返していた法令が 404 になったら、改正法とは読まず「測れなかった」にする
    if (!r.ok && r.status === 404 && !seenLaws?.[id]) { notBase.push(id); continue; }
    if (!r.ok) { unmeasured.push(id); continue; }
    if (!seenLaws?.[id]) { baseline.push(id); continue; }
    const d = diffLaw(seenLaws[id].revisions, r.revisions);
    if (d.needsCompare || d.removed.length) changed.push(id);
  }
  // 一覧に無い法令（台帳に新しく載った法令）は、比べ済みかが分からないので「比べる」に数える
  const exitCode = unmeasured.length ? 2 : (changed.length || baseline.length ? 1 : 0);
  return { exitCode, unmeasured, changed, baseline, notBase };
}

export function parseArgs(argv) {
  const ack = argv.filter((a) => a.startsWith("--ack=")).flatMap((a) => a.slice(6).split(",")).filter(Boolean);
  return { write: argv.includes("--write"), ack };
}

// 書き込む一覧を作る。差分のある法令は、条を比べたと明示（ack）したものだけ上書きし、
// それ以外は前回の一覧のまま残す（比べていない差分を黙って「比べ済み」にしない）。
// 一覧に無い法令（台帳に新しく載った法令）は今回の版で載せる——公開日に未施行の全版の条を比べる規則
// （CLAUDE.md 絶対原則）が先に守られている前提で、その日に --write を回す。
export function buildSeen(seenLaws, results, ack, today) {
  const laws = { ...(seenLaws ?? {}) };
  const pending = [], notBase = [];
  for (const [id, r] of Object.entries(results)) {
    if (!r.ok) { if (r.status === 404) notBase.push(id); continue; }
    const prev = laws[id];
    const d = prev ? diffLaw(prev.revisions, r.revisions) : null;
    const changed = d && (d.needsCompare || d.removed.length > 0);
    if (changed && !ack.includes(id)) { pending.push(id); continue; }
    laws[id] = { title: r.title ?? prev?.title ?? "", revisions: r.revisions };
  }
  return {
    seen: {
      checked_on: today,
      note: "条の比較を済ませた時点の版の一覧。sweep_law_revisions.mjs --write が書く。手で直さない。not_base は law_revisions が 404 を返すID（改正法など）",
      laws,
      not_base: notBase.sort(),
    },
    pending,
  };
}

// ── 実行部（ネットワーク） ─────────────────────────────────────────

async function fetchRevisions(id) {
  try {
    const r = await fetch(ENDPOINT + id, { headers: { Accept: "application/json" } });
    if (!r.ok) return { ok: false, status: r.status };
    const d = await r.json();
    const revs = d.revisions ?? [];
    return { ok: true, status: r.status, title: revs[0]?.law_title ?? "", revisions: summarize(revs) };
  } catch (e) {
    return { ok: false, status: null, error: e.message };
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const pipeline = JSON.parse(readFileSync(join(ROOT, "state", "pipeline.json"), "utf8"));
  const facts = pipeline.facts_to_recheck ?? [];
  const ids = extractLawIds(facts);
  const seen = existsSync(SEEN_PATH) ? JSON.parse(readFileSync(SEEN_PATH, "utf8")) : { laws: {} };
  const results = {};
  for (const id of [...ids.keys()].sort()) {
    results[id] = await fetchRevisions(id);
    await new Promise((s) => setTimeout(s, 300));
  }
  const v = verdictOf(results, seen.laws);
  const label = (i) => `${String(facts[i].topic ?? "").slice(0, 36)}（${(String(facts[i].backs_shipped_tool ?? "").match(/T\d{3}/) ?? ["?"])[0]}）`;
  console.log(`照会 ${ids.size}件（版を持つ法令 ${ids.size - v.notBase.length}件・改正法など ${v.notBase.length}件）。前回の一覧: ${seen.checked_on ?? "なし"}`);
  for (const id of v.changed) {
    const d = diffLaw(seen.laws[id].revisions, results[id].revisions);
    console.log(`\n[比べる] ${id} ${results[id].title}`);
    for (const s of d.dateShifted) console.log(`  施行日が動いた: ${s.fromDate} → ${s.toDate}（${s.to}）`);
    for (const a of d.added.filter((a) => !d.dateShifted.some((s) => s.to === a.id))) console.log(`  新しい版: ${a.date} ${a.status}（${a.id}）`);
    for (const r of d.removed.filter((r) => !d.dateShifted.some((s) => s.from === r.id))) console.log(`  消えた版: ${r.date}（${r.id}）`);
    for (const u of d.textUpdated) console.log(`  本文の更新: ${u.id}（updated ${u.from} → ${u.to}）`);
    for (const s of d.statusChanged) console.log(`  状態: ${s.id} ${s.from} → ${s.to}`);
    for (const i of ids.get(id)) console.log(`  → 台帳 #${i} ${label(i)}`);
  }
  for (const id of v.baseline) {
    console.log(`\n[一覧に無い] ${id} ${results[id].title}（未施行 ${results[id].revisions.filter((r) => r.status === "UnEnforced").length}版）`);
    for (const i of ids.get(id)) console.log(`  → 台帳 #${i} ${label(i)}`);
  }
  for (const id of v.unmeasured) console.log(`\n[測れなかった] ${id} ${results[id].status ?? results[id].error}`);
  if (args.write) {
    if (v.unmeasured.length) {
      console.log("\n照会できなかった法令があるので書き込まない（差分なしとは読まない）");
      process.exitCode = 2;
      return;
    }
    const today = new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
    const { seen: out, pending } = buildSeen(seen.laws, results, args.ack, today);
    writeFileSync(SEEN_PATH, JSON.stringify(out, null, 2) + "\n");
    console.log(`\n一覧を保存した（${Object.keys(out.laws).length}件・not_base ${out.not_base.length}件）: ${SEEN_PATH}`);
    if (pending.length) {
      console.log(`差分があるのに --ack に無いので前回のまま残した: ${pending.join(", ")}（条を比べたら --ack=<ID> を付けて回す）`);
      process.exitCode = 1;
      return;
    }
    process.exitCode = 0;
    return;
  }
  console.log(`\n判定: ${["差分なし", "条を比べるべき法令あり", "照会できなかった法令あり"][v.exitCode]}`);
  process.exitCode = v.exitCode;
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) {
  main().catch((e) => { console.error(`[ERROR] ${e.message}`); process.exitCode = 2; });
}
