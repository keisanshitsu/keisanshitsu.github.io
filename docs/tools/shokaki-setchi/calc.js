// 店舗の消火器が要るか・何本要るか（能力単位の計算）
//
// 根拠（2026-12-18 に e-Gov 法令API の law_data で現行版を逐語で読んだ。3法令とも law_revisions に未施行の版なし）:
//   消防法 第9条・第17条第2項（323AC1000000186・版 20250601）
//   消防法施行令 第9条・第10条第1項（336CO0000000037・版 20251001）
//   消防法施行規則 第5条の4・第6条第1項〜第6項（336M50000008006・版 20260626）
//
// 施行令 第10条第1項（消火器具を設置する防火対象物又はその部分）:
//   一 ロ「別表第一（三）項に掲げる防火対象物で、火を使用する設備又は器具（防火上有効な措置として総務省令で定める措置が講じられたものを除く。）を設けたもの」
//   二「次に掲げる防火対象物で、延べ面積が百五十平方メートル以上のもの　イ　別表第一（一）項ロ、（四）項、…　ロ　別表第一（三）項に掲げる防火対象物（前号ロに掲げるものを除く。）」
//   三「別表第一（七）項、（八）項、（十）項、（十一）項及び（十五）項に掲げる防火対象物で、延べ面積が三百平方メートル以上のもの」
//   五「前各号に掲げる防火対象物以外の別表第一に掲げる建築物の地階…、無窓階…又は三階以上の階で、床面積が五十平方メートル以上のもの」
// 施行令 第9条: 雑居ビル（（十六）項）の用途ごとの部分は「当該用途に供される一の防火対象物とみなす」（除かれる条に第10条は無い）
// 施行規則 第5条の4: 防火上有効な措置＝「調理油過熱防止装置、自動消火装置又はその他の危険な状態の発生を防止するとともに、
//   発生時における被害を軽減する安全機能を有する装置を設けること」
// 施行規則 第6条:
//   第1項 能力単位の合計 ≧ 延べ面積又は床面積 ÷（（三）項〜（六）項 100㎡・（十五）項 200㎡）
//   第2項 特定主要構造部を耐火構造とし、壁・天井の室内に面する部分の仕上げを難燃材料としたもの → 面積の数値を2倍
//   第5項 多量の火気を使用する場所 → その床面積 ÷ 25㎡ を加算。ただし小規模特定飲食店等（令10条1項1号ロで延べ150㎡未満）は、
//         少量危険物等（このツールでは判定しない）と「地階、無窓階又は三階以上の階であつて、床面積が五十平方メートル以上の階」を除き加算しない
//   第6項 歩行距離20m以下。1号 防火対象物の階ごと。2号 小規模特定飲食店等は「火を使用する設備又は器具が設けられている階
//         （…前項第二号に掲げる階が存する場合は、当該階を含む。）ごと」
//
// 国の運用通知（消防予第247号 平成30年3月28日 消防庁予防課長。2026-12-18 に原文で確認）:
//   1(1)「火を使用する設備又は器具」＝業として飲食物を提供するため、当該飲食物の調理を目的とした法第9条の「火を使用する設備」「火を使用する器具」。
//       法第9条の「その使用に際し、火災の発生のおそれのある設備・器具」は含まない
//   1(2) 立ち消え防止安全装置は防火上有効な措置に当たらない
//   2(2) 新たに義務が課された延べ150㎡未満の（三）項は、第5項の加算を行わず、火を使用する設備又は器具が設けられた階にのみ配置すれば足りる
//
// 国の文書に無いこと（採用例として東京消防庁の基準と東京都の条例を使う）:
//   - 厨房を第5項の「多量の火気を使用する場所」とするか: 東京消防庁「予防事務審査・検査基準Ⅱ」第4章第2節 第1 消火器具 2(7)イ
//     「飲食店の小規模ガスこんろを設置した場所…についても対象となるほか…(ｱ) 厨房（個人の厨房を除く。）」→ 加算する
//   - 東京都火災予防条例 第36条: 第1項 延べ150㎡以上の雑居ビル、第2項第3号 多量の火気を使用する場所、
//     第7項 延べ150㎡未満の（三）項の多量の火気の場所は床面積÷25㎡（国の基準で加算しない場合も足す）
//
// 倒す向き（このツールが誤るなら「要る」「多い」側に誤る）:
//   - 厨房の床面積を入れたら、国の基準で加算する場合は加算する（東京消防庁の基準。加算しない消防本部では少なくなる）
//   - 本数は階ごとに数える（床面積で割る。建物全体で数えるより少なくならない）。どの階も最低1本
//   - 雑居ビルのテナントで、地階・無窓階・3階以上の自分の部分が50㎡未満なら「要らない」とは言わず「その階全体で決まる」
//   - 国の基準で要らないときも「要らない」とは言わず「国の基準では要らない」とし、条例の上乗せ（東京都の例）を並べる
//
// 数値は整数で扱う（床面積は 0.01㎡ 単位、能力単位の数値は 0.1 単位）。

