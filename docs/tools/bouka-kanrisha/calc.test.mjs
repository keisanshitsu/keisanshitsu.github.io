// 防火管理者が要るか・甲種か乙種かのテスト
// verify.mjs から毎回実行される。境界値を必ず含めること。
//
// 守らなければならないこと:
//   (1) 施行令 第1条の2第3項第1号ロ・ハ（30人・50人）、第3条第1項第2号（300㎡・500㎡）、施行規則 第2条の2第1項第2号ロ・ハ（部分 30人・50人）
//   (2) 施行規則 第1条の3 の単位（長いす 0.5m・客席 3㎡・物販の飲食休憩 3㎡・売場 4㎡・事務所 3㎡）
//   (3) 長いすは1脚ごとに切り捨て（横浜市の審査基準 1(3)エ）。合計を一括で割らない
//   (4) 床面積を割った数は切り捨て（同 1(2)ア）。ちょうど割り切れる 90.00㎡ と 89.99㎡ の境
//   (5) 29人／30人・49人／50人・延べ面積 299.99㎡／300㎡・499.99㎡／500㎡
//   (6) 切り捨てると届かず切り捨てないと届く合計は「境界」（要る側）
//   (7) （十六）項の合算・テナントの部分の乙種の特例・権原が分かれていない建物
//   (8) 建物の一部だけを入れたとき: 届けば要る、届かなければ「建物全体で決まる」。（十五）項だけなら 50人で判定し、面積は 300〜500㎡ が未確定
//   (9) （六）項ロの部分がある建物は判定しない
//   (10) 入力の検証・使わない欄の無視
//   (11) 本文の引用が calc.js の定数と食い違わないこと

import { readFileSync } from "node:fs";
import {
  USES,
  GROUPS,
  UNITS,
  DEN,
  MAX_PARTS,
  parseCount,
  parseCenti,
  parseBenches,
  fmtCenti,
  fmtExact,
  calcPart,
  calculate,
} from "./calc.js";

const eq = (name, actual, expected) => ({
  name,
  ok: Object.is(actual, expected),
  expected: String(expected),
  actual: String(actual),
});

const P = (use, o = {}) => ({ use, employees: "0", ...o });
const run = (parts, o = {}) => calculate({ floorArea: o.floorArea ?? "", scope: o.scope ?? "all", divided: o.divided ?? false, has6ro: o.has6ro ?? false, parts });

