// 保育士の幼稚園教諭免許の特例（3年かつ4,320時間）の判定
// （教育職員免許法 附則第18項、教育職員免許法施行規則 附則第7項・第8項・第10項・第26項・第70条）
//
// 条文（e-Gov 法令API v2 で逐語確認・2026-11-30。どちらも law_revisions の先頭が現行で、未施行の版なし）:
//   免許法 附則第18項（現行 324AC0000000147_20260401_507AC0000000068）
//     「児童福祉法…第十八条の十八第一項又は第十八条の二十八第一項の登録を受けている者であつて学士の学位又は
//      短期大学士の学位その他の文部科学省令で定める基礎資格を有するものに対して教育職員検定により幼稚園の教諭の
//      一種免許状又は二種免許状を授与する場合における学力及び実務の検定は、認定こども園法一部改正法の施行の日から
//      起算して十五年を経過するまでの間は、…当該基礎資格を取得した後文部科学省令で定める職員として良好な成績で
//      勤務した旨の実務証明責任者の証明を有することを必要とする最低在職年数及び…最低単位数として文部科学省令で
//      定めるものによるものとする。」（認定こども園法一部改正法＝平成24年法律第66号。附則第13項で定義）
//   施行規則（現行 329M50000080026_20261001_507M60000080028）
//     附則第7項 基礎資格「一 幼稚園教諭の一種免許状 学士の学位を有すること（…）、かつ、…指定保育士養成施設を
//       卒業していること又は…保育士試験…に合格していること。二 幼稚園教諭の二種免許状 …指定保育士養成施設を
//       卒業していること又は…保育士試験…に合格していること。」
//     附則第8項 職員「一 幼稚園…において専ら幼児の保育に従事する職員 二 幼保連携型認定こども園において園児の
//       教育及び保育に従事する職員 三 次に掲げる施設の保育士（…） イ …保育所 ロ …認定を受けたもの及び…公示が
//       されたもの ハ イ及びロに掲げるものに準ずる施設として文部科学大臣が内閣総理大臣と協議して定めるもの」
//     附則第10項の表「一種免許状 三（勤務時間の合計が四千三百二十時間以上の場合に限る。） 八
//       二種免許状 三（勤務時間の合計が四千三百二十時間以上の場合に限る。） 八」
//       備考四「…第二欄に定める最低在職年数に加え、幼保連携型認定こども園において園児の教育及び保育に従事する
//       職員として良好な成績で勤務した旨の実務証明責任者の証明を有する在職年数が二年以上（勤務時間の合計が
//       二千八百八十時間以上の場合に限る。）あるときは、第二号イ及びホに定める科目について、それぞれ一単位を
//       修得したものとみなして、この表を適用する。」
//     附則第26項「…附則第十項の表の第二欄に規定する在職年数の通算に関しては、第七十条の規定を準用する。」
//     第70条「…在職年数には、休職の期間は通算しない。」
//
// 文科省「幼稚園教諭免許状授与の所要資格の特例に関するQ&A」:
//   3-5 勤務時間は実労働時間 / 3-9 複数の施設の通算可 / 3-10 保育士資格を取る前の在職年数は認めない /
//   2-1・2-2 令和12年3月31日まで（申請もその日まで）。「令和9年4月1日より認可保育所で保育士として勤務を開始し、
//   令和12年3月31日まで勤務を続けた者については、本特例により免許状の授与を受けることができます。」/
//   3-1・3-14 対象施設（家庭的保育・居宅訪問型保育は対象外。小規模A型・B型、定員6人以上の事業所内保育は対象）
// こども家庭庁・文科省 通知（令和6年6月19日 こ成基第117号・6文科教第630号）:
//   主幹保育教諭・指導保育教諭は令和9年4月1日から特例（どちらか一方で保育教諭等になれる）の対象外
//
// 誤差の向き（法令にも Q&A にも書かれていない部分は、少なく数える側に倒す）:
//   - 日付は UTC の日番号（整数）、時間は分（整数）で持つ。浮動小数で比べない
//   - 在職年数: 行を基礎資格を取った日で切り、重なりを1回だけにまとめた区間ごとに「開始日から暦で数えた満の月数」
//     （開始日の応当日の前日で1か月。応当日が無い月は末日）を出して合計する。端数の日は年数に入れない
//     （Q&A 2-2 の例 2027-04-01〜2030-03-31 で36か月）。端数の日を30日で1か月として足せば届くときは「境界」
//   - 時間: 合計を入れた行はその値、週あたりを入れた行は floor(週の分×日数÷7)。資格を取る前から始まる行で合計を
//     入れたときは日数の割合で按分（切り捨て）。重なった行の時間は足し、重なりがあることを知らせる
//   - 一種の数え始めは、保育士資格を取った日と学士の学位を得た日の遅いほう（附則第7項第1号の「かつ」）
//   - 6単位: 幼保連携型の保育教諭等の行の満の月数 Mk・時間 Hk と全体の M・H から、幼保連携型の時間が月あたり
//     一様とみなして、2年の側に充てる月数 a が max(24, 2880h÷(Hk÷Mk)) ≦ a ≦ min(Mk, M−36, (H−4320h)÷(Hk÷Mk))
//     に取れるかで判定する（必要条件 M≧60・H≧7200h・Mk≧24・Hk≧2880h だけでは、届かない組み合わせを通す）

