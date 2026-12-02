// 訪問介護のサービス提供責任者の必要数
// （指定居宅サービス等の事業の人員、設備及び運営に関する基準 第5条第2項・第3項・第5項）
//
// 条文（e-Gov 法令API v2 で逐語確認・2026-12-01。現行 411M50000100037_20250401_506M60000100164・CurrentEnforced。
//   law_revisions の先頭が現行で、未施行の版は無い）:
//   第5条第2項「指定訪問介護事業者は、指定訪問介護事業所ごとに、常勤の訪問介護員等のうち、利用者（当該指定訪問介護事業者が…
//     第一号訪問事業（…旧法第八条の二第二項に規定する介護予防訪問介護に相当するものとして市町村が定めるものに限る。）に係る…
//     指定事業者…の指定を併せて受け、かつ、指定訪問介護の事業と当該第一号訪問事業とが同一の事業所において一体的に運営されて
//     いる場合にあっては、当該事業所における指定訪問介護又は当該第一号訪問事業の利用者。以下この条において同じ。）の数が
//     四十又はその端数を増すごとに一人以上の者をサービス提供責任者としなければならない。この場合において、当該サービス提供
//     責任者の員数については、利用者の数に応じて常勤換算方法によることができる。」
//   第3項「前項の利用者の数は、前三月の平均値とする。ただし、新規に指定を受ける場合は、推定数による。」
//   第5項「第二項の規定にかかわらず、常勤のサービス提供責任者を三人以上配置し、かつ、サービス提供責任者の業務に主として
//     従事する者を一人以上配置している指定訪問介護事業所において、サービス提供責任者が行う業務が効率的に行われている場合に
//     あっては、当該指定訪問介護事業所に置くべきサービス提供責任者の員数は、利用者の数が五十又はその端数を増すごとに
//     一人以上とすることができる。」
//
// 取扱い（厚労省 老企第25号 第三の一の1(2)。平成27年改正の新旧対照表 0000080875.pdf P7〜P9・P166 の改正後の欄で逐語確認）:
//   ①ロ「前３月の平均値は、暦月ごとの実利用者の数を合算し、３で除して得た数とする。」
//   ①ハ「…通院等乗降介助に該当するもののみを利用した者の当該月における利用者の数については、0.1人として計算すること。」
//   ② 「…サービス提供責任者として配置することができる非常勤職員については、当該事業所における勤務時間が、当該事業所において
//     定められている常勤の訪問介護員等が勤務すべき時間数（32時間を下回る場合は32時間を基本とする。）の２分の１以上に
//     達している者でなければならない。
//     イ 利用者の数が40人を超える事業所については、常勤換算方法とすることができる。この場合において、配置すべきサービス
//       提供責任者の員数は、利用者の数を40で除して得られた数（小数第１位に切り上げた数）以上とする。
//     ロ …ａ 利用者の数が40人超200人以下の事業所 常勤換算方法としない場合に必要となるサービス提供責任者の員数から１を
//       減じて得られる数以上 ｂ 利用者の数が200人超の事業所 常勤換算方法としない場合に必要となるサービス提供責任者の員数に
//       ２を乗じて３で除して得られた数（一の位に切り上げた数）以上」（具体例が別表一）
//   ③（新設）「この場合において、常勤換算方法を採用する事業所で必要となるサービス提供責任者については、②の規定に関わらず、
//     別表二に示すサービス提供責任者数を配置するものとする。」（50人ごとの特例。別表二は650人まで）
//   50人ごとで常勤換算する場合の員数（÷50 を小数点第1位に切り上げ）は通知の本文に式が無く、厚労省の標準様式1（001232294.pdf）
//     の欄「平均利用者数 ÷ 40（※）＝ 必要配置人数（小数点第1位に切り上げ）」「（※）以下の要件を全て満たす場合、利用者の数が
//     50人またはその端数を増すごとに１人以上で可」からとる
//   常勤換算方法（第二の2(1)(2)）: 勤務延時間数÷常勤の従業者が勤務すべき時間数（32時間を下回る場合は32時間を基本）。
//     従業者1人につき勤務延時間数に算入できるのは常勤の従業者が勤務すべき勤務時間数まで
//
// 誤差の向き:
//   - 利用者の数は 0.1人単位の整数（各月の 要介護者×10＋相当サービスの利用者×10＋通院等乗降介助のみ×1 の3か月の和）で持ち、
//     平均は分数 num/den のまま比べる（52.333… を丸めない）。「40人超」「200人超」も分数で比べる
//   - 40（50）又はその端数を増すごとの員数は整数の切り上げ、常勤換算の員数は 0.1人単位の切り上げ
//   - 非常勤のサ責は、週の勤務時間が基準の時間の2分の1に満たなければ数に入れない（合格に倒さない）
//   - 50人ごとの特例は3つの要件がそろい、配置した常勤のサ責が3人以上のときだけ使う。外れれば40人ごとで出す
//   - 50人ごとで650人を超えるときは別表二の範囲外として、常勤換算の判定をしない（40人ごとの式を当てはめない）