export const USES = Object.freeze({
  "3i": Object.freeze({ kou: "（三）項イ", label: "待合・料理店など", kind: "food", divisor: 100, areaLimit: 150 }),
  "3ro": Object.freeze({ kou: "（三）項ロ", label: "飲食店", kind: "food", divisor: 100, areaLimit: 150 }),
  "4": Object.freeze({ kou: "（四）項", label: "物品販売店舗・展示場", kind: "shop", divisor: 100, areaLimit: 150 }),
  "15": Object.freeze({ kou: "（十五）項", label: "事務所など（前各項に該当しない事業場）", kind: "office", divisor: 200, areaLimit: 300 }),
});

// 施行令 第10条第1項第5号（50㎡）、施行規則 第6条第5項（25㎡）、第6項（20m）、東京都火災予防条例 第36条第1項（150㎡）
export const LIMITS = Object.freeze({ upperFloor: 50, fireArea: 25, walk: 20, tokyoMixed: 150 });

export const FIRE = Object.freeze({
  unprotected: "火を使う調理器具があり、安全装置の無いものが1つでもある",
  protected: "火を使う調理器具はすべて、調理油過熱防止装置・自動消火装置・圧力感知安全装置などがある",
  none: "火を使う調理器具は無い（電気の調理器だけ・調理しない）",
});

export const MAX_FLOORS = 3;
const MAX_CENTI = 10000000; // 100,000㎡
const MAX_UNIT10 = 99; // 能力単位 9.9 まで（10以上は大型消火器の範囲）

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

// 消火器1本の能力単位（A火災・小数第1位まで）→ 0.1 単位の整数。空欄は blank
export function parseUnit(s) {
  const t = String(s ?? "").trim();
  if (t === "") return { blank: true, value: 0 };
  const m = /^(\d+)(?:\.(\d))?$/.exec(t);
  if (!m) return { error: true };
  const v = Number(m[1]) * 10 + Number(m[2] ?? "0");
  if (v === 0 || v > MAX_UNIT10) return { error: true };
  return { value: v };
}

export const fmtCenti = (c) => (c / 100).toFixed(2).replace(/\.?0+$/, "");
export const fmtTenth = (v) => (v / 10).toFixed(1).replace(/\.0$/, "");

// 能力単位（scaled / den）を小数第2位まで。割り切れなければ切り上げて「以上」側に丸める
export function fmtUnits(scaled, den) {
  const h = Math.ceil((scaled * 100) / den);
  return (h / 100).toFixed(2).replace(/\.?0+$/, "");
}

// 能力単位 scaled/den を、1本 unit10/10 の消火器で満たす本数
export const countFor = (scaled, den, unit10) => Math.ceil((scaled * 10) / (den * unit10));

