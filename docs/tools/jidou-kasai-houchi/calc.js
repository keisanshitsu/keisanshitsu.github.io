// 店舗（飲食店・物販店）の自動火災報知設備が要るか
//
// 根拠（2026-12-21 に e-Gov 法令API の law_data で現行版を逐語で読んだ。sweep_law_revisions.mjs は差分なし、
// 平成20年総務省令第156号は law_revisions に未施行の版なし）:
//   消防法 第2条第4項・第17条第1項・第2項（323AC1000000186・版 20261218）
//   消防法施行令 第4条の2の2第2号・第9条・第21条第1項・第3項（336CO0000000037・版 20251001）
//   消防法施行規則 第4条の2の3・第5条の5・第13条第1項第2号・第23条第4項第1号ヘ（336M50000008006・版 20260626）
//   特定小規模施設における必要とされる防火安全性能を有する消防の用に供する設備等に関する省令 第2条第1号イ・第3条第1項
//     （420M60000008156・版 20240723）
//
// 施行令 第21条第1項（店舗に関わる号）:
//   三 イ「別表第一（一）項、（二）項イからハまで、（三）項、（四）項、…（十六）項イ…に掲げる防火対象物」で延べ面積300㎡以上
//   七「前各号に掲げる防火対象物以外の別表第一に掲げる防火対象物のうち、同表（一）項から（四）項まで、（五）項イ、（六）項又は（九）項イに
//      掲げる防火対象物の用途に供される部分が避難階以外の階に存する防火対象物で、当該避難階以外の階から避難階又は地上に直通する階段が
//      二（当該階段が屋外に設けられ、又は総務省令で定める避難上有効な構造を有する場合にあつては、一）以上設けられていないもの」
//   十「別表第一（二）項イからハまで、（三）項及び（十六）項イに掲げる防火対象物（第三号、第七号及び第八号に掲げるものを除く。）の地階又は
//      無窓階（同表（十六）項イ…の地階又は無窓階にあつては、同表（二）項又は（三）項…の用途に供される部分が存するものに限る。）で、
//      床面積が百平方メートル（同表（十六）項イ…にあつては、当該用途に供される部分の床面積の合計が百平方メートル）以上のもの」
//   十一「前各号に掲げるもののほか、別表第一に掲げる建築物の地階、無窓階又は三階以上の階で、床面積が三百平方メートル以上のもの」
//   十四「前各号に掲げるもののほか、別表第一に掲げる防火対象物の十一階以上の階」
// 施行令 第4条の2の2第2号: 「避難階以外の階」は一階及び二階を除く
// 施行令 第9条: 雑居ビル（（十六）項）の部分を一の防火対象物とみなすが、第21条第1項第3号・第7号・第10号・第14号は除く（＝建物全体で見る）
// 施行規則 第4条の2の3: 避難上有効な構造＝建築基準法施行令 第123条・第124条の避難階段（屋内に設けるもので消防庁長官が定める部分を
//   有するものに限る。）又は特別避難階段
// 施行規則 第13条第1項第2号: 小規模特定用途複合防火対象物＝（十六）項イのうち、（一）〜（四）項・（五）項イ・（六）項・（九）項イの部分の
//   床面積の合計が延べ面積の十分の一以下で、かつ、三百平方メートル未満
// 施行規則 第23条第4項第1号: 感知器は「次に掲げる部分以外の部分で…設けること」。ヘ＝小規模特定用途複合防火対象物の部分
//   （令第21条第1項第5号・第11号〜第15号の部分を除く）のうち、（二）項ニ・（五）項イ・（六）項イ(1)〜(3)・ロ・入居の（六）項ハ以外の部分で、
//   用途ごとの床面積が500㎡未満（（十一）項・（十五）項は1,000㎡未満）のもの
// 省令156号 第2条第1号イ: 令第21条第1項（第3号〜第6号・第8号・第11号・第12号・第14号・第15号を除く）の防火対象物又はその部分のうち
//   延べ面積又は床面積が300㎡未満のもの＝特定小規模施設 → 第3条第1項で特定小規模施設用自動火災報知設備に代えられる
//
// 東京都火災予防条例 第41条（採用例。2026-12-21 に東京都例規集で原文を確認。改正履歴の末尾は令六条例九〇）:
//   第1項は（五）項ロ・（十六）項ロ・紙類等の指定可燃物で、店舗は対象外
//   第4項第3号「小規模特定用途複合防火対象物で、延べ面積が千平方メートル以上のもの」は「省令第二十三条第四項第一号ヘに掲げる部分に
//     感知器を設けなければならない」
//
// 倒す向き（このツールが誤るなら「要る」側に誤る）:
//   - 階段が「分からない」なら1つ（屋内）として判定する。無窓階か「分からない」なら無窓階として判定する
//   - 雑居ビルで、ほかのテナント（ほかの階の店など）しだいで決まるときは「要らない」と言わず「ほかの部分しだい」とする
//   - 小規模特定用途複合防火対象物かが分からない（ビルの店などの合計が空欄）ときは「建物全体に要る」とし、省ける条件を並べる
//   - 小規模特定用途複合防火対象物でも、店が地階・無窓階・3階以上にあれば「その階全体の床面積で決まる」とする
//     （第23条第4項第1号ヘは第11号の部分を除くが、雑居ビルで第11号を階全体で見るかテナントの部分で見るかは条文から決めきれない）
//   - 避難階は1階とみなす（建築基準法施行令 第13条第1号の避難階が1階でない建物は対象外として消防署へ）
//
// 床面積は整数で扱う（0.01㎡ 単位）。

