// キッチンの内装制限の判定（一戸建ての住宅の台所＝火気使用室）
//
// 根拠（2026-12-09 に e-Gov 法令API v2 と国交省の原文で逐語確認）:
//   建築基準法 第35条の2「…建築物の調理室、浴室その他の室でかまど、こんろその他火を使用する設備若しくは器具を
//     設けたものは、政令で定めるものを除き、政令で定める技術的基準に従つて、その壁及び天井（天井のない場合においては、
//     屋根）の室内に面する部分の仕上げを防火上支障がないようにしなければならない。」
//     （現行 2026-11-24 施行の版。未施行の 2027-01-22・2027-05-26・2028-07-30 の3版も第35条の2は同文）
//   建築基準法施行令 第128条の4第4項 制限を受けるのは「階数が二以上の住宅（住宅で事務所、店舗その他これらに類する
//     用途を兼ねるものを含む。…）の用途に供する建築物（特定主要構造部を耐火構造としたものを除く。）の最上階以外の階
//     …に存する調理室…でかまど、こんろ…その他火を使用する設備又は器具を設けたもの（…「内装の制限を受ける調理室等」…）」
//   同 第128条の5第6項「内装の制限を受ける調理室等は、その壁及び天井の室内に面する部分の仕上げを第一項第二号に
//     掲げる仕上げとしなければならない。」第1項第2号 イ 準不燃材料でしたもの ロ イに準ずるものとして国土交通大臣が
//     定める方法により国土交通大臣が定める材料の組合せによつてしたもの
//   同 第128条の4第2項・第3項／第128条の5第4項 階数3以上で延べ500㎡超・階数2で延べ1000㎡超・階数1で延べ3000㎡超は
//     居室も制限を受ける（このツールの範囲外として返す）
//   同 第128条の3の2／第128条の5第5項 窓その他の開口部を有しない居室（床面積50㎡超で開放できる部分が1/50未満など）は
//     その居室も制限を受ける
//   （施行令は現行 2026-11-24 施行の版。未施行の版は無い）
//
//   平成21年国土交通省告示第225号（準不燃材料でした内装の仕上げに準ずる仕上げを定める件）
//     ＝第128条の5第1項第2号ロの「材料の組合せ」。e-Gov に無いので国交省の告示データベースの版
//     https://www.mlit.go.jp/notice/noticedata/pdf/201703/00006430.pdf（平成28年告示第707号の改正まで）を読み、
//     令和2年告示第1593号の新旧対照表 https://www.mlit.go.jp/jutakukentiku/build/content/001381500.pdf で
//     第一の柱書きを差し替えた（第一第一号イ〜ニは「（略）」＝改正なし）。
//     第一 柱書き（改正後）: 令第128条の4第4項の「内装の制限を受ける調理室等」（令第128条の5第1項から第5項までの規定で
//       制限を受ける室と、ホテル、旅館、飲食店等の厨房その他これらに類する室を除く）は、次の各号の室の種類に応じる。
//     第一第一号 こんろ（専ら調理用で、一口の一秒間当たりの発熱量が4.2kW以下）を設けた室
//       （加熱部の中心点を水平に25cm移動した軌跡上の各点を垂直上方に80cm移動した軌跡の範囲内に壁又は天井が含まれる
//        場合は、当該壁又は天井の間柱及び下地を特定不燃材料としたものに限る）
//       イ こんろ垂直距離（加熱部の中心点から天井まで）が235cm以上: 中心点を水平に80cm・垂直上方に235cm移動した軌跡の
//         範囲内（こんろ可燃物燃焼部分）の壁・天井を (1) 間柱・下地が特定不燃材料なら特定不燃材料 (2) それ以外は
//         せっこうボード12.5mm以上／繊維混入ケイ酸カルシウム板又は繊維強化セメント板5.6mm以上を2枚以上／モルタル12mm以上
//       ロ 235cm未満: 中心点を水平に80cm・垂直上方にこんろ垂直距離だけ移動した軌跡の範囲内と、「当該中心点の垂直上方に
//         ある天井部の点を二百三十五センチメートルからこんろ垂直距離を減じた距離だけ移動したときにできる軌跡の範囲内の
//         部分」の壁・天井を、イ(1)又は(2)による
//       ハ イ又はロにかかわらず、水平25cm・垂直上方80cm の範囲内の壁・天井は特定不燃材料
//       ニ イ又はロの部分以外の壁・天井は難燃材料又は木材等（平成12年建設省告示第1439号第1第2号）
//     第二 こんろ可燃物燃焼部分の仕上げの表面に火炎伝搬を著しく助長する溝を設けない／イ(2)・ロの場合は必要に応じて
//       着火を防止する措置
//   技術的助言 国住指第3311号（令和2年12月28日）: 同じ室に告示の適用条件に合わない火気使用設備があれば、
//     室の壁・天井を準不燃材料でした仕上げとすること
//   特定不燃材料＝平成12年建設省告示第1400号の第1号〜第8号・第10号・第12号〜第17号（第9号アルミニウム・第11号ガラスを除く）。
//     令和4年告示第599号で1400号の第14号に「厚さが十ミリメートル以上の壁土」が入り、旧第14号〜第17号は第15号〜第18号に
//     繰り下がった。225号の引用は改正されていないので、文字どおりには壁土が入りグラスウール板（第18号）が外れる（本文で注記。
//     計算には使わない）
//
// 読み方（設計時に選んだ。どれも不燃にする範囲を広く出す側）:
//   (a) ロの天井の範囲は、移動の向きが書かれていないので「天井の点を中心とする半径 235−こんろ垂直距離 の球」と読む
//       （告示の制定案 https://www.mlit.go.jp/common/000014150.pdf は「球の範囲内の部分」と書いていた）。
//       天井面では半径 235−H の円、近くの壁では天井との入隅から下に半円状にかかる。
//       天井面の円だけと読む場合より広い
//   (b) 範囲の境界に壁が接する（距離ちょうど25cm・80cm）も「含まれる」とする
//   (c) 壁の上の幅は cm 単位で外側へ切り上げ（始まりは切り捨て・終わりは切り上げ）、天井の円の半径も切り上げる
//   (d) 天井側から壁にかかる半円は、口ごとの範囲を外接する長方形でまとめて返す
//   (e) 「耐火構造か分からない」は制限を受ける側で判定する
//   誤差の向き: 狭く出すと、木で仕上げた部分が違反になり、やり直しは仕上げを剥がす工事になる。
//   広く出しても不燃の材料が少し増えるだけなので、広い側に倒す。

