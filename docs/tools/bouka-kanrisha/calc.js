// 防火管理者が要るか・甲種か乙種か（収容人員の算定）
//
// 根拠（2026-12-16 に e-Gov 法令API の law_data で現行版を逐語で読んだ。3法令とも law_revisions に未施行の版なし）:
//   消防法 第8条第1項・第8条の2第2項（323AC1000000186・版 20250601）
//   消防法施行令 第1条の2第2項〜第4項・第3条第1項〜第3項・別表第一（336CO0000000037・版 20251001）
//   消防法施行規則 第1条の3・第2条の2第1項第2号・第2条の2の2（336M50000008006・版 20260626）
//
// 施行令 第1条の2第3項第1号:
//   ロ「別表第一（一）項から（四）項まで、（五）項イ、（六）項イ、ハ及びニ、（九）項イ、（十六）項イ並びに（十六の二）項に
//      掲げる防火対象物（…（六）項ロに掲げる防火対象物の用途に供される部分が存するものを除く。）で、収容人員が三十人以上のもの」
//   ハ「別表第一（五）項ロ、（七）項、（八）項、（九）項ロ、（十）項から（十五）項まで、（十六）項ロ及び（十七）項に掲げる
//      防火対象物で、収容人員が五十人以上のもの」
// 施行令 第3条第1項第2号（乙種防火対象物）:
//   「第一条の二第三項第一号ロ及びハに掲げる防火対象物で、延べ面積が、別表第一（一）項から（四）項まで、…（十六）項イ
//    並びに（十六の二）項に掲げる防火対象物にあつては三百平方メートル未満、その他の防火対象物にあつては五百平方メートル未満のもの」
// 施行令 第3条第3項 → 施行規則 第2条の2の2 → 第2条の2第1項第2号ロ・ハ:
//   権原が分かれている甲種防火対象物の部分で、その部分を一の防火対象物とみなして算定した収容人員が
//   （三）項・（四）項などの用途は三十人未満、（十五）項などの用途は五十人未満のもの → 乙種でもよい
// 施行規則 第1条の3 の表（収容人員の算定方法）:
//   （三）項（その他のもの）: 従業者の数＋客席の部分ごとに イ 固定式のいす席の数（長いす式は正面幅÷0.5m・一未満のはしたの数は切り捨て）
//                              ロ その他の部分の床面積÷3㎡
//   （四）項: 従業者の数＋主として従業者以外の者の使用に供する部分の イ 飲食又は休憩の部分÷3㎡ ロ その他の部分÷4㎡
//   （十五）項: 従業者の数＋主として従業者以外の者の使用に供する部分の床面積÷3㎡
//   同 第2項: （十六）項は用途ごとの部分を一の防火対象物とみなして算定し、合算する
//
// 省令に書いていないこと（国の通知の所在は見つけられなかった。採用例として横浜市消防局の審査基準を1本だけ使う）:
//   横浜市「消防用設備等設置規制事務審査基準」第2章第2節 第6 収容人員の算定（2026-12-16 に原文で確認）
//     1(2)ア「単位面積当たりで除した際に生じる小数点以下の数は切り捨てるものであること。」
//     1(1)ア「従業者の数は、正社員又は臨時社員等の別を問わず平常時における最大勤務者数とすること。」
//     1(3)エ「長いす席の正面幅を0.4ｍ又は0.5ｍで除す場合は、１つ１つの長いすについて除算し、そのつど端数の切り捨てを行う」
//   東京消防庁「収容人員の算定方法」も（三）項ロ・（四）項・（十五）項について「１未満の端数は切り捨てて算定する」。
//
// 倒す向き（このツールが誤るなら「要る」「甲種」の側に誤る）:
//   - 床面積を割った数は採用例どおり切り捨てる。ただし切り捨てない合計が基準に届くなら「境界」とし、要る側で準備するよう出す
//   - テナントの部分が乙種でよいかは、切り捨てない数でも基準未満のときだけ「乙種でよい」とする
//   - 建物の一部だけを入れた場合は、入れた部分だけで基準に届いたときだけ「要る」と断定し、届かなければ「建物全体で決まる」と出す
//   - （六）項ロ（老人ホーム・グループホームなど）の部分がある建物は基準が10人になる（第1号イ）ので判定しない
//
// 数値は整数で扱う（床面積・正面幅は 0.01 単位の整数。切り捨てない合計は 1/1200 人単位の整数で比べる）。

