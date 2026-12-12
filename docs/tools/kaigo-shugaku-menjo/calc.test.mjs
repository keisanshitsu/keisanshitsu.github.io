// 介護福祉士修学資金等の返還免除までの日数のテスト
// verify.mjs から毎回実行される。境界値を必ず含めること。
//
// 守らなければならないこと:
//   (1) 局長通知 11（7）の標準（5年 1,825日・900日／3年 1,095日・540日／2年 730日・360日）
//   (2) 在職期間は両端を含む日数。2021-04-01〜2026-03-30 が 1,825日ちょうど（2024年のうるう日を含む）
//   (3) 起算日: 修学資金・実務者研修は登録日と最初の入職日の遅い日（月の初日に遡らない）。再就職準備金・障害福祉は入職日
//   (4) 休職の日数は在職期間から引く。勤務した日数を週の日数から推定するときは切り捨て
//   (5) ちょうどで届く・1日足りない（在職・従事の両方）
//   (6) 見込み: 週3日だと従事日数が後に届く（あと360日 → 840暦日）。839暦日では届かない
//   (7) 勤務先の間の空白の検出（0日・1日・31日）と、重なりの拒否
//   (8) 入力の検証
//   (9) 本文の引用が calc.js の定数と食い違わないこと

import { readFileSync } from "node:fs";
import {
  THRESHOLDS,
  TYPES,
  MAX_JOBS,
  parseDate,
  fmtDate,
  isoDate,
  daysInclusive,
  parseCount,
  parseWeekly,
  estimateWorked,
  daysToWork,
  minWeeklyRatio,
  calculate,
} from "./calc.js";

const eq = (name, actual, expected) => ({
  name,
  ok: Object.is(actual, expected) || (typeof expected === "number" && typeof actual === "number" && Math.abs(actual - expected) < 1e-9),
  expected: String(expected),
  actual: String(actual),
});
const d = (s) => parseDate(s);
const job = (start, end, o = {}) => ({ start, end: end ?? "", leave: o.leave ?? "", worked: o.worked ?? "", weekly: o.weekly ?? "" });

