// リフォームの建築確認の要否判定のテスト
// verify.mjs から毎回実行される。境界値を必ず含めること。
//
// 守らなければならないこと:
//   (1) 条文由来の定数（第6条第1項第二号の 200㎡・2以上の階数）
//   (2) 過半は「2分の1を超える」。ちょうど半分は過半でない（面積・本数・階段のすべてで）
//   (3) 過半は主要構造部ごとに測る（部位をまたいで足さない・第2条第14号「一種以上について行う過半」）
//   (4) 技術的助言・Q&A で該当しないとされる工事は、量が100%でも算定に入れない
//   (5) 平屋の床は最下階の床なので算定に入れない（第2条第5号）
//   (6) 大規模の修繕・模様替でも、平屋かつ延べ200㎡以下は確認が要らない（第6条第1項・Q&A 9）
//   (7) 浮動小数の罠で判定が反転しないこと／表示の割合が判定と食い違わないこと
//   (8) 「分からない」は算定に入れる側に倒し、そうしたことを返す
//   (9) 入力の検証

import {
  AREA_LIMIT_M2,
  START_DATE,
  WORKS,
  areaC,
  isMajority,
  ratioText,
  calculate,
} from "./calc.js";

const eq = (name, actual, expected) => ({
  name,
  ok: JSON.stringify(actual) === JSON.stringify(expected),
  expected,
  actual,
});

// 2階建て・延べ100㎡の在来軸組の家を既定にして、指定した部位だけ工事する
const house = (over = {}, stories = 2, totalAreaM2 = 100) =>
  calculate({ stories, totalAreaM2, method: "conventional", ...over });

