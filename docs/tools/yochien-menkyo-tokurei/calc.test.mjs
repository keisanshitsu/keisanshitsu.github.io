// 保育士の幼稚園教諭免許の特例（3年かつ4,320時間）の判定のテスト
// verify.mjs から毎回実行される。境界値を必ず含めること。
//
// 守らなければならないこと:
//   (1) 省令・Q&A・通知由来の定数（36か月・4,320時間・24か月・2,880時間・8単位/6単位・期限3つ）
//   (2) 暦の満の月数（応当日の前日・応当日の無い月は末日）。Q&A 2-2 の例 2027-04-01〜2030-03-31 で36か月
//   (3) 年数と時間の両方が要る。ちょうど 4,320時間・ちょうど36か月は満たす。1分・1日足りなければ満たさない
//   (4) 端数の日を30日で1か月として足せば届くときだけ「境界」（35か月30日は境界・35か月29日は満たさない）
//   (5) 基礎資格を取る前は数えない（合計時間は日数で按分）。一種は学士と保育士の遅いほうから
//   (6) 対象外の施設は数えない。重なった期間は在職年数で1回だけ・時間は足して重なりを知らせる
//   (7) 6単位: 5年かつ7,200時間ちょうどの幼保連携型は満たす。必要条件を満たしても充て方で届かない組み合わせは通さない
//   (8) 見込み: 週あたりの時間で延ばして届く日（時間で決まる日・月数で決まる日・20年で届かない）
//   (9) 入力の検証
//   (10) 本文の条文引用が calc.js の定数と食い違わないこと

import { readFileSync } from "node:fs";
import {
  MIN_MONTHS, MIN_MINUTES, YOHO_MONTHS, YOHO_MINUTES, UNITS, DEADLINE, CONSULT_BEFORE, KANJI_SHIDO_UNTIL,
  FACILITIES, parseDate, formatDate, periodEnd, fullMonths, mergeIntervals, tenure, evaluate, project, calculate,
  formatTenure, formatHours,
} from "./calc.js";

const eq = (name, actual, expected) => ({
  name,
  ok: JSON.stringify(actual) === JSON.stringify(expected),
  expected: JSON.stringify(expected),
  actual: JSON.stringify(actual),
});
const D = parseDate;
const F = (n) => (n === null || n === undefined ? n : formatDate(n));

// 1行だけの入力を作る
function one(row, extra = {}) {
  return calculate({ asOf: "2030-03-31", hoikushiDate: "2020-03-20", degree: "before", rows: [row], ...extra });
}
const R = (res, k = 0) => res.licenses[k].result;

