// 訪問介護のサービス提供責任者の必要数のテスト
// verify.mjs から毎回実行される。境界値を必ず含めること。
//
// 守らなければならないこと:
//   (1) 省令・通知由来の定数（40・50・常勤3人・0.1人・3か月・200人・32時間・30時間）
//   (2) 前3月の平均: 暦月ごとの実利用者の数を合算して3で除す。通院等乗降介助のみは0.1人。丸めない
//   (3) 40人ごと: 別表一の16行（両列）を、各行の上限ちょうどと下限を0.1人超えたところで再現する
//   (4) 50人ごと: 別表二の13行（両列）を同じく再現する。650人超は範囲外
//   (5) 常勤換算の員数は 0.1人単位の切り上げ（東京都の例 → 1.4人）。40人以下は常勤換算できない
//   (6) 境（40人／40.03人・200人／200.03人・50人の特例の3要件と常勤3人）
//   (7) 非常勤のサ責: 基準の時間（32時間未満なら32時間）の2分の1以上だけ数える。常勤に当たる人は数えない
//   (8) 配置の判定（ちょうどは足りる・0.1人不足）
//   (9) 入力の検証
//   (10) 本文の条文・通知の引用が calc.js の定数と食い違わないこと

import { readFileSync } from "node:fs";
import {
  PER,
  PER_RELAXED,
  RELAXED_MIN_FULLTIME,
  TSUIN_TENTHS,
  MONTHS,
  LARGE,
  MIN_BASE_HOURS,
  PRIMARY_LIMIT_HOURS,
  TABLE2,
  parseCount,
  parseTenths,
  parseHours,
  perCount,
  fteTenths,
  fulltimeFor40,
  table2Row,
  fmtTenths,
  fmtUsers,
  calculate,
} from "./calc.js";

const eq = (name, actual, expected) => ({
  name,
  ok: JSON.stringify(actual) === JSON.stringify(expected),
  expected: JSON.stringify(expected),
  actual: JSON.stringify(actual),
});

// 新規（推定数）で n 人（"52.4" のような文字列）
const est = (n, extra = {}) => calculate({ mode: "new", estimate: String(n), ...extra });
const ALL3 = { fulltime3: true, primary: true, efficient: true };
const avg = (months, extra = {}) => calculate({
  mode: "avg",
  months: months.map(([care, yobo, tsuin]) => ({ care: String(care), yobo: yobo === undefined ? "" : String(yobo), tsuin: tsuin === undefined ? "" : String(tsuin) })),
  ...extra,
});

// 通知 別表一（40人ごと）: [上限, 常勤換算しない場合の員数, 常勤換算する事業所で必要な常勤のサ責数]
const TABLE1 = [
  [40, 1, 1], [80, 2, 1], [120, 3, 2], [160, 4, 3], [200, 5, 4], [240, 6, 4], [280, 7, 5], [320, 8, 6],
  [360, 9, 6], [400, 10, 7], [440, 11, 8], [480, 12, 8], [520, 13, 9], [560, 14, 10], [600, 15, 10], [640, 16, 11],
];

