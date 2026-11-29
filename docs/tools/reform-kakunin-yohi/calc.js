// リフォームで建築確認が要るかの判定（一戸建ての住宅・2025年4月1日以降に着手する工事）
//
// 根拠（2026-11-29 に e-Gov 法令API v2 と国交省の原文で逐語確認）:
//   建築基準法 第2条第5号 主要構造部「壁、柱、床、はり、屋根又は階段をいい、建築物の構造上重要でない間仕切壁、
//     間柱、付け柱、揚げ床、最下階の床、回り舞台の床、小ばり、ひさし、局部的な小階段、屋外階段その他これらに
//     類する建築物の部分を除くものとする。」
//   同 第14号 大規模の修繕「建築物の主要構造部の一種以上について行う過半の修繕をいう。」
//   同 第15号 大規模の模様替「建築物の主要構造部の一種以上について行う過半の模様替をいう。」
//   同 第6条第1項 第一号若しくは第二号に掲げる建築物の「大規模の修繕若しくは大規模の模様替をしようとする場合」は
//     着手前に確認済証の交付を受けなければならない。
//     一 別表第一（い）欄の特殊建築物で、その用途の床面積の合計が二百平方メートルを超えるもの
//     二 前号に掲げる建築物を除くほか、二以上の階数を有し、又は延べ面積が二百平方メートルを超える建築物
//   （現行 2026-11-24 施行の版。未施行の 2027-01-22・2027-05-26・2028-07-30 の版も第2条・第6条は同一。
//    2025-04-01 施行の令和4年法律第69号の前は、木造の第二号は「三以上の階数・延べ500㎡超・高さ13m超・軒高9m超」だった）
//   建築基準法施行令 第2条第1項第4号 延べ面積「建築物の各階の床面積の合計による。」（ただし書の不算入は法第52条第1項の
//     容積率の延べ面積に限る＝確認の要否の延べ面積には車庫も入る）
//   同 第8号 階数（屋上の昇降機塔等・地階の倉庫や機械室等で、水平投影面積が建築面積の1/8以下のものは算入しない）
//
// 技術的助言（国交省「建築物の改修における建築基準法のポイント説明会」資料 令和8年9月更新・資料編 P20・P21）:
//   国住指第355号（令和6年2月8日）屋根ふき材のみの改修・カバー工法による改修は大規模の修繕・模様替に該当しない。
//     外壁の外装材のみの改修等・外壁の内側からの断熱改修等は該当しない。ただし外装材のみの改修等であっても
//     外壁の全てを改修することに該当する場合はこの限りでない。既存の外壁に新しい仕上材をかぶせる工法は該当しない。
//   国住指第208号（令和6年8月28日）床の仕上げ材のみの改修等・既存の仕上げ材の上にかぶせる改修は該当しない。
//     各階の個々の階段で過半に至らない段数等の改修・既存の階段の上に仕上材をかぶせる改修は該当しない。
// 過半の測り方（国交省「リフォームにおける建築確認要否の解説事例集（木造一戸建て住宅）」P2）:
//   壁＝総面積に占める割合／柱・梁＝総本数に占める割合／床・屋根＝総水平投影面積に占める割合／階段＝その階ごとの総数
// 国交省 Q&A（令和8年3月5日時点）:
//   Q1 過半の判断は建築物全体の主要構造部に対する割合をもとに行う（1階だけの工事でも全体で測る）
//   Q3 在来軸組工法の木造一戸建て住宅は、全ての間仕切壁が構造上重要でなく、壁の主要構造部は外壁のみ
//   Q4 階段の増設のみは該当しない　Q5 階段2つのうち1つの改修は過半でない
//   Q6 過半に至らない段数を改修する階段は過半の算定に含めない
//   Q7 屋根のふき替えで既存の合板を張り替えず下地を増し張りするのは屋根ふき材のみの改修
//   Q9 大規模の修繕・模様替に該当するなら、平屋かつ延べ面積200㎡以内のものを除き確認が必要
//
// 誤差の向き（設計時に選んだ）:
//   過半は「2分の1を超える」。ちょうど半分は過半でない。面積は 0.01㎡ 単位の整数、本数は整数で
//   改修×2 ＞ 総量 と比べ、小数の誤差で判定を反転させない。
//   工事の範囲が「分からない」は、構成する材まで及ぶ側（確認が要る側）で判定し、そう判定したことを示す。

