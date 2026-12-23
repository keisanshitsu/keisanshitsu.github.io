// 店舗（飲食店・物販店）の避難器具が要るか・何個要るか
//
// 根拠（2026-12-23 に e-Gov 法令API の law_data で現行版を逐語で読んだ）:
//   消防法施行令 第9条・第25条（336CO0000000037・版 20251001）
//   消防法施行規則 第1条の3・第26条・第27条（336M50000008006・版 20260626）
//   屋内避難階段等の部分を定める件（平成14年消防庁告示第7号。消防庁の通知 消防安第116号 平成14年11月28日の要約で確認）
//
// 施行令 第25条第1項（柱書）「避難器具は、次に掲げる防火対象物の階（避難階及び十一階以上の階を除く。）に設置するものとする。」
//   三「別表第一（一）項から（四）項まで及び（七）項から（十一）項までに掲げる防火対象物の二階以上の階（特定主要構造部を耐火構造とした
//      建築物の二階を除く。）又は地階で、収容人員が五十人以上のもの」
//   五「前各号に掲げるもののほか、別表第一に掲げる防火対象物の三階（同表（二）項及び（三）項に掲げる防火対象物並びに同表（十六）項イに
//      掲げる防火対象物で二階に同表（二）項又は（三）項に掲げる防火対象物の用途に供される部分が存するものにあつては、二階）以上の階のうち、
//      当該階（…区画されている部分が存する場合にあつては、その区画された部分）から避難階又は地上に直通する階段が二以上設けられていない階で、
//      収容人員が十人以上のもの」
// 同 第2項第1号: 第五号の階は「収容人員が百人以下のときは一個以上、百人を超えるときは一個に百人までを増すごとに一個を加えた個数以上」、
//   第三号の階は同じく二百人ごと（＝収容人員÷100 または ÷200 の切り上げ）。適応する器具は同号の表
// 施行令 第9条: 雑居ビル（（十六）項）の部分は用途ごとに一の防火対象物とみなすが、第25条第1項第5号は除く
//   → 第3号は店の用途の部分（同じ階の同じ用途の部分を合わせる）で、第5号は階全体の収容人員で見る
// 施行規則 第26条:
//   第1項 特定主要構造部が耐火構造で、直通階段を避難階段又は特別避難階段としたものが二以上 → 「百人」を「二百人」に、「二百人」を「四百人」に読み替える
//   第2項 屋外の避難階段・屋内の避難階段で消防庁長官が定める部分を有するもの・特別避難階段の数を引いた数以上とすることができる。
//         引いた数が一に満たないときは設置しないことができる
//   第5項 設置しないことができる階（建物の構造の事実なので判定に入れず、条件を並べる）
//   第6項 小規模特定用途複合防火対象物の（六）項・（五）項の階だけ（店舗の階には使わない）
// 平成14年消防庁告示第7号: 屋内避難階段等の部分＝各階又は各階の中間の部分ごとの、直接外気に開放された排煙上有効な開口部で、
//   開口面積2㎡以上・上端が天井の高さの位置（最上部に500㎠以上の換気口があれば除く）
// 施行規則 第1条の3（収容人員）: （三）項＝従業者の数＋固定式のいす席の数（長いす式は正面幅÷0.5m）＋その他の客席÷3㎡、
//   （四）項＝従業者の数＋飲食・休憩の部分÷3㎡＋その他の部分÷4㎡（T039 bouka-kanrisha と同じ算定）
//
// 東京都火災予防条例 第44条（採用例。2026-12-23 に東京都例規集で原文を確認。第44条の末尾の改正注記は昭四七条例六四）:
//   「令別表第一(一)項から(四)項まで及び(七)項から(十六)項までに掲げる防火対象物の六階以上の階で、収容人員が三十人以上のものには、
//    避難器具を設けなければならない。」
// 仙台市消防局の審査基準（避難器具。2026-12-23 に原文で確認）:
//   仙台市火災予防条例 第43条: 複合用途防火対象物の階で、用途ごとの収容人員を基準の人数（（一）〜（四）項は50人など）で割った商の和が1以上なら設置
//   1.2(1)ウ「特別避難階段等が1か所のみで、ほかに直通階段がない場合は、いぜんとして階段が1か所の階であるから…避難器具の設置必要個数は0にはならない。」
//
// 倒す向き（このツールが誤るなら「要る」「多い」側に誤る）:
//   - 耐火構造か「分からない」→ 耐火構造でない（2階を除かない・第26条第1項の読み替えをしない）
//   - 直通階段の数が空欄 → 1つ（第5号に当たる側）
//   - 雑居ビルで同じ階のほかのテナントの人数が空欄・同じ用途か分からない → 「要らない」と言わず「ほかのテナントしだい」
//   - 雑居ビルの2階の物販店で、2階に飲食店など（（二）項・（三）項）があるか分からない → ある（第5号を2階から見る）
//   - 階段が1つだけの階は、第26条第2項で引いても1個を残す（仙台市の審査基準。条文の上では0にできる場合があることを結果に出す）
//   - 雑居ビルで第3号（店の部分）と第5号（階全体）の両方に当たるときは、多いほうの個数を出す
//   - 床面積を割った数は採用例どおり切り捨てる（T039 と同じ）。切り捨てない数なら基準に届くときは「端数しだい」とする
//   - 避難階は1階とみなす