export const PER = 40; // 第5条第2項「四十又はその端数を増すごとに一人以上」
export const PER_RELAXED = 50; // 第5条第5項「五十又はその端数を増すごとに一人以上」
export const RELAXED_MIN_FULLTIME = 3; // 第5条第5項「常勤のサービス提供責任者を三人以上配置し」
export const TSUIN_TENTHS = 1; // 通知①ハ「0.1人として計算すること」（0.1人＝1）
export const MONTHS = 3; // 第3項「前三月の平均値」
export const LARGE = 200; // 通知②ロ「40人超200人以下」「200人超」
export const MIN_BASE_HOURS = 32; // 通知②・第二の2(1)「32時間を下回る場合は32時間を基本とする」
export const PRIMARY_LIMIT_HOURS = 30; // 通知③イ「１月あたり30時間以内」（主として従事する者）

// 別表二（第5項の適用を受ける事業所）: [利用者の数の上限, 置かなければならない常勤のサ責数, 常勤換算する事業所で必要な常勤のサ責数]
export const TABLE2 = [
  [50, 3, 3], [100, 3, 3], [150, 3, 3], [200, 4, 3], [250, 5, 4], [300, 6, 4], [350, 7, 5],
  [400, 8, 6], [450, 9, 6], [500, 10, 7], [550, 11, 8], [600, 12, 8], [650, 13, 9],
];

const MAX_USERS = 3000;
const MAX_PART = 6;

const ceilDiv = (a, b) => Math.floor((a + b - 1) / b); // a ≥ 0, b > 0 の整数

// 非負の整数。空欄は undefined、不正は null
export function parseCount(v) {
  if (v === undefined || v === null || String(v).trim() === "") return undefined;
  const s = String(v).trim();
  if (!/^\d+$/.test(s)) return null;
  const n = Number(s);
  return n > MAX_USERS ? null : n;
}

// 0.1人単位の数（推定数）→ 10倍の整数。空欄は undefined、不正は null
export function parseTenths(v) {
  if (v === undefined || v === null || String(v).trim() === "") return undefined;
  const s = String(v).trim();
  const m = /^(\d+)(?:\.(\d))?$/.exec(s);
  if (!m) return null;
  const t = Number(m[1]) * 10 + Number(m[2] ?? 0);
  return t > MAX_USERS * 10 ? null : t;
}

// 時間（小数可・1分単位）→ 分。空欄は undefined、不正は null
export function parseHours(v) {
  if (v === undefined || v === null || String(v).trim() === "") return undefined;
  const s = String(v).trim();
  if (!/^\d+(\.\d+)?$/.test(s)) return null;
  const x = Number(s) * 60;
  const r = Math.round(x);
  if (Math.abs(x - r) > 1e-9) return null;
  return r;
}

// 利用者の数 n = num/den を超えるか（n > x）
export const over = (num, den, x) => num > den * x;

// 常勤換算方法としない場合の員数: 「per 又はその端数を増すごとに一人以上」。0人でも1人（別表一・二の「40人以下 1」）
export function perCount(num, den, per) {
  return Math.max(1, ceilDiv(num, den * per));
}