export default function cases() {
  const t = [];

  // ── (1) 定数 ─────────────────────────
  t.push(eq("最低在職年数 3年＝36か月（附則第10項の表 第二欄「三」）", MIN_MONTHS, 36));
  t.push(eq("勤務時間 4,320時間＝259,200分（同「勤務時間の合計が四千三百二十時間以上」）", MIN_MINUTES, 259200));
  t.push(eq("幼保連携型 2年＝24か月（備考四「二年以上」）", YOHO_MONTHS, 24));
  t.push(eq("幼保連携型 2,880時間＝172,800分（備考四「二千八百八十時間以上」）", YOHO_MINUTES, 172800));
  t.push(eq("単位 8・6（第三欄「八」・備考四で2単位をみなす）", UNITS, { base: 8, reduced: 6 }));
  t.push(eq("特例の期限 2030-03-31（Q&A 2-1）", DEADLINE, "2030-03-31"));
  t.push(eq("相談の目安 期限の半年前（Q&A 2-2）", CONSULT_BEFORE, "2029-09-30"));
  t.push(eq("主幹・指導保育教諭の特例は 2027-03-31 まで（通知）", KANJI_SHIDO_UNTIL, "2027-03-31"));
  t.push(eq("対象の施設10種・対象外5種（附則第8項・Q&A 3-1・3-14）",
    [Object.values(FACILITIES).filter((f) => f.eligible).length, Object.values(FACILITIES).filter((f) => !f.eligible).length], [10, 5]));
  t.push(eq("家庭的保育・居宅訪問型は対象外（Q&A 3-14）", FACILITIES.katei.eligible, false));
  t.push(eq("小規模保育C型は対象外・A型B型は対象（Q&A 3-1(c)）", [FACILITIES.shokibo_c.eligible, FACILITIES.shokibo.eligible], [false, true]));

  // ── (2) 日付と暦の月数 ─────────────────
  t.push(eq("平年の2月29日は不正", D("2027-02-29"), null));
  t.push(eq("うるう年の2月29日は正しい", F(D("2028-02-29")), "2028-02-29"));
  t.push(eq("形の違う日付は不正", [D("2027/04/01"), D(""), D("2027-13-01")], [null, null, null]));
  t.push(eq("4月1日から36か月は 2030-03-31 に満了", F(periodEnd(D("2027-04-01"), 36)), "2030-03-31"));
  t.push(eq("1月31日から1か月は2月末日（平年 2/28）", F(periodEnd(D("2027-01-31"), 1)), "2027-02-28"));
  t.push(eq("1月31日から1か月は2月末日（うるう年 2/29）", F(periodEnd(D("2028-01-31"), 1)), "2028-02-29"));
  t.push(eq("1月28日から1か月は 2/27（応当日の前日）", F(periodEnd(D("2027-01-28"), 1)), "2027-02-27"));
  t.push(eq("0か月は開始日の前日", F(periodEnd(D("2027-04-01"), 0)), "2027-03-31"));
  t.push(eq("Q&A 2-2 の例 2027-04-01〜2030-03-31 は36か月0日", fullMonths(D("2027-04-01"), D("2030-03-31")), { months: 36, days: 0 }));
  t.push(eq("1日短いと35か月30日", fullMonths(D("2027-04-01"), D("2030-03-30")), { months: 35, days: 30 }));
  t.push(eq("1月31日〜2月28日（平年）は1か月0日", fullMonths(D("2027-01-31"), D("2027-02-28")), { months: 1, days: 0 }));
  t.push(eq("1月31日〜2月27日は0か月28日", fullMonths(D("2027-01-31"), D("2027-02-27")), { months: 0, days: 28 }));
  t.push(eq("1日だけは0か月1日", fullMonths(D("2027-04-01"), D("2027-04-01")), { months: 0, days: 1 }));
  t.push(eq("重なりと隣り合う日をつなぐ",
    mergeIntervals([{ start: 10, end: 20 }, { start: 15, end: 30 }, { start: 31, end: 40 }, { start: 50, end: 60 }]),
    [{ start: 10, end: 40 }, { start: 50, end: 60 }]));
  t.push(eq("区間ごとに満の月数を出して合計する（端数の日は足すだけ）",
    tenure([{ start: D("2020-04-01"), end: D("2021-09-15") }, { start: D("2022-01-01"), end: D("2023-07-15") }]),
    { months: 35, days: 30, totalDays: 533 + 561, segments: 2 }));

  // ── (3) Q&A 2-2 の例と、時間・月数のちょうど ─────────
  {
    const r = R(one({ type: "hoikusho", start: "2027-04-01", end: "2030-03-31", weeklyHours: "30" }, { hoikushiDate: "2027-03-20" }));
    t.push(eq("Q&A 2-2 の例（週30時間）: 36か月・floor(1800×1096÷7)＝281,828分で満たす",
      [r.months, r.days, r.minutes, r.main], [36, 0, 281828, "met"]));
  }
  {
    const r = R(one({ type: "hoikusho", start: "2027-04-01", end: "2030-03-31", totalHours: "4320" }, { hoikushiDate: "2027-03-20" }));
    t.push(eq("ちょうど4,320時間は満たす（以上）", [r.minutes, r.hoursOk, r.main], [259200, true, "met"]));
  }
  {
    const r = R(one({ type: "hoikusho", start: "2027-04-01", end: "2030-03-31", totalHours: "4319.5" }, { hoikushiDate: "2027-03-20" }));
    t.push(eq("4,319.5時間は満たさない（あと30分）", [r.hoursOk, r.shortMinutes, r.main], [false, 30, "not"]));
  }
  {
    const r = R(one({ type: "hoikusho", start: "2027-04-01", end: "2030-03-30", totalHours: "5000" }, { asOf: "2030-03-30", hoikushiDate: "2027-03-20" }));
    t.push(eq("1日短い（35か月30日）は時間が足りても境界", [r.months, r.days, r.monthsOk, r.monthsBoundary, r.main], [35, 30, false, true, "boundary"]));
  }
  {
    const r = R(one({ type: "hoikusho", start: "2027-04-01", end: "2030-03-29", totalHours: "5000" }, { asOf: "2030-03-29", hoikushiDate: "2027-03-20" }));
    t.push(eq("2日短い（35か月29日）は境界でもない", [r.months, r.days, r.monthsBoundary, r.main, r.shortMonths], [35, 29, false, "not", 1]));
  }
  {
    const r = R(one({ type: "hoikusho", start: "2027-04-01", end: "2030-03-30", totalHours: "4000" }, { asOf: "2030-03-30", hoikushiDate: "2027-03-20" }));
    t.push(eq("境界の月数でも時間が足りなければ満たさない", r.main, "not"));
  }
  {
    const res = calculate({ asOf: "2025-06-30", hoikushiDate: "2019-03-20", degree: "before", rows: [
      { type: "hoikusho", start: "2020-04-01", end: "2021-09-15", totalHours: "2500" },
      { type: "shokibo", start: "2022-01-01", end: "2023-07-15", totalHours: "2500" },
    ] });
    t.push(eq("2か所の端数 15日＋15日＝30日で境界", [R(res).months, R(res).days, R(res).main], [35, 30, "boundary"]));
  }
  {
    const r = R(one({ type: "hoikusho", start: "2020-04-01", end: "2030-03-31", totalHours: "4000" }));
    t.push(eq("年数が10年あっても時間が足りなければ満たさない", [r.monthsOk, r.hoursOk, r.main, r.shortMinutes], [true, false, "not", 320 * 60]));
  }

  // ── (5) 基礎資格の前を除く・一種と二種 ─────────────
  {
    const res = one({ type: "hoikusho", start: "2020-04-01", end: "2030-03-31", totalHours: "3653" }, { hoikushiDate: "2025-04-01" });
    const c = R(res).counted[0];
    // 2020-04-01〜2030-03-31 は 3,652日、2025-04-01〜2030-03-31 は 1,826日 → 3653時間×1826÷3652＝1826.5時間
    t.push(eq("保育士資格の前を除き、合計時間は日数で按分（切り捨て）",
      [F(c.start), c.days, c.minutes, c.clipped, c.prorated, R(res).months], ["2025-04-01", 1826, Math.floor((3653 * 60 * 1826) / 3652), true, true, 60]));
  }
  {
    const res = one({ type: "hoikusho", start: "2020-04-01", end: "2024-03-31", weeklyHours: "30" }, { hoikushiDate: "2024-04-01" });
    t.push(eq("全部が資格の前なら0", [R(res).months, R(res).minutes, R(res).counted[0].days], [0, 0, 0]));
  }
  {
    const res = one({ type: "hoikusho", start: "2020-04-01", end: "2026-03-31", weeklyHours: "30" },
      { asOf: "2026-03-31", hoikushiDate: "2020-03-20", degree: "after", gakushiDate: "2024-03-20" });
    t.push(eq("学士を後に得たら一種は学士の日から・二種は保育士の日から",
      [res.licenses.map((l) => [l.kind, F(l.basis)]), R(res, 0).months, R(res, 1).months, R(res, 0).main, R(res, 1).main],
      [[["一種", "2024-03-20"], ["二種", "2020-03-20"]], 24, 72, "not", "met"]));
  }
  {
    const res = one({ type: "hoikusho", start: "2020-04-01", end: "2026-03-31", weeklyHours: "30" },
      { asOf: "2026-03-31", hoikushiDate: "2020-03-20", degree: "after", gakushiDate: "2019-03-20" });
    t.push(eq("「後に得た」でも学士の日が保育士より前なら一種・二種は同じ数え始め", res.licenses.map((l) => l.kind), ["一種・二種"]));
  }
  t.push(eq("学士が無ければ二種だけ", one({ type: "hoikusho", start: "2027-04-01", end: "2030-03-31", weeklyHours: "30" }, { degree: "none" }).licenses.map((l) => l.kind), ["二種"]));

  // ── (6) 対象外・重なり ─────────────────
  {
    const res = calculate({ asOf: "2030-03-31", hoikushiDate: "2020-03-20", degree: "before", rows: [
      { type: "katei", start: "2020-04-01", end: "2030-03-31", weeklyHours: "40" },
    ] });
    t.push(eq("家庭的保育は数えない", [R(res).months, R(res).minutes, res.ineligible.length, res.ineligible[0].n], [0, 0, 1, 1]));
  }
  {
    const res = calculate({ asOf: "2030-03-31", hoikushiDate: "2020-03-20", degree: "before", rows: [
      { type: "hoikusho", start: "2027-04-01", end: "2030-03-31", totalHours: "3000" },
      { type: "ninkagai", start: "2028-04-01", end: "2029-03-31", totalHours: "1400" },
    ] });
    const r = R(res);
    t.push(eq("重なった期間: 月数は1回・時間は足す・重なりを知らせる", [r.months, r.minutes, r.overlap, r.main], [36, 4400 * 60, true, "met"]));
  }
  {
    const res = calculate({ asOf: "2030-03-31", hoikushiDate: "2020-03-20", degree: "before", rows: [
      { type: "hoikusho", start: "2027-04-01", end: "2028-03-31", totalHours: "1440" },
      { type: "yochien", start: "2028-04-01", end: "2030-03-31", totalHours: "2880" },
    ] });
    const r = R(res);
    t.push(eq("隣り合う2か所は1つの区間として36か月・重なりなし", [r.months, r.days, r.segments, r.overlap, r.main], [36, 0, 1, false, "met"]));
  }

  // ── (7) 6単位（備考四） ──────────────────
  {
    const r = R(one({ type: "yoho", kyoyu: true, start: "2021-04-01", end: "2026-03-31", totalHours: "7200" }, { asOf: "2026-03-31" }));
    t.push(eq("幼保連携型で5年かつ7,200時間ちょうどは6単位", [r.months, r.yohoMonths, r.minutes, r.six], [60, 60, 432000, "met"]));
  }
  {
    const r = R(one({ type: "yoho", kyoyu: true, start: "2021-04-01", end: "2026-03-31", totalHours: "7199" }, { asOf: "2026-03-31" }));
    t.push(eq("7,199時間は6単位にならない（8単位は満たす）", [r.main, r.six], ["met", "not"]));
  }
  {
    const r = R(one({ type: "yoho", kyoyu: true, start: "2021-05-01", end: "2026-03-31", totalHours: "8000" }, { asOf: "2026-03-31" }));
    t.push(eq("59か月は6単位にならない", [r.months, r.six], [59, "not"]));
  }
  {
    const r = R(one({ type: "yoho", kyoyu: false, start: "2021-04-01", end: "2026-03-31", totalHours: "8000" }, { asOf: "2026-03-31" }));
    t.push(eq("保育教諭等の印が無ければ6単位の期間に数えない", [r.yohoMonths, r.six], [0, "not"]));
  }
  {
    const r = R(one({ type: "hoikusho", kyoyu: true, start: "2021-04-01", end: "2026-03-31", totalHours: "8000" }, { asOf: "2026-03-31" }));
    t.push(eq("保育所の行に保育教諭等の印を付けても数えない", [r.yohoMonths, r.six], [0, "not"]));
  }
  {
    // 幼保 30か月・3,000時間＋保育所 30か月・4,200時間＝60か月・7,200時間。必要条件は満たすが、
    // 2,880時間を取り出すには幼保の 28.8か月が要り、残りが 31.2か月で36か月に届かない
    const res = calculate({ asOf: "2026-03-31", hoikushiDate: "2020-03-20", degree: "before", rows: [
      { type: "hoikusho", start: "2021-04-01", end: "2023-09-30", totalHours: "4200" },
      { type: "yoho", kyoyu: true, start: "2023-10-01", end: "2026-03-31", totalHours: "3000" },
    ] });
    const r = R(res);
    t.push(eq("合計5年かつ7,200時間でも、幼保の時間が薄ければ充て方で届かない（allocation）",
      [r.months, r.minutes, r.yohoMonths, r.yohoMinutes, r.main, r.six], [60, 432000, 30, 180000, "met", "allocation"]));
  }
  {
    const res = calculate({ asOf: "2026-03-31", hoikushiDate: "2020-03-20", degree: "before", rows: [
      { type: "hoikusho", start: "2021-04-01", end: "2024-03-31", totalHours: "4320" },
      { type: "yoho", kyoyu: true, start: "2024-04-01", end: "2026-03-31", totalHours: "2880" },
    ] });
    t.push(eq("保育所3年4,320時間＋幼保2年2,880時間ちょうどは6単位", R(res).six, "met"));
  }
  {
    // 時間の制約: 幼保 36か月・2,900時間＋保育所 24か月・4,300時間。2,880時間を取り出すのに幼保 35.75か月、
    // 残りの時間 4,320時間は足りるが月数 24.25か月が足りない
    const res = calculate({ asOf: "2026-03-31", hoikushiDate: "2020-03-20", degree: "before", rows: [
      { type: "yoho", kyoyu: true, start: "2021-04-01", end: "2024-03-31", totalHours: "2900" },
      { type: "hoikusho", start: "2024-04-01", end: "2026-03-31", totalHours: "4300" },
    ] });
    t.push(eq("幼保の時間が薄く2年分では2,880時間に届かないと6単位にならない", R(res).six, "allocation"));
  }
  {
    // 逆向き: 幼保 24か月・4,000時間（濃い）＋保育所 36か月・3,200時間。2年の側に幼保の24か月をすべて充てると
    // 4,000時間を持っていかれ、残りの3年が 3,200時間で 4,320時間に届かない
    const res = calculate({ asOf: "2026-03-31", hoikushiDate: "2020-03-20", degree: "before", rows: [
      { type: "hoikusho", start: "2021-04-01", end: "2024-03-31", totalHours: "3200" },
      { type: "yoho", kyoyu: true, start: "2024-04-01", end: "2026-03-31", totalHours: "4000" },
    ] });
    const r = R(res);
    t.push(eq("幼保の時間が濃く、充てると3年の側の時間が足りないと6単位にならない",
      [r.months, r.minutes, r.yohoMonths, r.six], [60, 432000, 24, "allocation"]));
  }

  // ── (8) 見込み ─────────────────────
  {
    const res = calculate({ asOf: "2026-11-30", hoikushiDate: "2024-03-20", degree: "none", rows: [
      { type: "hoikusho", start: "2024-04-01", ongoing: true, weeklyHours: "18" },
    ] });
    const L = res.licenses[0];
    // 4,320時間÷18時間×7＝1,680日。2024-04-01 から数えて1,680日目は 2028-11-05
    t.push(eq("週18時間（週3日×6時間）は時間で決まり 2028-11-05 に届く", [L.result.main, F(L.projection.main), L.projection.six], ["not", "2028-11-05", undefined]));
  }
  {
    const res = calculate({ asOf: "2026-11-30", hoikushiDate: "2026-03-20", degree: "none", rows: [
      { type: "hoikusho", start: "2026-04-01", ongoing: true, weeklyHours: "40" },
    ] });
    t.push(eq("週40時間は月数で決まり、36か月の満了日 2029-03-31 に届く", F(res.licenses[0].projection.main), "2029-03-31"));
  }
  {
    const res = calculate({ asOf: "2026-11-30", hoikushiDate: "2026-03-20", degree: "none", rows: [
      { type: "hoikusho", start: "2026-04-01", ongoing: true, weeklyHours: "0.5" },
    ] });
    t.push(eq("週0.5時間は20年で届かない（null）", res.licenses[0].projection.main, null));
  }
  {
    const res = calculate({ asOf: "2026-11-30", hoikushiDate: "2024-03-20", degree: "none", rows: [
      { type: "hoikusho", start: "2024-04-01", ongoing: true, totalHours: "2400" },
    ] });
    // これまでの平均で延ばす: 2024-04-01〜2026-11-30 は 974日・2,400時間。残り 1,920時間に 1,920×974÷2400＝779.2日
    const p = res.licenses[0].projection.main;
    const ext = p - D("2026-11-30");
    t.push(eq("合計だけの勤務中の行は、これまでの1日あたりの平均で延ばす（780日後）", ext, 780));
  }
  {
    const res = calculate({ asOf: "2026-11-30", hoikushiDate: "2024-03-20", degree: "none", rows: [
      { type: "hoikusho", start: "2024-04-01", ongoing: true, totalHours: "2000" },
    ] });
    // 残り 2,320時間 × 974日 ÷ 2,000時間 ＝ 1,129.84日 → 1,130日後（平均の分母を1日ずらすと 1,131日）
    t.push(eq("平均の分母は勤務した日数（974日）。1,130日後に届く", res.licenses[0].projection.main - D("2026-11-30"), 1130));
  }
  {
    const res = one({ type: "hoikusho", start: "2027-04-01", ongoing: true, weeklyHours: "30" }, { hoikushiDate: "2027-03-20" });
    t.push(eq("既に満たしていて6単位の見込みも無ければ見込みは出さない", res.licenses[0].projection, null));
  }
  {
    const res = calculate({ asOf: "2026-11-30", hoikushiDate: "2020-03-20", degree: "before", rows: [
      { type: "hoikusho", start: "2021-04-01", end: "2024-03-31", totalHours: "4320" },
      { type: "yoho", kyoyu: true, start: "2025-04-01", ongoing: true, weeklyHours: "30" },
    ] });
    const L = res.licenses[0];
    // 幼保は 2025-04-01 から。24か月の満了は 2027-03-31（730日・時間は 30×730÷7＝3,128時間で足りる）
    t.push(eq("8単位は満たしていて、勤務中の幼保で6単位に届く日を出す", [L.result.main, L.projection.main, F(L.projection.six)], ["met", undefined, "2027-03-31"]));
  }

  // ── (9) 入力の検証 ─────────────────────
  const errs = (input) => { const r = calculate(input); return r.ok ? [] : r.errors; };
  const base = { asOf: "2026-11-30", hoikushiDate: "2020-03-20", degree: "before" };
  t.push(eq("保育士資格の日が無い", errs({ ...base, hoikushiDate: "", rows: [{ type: "hoikusho", start: "2021-04-01", end: "2022-03-31", weeklyHours: "30" }] }).length > 0, true));
  t.push(eq("基準日が無い", errs({ ...base, asOf: "", rows: [{ type: "hoikusho", start: "2021-04-01", end: "2022-03-31", weeklyHours: "30" }] }).length > 0, true));
  t.push(eq("学士を後に得たのに日付が無い", errs({ ...base, degree: "after", gakushiDate: "", rows: [{ type: "hoikusho", start: "2021-04-01", end: "2022-03-31", weeklyHours: "30" }] }).length > 0, true));
  t.push(eq("勤務先が1行も無い", errs({ ...base, rows: [{}, {}] }), ["勤務先を1行以上入れてください。"]));
  t.push(eq("始めた日が終えた日より後", errs({ ...base, rows: [{ type: "hoikusho", start: "2022-04-01", end: "2022-03-31", weeklyHours: "30" }] })[0], "勤務先1: 始めた日が終えた日（勤務中なら基準日）より後です。"));
  t.push(eq("終えた日が基準日より後", errs({ ...base, rows: [{ type: "hoikusho", start: "2022-04-01", end: "2027-03-31", weeklyHours: "30" }] }).length, 1));
  t.push(eq("終えた日が無く勤務中でもない", errs({ ...base, rows: [{ type: "hoikusho", start: "2022-04-01", weeklyHours: "30" }] }).length, 1));
  t.push(eq("時間が両方とも無い", errs({ ...base, rows: [{ type: "hoikusho", start: "2022-04-01", end: "2023-03-31" }] }).length, 1));
  t.push(eq("時間が数字でない", errs({ ...base, rows: [{ type: "hoikusho", start: "2022-04-01", end: "2023-03-31", totalHours: "-5" }] }).length, 1));
  t.push(eq("合計時間が日数×24時間を超える（1日で25時間）", errs({ ...base, rows: [{ type: "hoikusho", start: "2022-04-01", end: "2022-04-01", totalHours: "25" }] }).length, 1));
  t.push(eq("1日で24時間ちょうどは通す", errs({ ...base, rows: [{ type: "hoikusho", start: "2022-04-01", end: "2022-04-01", totalHours: "24" }] }).length, 0));
  t.push(eq("週168時間を超える", errs({ ...base, rows: [{ type: "hoikusho", start: "2022-04-01", end: "2023-03-31", weeklyHours: "168.5" }] }).length, 1));
  t.push(eq("知らない施設の種類は認可保育所として扱う（落とさない）", calculate({ ...base, rows: [{ type: "xxx", start: "2022-04-01", end: "2023-03-31", weeklyHours: "30" }] }).rows[0].type, "hoikusho"));
  t.push(eq("期限の後の基準日は afterDeadline", one({ type: "hoikusho", start: "2027-04-01", end: "2030-04-01", weeklyHours: "30" }, { asOf: "2030-04-01" }).afterDeadline, true));
  t.push(eq("期限の当日は afterDeadline でない", one({ type: "hoikusho", start: "2027-04-01", end: "2030-03-31", weeklyHours: "30" }).afterDeadline, false));

  // 表示
  t.push(eq("年数の表示", [formatTenure(36, 0), formatTenure(35, 30), formatTenure(5, 3)], ["3年0か月", "2年11か月と30日", "0年5か月と3日"]));
  t.push(eq("時間の表示", [formatHours(259200), formatHours(30), formatHours(281828)], ["4,320時間", "0時間30分", "4,697時間8分"]));

  // ── (10) 本文の条文引用と定数 ─────────────
  const html = readFileSync(new URL("./index.html", import.meta.url), "utf8");
  const must = [
    ["附則第10項の表の年数・時間", "三（勤務時間の合計が四千三百二十時間以上の場合に限る。）"],
    ["附則第10項の表の単位", "八"],
    ["備考四", "在職年数が二年以上（勤務時間の合計が二千八百八十時間以上の場合に限る。）あるときは、第二号イ及びホに定める科目について、それぞれ一単位を修得したものとみなして"],
    ["附則第7項第1号の「かつ」", "学士の学位を有すること（学校教育法第百二条第二項の規定により大学院への入学を認められる場合を含む。）、かつ、"],
    ["免許法 附則第18項の期間", "認定こども園法一部改正法の施行の日から起算して十五年を経過するまでの間"],
    ["免許法 附則第18項の基礎資格の後", "当該基礎資格を取得した後文部科学省令で定める職員として良好な成績で勤務した旨"],
    ["第70条", "在職年数には、休職の期間は通算しない。"],
    ["附則第26項", "附則第十項の表の第二欄に規定する在職年数の通算に関しては、第七十条の規定を準用する。"],
    ["Q&A 3-5", "「勤務時間」とは、実労働時間か。（答）そのとおりです。"],
    ["Q&A 3-10", "基礎資格である保育士資格を取得する前の在職年数は認められません"],
    ["Q&A 2-1", "令和12年3月31日までとなります"],
    ["Q&A 2-2 の例", "令和9年4月1日より認可保育所で保育士として勤務を開始し、令和12年3月31日まで勤務を続けた者については、本特例により免許状の授与を受けることができます"],
    ["Q&A 3-14", "家庭的保育・居宅訪問型保育は対象外"],
    ["通知（主幹・指導）", "主幹保育教諭・指導保育教諭に係る特例措置の延長の期間は令和８年度末までとし、令和９年度以降は特例措置の対象外とすること。"],
    ["e-Gov 免許法", "https://laws.e-gov.go.jp/law/324AC0000000147"],
    ["e-Gov 施行規則", "https://laws.e-gov.go.jp/law/329M50000080026"],
    ["期限の表記", "2030年3月31日"],
    ["主幹・指導の表記", "主幹保育教諭・指導保育教諭は2027年3月31日まで"],
    ["概算の表記", "この結果は概算です。"],
  ];
  for (const [name, s] of must) t.push(eq(`本文: ${name}`, html.includes(s), true));
  t.push(eq("本文の4,320時間・2,880時間は定数と同じ",
    [html.includes(`${(MIN_MINUTES / 60).toLocaleString("en-US")}時間`), html.includes(`${(YOHO_MINUTES / 60).toLocaleString("en-US")}時間`)], [true, true]));

  return t;
}