export const USES = Object.freeze({
  "3i": Object.freeze({ kou: "（三）項イ", label: "待合・料理店など", food: true }),
  "3ro": Object.freeze({ kou: "（三）項ロ", label: "飲食店", food: true }),
  shop: Object.freeze({ kou: "（四）項", label: "物品販売店舗・展示場", food: false }),
});

// col: 施行令 第25条第2項第1号の表の列
export const LEVELS = Object.freeze({
  b: Object.freeze({ label: "地階", col: "b" }),
  f1: Object.freeze({ label: "1階", col: null }),
  f2: Object.freeze({ label: "2階", col: "f2" }),
  f3: Object.freeze({ label: "3階", col: "f3" }),
  f45: Object.freeze({ label: "4階・5階", col: "f45" }),
  f6: Object.freeze({ label: "6階〜10階", col: "f6" }),
  f11: Object.freeze({ label: "11階以上", col: null }),
});

export const FIRE = Object.freeze({ unknown: "分からない", no: "いいえ（木造・耐火でない鉄骨造など）", yes: "はい（耐火建築物など）" });
export const YESNO = Object.freeze({ unknown: "分からない", no: "ない", yes: "ある" });
export const METHODS = Object.freeze({ calc: "席の数と床面積から出す", direct: "収容人員を直接入れる" });

// 施行令 第25条第2項第1号の表（「前項第二号及び第三号の防火対象物」の行と「前項第五号の防火対象物」の行）
const F2 = Object.freeze(["滑り台", "避難はしご", "救助袋", "緩降機", "避難橋", "滑り棒", "避難ロープ", "避難用タラップ"]);
const F3 = Object.freeze(["滑り台", "避難はしご", "救助袋", "緩降機", "避難橋", "避難用タラップ"]);
const F4 = Object.freeze(["滑り台", "避難はしご", "救助袋", "緩降機", "避難橋"]);
export const DEVICES = Object.freeze({
  "3": Object.freeze({ b: Object.freeze(["避難はしご", "避難用タラップ"]), f2: F2, f3: F3, f45: F4, f6: F4 }),
  "5": Object.freeze({ f2: F2, f3: F3, f45: F4, f6: F4 }),
});

// 施行令 第25条第1項第3号（50人）・第5号（10人）・第2項第1号（200人・100人ごと）、東京都火災予防条例 第44条（30人）
export const LIMITS = Object.freeze({ item3: 50, item5: 10, unit3: 200, unit5: 100, tokyo: 30, double: 2 });

// 施行規則 第1条の3 の単位（0.01 単位の整数。T039 と同じ）
export const UNITS = Object.freeze({ bench: 50, seatArea: 300, eatArea: 300, salesArea: 400 });
export const DEN = 1200; // 300 と 400 の最小公倍数。切り捨てない数を 1/1200 人単位で持つ

const MAX_COUNT = 100000;
const MAX_STAIRS = 99;
const MAX_CENTI = 10000000; // 100,000㎡・100,000m
const MAX_BENCHES = 200;

// 人数・階段の数（0 以上の整数）。空欄は blank
export function parseCount(s, max = MAX_COUNT) {
  const t = String(s ?? "").trim();
  if (t === "") return { blank: true, value: 0 };
  if (!/^\d+$/.test(t)) return { error: true };
  const v = Number(t);
  if (v > max) return { error: true };
  return { value: v };
}

// 床面積・幅（小数第2位まで）→ 0.01 単位の整数。空欄は blank
export function parseCenti(s) {
  const t = String(s ?? "").trim();
  if (t === "") return { blank: true, value: 0 };
  const m = /^(\d+)(?:\.(\d{1,2}))?$/.exec(t);
  if (!m) return { error: true };
  const v = Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0"));
  if (v > MAX_CENTI) return { error: true };
  return { value: v };
}