export const USES = Object.freeze({
  "3i": Object.freeze({ kou: "（三）項イ", label: "待合・料理店など", food: true }),
  "3ro": Object.freeze({ kou: "（三）項ロ", label: "飲食店", food: true }),
  shop: Object.freeze({ kou: "（四）項", label: "物品販売店舗・展示場", food: false }),
});

// upper: 施行令 第4条の2の2第2号の「避難階以外の階」（避難階を1階とみなす。1階・2階は除かれる）
export const LEVELS = Object.freeze({
  b: Object.freeze({ label: "地階", upper: true }),
  f1: Object.freeze({ label: "1階", upper: false }),
  f2: Object.freeze({ label: "2階", upper: false }),
  f3: Object.freeze({ label: "3階〜10階", upper: true }),
  f11: Object.freeze({ label: "11階以上", upper: true }),
});

export const STAIRS = Object.freeze({
  none: "ビルに地階も3階以上の階も無い",
  two: "2つ以上ある",
  safe: "1つだけ（屋外階段・特別避難階段など）",
  one: "1つだけ（屋内の階段）",
  unknown: "分からない",
});

export const WINDOW = Object.freeze({ no: "いいえ", yes: "はい", unknown: "分からない" });

// 施行令 第21条第1項 第3号（300㎡）・第10号（100㎡）・第11号（300㎡）、施行規則 第13条第1項第2号（十分の一・300㎡）、
// 省令156号 第2条第1号イ（300㎡）、東京都火災予防条例 第41条第4項第3号（1,000㎡）
export const LIMITS = Object.freeze({ whole: 300, basement: 100, upperFloor: 300, smallMixedRatio: 10, smallMixedArea: 300, tokusho: 300, tokyoSmallMixed: 1000 });

export const MAX_FLOORS = 3;
const MAX_CENTI = 10000000; // 100,000㎡

// 床面積（小数第2位まで）→ 0.01 単位の整数。空欄は blank
export function parseCenti(s) {
  const t = String(s ?? "").trim();
  if (t === "") return { blank: true, value: 0 };
  const m = /^(\d+)(?:\.(\d{1,2}))?$/.exec(t);
  if (!m) return { error: true };
  const v = Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0"));
  if (v > MAX_CENTI) return { error: true };
  return { value: v };
}

export const fmtCenti = (c) => (c / 100).toFixed(2).replace(/\.?0+$/, "");

