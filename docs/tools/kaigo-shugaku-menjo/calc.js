// 介護福祉士修学資金等の返還免除までの日数
//
// 根拠（どちらも e-Gov の外の通知。福井県社会福祉協議会が掲載している最終改正の版を pypdf で読んだ）:
//   「介護福祉士修学資金等の貸付けについて」平成30年2月1日 厚生労働省発社援0201第2号 厚生労働事務次官通知
//     （最終改正 令和3年5月7日 厚生労働省発社援0507第3号）別紙 実施要綱 第12（当然免除）・第15（裁量免除）
//   「介護福祉士修学資金等貸付制度の運営について」平成30年2月1日 社援発0201第3号 社会・援護局長通知
//     （最終改正 令和3年5月7日 社援発0507第1号）11（5）・11（7）・13
//
// 局長通知 11（7）:
//   「…返還免除対象期間、…「３年」、…「２年」の計算については、次の①から③までに掲げる方法を標準として
//    都道府県等が定めることとする。① ５年 在職期間が通算1,825日以上であり、かつ、業務に従事した期間が900日以上
//    ② ３年 在職期間が通算1,095日以上であり、かつ、業務に従事した期間が540日以上、
//    ③ ２年 在職期間が通算730日以上であり、かつ、業務に従事した期間が360日以上、…同時に２以上の市町村等において
//    業務に従事した期間は１の期間として計算し、通算しないものとすること。」
//
// 都道府県の運用（2026-12-12 に原文で確認）:
//   岩手県社協 貸付要領 第18条「…勤務期間の算定は、次の各号に掲げる要件を標準として、一日単位で行う。」（令和6年1月15日改正）
//   大阪府社協 令和7年度募集要領「５年間とは、在職期間（休職期間は除く）が通算 1,825 日以上であり、かつ、業務に従事した
//     日数が 900 日以上を指します。」「転職等により、複数の施設・事業所に従事した場合は、引き続き従事しているものとみなし、
//     業務期間として通算します。」
//   千葉県 介護福祉士等修学資金Ｑ＆Ａ「原則、就業していない期間がある場合は返還対象となります。」
//   埼玉県社協 令和7年度手引き・千葉県社協 運営要領（令和8年3月27日改正）も 1,825日・900日 をそのまま使う。
//
// 倒す向き（このツールが誤るなら「まだ届いていない」側に誤る）:
//   - 起算日: 実施要綱 第12 の1（1）・3（1）は「登録日と…従事した日のいずれか遅い日の属する月以降」。
//     月の初日には遡らず、遅いほうの日そのものから数える（数える日が少ない側）。
//   - 在職期間は入職日と退職日の両方を含めて数える（4/1〜翌3/31 が365日）。入職日を数えない県なら届く日は1日後になる
//     ことを画面に出す。
//   - 業務に従事した日数を週の勤務日数から推定するときは切り捨て。見込みの日は切り上げ。
//   - 勤務先の間に空白があれば、合計が届いていても「引き続き」が切れうると出す（千葉県の Q&A）。免除を約束しない。
//   - 休職（やむを得ない事由）の日数は在職期間から引く（実施要綱 第12 の1（1）「返還免除対象期間には算入しない」）。

export const THRESHOLDS = Object.freeze({
  5: Object.freeze({ inOffice: 1825, worked: 900 }),
  3: Object.freeze({ inOffice: 1095, worked: 540 }),
  2: Object.freeze({ inOffice: 730, worked: 360 }),
});

// startRule: "registration" = 登録日と従事した日の遅い日（第12 の1・3）／ "employment" = 就労した日（第12 の4・5）
export const TYPES = Object.freeze({
  kaigo5: Object.freeze({ years: 5, startRule: "registration", label: "介護福祉士修学資金・社会福祉士修学資金（5年）" }),
  kaigo3: Object.freeze({ years: 3, startRule: "registration", label: "介護福祉士修学資金・社会福祉士修学資金（過疎地域で従事・中高年離職者＝3年）" }),
  jitsumu: Object.freeze({ years: 2, startRule: "registration", label: "介護福祉士実務者研修受講資金（2年）" }),
  saishushoku: Object.freeze({ years: 2, startRule: "employment", label: "離職した介護人材の再就職準備金（2年）" }),
  shogai: Object.freeze({ years: 2, startRule: "employment", label: "障害福祉分野就職支援金（2年）" }),
});

export const MAX_JOBS = 4;
const DAY_MS = 86400000;
const MIN_YEAR = 1990;
const MAX_YEAR = 2100;

