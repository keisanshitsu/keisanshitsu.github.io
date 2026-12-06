// 個人タクシーの申請資格の判定のテスト
// verify.mjs から毎回実行される。境界値を必ず含めること。
//
// 守らなければならないこと:
//   (1) 審査基準由来の定数（65歳・10年／5年／3年／2年・離職30日・資金の下限）と、日に直した値
//   (2) 年齢は誕生日の前日に上がる。65歳に達する日（誕生日の前日）からは申請できない。2月29日生まれ
//   (3) 35歳未満: 申請日を含む1つの勤務（同一の事業者）の日数。3,653日で満たし、3,652日で満たさない。会社を替えると数え直し
//   (4) 10年間無事故無違反: 最後の事故・違反が申請日の10年前の日以前なら満たす（翌日なら満たさない）
//   (5) 運転を専ら職業とした期間: 50%換算・重なりは高い率で1回・区域の限定（関東Ｂ．１．）・運行管理者は数えない
//   (6) 関東Ｂ．３．: 3年の窓で離れた日の合計30日まで継続とみなす（31日は満たさない）。申請日と窓の始まりで勤務中
//   (7) 関東Ｂ．４．: 35歳以上40歳未満でも、10年無事故無違反ならＣの要件で満たせる
//   (8) 25年・3年の窓の外の期間は数えない。3年以内に2年（731日）の境界
//   (9) 近畿は35歳以上を1区分にし、（２）②は継続を求めない
//   (10) 法令遵守: 処分期間の終わりが5年前以前／3年以内の違反・免停、1年前以前の1点以下1回のみなし
//   (11) 最短でいつ満たすか（今の勤務が続くとして）。区分が替わる日・Ｂ．４．の経路
//   (12) 入力の検証

import {
  BUREAUS,
  KINDS,
  NEED,
  AGE_LIMIT,
  LIFT_GAP_DAYS,
  yearsToDays,
  toDn,
  fromDn,
  addYears,
  reachDate,
  ageOn,
  windowStartLong,
  windowStartShort,
  union,
  totalLen,
  intersectLen,
  drivingHalfDays,
  taxiDays,
  sameEmployerDays,
  kantoContinuous3,
  noAccident10,
  shobunOk,
  violations3,
  evaluateAt,
  calculate,
} from "./calc.js";

const eq = (name, actual, expected) => ({
  name,
  ok: JSON.stringify(actual) === JSON.stringify(expected),
  expected,
  actual,
});

const D0 = "2026-12-06";
const d0 = toDn(D0);
const ds = (n) => fromDn(n); // 通日 → 文字列
// 行（通日で作る）
const row = (kind, s, e, inArea = true) => ({ kind, inArea, s, e });
// calculate の入力（文字列で作る）
const base = (over = {}) => ({
  bureau: "kanto",
  birth: "1980-04-01",
  applyDate: D0,
  license: "yes",
  rows: [],
  lastAccident: "",
  shobunEnd: "",
  violations: [],
  ...over,
});