export const START_DATE = "2025-04-01";
export const AREA_LIMIT_M2 = 200;

export const PARTS = ["roof", "wall", "floor", "column", "beam", "stair"];
export const PART_LABEL = {
  roof: "屋根", wall: "壁", floor: "床（最下階を除く）", column: "柱", beam: "はり（梁）", stair: "階段",
};
export const PART_MEASURE = {
  roof: "総水平投影面積", wall: "総面積", floor: "総水平投影面積", column: "総本数", beam: "総本数", stair: "階段の総数",
};
export const PART_UNIT = { roof: "㎡", wall: "㎡", floor: "㎡", column: "本", beam: "本", stair: "か所" };
const AREA_PARTS = new Set(["roof", "wall", "floor"]);

// 工事の種類 → 大規模の修繕・模様替の過半の算定に入るか
//   "count": 改修した量を算定に入れる　"exempt": 技術的助言・Q&A で該当しないとされる工事　"none": 工事しない
export const WORKS = {
  roof: {
    none: { kind: "none", label: "屋根は工事しない" },
    finish: { kind: "exempt", label: "屋根ふき材だけを替える（下地の増し張りを含む・野地板は替えない）", basis: "国住指第355号 1・Q&A 7" },
    cover: { kind: "exempt", label: "カバー工法（今の屋根の上に新しい屋根をかぶせる）", basis: "国住指第355号 1・Q&A 8" },
    full: { kind: "count", label: "垂木など屋根を構成する材まで替える" },
    unknown: { kind: "count", label: "どこまで替えるか分からない", unknown: true },
  },
  wall: {
    none: { kind: "none", label: "壁は工事しない" },
    finish: { kind: "exempt", label: "外装材だけを替える（サイディングの張り替えなど）", basis: "国住指第355号 2" },
    cover: { kind: "exempt", label: "今の外壁の上に新しい仕上材をかぶせる", basis: "国住指第355号 2" },
    inside: { kind: "exempt", label: "外壁の内側から断熱改修をする", basis: "国住指第355号 2" },
    full: { kind: "count", label: "柱・間柱など壁を構成する主要な材まで替える" },
    unknown: { kind: "count", label: "どこまで替えるか分からない", unknown: true },
  },
  floor: {
    none: { kind: "none", label: "床は工事しない" },
    finish: { kind: "exempt", label: "床の仕上げ材だけを替える", basis: "国住指第208号 1" },
    cover: { kind: "exempt", label: "今の床の上に新しい仕上げ材をかぶせる", basis: "国住指第208号 1" },
    full: { kind: "count", label: "根太など床を構成する材まで替える" },
    unknown: { kind: "count", label: "どこまで替えるか分からない", unknown: true },
  },
  column: {
    none: { kind: "none", label: "柱は替えない" },
    replace: { kind: "count", label: "柱を替える（間柱・付け柱を除く）" },
  },
  beam: {
    none: { kind: "none", label: "はりは替えない" },
    replace: { kind: "count", label: "はりを替える（小ばりを除く）" },
  },
  stair: {
    none: { kind: "none", label: "階段は工事しない" },
    finish: { kind: "exempt", label: "今の階段の上に仕上材をかぶせる", basis: "国住指第208号 2" },
    add: { kind: "exempt", label: "階段を増やすだけ（今の階段は替えない）", basis: "Q&A 4" },
    replace: { kind: "count", label: "階段を架け替える（その階段の段数の過半を改修）" },
  },
};

// 0.01㎡ 単位の整数（入力は小数第2位まで）
export function areaC(m2) {
  return Math.round(Number(m2) * 100);
}

// 過半か: 改修×2 ＞ 総量（ちょうど半分は過半でない）
export function isMajority(part, total) {
  return part * 2 > total;
}

// 表示用の割合（%・小数第1位）。過半の判定と食い違わないように、過半なら切り上げ、過半でなければ切り捨て。
// ちょうど半分は 50.0。過半なのに切り上げても 50.0 になることは無い（part*2>total なら part*1000/total > 500）。
export function ratioText(part, total) {
  if (total <= 0) return "—";
  const per1000 = (part * 1000) / total;
  const v = isMajority(part, total) ? Math.ceil(per1000 - 1e-9) : Math.floor(per1000 + 1e-9);
  return (v / 10).toFixed(1) + "%";
}