// "YYYY-MM-DD" → 通し日数（1970-01-01 = 0）。不正なら null
export function parseDate(s) {
  const t = String(s ?? "").trim();
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(t);
  if (!m) return null;
  const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
  if (y < MIN_YEAR || y > MAX_YEAR || mo < 1 || mo > 12 || d < 1) return null;
  const ms = Date.UTC(y, mo - 1, d);
  const back = new Date(ms);
  if (back.getUTCFullYear() !== y || back.getUTCMonth() !== mo - 1 || back.getUTCDate() !== d) return null;
  return ms / DAY_MS;
}

export function fmtDate(n) {
  const d = new Date(n * DAY_MS);
  return `${d.getUTCFullYear()}年${d.getUTCMonth() + 1}月${d.getUTCDate()}日`;
}

export function isoDate(n) {
  return new Date(n * DAY_MS).toISOString().slice(0, 10);
}

// 両端を含む日数
export function daysInclusive(from, to) {
  return to < from ? 0 : to - from + 1;
}

// 空欄は null、不正は NaN
export function parseCount(s, max) {
  const t = String(s ?? "").trim();
  if (t === "") return null;
  if (!/^\d+$/.test(t)) return NaN;
  const v = Number(t);
  return v > max ? NaN : v;
}

export function parseWeekly(s) {
  const t = String(s ?? "").trim();
  if (t === "") return null;
  if (!/^\d+(\.\d)?$/.test(t)) return NaN;
  const v = Number(t);
  return v > 7 ? NaN : v;
}

// 週の勤務日数からの推定（切り捨て）
export function estimateWorked(days, weekly) {
  return Math.floor((days * weekly) / 7 + 1e-9);
}

// あと need 日分を週 weekly 日のペースで勤務するのに要る暦日（切り上げ）。届かなければ null
export function daysToWork(need, weekly) {
  if (need <= 0) return 0;
  if (!(weekly > 0)) return null;
  return Math.ceil((need * 7) / weekly - 1e-9);
}

// 在職期間に対して勤務した日の割合の下限を週あたりに直した値（900÷1,825×7 など）
export function minWeeklyRatio(years) {
  const t = THRESHOLDS[years];
  return (t.worked / t.inOffice) * 7;
}