export default function cases() {
  const t = [];

  // ── (1) 定数 ─────────────────────────
  t.push(eq("Ⅰ．２． 65歳未満", AGE_LIMIT, 65));
  t.push(eq("10年＝3,653日（365.25×10 の切り上げ）", NEED.y10, 3653));
  t.push(eq("5年＝1,827日", NEED.y5, 1827));
  t.push(eq("3年＝1,096日", NEED.y3, 1096));
  t.push(eq("2年＝731日", NEED.y2, 731));
  t.push(eq("yearsToDays(25) ＝ 9,132日", yearsToDays(25), 9132));
  t.push(eq("関東 細部取扱い Ⅰ．３． 離職30日", LIFT_GAP_DAYS, 30));
  t.push(eq("関東 Ⅰ．５． 設備資金80万円・運転資金80万円", BUREAUS.kanto.fundsNew, { equipment: 800000, operating: 800000 }));
  t.push(eq("近畿 Ⅰ．５． 設備資金70万円・運転資金70万円", BUREAUS.kinki.fundsNew, { equipment: 700000, operating: 700000 }));
  t.push(eq("近畿 Ⅳ．１．(2) 譲受は設備資金50万円", BUREAUS.kinki.fundsTransfer.equipment, 500000));
  t.push(eq("50%換算はトラック等だけ（タクシー・バスは100%、管理者は0）",
    Object.fromEntries(Object.entries(KINDS).map(([k, v]) => [k, v.rate])), { taxi: 2, manager: 0, bus: 2, other: 1 }));

  // ── (2) 日付と年齢 ─────────────────────────
  t.push(eq("addYears 2024-02-29 +1（next）→ 2025-03-01", fromDn(addYears(toDn("2024-02-29"), 1, "next")), "2025-03-01"));
  t.push(eq("addYears 2024-02-29 +1（prev）→ 2025-02-28", fromDn(addYears(toDn("2024-02-29"), 1, "prev")), "2025-02-28"));
  t.push(eq("満35歳に達する日は誕生日の前日（1991-12-07 生 → 2026-12-06）", fromDn(reachDate(toDn("1991-12-07"), 35)), "2026-12-06"));
  t.push(eq("2月29日生まれは平年の2月28日に達する（1960-02-29 → 2025-02-28 に65歳）", fromDn(reachDate(toDn("1960-02-29"), 65)), "2025-02-28"));
  t.push(eq("ageOn 誕生日の前々日は34歳", ageOn(toDn("1991-12-07"), toDn("2026-12-05")), 34));
  t.push(eq("ageOn 誕生日の前日は35歳", ageOn(toDn("1991-12-07"), toDn("2026-12-06")), 35));
  t.push(eq("ageOn 1月1日生まれは前年の12月31日に上がる", ageOn(toDn("1990-01-01"), toDn("2025-12-31")), 36));
  t.push(eq("ageOn 1月1日生まれの12月30日", ageOn(toDn("1990-01-01"), toDn("2025-12-30")), 35));
  {
    // 1961-12-08 生まれ: 2026-12-07 に65歳 → 申請できる最後の日は 2026-12-06
    const r1 = calculate(base({ birth: "1961-12-08", applyDate: "2026-12-06" }));
    t.push(eq("65歳に達する日の前日（2026-12-06）は65歳未満", r1.now.ageOk, true));
    t.push(eq("申請できる最後の日を返す", r1.lastDay, "2026-12-06"));
    const r2 = calculate(base({ birth: "1961-12-08", applyDate: "2026-12-07" }));
    t.push(eq("65歳に達する日（誕生日の前日 2026-12-07）は申請できない", r2.now.ageOk, false));
    t.push(eq("65歳の後は最短の日が無い", r2.earliest, null));
  }
  {
    const x = (birth) => evaluateAt({ bureau: "kanto", birth: toDn(birth), rows: [], lastAccident: null, shobunEnd: null, violations: [] }, d0);
    t.push(eq("区分: 35歳に達した日（1991-12-07 生）は Ｂ（35歳以上40歳未満）", x("1991-12-07").bracket, "35to40"));
    t.push(eq("区分: その翌日に生まれた人は Ａ（35歳未満）", x("1991-12-08").bracket, "u35"));
    t.push(eq("区分: 40歳に達した日（1986-12-07 生）は Ｃ", x("1986-12-07").bracket, "40plus"));
    t.push(eq("区分: 近畿は35歳以上を1区分", evaluateAt({ bureau: "kinki", birth: toDn("1986-12-07"), rows: [], lastAccident: null, shobunEnd: null, violations: [] }, d0).bracket, "35plus"));
  }

  // ── (3) 35歳未満の同一の事業者 ─────────────────────────
  t.push(eq("同一の事業者 3,653日で10年に届く", sameEmployerDays([row("taxi", d0 - 3652, null)], d0), 3653));
  {
    const mk = (startOffset, lastAccident = null) => evaluateAt(
      { bureau: "kanto", birth: toDn("1995-01-15"), rows: [row("taxi", d0 - startOffset, null)], lastAccident, shobunEnd: null, violations: [] }, d0);
    t.push(eq("Ａ．１． 3,653日 → 満たす", mk(3652).items.a1.ok, true));
    t.push(eq("Ａ．１． 3,652日 → 満たさない", mk(3651).items.a1.ok, false));
    t.push(eq("Ａ 3,653日・無事故 → 経歴を満たす", mk(3652).historyOk, true));
  }
  {
    // 6年＋5年と会社を替えた → 後ろの会社の5年だけ
    const rows = [row("taxi", d0 - 4100, d0 - 1900), row("taxi", d0 - 1899, null)];
    t.push(eq("Ａ．１． 会社を替えたら後ろの勤務だけを数える", sameEmployerDays(rows, d0), 1900));
    t.push(eq("Ａ．１． ほかの区域の勤務は数えない", sameEmployerDays([row("taxi", d0 - 4000, null, false)], d0), 0));
    t.push(eq("Ａ．１． 申請日より前に辞めた勤務は数えない", sameEmployerDays([row("taxi", d0 - 4000, d0 - 1)], d0), 0));
    t.push(eq("Ａ．１． バスの運転者は数えない", sameEmployerDays([row("bus", d0 - 4000, null)], d0), 0));
  }

  // ── (4) 10年間無事故無違反 ─────────────────────────
  {
    const tenAgo = addYears(d0, -10, "prev"); // 2016-12-06
    t.push(eq("10年前の日（2016-12-06）の事故 → 窓の外で満たす", noAccident10(tenAgo, d0), true));
    t.push(eq("その翌日（2016-12-07）の事故 → 満たさない", noAccident10(tenAgo + 1, d0), false));
    t.push(eq("事故・違反なし → 満たす", noAccident10(null, d0), true));
    t.push(eq("窓の始まり（違反を見る窓は長く）2028-02-29 の10年前は 2018-03-01 から", fromDn(windowStartLong(toDn("2028-02-29"), 10)), "2018-03-01"));
    t.push(eq("期間を見る窓は短く 2028-02-29 の3年前は 2025-03-02 から", fromDn(windowStartShort(toDn("2028-02-29"), 3)), "2025-03-02"));
    const r = calculate(base({ birth: "1995-01-15", rows: [{ kind: "taxi", area: "in", start: ds(d0 - 3652), end: "" }], violations: [{ date: "2017-03-01", type: "v1" }] }));
    t.push(eq("違反の欄の日も無事故無違反の判定に使う", r.now.items.a2.ok, false));
  }

  // ── (5) 運転を専ら職業とした期間 ─────────────────────────
  {
    t.push(eq("union は隣り合う区間をつなぐ", union([[1, 5], [6, 9], [12, 13]]), [[1, 9], [12, 13]]));
    t.push(eq("totalLen", totalLen([[1, 9], [12, 13]]), 11));
    t.push(eq("intersectLen", intersectLen([[1, 9]], [[5, 20]]), 5));
    // 100% 3,000日 ＋ 50% 1,306日 → 7,306 半日 ＝ 10年ちょうど
    const full = row("taxi", d0 - 2999, d0);
    const halfA = row("other", d0 - 2999 - 1306, d0 - 3000);
    const halfB = row("other", d0 - 2999 - 1305, d0 - 3000);
    t.push(eq("50%換算 3,000日＋1,306日×50% ＝ 7,306（2×3,653）", drivingHalfDays([full, halfA], d0, -Infinity, false).half2, 7306));
    t.push(eq("50%換算 3,000日＋1,305日×50% ＝ 7,305（足りない）", drivingHalfDays([full, halfB], d0, -Infinity, false).half2, 7305));
    // 重なり: トラックの期間がタクシーと重なったら100%で1回
    const over = drivingHalfDays([row("taxi", 100, 199), row("other", 150, 299)], 299, -Infinity, false);
    t.push(eq("重なった日は100%で1回（100日×2＋100日×1）", over.half2, 300));
    t.push(eq("重なり: 100%の日数", over.fullDays, 100));
    t.push(eq("重なり: 50%だけの日数", over.halfDays, 100));
    // 区域の限定（関東Ｂ．１．）
    const areaRows = [row("taxi", 100, 199, true), row("bus", 200, 299, false)];
    t.push(eq("関東Ｂ．１．はほかの区域を数えない", drivingHalfDays(areaRows, 299, -Infinity, true).half2, 200));
    t.push(eq("Ｃ．１．はほかの区域も数える", drivingHalfDays(areaRows, 299, -Infinity, false).half2, 400));
    t.push(eq("運行管理者・整備管理者は運転の期間に数えない", drivingHalfDays([row("manager", 100, 199)], 299, -Infinity, false).half2, 0));
    t.push(eq("運行管理者は3年以内のタクシーの期間に数える（適用２））", taxiDays([row("manager", 100, 199)], 299, -Infinity, true), 100));
    t.push(eq("運行管理者はＢ．２．のタクシー5年には数えない", taxiDays([row("manager", 100, 199)], 299, -Infinity, false), 0));
    t.push(eq("終了日が空の行は申請日まで", taxiDays([row("taxi", 100, null)], 299, -Infinity, false), 200));
    t.push(eq("申請日より後の期間は数えない", taxiDays([row("taxi", 100, 500)], 299, -Infinity, false), 200));
  }

  // ── (6) 関東Ｂ．３． 継続3年・離職30日 ─────────────────────────
  {
    const lo = d0 - NEED.y3 + 1;
    const gap = (g) => kantoContinuous3([row("taxi", lo - 10, lo + 99), row("taxi", lo + 100 + g, null)], d0);
    t.push(eq("Ｂ．３． 離職30日 → 継続とみなす", gap(30).ok, true));
    t.push(eq("Ｂ．３． 離職31日 → 継続とみなさない", gap(31).ok, false));
    t.push(eq("Ｂ．３． 離職日数を返す", gap(30).gap, 30));
    t.push(eq("Ｂ．３． 窓の始まりの日から勤務していれば満たす", kantoContinuous3([row("taxi", lo, null)], d0).ok, true));
    t.push(eq("Ｂ．３． 窓の始まりの翌日からでは満たさない（1,095日）", kantoContinuous3([row("taxi", lo + 1, null)], d0).ok, false));
    t.push(eq("Ｂ．３． 申請日に勤務していなければ満たさない", kantoContinuous3([row("taxi", lo - 100, d0 - 5)], d0).ok, false));
    t.push(eq("Ｂ．３． ほかの区域は数えない", kantoContinuous3([row("taxi", lo - 100, null, false)], d0).ok, false));
  }

  // ── (7) 関東Ｂ（35歳以上40歳未満）とＢ．４． ─────────────────────────
  {
    // 37歳。区域内のタクシー4年（Ｂ．２．の5年に足りない）＋ほかの区域のトラック14年
    const rows = [row("other", d0 - 6600, d0 - 1462, false), row("taxi", d0 - 1460, null)];
    const ev = (lastAccident) => evaluateAt({ bureau: "kanto", birth: toDn("1989-06-01"), rows, lastAccident, shobunEnd: null, violations: [] }, d0);
    t.push(eq("Ｂ: タクシー1,461日 → Ｂ．２．を満たさない", ev(null).items.b2.ok, false));
    t.push(eq("Ｂ．４．: 10年無事故無違反 ＋ Ｃ．１．・Ｃ．２． → 満たす", ev(null).historyOk, true));
    t.push(eq("Ｂ．４．の経路で満たしたことを返す", ev(null).route, "B4"));
    t.push(eq("Ｂ．４．: 5年前に違反があれば使えない", ev(d0 - 1800).historyOk, false));
  }

  // ── (8) 25年・3年の窓 ─────────────────────────
  {
    const lo25 = windowStartShort(d0, 25);
    const c1 = (s) => drivingHalfDays([row("taxi", s, s + 999)], d0, lo25, false).fullDays;
    t.push(eq("Ｃ．１． 25年の窓の始まりからは数える", c1(lo25), 1000));
    t.push(eq("Ｃ．１． 窓の始まりの前日は数えない", c1(lo25 - 1), 999));
    // 判定（evaluateAt）が使う窓も25年であること（窓を広げる欠陥を注入して見逃したので足した）
    const ev25 = evaluateAt({ bureau: "kanto", birth: toDn("1970-01-01"), rows: [row("taxi", lo25 - 500, lo25 + 999, false)], lastAccident: null, shobunEnd: null, violations: [] }, d0);
    t.push(eq("Ｃ．１． 判定も25年の窓の外の500日を数えない", ev25.items.c1.fullDays, 1000));
    t.push(eq("Ｃ．１． 判定の窓の始まりは 2001-12-07", fromDn(ev25.items.c1.from), "2001-12-07"));
    const lo3 = windowStartShort(d0, 3);
    t.push(eq("Ｃ．２． 3年の窓の始まりは 2023-12-07", fromDn(lo3), "2023-12-07"));
    const ev = (days) => evaluateAt({ bureau: "kanto", birth: toDn("1975-01-01"), rows: [row("taxi", lo3, lo3 + days - 1), row("other", d0 - 9000, d0 - 1500, false)], lastAccident: null, shobunEnd: null, violations: [] }, d0);
    t.push(eq("Ｃ．２． 3年以内に731日 → 満たす", ev(731).items.c2.ok, true));
    t.push(eq("Ｃ．２． 730日 → 満たさない", ev(730).items.c2.ok, false));
  }

  // ── (9) 近畿 ─────────────────────────
  {
    // 37歳。区域内のタクシー2年（間に半年空く）＋ほかの区域のトラック18年
    const rows = [
      row("other", d0 - 7700, d0 - 1100, false),
      row("taxi", d0 - 1090, d0 - 700),
      row("taxi", d0 - 520, null),
    ];
    const ev = (bureau) => evaluateAt({ bureau, birth: toDn("1989-06-01"), rows, lastAccident: d0 - 100, shobunEnd: null, violations: [] }, d0);
    t.push(eq("近畿（２）②は継続を求めない（391日＋521日＝912日）", ev("kinki").items.c2.value, 912));
    t.push(eq("近畿 37歳・タクシー2年半・トラック18年 → 満たす", ev("kinki").historyOk, true));
    t.push(eq("関東は同じ人がＢ（区域内10年・タクシー5年・継続3年）で満たさない", ev("kanto").historyOk, false));
  }

  // ── (10) 法令遵守 ─────────────────────────
  {
    const fiveAgo = addYears(d0, -5, "prev");
    t.push(eq("処分期間の終わりが5年前の日 → 満たす", shobunOk(fiveAgo, d0), true));
    t.push(eq("その翌日 → 満たさない", shobunOk(fiveAgo + 1, d0), false));
    const oneAgo = addYears(d0, -1, "prev");
    t.push(eq("1点の違反が1年前の日 → みなしで満たす", violations3([{ d: oneAgo, type: "v1" }], d0).ok, true));
    t.push(eq("みなしを使ったことを返す", violations3([{ d: oneAgo, type: "v1" }], d0).forgiven, true));
    t.push(eq("1点の違反が1年前の翌日 → 満たさない", violations3([{ d: oneAgo + 1, type: "v1" }], d0).ok, false));
    t.push(eq("点数の付かない違反も1回はみなし", violations3([{ d: oneAgo - 200, type: "v0" }], d0).ok, true));
    t.push(eq("2点以上の違反はみなさない", violations3([{ d: oneAgo - 200, type: "v2" }], d0).ok, false));
    t.push(eq("1点の違反2回 → 満たさない（1回に限る）", violations3([{ d: oneAgo - 200, type: "v1" }, { d: oneAgo - 100, type: "v0" }], d0).ok, false));
    t.push(eq("免停 → 満たさない", violations3([{ d: oneAgo - 200, type: "stop" }], d0).ok, false));
    const lo = windowStartLong(d0, 3);
    t.push(eq("3年の窓の始まりの日の2点 → 満たさない", violations3([{ d: lo, type: "v2" }], d0).ok, false));
    t.push(eq("その前日の2点 → 窓の外で満たす", violations3([{ d: lo - 1, type: "v2" }], d0).ok, true));
    t.push(eq("申請日の後の違反も満たさない（申請日以降）", violations3([{ d: d0 + 3, type: "v0" }], d0).ok, false));
  }

  // ── (11) 最短でいつ満たすか ─────────────────────────
  {
    // 45歳・関東。区域内のタクシーを1年前から続けている。ほかの運転経歴なし → Ｃ．１．の10年（3,653日）で満たす
    const s = d0 - 365;
    const r = calculate(base({ birth: "1981-05-20", rows: [{ kind: "taxi", area: "in", start: ds(s), end: "" }] }));
    t.push(eq("いまは満たさない", r.now.ok, false));
    t.push(eq("最短の日 ＝ 始めた日＋3,652日", r.earliest && r.earliest.date, ds(s + 3652)));
  }
  {
    // 33歳・関東。ほかの区域のトラック8年（2,922日）。区域内のタクシーを 2026-12-01 から。
    // 35〜39歳はＢ．４．（無事故10年）でＣの要件: 2×タクシー＋2,922 ≥ 7,306 → タクシー2,192日
    const s = toDn("2026-12-01");
    const input = base({
      birth: "1993-06-10",
      rows: [
        { kind: "other", area: "other", start: "2015-04-01", end: "2023-03-31" },
        { kind: "taxi", area: "in", start: "2026-12-01", end: "" },
      ],
    });
    const r = calculate(input);
    t.push(eq("トラック8年は2,922日", toDn("2023-03-31") - toDn("2015-04-01") + 1, 2922));
    t.push(eq("関東 33歳 → 最短はＢ．４．の経路で タクシー2,192日目", r.earliest && r.earliest.date, ds(s + 2191)));
    t.push(eq("関東 最短の日の経路", r.earliest && r.earliest.route, "B4"));
    t.push(eq("関東 最短の日の区分は35歳以上40歳未満", r.earliest && r.earliest.bracket, "35to40"));
    const k = calculate({ ...input, bureau: "kinki" });
    t.push(eq("近畿 同じ人も同じ日（35歳以上の区分）", k.earliest && k.earliest.date, ds(s + 2191)));
    t.push(eq("近畿 最短の日の区分", k.earliest && k.earliest.bracket, "35plus"));
    // 違反があると最短の日が後ろへずれる（2点の違反が 2026-03-01 → 3年の窓を出るのは 2029-03-01）
    const v = calculate({ ...input, bureau: "kinki", violations: [{ date: "2026-03-01", type: "v2" }] });
    t.push(eq("近畿 違反があっても経歴で決まる日が後なら同じ日", v.earliest && v.earliest.date, ds(s + 2191)));
    const v2 = calculate({ ...input, bureau: "kinki", rows: [...input.rows.slice(0, 1), { kind: "taxi", area: "in", start: "2021-01-01", end: "" }], violations: [{ date: "2026-03-01", type: "v2" }] });
    t.push(eq("近畿 経歴は足りても、2点の違反が3年の窓を出る 2029-03-01 まで満たさない", v2.earliest && v2.earliest.date, "2029-03-01"));
  }
  {
    const r = calculate(base({ birth: "1995-01-15", rows: [{ kind: "taxi", area: "in", start: ds(d0 - 3652), end: "" }] }));
    t.push(eq("申請日に満たすなら最短の日は申請日", r.earliest && r.earliest.date, D0));
    t.push(eq("二種免許ありで、申請日の時点で満たす", r.eligibleNow, true));
    const nl = calculate(base({ birth: "1995-01-15", license: "no", rows: [{ kind: "taxi", area: "in", start: ds(d0 - 3652), end: "" }] }));
    t.push(eq("二種免許が無ければ申請日の時点で満たさない", nl.eligibleNow, false));
  }
  {
    // 続けている勤務が無いと、年数は増えない → 65歳まで満たさない
    const r = calculate(base({ birth: "1970-01-01", rows: [{ kind: "taxi", area: "in", start: "2020-01-01", end: "2024-12-31" }] }));
    t.push(eq("辞めた後は最短の日が無い", r.earliest, null));
    t.push(eq("続けている勤務が無いことを返す", r.ongoing, false));
  }

  // ── (12) 入力の検証 ─────────────────────────
  t.push(eq("生年月日が無い → エラー", calculate(base({ birth: "" })).ok, false));
  t.push(eq("2月30日 → エラー", calculate(base({ applyDate: "2026-02-30" })).ok, false));
  t.push(eq("申請する日が生年月日より前 → エラー", calculate(base({ applyDate: "1979-01-01" })).ok, false));
  t.push(eq("運輸局が不正 → エラー", calculate(base({ bureau: "chubu" })).ok, false));
  t.push(eq("辞めた日が始めた日より前 → エラー", calculate(base({ rows: [{ kind: "taxi", area: "in", start: "2020-01-01", end: "2019-01-01" }] })).ok, false));
  t.push(eq("種類が不正 → エラー", calculate(base({ rows: [{ kind: "kei", area: "in", start: "2020-01-01", end: "" }] })).ok, false));
  t.push(eq("空の行は無視する", calculate(base({ rows: [{ kind: "taxi", area: "in", start: "", end: "" }] })).rowsCount, 0));
  t.push(eq("違反の種類が不正 → エラー", calculate(base({ violations: [{ date: "2025-01-01", type: "v9" }] })).ok, false));
  t.push(eq("経歴の始めた日が生年月日より前 → エラー", calculate(base({ rows: [{ kind: "taxi", area: "in", start: "1970-01-01", end: "" }] })).ok, false));

  return t;
}
