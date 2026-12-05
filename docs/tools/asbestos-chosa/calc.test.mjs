// アスベストの事前調査と報告の判定のテスト
// verify.mjs から毎回実行される。境界値を必ず含めること。
//
// 守らなければならないこと:
//   (1) 条文由来の定数（平成18年9月1日・80㎡・100万円）
//   (2) 着工日の境界: 2006-09-01 ちょうどは書面の確認で足りる、08-31 は足りない（「以降」）
//   (3) 書面で確かめられないときは、日付にかかわらず第3条第3項第3号を使わない
//   (4) 報告の境界: 解体は床面積 80㎡ ちょうどで要る・79.99㎡ は要らない／改修は 1,000,000円 ちょうどで要る・999,999円 は要らない
//   (5) 通知の「事前調査の対象とならない作業」（ア）（イ）（ウ）だけなら調査は要らない。ただし100万円以上は言い切らない
//   (6) 「分からない」は調査が要る側に倒し、そうしたことを返す
//   (7) 書面の確認で足りる家でも、規模を満たせば報告は要る（第4条の2第2項は報告の事項を限るだけ）
//   (8) 解体は作業の内容を問わず調査が要る（金額ではなく床面積で報告を見る）
//   (9) 入力の検証

import {
  DATE_LIMIT,
  REPORT_AREA_M2,
  REPORT_PRICE_YEN,
  ACTIONS,
  areaC,
  isValidDate,
  isOnOrAfterLimit,
  calculate,
} from "./calc.js";

const eq = (name, actual, expected) => ({
  name,
  ok: JSON.stringify(actual) === JSON.stringify(expected),
  expected,
  actual,
});

// 改修（今の材料をはがす）・書面あり・1995年着工・120万円 を既定にする
const reno = (over = {}) =>
  calculate({ work: "renovate", action: "remove", doc: "yes", startDate: "1995-04-01", priceYen: 1200000, ...over });
const demo = (over = {}) =>
  calculate({ work: "demolish", doc: "no", areaM2: 99, ...over });

