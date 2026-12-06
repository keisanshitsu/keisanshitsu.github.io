// 個人タクシーの申請資格（年齢・運転経歴・法令遵守）の判定 — 関東運輸局・近畿運輸局の審査基準 Ⅰ．（人口が概ね30万人以上の都市を含む営業区域）
//
// 根拠（2026-12-06 に運輸局の公示の PDF で逐語確認）:
//   関東運輸局 公示「個人タクシー事業の許可及び譲渡譲受認可申請事案の審査基準について」（平成13年12月27日・最終改正 令和8年2月17日）
//     https://wwwtb.mlit.go.jp/kanto/content/000107995.pdf
//     Ⅰ．２．「申請日現在で６５歳未満であること。」
//     Ⅰ．３．(１) 有効な第二種運転免許（普通免許、中型免許又は大型免許に限る。）(２) 別表２の年齢区分に応じた要件すべてに適合
//     別表２ Ａ．35歳未満「１．申請する営業区域において、申請日以前継続して10年以上同一のタクシー又はハイヤー事業者に
//       運転者として雇用されていること。２．申請日以前10年間無事故無違反であること。」
//     別表２ Ｂ．35歳以上40歳未満「１．申請日以前、申請する営業区域において自動車の運転を専ら職業とした期間（…）が10年以上で
//       あること。この場合、一般旅客自動車運送事業用自動車以外の自動車の運転を職業とした期間は50％に換算する。
//       ２．１．の運転経歴のうちタクシー・ハイヤーの運転を職業としていた期間が５年以上であること。
//       ３．申請する営業区域においてタクシー・ハイヤーの運転を職業としていた期間が申請日以前継続して３年以上であること。
//       ４．申請日以前10年間無事故無違反である者については、40歳以上65歳未満の要件によることができるものとする。」
//     別表２ Ｃ．40歳以上65歳未満「１．申請日以前25年間のうち、自動車の運転を専ら職業とした期間（…）が10年以上であること。
//       この場合、一般旅客自動車運送事業用自動車以外の自動車の運転を職業とした期間は50％に換算する。
//       ２．申請する営業区域において、申請日以前３年以内に２年以上タクシー・ハイヤーの運転を職業としていた者であること。」
//     別表２（適用）１）自動車は普通自動車・小型自動車（四輪以上）と軽自動車（民間患者輸送事業の用に供するものに限る）
//       ２）Ｂ．３．とＣ．２．は、当初タクシー・ハイヤーの運転者として雇用され、引き続き運行管理者又は整備管理者に選任された場合を含む
//     Ⅰ．４．(１) 申請日以前５年間及び申請日以降に処分（①〜⑦）を受けていないこと。過去の処分は申請日の５年前において処分期間が終了
//     Ⅰ．４．(２) 申請日以前３年間及び申請日以降に、道路交通法の違反がなく、運転免許の効力の停止を受けていないこと。ただし、申請日の
//       １年前以前において、点数が１点付されることとなる違反があった場合、又は点数が付されない違反があった場合のいずれか１回に限っては、
//       違反がないものとみなす。
//   関東運輸局 公示「…細部取扱いについて」（平成14年1月31日）Ⅰ．３． https://wwwtb.mlit.go.jp/kanto/content/000284962.pdf
//     「「申請日以前継続して３年以上あること」の判断については、申請日以前３年間における雇用先の変更に伴う離職期間の合計が
//      ３０日以内である場合に限って、雇用が継続しているものとみなす。」（別表２ Ｂ．３．の取扱い）
//   近畿運輸局 公示「個人タクシー事業の許可、譲渡譲受認可及び相続認可等申請に関する審査基準について」
//     （平成14年1月18日 近運旅二公示第3号・最終改正 令和8年2月20日 近運自二公示第37号）
//     https://wwwtb.mlit.go.jp/kinki/content/kotaku-shinsa190801.pdf
//     Ⅰ．２．「申請日現在の年齢が６５歳未満であること。」
//     Ⅰ．３．（１）３５歳未満 ①「申請する営業区域において、申請日を含み申請日前継続して１０年以上同一のタクシー又はハイヤー事業者に
//       運転者として雇用されていること。」②「申請日を含み申請日前１０年間無事故無違反であること。」
//     Ⅰ．３．（２）３５歳以上６５歳未満 ①「申請日を含み申請日前２５年間のうち、自動車〔…〕の運転を専ら職業とした期間（…）が
//       １０年以上であること。この場合、一般旅客自動車運送事業用自動車以外の自動車の運転を職業とした期間は５０％に換算する。」
//       ②「申請する営業区域において、申請日を含み申請日前３年以内に２年以上タクシー・ハイヤーの運転を職業としていた者であること。
//       なお、当初、タクシー又はハイヤー運転者として雇用され、引き続き支局へ選任届を提出した運行管理者又は整備管理者として
//       選任された場合を含む。」
//     Ⅰ．４．（１）（２）関東と同旨（(1) は「申請日を含み申請日前５年間及び申請の処分日までに」）
//   ※近畿には関東の細部取扱い Ⅰ．３．（離職30日）に当たる定めが無い（細部取扱 近運自二第1190号 令和8年2月20日 を確認）。
//     近畿の（２）②は「３年以内に２年以上」で、継続を求めていない。
//
// 期間の数え方（審査基準に書かれていないので、設計時に選んだ。誤差の向き＝「まだ満たさない」側）:
//   - 期間は日で数え、初日も最終日も数える（勤務の開始日から終了日まで）。
//   - 「N年以上」は N×365.25日 の切り上げと比べる（10年＝3,653日・5年＝1,827日・3年＝1,096日・2年＝731日）。
//     暦の10年ちょうど（うるう日2回）は3,652日で、1日足りないと出ることがある。その向きの誤りだけを許す。
//   - 「申請日以前N年間（以内）」の窓は、申請日のN年前の日の翌日から申請日まで（暦）。
//     2月29日の申請日だけ、窓の始まりがずれる。違反が「無い」ことを見る窓は長く（2月28日の翌日から）、
//     期間が「足りる」ことを見る窓は短く（3月1日の翌日から）とる。
//   - 期間が重なった日は1回だけ数える。50%換算の期間が100%の期間と重なった日は100%で数える。
//   - 年齢は誕生日の前日に1つ上がる（年齢計算ニ関スル法律・民法 第143条）。65歳に達する日（誕生日の前日）からは申請できない。
//   - 35歳未満の「同一の事業者に継続して」は、申請日を含む1つの勤務の行の開始日から数える（休職をはさむときは行を分けてもらい、
//     その後ろの行から数える）。