export function calculate(input) {
  const errors = [];
  const type = TYPES[input?.type];
  if (!type) return { ok: false, errors: ["貸付の種類を選んでください。"] };
  const need = THRESHOLDS[type.years];

  const asOf = parseDate(input.asOf);
  if (asOf === null) errors.push("基準日を正しく入れてください（例: 2026-12-12）。");

  let reg = null;
  if (type.startRule === "registration") {
    reg = parseDate(input.registration);
    if (reg === null) errors.push("介護福祉士（社会福祉士）の登録日を入れてください。");
  }

  const jobs = [];
  (input.jobs ?? []).slice(0, MAX_JOBS).forEach((j, i) => {
    const blank = ["start", "end", "leave", "worked", "weekly"].every((k) => String(j?.[k] ?? "").trim() === "");
    if (blank) return;
    const n = i + 1;
    const start = parseDate(j.start);
    const endRaw = String(j.end ?? "").trim();
    const end = endRaw === "" ? null : parseDate(endRaw);
    const leave = parseCount(j.leave, 36500);
    const worked = parseCount(j.worked, 36500);
    const weekly = parseWeekly(j.weekly);
    if (start === null) { errors.push(`勤務先${n}の入職日を正しく入れてください。`); return; }
    if (endRaw !== "" && end === null) { errors.push(`勤務先${n}の退職日を正しく入れてください（在職中なら空欄）。`); return; }
    if (end !== null && end < start) { errors.push(`勤務先${n}の退職日が入職日より前です。`); return; }
    if (asOf !== null && start > asOf) { errors.push(`勤務先${n}の入職日が基準日より後です。基準日を変えてください。`); return; }
    if (Number.isNaN(leave)) { errors.push(`勤務先${n}の休職した日数は0以上の整数で入れてください。`); return; }
    if (Number.isNaN(worked)) { errors.push(`勤務先${n}の勤務した日数は0以上の整数で入れてください。`); return; }
    if (Number.isNaN(weekly)) { errors.push(`勤務先${n}の週の勤務日数は0〜7（0.5刻み）で入れてください。`); return; }
    if (worked === null && weekly === null) { errors.push(`勤務先${n}の「実際に勤務した日数」か「週の勤務日数」のどちらかを入れてください。`); return; }
    jobs.push({ n, start, end, ongoing: end === null, leave: leave ?? 0, workedInput: worked, weekly });
  });
  if (!jobs.length && !errors.length) errors.push("勤務先を1つ以上入れてください。");
  if (errors.length) return { ok: false, errors };

  jobs.sort((a, b) => a.start - b.start);
  for (let i = 0; i < jobs.length; i++) {
    const j = jobs[i];
    if (j.ongoing && i !== jobs.length - 1) return { ok: false, errors: [`在職中（退職日が空欄）にできるのは、いちばん新しい勤務先だけです（勤務先${j.n}）。`] };
    if (i > 0) {
      const prev = jobs[i - 1];
      if (j.start <= prev.end) return { ok: false, errors: [`勤務先${prev.n}と勤務先${j.n}の期間が重なっています。掛け持ちの期間は1つの期間として数え、通算しません（局長通知 11（7））。主な勤務先だけを、重ならないように入れてください。`] };
    }
  }

  const firstStart = jobs[0].start;
  const kisan = type.startRule === "registration" ? Math.max(reg, firstStart) : firstStart;
  const kisanByRegistration = type.startRule === "registration" && reg > firstStart;

  let inOffice = 0, worked = 0, anyEstimated = false;
  const rows = [];
  for (const j of jobs) {
    const to = j.ongoing ? asOf : Math.min(j.end, asOf);
    const from = Math.max(j.start, kisan);
    const cal = daysInclusive(from, to);
    if (j.leave > cal) return { ok: false, errors: [`勤務先${j.n}の休職した日数（${j.leave}日）が、起算日以降の在職の日数（${cal}日）を超えています。`] };
    const net = cal - j.leave;
    let w, estimated = false;
    if (j.workedInput !== null) {
      if (j.workedInput > net) return { ok: false, errors: [`勤務先${j.n}の勤務した日数（${j.workedInput}日）が、起算日以降の在職の日数から休職を引いた日数（${net}日）を超えています。`] };
      w = j.workedInput;
    } else {
      w = estimateWorked(net, j.weekly);
      estimated = true;
      anyEstimated = true;
    }
    inOffice += net;
    worked += w;
    rows.push({ n: j.n, start: j.start, end: j.end, ongoing: j.ongoing, from, to, calendar: cal, leave: j.leave, inOffice: net, worked: w, estimated, weekly: j.weekly, beforeKisan: daysInclusive(j.start, Math.min(to, kisan - 1)) });
  }

  const gaps = [];
  for (let i = 1; i < jobs.length; i++) {
    const g = jobs[i].start - jobs[i - 1].end - 1;
    if (g > 0) gaps.push({ after: jobs[i - 1].n, before: jobs[i].n, days: g, from: jobs[i - 1].end + 1, to: jobs[i].start - 1 });
  }

  const remainIn = Math.max(0, need.inOffice - inOffice);
  const remainWork = Math.max(0, need.worked - worked);
  const reached = remainIn === 0 && remainWork === 0;

  const last = jobs[jobs.length - 1];
  let projection = null;
  if (!reached) {
    if (!last.ongoing) {
      projection = { possible: false, reason: "ended" };
    } else {
      // 基準日が起算日より前（登録がまだ先）なら、数え始めは起算日から
      const base = Math.max(asOf, kisan - 1);
      const kIn = remainIn;
      // 今の勤務先の従事が推定なら、在職の日数を伸ばしたときの推定（切り捨て）が届く日を直接求める。
      // 「いまの推定＋この先の推定」と2回に分けて切り捨てると、基準日を進めて計算し直した結果より1日遅れる
      const lastRow = rows[rows.length - 1];
      const kWork = lastRow.estimated
        ? (() => {
            const total = daysToWork(need.worked - (worked - lastRow.worked), last.weekly ?? 0);
            return total === null ? null : Math.max(0, total - lastRow.inOffice);
          })()
        : daysToWork(remainWork, last.weekly ?? 0);
      if (kWork === null) {
        projection = { possible: false, reason: "no_weekly", inDate: base + kIn };
      } else {
        const k = Math.max(kIn, kWork);
        projection = { possible: true, inDate: base + kIn, workDate: base + kWork, date: base + k, binding: kWork > kIn ? "worked" : "inOffice" };
      }
    }
  }

  return {
    ok: true,
    type: input.type,
    years: type.years,
    need,
    asOf,
    registration: reg,
    kisan,
    kisanByRegistration,
    startRule: type.startRule,
    jobs: rows,
    gaps,
    inOffice,
    worked,
    anyEstimated,
    remainIn,
    remainWork,
    reached,
    projection,
    ongoing: last.ongoing,
    ratio: minWeeklyRatio(type.years),
  };
}
