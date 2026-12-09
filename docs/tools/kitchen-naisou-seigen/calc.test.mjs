// キッチンの内装制限の判定のテスト
// verify.mjs から毎回実行される。境界値を必ず含めること。
//
// 守らなければならないこと:
//   (1) 告示第225号の数値（25cm・80cm・235cm・4.2kW）
//   (2) 制限を受けるのは「階数2以上の住宅の最上階以外の階」の台所（第128条の4第4項）。平屋・最上階・耐火構造は受けない。
//       耐火構造か分からないは受ける側
//   (3) 階数3以上で500㎡超・階数2で1000㎡超・階数1で3000㎡超は範囲外（「超える」なのでちょうどは範囲内）
//   (4) 無窓の居室は最上階でも制限を受け、告示の方法は使えない。4.2kW を超えるこんろも告示の方法は使えない
//   (5) 範囲は壁との距離で決まり、境界に接する（ちょうど25cm・80cm）も含む。幅は外側へ切り上げ、狭くならない
//   (6) こんろ垂直距離 235cm はイ（天井の範囲なし）、235cm 未満はロ（天井の点から 235−H の球）
//   (7) 壁の範囲は直交する壁（左・右・奥）で切る
//   (8) 入力の検証（こんろ垂直距離80cm以下・口の位置の欠け・壁の面の上の口など）

import {
  INNER_RADIUS_CM,
  INNER_HEIGHT_CM,
  OUTER_RADIUS_CM,
  OUTER_HEIGHT_CM,
  MAX_KW_PER_BURNER,
  isLargeBuilding,
  chord,
  mergeIntervals,
  calculate,
} from "./calc.js";

const eq = (name, actual, expected) => ({
  name,
  ok: JSON.stringify(actual) === JSON.stringify(expected),
  expected,
  actual,
});

// 2階建ての1階・延べ105㎡・奥と左に壁・天井240cm・加熱部の中心88cm・3口を既定にする
const base = {
  stories: 2, onTopFloor: "no", fireproof: "no", totalAreaM2: 105, windowless: "no",
  kw: "ok", equipment: "gas", otherFire: "no", ceilingCm: 240, burnerHeightCm: 88,
  walls: { back: true, left: true, right: false, rightX: "" },
  burners: [{ x: 40, y: 45 }, { x: 70, y: 45 }, { x: 55, y: 28 }],
};
const run = (over = {}) => calculate({ ...base, ...over, walls: { ...base.walls, ...(over.walls || {}) } });
const wall = (r, key) => (r.walls || []).find((w) => w.key === key) || null;
// 奥の壁だけ・口1つ（x=100）で、奥の壁からの距離 y を変える
const one = (y, over = {}) => run({ walls: { back: true, left: false, right: false }, burners: [{ x: 100, y }], ...over });