export const MIN_MONTHS = 36; // 附則第10項の表「三」（年）
export const MIN_MINUTES = 4320 * 60; // 同「勤務時間の合計が四千三百二十時間以上」
export const YOHO_MONTHS = 24; // 同 備考四「二年以上」
export const YOHO_MINUTES = 2880 * 60; // 同 備考四「二千八百八十時間以上」
export const UNITS = { base: 8, reduced: 6 }; // 同 第三欄「八」・備考四で2単位をみなす
export const DEADLINE = "2030-03-31"; // 平成27年4月1日から15年（Q&A 2-1）
export const CONSULT_BEFORE = "2029-09-30"; // 期限の半年前（Q&A 2-2「申請の半年前を目途に…相談」）
export const KANJI_SHIDO_UNTIL = "2027-03-31"; // 主幹・指導保育教諭の特例は令和8年度末まで（通知）
const MAX_ROWS = 10;
const MAX_WEEKLY_MINUTES = 168 * 60;
const PROJECTION_LIMIT_DAYS = 366 * 20;

// 施設の種類（附則第8項・Q&A 3-1・3-14）
export const FACILITIES = {
  yochien: { label: "幼稚園（専ら幼児の保育に従事する職員）", eligible: true, basis: "附則第8項第1号" },
  yoho: { label: "幼保連携型認定こども園（園児の教育・保育に従事する職員）", eligible: true, basis: "附則第8項第2号" },
  hoikusho: { label: "認可保育所の保育士", eligible: true, basis: "附則第8項第3号イ" },
  nintei: { label: "認定こども園として認定された認可外の保育施設の保育士（地方裁量型など）", eligible: true, basis: "附則第8項第3号ロ" },
  shokibo: { label: "小規模保育事業 A型・B型の保育士", eligible: true, basis: "附則第8項第3号ハ（Q&A 3-14）" },
  jigyosho: { label: "事業所内保育事業（利用定員6人以上）の保育士", eligible: true, basis: "附則第8項第3号ハ（Q&A 3-14）" },
  kouritsu: { label: "国・都道府県・市町村が設置する認可外の保育施設の保育士", eligible: true, basis: "附則第8項第3号ハ（Q&A 3-1(e)）" },
  hekichi: { label: "へき地保育所（離島などで特例保育を行う施設）の保育士", eligible: true, basis: "附則第8項第3号ハ（Q&A 3-13）" },
  heisetsu: { label: "幼稚園併設型認可外保育施設の保育士", eligible: true, basis: "附則第8項第3号ハ（Q&A 3-1(f)）" },
  ninkagai: { label: "認可外保育施設（指導監督基準を満たす旨の証明書あり）の保育士", eligible: true, basis: "附則第8項第3号ハ（Q&A 3-1(g)）" },
  shokibo_c: { label: "小規模保育事業 C型", eligible: false, reason: "対象は小規模保育事業のA型・B型に限られます（Q&A 3-1(c)）" },
  katei: { label: "家庭的保育・居宅訪問型保育", eligible: false, reason: "「家庭的保育・居宅訪問型保育における実務経験は本特例制度の対象とはなりません」（Q&A 3-14）" },
  jigyosho_small: { label: "事業所内保育事業（利用定員5人以下）", eligible: false, reason: "事業所内保育事業は利用定員6人以上に限られます（Q&A 3-1(d)）" },
  ninkagai_no: { label: "証明書の無い認可外保育施設・一時預かりや夜間が中心の施設", eligible: false, reason: "認可外は指導監督基準を満たす旨の証明書の交付を受けた施設に限られ、利用児童の半数以上が一時預かり・22時〜翌7時の利用の施設は除かれます（Q&A 3-1(g)・3-3）" },
  other: { label: "その他（放課後児童クラブ・児童養護施設など）", eligible: false, reason: "附則第8項に挙がっていない施設・職です" },
};

