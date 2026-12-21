// 店舗の自動火災報知設備が要るかのテスト
// verify.mjs から毎回実行される。境界値を必ず含めること。
//
// 守らなければならないこと:
//   (1) 施行令 第21条第1項 第3号（延べ300㎡）・第7号（避難階以外の階＝地階・3階以上、階段1つ）・第10号（（三）項の地階・無窓階100㎡）・第14号（11階以上）
//   (2) 第7号は1階・2階を見ない（第4条の2の2第2号）。屋外階段・避難上有効な構造なら1つでよい（施行規則 第4条の2の3）
//   (3) 第10号は（四）項だけの建物には当たらない。第3号・第7号に当たる建物は除く
//   (4) 雑居ビルは第3号・第7号・第10号・第14号を建物全体で見る（第9条）: ほかのテナントしだいなら「要らない」と言わない
//   (5) 小規模特定用途複合防火対象物（1/10以下かつ300㎡未満）は店の部分に感知器を設けない。地階・無窓階・3階以上は階全体しだい、11階以上は要る
//   (6) 特定小規模施設（省令156号 第2条第1号イ）: 第7号・第10号で延べ300㎡未満。第3号・第14号は除く
//   (7) 東京都 第41条第4項第3号（小規模特定用途複合で延べ1,000㎡以上）の表示条件
//   (8) 「分からない」は要る側（階段1つ・無窓階）に倒し、そのことを結果に出す
//   (9) 入力の検証・使わない欄の無視
//   (10) 本文の引用が calc.js の定数と食い違わないこと

import { readFileSync } from "node:fs";
import { USES, LEVELS, STAIRS, WINDOW, LIMITS, MAX_FLOORS, parseCenti, fmtCenti, calculate } from "./calc.js";

const eq = (name, actual, expected) => ({
  name,
  ok: Object.is(actual, expected),
  expected: String(expected),
  actual: String(actual),
});

const F = (level, area, windowless = "no") => ({ level, area: String(area), windowless });
const run = (use, floors, o = {}) => calculate({
  use, floors, tenant: o.tenant ?? false, buildingArea: o.buildingArea ?? "", specificTotal: o.specificTotal ?? "",
  stairs: o.stairs ?? "two", othersUpper: o.othersUpper ?? "unknown",
});
const T = (o = {}) => ({ tenant: true, ...o });