// 常勤換算方法による員数（0.1人単位の切り上げ）→ 10倍の整数
export function fteTenths(num, den, per) {
  return ceilDiv(num * 10, den * per);
}

// 40人ごとで常勤換算する事業所の常勤のサ責数（通知②ロ）。40人以下は常勤換算できないので null
export function fulltimeFor40(num, den) {
  if (!over(num, den, PER)) return null;
  const k = perCount(num, den, PER);
  return over(num, den, LARGE) ? ceilDiv(2 * k, 3) : k - 1;
}

// 別表二の行。650人を超えれば null
export function table2Row(num, den) {
  for (const row of TABLE2) if (num <= den * row[0]) return row;
  return null;
}

// 0.1人単位（10倍）→ "1.4"
export const fmtTenths = (t) => `${Math.floor(t / 10)}.${t % 10}`;

// 分数の人数 → "52.33…" / "52.4"（小数第2位まで切り捨て。割り切れなければ … を付ける）
export function fmtUsers(num, den) {
  const h = Math.floor((num * 100) / den);
  const exact = (num * 100) % den === 0;
  let s = `${Math.floor(h / 100)}.${String(h % 100).padStart(2, "0")}`;
  if (exact) s = s.replace(/0$/, "").replace(/\.0$/, "");
  return exact ? s : `${s}…`;
}