// 長いす席の正面幅の一覧（「1.8, 2.4」など）→ 0.01 m 単位の整数の配列
export function parseBenches(s) {
  const t = String(s ?? "").trim();
  if (t === "") return { value: [] };
  const items = t.split(/[\s,、，]+/).filter(Boolean);
  if (items.length > MAX_BENCHES) return { error: true };
  const out = [];
  for (const x of items) {
    const p = parseCenti(x);
    if (p.error || p.value === 0) return { error: true };
    out.push(p.value);
  }
  return { value: out };
}

export const fmtCenti = (c) => (c / 100).toFixed(2).replace(/\.?0+$/, "");

// その階の店の部分の収容人員（施行規則 第1条の3 第1項の表）。low＝切り捨て、high＝切り捨てない数の切り上げ
export function calcOccupancy(input, use) {
  const errors = [];
  const emp = parseCount(input.employees);
  if (emp.error) errors.push("従業者の数は0以上の整数で入れてください");
  else if (emp.blank) errors.push("その階で働く従業者の数を入れてください（いなければ0）");
  const areas = [];
  let seats = 0;
  const benches = [];
  const area = (key, label, value) => {
    const p = parseCenti(value);
    if (p.error) { errors.push(`${label}は小数第2位までの数で入れてください`); return; }
    if (p.value === 0) return;
    const unit = UNITS[key];
    areas.push({ key, label, centi: p.value, unit, trunc: Math.floor(p.value / unit), exact: p.value * (DEN / unit) });
  };
  if (use.food) {
    const fs = parseCount(input.fixedSeats);
    if (fs.error) errors.push("固定式のいす席の数は0以上の整数で入れてください");
    else seats = fs.value;
    const b = parseBenches(input.benches);
    if (b.error) errors.push(`長いす席の正面幅は「1.8, 2.4」のように m で区切って入れてください（0より大きい数・${MAX_BENCHES}脚まで）`);
    else for (const w of b.value) benches.push({ centi: w, persons: Math.floor(w / UNITS.bench) });
    area("seatArea", "客席のうち固定式のいす席以外の部分の床面積", input.seatArea);
  } else {
    area("eatArea", "飲食・休憩に使う部分の床面積", input.eatArea);
    area("salesArea", "売場など、そのほかの客が使う部分の床面積", input.salesArea);
  }
  if (errors.length) return { errors };
  const benchPersons = benches.reduce((a, x) => a + x.persons, 0);
  const whole = emp.value + seats + benchPersons;
  const low = whole + areas.reduce((a, x) => a + x.trunc, 0);
  const exact = whole * DEN + areas.reduce((a, x) => a + x.exact, 0);
  return { errors: [], employees: emp.value, seats, benches, benchPersons, areas, low, high: Math.ceil(exact / DEN) };
}

// 人数の幅（low〜high。high が null なら上限が分からない）を基準の人数と比べる
export function compare(low, high, limit) {
  if (low >= limit) return "yes";
  if (high !== null && high < limit) return "no";
  return "open";
}

// 施行令 第25条第2項第1号: 収容人員が unit 以下は1個、unit を超えるときは unit までを増すごとに1個
export const countOf = (persons, unit) => Math.max(1, Math.ceil(persons / unit));