// ── 日付 ─────────────────────────────────────────
export function daysInMonth(y, m) {
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}
export function dayNum(y, m, d) {
  return Math.round(Date.UTC(y, m - 1, d) / 86400000);
}
export function fromDayNum(n) {
  const dt = new Date(n * 86400000);
  return { y: dt.getUTCFullYear(), m: dt.getUTCMonth() + 1, d: dt.getUTCDate() };
}
export function parseDate(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s ?? "").trim());
  if (!m) return null;
  const y = +m[1], mo = +m[2], d = +m[3];
  if (y < 1950 || y > 2100 || mo < 1 || mo > 12 || d < 1 || d > daysInMonth(y, mo)) return null;
  return dayNum(y, mo, d);
}
export function formatDate(n) {
  const { y, m, d } = fromDayNum(n);
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

// 起算日 start から k か月の期間が満了する日（その日を含む）。
// 最後の月の応当日の前日。応当日が無い月はその月の末日。k=0 は start の前日
export function periodEnd(start, k) {
  if (k === 0) return start - 1;
  const s = fromDayNum(start);
  const idx = s.y * 12 + (s.m - 1) + k;
  const y = Math.floor(idx / 12), m = (idx % 12) + 1;
  const last = daysInMonth(y, m);
  return s.d <= last ? dayNum(y, m, s.d) - 1 : dayNum(y, m, last);
}

// start〜end（両端を含む）の満の月数と端数の日数
export function fullMonths(start, end) {
  if (end < start) return { months: 0, days: 0 };
  const s = fromDayNum(start), e = fromDayNum(end);
  let k = (e.y - s.y) * 12 + (e.m - s.m) + 1;
  while (k > 0 && periodEnd(start, k) > end) k--;
  return { months: k, days: end - periodEnd(start, k) };
}

// 区間 [a,b] の配列を重なりなくまとめる（隣り合う日もつなぐ）
export function mergeIntervals(list) {
  const xs = list.filter((x) => x.end >= x.start).map((x) => ({ start: x.start, end: x.end })).sort((p, q) => p.start - q.start);
  const out = [];
  for (const x of xs) {
    const last = out[out.length - 1];
    if (last && x.start <= last.end + 1) last.end = Math.max(last.end, x.end);
    else out.push({ ...x });
  }
  return out;
}

export function tenure(intervals) {
  const segs = mergeIntervals(intervals);
  let months = 0, days = 0, total = 0;
  for (const s of segs) {
    const f = fullMonths(s.start, s.end);
    months += f.months;
    days += f.days;
    total += s.end - s.start + 1;
  }
  return { months, days, totalDays: total, segments: segs.length };
}

// 時間（"12.5" など）を分の整数に。空欄は null、不正は NaN
function toMinutes(v) {
  const s = String(v ?? "").trim();
  if (s === "") return null;
  if (!/^\d+(\.\d+)?$/.test(s)) return NaN;
  return Math.round(Number(s) * 60);
}

// 行ごとの、数え始め basis 以降に数える日数と分（行の終了日まで）
function countRow(r, basis) {
  const start = Math.max(r.start, basis);
  if (start > r.end) return { start, end: r.end, days: 0, minutes: 0, clipped: r.start < basis, prorated: false };
  const days = r.end - start + 1;
  const ownDays = r.end - r.start + 1;
  let minutes, prorated = false;
  if (r.totalMinutes !== null) {
    // 合計を入れた行。資格を取る前から始まる行は日数の割合で按分（切り捨て）
    minutes = start > r.start ? Math.floor((r.totalMinutes * days) / ownDays) : r.totalMinutes;
    prorated = start > r.start;
  } else {
    minutes = Math.floor((r.weeklyMinutes * days) / 7);
  }
  return { start, end: r.end, days, minutes, clipped: start > r.start, prorated };
}

// 勤務中の行を endTo まで延ばす（見込み）。延ばした分は週あたりの時間、無ければこれまでの1日あたりの平均
function extendRow(r, basis, endTo) {
  const base = countRow(r, basis);
  if (endTo === undefined || endTo <= r.end) return base;
  const extStart = Math.max(r.end + 1, basis);
  const extDays = Math.max(0, endTo - extStart + 1);
  if (!extDays) return base;
  const ownDays = r.end - r.start + 1;
  const days = base.days + extDays;
  // 週あたりだけの行は全期間をまとめて1回だけ切り捨てる（基準日までと延ばした分を別々に切り捨てると1日遅れる）
  const minutes = r.totalMinutes === null
    ? Math.floor((r.weeklyMinutes * days) / 7)
    : base.minutes + (r.weeklyMinutes !== null
      ? Math.floor((r.weeklyMinutes * extDays) / 7)
      : Math.floor((r.totalMinutes * extDays) / ownDays));
  return { ...base, start: base.days ? base.start : extStart, end: endTo, days, minutes };
}

// 数え始め basis での評価（ends: 行ごとの終了日の上書き。見込みの計算に使う）
export function evaluate(rows, basis, ends) {
  const counted = rows.map((r, i) => (FACILITIES[r.type].eligible ? extendRow(r, basis, ends ? ends[i] : undefined) : null));
  const all = [], yoho = [];
  let minutes = 0, yohoMinutes = 0, rowDays = 0;
  rows.forEach((r, i) => {
    const c = counted[i];
    if (!c || c.days === 0) return;
    all.push(c);
    minutes += c.minutes;
    rowDays += c.days;
    if (r.type === "yoho" && r.kyoyu) {
      yoho.push(c);
      yohoMinutes += c.minutes;
    }
  });
  const t = tenure(all);
  const tk = tenure(yoho);
  const overlap = rowDays > t.totalDays;

  const monthsOk = t.months >= MIN_MONTHS;
  const monthsBoundary = !monthsOk && t.months * 30 + t.days >= MIN_MONTHS * 30;
  const hoursOk = minutes >= MIN_MINUTES;
  const main = monthsOk && hoursOk ? "met" : monthsBoundary && hoursOk ? "boundary" : "not";

  // 6単位（備考四）
  const M = t.months, H = minutes, Mk = tk.months, Hk = yohoMinutes;
  const necessary = Mk >= YOHO_MONTHS && Hk >= YOHO_MINUTES && M >= MIN_MONTHS + YOHO_MONTHS && H >= MIN_MINUTES + YOHO_MINUTES;
  // a_min = max(24, YOHO_MINUTES·Mk/Hk) ≦ a_max = min(Mk, M−36, (H−MIN_MINUTES)·Mk/Hk) を整数の掛け算で
  const feasible = necessary && Hk > 0 &&
    YOHO_MONTHS * Hk <= (H - MIN_MINUTES) * Mk &&
    YOHO_MINUTES * Mk <= (M - MIN_MONTHS) * Hk;
  const six = feasible ? "met" : necessary ? "allocation" : "not";

  return {
    months: t.months, days: t.days, totalDays: t.totalDays, segments: t.segments,
    minutes, overlap,
    yohoMonths: Mk, yohoDays: tk.days, yohoMinutes: Hk,
    main, monthsOk, monthsBoundary, hoursOk,
    shortMonths: Math.max(0, MIN_MONTHS - t.months),
    shortMinutes: Math.max(0, MIN_MINUTES - minutes),
    six,
    counted,
  };
}

// 勤務中の行を延ばして、要件に届く最初の日を探す（current: 基準日の時点の evaluate の結果）。
// 探さなかった側は undefined、探して PROJECTION_LIMIT_DAYS までに届かなければ null
export function project(rows, basis, asOf, current) {
  const ongoing = rows.map((r, i) => (r.ongoing && FACILITIES[r.type].eligible ? i : -1)).filter((i) => i >= 0);
  if (!ongoing.length) return null;
  if (!ongoing.some((i) => (rows[i].weeklyMinutes ?? 0) > 0 || (rows[i].totalMinutes ?? 0) > 0)) return null;
  const needMain = current.main !== "met";
  // 6単位は、幼保連携型の保育教諭等の行が勤務中か、その2年かつ2,880時間が既にあるときだけ延ばして届きうる
  const yohoOngoing = ongoing.some((i) => rows[i].type === "yoho" && rows[i].kyoyu);
  const needSix = current.six !== "met" &&
    (yohoOngoing || (current.yohoMonths >= YOHO_MONTHS && current.yohoMinutes >= YOHO_MINUTES));
  if (!needMain && !needSix) return null;
  let main = needMain ? null : undefined, six = needSix ? null : undefined;
  for (let d = asOf + 1; d <= asOf + PROJECTION_LIMIT_DAYS; d++) {
    const ends = rows.map((r, i) => (ongoing.includes(i) ? d : undefined));
    const e = evaluate(rows, basis, ends);
    if (main === null && e.main === "met") main = d;
    if (six === null && e.six === "met") six = d;
    if (main !== null && six !== null) break;
  }
  return { main, six };
}

// 画面の入力から
export function calculate(input) {
  const errors = [];
  const asOf = parseDate(input.asOf);
  if (asOf === null) errors.push("基準日を入れてください（例: 2026-11-30）。");
  const hoikushi = parseDate(input.hoikushiDate);
  if (hoikushi === null) errors.push("保育士資格を取った日（保育士証の登録年月日）を入れてください。");
  const degree = ["none", "before", "after"].includes(input.degree) ? input.degree : "none";
  let gakushi = null;
  if (degree === "after") {
    gakushi = parseDate(input.gakushiDate);
    if (gakushi === null) errors.push("学士の学位を得た日（大学の卒業日など）を入れてください。");
  }

  const rows = [];
  const raw = Array.isArray(input.rows) ? input.rows.slice(0, MAX_ROWS) : [];
  raw.forEach((r, i) => {
    const n = i + 1;
    const blank = !String(r.start ?? "").trim() && !String(r.end ?? "").trim() &&
      !String(r.totalHours ?? "").trim() && !String(r.weeklyHours ?? "").trim();
    if (blank) return;
    const type = FACILITIES[r.type] ? r.type : "hoikusho";
    const start = parseDate(r.start);
    if (start === null) { errors.push(`勤務先${n}: 勤務を始めた日を入れてください。`); return; }
    let end;
    if (r.ongoing) {
      if (asOf === null) return;
      end = asOf;
    } else {
      end = parseDate(r.end);
      if (end === null) { errors.push(`勤務先${n}: 勤務を終えた日を入れるか、「今も勤務中」を選んでください。`); return; }
    }
    if (start > end) { errors.push(`勤務先${n}: 始めた日が終えた日（勤務中なら基準日）より後です。`); return; }
    if (asOf !== null && end > asOf) { errors.push(`勤務先${n}: 終えた日が基準日より後です。これからの分は「今も勤務中」で見込みを出します。`); return; }
    const totalMinutes = toMinutes(r.totalHours);
    const weeklyMinutes = toMinutes(r.weeklyHours);
    if (Number.isNaN(totalMinutes) || Number.isNaN(weeklyMinutes)) { errors.push(`勤務先${n}: 時間は数字で入れてください（例: 1440 や 30.5）。`); return; }
    if (totalMinutes === null && weeklyMinutes === null) { errors.push(`勤務先${n}: 実労働時間の合計か、週あたりの実労働時間を入れてください。`); return; }
    const days = end - start + 1;
    if (totalMinutes !== null && totalMinutes > days * 24 * 60) { errors.push(`勤務先${n}: 実労働時間の合計が期間の日数×24時間を超えています。`); return; }
    if (weeklyMinutes !== null && weeklyMinutes > MAX_WEEKLY_MINUTES) { errors.push(`勤務先${n}: 週あたりの時間が168時間を超えています。`); return; }
    rows.push({ n, type, start, end, ongoing: !!r.ongoing, kyoyu: type === "yoho" && !!r.kyoyu, totalMinutes, weeklyMinutes });
  });
  if (!errors.length && !rows.length) errors.push("勤務先を1行以上入れてください。");
  if (errors.length) return { ok: false, errors };

  const licenses = [];
  if (degree === "none") licenses.push({ kind: "二種", basis: hoikushi });
  else if (degree === "before") licenses.push({ kind: "一種・二種", basis: hoikushi });
  else {
    const b1 = Math.max(hoikushi, gakushi);
    if (b1 === hoikushi) licenses.push({ kind: "一種・二種", basis: hoikushi });
    else {
      licenses.push({ kind: "一種", basis: b1 });
      licenses.push({ kind: "二種", basis: hoikushi });
    }
  }
  for (const l of licenses) {
    l.result = evaluate(rows, l.basis);
    l.projection = project(rows, l.basis, asOf, l.result);
  }

  return {
    ok: true,
    asOf, hoikushi, gakushi, degree,
    rows,
    licenses,
    ineligible: rows.filter((r) => !FACILITIES[r.type].eligible).map((r) => ({ n: r.n, label: FACILITIES[r.type].label, reason: FACILITIES[r.type].reason })),
    estimated: rows.some((r) => FACILITIES[r.type].eligible && r.totalMinutes === null),
    deadline: parseDate(DEADLINE),
    consultBefore: parseDate(CONSULT_BEFORE),
    kanjiShidoUntil: parseDate(KANJI_SHIDO_UNTIL),
    afterDeadline: asOf > parseDate(DEADLINE),
  };
}

// 表示用: 月数と端数の日 → 「3年0か月」
export function formatTenure(months, days) {
  const y = Math.floor(months / 12), m = months % 12;
  return `${y}年${m}か月` + (days ? `と${days}日` : "");
}
export function formatHours(minutes) {
  const h = Math.floor(minutes / 60), m = minutes % 60;
  return m ? `${h.toLocaleString("ja-JP")}時間${m}分` : `${h.toLocaleString("ja-JP")}時間`;
}
