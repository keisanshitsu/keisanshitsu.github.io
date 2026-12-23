// 店舗の避難器具が要るか・何個要るかのテスト
// verify.mjs から毎回実行される。境界値を必ず含めること。
//
// 守らなければならないこと:
//   (1) 施行令 第25条第1項 第3号（2階以上・地階で50人。耐火構造の建築物の2階を除く）・第5号（直通階段が2以上無い階で10人。
//       （三）項と、2階に（二）項・（三）項のある雑居ビルは2階から、ほかは3階から。地階は無い）。避難階（1階）と11階以上は除く
//   (2) 個数（第2項第1号）: 第3号は200人ごと・第5号は100人ごと（切り上げ）。店だけの建物は第3号が先、雑居ビルは多いほう
//   (3) 施行規則 第26条第1項（耐火構造＋避難階段等2以上で人数を倍）・第2項（屋外の避難階段等の数を引き、1未満なら設置しないことができる）。
//       階段が1つの階は1個を残す（仙台市の審査基準）
//   (4) 雑居ビル: 第3号は同じ用途の部分、第5号は階全体（第9条）。ほかのテナントしだいなら「要らない」と言わない
//   (5) 東京都 第44条（6階以上・30人。11階以上も）
//   (6) 「分からない」は要る側（耐火でない・階段1つ・2階に飲食店あり）に倒し、そのことを結果に出す
//   (7) 収容人員の算定（施行規則 第1条の3。T039 と同じ）と端数の境界
//   (8) 入力の検証
//   (9) 本文の引用が calc.js の定数と食い違わないこと

import { readFileSync } from "node:fs";
import { USES, LEVELS, FIRE, YESNO, METHODS, DEVICES, LIMITS, UNITS, parseCount, parseCenti, parseBenches, countOf, compare, calculate } from "./calc.js";

const eq = (name, actual, expected) => ({
  name,
  ok: Object.is(actual, expected),
  expected: String(expected),
  actual: String(actual),
});

// 収容人員を直接入れる形で判定する
const D = (use, level, occ, o = {}) => calculate({
  use, level, method: "direct", occDirect: String(occ), tenant: o.tenant ?? false, fire: o.fire ?? "no", twoF: o.twoF ?? "unknown",
  stairs: o.stairs ?? "2", evacStairs: o.evac ?? "", openStairs: o.open ?? "", othersFloor: o.others ?? "", sameUse: o.same ?? "unknown",
});
const C = (use, level, o = {}) => calculate({
  use, level, method: "calc", tenant: false, fire: "no", stairs: "2", ...o,
});

