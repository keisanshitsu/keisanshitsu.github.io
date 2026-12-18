// 店舗の消火器が要るか・何本要るかのテスト
// verify.mjs から毎回実行される。境界値を必ず含めること。
//
// 守らなければならないこと:
//   (1) 施行令 第10条第1項（第1号ロ 火を使う器具・第2号 150㎡・第3号 300㎡・第5号 地階等の50㎡）
//   (2) 施行規則 第6条第1項の面積（（三）（四）項 100㎡・（十五）項 200㎡）、第2項（耐火＋難燃で2倍）、第5項（25㎡）
//   (3) 小規模特定飲食店等（第1号ロで延べ150㎡未満）は第5項の加算をしない。ただし地階・無窓階・3階以上の50㎡以上の階は加算する
//   (4) 小規模特定飲食店等は、火を使う階（と地階等の50㎡以上の階）にだけ置く（第6項第2号）。能力単位は店全体の延べ面積で数える
//   (5) それ以外は階ごとに数え、どの階も最低1本（第6項第1号）。建物全体で数えた本数も出す
//   (6) 本数の境界（能力単位がちょうど割り切れるとき・0.01㎡ 超えたとき）
//   (7) 雑居ビルのテナントで地階等の自分の部分が50㎡未満 → 「その階全体で決まる」（要らないと言わない）
//   (8) 東京都の条例の例（第36条第1項・第2項第3号・第7項）の表示条件
//   (9) 少量危険物・指定可燃物は判定しない
//   (10) 入力の検証・使わない欄の無視
//   (11) 本文の引用が calc.js の定数と食い違わないこと

import { readFileSync } from "node:fs";
import {
  USES,
  LIMITS,
  FIRE,
  MAX_FLOORS,
  parseCenti,
  parseUnit,
  fmtCenti,
  fmtTenth,
  fmtUnits,
  countFor,
  calculate,
} from "./calc.js";

const eq = (name, actual, expected) => ({
  name,
  ok: Object.is(actual, expected),
  expected: String(expected),
  actual: String(actual),
});

const F = (area, o = {}) => ({ area: String(area), kitchen: "", upper: false, fireHere: false, ...o });
const run = (use, floors, o = {}) => calculate({
  use, fire: o.fire ?? "unprotected", fireproof: o.fireproof ?? false, hazmat: o.hazmat ?? false,
  tenant: o.tenant ?? false, buildingArea: o.buildingArea ?? "", unit: o.unit ?? "3", floors,
});
const units = (r) => fmtUnits(r.scaled, r.den);