export function calculate(input) {
  const errors = [];
  const use = USES[input.use];
  if (!use) errors.push("用途を選んでください");
  const level = LEVELS[input.level] ? input.level : null;
  if (!level) errors.push("店のある階を選んでください");
  const tenant = Boolean(input.tenant);
  const method = input.method === "direct" ? "direct" : "calc";

  let occ = null;
  if (use && method === "direct") {
    const p = parseCount(input.occDirect);
    if (p.error) errors.push("収容人員は0以上の整数で入れてください");
    else if (p.blank) errors.push("その階の店の収容人員を入れてください");
    else occ = { low: p.value, high: p.value };
  } else if (use) {
    const r = calcOccupancy(input, use);
    if (r.errors.length) errors.push(...r.errors);
    else occ = r;
  }

  const o = tenant ? parseCount(input.othersFloor) : { value: 0 };
  if (o.error) errors.push("同じ階のほかのテナントの収容人員は0以上の整数で入れてください");
  const st = parseCount(input.stairs, MAX_STAIRS);
  const ev = parseCount(input.evacStairs, MAX_STAIRS);
  const op = parseCount(input.openStairs, MAX_STAIRS);
  if (st.error) errors.push("直通階段の数は1以上の整数で入れてください");
  else if (!st.blank && st.value === 0) errors.push("直通階段の数は1以上で入れてください（分からなければ空欄）");
  if (ev.error) errors.push("避難階段・特別避難階段の数は0以上の整数で入れてください");
  if (op.error) errors.push("屋外の避難階段などの数は0以上の整数で入れてください");
  if (!errors.length) {
    if (!st.blank && ev.value > st.value) errors.push("避難階段・特別避難階段の数が、直通階段の数より多くなっています");
    else if (op.value > ev.value) errors.push("屋外の避難階段などの数が、避難階段・特別避難階段の数より多くなっています");
  }
  if (errors.length) return { ok: false, errors };

  const others = tenant ? (o.blank ? null : o.value) : 0;
  const sameUse = others === 0 ? "no" : YESNO[input.sameUse] ? input.sameUse : "unknown";
  const stairs = st.blank ? Math.max(1, ev.value) : st.value;
  const assumedStairs = st.blank && ev.value < 2;
  const fire = FIRE[input.fire] ? input.fire : "unknown";
  const fireproof = fire === "yes";
  const twoF = YESNO[input.twoF] ? input.twoF : "unknown";
  const evac = ev.value;
  const open = op.value;

  const base = { ok: true, use: input.use, kou: use.kou, label: use.label, food: use.food, level, tenant, method, occ, others, sameUse,
    stairs, assumedStairs, fire, twoF, evac, open };

  // 人数の幅: 店の部分（第3号）と階全体（第5号・東京都）
  const partLow = occ.low;
  const partHigh = sameUse === "no" ? occ.high : others === null ? null : occ.high + others;
  const floorLow = occ.low + (others ?? 0);
  const floorHigh = others === null ? null : occ.high + others;

  // 東京都火災予防条例 第44条（6階以上・30人以上。11階以上を除く文言は無い）
  const tokyo = level === "f6" || level === "f11" ? compare(floorLow, floorHigh, LIMITS.tokyo) : "no";

  if (level === "f1") return { ...base, verdict: "evac_floor", tokyo };
  if (level === "f11") return { ...base, verdict: "floor11", tokyo };

  // 第3号: 2階以上の階（耐火構造の建築物の2階を除く）又は地階で50人以上。雑居ビルでは店の用途の部分で見る（第9条）
  const item3Applies = !(level === "f2" && fireproof);
  const item3 = item3Applies ? compare(partLow, partHigh, LIMITS.item3) : "no";
  // 第5号: 3階以上（（三）項の建物と、2階に（二）項・（三）項のある雑居ビルは2階以上）で、直通階段が2以上無い階・10人以上。階全体で見る
  const from2 = use.food || (tenant && twoF !== "no");
  const item5Level = level !== "b" && (level !== "f2" || from2);
  const item5 = item5Level && stairs < 2 ? compare(floorLow, floorHigh, LIMITS.item5) : "no";
  const assumedTwoF = tenant && !use.food && level === "f2" && twoF === "unknown" && item5 !== "no";
  const assumedFire = fire === "unknown" && ((level === "f2" && item3 !== "no") || evac >= 2);

  const flags = { item3, item5, item3Applies, item5Level, assumedTwoF, assumedFire, tokyo };
  if (item3 === "no" && item5 === "no") return { ...base, ...flags, verdict: "not_required" };
  if (item3 !== "yes" && item5 !== "yes") return { ...base, ...flags, verdict: "undetermined" };

  // 個数（第25条第2項第1号）。施行規則 第26条第1項の読み替え
  const doubled = fireproof && evac >= 2;
  const mul = doubled ? LIMITS.double : 1;
  const unit3 = LIMITS.unit3 * mul;
  const unit5 = LIMITS.unit5 * mul;
  // どの号で数えるか: 店だけの建物は第3号が先（第5号は「前各号に掲げるもののほか」）。
  // 雑居ビルは第3号（店の部分）と第5号（階全体）の多いほう
  let basis;
  if (item5 === "yes" && (item3 !== "yes" || tenant)) basis = "5";
  else basis = "3";
  const both = tenant && item3 === "yes" && item5 === "yes";
  const persons = basis === "5" ? floorLow : partLow;
  const personsHigh = basis === "5" ? floorHigh : partHigh;
  const unit = basis === "5" ? unit5 : unit3;
  const need = countOf(persons, unit);
  const needHigh = personsHigh === null ? null : countOf(personsHigh, unit);
  const mayIncrease = needHigh === null || needHigh > need;
  // 施行規則 第26条第2項: 屋外の避難階段・告示の部分のある屋内の避難階段・特別避難階段の数を引く
  const reduced = need - open;
  const singleStair = stairs < 2;
  const keepOne = open > 0 && reduced < 1 && singleStair; // 仙台市の審査基準 1.2(1)ウ
  const count = reduced >= 1 ? reduced : keepOne ? 1 : 0;
  const devices = DEVICES[basis][LEVELS[level].col] ?? DEVICES["3"][LEVELS[level].col];
  const verdict = count === 0 ? "exempt" : "required";

  return { ...base, ...flags, verdict, basis, both, persons, unit, doubled, need, needHigh, mayIncrease, reduced, keepOne, count, devices };
}