export function calculate(input) {
  const errors = [];
  const mode = input.mode === "new" ? "new" : "avg";
  let num, den;
  const months = [];

  if (mode === "new") {
    const e = parseTenths(input.estimate);
    if (e === undefined) errors.push("新規指定の推定数（利用者の数）を入力してください。");
    else if (e === null) errors.push("推定数は0以上の数（小数第1位まで）で入力してください。");
    else { num = e; den = 10; }
  } else {
    const rows = input.months ?? [];
    let sum = 0;
    for (let i = 0; i < MONTHS; i++) {
      const r = rows[i] ?? {};
      const care = parseCount(r.care), yobo = parseCount(r.yobo), tsuin = parseCount(r.tsuin);
      if (care === undefined) { errors.push(`${i + 1}か月目の要介護者の利用者の数を入力してください（いなければ 0）。`); break; }
      if ([care, yobo, tsuin].includes(null)) { errors.push(`${i + 1}か月目の人数は0以上の整数で入力してください。`); break; }
      const tenths = care * 10 + (yobo ?? 0) * 10 + (tsuin ?? 0) * TSUIN_TENTHS;
      months.push({ care, yobo: yobo ?? 0, tsuin: tsuin ?? 0, tenths });
      sum += tenths;
    }
    if (!errors.length) { num = sum; den = MONTHS * 10; }
  }

  const reqs = input.relaxed ?? {};
  const relaxedChecked = !!(reqs.fulltime3 && reqs.primary && reqs.efficient);

  // 配置（任意）
  const ft = parseCount(input.fulltime);
  const baseIn = parseHours(input.baseHours);
  const parts = (input.partHours ?? []).slice(0, MAX_PART).map(parseHours);
  const staffGiven = ft !== undefined || parts.some((p) => p !== undefined);
  if (ft === null) errors.push("常勤のサービス提供責任者の人数は0以上の整数で入力してください。");
  if (parts.includes(null)) errors.push("非常勤のサービス提供責任者の勤務時間は、週あたりの時間（例: 20、22.5）で入力してください。");
  if (staffGiven && parts.some((p) => p !== undefined)) {
    if (baseIn === undefined) errors.push("非常勤の人がいるときは、常勤の訪問介護員等が週に勤務すべき時間数（例: 40）を入力してください。");
    else if (baseIn === null || baseIn === 0) errors.push("常勤の訪問介護員等が週に勤務すべき時間数は、0より大きい時間で入力してください。");
  }
  if (errors.length) return { ok: false, errors };

  const users = { num, den, text: fmtUsers(num, den), over40: over(num, den, PER), over200: over(num, den, LARGE) };

  // 40人ごと（第5条第2項・通知②）
  const k40 = perCount(num, den, PER);
  const r40 = {
    per: PER,
    persons: k40,
    fteAllowed: users.over40,
    fteTenths: users.over40 ? fteTenths(num, den, PER) : null,
    fulltimeWithFte: fulltimeFor40(num, den),
  };

  // 50人ごと（第5条第5項・通知③・別表二）
  const k50 = perCount(num, den, PER_RELAXED);
  const row = table2Row(num, den);
  const r50 = {
    per: PER_RELAXED,
    persons: Math.max(RELAXED_MIN_FULLTIME, k50),
    rawPersons: k50,
    fteTenths: row ? fteTenths(num, den, PER_RELAXED) : null,
    fulltimeWithFte: row ? row[2] : null,
    inTable: !!row,
  };

  // 50人ごとを使うか
  let relaxed = relaxedChecked;
  let relaxedDropped = null;
  // 配置を入れて常勤の欄だけ空欄なら常勤0人として扱う（下の配置の判定と同じ）
  if (relaxedChecked && staffGiven && (ft ?? 0) < RELAXED_MIN_FULLTIME) {
    relaxed = false;
    relaxedDropped = `常勤のサービス提供責任者が${ft ?? 0}人で3人未満なので、50人ごとの特例（第5条第5項）は使えません。40人ごとで判定しました。`;
  }
  const use = relaxed ? r50 : r40;

  // 配置の判定
  let staff = null;
  if (staffGiven) {
    const fulltime = ft ?? 0;
    const baseHoursMin = baseIn ?? MIN_BASE_HOURS * 60;
    const base = Math.max(baseHoursMin, MIN_BASE_HOURS * 60); // 32時間を下回る場合は32時間
    const partList = parts.filter((p) => p !== undefined).map((p) => {
      if (p >= base) return { minutes: p, status: "fulltime" }; // 常勤に当たる
      if (p * 2 < base) return { minutes: p, status: "short" }; // 2分の1に満たない
      return { minutes: p, status: "ok" };
    });
    const eligible = partList.filter((p) => p.status === "ok");
    const partSum = eligible.reduce((s, p) => s + p.minutes, 0);
    // 常勤換算（10倍・切り捨て）: (常勤×base＋Σ非常勤) ÷ base
    const totalTenthsFloor = Math.floor(((fulltime * base + partSum) * 10) / base);
    const hasFulltimeMisfiled = partList.some((p) => p.status === "fulltime");

    let verdict, need;
    if (relaxed) {
      if (!r50.inTable) {
        // 650人超: 常勤だけで足りるかだけを見る
        verdict = fulltime >= r50.persons ? "ok" : "out_of_table";
        need = { fulltime: r50.persons, fteTenths: null };
      } else {
        const ok = fulltime >= r50.fulltimeWithFte && (fulltime * base + partSum) * 10 >= r50.fteTenths * base;
        verdict = ok ? "ok" : "short";
        need = { fulltime: r50.fulltimeWithFte, fteTenths: r50.fteTenths };
      }
    } else if (!r40.fteAllowed) {
      verdict = fulltime >= 1 ? "ok" : "short";
      need = { fulltime: 1, fteTenths: null };
    } else {
      const ok = fulltime >= r40.fulltimeWithFte && (fulltime * base + partSum) * 10 >= r40.fteTenths * base;
      verdict = ok ? "ok" : "short";
      need = { fulltime: r40.fulltimeWithFte, fteTenths: r40.fteTenths };
    }
    staff = {
      fulltime, base, baseIsFloor: baseHoursMin < MIN_BASE_HOURS * 60, parts: partList, partSum,
      totalTenthsFloor, verdict, need, hasFulltimeMisfiled,
      partsUnused: (!relaxed && !r40.fteAllowed) || (relaxed && !r50.inTable) ? eligible.length : 0,
    };
  }

  return { ok: true, mode, months, users, r40, r50, relaxed, relaxedChecked, relaxedDropped, use, staff };
}