export default function cases() {
  const out = [];
  const t = (name, actual, expected) => out.push(eq(name, actual, expected));

  // (1) 定数
  t("第3号 延べ300㎡", LIMITS.whole, 300);
  t("第10号 100㎡", LIMITS.basement, 100);
  t("第11号 300㎡", LIMITS.upperFloor, 300);
  t("小規模特定用途複合 1/10", LIMITS.smallMixedRatio, 10);
  t("小規模特定用途複合 300㎡未満", LIMITS.smallMixedArea, 300);
  t("特定小規模施設 300㎡未満", LIMITS.tokusho, 300);
  t("東京都 第41条第4項第3号 1,000㎡", LIMITS.tokyoSmallMixed, 1000);
  t("階は3つまで", MAX_FLOORS, 3);
  t("用途は3つ（（三）項イ・ロ・（四）項）", Object.keys(USES).join(","), "3i,3ro,shop");
  t("（三）項イは飲食", USES["3i"].food, true);
  t("（四）項は飲食でない", USES.shop.food, false);
  t("地階は避難階以外の階", LEVELS.b.upper, true);
  t("1階は避難階以外の階でない", LEVELS.f1.upper, false);
  t("2階は避難階以外の階でない（一階及び二階を除く）", LEVELS.f2.upper, false);
  t("3階〜10階は避難階以外の階", LEVELS.f3.upper, true);
  t("11階以上は避難階以外の階", LEVELS.f11.upper, true);
  t("階段の選択肢は5つ", Object.keys(STAIRS).join(","), "none,two,safe,one,unknown");
  t("無窓階の選択肢は3つ", Object.keys(WINDOW).join(","), "no,yes,unknown");

  // 入力の解釈
  t("床面積 300 → 30000", parseCenti("300").value, 30000);
  t("床面積 299.99 → 29999", parseCenti("299.99").value, 29999);
  t("床面積 0.5 → 50", parseCenti("0.5").value, 50);
  t("床面積 小数第3位は誤り", parseCenti("1.234").error, true);
  t("床面積 負は誤り", parseCenti("-1").error, true);
  t("床面積 全角は誤り", parseCenti("１００").error, true);
  t("床面積 空欄", parseCenti(" ").blank, true);
  t("床面積 100,000㎡まで", parseCenti("100000").value, 10000000);
  t("床面積 100,000.01㎡は誤り", parseCenti("100000.01").error, true);
  t("fmtCenti 299.99", fmtCenti(29999), "299.99");
  t("fmtCenti 120", fmtCenti(12000), "120");
  t("fmtCenti 0.5", fmtCenti(50), "0.5");

  // (1) 店だけの建物の第3号: 延べ300㎡
  let r = run("3ro", [F("f1", "299.99")]);
  t("飲食店 1階 299.99㎡: 国の基準では要らない", r.verdict, "not_required");
  t("飲食店 1階 299.99㎡: 号なし", r.basis, null);
  r = run("3ro", [F("f1", "300")]);
  t("飲食店 1階 300㎡: 要る", r.verdict, "required");
  t("飲食店 1階 300㎡: 第3号", r.basis, "3");
  r = run("3ro", [F("f1", "150"), F("f2", "150")]);
  t("飲食店 1階150＋2階150＝300㎡: 第3号", r.basis, "3");
  t("飲食店 延べは店の合計", r.bld, 30000);
  r = run("shop", [F("f1", "150"), F("f2", "149.99")]);
  t("物販店 299.99㎡: 要らない", r.verdict, "not_required");
  r = run("shop", [F("f1", "150"), F("f2", "150")]);
  t("物販店 300㎡: 第3号", r.basis, "3");
  r = run("3i", [F("f1", "100")], { buildingArea: "300" });
  t("料理店 店100㎡・建物の延べ300㎡を入れた: 第3号", r.basis, "3");
  t("料理店 建物の延べを使う", r.bld, 30000);

  // (2) 第7号: 3階以上・地階に店、階段1つ
  r = run("3ro", [F("f1", "100"), F("f2", "100"), F("f3", "40")], { stairs: "one" });
  t("3階建て240㎡・3階に店・階段1つ（屋内）: 要る", r.verdict, "required");
  t("同: 第7号", r.basis, "7");
  t("同: 特定小規模施設用で代えられる", r.tokusho, true);
  t("同: 階段は前提にしていない", r.assumedStairs, false);
  r = run("3ro", [F("f1", "100"), F("f2", "100"), F("f3", "40")], { stairs: "two" });
  t("同・階段2つ: 要らない", r.verdict, "not_required");
  r = run("3ro", [F("f1", "100"), F("f2", "100"), F("f3", "40")], { stairs: "safe" });
  t("同・階段1つ（屋外・避難上有効な構造）: 要らない", r.verdict, "not_required");
  r = run("3ro", [F("f1", "100"), F("f2", "100"), F("f3", "40")], { stairs: "unknown" });
  t("同・階段分からない: 第7号として要る", r.basis, "7");
  t("同・階段分からない: 前提にしたと出す", r.assumedStairs, true);
  r = run("3ro", [F("f1", "100"), F("f2", "100")], { stairs: "one" });
  t("2階建て・階段1つ: 2階は避難階以外の階でない → 要らない", r.verdict, "not_required");
  t("同: 第7号に当たらない", r.basis, null);
  r = run("shop", [F("b", "120"), F("f1", "100")], { stairs: "one" });
  t("物販店 地階120＋1階100・階段1つ: 第7号（地階は避難階以外の階）", r.basis, "7");
  r = run("3ro", [F("f1", "150"), F("f3", "149.99")], { stairs: "one" });
  t("延べ299.99㎡・3階・階段1つ: 第7号", r.basis, "7");
  t("同: 特定小規模施設用で代えられる", r.tokusho, true);
  r = run("3ro", [F("f1", "150"), F("f3", "150")], { stairs: "one" });
  t("延べ300㎡・3階・階段1つ: 第3号が先", r.basis, "3");
  t("同: 第3号は特定小規模施設に当たらない", r.tokusho, false);
  r = run("3ro", [F("f1", "100")], { stairs: "none" });
  t("1階だけ・地階も3階以上も無い: 要らない", r.verdict, "not_required");
  r = run("3ro", [F("f1", "100")], { stairs: "unknown" });
  t("店だけの建物で1階だけ・階段分からない: 第7号にしない", r.basis, null);
  t("同: 階段の前提を出さない（判定に効いていない）", r.assumedStairs, false);
  r = run("3ro", [F("f1", "150"), F("f2", "150")], { buildingArea: "3000" });
  t("店だけの建物では小規模特定用途複合を判定しない", r.smallMixed, null);

  // (3) 第10号: （三）項の地階・無窓階 100㎡
  r = run("3ro", [F("b", "99.99"), F("f1", "100")]);
  t("居酒屋 地階99.99㎡: 要らない", r.verdict, "not_required");
  r = run("3ro", [F("b", "100"), F("f1", "90")]);
  t("居酒屋 地階100㎡: その階に要る", r.verdict, "required_floors");
  t("同: 第10号", r.reqFloors.map((x) => `${x.n}:${x.basis}`).join(","), "1:10");
  t("同: 特定小規模施設用で代えられる", r.tokusho, true);
  r = run("shop", [F("b", "150"), F("f1", "100")]);
  t("物販店 地階150㎡・階段2つ: 第10号は（四）項に当たらない", r.verdict, "not_required");
  r = run("3ro", [F("f1", "100", "yes")]);
  t("飲食店 1階が無窓階100㎡: 第10号", r.reqFloors.map((x) => x.basis).join(","), "10");
  t("同: 無窓階は前提にしていない", r.assumedWindow.length, 0);
  r = run("3ro", [F("f1", "100", "unknown")]);
  t("飲食店 1階 無窓階か分からない100㎡: 第10号", r.reqFloors.map((x) => x.basis).join(","), "10");
  t("同: 無窓階として判定したと出す", r.assumedWindow.map((f) => f.n).join(","), "1");
  r = run("3ro", [F("f1", "100", "no")]);
  t("飲食店 1階 窓あり100㎡: 要らない", r.verdict, "not_required");
  r = run("3ro", [F("f2", "99.99", "unknown")]);
  t("飲食店 2階 無窓階か分からない99.99㎡: 要らない", r.verdict, "not_required");
  t("同: 前提を出さない（判定に効いていない）", r.assumedWindow.length, 0);
  r = run("3ro", [F("f1", "100"), F("f2", "120", "yes")]);
  t("2つ目の階だけ無窓階120㎡: 2つ目の階に要る", r.reqFloors.map((x) => `${x.n}:${x.basis}`).join(","), "2:10");
  r = run("3ro", [F("b", "150"), F("f1", "100"), F("f3", "40")], { stairs: "one" });
  t("第7号に当たるときは第10号を出さない（第7号を除く）", r.reqFloors.length, 0);
  t("同: 建物全体", r.verdict, "required");
  r = run("3ro", [F("b", "150"), F("f1", "150")]);
  t("延べ300㎡で地階150㎡: 第3号が先（第10号は第3号を除く）", r.basis, "3");
  t("同: 階ごとの号は出さない", r.reqFloors.length, 0);

  // (1) 第14号: 11階以上
  r = run("3ro", [F("f11", "50")]);
  t("11階以上の50㎡: その階に要る", r.reqFloors.map((x) => x.basis).join(","), "14");
  t("同: 第14号は特定小規模施設に当たらない", r.tokusho, false);
  r = run("3ro", [F("f3", "50")]);
  t("3〜10階の50㎡・階段2つ: 要らない", r.verdict, "not_required");

  // (4) 雑居ビル: 第3号は建物全体
  r = run("3ro", [F("f1", "60")], T({ buildingArea: "299.99", stairs: "two" }));
  t("雑居 延べ299.99㎡・1階60㎡・階段2つ: 要らない", r.verdict, "not_required");
  r = run("3ro", [F("f1", "60")], T({ buildingArea: "300", stairs: "two" }));
  t("雑居 延べ300㎡・1階60㎡: 第3号（建物全体）", r.basis, "3");
  t("同: 店60㎡が延べの1/10（30㎡）を超えるので小規模特定用途複合に当たらない", r.smallMixed, false);
  t("同: 要る（建物全体）", r.verdict, "required");

  // (5) 小規模特定用途複合防火対象物
  r = run("3ro", [F("f1", "60")], T({ buildingArea: "1200", specificTotal: "60" }));
  t("雑居 延べ1,200㎡・店などの合計60㎡: 小規模特定用途複合", r.smallMixed, true);
  t("同: 店の部分は感知器が要らない", r.verdict, "part_exempt");
  t("同: 東京都では延べ1,000㎡以上なので要る", r.tokyoSmallMixed, true);
  r = run("3ro", [F("f1", "60")], T({ buildingArea: "1200", specificTotal: "120" }));
  t("合計120㎡＝延べの1/10ちょうど: 小規模特定用途複合（以下）", r.smallMixed, true);
  r = run("3ro", [F("f1", "60")], T({ buildingArea: "1200", specificTotal: "120.01" }));
  t("合計120.01㎡: 1/10を超える → 当たらない", r.smallMixed, false);
  t("同: 要る（建物全体）", r.verdict, "required");
  t("同: 東京都の第4項第3号は出さない", r.tokyoSmallMixed, false);
  r = run("3ro", [F("f1", "60")], T({ buildingArea: "5000", specificTotal: "299.99" }));
  t("延べ5,000㎡・合計299.99㎡: 小規模特定用途複合（300㎡未満）", r.smallMixed, true);
  r = run("3ro", [F("f1", "60")], T({ buildingArea: "5000", specificTotal: "300" }));
  t("延べ5,000㎡・合計300㎡: 当たらない（300㎡未満でない）", r.smallMixed, false);
  r = run("3ro", [F("f1", "120.01")], T({ buildingArea: "1200" }));
  t("合計空欄でも店だけで1/10を超える: 当たらない", r.smallMixed, false);
  r = run("3ro", [F("f1", "120")], T({ buildingArea: "1200" }));
  t("合計空欄・店だけで1/10ちょうど: 分からない", r.smallMixed, null);
  r = run("3ro", [F("f1", "150"), F("f2", "150")], T({ buildingArea: "5000" }));
  t("合計空欄・店だけで300㎡: 当たらない", r.smallMixed, false);
  r = run("3ro", [F("f1", "60")], T({ buildingArea: "999.99", specificTotal: "60" }));
  t("延べ999.99㎡の小規模特定用途複合: 東京都の第4項第3号に当たらない", r.tokyoSmallMixed, false);
  t("同: 店の部分は感知器が要らない", r.verdict, "part_exempt");
  r = run("3ro", [F("f1", "60")], T({ buildingArea: "1000", specificTotal: "60" }));
  t("延べ1,000㎡の小規模特定用途複合: 東京都の第4項第3号に当たる", r.tokyoSmallMixed, true);
  r = run("3ro", [F("f1", "60")], T({ buildingArea: "1200" }));
  t("合計空欄・延べ1,200㎡: 小規模特定用途複合かは分からない", r.smallMixed, null);
  t("同: 東京都の条件を出す", r.tokyoSmallMixed, true);
  t("同: 要る（建物全体）", r.verdict, "required");
  r = run("3ro", [F("f3", "60")], T({ buildingArea: "1200", specificTotal: "60", stairs: "one" }));
  t("小規模特定用途複合で3階: その階全体しだい", r.verdict, "undetermined");
  t("同: 第11号の部分か", r.open.map((o) => `${o.kind}:${o.n}`).join(","), "11floor:1");
  r = run("3ro", [F("b", "60")], T({ buildingArea: "1200", specificTotal: "60" }));
  t("小規模特定用途複合で地階: その階全体しだい", r.verdict, "undetermined");
  r = run("3ro", [F("f1", "60", "unknown")], T({ buildingArea: "1200", specificTotal: "60" }));
  t("小規模特定用途複合で1階・無窓階か分からない: その階全体しだい", r.verdict, "undetermined");
  t("同: 無窓階として判定したと出す", r.assumedWindow.length, 1);
  r = run("3ro", [F("f11", "60")], T({ buildingArea: "3000", specificTotal: "60" }));
  t("小規模特定用途複合で11階以上: その階に要る（第14号の部分は除かれる）", r.verdict, "required_floors");
  t("同: 第14号", r.reqFloors.map((x) => x.basis).join(","), "14");
  r = run("3ro", [F("f2", "60")], T({ buildingArea: "1200", specificTotal: "60" }));
  t("小規模特定用途複合で2階・窓あり: 店の部分は感知器が要らない", r.verdict, "part_exempt");
  t("同: 特定小規模施設は出さない", r.tokusho, false);

  // (4) 雑居ビル 300㎡未満: 第7号は建物全体
  r = run("3ro", [F("f3", "40")], T({ buildingArea: "240", stairs: "one" }));
  t("雑居 延べ240㎡・3階のバー40㎡・階段1つ: 第7号", r.basis, "7");
  t("同: 自分の階で当たる", r.byOthers, false);
  t("同: 特定小規模施設用で代えられる", r.tokusho, true);
  r = run("3ro", [F("f3", "40")], T({ buildingArea: "240", stairs: "two" }));
  t("同・階段2つ: 要らない", r.verdict, "not_required");
  r = run("3ro", [F("f1", "40")], T({ buildingArea: "240", stairs: "one", othersUpper: "yes" }));
  t("雑居 1階の店・ほかのテナントが3階以上・階段1つ: 第7号", r.basis, "7");
  t("同: ほかのテナントで当たる", r.byOthers, true);
  r = run("3ro", [F("f1", "40")], T({ buildingArea: "240", stairs: "one", othersUpper: "unknown" }));
  t("同・ほかのテナント分からない: ほかの部分しだい", r.verdict, "undetermined");
  t("同: 第7号の条件", r.open.map((o) => o.kind).join(","), "7others");
  r = run("3ro", [F("f1", "40")], T({ buildingArea: "240", stairs: "unknown", othersUpper: "unknown" }));
  t("同・階段も分からない: ほかの部分しだい（要らないと言わない）", r.verdict, "undetermined");
  r = run("3ro", [F("f1", "40")], T({ buildingArea: "240", stairs: "one", othersUpper: "no" }));
  t("同・ほかのテナント入っていない: 要らない", r.verdict, "not_required");
  r = run("3ro", [F("f1", "40")], T({ buildingArea: "240", stairs: "two", othersUpper: "yes" }));
  t("同・階段2つ: ほかのテナントがいても要らない", r.verdict, "not_required");
  r = run("3ro", [F("f1", "40")], T({ buildingArea: "240", stairs: "none", othersUpper: "unknown" }));
  t("同・地階も3階以上も無いビル: 要らない", r.verdict, "not_required");

  // (4) 雑居ビル 300㎡未満: 第10号は階全体（（二）項・（三）項の合計）
  r = run("3ro", [F("b", "100")], T({ buildingArea: "240" }));
  t("雑居 地階の居酒屋100㎡: 第10号", r.reqFloors.map((x) => x.basis).join(","), "10");
  t("同: 特定小規模施設用で代えられる", r.tokusho, true);
  r = run("3ro", [F("b", "99.99")], T({ buildingArea: "240" }));
  t("雑居 地階の居酒屋99.99㎡: ほかの飲食店などしだい", r.verdict, "undetermined");
  t("同: 第10号の条件", r.open.map((o) => `${o.kind}:${o.n}`).join(","), "10others:1");
  r = run("shop", [F("b", "150")], T({ buildingArea: "240" }));
  t("雑居 地階の物販店150㎡: その階の飲食店などしだい", r.verdict, "undetermined");
  r = run("shop", [F("f1", "150")], T({ buildingArea: "240" }));
  t("雑居 1階の物販店150㎡（窓あり）: 要らない", r.verdict, "not_required");
  r = run("3ro", [F("f2", "60", "yes")], T({ buildingArea: "240" }));
  t("雑居 2階の無窓階の飲食店60㎡: ほかの飲食店などしだい", r.verdict, "undetermined");
  r = run("3ro", [F("f11", "60")], T({ buildingArea: "240" }));
  t("雑居 11階以上: 第14号", r.reqFloors.map((x) => x.basis).join(","), "14");
  r = run("3ro", [F("b", "100"), F("f2", "60", "yes")], T({ buildingArea: "240" }));
  t("雑居 地階100㎡（要る）と2階の無窓階60㎡（しだい）: 要る階を先に出す", r.verdict, "required_floors");
  t("同: しだいの階も残す", r.open.map((o) => `${o.kind}:${o.n}`).join(","), "10others:2");

  // (9) 入力の検証
  t("用途なし: 誤り", run("", [F("f1", "60")]).ok, false);
  t("用途なし: 文言", run("", [F("f1", "60")]).errors[0], "用途を選んでください");
  t("床面積なし: 誤り", run("3ro", []).errors[0], "店の床面積を1つ以上入れてください");
  t("床面積0だけ: 誤り", run("3ro", [F("f1", "0")]).ok, false);
  t("床面積 文字: 誤り", run("3ro", [F("f1", "abc")]).errors[0], "1つ目の階: 床面積は小数第2位までの数で入れてください");
  t("雑居で延べ空欄: 誤り", run("3ro", [F("f1", "60")], T({ buildingArea: "" })).errors[0], "ビル全体の延べ面積を入れてください（300㎡以上かどうかで決まります）");
  t("延べが店より小さい: 誤り", run("3ro", [F("f1", "60")], { buildingArea: "59.99" }).ok, false);
  t("延べが店と同じ: 可", run("3ro", [F("f1", "60")], { buildingArea: "60" }).ok, true);
  t("店などの合計が店より小さい: 誤り", run("3ro", [F("f1", "60")], T({ buildingArea: "1200", specificTotal: "59.99" })).ok, false);
  t("店などの合計が延べより大きい: 誤り", run("3ro", [F("f1", "60")], T({ buildingArea: "1200", specificTotal: "1200.01" })).ok, false);
  t("店などの合計 文字: 誤り", run("3ro", [F("f1", "60")], T({ buildingArea: "1200", specificTotal: "x" })).ok, false);
  t("3階に店があるのに「地階も3階以上も無い」: 誤り", run("3ro", [F("f3", "40")], { stairs: "none" }).ok, false);
  r = run("3ro", [F("f1", "60")], { specificTotal: "5" });
  t("店だけの建物では店などの合計を使わない", r.spec, null);
  r = run("3ro", [F("zz", "60")]);
  t("階の値が不正なら1階として扱う", r.floors[0].level, "f1");
  r = run("3ro", [F("b", "60", "yes")]);
  t("地階は無窓階の欄を使わない", r.floors[0].windowless, "no");
  r = calculate({ use: "3ro", floors: [F("f1", "60")], tenant: false, buildingArea: "", stairs: "zz" });
  t("階段の値が不正なら分からないとして扱う", r.stairs, "unknown");
  r = run("3ro", [F("f1", "60"), F("f2", ""), F("f3", "40")], { stairs: "one" });
  t("空欄の階は飛ばす（3つ目の階を使う）", r.floors.map((f) => f.n).join(","), "1,3");
  t("同: 第7号", r.basis, "7");
  r = run("3ro", [F("f1", "60"), F("f2", "10"), F("f2", "10"), F("f2", "10")]);
  t("4つ目の階は使わない", r.floors.length, 3);

  // (10) 本文と定数の一致
  const html = readFileSync(new URL("./index.html", import.meta.url), "utf8");
  const has = (name, s) => t(`本文: ${name}`, html.includes(s), true);
  has("第3号 延べ300㎡", "で、延べ面積が三百平方メートル以上のもの　イ　別表第一（一）項、（二）項イからハまで、（三）項、（四）項");
  has("第7号 階段二（屋外・避難上有効な構造は一）", "直通する階段が二（当該階段が屋外に設けられ、又は総務省令で定める避難上有効な構造を有する場合にあつては、一）以上設けられていないもの");
  has("第10号 100㎡", "床面積が百平方メートル（同表（十六）項イに掲げる防火対象物の地階又は無窓階にあつては、当該用途に供される部分の床面積の合計が百平方メートル）以上のもの");
  has("第11号 300㎡", "建築物の地階、無窓階又は三階以上の階で、床面積が三百平方メートル以上のもの");
  has("第14号 11階以上", "別表第一に掲げる防火対象物の十一階以上の階");
  has("避難階以外の階は1階・2階を除く", "一階及び二階を除くものとし");
  has("第9条 建物全体で見る号", "第二十一条第一項第三号、第七号、第十号及び第十四号");
  has("規則 第4条の2の3", "避難階段（屋内に設けるもので消防庁長官が定める部分を有するものに限る。）又は特別避難階段である場合とする");
  has("小規模特定用途複合 1/10・300㎡未満", "延べ面積の十分の一以下であり、かつ、三百平方メートル未満であるもの");
  has("規則 第23条第4項第1号ヘ 第11号〜第15号の部分を除く", "同項第五号及び第十一号から第十五号までに掲げる防火対象物の部分を除く");
  has("規則 第23条第4項第1号ヘ 500㎡未満", "五百平方メートル未満（同表（十一）項及び（十五）項に掲げる防火対象物の用途に供される部分にあつては、千平方メートル未満）");
  has("省令156号 第2条第1号イ", "（第三号から第六号まで、第八号、第十一号、第十二号、第十四号及び第十五号を除く。）に掲げる防火対象物又はその部分のうち、延べ面積又は床面積が三百平方メートル未満のもの");
  has("省令156号 第3条第1項", "自動火災報知設備に代えて用いることができる");
  has("東京都 第41条第4項第3号", "小規模特定用途複合防火対象物で、延べ面積が千平方メートル以上のもの");
  has("規則 第23条第4項第7号ヘ 7.5m", "垂直距離7.5mにつき1個以上");
  has("YMYL 概算", "この結果は概算です");
  has("最終判断は消防署", "所轄の消防署（予防課）");
  t("本文: 用途の選択肢は calc.js の一覧から作る", html.includes("Object.entries(USES)"), true);
  t("本文: 階段の選択肢は calc.js の一覧から作る", html.includes("Object.entries(STAIRS)"), true);
  t("本文: 階の選択肢は calc.js の一覧から作る", html.includes("Object.entries(LEVELS)"), true);
  t("本文: 無窓階の選択肢は calc.js の一覧から作る", html.includes("Object.entries(WINDOW)"), true);
  const js = readFileSync(new URL("./calc.js", import.meta.url), "utf8");
  t("calc.js: 根拠の版（施行令）", js.includes("336CO0000000037・版 20251001"), true);
  t("calc.js: 根拠の版（施行規則）", js.includes("336M50000008006・版 20260626"), true);
  t("calc.js: 根拠の版（省令156号）", js.includes("420M60000008156・版 20240723"), true);

  return out;
}
