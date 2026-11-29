#!/usr/bin/env node
// sweep_law_revisions.mjs の境界テスト。ネットワークには触らない。
//
// なぜ書くのか: このスクリプトの出力は「台帳の e-Gov の項目を、条を比べずに期限だけ進めてよいか」の入力になる。
// 誤って「差分なし」を出すと、改正された条を比べないまま 4/1 を越える（私を黙らせる向き）。
// とくに固定したいのは (1) 施行日が動いた版を「比べる」に数えること（11/29 の 2026-11-26 → 11-24 の形）
// (2) 照会の失敗を「差分なし」に畳まないこと (3) 一覧に無い法令を「比べ済み」に数えないこと。

import { existsSync, readFileSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { extractLawIds, amendmentOf, summarize, diffLaw, verdictOf, buildSeen, parseArgs, SEEN_PATH } from "./sweep_law_revisions.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const results = [];
const t = (name, ok, expected, actual) => results.push({ name, ok, expected, actual });
const eq = (name, actual, expected) =>
  t(name, JSON.stringify(actual) === JSON.stringify(expected), expected, actual);

// ── 法令IDの抽出 ──
const facts = [
  { topic: "a", source: "https://laws.e-gov.go.jp/api/2/law_data/325AC0000000201" },
  { topic: "b", source: "325AC0000000201_20261124_508AC0000000023 と 411M50000100037" },
  { topic: "c", source: "404AC0000000051", recheck_suspended_on: "2026-09-13" },
];
const ids = extractLawIds(facts);
eq("A1 法律・省令の形のIDを拾う", [...ids.keys()].sort(), ["325AC0000000201", "411M50000100037", "508AC0000000023"]);
eq("A2 同じIDを引く項目の番号を全部持つ", ids.get("325AC0000000201"), [0, 1]);
eq("A3 停止中の項目は数えない", ids.has("404AC0000000051"), false);
eq("A4 1項目に同じIDが2回出ても番号は1回", extractLawIds([{ x: "325AC0000000201 325AC0000000201" }]).get("325AC0000000201"), [0]);
eq("A5 台帳が空なら空", extractLawIds([]).size, 0);

// ── 版IDの改正法 ──
eq("B1 版IDの末尾は改正法のID", amendmentOf("325AC0000000201_20261124_508AC0000000023"), "508AC0000000023");
eq("B2 形が違えば null", amendmentOf("325AC0000000201"), null);

// ── 版の一覧の比較 ──
const R = (id, date, status, updated = "2026-01-01T00:00:00") => ({ id, date, status, updated });
const base = [
  R("L_20270122_508AC0000000065", "2027-01-22", "UnEnforced"),
  R("L_20261126_508AC0000000023", "2026-11-26", "UnEnforced"),
  R("L_20260527_508AC0000000023", "2026-05-27", "CurrentEnforced"),
  R("L_20260401_507AC0000000068", "2026-04-01", "PreviousEnforced"),
];
const same = diffLaw(base, base.map((r) => ({ ...r })));
eq("C1 同じ一覧なら比べなくてよい", same.needsCompare, false);
eq("C2 同じ一覧なら追加も削除も無い", [same.added.length, same.removed.length], [0, 0]);

const withNew = diffLaw(base, [R("L_20270401_509AC0000000001", "2027-04-01", "UnEnforced"), ...base]);
eq("C3 新しい未施行の版は比べる", withNew.needsCompare, true);
eq("C4 新しい版を added に出す", withNew.added.map((r) => r.id), ["L_20270401_509AC0000000001"]);

// 11/29 の実例: 2026-11-26 施行のはずの版が、版IDごと 2026-11-24 の現行版に変わった
const shifted = diffLaw(base, [
  R("L_20270122_508AC0000000065", "2027-01-22", "UnEnforced"),
  R("L_20261124_508AC0000000023", "2026-11-24", "CurrentEnforced", "2026-11-24T13:35:08"),
  R("L_20260527_508AC0000000023", "2026-05-27", "PreviousEnforced", "2026-11-24T13:35:08"),
  R("L_20260401_507AC0000000068", "2026-04-01", "PreviousEnforced"),
]);
eq("C5 施行日が動いた版は比べる", shifted.needsCompare, true);
eq("C6 同じ改正法の入れ替わりを施行日の移動として出す", shifted.dateShifted.map((s) => [s.fromDate, s.toDate]), [["2026-11-26", "2026-11-24"]]);
eq("C7 前の現行版が過去の版になったのは状態の変化", shifted.statusChanged.map((s) => s.to), ["PreviousEnforced"]);
eq("C8 過去の版の本文の更新は数えない", shifted.textUpdated.length, 0);

const promoted = diffLaw(base, base.map((r) => r.id === "L_20261126_508AC0000000023" ? { ...r, status: "CurrentEnforced" } : r.status === "CurrentEnforced" ? { ...r, status: "PreviousEnforced" } : r));
eq("C9 比べ済みの未施行の版が現行になっただけなら比べなくてよい", promoted.needsCompare, false);
eq("C10 その状態の変化は出す", promoted.statusChanged.length, 2);

const edited = diffLaw(base, base.map((r) => r.status === "UnEnforced" && r.date === "2027-01-22" ? { ...r, updated: "2026-12-01T00:00:00" } : r));
eq("C11 未施行の版の本文が直されたら比べる", edited.needsCompare, true);
eq("C12 本文の更新を textUpdated に出す", edited.textUpdated.map((u) => u.id), ["L_20270122_508AC0000000065"]);

const oldAdded = diffLaw(base, [...base, R("L_20200101_502AC0000000001", "2020-01-01", "PreviousEnforced")]);
eq("C13 過去の版が増えただけなら比べなくてよい", oldAdded.needsCompare, false);

const removed = diffLaw(base, base.filter((r) => r.date !== "2027-01-22"));
eq("C14 消えた版を removed に出す", removed.removed.map((r) => r.id), ["L_20270122_508AC0000000065"]);

// ── まとめの判定 ──
const seenLaws = { A: { revisions: base }, B: { revisions: base } };
const ok = (revisions) => ({ ok: true, status: 200, revisions });
eq("D1 全部同じなら 0", verdictOf({ A: ok(base), B: ok(base) }, seenLaws).exitCode, 0);
eq("D2 1件でも新しい版があれば 1", verdictOf({ A: ok(base), B: ok([R("L_20270401_509AC0000000001", "2027-04-01", "UnEnforced"), ...base]) }, seenLaws).exitCode, 1);
eq("D3 版が消えただけでも 1（e-Gov が版を取り下げた）", verdictOf({ A: ok(base), B: ok(base.slice(1)) }, seenLaws).exitCode, 1);
eq("D4 照会の失敗は 2（差分なしに畳まない）", verdictOf({ A: ok(base), B: { ok: false, status: null } }, seenLaws).exitCode, 2);
eq("D5 失敗と差分が同時なら 2 を優先", verdictOf({ A: { ok: false, status: 500 }, B: ok(base.slice(1)) }, seenLaws).exitCode, 2);
eq("D6 404 は改正法なので数えない", verdictOf({ A: ok(base), B: ok(base), X: { ok: false, status: 404 } }, seenLaws).exitCode, 0);
eq("D7 一覧に無い法令は比べ済みと読まない（1）", verdictOf({ A: ok(base), B: ok(base), C: ok(base) }, seenLaws).exitCode, 1);
eq("D8 一覧に無い法令を baseline に出す", verdictOf({ A: ok(base), C: ok(base) }, seenLaws).baseline, ["C"]);
eq("D9 一覧が空なら全部 baseline", verdictOf({ A: ok(base) }, undefined).baseline, ["A"]);

// ── summarize（API の形） ──
eq("E1 API の版を id・date・status・updated に写す",
  summarize([{ law_revision_id: "x", amendment_enforcement_date: "2027-01-01", current_revision_status: "UnEnforced", updated: "u", law_title: "t" }]),
  [{ id: "x", date: "2027-01-01", status: "UnEnforced", updated: "u" }]);
eq("E2 版が無ければ空", summarize(undefined), []);

eq("D10 前回は版を返した法令が 404 なら改正法と読まず 2", verdictOf({ A: { ok: false, status: 404 }, B: ok(base) }, seenLaws).exitCode, 2);

// ── 書き込む一覧（比べていない差分を黙って取り込まない） ──
const newer = [R("L_20270401_509AC0000000001", "2027-04-01", "UnEnforced"), ...base];
{
  const { seen, pending } = buildSeen(seenLaws, { A: ok(base), B: ok(newer), C: ok(base), X: { ok: false, status: 404 } }, [], "2026-11-29");
  eq("H1 差分があって ack の無い法令は前回のまま残す", seen.laws.B.revisions.length, base.length);
  eq("H2 その法令を pending に出す", pending, ["B"]);
  eq("H3 一覧に無い法令（新しく台帳に載った法令）は載せる", Boolean(seen.laws.C), true);
  eq("H4 404 は not_base に入れる", seen.not_base, ["X"]);
  eq("H5 checked_on を書く", seen.checked_on, "2026-11-29");
}
{
  const { seen, pending } = buildSeen(seenLaws, { A: ok(base), B: ok(newer) }, ["B"], "2026-11-29");
  eq("H6 ack した法令は今回の版で上書きする", seen.laws.B.revisions.length, newer.length);
  eq("H7 ack で pending は空", pending, []);
}
{
  const { seen } = buildSeen(seenLaws, { A: { ok: false, status: null }, B: ok(base) }, [], "2026-11-29");
  eq("H8 照会に失敗した法令は前回のまま残す", seen.laws.A.revisions.length, base.length);
}

// ── 引数 ──
eq("F1 既定は書き込まない", parseArgs([]).write, false);
eq("F2 --write で書き込む", parseArgs(["--write"]).write, true);
eq("F3 --ack はカンマ区切りで複数", parseArgs(["--write", "--ack=A,B", "--ack=C"]).ack, ["A", "B", "C"]);
eq("F4 --ack が無ければ空", parseArgs(["--write"]).ack, []);

// ── 実データ: 一覧が実在し、台帳の法令をすべて覆っているか ──
// 覆っていないと、台帳に新しく載った法令が週次の突き合わせで「一覧に無い」のまま残り続ける
{
  eq("G1 版の一覧（state/law_revisions_seen.json）が実在する", existsSync(SEEN_PATH), true);
  if (existsSync(SEEN_PATH)) {
    const seen = JSON.parse(readFileSync(SEEN_PATH, "utf8"));
    const pipeline = JSON.parse(readFileSync(join(ROOT, "state", "pipeline.json"), "utf8"));
    const missing = [...extractLawIds(pipeline.facts_to_recheck).keys()]
      .filter((id) => !seen.laws?.[id] && !(seen.not_base ?? []).includes(id));
    eq("G2 checked_on が日付", /^\d{4}-\d{2}-\d{2}$/.test(seen.checked_on ?? ""), true);
    t("G3 台帳の法令IDはすべて一覧か not_base にある（台帳に法令を積んだ日は sweep_law_revisions.mjs --write を回す）", missing.length === 0, [], missing);
  }
}

const pass = results.filter((r) => r.ok).length;
for (const r of results.filter((r) => !r.ok)) {
  console.log(`[FAIL] ${r.name}: expected=${JSON.stringify(r.expected)} actual=${JSON.stringify(r.actual)}`);
}
console.log(`${pass}/${results.length} PASS`);
process.exit(pass === results.length ? 0 : 1);