export const USES = Object.freeze({
  "3i": Object.freeze({ kou: "（三）項イ", label: "待合・料理店など", group: "tokutei", method: "seats" }),
  "3ro": Object.freeze({ kou: "（三）項ロ", label: "飲食店", group: "tokutei", method: "seats" }),
  "4": Object.freeze({ kou: "（四）項", label: "物品販売店舗・展示場", group: "tokutei", method: "shop" }),
  "15": Object.freeze({ kou: "（十五）項", label: "事務所など（前各項に該当しない事業場）", group: "hitokutei", method: "office" }),
});

// 施行令 第1条の2第3項第1号ロ・ハ（収容人員）と第3条第1項第2号（延べ面積）、施行規則 第2条の2第1項第2号ロ・ハ（部分）
export const GROUPS = Object.freeze({
  tokutei: Object.freeze({ persons: 30, area: 300, partPersons: 30 }),
  hitokutei: Object.freeze({ persons: 50, area: 500, partPersons: 50 }),
});

// 施行規則 第1条の3 の単位（0.01 単位の整数）
export const UNITS = Object.freeze({ bench: 50, seatArea: 300, eatArea: 300, salesArea: 400, visitorArea: 300 });
export const DEN = 1200; // 300 と 400 の最小公倍数。切り捨てない数を 1/1200 人単位で持つ

export const MAX_PARTS = 6;
const MAX_COUNT = 100000;
const MAX_CENTI = 10000000; // 100,000㎡・100,000m
const MAX_BENCHES = 200;