export function calculate(input) {
  const errors = [];
  const use = USES[input.use];
  if (!use) errors.push("用途を選んでください");

  const floors = [];
  (input.floors ?? []).slice(0, MAX_FLOORS).forEach((f, i) => {
    if (!f) return;
    const n = i + 1;
    const a = parseCenti(f.area);
    if (a.error) { errors.push(`${n}つ目の階: 床面積は小数第2位までの数で入れてください`); return; }
    if (a.blank || a.value === 0) return; // 床面積の無い行は使わない
    const level = LEVELS[f.level] ? f.level : "f1";
    const windowless = level === "b" ? "no" : WINDOW[f.windowless] ? f.windowless : "unknown";
    floors.push({ n, area: a.value, level, windowless });
  });
  if (use && !floors.length && !errors.length) errors.push("店の床面積を1つ以上入れてください");

  const tenant = Boolean(input.tenant);
  const total = floors.reduce((a, f) => a + f.area, 0);
  const b = parseCenti(input.buildingArea);
  if (b.error) errors.push("建物の延べ面積は小数第2位までの数で入れてください");
  else if (tenant && (b.blank || b.value === 0)) errors.push("ビル全体の延べ面積を入れてください（300㎡以上かどうかで決まります）");
  const s = tenant ? parseCenti(input.specificTotal) : { blank: true, value: 0 };
  if (s.error) errors.push("ビルの店・飲食店などの床面積の合計は小数第2位までの数で入れてください");

  const stairs = STAIRS[input.stairs] ? input.stairs : "unknown";
  const upperMine = floors.some((f) => LEVELS[f.level].upper);
  if (!errors.length && stairs === "none" && upperMine) errors.push("地階・3階以上の階に店があるので、その階から地上へ直通する階段の数を選んでください");
  if (errors.length) return { ok: false, errors };

  const bld = b.blank || b.value === 0 ? total : b.value;
  if (bld < total) return { ok: false, errors: ["建物の延べ面積が、店の床面積の合計より小さくなっています"] };
  const spec = s.blank || s.value === 0 ? null : s.value;
  if (spec !== null && spec < total) return { ok: false, errors: ["ビルの店・飲食店などの床面積の合計は、自分の店を含めた数を入れてください"] };
  if (spec !== null && spec > bld) return { ok: false, errors: ["ビルの店・飲食店などの床面積の合計が、ビル全体の延べ面積より大きくなっています"] };

  const othersUpper = ["no", "yes"].includes(input.othersUpper) ? input.othersUpper : "unknown";
  const stairsBad = stairs === "one" || stairs === "unknown";
  const base = { ok: true, use: input.use, kou: use.kou, label: use.label, food: use.food, tenant, floors, total, bld, spec, stairs, stairsBad, upperMine, othersUpper };

  const hundred = LIMITS.basement * 100;
  const isLowWindow = (f) => f.level === "b" || f.windowless !== "no"; // 第10号の地階・無窓階（分からない → 無窓階）
  const isUpper11 = (f) => LEVELS[f.level].upper || f.windowless !== "no"; // 第11号の地階・無窓階・3階以上

  let basis = null; // 建物全体に要る号: "3" / "7"
  let byOthers = false; // 第7号が、ほかのテナントの階で当たる
  if (bld >= LIMITS.whole * 100) basis = "3";
  else if (stairsBad && upperMine) basis = "7";
  else if (stairsBad && tenant && othersUpper === "yes") { basis = "7"; byOthers = true; }

  const reqFloors = []; // { n, basis: "10" | "14" }
  const open = []; // { kind, n? } ほかの部分しだい
  let smallMixed = null; // 小規模特定用途複合防火対象物か（true / false / null＝分からない）
  let verdict;

  if (basis === "3" && tenant) {
    if (total * LIMITS.smallMixedRatio > bld || total >= LIMITS.smallMixedArea * 100) smallMixed = false;
    else if (spec !== null) smallMixed = spec * LIMITS.smallMixedRatio <= bld && spec < LIMITS.smallMixedArea * 100;
  }

  if (basis === "3" && smallMixed === true) {
    // 施行規則 第23条第4項第1号ヘ: 店の部分は感知器を設けない部分。ただし第11号〜第15号の部分を除く
    for (const f of floors) {
      if (f.level === "f11") reqFloors.push({ n: f.n, basis: "14" });
      else if (isUpper11(f)) open.push({ kind: "11floor", n: f.n });
    }
    verdict = reqFloors.length ? "required_floors" : open.length ? "undetermined" : "part_exempt";
  } else if (basis) {
    verdict = "required";
  } else {
    if (stairsBad && tenant && othersUpper === "unknown") open.push({ kind: "7others" });
    for (const f of floors) {
      if (f.level === "f11") { reqFloors.push({ n: f.n, basis: "14" }); continue; }
      if (!isLowWindow(f)) continue;
      // 第10号: （三）項の地階・無窓階で100㎡以上。（四）項だけの建物は当たらない
      if (use.food && f.area >= hundred) reqFloors.push({ n: f.n, basis: "10" });
      else if (tenant) open.push({ kind: "10others", n: f.n }); // その階のほかの（二）項・（三）項の部分と合わせて100㎡以上か
    }
    verdict = reqFloors.length ? "required_floors" : open.length ? "undetermined" : "not_required";
  }

  // 省令156号 第2条第1号イ: 第7号・第10号で要る、延べ300㎡未満のもの
  const tokusho = bld < LIMITS.tokusho * 100 && (basis === "7" || reqFloors.some((r) => r.basis === "10"));

  // 前提にした「分からない」
  const assumedStairs = stairs === "unknown" && basis === "7";
  const assumedWindow = floors.filter((f) => f.level !== "b" && f.windowless === "unknown" &&
    (reqFloors.some((r) => r.n === f.n && r.basis === "10") || open.some((o) => o.n === f.n)));

  // 東京都火災予防条例 第41条第4項第3号（採用例）
  const tokyoSmallMixed = basis === "3" && tenant && smallMixed !== false && bld >= LIMITS.tokyoSmallMixed * 100;

  return { ...base, basis, byOthers, smallMixed, verdict, reqFloors, open, tokusho, assumedStairs, assumedWindow, tokyoSmallMixed };
}