export default function cases() {
  const t = [];

  // ── (1) 告示の数値 ─────────────────────────
  t.push(eq("ハの水平距離 25cm", INNER_RADIUS_CM, 25));
  t.push(eq("ハの垂直距離 80cm", INNER_HEIGHT_CM, 80));
  t.push(eq("イ・ロの水平距離 80cm", OUTER_RADIUS_CM, 80));
  t.push(eq("イの垂直距離 235cm", OUTER_HEIGHT_CM, 235));
  t.push(eq("こんろの一口の発熱量 4.2kW 以下", MAX_KW_PER_BURNER, 4.2));

  // ── (2) 制限を受けるか（第128条の4第4項） ─────────────────────────
  t.push(eq("2階建ての1階 → 受ける", run().verdict, "restricted"));
  t.push(eq("2階建ての2階（最上階）→ 受けない", run({ onTopFloor: "yes" }).verdict, "not-restricted"));
  t.push(eq("平屋 → 受けない（最上階以外の階が無い）", run({ stories: 1, onTopFloor: "no" }).verdict, "not-restricted"));
  t.push(eq("平屋の理由は single-story", run({ stories: 1 }).reason, "single-story"));
  t.push(eq("3階建ての2階 → 受ける", run({ stories: 3 }).verdict, "restricted"));
  t.push(eq("3階建ての3階（最上階）→ 受けない", run({ stories: 3, onTopFloor: "yes" }).verdict, "not-restricted"));
  t.push(eq("特定主要構造部が耐火構造 → 受けない", run({ fireproof: "yes" }).verdict, "not-restricted"));
  t.push(eq("耐火構造の理由は fireproof", run({ fireproof: "yes" }).reason, "fireproof"));
  t.push(eq("耐火構造か分からない → 受ける側", run({ fireproof: "unknown" }).verdict, "restricted"));
  t.push(eq("耐火構造か分からない → 注記を返す", run({ fireproof: "unknown" }).flags.includes("fireproof-unknown"), true));
  t.push(eq("最上階なら耐火構造か分からなくても注記しない", run({ onTopFloor: "yes", fireproof: "unknown" }).flags.includes("fireproof-unknown"), false));

  // ── (3) 規模（第128条の4第2項・第3項） ─────────────────────────
  t.push(eq("3階建て 500㎡ ちょうどは範囲内", isLargeBuilding(3, 500), false));
  t.push(eq("3階建て 500.01㎡ は範囲外", isLargeBuilding(3, 500.01), true));
  t.push(eq("2階建て 1000㎡ ちょうどは範囲内", isLargeBuilding(2, 1000), false));
  t.push(eq("2階建て 1000.01㎡ は範囲外", isLargeBuilding(2, 1000.01), true));
  t.push(eq("2階建て 999㎡ は範囲内", isLargeBuilding(2, 999), false));
  t.push(eq("平屋 3000㎡ ちょうどは範囲内", isLargeBuilding(1, 3000), false));
  t.push(eq("平屋 3000.01㎡ は範囲外", isLargeBuilding(1, 3000.01), true));
  t.push(eq("4階建て 501㎡ は範囲外", isLargeBuilding(4, 501), true));
  t.push(eq("3階建て 600㎡ → out-of-scope", run({ stories: 3, totalAreaM2: 600 }).verdict, "out-of-scope"));
  t.push(eq("2階建て 1000㎡ → 通常どおり restricted", run({ totalAreaM2: 1000 }).verdict, "restricted"));

  // ── (4) 告示の方法が使えない場合 ─────────────────────────
  t.push(eq("無窓の居室 → restricted-all", run({ windowless: "yes" }).verdict, "restricted-all"));
  t.push(eq("無窓の居室は最上階でも restricted-all（第128条の5第5項）", run({ windowless: "yes", onTopFloor: "yes" }).verdict, "restricted-all"));
  t.push(eq("無窓の居室は平屋でも restricted-all", run({ windowless: "yes", stories: 1 }).verdict, "restricted-all"));
  t.push(eq("無窓か分からない → restricted のまま注記", run({ windowless: "unknown" }).flags.includes("windowless-unknown"), true));
  t.push(eq("最上階で無窓か分からない → 別の注記", run({ windowless: "unknown", onTopFloor: "yes" }).flags.includes("windowless-unknown-top"), true));
  t.push(eq("4.2kW を超える口がある → restricted-all", run({ kw: "over" }).verdict, "restricted-all"));
  t.push(eq("4.2kW を超えても最上階なら制限を受けない", run({ kw: "over", onTopFloor: "yes" }).verdict, "not-restricted"));
  t.push(eq("発熱量が分からない → 注記", run({ kw: "unknown" }).flags.includes("kw-unknown"), true));
  t.push(eq("IH だけ → 注記（受けるかは特定行政庁）", run({ equipment: "ih" }).flags.includes("ih"), true));
  t.push(eq("IH でも最上階なら注記しない", run({ equipment: "ih", onTopFloor: "yes" }).flags.includes("ih"), false));
  t.push(eq("ストーブ等が同じ室 → 注記", run({ otherFire: "yes" }).flags.includes("other-fire"), true));
  t.push(eq("既定の例は注記なし", run().flags, []));

  // ── (5) 円柱と壁の交わり ─────────────────────────
  t.push(eq("chord 距離0は半径そのまま", chord(100, 0, 80), { from: 20, to: 180, half: 80 }));
  t.push(eq("chord 距離48・半径80は幅64ずつ（3:4:5）", chord(100, 48, 80), { from: 36, to: 164, half: 64 }));
  t.push(eq("chord 接する（距離＝半径）は幅0で交わる", chord(100, 80, 80), { from: 100, to: 100, half: 0 }));
  t.push(eq("chord 半径より遠いと交わらない", chord(100, 80.01, 80), null));
  t.push(eq("mergeIntervals 重なりをまとめる", mergeIntervals([{ from: 50, to: 90 }, { from: 0, to: 60 }, { from: 200, to: 210 }]),
    [{ from: 0, to: 90 }, { from: 200, to: 210 }]));
  t.push(eq("mergeIntervals 端が接するものもまとめる", mergeIntervals([{ from: 0, to: 10 }, { from: 10, to: 20 }]), [{ from: 0, to: 20 }]));

  // ハ（25cm）の境界と間柱・下地
  t.push(eq("奥の壁まで25cm ちょうど → ハの範囲に入る（接する）", wall(one(25), "back").inner !== null, true));
  t.push(eq("奥の壁まで25cm → 間柱・下地の注記", one(25).flags.includes("studs"), true));
  t.push(eq("奥の壁まで25.01cm → ハの範囲に入らない", wall(one(25.01), "back").inner, null));
  t.push(eq("奥の壁まで25.01cm → 間柱・下地の注記なし", one(25.01).flags.includes("studs"), false));
  t.push(eq("奥の壁まで24.99cm → ハの範囲に入る", wall(one(24.99), "back").inner !== null, true));
  t.push(eq("奥の壁まで20cm → ハの幅は 85〜115cm（15cmずつ）", wall(one(20), "back").inner.spans, [{ from: 85, to: 115 }]));
  t.push(eq("ハの高さは中心点から80cm（88〜168）", wall(one(20), "back").inner.z, { from: 88, to: 168 }));
  t.push(eq("ハに入る口の番号", wall(one(20), "back").inner.burners, [1]));
  t.push(eq("最上階なら25cm以内でも間柱の注記を出さない", one(20, { onTopFloor: "yes" }).flags.includes("studs"), false));

  // イ・ロ（80cm）の境界
  t.push(eq("奥の壁まで80cm ちょうど → 接する（幅0）", wall(one(80, { ceilingCm: 400 }), "back").outer.spans, [{ from: 100, to: 100 }]));
  t.push(eq("奥の壁まで80.01cm（イ）→ 壁に範囲なし", wall(one(80.01, { ceilingCm: 400 }), "back").outer, null));
  t.push(eq("奥の壁まで48cm → 36〜164cm", wall(one(48), "back").outer.spans, [{ from: 36, to: 164 }]));
  t.push(eq("中心が半端（100.5）→ 外側へ切り上げ 36〜165cm", wall(run({ walls: { back: true, left: false }, burners: [{ x: 100.5, y: 48 }] }), "back").outer.spans,
    [{ from: 36, to: 165 }]));
  // 幅は狭くならない（切り上げの向き）
  {
    let bad = 0;
    for (let d = 0; d <= 80; d += 0.7) {
      const r = wall(run({ walls: { back: true, left: false }, burners: [{ x: 333.3, y: d || 0.1 }], ceilingCm: 400 }), "back");
      const exact = chord(333.3, d || 0.1, 80);
      const s = r.outer.spans[0];
      if (!(s.from <= exact.from && s.to >= exact.to && exact.from - s.from < 1 && s.to - exact.to < 1)) bad++;
    }
    t.push(eq("0〜80cm の115通りで、表示の幅が実際の弦を含み、はみ出しは1cm未満", bad, 0));
  }

  // 既定の例（手計算: 奥 口1 66.14・口2 66.14・口3 74.94 → 左の壁で切って 0〜137 ／ 左 口1 69.28・口2 38.73・口3 58.09 → 0〜115）
  const ex = run();
  t.push(eq("既定の例 こんろ垂直距離 152cm", ex.H, 152));
  t.push(eq("既定の例はロ（235cm未満）", ex.caseI, false));
  t.push(eq("既定の例 奥の壁 0〜137cm", wall(ex, "back").outer.spans, [{ from: 0, to: 137 }]));
  t.push(eq("既定の例 奥の壁の高さは中心点88cm〜天井240cm", wall(ex, "back").outer.z, { from: 88, to: 240 }));
  t.push(eq("既定の例 左の壁 0〜115cm", wall(ex, "left").outer.spans, [{ from: 0, to: 115 }]));
  t.push(eq("既定の例 ハは無い（どの口も25cmより遠い）", ex.studsRequired, false));
  t.push(eq("既定の例 天井の半径 83cm", ex.ceiling.radius, 83));
  t.push(eq("既定の例 天井から奥の壁にかかる範囲 0〜140cm", wall(ex, "back").cap.spans, [{ from: 0, to: 140 }]));
  t.push(eq("既定の例 天井から奥の壁にかかる高さ 161〜240cm（口3 78.13）", wall(ex, "back").cap.z, { from: 161, to: 240 }));
  t.push(eq("既定の例 天井の範囲の外接 x 0〜153・y 0〜128", ex.ceiling.box, { x: { from: 0, to: 153 }, y: { from: 0, to: 128 } }));
  // 天井側の深さは「いちばん深い口」で取る（左の壁は口1＝72.73 が最深で、最後の口3 は 62.16）
  t.push(eq("既定の例 天井から左の壁にかかる高さ 167〜240cm（口1）", wall(ex, "left").cap.z, { from: 167, to: 240 }));
  const reordered = run({ burners: [{ x: 55, y: 28 }, { x: 40, y: 45 }, { x: 70, y: 45 }] });
  t.push(eq("口の順を入れ替えても奥の壁は 161〜240cm（最深の口が先頭）", wall(reordered, "back").cap.z, { from: 161, to: 240 }));

  // ── (6) イとロの境界 ─────────────────────────
  const i235 = one(40, { ceilingCm: 323 }); // H = 235
  t.push(eq("こんろ垂直距離 235cm ちょうど → イ", i235.caseI, true));
  t.push(eq("イは天井の範囲なし", i235.ceiling, null));
  t.push(eq("イの壁の上端は中心点＋235（323）", wall(i235, "back").outer.z, { from: 88, to: 323 }));
  const i300 = one(40, { ceilingCm: 388 }); // H = 300
  t.push(eq("H=300 の壁の上端は 88＋235＝323（天井まで要らない）", wall(i300, "back").outer.z, { from: 88, to: 323 }));
  t.push(eq("H=300 は天井から壁にかかる範囲なし", wall(i300, "back").cap, null));
  const r234 = one(40, { ceilingCm: 322 }); // H = 234
  t.push(eq("こんろ垂直距離 234cm → ロ", r234.caseI, false));
  t.push(eq("H=234 の天井の半径は 1cm", r234.ceiling.radius, 1));
  t.push(eq("H=234.99 の天井の半径は切り上げて 1cm", one(40, { ceilingCm: 322.99 }).ceiling.radius, 1));
  t.push(eq("H=151.6 の天井の半径は 83.4 → 84cm", one(40, { burnerHeightCm: 88.4 }).ceiling.radius, 84));
  // 球の読み方: 壁が80cmより遠くても、235−H より近ければ天井との入隅にかかる
  const far = one(82); // H=152, R=83
  t.push(eq("壁まで82cm（80cm より遠い）→ 円柱の範囲は無い", wall(far, "back").outer, null));
  t.push(eq("壁まで82cm・R=83 → 天井の点からの範囲は壁にかかる", wall(far, "back").cap !== null, true));
  t.push(eq("その高さは天井から 12.85cm（227〜240）", wall(far, "back").cap.z, { from: 227, to: 240 }));
  t.push(eq("壁まで84cm・R=83 → どちらも無い", wall(one(84), "back").cap, null));

  // ── (7) 直交する壁で切る・離れた口 ─────────────────────────
  const rw = run({ walls: { back: true, left: false, right: true, rightX: 120 }, burners: [{ x: 100, y: 50 }] });
  t.push(eq("右の壁（x=120）で奥の壁の範囲を切る 37〜120", wall(rw, "back").outer.spans, [{ from: 37, to: 120 }]));
  t.push(eq("右の壁までの距離 20cm → ハに入る", wall(rw, "right").inner !== null, true));
  // 右の壁まで20cm → √(80²−20²)＝77.46 → y −27.46〜127.46 → 奥の壁で切って 0〜128
  t.push(eq("右の壁の範囲は奥の壁で切る（y 0〜128）", wall(rw, "right").outer.spans, [{ from: 0, to: 128 }]));
  const apart = run({ walls: { back: true, left: false }, burners: [{ x: 50, y: 40 }, { x: 300, y: 40 }] });
  t.push(eq("離れた2口は奥の壁の範囲が2つに分かれる", wall(apart, "back").outer.spans.length, 2));
  const noLeft = run({ walls: { back: true, left: false }, burners: [{ x: 30, y: 40 }] });
  t.push(eq("左の壁が無ければ基準線の外側（マイナス）まで出す", wall(noLeft, "back").outer.spans, [{ from: -40, to: 100 }]));
  const island = run({ walls: { back: false, left: false, right: false } });
  t.push(eq("壁が無い（アイランド）→ 壁の範囲なし", island.walls.length, 0));
  t.push(eq("壁が無くても天井の範囲は出す", island.ceiling.radius, 83));

  // ── (8) 入力の検証 ─────────────────────────
  t.push(eq("こんろ垂直距離 80cm は不可", run({ ceilingCm: 168 }).ok, false));
  t.push(eq("こんろ垂直距離 80.1cm は可", run({ ceilingCm: 168.1 }).ok, true));
  t.push(eq("口の位置の片方だけ → エラー", run({ burners: [{ x: 40, y: "" }] }).ok, false));
  t.push(eq("口が1つも無い → エラー", run({ burners: [{ x: "", y: "" }] }).ok, false));
  t.push(eq("空の行は読み飛ばす", run({ burners: [{ x: "", y: "" }, { x: 40, y: 45 }] }).ok, true));
  t.push(eq("口の中心が奥の壁の面の上 → エラー", run({ burners: [{ x: 40, y: 0 }] }).ok, false));
  t.push(eq("口の中心が左の壁の面の上 → エラー", run({ burners: [{ x: 0, y: 40 }] }).ok, false));
  t.push(eq("口が右の壁より右 → エラー", run({ walls: { right: true, rightX: 60 } }).ok, false));
  t.push(eq("階数 1.5 → エラー", run({ stories: 1.5 }).ok, false));
  t.push(eq("延べ面積 0 → エラー", run({ totalAreaM2: 0 }).ok, false));
  t.push(eq("天井の高さ 空欄 → エラー", run({ ceilingCm: "" }).ok, false));
  t.push(eq("右の壁ありで位置が空欄 → エラー", run({ walls: { right: true, rightX: "" } }).ok, false));
  t.push(eq("口が7つ → エラー", run({ burners: Array.from({ length: 7 }, (_, i) => ({ x: 10 + i * 10, y: 40 })) }).ok, false));

  return t;
}