export default function cases() {
  const out = [];
  const t = (name, actual, expected) => out.push(eq(name, actual, expected));

  // (1)(2) 定数
  t("（三）項イ 100㎡", USES["3i"].divisor, 100);
  t("（三）項ロ 100㎡", USES["3ro"].divisor, 100);
  t("（四）項 100㎡", USES["4"].divisor, 100);
  t("（十五）項 200㎡", USES["15"].divisor, 200);
  t("（三）項 延べ150㎡", USES["3ro"].areaLimit, 150);
  t("（四）項 延べ150㎡", USES["4"].areaLimit, 150);
  t("（十五）項 延べ300㎡", USES["15"].areaLimit, 300);
  t("地階等 50㎡", LIMITS.upperFloor, 50);
  t("多量の火気 25㎡", LIMITS.fireArea, 25);
  t("歩行距離 20m", LIMITS.walk, 20);
  t("東京都 雑居ビル 150㎡", LIMITS.tokyoMixed, 150);
  t("階は3つまで", MAX_FLOORS, 3);
  t("火を使う器具の選択肢は3つ", Object.keys(FIRE).length, 3);

  // 入力の解釈
  t("床面積 60 → 6000", parseCenti("60").value, 6000);
  t("床面積 149.99 → 14999", parseCenti("149.99").value, 14999);
  t("床面積 0.5 → 50", parseCenti("0.5").value, 50);
  t("床面積 小数第3位は誤り", parseCenti("1.234").error, true);
  t("床面積 負は誤り", parseCenti("-1").error, true);
  t("床面積 空欄", parseCenti(" ").blank, true);
  t("能力単位 3 → 30", parseUnit("3").value, 30);
  t("能力単位 0.5 → 5", parseUnit("0.5").value, 5);
  t("能力単位 9.9 → 99", parseUnit("9.9").value, 99);
  t("能力単位 10 は誤り（大型消火器の範囲）", parseUnit("10").error, true);
  t("能力単位 0 は誤り", parseUnit("0").error, true);
  t("能力単位 3.25 は誤り", parseUnit("3.25").error, true);
  t("能力単位 空欄", parseUnit("").blank, true);
  t("fmtCenti 149.99", fmtCenti(14999), "149.99");
  t("fmtCenti 60", fmtCenti(6000), "60");
  t("fmtTenth 3", fmtTenth(30), "3");
  t("fmtTenth 0.5", fmtTenth(5), "0.5");
  t("fmtUnits 2.8", fmtUnits(28000, 10000), "2.8");
  t("fmtUnits 0.9999 は 1 に切り上げ", fmtUnits(9999, 10000), "1");
  t("fmtUnits 1.4", fmtUnits(28000, 20000), "1.4");
  t("countFor ちょうど 3単位 / 3 → 1本", countFor(30000, 10000, 30), 1);
  t("countFor 3.0001単位 / 3 → 2本", countFor(30001, 10000, 30), 2);

  // (1)(3) 第1号ロ・小規模特定飲食店等（雑居ビルの小さな居酒屋）
  {
    const r = run("3ro", [F(60, { kitchen: "12" })], { tenant: true, buildingArea: "400" });
    t("居酒屋60㎡（安全装置なし）: 要る", r.verdict, "required");
    t("居酒屋60㎡: 第1号ロ", r.basis, "1ro");
    t("居酒屋60㎡: 小規模特定飲食店等", r.small, true);
    t("居酒屋60㎡: 能力単位 0.6（厨房は加算しない）", units(r), "0.6");
    t("居酒屋60㎡: 加算なし", r.kitchenAdded, false);
    t("居酒屋60㎡: 1本", r.count, 1);
    t("居酒屋60㎡（1つの階）: 火を使う階として置く階に入る", r.rows.length === 1 && r.rows[0].n === 1, true);
    t("居酒屋60㎡（1つの階）: 火を使う階と推定", r.floors[0].fireHere, true);
    t("居酒屋60㎡: 東京都の第7項 0.6＋12÷25＝1.08", fmtUnits(r.tokyo.smallKitchen.scaled, r.den), "1.08");
    t("居酒屋60㎡: 東京都でも1本", r.tokyo.smallKitchen.count, 1);
    t("居酒屋60㎡: 雑居ビルの第1項は出さない（国の基準で要る）", r.tokyo.mixed, undefined);
  }
  // 延べ149.99㎡／150㎡（安全装置なし）: 150㎡から加算する
  {
    const a = run("3ro", [F("149.99", { kitchen: "25" })]);
    t("149.99㎡（安全装置なし）: 小規模", a.small, true);
    t("149.99㎡: 加算しない 1.4999→1.5", units(a), "1.5");
    const b = run("3ro", [F("150", { kitchen: "25" })]);
    t("150㎡（安全装置なし）: 小規模でない", b.small, false);
    t("150㎡: 第1号ロ", b.basis, "1ro");
    t("150㎡: 1.5＋25÷25＝2.5", units(b), "2.5");
    t("150㎡: 加算した", b.kitchenAdded, true);
    t("150㎡: 加算しない場合は 1.5", fmtUnits(b.scaledNoKitchen, b.den), "1.5");
    const c = run("3ro", [F(150, { kitchen: "50" })]);
    t("150㎡ 厨房50㎡: 1.5＋2＝3.5 → 2本", c.count, 2);
    t("150㎡ 厨房50㎡: 加算しなければ1本", c.countNoKitchen, 1);
    t("加算しない場合の本数は、加算したときだけ出す", run("4", [F(150)]).countNoKitchen, null);
  }
  // 安全装置がすべてにある（第1号ロに当たらない）: 150㎡で第2号ロ
  {
    const a = run("3ro", [F("149.99", { kitchen: "20" })], { fire: "protected" });
    t("149.99㎡（すべて安全装置）: 国の基準では要らない", a.verdict, "not_required");
    t("149.99㎡（すべて安全装置）: 東京都の第2項第3号", a.tokyo.firePlace, true);
    const b = run("3ro", [F("150", { kitchen: "20" })], { fire: "protected" });
    t("150㎡（すべて安全装置）: 要る", b.verdict, "required");
    t("150㎡（すべて安全装置）: 第2号ロ", b.basis, "2ro");
    t("150㎡（すべて安全装置）: 1.5＋0.8＝2.3", units(b), "2.3");
    const c = run("3i", [F("150")], { fire: "none" });
    t("料理店150㎡（火なし）: 第2号ロ", c.basis, "2ro");
    const d = run("3ro", [F("100", { kitchen: "10" })], { fire: "none" });
    t("飲食店100㎡（電気だけ）: 国の基準では要らない", d.verdict, "not_required");
    t("飲食店100㎡（電気だけ）: 東京都の厨房の扱いを出す", d.tokyo.firePlaceElectric, true);
    t("飲食店100㎡（電気だけ）: 火のある厨房の扱いは出さない", d.tokyo.firePlace, undefined);
  }
  // 延べ160㎡・厨房30㎡ → 1.6＋1.2＝2.8 → 能力単位3の消火器なら1本
  {
    const r = run("3ro", [F(160, { kitchen: "30" })]);
    t("160㎡・厨房30㎡: 2.8", units(r), "2.8");
    t("160㎡・厨房30㎡: 能力単位3なら1本", r.count, 1);
    const r2 = run("3ro", [F(160, { kitchen: "30" })], { unit: "2" });
    t("160㎡・厨房30㎡: 能力単位2なら2本", r2.count, 2);
    const r3 = run("3ro", [F(160, { kitchen: "30" })], { unit: "" });
    t("能力単位が空欄なら本数を出さない", r3.count, null);
    t("能力単位が空欄でも能力単位の合計は出す", units(r3), "2.8");
  }
  // (2) 物販 149.99／150、（十五）項 299.99／300、耐火＋難燃で2倍
  {
    t("物販149.99㎡: 国の基準では要らない", run("4", [F("149.99")]).verdict, "not_required");
    const s = run("4", [F("150")]);
    t("物販150㎡: 第2号イ", s.basis, "2i");
    t("物販150㎡: 1.5", units(s), "1.5");
    t("物販300㎡: ちょうど3単位で1本", run("4", [F("300")]).count, 1);
    t("物販300.01㎡: 2本", run("4", [F("300.01")]).count, 2);
    t("物販300㎡（耐火＋難燃）: 1.5", units(run("4", [F("300")], { fireproof: true })), "1.5");
    t("事務所299.99㎡: 国の基準では要らない", run("15", [F("299.99")]).verdict, "not_required");
    const o = run("15", [F("300")]);
    t("事務所300㎡: 第3号", o.basis, "3");
    t("事務所300㎡: 300÷200＝1.5", units(o), "1.5");
    t("事務所300㎡（耐火＋難燃）: 300÷400＝0.75", units(run("15", [F("300")], { fireproof: true })), "0.75");
    t("耐火＋難燃: 厨房は25㎡のまま（150㎡ 厨房25 → 0.75＋1＝1.75）", units(run("3ro", [F("150", { kitchen: "25" })], { fireproof: true })), "1.75");
    t("物販の火の選択は無視（null）", run("4", [F("150")], { fire: "unprotected" }).fire, null);
  }
  // (5) 階ごとに数える。どの階も最低1本
  {
    const r = run("4", [F(90), F(70)]);
    t("物販 90＋70: 要る", r.verdict, "required");
    t("物販 90＋70: 階ごと 1＋1＝2本", r.count, 2);
    t("物販 90＋70: 能力単位 1.6", units(r), "1.6");
    t("物販 90＋70: 建物全体で数えても2本（階ごとに1本）", r.countWhole, 2);
    const big = run("4", [F(350), F(350), F(350)]);
    t("物販 350×3: 階ごと 2×3＝6本", big.count, 6);
    t("物販 350×3: 建物全体で数えると4本", big.countWhole, 4);
    t("物販 350×3: 能力単位 10.5", units(big), "10.5");
  }
  // (4) 小規模特定飲食店等の2つの階: 火を使う階にだけ置く・能力単位は店全体
  {
    const r = run("3ro", [F(60, { kitchen: "15", fireHere: true }), F(40)]);
    t("2階建て100㎡（1階だけ火）: 小規模", r.small, true);
    t("2階建て100㎡: 置く階は1つ", r.rows.length, 1);
    t("2階建て100㎡: 置くのは1階", r.rows[0].n, 1);
    t("2階建て100㎡: 能力単位は店全体 1.0", units(r), "1");
    t("2階建て100㎡: 1本", r.count, 1);
    const u = run("3ro", [F(60, { kitchen: "15", fireHere: true }), F(50, { kitchen: "10", upper: true, fireHere: true })]);
    t("1階＋3階50㎡（どちらも火）: 置く階は2つ", u.rows.length, 2);
    t("1階＋3階50㎡: 3階の厨房だけ加算 1.1＋0.4＝1.5", units(u), "1.5");
    t("1階＋3階50㎡: 2本（階ごとに1本）", u.count, 2);
    const v = run("3ro", [F(60, { kitchen: "15", fireHere: true }), F("49.99", { upper: true })]);
    t("1階＋3階49.99㎡（3階は火なし）: 置く階は1つ", v.rows.length, 1);
    const w = run("3ro", [F(60, { fireHere: true }), F(50, { upper: true })]);
    t("1階＋3階50㎡（3階は火なし）: 3階にも置く", w.rows.length, 2);
    t("1階だけの店は火を使う階を選ばなくてよい", run("3ro", [F(60)]).ok, true);
  }
  // (1) 第5号: 地階・無窓階・3階以上で50㎡以上
  {
    const o = run("15", [F(280, { upper: true })]);
    t("3階の事務所280㎡: その階に要る", o.verdict, "required_floors");
    t("3階の事務所280㎡: 第5号", o.basis, "5");
    t("3階の事務所280㎡: 1.4", units(o), "1.4");
    t("3階の事務所280㎡: 1本", o.count, 1);
    t("地階のバー50㎡（すべて安全装置）: 要る", run("3ro", [F(50, { upper: true })], { fire: "protected" }).verdict, "required_floors");
    const bar = run("3ro", [F(55, { upper: true, kitchen: "8" })], { fire: "protected" });
    t("地階のバー55㎡ 厨房8㎡: 0.55＋0.32＝0.87", units(bar), "0.87");
    t("地階49.99㎡（単独の建物）: 国の基準では要らない", run("3ro", [F("49.99", { upper: true })], { fire: "protected" }).verdict, "not_required");
    const ten = run("3ro", [F("49.99", { upper: true })], { fire: "protected", tenant: true });
    t("地階49.99㎡（雑居ビルのテナント）: その階全体で決まる", ten.verdict, "undetermined");
    t("地階49.99㎡（テナント）: その階を挙げる", ten.openFloors.length, 1);
    const two = run("4", [F(60, { upper: true }), F(30, { upper: true })], { tenant: true });
    t("テナント 3階60㎡＋4階30㎡: 3階に要る", two.verdict, "required_floors");
    t("テナント 3階60㎡＋4階30㎡: 4階はその階全体で決まる", two.openFloors.length === 1 && two.openFloors[0].n === 2, true);
    t("1階の物販100㎡（単独）: 国の基準では要らない", run("4", [F(100)]).verdict, "not_required");
    t("2階の物販100㎡（テナント・地階等でない）: 国の基準では要らない", run("4", [F(100)], { tenant: true }).verdict, "not_required");
    t("第1号ロなら地階等でも店全体で要る（第5号ではない）", run("3ro", [F(60, { upper: true })]).basis, "1ro");
  }
  // (8) 東京都の条例の例
  {
    const a = run("4", [F(80)], { tenant: true, buildingArea: "150" });
    t("雑居ビル150㎡のテナント（国では要らない）: 第1項を出す", a.tokyo.mixed, true);
    t("雑居ビル149.99㎡: 第1項を出さない", run("4", [F(80)], { tenant: true, buildingArea: "149.99" }).tokyo.mixed, undefined);
    t("単独の建物: 第1項を出さない", run("4", [F(80)], { tenant: false, buildingArea: "500" }).tokyo.mixed, undefined);
    t("事務所の社員食堂の厨房（国では要らない）: 第2項第3号", run("15", [F(200, { kitchen: "15" })]).tokyo.firePlace, true);
    t("厨房の無い物販: 第2項第3号を出さない", run("4", [F(80)]).tokyo.firePlace, undefined);
    t("150㎡以上の飲食店: 第7項は出さない（国の基準で加算）", run("3ro", [F(160, { kitchen: "30" })]).tokyo.smallKitchen, undefined);
    t("厨房の無い小さな飲食店: 第7項は出さない", run("3ro", [F(60)]).tokyo.smallKitchen, undefined);
  }
  // (9) 少量危険物・指定可燃物
  t("少量危険物・指定可燃物: 判定しない", run("3ro", [F(60)], { hazmat: true }).outOfScope, true);

  // (10) 入力の検証
  const bad = (name, fn, re) => {
    const r = fn();
    t(`誤り: ${name}`, !r.ok && r.errors.some((e) => re.test(e)), true);
  };
  bad("用途なし", () => run("", [F(60)]), /用途を選んで/);
  bad("床面積なし", () => run("3ro", [F("")]), /床面積を1つ以上/);
  bad("床面積が文字", () => run("3ro", [F("abc")]), /1つ目の階: 床面積は小数第2位まで/);
  bad("厨房が床面積より大きい", () => run("3ro", [F(20, { kitchen: "20.01" })]), /厨房などの床面積が、その階の床面積より大きく/);
  bad("厨房が文字", () => run("3ro", [F(20, { kitchen: "x" })]), /厨房などの床面積は小数第2位まで/);
  bad("能力単位 0", () => run("3ro", [F(60)], { unit: "0" }), /0\.1〜9\.9/);
  bad("能力単位 12", () => run("3ro", [F(60)], { unit: "12" }), /0\.1〜9\.9/);
  bad("建物全体が文字", () => run("4", [F(60)], { buildingArea: "x" }), /建物全体の延べ面積/);
  bad("2つの階で火を使う階を選んでいない", () => run("3ro", [F(60), F(40)]), /火を使う調理器具がある階を選んで/);
  bad("2つ目の階の誤りも階番号で出す", () => run("4", [F(60), F("1.234")]), /2つ目の階/);
  {
    t("厨房＝床面積はよい", run("3ro", [F(20, { kitchen: "20" })]).ok, true);
    t("すべて安全装置なら火を使う階を選ばなくてよい", run("3ro", [F(60), F(40)], { fire: "protected" }).ok, true);
    const r = run("4", [F(""), F(80, { kitchen: "", fireHere: true })]);
    t("床面積の空いた階は使わない", r.ok && r.floors.length === 1 && r.floors[0].n === 2, true);
    t("4つ目以降の階は使わない", run("4", [F(10), F(10), F(10), F(500)]).total, 3000);
    t("厨房0なら加算なし", run("3ro", [F(160, { kitchen: "0" })]).kitchenAdded, false);
  }

  // (11) 本文と定数の一致
  const html = readFileSync(new URL("./index.html", import.meta.url), "utf8");
  const has = (name, s) => t(`本文: ${name}`, html.includes(s), true);
  has("令10条1項1号ロ", "ロ　別表第一（三）項に掲げる防火対象物で、火を使用する設備又は器具（防火上有効な措置として総務省令で定める措置が講じられたものを除く。）を設けたもの");
  has("令10条1項2号（150㎡）", "二　次に掲げる防火対象物で、延べ面積が百五十平方メートル以上のもの");
  has("令10条1項3号（300㎡）", "（十五）項に掲げる防火対象物で、延べ面積が三百平方メートル以上のもの");
  has("令10条1項5号（50㎡）", "又は三階以上の階で、床面積が五十平方メートル以上のもの");
  has("令9条", "当該用途に供される一の防火対象物とみなす。");
  has("規則5条の4", "調理油過熱防止装置、自動消火装置又はその他の危険な状態の発生を防止するとともに、発生時における被害を軽減する安全機能を有する装置を設けることをいうものとする。");
  has("規則6条1項 100㎡", "令別表第一（一）項ロ、（三）項から（六）項まで、（九）項及び（十二）項から（十四）項までに掲げる防火対象物　百平方メートル");
  has("規則6条1項 200㎡", "令別表第一（七）項、（八）項、（十）項、（十一）項及び（十五）項に掲げる防火対象物　二百平方メートル");
  has("規則6条2項 2倍", "でした防火対象物にあっては、当該数値の二倍の数値とする。");
  has("規則6条5項 25㎡", "当該場所の床面積を二十五平方メートルで除して得た数以上の数値となるように設けなければならない。");
  has("規則6条5項 ただし書", "延べ面積が百五十平方メートル未満のもの（以下次項第二号において「小規模特定飲食店等」という。）");
  has("規則6条5項2号", "二　地階、無窓階又は三階以上の階であつて、床面積が五十平方メートル以上の階");
  has("規則6条6項 20m", "それぞれ一の消火器具に至る歩行距離が二十メートル以下となるように配置しなければならない。");
  has("規則6条6項2号", "令第十条第一項第一号ロに掲げる火を使用する設備又は器具が設けられている階（小規模特定飲食店等に、前項第二号に掲げる階が存する場合は、当該階を含む。）ごとに");
  has("規則6条1項 住宅用消火器を除く", "大型消火器及び住宅用消火器を除く。");
  has("運用通知 1(1)", "業として飲食物を提供するため、当該飲食物の調理を目的として、消防法（昭和23年法律第186号）第９条に規定する「火を使用する設備」又は「火を使用する器具」");
  has("運用通知 立ち消え防止", "立ち消え防止安全装置については、「その他の危険な状態の発生を防止するとともに、発生時における被害を軽減する安全機能を有する装置」に該当しないものであること。");
  has("運用通知 2(2)", "能力単位の合計数の加算を行わないこととし");
  has("東京消防庁 厨房", "「その他多量の火気を使用する場所」は、飲食店の小規模ガスこんろを設置した場所及び社員食堂の厨房");
  has("東京消防庁 (ｱ)", "(ｱ) 厨房（個人の厨房を除く。）");
  has("東京都条例36条1項", "延べ面積が百五十平方メートル以上のものには、消火器具を設けなければならない。");
  has("東京都条例36条2項3号", "三　鍛冶場、ボイラー室、乾燥室、サウナ室その他多量の火気を使用する場所");
  has("東京都条例36条7項", "当該場所の床面積を二十五平方メートルで除して得た数以上の数値となるように設けなければならない。（東京都火災予防条例 第36条第7項）");
  has("e-Gov 消防法", "https://laws.e-gov.go.jp/law/323AC1000000186");
  has("e-Gov 施行令", "https://laws.e-gov.go.jp/law/336CO0000000037");
  has("e-Gov 施行規則", "https://laws.e-gov.go.jp/law/336M50000008006");
  t("本文: 用途の選択肢は calc.js の一覧から作る", html.includes("Object.entries(USES)"), true);
  t("本文: 火の選択肢は calc.js の一覧から作る", html.includes("Object.entries(FIRE)"), true);

  return out;
}