export default function cases() {
  const out = [];
  const t = (name, actual, expected) => out.push(eq(name, actual, expected));

  // (1) 定数
  t("5年 在職 1825", THRESHOLDS[5].inOffice, 1825);
  t("5年 従事 900", THRESHOLDS[5].worked, 900);
  t("3年 在職 1095", THRESHOLDS[3].inOffice, 1095);
  t("3年 従事 540", THRESHOLDS[3].worked, 540);
  t("2年 在職 730", THRESHOLDS[2].inOffice, 730);
  t("2年 従事 360", THRESHOLDS[2].worked, 360);
  t("修学資金 5年", TYPES.kaigo5.years, 5);
  t("過疎・中高年 3年", TYPES.kaigo3.years, 3);
  t("実務者研修 2年", TYPES.jitsumu.years, 2);
  t("再就職準備金 2年", TYPES.saishushoku.years, 2);
  t("障害福祉 2年", TYPES.shogai.years, 2);
  t("修学資金は登録日の規則", TYPES.kaigo5.startRule, "registration");
  t("実務者研修は登録日の規則", TYPES.jitsumu.startRule, "registration");
  t("再就職準備金は就労日の規則", TYPES.saishushoku.startRule, "employment");
  t("障害福祉は就労日の規則", TYPES.shogai.startRule, "employment");
  t("勤務先は4つまで", MAX_JOBS, 4);
  t("割合 900÷1825×7", minWeeklyRatio(5), (900 / 1825) * 7);
  t("割合は3年・2年も同じ（小数3位）", [minWeeklyRatio(3), minWeeklyRatio(2)].map((x) => x.toFixed(3)).join(","), "3.452,3.452");

  // (2) 日付と日数
  t("2021-04-01〜2026-03-31 は 1826日", daysInclusive(d("2021-04-01"), d("2026-03-31")), 1826);
  t("2021-04-01〜2026-03-30 は 1825日", daysInclusive(d("2021-04-01"), d("2026-03-30")), 1825);
  t("2024-04-01〜2026-03-31 は 730日", daysInclusive(d("2024-04-01"), d("2026-03-31")), 730);
  t("同じ日は1日", daysInclusive(d("2025-01-01"), d("2025-01-01")), 1);
  t("逆順は0日", daysInclusive(d("2025-01-02"), d("2025-01-01")), 0);
  t("うるう日あり", parseDate("2024-02-29") !== null, true);
  t("うるう日なし", parseDate("2025-02-29"), null);
  t("13月は不正", parseDate("2025-13-01"), null);
  t("1989年は範囲外", parseDate("1989-12-31"), null);
  t("区切りなしは不正", parseDate("20250401"), null);
  t("isoDate 往復", isoDate(d("2027-09-19")), "2027-09-19");
  t("fmtDate", fmtDate(d("2027-09-19")), "2027年9月19日");

  // (4) 推定と見込みの部品
  t("週5日・730日 → 521日（切り捨て）", estimateWorked(730, 5), 521);
  t("週3日・7日 → 3日", estimateWorked(7, 3), 3);
  t("週3日・6日 → 2日（2.57の切り捨て）", estimateWorked(6, 3), 2);
  t("週0日 → 0日", estimateWorked(100, 0), 0);
  t("あと360日を週3日 → 840暦日", daysToWork(360, 3), 840);
  t("あと360日を週5日 → 504暦日", daysToWork(360, 5), 504);
  t("あと1日を週5日 → 2暦日（1.4の切り上げ）", daysToWork(1, 5), 2);
  t("あと0日 → 0", daysToWork(0, 0), 0);
  t("週0日では届かない", daysToWork(1, 0), null);
  t("週7日 → 同じ日数", daysToWork(10, 7), 10);
  t("週の日数 4.5 は可", parseWeekly("4.5"), 4.5);
  t("週の日数 4.25 は不可", Number.isNaN(parseWeekly("4.25")), true);
  t("週の日数 7.5 は不可", Number.isNaN(parseWeekly("7.5")), true);
  t("週の日数 空欄は null", parseWeekly(""), null);
  t("日数 -1 は不可", Number.isNaN(parseCount("-1", 100)), true);
  t("日数 空欄は null", parseCount(" ", 100), null);

  // (5) 5年: ちょうど届く／1日足りない
  const base5 = { type: "kaigo5", asOf: "2026-12-12", registration: "2021-03-25" };
  {
    const r = calculate({ ...base5, jobs: [job("2021-04-01", "2026-03-30", { worked: "900" })] });
    t("5年ちょうど: ok", r.ok, true);
    t("5年ちょうど: 在職 1825", r.inOffice, 1825);
    t("5年ちょうど: 従事 900", r.worked, 900);
    t("5年ちょうど: 届いた", r.reached, true);
    t("5年ちょうど: 見込みなし", r.projection, null);
    t("5年ちょうど: 起算は入職日（登録が先）", isoDate(r.kisan), "2021-04-01");
    t("5年ちょうど: 登録による繰り下げなし", r.kisanByRegistration, false);
  }
  {
    const r = calculate({ ...base5, jobs: [job("2021-04-01", "2026-03-29", { worked: "900" })] });
    t("在職1日不足: 在職 1824", r.inOffice, 1824);
    t("在職1日不足: あと1日", r.remainIn, 1);
    t("在職1日不足: 届かない", r.reached, false);
    t("在職1日不足: 退職済みなので見込みなし", r.projection.possible, false);
    t("在職1日不足: 理由 ended", r.projection.reason, "ended");
  }
  {
    const r = calculate({ ...base5, jobs: [job("2021-04-01", "2026-03-30", { worked: "899" })] });
    t("従事1日不足: あと1日", r.remainWork, 1);
    t("従事1日不足: 在職は足りる", r.remainIn, 0);
    t("従事1日不足: 届かない", r.reached, false);
  }

  // (3) 起算日: 登録が入職より後
  {
    const r = calculate({ ...base5, registration: "2021-05-10", jobs: [job("2021-04-01", "2026-03-31", { worked: "1000" })] });
    t("登録が後: 起算は登録日", isoDate(r.kisan), "2021-05-10");
    t("登録が後: 繰り下げあり", r.kisanByRegistration, true);
    t("登録が後: 登録前の39日は数えない", r.jobs[0].beforeKisan, 39);
    t("登録が後: 在職 1787", r.inOffice, 1787);
    t("登録が後: あと38日", r.remainIn, 38);
  }
  {
    // 再就職準備金は登録日を見ない（入力されていても使わない）
    const r = calculate({ type: "saishushoku", asOf: "2026-03-31", registration: "2030-01-01", jobs: [job("2024-04-01", "", { weekly: "5" })] });
    t("再就職準備金: 起算は入職日", isoDate(r.kisan), "2024-04-01");
    t("再就職準備金: 在職 730", r.inOffice, 730);
    t("再就職準備金: 推定従事 521", r.worked, 521);
    t("再就職準備金: 推定の印", r.anyEstimated, true);
    t("再就職準備金: 届いた", r.reached, true);
  }
  {
    // 障害福祉も同じ
    const r = calculate({ type: "shogai", asOf: "2026-03-30", jobs: [job("2024-04-01", "", { worked: "360" })] });
    t("障害福祉: 在職 729", r.inOffice, 729);
    t("障害福祉: あと1日", r.remainIn, 1);
    t("障害福祉: 週の日数が無ければ従事の見込みは要らないので見込みあり", r.projection.possible, true);
    t("障害福祉: 届く日 2026-03-31", isoDate(r.projection.date), "2026-03-31");
  }

  // (4) 休職
  {
    const r = calculate({ type: "saishushoku", asOf: "2026-03-31", jobs: [job("2024-04-01", "", { weekly: "5", leave: "10" })] });
    t("休職10日: 在職 720", r.inOffice, 720);
    t("休職10日: 推定従事 514", r.worked, 514);
    t("休職10日: あと10日", r.remainIn, 10);
    t("休職10日: 届く日 2026-04-10", isoDate(r.projection.date), "2026-04-10");
    t("休職10日: 決め手は在職", r.projection.binding, "inOffice");
  }

  // (6) 週3日の見込み
  {
    const r = calculate({ type: "saishushoku", asOf: "2025-06-01", jobs: [job("2025-06-01", "", { weekly: "3" })] });
    t("週3日: 在職 1", r.inOffice, 1);
    t("週3日: 推定従事 0", r.worked, 0);
    t("週3日: 在職が届く日 2027-05-31", isoDate(r.projection.inDate), "2027-05-31");
    // 在籍840日目（2027-09-18）で 840×3÷7＝360日
    t("週3日: 従事が届く日 2027-09-18", isoDate(r.projection.workDate), "2027-09-18");
    t("週3日: 両方そろう日 2027-09-18", isoDate(r.projection.date), "2027-09-18");
    t("週3日: 決め手は従事", r.projection.binding, "worked");
    // 見込みの日に基準日を進めて計算し直すと届き、前日では届かない（見込みと直接の計算が食い違わない）
    const at = calculate({ type: "saishushoku", asOf: "2027-09-18", jobs: [job("2025-06-01", "", { weekly: "3" })] });
    t("週3日: 2027-09-18 の在職 840", at.inOffice, 840);
    t("週3日: 2027-09-18 の推定従事 360", at.worked, 360);
    t("週3日: 2027-09-18 に届く", at.reached, true);
    const before = calculate({ type: "saishushoku", asOf: "2027-09-17", jobs: [job("2025-06-01", "", { weekly: "3" })] });
    t("週3日: 前日の推定従事 359", before.worked, 359);
    t("週3日: 前日は届かない", before.reached, false);
    // 途中の日から見込んでも同じ日になる
    const mid = calculate({ type: "saishushoku", asOf: "2026-02-10", jobs: [job("2025-06-01", "", { weekly: "3" })] });
    t("週3日: 途中から見込んでも 2027-09-18", isoDate(mid.projection.date), "2027-09-18");
    // 実際の日数を入れた勤務先が前にあるとき（推定は今の勤務先だけ）
    const two = calculate({ type: "saishushoku", asOf: "2026-06-30", jobs: [job("2025-01-06", "2025-12-31", { worked: "200" }), job("2026-01-01", "", { weekly: "3" })] });
    t("前が実数・今が推定: 従事 200＋floor(181×3/7)", two.worked, 200 + Math.floor((181 * 3) / 7));
    t("前が実数・今が推定: 従事の届く日", isoDate(two.projection.workDate), isoDate(d("2026-01-01") + Math.ceil((160 * 7) / 3) - 1));
    const twoAt = calculate({ type: "saishushoku", asOf: isoDate(two.projection.workDate), jobs: [job("2025-01-06", "2025-12-31", { worked: "200" }), job("2026-01-01", "", { weekly: "3" })] });
    t("前が実数・今が推定: その日に従事 360", twoAt.worked, 360);
  }
  {
    // 今の勤務先も実際の日数で入れたとき: あと N日を週 w日で（切り上げ）
    const r = calculate({ type: "saishushoku", asOf: "2026-06-30", jobs: [job("2025-01-06", "", { worked: "300", weekly: "5" })] });
    t("実数＋週5日: あと60日 → 84暦日", isoDate(r.projection.workDate), isoDate(d("2026-06-30") + 84));
  }
  {
    // 実際の日数だけ入れて週の日数が空欄、従事が足りない → 見込みを出せない
    const r = calculate({ type: "jitsumu", asOf: "2026-06-30", registration: "2025-04-10", jobs: [job("2025-04-01", "", { worked: "200" })] });
    t("週の日数なし: 見込みなし", r.projection.possible, false);
    t("週の日数なし: 理由 no_weekly", r.projection.reason, "no_weekly");
    t("週の日数なし: 起算は登録日", isoDate(r.kisan), "2025-04-10");
  }
  {
    // 基準日が起算日より前（登録がこれから）
    const r = calculate({ type: "jitsumu", asOf: "2026-12-12", registration: "2027-01-10", jobs: [job("2026-12-01", "", { weekly: "5" })] });
    t("登録前: 在職 0", r.inOffice, 0);
    t("登録前: 在職が届く日 2029-01-08", isoDate(r.projection.inDate), "2029-01-08");
    t("登録前: 従事が届く日（起算日の前日＋504）", isoDate(r.projection.workDate), isoDate(d("2027-01-09") + 504));
    t("登録前: 決め手は在職", r.projection.binding, "inOffice");
  }

  // 3年
  {
    const r = calculate({ type: "kaigo3", asOf: "2026-12-12", registration: "2022-04-01", jobs: [job("2022-04-01", "2025-03-31", { worked: "540" })] });
    t("3年: 在職 1096（2024年のうるう日）", r.inOffice, 1096);
    t("3年: 届いた", r.reached, true);
    const r2 = calculate({ type: "kaigo3", asOf: "2026-12-12", registration: "2022-04-01", jobs: [job("2022-04-01", "2025-03-29", { worked: "540" })] });
    t("3年: 2日前の退職で在職 1094", r2.inOffice, 1094);
    t("3年: あと1日", r2.remainIn, 1);
  }

  // (7) 空白と重なり
  {
    const mk = (s2) => calculate({ ...base5, jobs: [job("2021-04-01", "2023-09-30", { weekly: "5" }), job(s2, "", { weekly: "5" })] });
    t("翌日に入職: 空白なし", mk("2023-10-01").gaps.length, 0);
    t("1日空く: 空白1件", mk("2023-10-02").gaps.length, 1);
    t("1日空く: 1日", mk("2023-10-02").gaps[0].days, 1);
    t("1か月空く: 31日", mk("2023-11-01").gaps[0].days, 31);
    t("1か月空く: 空白の始まり", isoDate(mk("2023-11-01").gaps[0].from), "2023-10-01");
    t("1か月空く: 空白の終わり", isoDate(mk("2023-11-01").gaps[0].to), "2023-10-31");
    const r = mk("2023-11-01");
    t("1か月空く: 在職は空白を含まない", r.inOffice, daysInclusive(d("2021-04-01"), d("2023-09-30")) + daysInclusive(d("2023-11-01"), d("2026-12-12")));
    const ov = calculate({ ...base5, jobs: [job("2021-04-01", "2023-10-01", { weekly: "5" }), job("2023-10-01", "", { weekly: "5" })] });
    t("1日重なる: 拒否", ov.ok, false);
    t("1日重なる: 通知の説明", /11（7）/.test(ov.errors[0]), true);
    // 入力の順が逆でも入職日の順に並べる
    const rev = calculate({ ...base5, jobs: [job("2023-11-01", "", { weekly: "5" }), job("2021-04-01", "2023-09-30", { weekly: "5" })] });
    t("逆順の入力: ok", rev.ok, true);
    t("逆順の入力: 1行目は古い勤務先", isoDate(rev.jobs[0].start), "2021-04-01");
    t("逆順の入力: 空白31日", rev.gaps[0].days, 31);
    t("逆順の入力: 在職は同じ", rev.inOffice, r.inOffice);
  }

  // (8) 入力の検証
  const bad = (name, input, re) => {
    const r = calculate(input);
    t(`${name}: 拒否`, r.ok, false);
    t(`${name}: 文言`, re.test((r.errors ?? []).join(" ")), true);
  };
  bad("種類なし", { type: "", asOf: "2026-12-12", jobs: [job("2025-01-01", "", { weekly: "5" })] }, /種類/);
  bad("基準日なし", { type: "saishushoku", asOf: "", jobs: [job("2025-01-01", "", { weekly: "5" })] }, /基準日/);
  bad("登録日なし", { type: "kaigo5", asOf: "2026-12-12", registration: "", jobs: [job("2025-01-01", "", { weekly: "5" })] }, /登録日/);
  bad("勤務先なし", { type: "saishushoku", asOf: "2026-12-12", jobs: [job("", "")] }, /勤務先を1つ以上/);
  bad("入職日が不正", { type: "saishushoku", asOf: "2026-12-12", jobs: [job("2025-02-30", "", { weekly: "5" })] }, /入職日/);
  bad("退職が入職より前", { type: "saishushoku", asOf: "2026-12-12", jobs: [job("2025-04-01", "2025-03-31", { weekly: "5" })] }, /退職日が入職日より前/);
  bad("入職が基準日より後", { type: "saishushoku", asOf: "2026-12-12", jobs: [job("2026-12-13", "", { weekly: "5" })] }, /基準日より後/);
  bad("在職中が最後でない", { type: "saishushoku", asOf: "2026-12-12", jobs: [job("2024-01-01", "", { weekly: "5" }), job("2025-01-01", "", { weekly: "5" })] }, /いちばん新しい/);
  bad("日数も週も空欄", { type: "saishushoku", asOf: "2026-12-12", jobs: [job("2025-01-01", "", { leave: "3" })] }, /どちらか/);
  bad("休職が在職を超える", { type: "saishushoku", asOf: "2025-01-10", jobs: [job("2025-01-01", "", { weekly: "5", leave: "11" })] }, /休職した日数/);
  bad("勤務日数が在職を超える", { type: "saishushoku", asOf: "2025-01-10", jobs: [job("2025-01-01", "", { worked: "9", leave: "2" })] }, /勤務した日数（9日）/);
  bad("週の日数が8", { type: "saishushoku", asOf: "2026-12-12", jobs: [job("2025-01-01", "", { weekly: "8" })] }, /週の勤務日数/);
  bad("休職が小数", { type: "saishushoku", asOf: "2026-12-12", jobs: [job("2025-01-01", "", { weekly: "5", leave: "1.5" })] }, /休職/);
  {
    // 休職が在職ちょうどは可・勤務日数が在職ちょうどは可
    const r = calculate({ type: "saishushoku", asOf: "2025-01-10", jobs: [job("2025-01-01", "", { worked: "8", leave: "2" })] });
    t("勤務日数＝在職−休職は可", r.ok, true);
    t("勤務日数＝在職−休職: 在職 8", r.inOffice, 8);
    const r2 = calculate({ type: "saishushoku", asOf: "2025-01-10", jobs: [job("2025-01-01", "", { weekly: "5", leave: "10" })] });
    t("休職＝在職は可（在職0）", r2.inOffice, 0);
  }

  // (9) 本文と定数の一致
  const html = readFileSync(new URL("./index.html", import.meta.url), "utf8");
  const has = (name, s) => t(`本文: ${name}`, html.includes(s), true);
  has("局長通知 11（7）①", "① ５年 在職期間が通算1,825日以上であり、かつ、業務に従事した期間が900日以上");
  has("局長通知 11（7）②", "② ３年 在職期間が通算1,095日以上であり、かつ、業務に従事した期間が540日以上");
  has("局長通知 11（7）③", "③ ２年 在職期間が通算730日以上であり、かつ、業務に従事した期間が360日以上");
  has("実施要綱 第12 の起算", "介護福祉士の登録日と当該返還免除対象業務に従事した日のいずれか遅い日の属する月以降");
  has("実施要綱 第12 のやむを得ない事由", "返還免除対象期間には算入しないものとするが、引き続き、返還免除対象業務に従事しているものとして取り扱うこととする。");
  has("局長通知 13（1）", "特別な事情がなく恣意的に退職した者等については、適用すべきではないこと。");
  has("千葉県の Q&A", "原則、就業していない期間がある場合は返還対象となります。");
  has("大阪府社協の要領", "転職等により、複数の施設・事業所に従事した場合は、引き続き従事しているものとみなし、業務期間として通算します。");
  has("岩手県社協の要領", "一日単位で行う");
  for (const k of Object.keys(TYPES)) has(`種類 ${k} の選択肢`, `value="${k}"`);

  return out;
}