// 人数（0 以上の整数）。空欄は blank
export function parseCount(s) {
  const t = String(s ?? "").trim();
  if (t === "") return { blank: true, value: 0 };
  if (!/^\d+$/.test(t)) return { error: true };
  const v = Number(t);
  if (v > MAX_COUNT) return { error: true };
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

export const fmtCenti = (c) => {
  const s = (c / 100).toFixed(2).replace(/\.?0+$/, "");
  return s;
};

// 1つの用途の部分の収容人員（施行規則 第1条の3 第1項の表）
export function calcPart(part, index) {
  const n = index + 1;
  const use = USES[part.use];
  const errors = [];
  const emp = parseCount(part.employees);
  if (emp.error) errors.push(`部分${n}: 従業者の数は0以上の整数で入れてください`);
  else if (emp.blank) errors.push(`部分${n}: 従業者の数を入れてください（いなければ0）`);
  const areas = [];
  let seats = 0;
  const benches = [];
  const area = (key, label, value) => {
    const p = parseCenti(value);
    if (p.error) { errors.push(`部分${n}: ${label}は小数第2位までの数で入れてください`); return; }
    if (p.value === 0) return;
    const unit = UNITS[key];
    areas.push({ key, label, centi: p.value, unit, trunc: Math.floor(p.value / unit), exact: p.value * (DEN / unit) });
  };
  if (use.method === "seats") {
    const fs = parseCount(part.fixedSeats);
    if (fs.error) errors.push(`部分${n}: 固定式のいす席の数は0以上の整数で入れてください`);
    else seats = fs.value;
    const b = parseBenches(part.benches);
    if (b.error) errors.push(`部分${n}: 長いす席の正面幅は「1.8, 2.4」のように m で区切って入れてください（0より大きい数・${MAX_BENCHES}脚まで）`);
    else for (const w of b.value) benches.push({ centi: w, persons: Math.floor(w / UNITS.bench) });
    area("seatArea", "客席のうち固定式のいす席以外の部分の床面積", part.seatArea);
  } else if (use.method === "shop") {
    area("eatArea", "飲食・休憩に使う部分の床面積", part.eatArea);
    area("salesArea", "売場など、そのほかの客が使う部分の床面積", part.salesArea);
  } else {
    area("visitorArea", "主に従業者以外の人が使う部分の床面積", part.visitorArea);
  }
  if (errors.length) return { errors };
  const benchPersons = benches.reduce((a, x) => a + x.persons, 0);
  const whole = emp.value + seats + benchPersons;
  const trunc = whole + areas.reduce((a, x) => a + x.trunc, 0);
  const exact = whole * DEN + areas.reduce((a, x) => a + x.exact, 0);
  return { n, use: part.use, kou: use.kou, label: use.label, group: use.group, employees: emp.value, seats, benches, benchPersons, areas, trunc, exact, errors: [] };
}

// 1/1200 人単位の数を「35.83」のように小数第2位で（切り捨て）
export const fmtExact = (e) => {
  const hundredths = Math.floor((e * 100) / DEN);
  return fmtCenti(hundredths);
};

export function calculate(input) {
  const errors = [];
  const used = (input.parts ?? []).slice(0, MAX_PARTS).map((p, i) => ({ p, i })).filter(({ p }) => p && USES[p.use]);
  const fa = parseCenti(input.floorArea);
  if (fa.error) errors.push("延べ面積は小数第2位までの数で入れてください");
  if (!used.length) errors.push("用途を1つ以上選んでください");
  const parts = [];
  for (const { p, i } of used) {
    const r = calcPart(p, i);
    if (r.errors.length) errors.push(...r.errors);
    else parts.push(r);
  }
  if (errors.length) return { ok: false, errors };

  const scope = input.scope === "part" ? "part" : "all";
  const divided = Boolean(input.divided);
  const floorArea = fa.blank || fa.value === 0 ? null : fa.value;
  if (input.has6ro) return { ok: true, outOfScope: true, parts, scope, divided, floorArea };

  const anyTokutei = parts.some((x) => x.group === "tokutei");
  // 建物の区分: 入れた部分に（三）項・（四）項があれば 30人・300㎡ の側で確定。
  // 全部の部分が（十五）項なら、全体を入れた場合は 50人・500㎡、一部だけなら（ほかの部分の用途しだいで）未確定
  const group = anyTokutei ? "tokutei" : scope === "all" ? "hitokutei" : null;
  const persons = group ? GROUPS[group].persons : GROUPS.hitokutei.persons; // 一部だけ・未確定なら最大の 50 で「確実に要る」を判定
  const trunc = parts.reduce((a, x) => a + x.trunc, 0);
  const exact = parts.reduce((a, x) => a + x.exact, 0);

  let verdict;
  if (trunc >= persons) verdict = "required";
  else if (exact >= persons * DEN) verdict = "boundary";
  else verdict = scope === "all" ? "not_required" : "undetermined";
  const nearMiss = verdict === "not_required" && persons - trunc === 1;

  // 甲種か乙種か（施行令 第3条第1項第2号・第3項、施行規則 第2条の2の2）
  let building = null; // "kou"（甲種防火対象物）/ "otsu"（乙種防火対象物）/ "depends"（300㎡以上500㎡未満で、ほかの用途しだい）
  if (floorArea !== null) {
    if (group) building = floorArea < GROUPS[group].area * 100 ? "otsu" : "kou";
    else if (floorArea < GROUPS.tokutei.area * 100) building = "otsu";
    else if (floorArea >= GROUPS.hitokutei.area * 100) building = "kou";
    else building = "depends";
  }
  const partQualif = parts.map((x) => {
    const limit = GROUPS[x.group].partPersons;
    if (!divided) return { n: x.n, qual: building === "otsu" ? "otsu" : building === "kou" ? "kou" : null, limit };
    if (building === "otsu") return { n: x.n, qual: "otsu", limit };
    if (building === null) return { n: x.n, qual: null, limit };
    // 甲種防火対象物（または未確定）で権原が分かれている: 部分の収容人員で乙種でよいかを見る
    if (x.exact < limit * DEN) return { n: x.n, qual: "otsu_part", limit };
    if (x.trunc < limit) return { n: x.n, qual: "boundary", limit };
    return { n: x.n, qual: building === "depends" ? "kou_if" : "kou", limit };
  });

  return {
    ok: true, outOfScope: false, parts, scope, divided, floorArea, group, persons,
    trunc, exact, verdict, nearMiss, building, partQualif,
  };
}