export const INNER_RADIUS_CM = 25;   // ハ（特定不燃材料・間柱と下地も）
export const INNER_HEIGHT_CM = 80;
export const OUTER_RADIUS_CM = 80;   // イ・ロ（こんろ可燃物燃焼部分）
export const OUTER_HEIGHT_CM = 235;
export const MAX_KW_PER_BURNER = 4.2;
export const MAX_BURNERS = 6;

// 第128条の4第2項・第3項（第128条の5第4項）: 居室も制限を受ける規模か
export function isLargeBuilding(stories, totalAreaM2) {
  if (stories >= 3) return totalAreaM2 > 500;
  if (stories === 2) return totalAreaM2 > 1000;
  return totalAreaM2 > 3000;
}

// 円柱（半径 radius）と、軸から距離 dist の鉛直な平面との交わりの幅。接する（dist === radius）は幅0で交わる
export function chord(center, dist, radius) {
  if (!(dist <= radius)) return null;
  const half = Math.sqrt(radius * radius - dist * dist);
  return { from: center - half, to: center + half, half };
}

// 外側へ cm に丸める（始まりは切り捨て・終わりは切り上げ）
const widen = (iv) => ({ from: Math.floor(iv.from), to: Math.ceil(iv.to) });

function clip(iv, lo, hi) {
  const from = lo === null ? iv.from : Math.max(iv.from, lo);
  const to = hi === null ? iv.to : Math.min(iv.to, hi);
  return to < from ? null : { from, to };
}

export function mergeIntervals(list) {
  const xs = list.filter(Boolean).map((iv) => ({ ...iv })).sort((a, b) => a.from - b.from);
  const out = [];
  for (const iv of xs) {
    const last = out[out.length - 1];
    if (last && iv.from <= last.to) last.to = Math.max(last.to, iv.to);
    else out.push({ from: iv.from, to: iv.to });
  }
  return out;
}

const WALL_LABEL = { back: "奥の壁", left: "左の壁", right: "右の壁" };