export default function cases() {
  const out = [];
  const t = (name, actual, expected) => out.push(eq(name, actual, expected));

  // (1) 定数
  t("第3号 50人", LIMITS.item3, 50);
  t("第5号 10人", LIMITS.item5, 10);
  t("第3号の階 200人ごと", LIMITS.unit3, 200);
  t("第5号の階 100人ごと", LIMITS.unit5, 100);
  t("東京都 第44条 30人", LIMITS.tokyo, 30);
  t("規則 第26条第1項 倍に読み替え", LIMITS.double, 2);
  t("長いす 0.5m", UNITS.bench, 50);
  t("飲食店の客席 3㎡", UNITS.seatArea, 300);
  t("物販店の飲食・休憩 3㎡", UNITS.eatArea, 300);
  t("物販店の売場など 4㎡", UNITS.salesArea, 400);
  t("用途は3つ", Object.keys(USES).join(","), "3i,3ro,shop");
  t("（三）項イは飲食の側", USES["3i"].food, true);
  t("（四）項は飲食でない", USES.shop.food, false);
  t("階の区分", Object.keys(LEVELS).join(","), "b,f1,f2,f3,f45,f6,f11");
  t("器具 第3号の地階", DEVICES["3"].b.join("・"), "避難はしご・避難用タラップ");
  t("器具 第3号の2階（8種）", DEVICES["3"].f2.join("・"), "滑り台・避難はしご・救助袋・緩降機・避難橋・滑り棒・避難ロープ・避難用タラップ");
  t("器具 第3号の3階（6種）", DEVICES["3"].f3.join("・"), "滑り台・避難はしご・救助袋・緩降機・避難橋・避難用タラップ");
  t("器具 第3号の4・5階", DEVICES["3"].f45.join("・"), "滑り台・避難はしご・救助袋・緩降機・避難橋");
  t("器具 第3号の6階以上", DEVICES["3"].f6.join("・"), "滑り台・避難はしご・救助袋・緩降機・避難橋");
  t("器具 第5号に地階は無い", DEVICES["5"].b, undefined);
  t("器具 第5号の2階", DEVICES["5"].f2.length, 8);
  t("器具 第5号の3階", DEVICES["5"].f3.length, 6);
  t("器具 第5号の6階以上", DEVICES["5"].f6.length, 5);
  t("countOf 100人で1", countOf(100, 100), 1);
  t("countOf 101人で2", countOf(101, 100), 2);
  t("countOf 200人で2", countOf(200, 100), 2);
  t("countOf 201人で3", countOf(201, 100), 3);
  t("countOf 0人でも1", countOf(0, 100), 1);
  t("compare 下限が届けば yes", compare(50, null, 50), "yes");
  t("compare 上限が届かなければ no", compare(40, 49, 50), "no");
  t("compare 上限が届けば open", compare(49, 50, 50), "open");
  t("compare 上限不明は open", compare(49, null, 50), "open");

  // (1) 第3号
  t("第3号: 3階 49人（階段2）→ 要らない", D("3ro", "f3", 49).verdict, "not_required");
  t("第3号: 3階 50人（階段2）→ 要る", D("3ro", "f3", 50).verdict, "required");
  t("第3号: 3階 50人 → 第3号で数える", D("3ro", "f3", 50).basis, "3");
  t("第3号: 3階 50人 → 1個", D("3ro", "f3", 50).count, 1);
  t("第3号: 地階 49人 → 要らない", D("shop", "b", 49).verdict, "not_required");
  t("第3号: 地階 50人 → 要る", D("shop", "b", 50).verdict, "required");
  t("第3号: 地階 50人 → 器具は避難はしご・避難用タラップ", D("shop", "b", 50).devices.join("・"), "避難はしご・避難用タラップ");
  t("第3号: 耐火でない2階 50人 → 要る", D("shop", "f2", 50, { fire: "no" }).verdict, "required");
  t("第3号: 耐火構造の2階 50人（階段2）→ 要らない", D("shop", "f2", 50, { fire: "yes" }).verdict, "not_required");
  t("第3号: 耐火構造の2階は第3号を見ない", D("3ro", "f2", 300, { fire: "yes" }).item3Applies, false);
  t("第3号: 耐火構造の3階は除かない", D("3ro", "f3", 50, { fire: "yes" }).verdict, "required");
  t("第3号: 耐火構造の地階は除かない", D("3ro", "b", 50, { fire: "yes" }).verdict, "required");
  t("第3号: 耐火か分からない2階 50人 → 要る", D("shop", "f2", 50, { fire: "unknown" }).verdict, "required");
  t("第3号: 耐火か分からない2階 → 前提を出す", D("shop", "f2", 50, { fire: "unknown" }).assumedFire, true);
  t("第3号: 耐火でない2階 → 前提は出さない", D("shop", "f2", 50, { fire: "no" }).assumedFire, false);
  t("第3号: 耐火か分からない3階（避難階段なし）→ 前提は出さない", D("shop", "f3", 50, { fire: "unknown" }).assumedFire, false);

  // (1) 第5号
  t("第5号: 飲食店の2階 階段1 9人 → 要らない", D("3ro", "f2", 9, { stairs: "1" }).verdict, "not_required");
  t("第5号: 飲食店の2階 階段1 10人 → 要る", D("3ro", "f2", 10, { stairs: "1" }).verdict, "required");
  t("第5号: 飲食店の2階 階段1 10人 → 第5号", D("3ro", "f2", 10, { stairs: "1" }).basis, "5");
  t("第5号: （三）項イの2階 階段1 10人 → 要る", D("3i", "f2", 10, { stairs: "1" }).verdict, "required");
  t("第5号: 飲食店の2階 階段2 49人 → 要らない", D("3ro", "f2", 49, { stairs: "2" }).verdict, "not_required");
  t("第5号: 耐火構造の飲食店の2階 階段1 10人 → 要る（第5号は耐火の2階を除かない）", D("3ro", "f2", 10, { stairs: "1", fire: "yes" }).verdict, "required");
  t("第5号: 物販店だけの建物の2階 階段1 49人 → 要らない", D("shop", "f2", 49, { stairs: "1" }).verdict, "not_required");
  t("第5号: 物販店だけの建物の2階は第5号の階でない", D("shop", "f2", 49, { stairs: "1" }).item5Level, false);
  t("第5号: 物販店の3階 階段1 9人 → 要らない", D("shop", "f3", 9, { stairs: "1" }).verdict, "not_required");
  t("第5号: 物販店の3階 階段1 10人 → 要る", D("shop", "f3", 10, { stairs: "1" }).verdict, "required");
  t("第5号: 地階は第5号の階でない（階段1 49人 → 要らない）", D("3ro", "b", 49, { stairs: "1" }).verdict, "not_required");
  t("第5号: 雑居ビルの2階の物販店 2階に飲食店なし → 要らない", D("shop", "f2", 20, { stairs: "1", tenant: true, others: "0", twoF: "no" }).verdict, "not_required");
  t("第5号: 雑居ビルの2階の物販店 2階に飲食店あり → 要る", D("shop", "f2", 20, { stairs: "1", tenant: true, others: "0", twoF: "yes" }).verdict, "required");
  t("第5号: 雑居ビルの2階の物販店 分からない → 要る", D("shop", "f2", 20, { stairs: "1", tenant: true, others: "0", twoF: "unknown" }).verdict, "required");
  t("第5号: 雑居ビルの2階の物販店 分からない → 前提を出す", D("shop", "f2", 20, { stairs: "1", tenant: true, others: "0", twoF: "unknown" }).assumedTwoF, true);
  t("第5号: 雑居ビルの2階の飲食店は前提を出さない", D("3ro", "f2", 20, { stairs: "1", tenant: true, others: "0", twoF: "unknown" }).assumedTwoF, false);
  t("第5号: 階段が空欄 → 1つとして要る", D("3ro", "f3", 10, { stairs: "" }).verdict, "required");
  t("第5号: 階段が空欄 → 前提を出す", D("3ro", "f3", 10, { stairs: "" }).assumedStairs, true);
  t("第5号: 階段が空欄でも避難階段が2つなら2つ以上", D("3ro", "f3", 10, { stairs: "", evac: "2" }).verdict, "not_required");
  t("第5号: 階段が空欄で避難階段が2つなら前提は出さない", D("3ro", "f3", 10, { stairs: "", evac: "2" }).assumedStairs, false);
  t("柱書: 1階は避難階", D("3ro", "f1", 500, { stairs: "1" }).verdict, "evac_floor");
  t("柱書: 11階以上は対象外", D("3ro", "f11", 500, { stairs: "1" }).verdict, "floor11");

  // (2) 個数
  t("個数: 第3号 200人 → 1個", D("3ro", "f3", 200).count, 1);
  t("個数: 第3号 201人 → 2個", D("3ro", "f3", 201).count, 2);
  t("個数: 第3号 400人 → 2個", D("3ro", "f3", 400).count, 2);
  t("個数: 第3号 401人 → 3個", D("3ro", "f3", 401).count, 3);
  t("個数: 第5号 100人（雑居）→ 1個", D("3ro", "f3", 100, { stairs: "1", tenant: true, others: "0" }).count, 1);
  t("個数: 第5号 101人（雑居）→ 2個", D("3ro", "f3", 101, { stairs: "1", tenant: true, others: "0" }).count, 2);
  t("個数: 第5号 49人（店だけ）→ 1個", D("3ro", "f3", 49, { stairs: "1" }).count, 1);
  t("個数: 店だけの建物は第3号が先（3階 階段1 150人 → 第3号）", D("3ro", "f3", 150, { stairs: "1" }).basis, "3");
  t("個数: 店だけの建物は第3号が先（150人 → 1個）", D("3ro", "f3", 150, { stairs: "1" }).count, 1);
  t("個数: 雑居ビルは多いほう（3階 階段1 150人 → 第5号）", D("3ro", "f3", 150, { stairs: "1", tenant: true, others: "0" }).basis, "5");
  t("個数: 雑居ビルは多いほう（150人 → 2個）", D("3ro", "f3", 150, { stairs: "1", tenant: true, others: "0" }).count, 2);
  t("個数: 雑居ビルで両方に当たることを出す", D("3ro", "f3", 150, { stairs: "1", tenant: true, others: "0" }).both, true);
  t("個数: 雑居ビルで第5号だけなら both でない", D("3ro", "f3", 20, { stairs: "1", tenant: true, others: "0" }).both, false);
  t("個数: 雑居ビルの第5号は階全体（店40＋ほか70 → 2個）", D("3ro", "f3", 40, { stairs: "1", tenant: true, others: "70", same: "no" }).count, 2);
  t("個数: 雑居ビルの第5号は階全体（店40＋ほか60 → 1個）", D("3ro", "f3", 40, { stairs: "1", tenant: true, others: "60", same: "no" }).count, 1);

  // (3) 施行規則 第26条第1項
  t("第1項: 耐火＋避難階段2 400人 → 1個", D("3ro", "f3", 400, { fire: "yes", evac: "2" }).count, 1);
  t("第1項: 耐火＋避難階段2 401人 → 2個", D("3ro", "f3", 401, { fire: "yes", evac: "2" }).count, 2);
  t("第1項: 耐火＋避難階段2 → 読み替えたことを出す", D("3ro", "f3", 401, { fire: "yes", evac: "2" }).doubled, true);
  t("第1項: 耐火＋避難階段2 → 400人ごと", D("3ro", "f3", 401, { fire: "yes", evac: "2" }).unit, 400);
  t("第1項: 耐火＋避難階段1 → 読み替えない（201人 → 2個）", D("3ro", "f3", 201, { fire: "yes", evac: "1" }).count, 2);
  t("第1項: 耐火でない＋避難階段2 → 読み替えない（201人 → 2個）", D("3ro", "f3", 201, { fire: "no", evac: "2" }).count, 2);
  t("第1項: 耐火か分からない＋避難階段2 → 読み替えない（201人 → 2個）", D("3ro", "f3", 201, { fire: "unknown", evac: "2" }).count, 2);
  t("第1項: 耐火か分からない＋避難階段2 → 前提を出す", D("3ro", "f3", 201, { fire: "unknown", evac: "2" }).assumedFire, true);
  t("第1項: 避難階段3でも倍は2倍のまま（801人 → 3個）", D("3ro", "f3", 801, { stairs: "3", fire: "yes", evac: "3" }).count, 3);

  // (3) 施行規則 第26条第2項
  t("第2項: 1個から屋外の避難階段1を引く → 設置しないことができる", D("3ro", "f3", 64, { fire: "yes", evac: "2", open: "1" }).verdict, "exempt");
  t("第2項: 設置しないことができる → 0個", D("3ro", "f3", 64, { fire: "yes", evac: "2", open: "1" }).count, 0);
  t("第2項: 2個から1を引く → 1個", D("3ro", "f3", 201, { evac: "1", open: "1" }).count, 1);
  t("第2項: 2個から1を引く → 引く前は2個", D("3ro", "f3", 201, { evac: "1", open: "1" }).need, 2);
  t("第2項: 3個から2を引く → 1個", D("3ro", "f3", 401, { evac: "2", open: "2" }).count, 1);
  t("第2項: 引く数が無ければそのまま", D("3ro", "f3", 201, { evac: "1", open: "0" }).count, 2);
  t("第2項: 階段1つの階は引いても1個を残す", D("3ro", "f2", 20, { stairs: "1", evac: "1", open: "1" }).count, 1);
  t("第2項: 階段1つの階 → 要る", D("3ro", "f2", 20, { stairs: "1", evac: "1", open: "1" }).verdict, "required");
  t("第2項: 階段1つの階 → 残したことを出す", D("3ro", "f2", 20, { stairs: "1", evac: "1", open: "1" }).keepOne, true);
  t("第2項: 階段1つの階でも引かなければ keepOne でない", D("3ro", "f2", 20, { stairs: "1" }).keepOne, false);
  t("第2項: 階段2つの階は0にできる（keepOne でない）", D("3ro", "f3", 64, { fire: "yes", evac: "2", open: "1" }).keepOne, false);

  // (4) 雑居ビル
  t("雑居: 3階 階段1 店5人・ほか空欄 → ほかのテナントしだい", D("3ro", "f3", 5, { stairs: "1", tenant: true, others: "" }).verdict, "undetermined");
  t("雑居: 3階 階段1 店5人・ほか5人 → 要る（階全体10人）", D("3ro", "f3", 5, { stairs: "1", tenant: true, others: "5" }).verdict, "required");
  t("雑居: 3階 階段1 店5人・ほか4人 → 要らない", D("3ro", "f3", 5, { stairs: "1", tenant: true, others: "4" }).verdict, "not_required");
  t("雑居: 3階 階段1 店10人・ほか空欄 → 要る（店だけで10人）", D("3ro", "f3", 10, { stairs: "1", tenant: true, others: "" }).verdict, "required");
  t("雑居: 店10人・ほか空欄 → 個数は増える場合がある", D("3ro", "f3", 10, { stairs: "1", tenant: true, others: "" }).mayIncrease, true);
  t("雑居: 店10人・ほか0 → 個数は増えない", D("3ro", "f3", 10, { stairs: "1", tenant: true, others: "0" }).mayIncrease, false);
  t("雑居: 階段2 店40・ほか20 同じ用途か分からない → しだい", D("3ro", "f3", 40, { tenant: true, others: "20", same: "unknown" }).verdict, "undetermined");
  t("雑居: 階段2 店40・ほか20 同じ用途なし → 要らない", D("3ro", "f3", 40, { tenant: true, others: "20", same: "no" }).verdict, "not_required");
  t("雑居: 階段2 店40・ほか20 同じ用途あり → しだい", D("3ro", "f3", 40, { tenant: true, others: "20", same: "yes" }).verdict, "undetermined");
  t("雑居: 階段2 店40・ほか9 同じ用途あり → 要らない（合わせても49）", D("3ro", "f3", 40, { tenant: true, others: "9", same: "yes" }).verdict, "not_required");
  t("雑居: 階段2 店40・ほか10 同じ用途あり → しだい（合わせて50）", D("3ro", "f3", 40, { tenant: true, others: "10", same: "yes" }).verdict, "undetermined");
  t("雑居: 階段2 店40・ほか空欄 → しだい（同じ用途の店があるか分からない）", D("3ro", "f3", 40, { tenant: true, others: "", same: "unknown" }).verdict, "undetermined");
  t("雑居: 階段2 店40・ほか空欄でも同じ用途の店が無ければ要らない", D("3ro", "f3", 40, { tenant: true, others: "", same: "no" }).verdict, "not_required");
  t("雑居: ほか空欄なら同じ用途は「なし」と読まない", D("3ro", "f3", 40, { tenant: true, others: "", same: "unknown" }).sameUse, "unknown");
  t("雑居: 階段2 店50・ほか空欄 → 要る（店だけで50）",D("3ro", "f3", 50, { tenant: true, others: "" }).verdict, "required");
  t("雑居: 階段2 店49・ほか0 → 要らない", D("3ro", "f3", 49, { tenant: true, others: "0" }).verdict, "not_required");
  t("雑居: ほか0なら同じ用途の問いは使わない", D("3ro", "f3", 49, { tenant: true, others: "0", same: "yes" }).sameUse, "no");
  t("店だけの建物: ほかのテナントの欄は使わない", D("3ro", "f3", 49, { tenant: false, others: "100", same: "yes" }).verdict, "not_required");
  t("店だけの建物: ほかのテナントは0", D("3ro", "f3", 49, { tenant: false, others: "100" }).others, 0);

  // (5) 東京都 第44条
  t("東京都: 6階 29人 → 当たらない", D("3ro", "f6", 29).tokyo, "no");
  t("東京都: 6階 30人 → 当たる", D("3ro", "f6", 30).tokyo, "yes");
  t("東京都: 6階 30人 → 国の基準では要らない（階段2）", D("3ro", "f6", 30).verdict, "not_required");
  t("東京都: 11階以上 30人 → 当たる", D("3ro", "f11", 30).tokyo, "yes");
  t("東京都: 11階以上 29人 → 当たらない", D("3ro", "f11", 29).tokyo, "no");
  t("東京都: 4・5階 40人 → 当たらない", D("3ro", "f45", 40).tokyo, "no");
  t("東京都: 1階 → 当たらない", D("3ro", "f1", 40).tokyo, "no");
  t("東京都: 6階 雑居 店20・ほか10 → 当たる（階全体）", D("3ro", "f6", 20, { tenant: true, others: "10", same: "no" }).tokyo, "yes");
  t("東京都: 6階 雑居 店20・ほか空欄 → しだい", D("3ro", "f6", 20, { tenant: true, others: "" }).tokyo, "open");

  // (7) 収容人員の算定（施行規則 第1条の3）
  t("算定: 飲食店 従業者3＋いす席20 = 23", C("3ro", "f3", { employees: "3", fixedSeats: "20" }).occ.low, 23);
  t("算定: 長いす 0.99m → 1人", C("3ro", "f3", { employees: "0", benches: "0.99" }).occ.low, 1);
  t("算定: 長いす 1m → 2人", C("3ro", "f3", { employees: "0", benches: "1" }).occ.low, 2);
  t("算定: 長いすは1脚ずつ切り捨て（0.7, 0.7 → 2人）", C("3ro", "f3", { employees: "0", benches: "0.7, 0.7" }).occ.low, 2);
  t("算定: 客席 2.99㎡ → 0人", C("3ro", "f3", { employees: "0", seatArea: "2.99" }).occ.low, 0);
  t("算定: 客席 3㎡ → 1人", C("3ro", "f3", { employees: "0", seatArea: "3" }).occ.low, 1);
  t("算定: 物販店 売場 3.99㎡ → 0人", C("shop", "f3", { employees: "0", salesArea: "3.99" }).occ.low, 0);
  t("算定: 物販店 売場 4㎡ → 1人", C("shop", "f3", { employees: "0", salesArea: "4" }).occ.low, 1);
  t("算定: 物販店 飲食・休憩 3㎡ → 1人", C("shop", "f3", { employees: "0", eatArea: "3" }).occ.low, 1);
  t("算定: 物販店は席の欄を使わない", C("shop", "f3", { employees: "1", fixedSeats: "100" }).occ.low, 1);
  t("算定: 飲食店は売場の欄を使わない", C("3ro", "f3", { employees: "1", salesArea: "400" }).occ.low, 1);
  t("算定: 地下の飲食店の例（6＋30＋3＋3＋4＋5 = 51）", C("3ro", "b", { employees: "6", fixedSeats: "30", benches: "1.8, 1.8, 2.4", seatArea: "15" }).occ.low, 51);
  t("端数: 従業者10＋売場159.99㎡ → 切り捨て49", C("shop", "f3", { employees: "10", salesArea: "159.99" }).occ.low, 49);
  t("端数: 従業者10＋売場159.99㎡ → 切り捨てなければ50", C("shop", "f3", { employees: "10", salesArea: "159.99" }).occ.high, 50);
  t("端数: 従業者10＋売場159.99㎡ → 端数しだい", C("shop", "f3", { employees: "10", salesArea: "159.99" }).verdict, "undetermined");
  t("端数: 従業者10＋売場160㎡ → 要る", C("shop", "f3", { employees: "10", salesArea: "160" }).verdict, "required");
  t("端数: 従業者10＋売場156㎡（49）→ 要らない", C("shop", "f3", { employees: "10", salesArea: "156" }).verdict, "not_required");
  t("端数: 個数の区切り 従業者0＋売場803.99㎡（200人・切り捨てなければ201）→ 増える場合がある",
    C("shop", "f3", { employees: "0", salesArea: "803.99" }).mayIncrease, true);
  t("端数: 個数の区切り 803.99㎡ → 1個", C("shop", "f3", { employees: "0", salesArea: "803.99" }).count, 1);
  t("直接: 収容人員50 → 要る", D("shop", "f3", 50).verdict, "required");
  t("直接: 端数は無い", D("shop", "f3", 50).mayIncrease, false);

  // (8) 入力の検証
  const bad = (name, input, msg) => {
    const r = calculate(input);
    t(`検証: ${name}`, r.ok === false && r.errors.some((e) => e.includes(msg)), true);
  };
  const ok = { use: "3ro", level: "f3", method: "direct", occDirect: "20", stairs: "1" };
  bad("用途なし", { ...ok, use: "" }, "用途を選んで");
  bad("階なし", { ...ok, level: "x" }, "階を選んで");
  bad("直接で空欄", { ...ok, occDirect: "" }, "収容人員を入れて");
  bad("直接で小数", { ...ok, occDirect: "2.5" }, "0以上の整数");
  bad("従業者が空欄", { use: "3ro", level: "f3", method: "calc", employees: "" }, "従業者の数を入れて");
  bad("従業者が負", { use: "3ro", level: "f3", method: "calc", employees: "-1" }, "従業者の数は0以上");
  bad("長いすが0", { use: "3ro", level: "f3", method: "calc", employees: "1", benches: "0" }, "長いす席");
  bad("床面積が小数第3位", { use: "shop", level: "f3", method: "calc", employees: "1", salesArea: "1.234" }, "売場など");
  bad("階段が0", { ...ok, stairs: "0" }, "1以上で入れて");
  bad("階段が小数", { ...ok, stairs: "1.5" }, "直通階段の数は1以上の整数");
  bad("避難階段が直通階段より多い", { ...ok, stairs: "1", evacStairs: "2" }, "直通階段の数より多く");
  bad("屋外の避難階段等が避難階段より多い", { ...ok, stairs: "2", evacStairs: "1", openStairs: "2" }, "避難階段・特別避難階段の数より多く");
  bad("ほかのテナントが文字", { ...ok, tenant: true, othersFloor: "a" }, "ほかのテナントの収容人員");
  t("検証: 店だけの建物はほかのテナントの欄を見ない", calculate({ ...ok, tenant: false, othersFloor: "a" }).ok, true);
  t("parseCount 空欄", parseCount("").blank, true);
  t("parseCount 上限超え", parseCount("100001").error, true);
  t("parseCenti 0.01", parseCenti("0.01").value, 1);
  t("parseBenches 全角読点", parseBenches("1.8、2.4").value.join(","), "180,240");
  t("選択肢: 耐火の分からないが先頭", Object.keys(FIRE)[0], "unknown");
  t("選択肢: あるなしの分からないが先頭", Object.keys(YESNO)[0], "unknown");
  t("選択肢: 出し方は calc が先頭", Object.keys(METHODS)[0], "calc");

  // (9) 本文
  const html = readFileSync(new URL("./index.html", import.meta.url), "utf8");
  const has = (name, s) => t(`本文: ${name}`, html.includes(s), true);
  has("柱書 避難階・11階以上を除く", "避難器具は、次に掲げる防火対象物の階（避難階及び十一階以上の階を除く。）に設置するものとする。");
  has("第3号 50人・耐火の2階を除く", "二階以上の階（特定主要構造部を耐火構造とした建築物の二階を除く。）又は地階で、収容人員が五十人以上のもの");
  has("第5号 2階から・階段二以上・10人", "同表（二）項及び（三）項に掲げる防火対象物並びに同表（十六）項イに掲げる防火対象物で二階に同表（二）項又は（三）項に掲げる防火対象物の用途に供される部分が存するものにあつては、二階）以上の階のうち");
  has("第5号 10人", "直通する階段が二以上設けられていない階で、収容人員が十人以上のもの");
  has("第2項第1号 第5号は百人", "収容人員が百人以下のときは一個以上、百人を超えるときは一個に百人までを増すごとに一個を加えた個数以上");
  has("第2項第1号 第3号は二百人", "収容人員が二百人以下のときは一個以上、二百人を超えるときは一個に二百人までを増すごとに一個を加えた個数以上");
  has("第9条 第25条第1項第5号を除く", "第二十五条第一項第五号並びに第二十六条を除く。");
  has("規則 第26条第1項 読み替え", "「百人」を「二百人」に、「二百人」を「四百人」に、「三百人」を「六百人」に読み替えて算出して得た数以上とする");
  has("規則 第26条第1項 二以上", "直通階段を避難階段又は特別避難階段としたものが二以上設けられていること。");
  has("規則 第26条第2項 屋外・告示の部分", "避難階段（屋外に設けるもの及び屋内に設けるもので消防庁長官が定める部分を有するものに限る。）又は特別避難階段");
  has("規則 第26条第2項 一に満たない", "当該引いた数が一に満たないときは、当該階に避難器具を設置しないことができる。");
  has("告示第7号 2㎡", "開口面積が2平方メートル以上");
  has("東京都 第44条", "六階以上の階で、収容人員が三十人以上のものには、避難器具を設けなければならない。");
  has("器具 地階", "地階: 避難はしご・避難用タラップ");
  has("器具 2階", "2階: " + DEVICES["3"].f2.join("・"));
  has("器具 3階", "3階: " + DEVICES["3"].f3.join("・"));
  has("器具 4階以上", "4階・5階、6階以上: " + DEVICES["3"].f45.join("・"));
  has("YMYL 概算", "この結果は概算です");
  has("最終判断は消防署", "所轄の消防署（予防課）");
  t("本文: 用途の選択肢は calc.js の一覧から作る", html.includes("Object.entries(USES)"), true);
  t("本文: 階の選択肢は calc.js の一覧から作る", html.includes('$("level").innerHTML = opts(LEVELS)'), true);
  const js = readFileSync(new URL("./calc.js", import.meta.url), "utf8");
  t("calc.js: 根拠の版（施行令）", js.includes("336CO0000000037・版 20251001"), true);
  t("calc.js: 根拠の版（施行規則）", js.includes("336M50000008006・版 20260626"), true);

  return out;
}