export default function cases() {
  const out = [];
  const t = (name, actual, expected) => out.push(eq(name, actual, expected));

  // (1) 定数
  t("特定用途 30人", GROUPS.tokutei.persons, 30);
  t("非特定 50人", GROUPS.hitokutei.persons, 50);
  t("特定用途 300㎡", GROUPS.tokutei.area, 300);
  t("非特定 500㎡", GROUPS.hitokutei.area, 500);
  t("部分 特定 30人", GROUPS.tokutei.partPersons, 30);
  t("部分 非特定 50人", GROUPS.hitokutei.partPersons, 50);
  t("（三）項イ は特定", USES["3i"].group, "tokutei");
  t("（三）項ロ は特定", USES["3ro"].group, "tokutei");
  t("（四）項 は特定", USES["4"].group, "tokutei");
  t("（十五）項 は非特定", USES["15"].group, "hitokutei");
  t("部分は6つまで", MAX_PARTS, 6);
  // (2) 単位
  t("長いす 0.5m", UNITS.bench, 50);
  t("客席 3㎡", UNITS.seatArea, 300);
  t("物販 飲食休憩 3㎡", UNITS.eatArea, 300);
  t("物販 売場 4㎡", UNITS.salesArea, 400);
  t("事務所 3㎡", UNITS.visitorArea, 300);
  t("DEN は 300 と 400 で割り切れる", DEN % 300 === 0 && DEN % 400 === 0, true);

  // 入力の解釈
  t("parseCenti 90", parseCenti("90").value, 9000);
  t("parseCenti 2.5", parseCenti("2.5").value, 250);
  t("parseCenti 2.55", parseCenti("2.55").value, 255);
  t("parseCenti 0.05", parseCenti("0.05").value, 5);
  t("parseCenti 小数第3位は不可", parseCenti("2.555").error, true);
  t("parseCenti 負は不可", parseCenti("-1").error, true);
  t("parseCenti 指数は不可", parseCenti("1e3").error, true);
  t("parseCenti 空欄", parseCenti(" ").blank, true);
  t("parseCount 3", parseCount("3").value, 3);
  t("parseCount 小数は不可", parseCount("3.5").error, true);
  t("parseCount 上限超え", parseCount("100001").error, true);
  t("parseBenches 区切り3種", parseBenches("1.8, 2.4、1").value.join(","), "180,240,100");
  t("parseBenches 空白区切り", parseBenches("1.8 2.4").value.join(","), "180,240");
  t("parseBenches 0 は不可", parseBenches("0").error, true);
  t("parseBenches 文字は不可", parseBenches("a").error, true);
  t("parseBenches 空欄は0脚", parseBenches("").value.length, 0);
  t("fmtCenti 1050", fmtCenti(1050), "10.5");
  t("fmtCenti 10000", fmtCenti(10000), "100");
  t("fmtCenti 255", fmtCenti(255), "2.55");
  t("fmtExact 30.94", fmtExact(29 * DEN + 290 * 4 + 390 * 3), "30.94");

  // (3) 長いすは1脚ごとに切り捨て
  {
    const r = calcPart(P("3ro", { benches: "1.8, 1.8" }), 0);
    t("長いす 1.8m×2 は 3＋3＝6（3.6÷0.5＝7 ではない）", r.benchPersons, 6);
    const r2 = calcPart(P("3ro", { benches: "0.49" }), 0);
    t("長いす 0.49m は 0人", r2.benchPersons, 0);
    const r3 = calcPart(P("3ro", { benches: "0.5" }), 0);
    t("長いす 0.5m ちょうどは 1人", r3.benchPersons, 1);
    const r4 = calcPart(P("3ro", { benches: "2.4" }), 0);
    t("長いす 2.4m は 4人", r4.benchPersons, 4);
  }
  // 飲食店の合算: 従業者5＋固定10＋長いす(3+4+0)＋客席30㎡(10)＝32
  {
    const r = calcPart(P("3ro", { employees: "5", fixedSeats: "10", benches: "1.8, 2.4, 0.49", seatArea: "30" }), 0);
    t("飲食店の収容人員 32", r.trunc, 32);
    t("飲食店 切り捨てない数も 32", r.exact, 32 * DEN);
  }
  // (4) 床面積の切り捨て
  {
    t("客席 90.00㎡ は 30人", calcPart(P("3ro", { seatArea: "90" }), 0).trunc, 30);
    t("客席 89.99㎡ は 29人", calcPart(P("3ro", { seatArea: "89.99" }), 0).trunc, 29);
    t("物販 売場 100㎡ は 25人", calcPart(P("4", { salesArea: "100" }), 0).trunc, 25);
    t("物販 売場 99.99㎡ は 24人", calcPart(P("4", { salesArea: "99.99" }), 0).trunc, 24);
    t("物販 飲食休憩 9㎡ は 3人", calcPart(P("4", { eatArea: "9" }), 0).trunc, 3);
    t("物販 飲食9＋売場100＋従業者2＝30", calcPart(P("4", { employees: "2", eatArea: "9", salesArea: "100" }), 0).trunc, 30);
    t("事務所 来客 8.5㎡ は 2人", calcPart(P("15", { visitorArea: "8.5" }), 0).trunc, 2);
  }

  // (5) 人数の境界（全体を入れた場合）
  t("飲食店 29人は要らない", run([P("3ro", { employees: "29" })]).verdict, "not_required");
  t("飲食店 29人は あと1人", run([P("3ro", { employees: "29" })]).nearMiss, true);
  t("飲食店 28人は あと1人ではない", run([P("3ro", { employees: "28" })]).nearMiss, false);
  t("飲食店 30人は要る", run([P("3ro", { employees: "30" })]).verdict, "required");
  t("飲食店 客席89.99㎡のみ（29.99人）は要らない", run([P("3ro", { seatArea: "89.99" })]).verdict, "not_required");
  t("料理店（三）項イ 30人は要る", run([P("3i", { employees: "30" })]).verdict, "required");
  t("物販 30人は要る", run([P("4", { employees: "30" })]).verdict, "required");
  t("事務所 49人は要らない", run([P("15", { employees: "49" })]).verdict, "not_required");
  t("事務所 50人は要る", run([P("15", { employees: "50" })]).verdict, "required");
  t("事務所 47人＋来客8.5㎡（49人）は要らない・あと1人", run([P("15", { employees: "47", visitorArea: "8.5" })]).nearMiss, true);
  t("事務所 48人＋来客6.5㎡（50人）は要る", run([P("15", { employees: "48", visitorArea: "6.5" })]).verdict, "required");
  t("事務所だけの建物の基準は 50", run([P("15", { employees: "1" })]).persons, 50);

  // (6) 境界: 物販 飲食2.9㎡（0.967）＋売場3.9㎡（0.975）＝切り捨て0・切り捨てない1.94
  {
    const r = run([P("4", { employees: "29", eatArea: "2.9", salesArea: "3.9" })]);
    t("境界: 切り捨て 29", r.trunc, 29);
    t("境界: 切り捨てない 30.94", fmtExact(r.exact), "30.94");
    t("境界: 判定は boundary", r.verdict, "boundary");
    const r2 = run([P("4", { employees: "28", eatArea: "2.9", salesArea: "3.9" })]);
    t("切り捨てない合計 29.94 は要らない", r2.verdict, "not_required");
    const r3 = run([P("4", { employees: "29", eatArea: "2.9", salesArea: "3.8" })]);
    t("2.9㎡＋3.8㎡（0.967＋0.95＝1.917）＋29 も境界", r3.verdict, "boundary");
    const r4 = run([P("4", { employees: "29", eatArea: "1.5", salesArea: "1.9" })]);
    t("1.5㎡＋1.9㎡（0.5＋0.475）＋29＝29.975 は要らない", r4.verdict, "not_required");
    const r5 = run([P("4", { employees: "29", eatArea: "1.5", salesArea: "2" })]);
    t("1.5㎡＋2㎡（0.5＋0.5）＋29＝30.00 ちょうどは境界", r5.verdict, "boundary");
  }

  // (7) （十六）項イの合算と甲種・乙種
  {
    const parts = [P("4", { employees: "5", salesArea: "80" }), P("15", { employees: "12" })];
    const r = run(parts, { floorArea: "280" });
    t("物販25＋事務所12＝37", r.trunc, 37);
    t("物販が入れば基準 30", r.persons, 30);
    t("37人は要る", r.verdict, "required");
    t("延べ280㎡は乙種防火対象物", r.building, "otsu");
    t("延べ299.99㎡は乙種防火対象物", run(parts, { floorArea: "299.99" }).building, "otsu");
    t("延べ300㎡は甲種防火対象物", run(parts, { floorArea: "300" }).building, "kou");
    t("権原が分かれていなければ部分も甲種", run(parts, { floorArea: "300" }).partQualif.every((q) => q.qual === "kou"), true);
    t("延べ空欄は種別なし", run(parts).building, null);
    t("延べ空欄は部分の種別もなし", run(parts).partQualif[0].qual, null);
    const off = [P("15", { employees: "60" })];
    t("事務所だけ 499.99㎡ は乙種防火対象物", run(off, { floorArea: "499.99" }).building, "otsu");
    t("事務所だけ 500㎡ は甲種防火対象物", run(off, { floorArea: "500" }).building, "kou");
    t("事務所だけ 300㎡ は乙種防火対象物（500㎡の側）", run(off, { floorArea: "300" }).building, "otsu");
  }
  // テナントの部分（権原が分かれている甲種防火対象物）
  {
    const parts = [
      P("3ro", { employees: "6", fixedSeats: "8", benches: "1.8, 1.8", seatArea: "45" }), // 35
      P("15", { employees: "40" }), // 40 < 50
      P("4", { employees: "29", eatArea: "2.9", salesArea: "3.9" }), // 29（切り捨てない 30.94）
      P("3ro", { employees: "29" }), // 29
      P("15", { employees: "50" }), // 50
      P("3ro", { employees: "30" }), // 30
    ];
    const r = run(parts, { floorArea: "800", divided: true });
    t("6部分の合計", r.trunc, 35 + 40 + 29 + 29 + 50 + 30);
    t("建物は甲種防火対象物", r.building, "kou");
    t("飲食店 35人の部分は甲種", r.partQualif[0].qual, "kou");
    t("事務所 40人の部分は乙種でよい", r.partQualif[1].qual, "otsu_part");
    t("物販 29人（切り捨てない 30.94）の部分は境界", r.partQualif[2].qual, "boundary");
    t("飲食店 29人の部分は乙種でよい", r.partQualif[3].qual, "otsu_part");
    t("事務所 50人の部分は甲種", r.partQualif[4].qual, "kou");
    t("飲食店 30人ちょうどの部分は甲種", r.partQualif[5].qual, "kou");
    t("事務所の部分の上限は 50", r.partQualif[1].limit, 50);
    t("飲食店の部分の上限は 30", r.partQualif[0].limit, 30);
    const r2 = run(parts, { floorArea: "299", divided: true });
    t("延べ299㎡なら部分も乙種でよい（建物が乙種）", r2.partQualif.every((q) => q.qual === "otsu"), true);
  }

  // (8) 建物の一部だけを入れた場合
  {
    const cafe = [P("3ro", { employees: "3", seatArea: "40" })];
    const r = run(cafe, { scope: "part", floorArea: "800", divided: true });
    t("カフェ 16人", r.trunc, 16);
    t("一部だけ・届かない → 建物全体で決まる", r.verdict, "undetermined");
    t("一部だけ・飲食店なら基準 30 で確定", r.group, "tokutei");
    t("カフェの部分は乙種でよい", r.partQualif[0].qual, "otsu_part");
    t("一部だけは あと1人を出さない", run([P("3ro", { employees: "29" })], { scope: "part" }).nearMiss, false);
    const izakaya = [P("3ro", { employees: "6", fixedSeats: "8", benches: "1.8, 1.8", seatArea: "45" })];
    const r2 = run(izakaya, { scope: "part", floorArea: "600", divided: true });
    t("居酒屋 35人", r2.trunc, 35);
    t("一部だけで 30 に届けば要る", r2.verdict, "required");
    t("居酒屋の部分は甲種", r2.partQualif[0].qual, "kou");
    t("一部だけ・30人ちょうどは要る", run([P("3ro", { employees: "30" })], { scope: "part" }).verdict, "required");
    // 事務所だけを入れた: ほかの用途しだいで 30 か 50
    const o45 = run([P("15", { employees: "45" })], { scope: "part" });
    t("一部だけ・事務所 45人は建物全体で決まる", o45.verdict, "undetermined");
    t("一部だけ・事務所だけなら区分は未確定", o45.group, null);
    t("一部だけ・事務所 50人は要る", run([P("15", { employees: "50" })], { scope: "part" }).verdict, "required");
    t("一部だけ・事務所 延べ299.99㎡は乙種", run([P("15", { employees: "50" })], { scope: "part", floorArea: "299.99" }).building, "otsu");
    t("一部だけ・事務所 延べ300㎡は未確定", run([P("15", { employees: "50" })], { scope: "part", floorArea: "300" }).building, "depends");
    t("一部だけ・事務所 延べ499.99㎡は未確定", run([P("15", { employees: "50" })], { scope: "part", floorArea: "499.99" }).building, "depends");
    t("一部だけ・事務所 延べ500㎡は甲種", run([P("15", { employees: "50" })], { scope: "part", floorArea: "500" }).building, "kou");
    const d45 = run([P("15", { employees: "45" })], { scope: "part", floorArea: "400", divided: true });
    t("未確定の建物で事務所 45人の部分は乙種でよい", d45.partQualif[0].qual, "otsu_part");
    const d50 = run([P("15", { employees: "50" })], { scope: "part", floorArea: "400", divided: true });
    t("未確定の建物で事務所 50人の部分は甲種（建物が甲種なら）", d50.partQualif[0].qual, "kou_if");
    t("未確定の建物・権原が分かれていなければ部分の種別なし", run([P("15", { employees: "50" })], { scope: "part", floorArea: "400" }).partQualif[0].qual, null);
    // 一部だけ・境界
    t("一部だけ・切り捨てない合計が届けば境界", run([P("4", { employees: "29", eatArea: "2.9", salesArea: "3.9" })], { scope: "part" }).verdict, "boundary");
  }

  // (9) （六）項ロ
  {
    const r = run([P("3ro", { employees: "5" })], { has6ro: true });
    t("（六）項ロがあれば範囲外", r.outOfScope, true);
    t("（六）項ロでも内訳は計算する", r.parts[0].trunc, 5);
    t("（六）項ロでは判定を出さない", r.verdict, undefined);
  }

  // (10) 入力の検証・使わない欄
  const bad = (name, input, re) => {
    const r = calculate(input);
    t(`検証: ${name}`, !r.ok && re.test(r.errors.join(" / ")), true);
  };
  bad("用途なし", { parts: [{ use: "" }] }, /用途を1つ以上/);
  bad("部分の配列なし", {}, /用途を1つ以上/);
  bad("従業者が空欄", { parts: [{ use: "3ro", employees: "" }] }, /従業者の数を入れて/);
  bad("従業者が小数", { parts: [{ use: "15", employees: "1.5" }] }, /従業者の数は0以上の整数/);
  bad("従業者が負", { parts: [{ use: "15", employees: "-1" }] }, /従業者の数は0以上の整数/);
  bad("床面積が小数第3位", { parts: [P("3ro", { seatArea: "1.234" })] }, /小数第2位まで/);
  bad("長いすが0", { parts: [P("3ro", { benches: "0" })] }, /長いす席の正面幅/);
  bad("固定いす席が小数", { parts: [P("3ro", { fixedSeats: "2.5" })] }, /固定式のいす席の数/);
  bad("延べ面積が文字", { floorArea: "abc", parts: [P("3ro")] }, /延べ面積/);
  bad("2つ目の部分の誤りも部分番号で出す", { parts: [P("3ro"), P("4", { salesArea: "x" })] }, /部分2/);
  {
    // 事務所の部分に客席の欄が残っていても使わない
    const r = run([P("15", { employees: "10", seatArea: "300", fixedSeats: "99", benches: "x", eatArea: "300", salesArea: "300" })]);
    t("使わない欄は無視（事務所）", r.ok && r.trunc === 10, true);
    const r2 = run([P("3ro", { employees: "1", visitorArea: "300", eatArea: "300" })]);
    t("使わない欄は無視（飲食店）", r2.ok && r2.trunc === 1, true);
    const r3 = run([{ use: "" , employees: "x" }, P("3ro", { employees: "2" })]);
    t("使わない部分の誤りは無視", r3.ok && r3.trunc === 2, true);
    t("部分番号は入力の位置", r3.parts[0].n, 2);
    const r4 = run([P("3ro", { employees: "2" })], { floorArea: "0" });
    t("延べ0は空欄と同じ", r4.building, null);
  }

  // (11) 本文と定数の一致
  const html = readFileSync(new URL("./index.html", import.meta.url), "utf8");
  const has = (name, s) => t(`本文: ${name}`, html.includes(s), true);
  has("令1条の2 ロ（30人）", "（十六）項イ並びに（十六の二）項に掲げる防火対象物（同表（十六）項イ及び（十六の二）項に掲げる防火対象物にあつては、同表（六）項ロに掲げる防火対象物の用途に供される部分が存するものを除く。）で、収容人員が三十人以上のもの");
  has("令1条の2 ハ（50人）", "（十）項から（十五）項まで、（十六）項ロ及び（十七）項に掲げる防火対象物で、収容人員が五十人以上のもの");
  has("令3条 乙種防火対象物（300㎡・500㎡）", "にあつては三百平方メートル未満、その他の防火対象物にあつては五百平方メートル未満のもの（以下この号において「乙種防火対象物」という。）");
  has("令3条3項", "法第八条第一項の政令で定める資格を有する者は、第一項第一号に掲げる者のほか、同項第二号イに掲げる者とすることができる。");
  has("規則2条の2の2", "令第三条第三項の総務省令で定める防火対象物の部分は、前条第一項第二号イからハまでに掲げるものとする。");
  has("規則2条の2 ロ（部分30人）", "当該防火対象物の部分を一の防火対象物とみなして第一条の三第一項及び第二項の規定を適用した場合における収容人員が三十人未満のもの");
  has("規則2条の2 ハ（部分50人）", "当該防火対象物の部分を一の防火対象物とみなして第一条の三第一項及び第二項の規定を適用した場合における収容人員が五十人未満のもの");
  has("規則1条の3 長いす 0.5m", "当該いす席の正面幅を〇・五メートルで除して得た数（一未満のはしたの数は切り捨てるものとする。）とする。");
  has("規則1条の3 客席 3㎡", "ロ　その他の部分については、当該部分の床面積を三平方メートルで除して得た数");
  has("規則1条の3 物販 4㎡", "ロ　その他の部分については、当該部分の床面積を四平方メートルで除して得た数");
  has("規則1条の3 事務所 3㎡", "従業者の数と、主として従業者以外の者の使用に供する部分の床面積を三平方メートルで除して得た数とを合算して算定する。");
  has("規則1条の3 第2項", "それぞれ一の防火対象物とみなして前項の規定を適用した場合における収容人員を合算して算定する方法とする。");
  has("横浜市 端数", "単位面積当たりで除した際に生じる小数点以下の数は切り捨てるものであること。");
  has("横浜市 長いす", "１つ１つの長いすについて除算し、そのつど端数の切り捨てを行うものとし");
  has("横浜市 従業者", "従業者の数は、正社員又は臨時社員等の別を問わず平常時における最大勤務者数とすること。");
  has("東京消防庁 端数", "※ ３項ロの場合は、１未満の端数は切り捨てて算定する。");
  has("e-Gov 消防法", "https://laws.e-gov.go.jp/law/323AC1000000186");
  has("e-Gov 施行令", "https://laws.e-gov.go.jp/law/336CO0000000037");
  has("e-Gov 施行規則", "https://laws.e-gov.go.jp/law/336M50000008006");
  for (const k of Object.keys(USES)) t(`用途 ${k} は calc.js の一覧から選択肢を作る`, html.includes("Object.entries(USES)"), true);

  return out;
}