export const BUREAUS = {
  kanto: {
    label: "関東運輸局（東京・神奈川・埼玉・千葉・茨城・栃木・群馬・山梨）",
    short: "関東",
    fundsNew: { equipment: 800000, operating: 800000 },
    fundsTransfer: { equipment: 800000, operating: 800000 },
  },
  kinki: {
    label: "近畿運輸局（大阪・京都・兵庫・奈良・滋賀・和歌山）",
    short: "近畿",
    fundsNew: { equipment: 700000, operating: 700000 },
    fundsTransfer: { equipment: 500000, operating: 700000 },
  },
};

// 運転経歴の種類
//   rate: 運転を専ら職業とした期間（Ｂ．１．・Ｃ．１．／近畿（２）①）に数える率。2 = 100%、1 = 50%、0 = 数えない（半日単位の整数で持つ）
//   taxi: タクシー・ハイヤーの運転（Ｂ．２．）
//   taxiRecent: Ｂ．３．・Ｃ．２．／近畿（２）②に数える（運行管理者・整備管理者を含む）
//   a1: 35歳未満の「同一のタクシー又はハイヤー事業者に運転者として雇用」に数える
export const KINDS = {
  taxi: { label: "タクシー・ハイヤーの運転者（個人タクシー・代務運転者を含む）", rate: 2, taxi: true, taxiRecent: true, a1: true },
  manager: { label: "タクシー・ハイヤーの運行管理者・整備管理者（運転者として雇われ、引き続き選任）", rate: 0, taxi: false, taxiRecent: true, a1: false },
  bus: { label: "バスの運転者（路線・観光・高速などのバス会社）", rate: 2, taxi: false, taxiRecent: false, a1: false },
  other: { label: "トラック・社用車・送迎などの運転手（4輪以上・50%で数える）", rate: 1, taxi: false, taxiRecent: false, a1: false },
};

export const VIOLATION_TYPES = {
  v0: { label: "違反（点数が付かないもの）", points: 0, suspension: false },
  v1: { label: "違反（1点）", points: 1, suspension: false },
  v2: { label: "違反（2点以上）", points: 2, suspension: false },
  stop: { label: "運転免許の停止（免停）", points: null, suspension: true },
};

export const MAX_ROWS = 8;
export const MAX_VIOLATIONS = 4;
export const AGE_LIMIT = 65;
export const LIFT_GAP_DAYS = 30; // 関東 細部取扱い Ⅰ．３．