export function calculate(input) {
  const errors = [];
  const use = USES[input.use];
  if (!use) errors.push("用途を選んでください");
  const fire = use && use.kind === "food" ? (FIRE[input.fire] ? input.fire : "unprotected") : null;

  const floors = [];
  (input.floors ?? []).slice(0, MAX_FLOORS).forEach((f, i) => {
    if (!f) return;
    const n = i + 1;
    const a = parseCenti(f.area);
    const k = parseCenti(f.kitchen);
    if (a.error) { errors.push(`${n}つ目の階: 床面積は小数第2位までの数で入れてください`); return; }
    if (a.blank || a.value === 0) return; // 床面積の無い行は使わない
    if (k.error) { errors.push(`${n}つ目の階: 厨房などの床面積は小数第2位までの数で入れてください`); return; }
    if (k.value > a.value) { errors.push(`${n}つ目の階: 厨房などの床面積が、その階の床面積より大きくなっています`); return; }
    floors.push({ n, area: a.value, kitchen: k.value, upper: Boolean(f.upper), fireHere: Boolean(f.fireHere) });
  });
  if (use && !floors.length && !errors.length) errors.push("床面積を1つ以上入れてください");

  const unit = parseUnit(input.unit);
  if (unit.error) errors.push("消火器1本の能力単位は 0.1〜9.9 の数で入れてください（ラベルの「A-3」なら 3）");
  const bld = parseCenti(input.buildingArea);
  if (bld.error) errors.push("建物全体の延べ面積は小数第2位までの数で入れてください");

  const multi = floors.length > 1;
  if (!errors.length && fire === "unprotected" && multi && !floors.some((f) => f.fireHere))
    errors.push("火を使う調理器具がある階を選んでください");
  if (errors.length) return { ok: false, errors };

  const tenant = Boolean(input.tenant);
  const fireproof = Boolean(input.fireproof);
  const total = floors.reduce((a, f) => a + f.area, 0);
  const kitchenTotal = floors.reduce((a, f) => a + f.kitchen, 0);
  const unit10 = unit.blank ? null : unit.value;
  const buildingArea = bld.blank || bld.value === 0 ? null : bld.value;
  const base = { ok: true, use: input.use, kind: use.kind, kou: use.kou, label: use.label, fire, tenant, fireproof, total, kitchenTotal, unit10, buildingArea };

  if (input.hazmat) return { ...base, outOfScope: true, floors };

  // 1つの階だけなら、火を使う器具はその階にある
  if (!multi) floors[0].fireHere = fire !== null && fire !== "none";
  const isUpper50 = (f) => f.upper && f.area >= LIMITS.upperFloor * 100;

  // 施行令 第10条第1項: どの号で、どこに要るか
  let basis = null; // "1ro" / "2i" / "2ro" / "3" / "5"
  if (use.kind === "food" && fire === "unprotected") basis = "1ro";
  else if (total >= use.areaLimit * 100) basis = use.kind === "office" ? "3" : use.kind === "shop" ? "2i" : "2ro";
  const small = basis === "1ro" && total < use.areaLimit * 100; // 小規模特定飲食店等（施行規則 第6条第5項）

  const D = use.divisor * (fireproof ? 2 : 1); // 第1項の表の面積（第2項で2倍）
  const den = D * 100; // 能力単位 = scaled / den（scaled は 0.01㎡ 単位の床面積に 厨房×D/25 を足したもの）
  const kMul = D / LIMITS.fireArea;

  let verdict;
  let placed; // 消火器を置く階
  let addKitchen; // 第5項の加算をする階
  if (basis) {
    verdict = "required";
    if (small) {
      placed = floors.filter((f) => f.fireHere || isUpper50(f));
      addKitchen = (f) => isUpper50(f);
    } else {
      placed = floors.slice();
      addKitchen = () => true;
    }
  } else {
    placed = floors.filter(isUpper50);
    if (placed.length) { basis = "5"; verdict = "required_floors"; }
    else verdict = tenant && floors.some((f) => f.upper) ? "undetermined" : "not_required";
    addKitchen = () => true;
  }
  // 雑居ビルのテナントで、地階・無窓階・3階以上の自分の部分が50㎡未満の階（その階全体で決まる）
  const openFloors = basis === "5" || !basis ? floors.filter((f) => tenant && f.upper && !isUpper50(f)) : [];

  const rows = placed.map((f) => {
    const add = addKitchen(f) && f.kitchen > 0;
    const scaled = f.area + (add ? f.kitchen * kMul : 0);
    return { ...f, add, scaled, count: unit10 ? Math.max(1, countFor(scaled, den, unit10)) : null };
  });

  // 必要な能力単位の合計と本数
  let scaled = 0;
  let count = null;
  let countWhole = null; // 建物（店）全体で数えた場合
  if (verdict === "required" || verdict === "required_floors") {
    if (small) {
      // 第1項は店全体の延べ面積で数え、置くのは火を使う階（と地階等の50㎡以上の階）だけ
      scaled = total + rows.reduce((a, r) => a + (r.add ? r.kitchen * kMul : 0), 0);
      if (unit10) count = Math.max(rows.length, countFor(scaled, den, unit10));
      countWhole = count;
    } else {
      scaled = rows.reduce((a, r) => a + r.scaled, 0);
      if (unit10) {
        count = rows.reduce((a, r) => a + r.count, 0);
        countWhole = Math.max(rows.length, countFor(scaled, den, unit10));
      }
    }
  }
  // 厨房を加算しない消防本部での能力単位（国の文書は厨房を名指ししていない）
  const scaledNoKitchen = verdict === "required" ? (small ? total : rows.reduce((a, r) => a + r.area, 0))
    : verdict === "required_floors" ? rows.reduce((a, r) => a + r.area, 0) : 0;
  const kitchenAdded = scaled > scaledNoKitchen;
  let countNoKitchen = null;
  if (kitchenAdded && unit10)
    countNoKitchen = small ? Math.max(rows.length, countFor(scaledNoKitchen, den, unit10))
      : rows.reduce((a, r) => a + Math.max(1, countFor(r.area, den, unit10)), 0);

  // 東京都火災予防条例 第36条（採用例）
  const tokyo = {};
  if (small && kitchenTotal > 0) {
    // 第7項: 延べ150㎡未満の（三）項の多量の火気の場所は、床面積÷25㎡を足す
    const s = total + kitchenTotal * kMul;
    tokyo.smallKitchen = { scaled: s, count: unit10 ? Math.max(rows.length, countFor(s, den, unit10)) : null };
  }
  if ((verdict === "not_required" || verdict === "undetermined") && kitchenTotal > 0 && fire !== "none") tokyo.firePlace = true; // 第2項第3号
  if (verdict === "not_required" && kitchenTotal > 0 && fire === "none") tokyo.firePlaceElectric = true;
  if (verdict !== "required" && tenant && buildingArea !== null && buildingArea >= LIMITS.tokyoMixed * 100) tokyo.mixed = true; // 第1項

  return {
    ...base, outOfScope: false, floors, basis, small, verdict, D, den, rows, scaled, count, countWhole,
    scaledNoKitchen, kitchenAdded, countNoKitchen, openFloors, tokyo,
  };
}