// 壁ごと・天井の範囲を出す。座標は cm:
//   x … 左右（左の壁の面＝0。左の壁が無ければ使う人が決めた基準線）
//   y … 奥行き（奥の壁の面＝0。奥の壁が無ければ基準線）。手前に向かって増える
//   高さ … 床から
export function ranges({ walls, burners, burnerHeightCm, ceilingCm }) {
  const H = ceilingCm - burnerHeightCm;           // こんろ垂直距離
  const caseI = H >= OUTER_HEIGHT_CM;             // イ（235cm以上）／ロ（未満）
  const outerTop = caseI ? burnerHeightCm + OUTER_HEIGHT_CM : ceilingCm;
  const R = caseI ? 0 : OUTER_HEIGHT_CM - H;      // ロの天井の点からの距離
  const xLo = walls.left ? 0 : null;
  const xHi = walls.right ? walls.rightX : null;
  const yLo = walls.back ? 0 : null;

  const defs = [];
  if (walls.back) defs.push({ key: "back", along: "x", lo: xLo, hi: xHi, dist: (b) => b.y, center: (b) => b.x });
  if (walls.left) defs.push({ key: "left", along: "y", lo: yLo, hi: null, dist: (b) => b.x, center: (b) => b.y });
  if (walls.right) defs.push({ key: "right", along: "y", lo: yLo, hi: null, dist: (b) => walls.rightX - b.x, center: (b) => b.y });

  const wallResults = defs.map((w) => {
    const inner = [], outer = [], cap = [];
    let capDepth = 0;
    const innerBurners = [];
    burners.forEach((b, i) => {
      const d = w.dist(b), c = w.center(b);
      const ci = chord(c, d, INNER_RADIUS_CM);
      if (ci) { inner.push(clip(widen(ci), w.lo, w.hi)); innerBurners.push(i + 1); }
      const co = chord(c, d, OUTER_RADIUS_CM);
      if (co) outer.push(clip(widen(co), w.lo, w.hi));
      if (!caseI && R > 0) {
        const cc = chord(c, d, R);
        if (cc) { cap.push(clip(widen(cc), w.lo, w.hi)); capDepth = Math.max(capDepth, cc.half); }
      }
    });
    const innerM = mergeIntervals(inner), outerM = mergeIntervals(outer), capM = mergeIntervals(cap);
    return {
      key: w.key,
      label: WALL_LABEL[w.key],
      along: w.along,
      inner: innerM.length ? {
        spans: innerM,
        z: { from: Math.floor(burnerHeightCm), to: Math.ceil(burnerHeightCm + INNER_HEIGHT_CM) },
        burners: innerBurners,
      } : null,
      outer: outerM.length ? {
        spans: outerM,
        z: { from: Math.floor(burnerHeightCm), to: Math.ceil(outerTop) },
      } : null,
      cap: capM.length ? {
        spans: capM,
        z: { from: Math.floor(ceilingCm - capDepth), to: Math.ceil(ceilingCm) },
      } : null,
    };
  });

  let ceiling = null;
  if (!caseI && R > 0) {
    const r = Math.ceil(R);
    const bx = clip({ from: Math.floor(Math.min(...burners.map((b) => b.x)) - r), to: Math.ceil(Math.max(...burners.map((b) => b.x)) + r) }, xLo, xHi);
    const by = clip({ from: Math.floor(Math.min(...burners.map((b) => b.y)) - r), to: Math.ceil(Math.max(...burners.map((b) => b.y)) + r) }, yLo, null);
    ceiling = { radius: r, rawRadius: R, circles: burners.map((b, i) => ({ burner: i + 1, x: b.x, y: b.y, r })), box: { x: bx, y: by } };
  }

  return {
    H,
    caseI,
    outerTop,
    R,
    walls: wallResults,
    ceiling,
    studsRequired: wallResults.some((w) => w.inner),
  };
}

const num = (v) => (v === "" || v === null || v === undefined ? NaN : Number(v));