// N年を日に（N×365.25 の切り上げ）
export function yearsToDays(n) {
  return Math.ceil(n * 365.25);
}
export const NEED = {
  y10: yearsToDays(10), // 3653
  y5: yearsToDays(5), // 1827
  y3: yearsToDays(3), // 1096
  y2: yearsToDays(2), // 731
};

// ── 日付（UTC の通日で持つ） ─────────────────────────
const DAY = 86400000;
export function isValidDate(s) {
  if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}
export function toDn(s) {
  const [y, m, d] = s.split("-").map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / DAY);
}
export function fromDn(n) {
  const dt = new Date(n * DAY);
  const p = (v) => String(v).padStart(2, "0");
  return `${dt.getUTCFullYear()}-${p(dt.getUTCMonth() + 1)}-${p(dt.getUTCDate())}`;
}
// n年後（前）の同じ月日。2月29日が無い年は mode="next" なら3月1日、"prev" なら2月28日
export function addYears(dn, n, mode = "next") {
  const dt = new Date(dn * DAY);
  const y = dt.getUTCFullYear() + n, m = dt.getUTCMonth(), d = dt.getUTCDate();
  let t = Date.UTC(y, m, d);
  if (new Date(t).getUTCMonth() !== m) t = mode === "next" ? Date.UTC(y, m + 1, 1) : Date.UTC(y, m + 1, 0);
  return Math.round(t / DAY);
}
// 満n歳に達する日（誕生日の前日）。2月29日生まれは、平年は2月28日
export function reachDate(birthDn, n) {
  return addYears(birthDn, n, "next") - 1;
}
export function ageOn(birthDn, dn) {
  let a = new Date(dn * DAY).getUTCFullYear() - new Date(birthDn * DAY).getUTCFullYear() + 1;
  while (a > 0 && reachDate(birthDn, a) > dn) a--;
  return a;
}
// 申請日以前N年間の窓の始まり。違反が無いことを見る窓は長く（prev）、期間が足りることを見る窓は短く（next）
export const windowStartLong = (dn, n) => addYears(dn, -n, "prev") + 1;
export const windowStartShort = (dn, n) => addYears(dn, -n, "next") + 1;

// ── 区間（両端を含む [a, b] の通日） ─────────────────────────
export function union(list) {
  const s = list.filter(([a, b]) => a <= b).map(([a, b]) => [a, b]).sort((x, y) => x[0] - y[0]);
  const out = [];
  for (const iv of s) {
    const last = out[out.length - 1];
    if (last && iv[0] <= last[1] + 1) last[1] = Math.max(last[1], iv[1]);
    else out.push(iv);
  }
  return out;
}
export const totalLen = (u) => u.reduce((s, [a, b]) => s + (b - a + 1), 0);
export function intersectLen(u1, u2) {
  let i = 0, j = 0, s = 0;
  while (i < u1.length && j < u2.length) {
    const a = Math.max(u1[i][0], u2[j][0]), b = Math.min(u1[i][1], u2[j][1]);
    if (a <= b) s += b - a + 1;
    if (u1[i][1] < u2[j][1]) i++; else j++;
  }
  return s;
}
const covers = (u, dn) => u.some(([a, b]) => a <= dn && dn <= b);

// 行を [lo, hi] の窓に切る。終了日が空の行（今も続けている）は申請日まで続くものとする
function clip(rows, D, lo, pred) {
  return rows
    .filter(pred)
    .map((r) => [Math.max(r.s, lo), Math.min(r.e === null ? D : r.e, D)])
    .filter(([a, b]) => a <= b);
}

// 運転を専ら職業とした期間（半日単位の整数）。重なった日は高い率で1回
export function drivingHalfDays(rows, D, lo, inAreaOnly) {
  const area = (r) => !inAreaOnly || r.inArea;
  const full = union(clip(rows, D, lo, (r) => KINDS[r.kind].rate === 2 && area(r)));
  const half = union(clip(rows, D, lo, (r) => KINDS[r.kind].rate === 1 && area(r)));
  const halfOnly = totalLen(half) - intersectLen(half, full);
  return { half2: 2 * totalLen(full) + halfOnly, fullDays: totalLen(full), halfDays: halfOnly };
}
export function taxiDays(rows, D, lo, recent) {
  return totalLen(union(clip(rows, D, lo, (r) => r.inArea && (recent ? KINDS[r.kind].taxiRecent : KINDS[r.kind].taxi))));
}
// 35歳未満: 申請日を含む「タクシー・ハイヤーの運転者・申請する営業区域」の行の、開始日からの日数（いちばん長いもの）
export function sameEmployerDays(rows, D) {
  let best = 0;
  for (const r of rows) {
    if (!KINDS[r.kind].a1 || !r.inArea) continue;
    if (r.s > D || (r.e !== null && r.e < D)) continue;
    best = Math.max(best, D - r.s + 1);
  }
  return best;
}
// 関東 Ｂ．３．: 申請日以前の 1,096日（3年）の窓が、申請日と窓の始まりで勤務中で、離れていた日の合計が30日以内か
export function kantoContinuous3(rows, D) {
  const lo = D - NEED.y3 + 1;
  const u = union(clip(rows, D, lo, (r) => r.inArea && KINDS[r.kind].taxiRecent));
  const gap = NEED.y3 - totalLen(u);
  return { ok: covers(u, D) && covers(u, lo) && gap <= LIFT_GAP_DAYS, gap, coversNow: covers(u, D), coversStart: covers(u, lo), from: lo };
}