export default function cases() {
  const t = [];

  // ── (1) 定数 ─────────────────────────
  t.push(eq("第3条第3項第3号の日付 平成18年9月1日", DATE_LIMIT, "2006-09-01"));
  t.push(eq("第4条の2第1項第1号 解体の床面積 80㎡", REPORT_AREA_M2, 80));
  t.push(eq("第4条の2第1項第2号 改修の請負代金 100万円", REPORT_PRICE_YEN, 1000000));
  t.push(eq("通知の対象とならない作業は3つ（ア・イ・ウ）", Object.values(ACTIONS).filter((a) => a.exempt).map((a) => a.basis).sort(), ["（ア）", "（イ）", "（ウ）"]));

  // ── (2) 着工日の境界 ─────────────────────────
  t.push(eq("isOnOrAfterLimit 2006-09-01 は以降", isOnOrAfterLimit("2006-09-01"), true));
  t.push(eq("isOnOrAfterLimit 2006-08-31 は以降でない", isOnOrAfterLimit("2006-08-31"), false));
  t.push(eq("isOnOrAfterLimit 2006-09-02 は以降", isOnOrAfterLimit("2006-09-02"), true));
  t.push(eq("isOnOrAfterLimit 2006-10-01 は以降（月の桁の辞書順）", isOnOrAfterLimit("2006-10-01"), true));
  t.push(eq("isOnOrAfterLimit 2005-12-31 は以降でない", isOnOrAfterLimit("2005-12-31"), false));
  {
    const r = reno({ startDate: "2006-09-01" });
    t.push(eq("2006-09-01 着工・書面あり → 書面の確認で足りる", r.method, "date-only"));
    t.push(eq("2006-09-01 着工・書面あり → 有資格者は要らない（第3条第4項の除外）", r.qualifiedRequired, false));
  }
  {
    const r = reno({ startDate: "2006-08-31" });
    t.push(eq("2006-08-31 着工 → 書面と目視の調査", r.method, "full"));
    t.push(eq("2006-08-31 着工 → 有資格者が要る", r.qualifiedRequired, true));
  }

  // ── (3) 書面で確かめられない ─────────────────────────
  {
    const r = reno({ doc: "no", startDate: "2015-04-01" });
    t.push(eq("書面なし（日付を入れていても）→ 書面と目視の調査", r.method, "full"));
    t.push(eq("書面なし → post2006 は false", r.post2006, false));
    t.push(eq("書面なし → 日付は使わない", r.startDate, null));
  }

  // ── (4) 報告の境界 ─────────────────────────
  t.push(eq("改修 1,000,000円ちょうど → 報告が要る（以上）", reno({ priceYen: 1000000 }).report, "required"));
  t.push(eq("改修 999,999円 → 報告は要らない", reno({ priceYen: 999999 }).report, "not-required"));
  t.push(eq("改修 0円 → 報告は要らない", reno({ priceYen: 0 }).report, "not-required"));
  t.push(eq("改修 999,999円 → 調査だけ", reno({ priceYen: 999999 }).verdict, "survey-only"));
  t.push(eq("改修 1,200,000円 → 調査と報告", reno().verdict, "survey-and-report"));
  t.push(eq("解体 80㎡ちょうど → 報告が要る（以上）", demo({ areaM2: 80 }).report, "required"));
  t.push(eq("解体 79.99㎡ → 報告は要らない", demo({ areaM2: 79.99 }).report, "not-required"));
  t.push(eq("解体 80.01㎡ → 報告が要る", demo({ areaM2: 80.01 }).report, "required"));
  t.push(eq("areaC 79.99 は 7999（浮動小数で 80 に化けない）", areaC(79.99), 7999));
  t.push(eq("areaC 80 は 8000", areaC(80), 8000));
  t.push(eq("areaC 0.07 は 7（0.07*100=7.000000000000001 を丸める）", areaC(0.07), 7));
  t.push(eq("解体の報告は床面積で見る", demo().reportBy, "area"));
  t.push(eq("改修の報告は請負代金で見る", reno().reportBy, "price"));

  // ── (5) 調査の対象とならない作業 ─────────────────────────
  for (const a of ["overcoat", "detach", "nail"]) {
    const r = reno({ action: a, priceYen: 300000 });
    t.push(eq(`${a}・30万円 → 調査は要らない`, r.surveyRequired, false));
    t.push(eq(`${a}・30万円 → 判定は exempt`, r.verdict, "exempt"));
    t.push(eq(`${a}・30万円 → 報告は要らない`, r.report, "not-required"));
    t.push(eq(`${a}・30万円 → 方法・資格者は出さない`, [r.method, r.qualifiedRequired], [null, null]));
  }
  t.push(eq("上塗りだけ → 根拠は（ウ）", reno({ action: "overcoat" }).exemptBasis, "（ウ）"));
  t.push(eq("ねじで外すだけ → 根拠は（ア）", reno({ action: "detach" }).exemptBasis, "（ア）"));
  t.push(eq("釘だけ → 根拠は（イ）", reno({ action: "nail" }).exemptBasis, "（イ）"));
  t.push(eq("上塗りだけ・100万円ちょうど → 言い切らない（check）", reno({ action: "overcoat", priceYen: 1000000 }).report, "check"));
  t.push(eq("上塗りだけ・100万円ちょうど → 判定は exempt-check", reno({ action: "overcoat", priceYen: 1000000 }).verdict, "exempt-check"));
  t.push(eq("上塗りだけ・999,999円 → exempt", reno({ action: "overcoat", priceYen: 999999 }).verdict, "exempt"));
  t.push(eq("はがす作業 → 根拠なし（調査が要る）", reno().exemptBasis, null));

  // ── (6) 分からない ─────────────────────────
  {
    const r = reno({ action: "unknown", priceYen: 500000 });
    t.push(eq("分からない → 調査が要る", r.surveyRequired, true));
    t.push(eq("分からない → unknownUsed", r.unknownUsed, true));
    t.push(eq("分からない・50万円 → 調査だけ", r.verdict, "survey-only"));
  }
  t.push(eq("はがす作業 → unknownUsed は false", reno().unknownUsed, false));

  // ── (7) 2006年以降の家でも報告は要る ─────────────────────────
  {
    const r = reno({ startDate: "2012-06-15", priceYen: 1500000 });
    t.push(eq("2012年着工・150万円 → 書面の確認で足りる", r.method, "date-only"));
    t.push(eq("2012年着工・150万円 → 報告は要る", r.report, "required"));
    t.push(eq("2012年着工・150万円 → 調査と報告", r.verdict, "survey-and-report"));
  }

  // ── (8) 解体 ─────────────────────────
  {
    const r = demo({ action: "overcoat", areaM2: 120 });
    t.push(eq("解体は作業の内容を受け取っても調査が要る", r.surveyRequired, true));
    t.push(eq("解体は action を持たない", r.action, null));
    t.push(eq("解体・書面なし → 有資格者が要る", r.qualifiedRequired, true));
  }
  {
    const r = demo({ doc: "yes", startDate: "2008-03-01", areaM2: 120 });
    t.push(eq("解体・2008年着工・書面あり → 書面の確認で足りる", r.method, "date-only"));
    t.push(eq("解体・2008年着工・120㎡ → 報告は要る", r.report, "required"));
  }
  t.push(eq("解体 50㎡ → 調査だけ", demo({ areaM2: 50 }).verdict, "survey-only"));

  // ── (9) 入力の検証 ─────────────────────────
  t.push(eq("isValidDate 2006-09-01", isValidDate("2006-09-01"), true));
  t.push(eq("isValidDate 2006-02-30 は無い日", isValidDate("2006-02-30"), false));
  t.push(eq("isValidDate 2006-9-1 は形が違う", isValidDate("2006-9-1"), false));
  t.push(eq("工事の種類なし → エラー", calculate({ doc: "no", priceYen: 1 }).ok, false));
  t.push(eq("改修で作業の内容なし → エラー", calculate({ work: "renovate", doc: "no", priceYen: 1 }).ok, false));
  t.push(eq("書面の有無なし → エラー", calculate({ work: "renovate", action: "remove", priceYen: 1 }).ok, false));
  t.push(eq("書面ありで日付なし → エラー", reno({ startDate: "" }).ok, false));
  t.push(eq("書面ありで無い日 → エラー", reno({ startDate: "2006-02-30" }).ok, false));
  t.push(eq("請負代金が負 → エラー", reno({ priceYen: -1 }).ok, false));
  t.push(eq("請負代金が小数 → エラー", reno({ priceYen: 1000000.5 }).ok, false));
  t.push(eq("請負代金が空 → エラー", reno({ priceYen: "" }).ok, false));
  t.push(eq("解体の床面積 0 → エラー", demo({ areaM2: 0 }).ok, false));
  t.push(eq("解体の床面積が空 → エラー", demo({ areaM2: "" }).ok, false));
  t.push(eq("解体は請負代金が空でもよい", demo({ priceYen: "" }).ok, true));
  t.push(eq("改修は床面積が空でもよい", reno({ areaM2: "" }).ok, true));
  t.push(eq("文字列の金額 \"1000000\" も受け付ける", reno({ priceYen: "1000000" }).report, "required"));

  return t;
}