export function calculate(input) {
  const errors = [];
  const stories = num(input.stories);
  const area = num(input.totalAreaM2);
  const ceilingCm = num(input.ceilingCm);
  const h0 = num(input.burnerHeightCm);
  const onTopFloor = input.onTopFloor === "yes" ? "yes" : "no";
  const fireproof = ["yes", "no", "unknown"].includes(input.fireproof) ? input.fireproof : "unknown";
  const windowless = ["yes", "no", "unknown"].includes(input.windowless) ? input.windowless : "unknown";
  const kw = ["ok", "over", "unknown"].includes(input.kw) ? input.kw : "unknown";
  const equipment = input.equipment === "ih" ? "ih" : "gas";
  const otherFire = input.otherFire === "yes";
  const w = input.walls || {};
  const walls = { back: !!w.back, left: !!w.left, right: !!w.right, rightX: num(w.rightX) };

  if (!Number.isInteger(stories) || stories < 1 || stories > 10) errors.push("階数は1〜10の整数で入れてください。");
  if (!(area > 0) || area > 100000) errors.push("延べ面積は0より大きく100,000㎡以下で入れてください。");
  if (!(ceilingCm >= 100) || ceilingCm > 1000) errors.push("天井の高さは100〜1,000cmで入れてください。");
  if (!(h0 >= 0) || h0 > 300) errors.push("加熱部の中心点の高さは0〜300cmで入れてください。");
  if (walls.right && (!(walls.rightX > 0) || walls.rightX > 2000)) errors.push("右の壁の位置は0より大きく2,000cm以下で入れてください。");

  const rows = Array.isArray(input.burners) ? input.burners : [];
  const burners = [];
  rows.forEach((r, i) => {
    const bx = r?.x, by = r?.y;
    const blankX = bx === "" || bx === null || bx === undefined;
    const blankY = by === "" || by === null || by === undefined;
    if (blankX && blankY) return;
    const x = num(bx), y = num(by);
    if (blankX || blankY || !Number.isFinite(x) || !Number.isFinite(y)) {
      errors.push(`口${i + 1}は、左右の位置と奥からの距離の両方を入れてください。`);
      return;
    }
    if (x < 0 || y < 0 || x > 2000 || y > 2000) { errors.push(`口${i + 1}の位置は0〜2,000cmで入れてください。`); return; }
    if (walls.left && x === 0) { errors.push(`口${i + 1}の中心が左の壁の面の上にあります。`); return; }
    if (walls.back && y === 0) { errors.push(`口${i + 1}の中心が奥の壁の面の上にあります。`); return; }
    if (walls.right && Number.isFinite(walls.rightX) && x >= walls.rightX) { errors.push(`口${i + 1}が右の壁の位置より右にあります。`); return; }
    burners.push({ x, y });
  });
  if (burners.length === 0 && !errors.length) errors.push("こんろの口の位置を1つ以上入れてください。");
  if (burners.length > MAX_BURNERS) errors.push(`こんろの口は${MAX_BURNERS}つまでです。`);

  if (!errors.length && !(ceilingCm - h0 > INNER_HEIGHT_CM))
    errors.push("こんろ垂直距離（天井の高さ − 加熱部の中心点の高さ）が80cm以下です。入力を確かめてください。");

  if (errors.length) return { ok: false, errors };

  // ── 内装制限を受けるか ──
  const top = stories === 1 || onTopFloor === "yes";
  const large = isLargeBuilding(stories, area);
  const kitchenRule = !top && fireproof !== "yes";   // 第128条の4第4項（耐火構造か分からない → 受ける側）
  let verdict;
  if (large) verdict = "out-of-scope";
  else if (windowless === "yes") verdict = "restricted-all";       // 第128条の5第5項 → 告示225号の柱書きで除かれる
  else if (kitchenRule && kw === "over") verdict = "restricted-all"; // こんろの定義に当たらない設備（技術的助言）
  else if (kitchenRule) verdict = "restricted";
  else verdict = "not-restricted";

  const flags = [];
  if (kitchenRule && fireproof === "unknown") flags.push("fireproof-unknown");
  if (verdict === "restricted" && windowless === "unknown") flags.push("windowless-unknown");
  if (verdict === "not-restricted" && windowless === "unknown") flags.push("windowless-unknown-top");
  if (verdict === "restricted" && kw === "unknown") flags.push("kw-unknown");
  if ((verdict === "restricted" || verdict === "restricted-all") && equipment === "ih") flags.push("ih");
  if (verdict === "restricted" && otherFire) flags.push("other-fire");

  const geo = ranges({ walls, burners, burnerHeightCm: h0, ceilingCm });
  if (verdict === "restricted" && geo.studsRequired) flags.push("studs");

  return {
    ok: true,
    verdict,
    reason: large ? "large" : windowless === "yes" ? "windowless" : kitchenRule && kw === "over" ? "kw-over"
      : kitchenRule ? "kitchen-rule" : stories === 1 ? "single-story" : onTopFloor === "yes" ? "top-floor" : "fireproof",
    stories,
    totalAreaM2: area,
    top,
    flags,
    burners,
    ...geo,
  };
}