// ── 法令遵守 ─────────────────────────
// 10年間無事故無違反（最後の事故・違反の日が、窓の始まりより前）
export function noAccident10(lastEventDn, D) {
  return lastEventDn === null || lastEventDn < windowStartLong(D, 10);
}
// Ⅰ．４．(１) 処分期間の終わりが申請日の5年前以前
export function shobunOk(shobunEndDn, D) {
  return shobunEndDn === null || shobunEndDn <= addYears(D, -5, "prev");
}
// Ⅰ．４．(２) 3年間（と申請日以降）の違反・免停。1年前以前の1点以下の違反1回だけはみなし
export function violations3(vs, D) {
  const lo = windowStartLong(D, 3);
  const inWin = vs.filter((v) => v.d >= lo);
  if (inWin.length === 0) return { ok: true, count: 0, forgiven: false };
  if (inWin.length === 1) {
    const v = inWin[0], t = VIOLATION_TYPES[v.type];
    if (!t.suspension && t.points <= 1 && v.d <= addYears(D, -1, "prev")) return { ok: true, count: 1, forgiven: true };
  }
  return { ok: false, count: inWin.length, forgiven: false };
}

// ── 申請日 D での判定 ─────────────────────────
export function evaluateAt(x, D) {
  const age = ageOn(x.birth, D);
  const ageOk = age < AGE_LIMIT;
  const lastEvent = Math.max(x.lastAccident ?? -Infinity, ...x.violations.map((v) => v.d));
  const lastEventDn = Number.isFinite(lastEvent) ? lastEvent : null;
  const accident10 = noAccident10(lastEventDn, D);

  const items = {};
  const a1 = sameEmployerDays(x.rows, D);
  items.a1 = { ok: a1 >= NEED.y10, value: a1, need: NEED.y10 };
  items.a2 = { ok: accident10, lastEvent: lastEventDn };

  const lo25 = windowStartShort(D, 25);
  const c1 = drivingHalfDays(x.rows, D, lo25, false);
  items.c1 = { ok: c1.half2 >= 2 * NEED.y10, value2: c1.half2, need: NEED.y10, fullDays: c1.fullDays, halfDays: c1.halfDays, from: lo25 };
  const lo3 = windowStartShort(D, 3);
  const c2 = taxiDays(x.rows, D, lo3, true);
  items.c2 = { ok: c2 >= NEED.y2, value: c2, need: NEED.y2, from: lo3 };

  let bracket, historyOk, route = null;
  if (x.bureau === "kanto") {
    if (age < 35) {
      bracket = "u35";
      historyOk = items.a1.ok && items.a2.ok;
    } else if (age < 40) {
      bracket = "35to40";
      const b1 = drivingHalfDays(x.rows, D, -Infinity, true);
      items.b1 = { ok: b1.half2 >= 2 * NEED.y10, value2: b1.half2, need: NEED.y10, fullDays: b1.fullDays, halfDays: b1.halfDays };
      const b2 = taxiDays(x.rows, D, -Infinity, false);
      items.b2 = { ok: b2 >= NEED.y5, value: b2, need: NEED.y5 };
      const b3 = kantoContinuous3(x.rows, D);
      items.b3 = { ...b3, need: NEED.y3 };
      const okB = items.b1.ok && items.b2.ok && items.b3.ok;
      const okB4 = items.a2.ok && items.c1.ok && items.c2.ok;
      historyOk = okB || okB4;
      route = okB ? "B" : okB4 ? "B4" : null;
    } else {
      bracket = "40plus";
      historyOk = items.c1.ok && items.c2.ok;
    }
  } else {
    if (age < 35) {
      bracket = "u35";
      historyOk = items.a1.ok && items.a2.ok;
    } else {
      bracket = "35plus";
      historyOk = items.c1.ok && items.c2.ok;
    }
  }

  const sh = shobunOk(x.shobunEnd, D);
  const v3 = violations3(x.violations, D);
  const complianceOk = sh && v3.ok;

  return { D, age, ageOk, bracket, route, items, historyOk, shobunOk: sh, v3, complianceOk, ok: ageOk && historyOk && complianceOk };
}