const isNum = (v) => v !== "" && v !== null && v !== undefined && Number.isFinite(Number(v));

function checkBuilding({ stories, totalAreaM2 }, errors) {
  if (!isNum(stories) || !Number.isInteger(Number(stories)) || Number(stories) < 1 || Number(stories) > 10) {
    errors.push("階数は1〜10の整数で入れてください（地階も階数に入ります）。");
  }
  if (!isNum(totalAreaM2) || Number(totalAreaM2) <= 0 || Number(totalAreaM2) > 100000) {
    errors.push("延べ面積は0より大きい数（㎡）で入れてください。");
  }
}

export function judgePart(key, input, ctx) {
  const work = (input && input.work) || "none";
  const def = WORKS[key][work];
  if (!def) return { key, error: `${PART_LABEL[key]}の工事の種類が正しくありません。` };
  const res = { key, label: PART_LABEL[key], work, workLabel: def.label, kind: def.kind, counted: false, majority: false };
  if (def.kind === "none") return res;
  if (def.kind === "exempt") { res.basis = def.basis; return res; }

  // 平屋の床は最下階の床なので主要構造部ではない（第2条第5号）
  if (key === "floor" && ctx.stories === 1) { res.kind = "lowest"; return res; }

  const isArea = AREA_PARTS.has(key);
  const p = input.part, t = input.total;
  if (!isNum(p) || !isNum(t)) return { key, error: `${PART_LABEL[key]}の改修する量と${PART_MEASURE[key]}を入れてください。` };
  const part = isArea ? areaC(p) : Number(p);
  const total = isArea ? areaC(t) : Number(t);
  if (!isArea && (!Number.isInteger(part) || !Number.isInteger(total))) {
    return { key, error: `${PART_LABEL[key]}の数は整数で入れてください。` };
  }
  if (total <= 0) return { key, error: `${PART_LABEL[key]}の${PART_MEASURE[key]}は0より大きくしてください。` };
  if (part < 0) return { key, error: `${PART_LABEL[key]}の改修する量は0以上にしてください。` };
  if (part > total) return { key, error: `${PART_LABEL[key]}の改修する量が${PART_MEASURE[key]}を超えています。` };

  res.counted = true;
  res.part = isArea ? part / 100 : part;
  res.total = isArea ? total / 100 : total;
  res.unit = PART_UNIT[key];
  res.majority = isMajority(part, total);
  res.half = part * 2 === total;
  res.ratio = ratioText(part, total);
  res.unknown = !!def.unknown;
  return res;
}

export function calculate(input) {
  const errors = [];
  checkBuilding(input, errors);
  if (errors.length) return { ok: false, errors };
  const stories = Number(input.stories);
  const totalAreaM2 = Number(input.totalAreaM2);
  const method = input.method === "other" ? "other" : "conventional";

  const parts = [];
  for (const key of PARTS) {
    const r = judgePart(key, input[key], { stories });
    if (r.error) errors.push(r.error);
    else parts.push(r);
  }
  if (errors.length) return { ok: false, errors };

  const majorityParts = parts.filter((r) => r.majority);
  const large = majorityParts.length > 0;
  // 第6条第1項第二号（一戸建ての住宅は別表第一の特殊建築物ではないので第一号には当たらない）
  const article6No2 = stories >= 2 || areaC(totalAreaM2) > AREA_LIMIT_M2 * 100;
  const required = large && article6No2;
  const anyWork = parts.some((r) => r.kind !== "none");
  const unknownUsed = parts.some((r) => r.unknown && r.counted);

  let verdict;
  if (!anyWork) verdict = "nowork";
  else if (required) verdict = "required";
  else if (large) verdict = "large-but-exempt";
  else verdict = "not-large";

  return {
    ok: true,
    stories,
    totalAreaM2,
    method,
    parts,
    majorityParts: majorityParts.map((r) => r.key),
    large,
    article6No2,
    required,
    verdict,
    unknownUsed,
  };
}