export default function cases() {
  const t = [];

  // ── (1) 定数 ─────────────────────────
  t.push(eq("40又はその端数を増すごとに1人（第5条第2項）", PER, 40));
  t.push(eq("50又はその端数を増すごとに1人（第5条第5項）", PER_RELAXED, 50));
  t.push(eq("50人の特例は常勤のサ責3人以上（第5条第5項）", RELAXED_MIN_FULLTIME, 3));
  t.push(eq("通院等乗降介助のみは0.1人（通知①ハ）", TSUIN_TENTHS, 1));
  t.push(eq("前三月の平均値（第5条第3項）", MONTHS, 3));
  t.push(eq("40人超200人以下／200人超（通知②ロ）", LARGE, 200));
  t.push(eq("32時間を下回る場合は32時間（通知②）", MIN_BASE_HOURS, 32));
  t.push(eq("主として従事する者は1月30時間以内（通知③イ）", PRIMARY_LIMIT_HOURS, 30));
  t.push(eq("別表二は13行（650人まで）", [TABLE2.length, TABLE2[TABLE2.length - 1][0]], [13, 650]));

  // ── (2) 前3月の平均 ─────────────────────────
  // 東京都「サービス提供責任者の配置基準について」の計算例: 要介護者 43 44 44／要支援者等 8 8 9／通院等 0.3 0.4 0.3
  const tokyo = avg([[43, 8, 3], [44, 8, 4], [44, 9, 3]]);
  t.push(eq("東京都の例: 各月 51.3・52.4・53.3（0.1人単位で 513・524・533）", tokyo.months.map((m) => m.tenths), [513, 524, 533]));
  t.push(eq("東京都の例: 3か月の合計は 157.0 人（1570）・平均は 1570/30", [tokyo.users.num, tokyo.users.den], [1570, 30]));
  t.push(eq("東京都の例: 平均は 52.33…人（丸めない）", tokyo.users.text, "52.33…"));
  t.push(eq("東京都の例: 40で除して小数第1位に切り上げ → 1.4人", fmtTenths(tokyo.r40.fteTenths), "1.4"));
  t.push(eq("東京都の例: 常勤換算しない場合は2人・常勤換算なら常勤1人以上", [tokyo.r40.persons, tokyo.r40.fulltimeWithFte], [2, 1]));
  // 資料の「157.10」「52.3666…」でも 1.4人は同じ
  t.push(eq("157.1人 ÷ 3 ÷ 40 でも 1.4人", fmtTenths(fteTenths(1571, 30, 40)), "1.4"));
  t.push(eq("通院等乗降介助のみ10人は1.0人", avg([[0, 0, 10], [0, 0, 10], [0, 0, 10]]).users.text, "1"));
  t.push(eq("要支援（相当サービス）は1人を1人で数える", avg([[30, 10], [30, 10], [30, 10]]).users.text, "40"));
  t.push(eq("相当サービス・通院等の欄は空欄なら0", avg([[41], [41], [41]]).users.text, "41"));
  t.push(eq("平均 40.03…人（1201/30）は40人を超える", avg([[40, 0, 0], [40, 0, 0], [40, 0, 1]]).users.over40, true));
  t.push(eq("平均 40.03…人の員数は2人・常勤換算 1.1人", (() => { const r = avg([[40, 0, 0], [40, 0, 0], [40, 0, 1]]); return [r.r40.persons, fmtTenths(r.r40.fteTenths)]; })(), [2, "1.1"]));
  t.push(eq("推定数は小数第1位まで（52.4 → 524/10）", [est("52.4").users.num, est("52.4").users.den], [524, 10]));

  // ── (3) 別表一の16行（40人ごと）─────────────────────────
  TABLE1.forEach(([u, persons, ft], i) => {
    const top = est(u);
    t.push(eq(`別表一: ${u}人ちょうど → ${persons}人・常勤換算なら常勤${ft}人`,
      [top.r40.persons, top.r40.fteAllowed ? top.r40.fulltimeWithFte : 1], [persons, ft]));
    if (i > 0) {
      const lo = est(`${u - 40}.1`);
      t.push(eq(`別表一: ${u - 40}.1人 → ${persons}人・常勤${ft}人`, [lo.r40.persons, lo.r40.fulltimeWithFte], [persons, ft]));
    }
  });
  t.push(eq("0人でも1人（別表一「40人以下 1」）", est(0).r40.persons, 1));
  t.push(eq("40人以下は常勤換算できない（通知②イ「40人を超える事業所」）", [est(40).r40.fteAllowed, est(40).r40.fteTenths, fulltimeFor40(400, 10)], [false, null, null]));
  t.push(eq("通知②ロの式は641人以上でも続く（680人 → 17人・常勤 ceil(34/3)=12）", [est(680).r40.persons, est(680).r40.fulltimeWithFte], [17, 12]));

  // ── (4) 別表二の13行（50人ごと）─────────────────────────
  TABLE2.forEach(([u, persons, ft], i) => {
    const top = est(u, { relaxed: ALL3 });
    t.push(eq(`別表二: ${u}人ちょうど → 常勤${persons}人・常勤換算なら常勤${ft}人`, [top.r50.persons, top.r50.fulltimeWithFte], [persons, ft]));
    if (i > 0) {
      const lo = est(`${u - 50}.1`, { relaxed: ALL3 });
      t.push(eq(`別表二: ${u - 50}.1人 → 常勤${persons}人・常勤${ft}人`, [lo.r50.persons, lo.r50.fulltimeWithFte], [persons, ft]));
    }
  });
  // 別表二は 40人ごとの②ロと同じ形（常勤3人の下限つき）になっている——表の写し間違いの検出用
  let shapeOk = true;
  for (let tenths = 1; tenths <= 6500; tenths++) {
    const k = perCount(tenths, 10, 50);
    const shape = Math.max(3, tenths <= 2000 ? k - 1 : Math.ceil((2 * k) / 3));
    const row = table2Row(tenths, 10);
    if (row[2] !== shape || row[1] !== Math.max(3, k)) { shapeOk = false; break; }
  }
  t.push(eq("別表二の両列は max(3, 員数) と max(3, 200人以下は員数−1・超は員数×2÷3切り上げ) に0.1人刻みで一致", shapeOk, true));
  t.push(eq("650人ちょうどは別表二の内、650.1人は範囲外", [!!table2Row(6500, 10), table2Row(6501, 10)], [true, null]));
  const big = est("651", { relaxed: ALL3 });
  t.push(eq("651人（50人ごと）: 常勤14人・常勤換算は判定しない", [big.r50.persons, big.r50.inTable, big.r50.fteTenths, big.r50.fulltimeWithFte], [14, false, null, null]));
  t.push(eq("50人ごとの常勤換算の員数: 100人 → 2.0人・301人 → 6.1人", [fmtTenths(est(100, { relaxed: ALL3 }).r50.fteTenths), fmtTenths(est(301, { relaxed: ALL3 }).r50.fteTenths)], ["2.0", "6.1"]));

  // ── (5)(6) 常勤換算の員数と境 ─────────────────────────
  t.push(eq("56人 → 1.4人（割り切れる）", fmtTenths(est(56).r40.fteTenths), "1.4"));
  t.push(eq("58人 → 1.45 → 1.5人（切り上げ）", fmtTenths(est(58).r40.fteTenths), "1.5"));
  t.push(eq("80人 → 2.0人・80.1人 → 2.1人", [fmtTenths(est(80).r40.fteTenths), fmtTenths(est("80.1").r40.fteTenths)], ["2.0", "2.1"]));
  t.push(eq("200人は「40人超200人以下」: 5人・常勤4人", [est(200).r40.persons, est(200).r40.fulltimeWithFte], [5, 4]));
  t.push(eq("200.1人は「200人超」: 6人・常勤 6×2÷3＝4人", [est("200.1").r40.persons, est("200.1").r40.fulltimeWithFte], [6, 4]));
  t.push(eq("3か月平均 200.03…人（6001/30）は200人超", avg([[200, 0, 0], [200, 0, 0], [200, 0, 1]]).users.over200, true));
  t.push(eq("ceilDiv の向き: 39.9人は1人・40.1人は2人", [est("39.9").r40.persons, est("40.1").r40.persons], [1, 2]));

  // 50人の特例を使う条件
  t.push(eq("3要件そろえば50人ごと", est(100, { relaxed: ALL3 }).relaxed, true));
  t.push(eq("要件が1つ欠ければ40人ごと", est(100, { relaxed: { fulltime3: true, primary: true, efficient: false } }).relaxed, false));
  const drop = est(100, { relaxed: ALL3, fulltime: "2" });
  t.push(eq("配置した常勤のサ責が2人なら特例を外して40人ごと（理由を出す）", [drop.relaxed, drop.relaxedChecked, typeof drop.relaxedDropped], [false, true, "string"]));
  t.push(eq("配置した常勤のサ責が3人なら特例を使う", est(100, { relaxed: ALL3, fulltime: "3" }).relaxed, true));
  const dropBlank = est(100, { relaxed: ALL3, baseHours: "40", partHours: ["20"] });
  t.push(eq("非常勤だけ入れて常勤の欄が空欄なら常勤0人として特例を外す", [dropBlank.relaxed, dropBlank.staff.fulltime, typeof dropBlank.relaxedDropped], [false, 0, "string"]));
  t.push(eq("配置を入れなければ特例のチェックどおり50人ごと", [est(100, { relaxed: ALL3 }).relaxed, est(100, { relaxed: ALL3 }).relaxedDropped], [true, null]));

  // ── (7) 非常勤の2分の1と常勤換算 ─────────────────────────
  const tk = (parts, ft = "1", base = "40") => calculate({
    mode: "avg",
    months: [{ care: "43", yobo: "8", tsuin: "3" }, { care: "44", yobo: "8", tsuin: "4" }, { care: "44", yobo: "9", tsuin: "3" }],
    fulltime: ft, baseHours: base, partHours: parts,
  }).staff;
  t.push(eq("東京都の例: 常勤1＋非常勤20時間（週40時間の2分の1）→ 1.5人で足りる", [tk(["20"]).totalTenthsFloor, tk(["20"]).verdict], [15, "ok"]));
  t.push(eq("非常勤19.5時間は2分の1に満たず数えない → 1.0人で不足", [tk(["19.5"]).parts[0].status, tk(["19.5"]).totalTenthsFloor, tk(["19.5"]).verdict], ["short", 10, "short"]));
  t.push(eq("基準の時間が30時間なら32時間で数える（16時間は2分の1ちょうどで数える）", [tk(["16"], "1", "30").base, tk(["16"], "1", "30").parts[0].status, tk(["16"], "1", "30").baseIsFloor], [32 * 60, "ok", true]));
  t.push(eq("基準の時間が30時間でも 15.5時間は数えない", tk(["15.5"], "1", "30").parts[0].status, "short"));
  t.push(eq("基準の時間以上の人は常勤に当たる（非常勤として数えない）", [tk(["40"]).parts[0].status, tk(["40"]).hasFulltimeMisfiled, tk(["40"]).totalTenthsFloor], ["fulltime", true, 10]));
  t.push(eq("常勤0＋非常勤3人（20時間×3）: 常勤換算1.5でも常勤1人以上が要る → 不足", [tk(["20", "20", "20"], "0").totalTenthsFloor, tk(["20", "20", "20"], "0").verdict], [15, "short"]));

  // ── (8) 配置の判定 ─────────────────────────
  const st = (n, ft, parts, extra = {}) => est(n, { fulltime: ft, baseHours: "40", partHours: parts, ...extra }).staff;
  t.push(eq("58人（1.5人）: 常勤1＋20時間 → ちょうど足りる", st(58, "1", ["20"]).verdict, "ok"));
  t.push(eq("60.1人（1.6人）: 常勤1＋20時間（1.5）→ 0.1人不足", st("60.1", "1", ["20"]).verdict, "short"));
  t.push(eq("60.1人（1.6人）: 常勤1＋24時間（1.6）→ ちょうど足りる", st("60.1", "1", ["24"]).verdict, "ok"));
  t.push(eq("40人: 常勤1人で足りる", st(40, "1", []).verdict, "ok"));
  t.push(eq("40人: 常勤0＋非常勤20時間では足りない（40人以下は常勤換算できない）", [st(40, "0", ["20"]).verdict, st(40, "0", ["20"]).partsUnused], ["short", 1]));
  t.push(eq("41人: 常勤2人で足りる（常勤換算しない）", st(41, "2", []).verdict, "ok"));
  t.push(eq("41人: 常勤1＋20時間（1.5）で足りる（1.1人・常勤1人）", st(41, "1", ["20"]).verdict, "ok"));
  t.push(eq("41人: 常勤1人だけでは1.0で不足", st(41, "1", []).verdict, "short"));
  t.push(eq("250人（50人ごと）: 常勤4＋20時間×2（5.0）で足りる", st(250, "4", ["20", "20"], { relaxed: ALL3 }).verdict, "ok"));
  t.push(eq("250人（50人ごと）: 常勤3＋20時間×4（5.0）でも常勤4人に届かず不足", st(250, "3", ["20", "20", "20", "20"], { relaxed: ALL3 }).verdict, "short"));
  t.push(eq("250人（40人ごと）: 7人・常勤5人・6.3人", [est(250).r40.persons, est(250).r40.fulltimeWithFte, fmtTenths(est(250).r40.fteTenths)], [7, 5, "6.3"]));
  t.push(eq("700人（50人ごと・範囲外）: 常勤14人なら足りる・13人＋非常勤は判定しない", [st(700, "14", [], { relaxed: ALL3 }).verdict, st(700, "13", ["20", "20"], { relaxed: ALL3 }).verdict], ["ok", "out_of_table"]));

  // ── (9) 入力の検証 ─────────────────────────
  t.push(eq("月の要介護者が空欄はエラー", avg([[43, 8, 3], ["", 8, 4], [44, 9, 3]]).ok, false));
  t.push(eq("小数の人数はエラー", avg([[43.5, 8, 3], [44, 8, 4], [44, 9, 3]]).ok, false));
  t.push(eq("負の人数はエラー", avg([[-1, 8, 3], [44, 8, 4], [44, 9, 3]]).ok, false));
  t.push(eq("推定数が空欄はエラー", est("").ok, false));
  t.push(eq("推定数の小数第2位はエラー", est("52.35").ok, false));
  t.push(eq("非常勤がいて基準の時間が空欄はエラー", est(50, { fulltime: "1", partHours: ["20"] }).ok, false));
  t.push(eq("非常勤の時間に文字はエラー", est(50, { fulltime: "1", baseHours: "40", partHours: ["二十"] }).ok, false));
  t.push(eq("配置を入れなければ判定しない", est(50).staff, null));
  t.push(eq("parseCount/parseTenths/parseHours の境", [parseCount("0"), parseCount("3001"), parseTenths("0.1"), parseTenths("1."), parseHours("22.5"), parseHours("20.001")], [0, null, 1, null, 1350, null]));
  t.push(eq("fmtUsers: 割り切れる値は余計な0を付けない", [fmtUsers(524, 10), fmtUsers(400, 10), fmtUsers(1570, 30)], ["52.4", "40", "52.33…"]));
  t.push(eq("fmtUsers: 小数第2位までは切り捨て（157.1÷3＝52.366… → 52.36…）", fmtUsers(1571, 30), "52.36…"));
  t.push(eq("配置の常勤換算の表示は小数第2位以下を切り捨て（常勤1＋21時間＝1.525 → 1.5）", tk(["21"]).totalTenthsFloor, 15));

  // ── (10) 本文 ─────────────────────────
  const html = readFileSync(new URL("./index.html", import.meta.url), "utf8");
  for (const s of [
    "の数が四十又はその端数を増すごとに一人以上の者をサービス提供責任者としなければならない。この場合において、当該サービス提供責任者の員数については、利用者の数に応じて常勤換算方法によることができる。",
    "前項の利用者の数は、前三月の平均値とする。ただし、新規に指定を受ける場合は、推定数による。",
    "常勤のサービス提供責任者を三人以上配置し、かつ、サービス提供責任者の業務に主として従事する者を一人以上配置している指定訪問介護事業所において、サービス提供責任者が行う業務が効率的に行われている場合にあっては、当該指定訪問介護事業所に置くべきサービス提供責任者の員数は、利用者の数が五十又はその端数を増すごとに一人以上とすることができる。",
    "前３月の平均値は、暦月ごとの実利用者の数を合算し、３で除して得た数とする。",
    "0.1人として計算すること。",
    "利用者の数を40で除して得られた数（小数第１位に切り上げた数）以上とする。",
    "（32時間を下回る場合は32時間を基本とする。）の２分の１以上に達している者でなければならない。",
    "常勤換算方法としない場合に必要となるサービス提供責任者の員数から１を減じて得られる数以上",
    "常勤換算方法としない場合に必要となるサービス提供責任者の員数に２を乗じて３で除して得られた数（一の位に切り上げた数）以上",
    "１月あたり30時間以内であること。",
  ]) t.push(eq(`本文に条文・通知の逐語「${s.slice(0, 30)}…」がある`, html.includes(s), true));
  // 本文の別表の数字が calc.js の TABLE2 と一致する
  for (const [u, a, b] of TABLE2) {
    const lo = u === 50 ? "50人以下" : `${u - 50}人超${u}人以下`;
    t.push(eq(`本文の別表二「${lo}」が ${a}・${b}`, html.includes(`<td>${lo}</td><td>${a}</td><td>${b}</td>`), true));
  }
  for (const [u, a, b] of TABLE1) {
    const lo = u === 40 ? "40人以下" : `${u - 40}人超${u}人以下`;
    t.push(eq(`本文の別表一「${lo}」が ${a}・${b}`, html.includes(`<td>${lo}</td><td>${a}</td><td>${b}</td>`), true));
  }

  return t;
}