// ── 入力の検証と、最短でいつ満たすか ─────────────────────────
export function calculate(input) {
  const errors = [];
  const bureau = BUREAUS[input.bureau] ? input.bureau : null;
  if (!bureau) errors.push("申請する運輸局を選んでください。");
  if (!isValidDate(input.birth)) errors.push("生年月日を正しい日付で入れてください。");
  if (!isValidDate(input.applyDate)) errors.push("申請する日を正しい日付で入れてください。");
  if (errors.length) return { ok: false, errors };
  const birth = toDn(input.birth), D = toDn(input.applyDate);
  if (input.birth < "1900-01-01") return { ok: false, errors: ["生年月日が古すぎます。"] };
  if (D <= birth) return { ok: false, errors: ["申請する日は生年月日より後にしてください。"] };
  if (input.applyDate > "2100-12-31") return { ok: false, errors: ["申請する日が範囲の外です。"] };
  const license = input.license === "yes";

  const rows = [];
  (input.rows || []).slice(0, MAX_ROWS).forEach((r, i) => {
    const blank = !r || (!r.start && !r.end);
    if (blank) return;
    const n = i + 1;
    if (!KINDS[r.kind]) { errors.push(`経歴${n}の種類を選んでください。`); return; }
    if (!isValidDate(r.start)) { errors.push(`経歴${n}の始めた日を正しい日付で入れてください。`); return; }
    if (r.end && !isValidDate(r.end)) { errors.push(`経歴${n}の辞めた日を正しい日付で入れてください（今も続けているなら空けてください）。`); return; }
    if (r.end && r.end < r.start) { errors.push(`経歴${n}の辞めた日が始めた日より前です。`); return; }
    if (toDn(r.start) < birth) { errors.push(`経歴${n}の始めた日が生年月日より前です。`); return; }
    rows.push({ kind: r.kind, inArea: r.area !== "other", s: toDn(r.start), e: r.end ? toDn(r.end) : null });
  });

  let lastAccident = null;
  if (input.lastAccident) {
    if (!isValidDate(input.lastAccident)) errors.push("最後の事故・違反の日を正しい日付で入れてください（無ければ空けてください）。");
    else lastAccident = toDn(input.lastAccident);
  }
  let shobunEnd = null;
  if (input.shobunEnd) {
    if (!isValidDate(input.shobunEnd)) errors.push("処分の期間が終わった日を正しい日付で入れてください（無ければ空けてください）。");
    else shobunEnd = toDn(input.shobunEnd);
  }
  const violations = [];
  (input.violations || []).slice(0, MAX_VIOLATIONS).forEach((v, i) => {
    if (!v || !v.date) return;
    if (!isValidDate(v.date)) { errors.push(`違反・免停${i + 1}の日を正しい日付で入れてください。`); return; }
    if (!VIOLATION_TYPES[v.type]) { errors.push(`違反・免停${i + 1}の種類を選んでください。`); return; }
    violations.push({ d: toDn(v.date), type: v.type });
  });
  if (errors.length) return { ok: false, errors };

  const x = { bureau, birth, rows, lastAccident, shobunEnd, violations };
  const now = evaluateAt(x, D);
  const reach65 = reachDate(birth, AGE_LIMIT);
  const lastDay = reach65 - 1; // 65歳に達する日（誕生日の前日）の前日まで

  // 今の経歴（終了日が空の行）が続くとして、申請する日から1日ずつ進めて最初に満たす日
  let earliest = null;
  if (now.ok) earliest = now;
  else {
    for (let d = D + 1; d <= lastDay; d++) {
      const r = evaluateAt(x, d);
      if (r.ok) { earliest = r; break; }
    }
  }

  return {
    ok: true,
    bureau,
    license,
    applyDate: input.applyDate,
    birth: input.birth,
    reach65: fromDn(reach65),
    lastDay: fromDn(lastDay),
    ongoing: rows.some((r) => r.e === null),
    rowsCount: rows.length,
    now,
    eligibleNow: now.ok && license,
    earliest: earliest ? { date: fromDn(earliest.D), bracket: earliest.bracket, route: earliest.route, age: earliest.age } : null,
  };
}