export default function cases() {
  const t = [];

  // ── (1) 定数 ─────────────────────────
  t.push(eq("第6条第1項第二号の延べ面積 200㎡", AREA_LIMIT_M2, 200));
  t.push(eq("改正の施行日 2025-04-01（令和4年法律第69号）", START_DATE, "2025-04-01"));
  t.push(eq("2階建て・延べ100㎡は第二号", house().article6No2, true));
  t.push(eq("平屋・延べ200㎡ちょうどは第二号でない（超えるもの）", house({}, 1, 200).article6No2, false));
  t.push(eq("平屋・延べ200.01㎡は第二号", house({}, 1, 200.01).article6No2, true));
  t.push(eq("平屋・延べ199.99㎡は第二号でない", house({}, 1, 199.99).article6No2, false));
  t.push(eq("3階建て・延べ90㎡は第二号", house({}, 3, 90).article6No2, true));

  // ── (2) 過半の境界 ─────────────────────────
  t.push(eq("isMajority 51/100 は過半", isMajority(51, 100), true));
  t.push(eq("isMajority 50/100 は過半でない", isMajority(50, 100), false));
  t.push(eq("isMajority 1/2 は過半でない", isMajority(1, 2), false));
  t.push(eq("isMajority 2/3 は過半", isMajority(2, 3), true));
  t.push(eq("isMajority 1/1 は過半", isMajority(1, 1), true));
  t.push(eq("isMajority 0/1 は過半でない", isMajority(0, 1), false));
  const roof = (part, total) => house({ roof: { work: "full", part, total } });
  t.push(eq("屋根（垂木まで）50.01/100㎡ → 確認が要る", roof(50.01, 100).required, true));
  t.push(eq("屋根（垂木まで）50/100㎡ → ちょうど半分は過半でない", roof(50, 100).required, false));
  t.push(eq("屋根 50/100㎡ は half=true を返す", roof(50, 100).parts[0].half, true));
  t.push(eq("屋根（垂木まで）49.99/100㎡ → 要らない", roof(49.99, 100).required, false));
  const col = (part, total) => house({ column: { work: "replace", part, total } });
  t.push(eq("柱 11/20本 → 確認が要る（事例集: 過半の柱を交換）", col(11, 20).required, true));
  t.push(eq("柱 10/20本 → ちょうど半分は要らない", col(10, 20).required, false));
  t.push(eq("柱 9/20本 → 要らない（事例集: 過半未満の柱を交換）", col(9, 20).required, false));
  const beam = (part, total) => house({ beam: { work: "replace", part, total } });
  t.push(eq("はり 8/15本 → 確認が要る", beam(8, 15).required, true));
  t.push(eq("はり 7/15本 → 要らない", beam(7, 15).required, false));
  const wall = (part, total) => house({ wall: { work: "full", part, total } });
  t.push(eq("外壁（主要な材まで）120.5/240㎡ → 要る", wall(120.5, 240).required, true));
  t.push(eq("外壁（主要な材まで）120/240㎡ → 要らない", wall(120, 240).required, false));
  const floor = (part, total) => house({ floor: { work: "full", part, total } });
  t.push(eq("2階の床（根太まで）30/50㎡ → 要る", floor(30, 50).required, true));
  t.push(eq("2階の床（根太まで）25/50㎡ → 要らない", floor(25, 50).required, false));

  // ── 階段（Q&A 4・5・6）─────────────────────────
  const stair = (work, part, total) => house({ stair: { work, part, total } });
  t.push(eq("階段1つを架け替え（1/1）→ 要る（事例集: 階段の過半を架け替え）", stair("replace", 1, 1).required, true));
  t.push(eq("階段2つのうち1つを架け替え（1/2）→ 要らない（Q&A 5）", stair("replace", 1, 2).required, false));
  t.push(eq("階段2つとも架け替え（2/2）→ 要る", stair("replace", 2, 2).required, true));
  t.push(eq("階段の増設だけ → 要らない（Q&A 4）", stair("add", "", "").required, false));
  t.push(eq("階段に仕上材をかぶせる → 要らない（国住指第208号 2）", stair("finish", "", "").required, false));

  // ── (3) 部位をまたいで足さない ─────────────────────────
  const mixed = house({
    wall: { work: "full", part: 96, total: 240 },      // 40%
    column: { work: "replace", part: 6, total: 20 },   // 30%
    roof: { work: "full", part: 45, total: 100 },      // 45%
  });
  t.push(eq("外壁40%・柱30%・屋根45% → どれも過半でないので要らない", mixed.required, false));
  t.push(eq("同上の大規模の修繕・模様替の判定", mixed.large, false));
  const twoMajor = house({ roof: { work: "full", part: 80, total: 100 }, column: { work: "replace", part: 15, total: 20 } });
  t.push(eq("屋根80%・柱75% → 過半の部位は2つ", twoMajor.majorityParts, ["roof", "column"]));

  // ── (4) 該当しない工事 ─────────────────────────
  const ex = (key, work) => house({ [key]: { work, part: 100, total: 100 } });
  t.push(eq("屋根ふき材だけ 100% → 要らない（国住指第355号 1）", ex("roof", "finish").required, false));
  t.push(eq("屋根のカバー工法 100% → 要らない（同・Q&A 8）", ex("roof", "cover").required, false));
  t.push(eq("外装材だけ 100% → 要らない（国住指第355号 2）", ex("wall", "finish").required, false));
  t.push(eq("外壁に仕上材をかぶせる 100% → 要らない（同）", ex("wall", "cover").required, false));
  t.push(eq("外壁の内側から断熱 100% → 要らない（同）", ex("wall", "inside").required, false));
  t.push(eq("床の仕上げ材だけ 100% → 要らない（国住指第208号 1）", ex("floor", "finish").required, false));
  t.push(eq("床にかぶせる 100% → 要らない（同）", ex("floor", "cover").required, false));
  t.push(eq("該当しない工事は basis（出典）を返す", ex("roof", "finish").parts[0].basis, "国住指第355号 1・Q&A 7"));
  t.push(eq("該当しない工事は算定に入れない（counted=false）", ex("wall", "inside").parts[1].counted, false));
  t.push(eq("屋根ふき材だけの判定は not-large", ex("roof", "finish").verdict, "not-large"));

  // ── (5) 平屋の床 ─────────────────────────
  const flat1 = house({ floor: { work: "full", part: 100, total: 100 } }, 1, 120);
  t.push(eq("平屋の床（根太まで）100% → 最下階なので算定に入れない", flat1.parts[2].kind, "lowest"));
  t.push(eq("平屋の床 100% → 大規模の修繕・模様替に当たらない", flat1.large, false));
  t.push(eq("2階建ての床（2階）100% は算定に入る", house({ floor: { work: "full", part: 50, total: 50 } }).large, true));

  // ── (6) 平屋かつ200㎡以下の除外（Q&A 9）─────────────────────────
  const flatRoof = (area) => house({ roof: { work: "full", part: 70, total: 100 } }, 1, area);
  t.push(eq("平屋150㎡で屋根70%（垂木まで）→ 大規模の修繕・模様替には当たる", flatRoof(150).large, true));
  t.push(eq("平屋150㎡で屋根70% → 確認は要らない", flatRoof(150).required, false));
  t.push(eq("平屋150㎡で屋根70% → verdict large-but-exempt", flatRoof(150).verdict, "large-but-exempt"));
  t.push(eq("平屋200㎡ちょうどで屋根70% → 要らない", flatRoof(200).required, false));
  t.push(eq("平屋200.01㎡で屋根70% → 要る", flatRoof(200.01).required, true));
  t.push(eq("2階建てで屋根70% → verdict required", house({ roof: { work: "full", part: 70, total: 100 } }).verdict, "required"));

  // ── (7) 浮動小数と表示 ─────────────────────────
  t.push(eq("areaC(60.3)＝6030（0.01㎡ の整数）", areaC(60.3), 6030));
  t.push(eq("屋根 60.3/120.6㎡ はちょうど半分 → 過半でない（浮動小数で反転しない）", roof(60.3, 120.6).large, false));
  t.push(eq("屋根 0.3/0.5㎡（0.1＋0.2 型）→ 過半", roof(0.3, 0.5).large, true));
  // 0.29×100 は浮動小数で 28.999…、0.57×100 は 56.999… になる。切り捨てで整数にすると 28×2＞56 が偽になり反転する
  t.push(eq("areaC(0.29)＝29（28.999… を切り捨てない）", areaC(0.29), 29));
  t.push(eq("屋根 0.29/0.57㎡ → 過半（29×2＞57）", roof(0.29, 0.57).large, true));
  t.push(eq("ratioText 5001/10000 → 50.1%（過半なのに 50.0% と出さない）", ratioText(5001, 10000), "50.1%"));
  t.push(eq("ratioText 5000/10000 → 50.0%", ratioText(5000, 10000), "50.0%"));
  t.push(eq("ratioText 4999/10000 → 49.9%（過半でないのに 50.0% と出さない）", ratioText(4999, 10000), "49.9%"));
  t.push(eq("ratioText 2/3 → 66.7%", ratioText(2, 3), "66.7%"));
  t.push(eq("ratioText 1/3 → 33.3%", ratioText(1, 3), "33.3%"));
  t.push(eq("ratioText 6/10 → 60.0%（割り切れる値は動かさない）", ratioText(6, 10), "60.0%"));
  t.push(eq("ratioText 50000001/100000000 → 50.1%", ratioText(50000001, 100000000), "50.1%"));
  t.push(eq("屋根 50.01/100㎡ の表示 → 50.1%", roof(50.01, 100).parts[0].ratio, "50.1%"));
  t.push(eq("屋根の表示の面積は 0.01㎡ 単位で戻る", roof(50.01, 100).parts[0].part, 50.01));

  // ── (8) 分からない ─────────────────────────
  const unk = house({ roof: { work: "unknown", part: 60, total: 100 } });
  t.push(eq("屋根「分からない」60% → 算定に入れて要る側", unk.required, true));
  t.push(eq("「分からない」を使ったことを返す", unk.unknownUsed, true));
  t.push(eq("「分からない」40% → 過半でないので要らない", house({ wall: { work: "unknown", part: 40, total: 100 } }).required, false));
  t.push(eq("「分からない」を使わなければ unknownUsed=false", roof(60, 100).unknownUsed, false));
  t.push(eq("どの部位も「分からない」を選べる（屋根・壁・床）", ["roof", "wall", "floor"].every((k) => WORKS[k].unknown), true));

  // ── 工事なし ─────────────────────────
  t.push(eq("どこも工事しない → verdict nowork", house().verdict, "nowork"));
  t.push(eq("どこも工事しない → 要らない", house().required, false));

  // ── (9) 入力の検証 ─────────────────────────
  t.push(eq("階数0 → エラー", calculate({ stories: 0, totalAreaM2: 100 }).ok, false));
  t.push(eq("階数1.5 → エラー", calculate({ stories: 1.5, totalAreaM2: 100 }).ok, false));
  t.push(eq("階数が空 → エラー", calculate({ stories: "", totalAreaM2: 100 }).ok, false));
  t.push(eq("延べ面積0 → エラー", calculate({ stories: 2, totalAreaM2: 0 }).ok, false));
  t.push(eq("改修する量が総量を超える → エラー", roof(101, 100).ok, false));
  t.push(eq("総量0 → エラー", roof(0, 0).ok, false));
  t.push(eq("改修する量が負 → エラー", roof(-1, 100).ok, false));
  t.push(eq("改修する量が空 → エラー", roof("", 100).ok, false));
  t.push(eq("柱の本数が小数 → エラー", col(10.5, 20).ok, false));
  t.push(eq("工事の種類が不正 → エラー", house({ roof: { work: "zzz" } }).ok, false));
  t.push(eq("改修0/100㎡ は過半でない（エラーにしない）", roof(0, 100).ok && roof(0, 100).large === false, true));
  t.push(eq("改修100/100㎡ は過半", roof(100, 100).large, true));

  return t;
}
