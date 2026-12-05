// アスベスト（石綿）の事前調査と報告が要るかの判定（建築物の改修・解体の工事を業者に頼む場合）
//
// 根拠（2026-12-03 に e-Gov 法令API v2 と厚労省・環境省の原文で逐語確認。2026-12-05 に全件を取り直して同文を再確認）:
//   石綿障害予防規則 第3条第1項「事業者は、建築物、工作物又は船舶…の解体又は改修（封じ込め又は囲い込みを含む。）の
//     作業…を行うときは、…あらかじめ、…石綿等の使用の有無を調査しなければならない。」
//   同 第3条第3項第3号「建築物若しくは工作物の新築工事…の着工日…が平成十八年九月一日以降である解体等対象建築物等…
//     当該着工日等を設計図書等の文書で確認する方法」
//   同 第3条第4項「事業者は、事前調査については、前項各号に規定する場合を除き、…厚生労働大臣が定めるものに行わせなければならない。」
//   同 第3条第5項 石綿等の使用の有無が明らかとならなかつたときは分析調査（又は使用されているものとみなす）
//   同 第4条の2第1項「一 建築物の解体工事（当該工事に係る部分の床面積の合計が八十平方メートル以上であるものに限る。）
//     二 建築物の改修工事（当該工事の請負代金の額が百万円以上であるものに限る。）」
//   同 第4条の2第4項 同一の事業者が二以上の契約に分割して請け負う場合は一の契約とみなす
//   （現行 417M60000100021_20260401_508M60000100003。未施行の 2027-04-01 の版も第3条・第4条の2 は同文）
//   大気汚染防止法 第18条の15 元請業者の調査・発注者への書面の交付と説明（第1項）・発注者の費用の負担（第2項）・
//     掲示（第5項）・都道府県知事への報告（第6項）（現行 343AC0000000097_20260701_508AC0000000022・未施行の版なし）
//   大気汚染防止法施行規則 第16条の5第1号ただし書イ「平成十八年九月一日以後に設置の工事に着手した建築物等」・第2号 環境大臣が定める者
//     第16条の11第1項 解体は床面積の合計八十平方メートル以上・改造又は補修は請負代金の合計額が百万円以上
//     （現行 346M50000500001_20260701_508M60001000019・未施行の版なし）
//
// 事前調査の対象とならない作業（厚労省 基発0804第8号 令和2年8月4日・一部改正 基発0329第3号 P7。
//   環境省掲載の講習資料（2022-01-13）は同じ (ア)〜(ウ) を「大防法、石綿則のいずれにおいても」の扱いとして引く）:
//   (ア) 木材・金属・石・ガラス等のみ、畳・電球等を、周囲の材料を損傷させずに手作業や電動ドライバー等で取り外す作業
//   (イ) 釘を打って固定する・刺さっている釘を抜く等の極めて軽微な損傷しか及ぼさない作業
//        （電動工具等で石綿等が使用されている可能性がある壁面等に穴を開ける作業は該当しない）
//   (ウ) 既存の塗装の上に新たに塗装を塗る作業等、現存する材料等の除去は行わず、新たな材料を追加するのみの作業
// 同通知 P14: 解体工事＝壁、柱及び床を同時に撤去する工事。改修工事＝現存する材料に何らかの変更を加える工事で解体工事以外。
//   請負代金の額は材料費も含めた工事全体の請負代金の額で、消費税も含む額。
//
// 誤差の向き（設計時に選んだ）: 調査が「要る」側に倒す。
//   作業の内容が「分からない」は除去・損傷を伴う側で判定し、そうしたことを返す。
//   着工日を書面で確かめられないときは、平成18年9月1日以降と思っていても第3条第3項第3号を使わない。
//   金額は円の整数（税込）、床面積は 0.01㎡ 単位の整数で、「以上」はちょうどを含む。
//   調査の対象とならない作業だけの工事で請負代金が100万円以上のときは「要らない」と言い切らず、確認を促す。

export const DATE_LIMIT = "2006-09-01"; // 平成十八年九月一日
export const REPORT_AREA_M2 = 80;
export const REPORT_PRICE_YEN = 1000000;

export const WORK_LABEL = {
  renovate: "改修・補修（塗装・張り替え・設備の取付・内装・原状回復など）",
  demolish: "解体（建物の壁・柱・床を同時に撤去する）",
};

// 改修の作業の内容（工事全体の中で、今の材料にいちばん手を加える作業を選ぶ）
export const ACTIONS = {
  remove: {
    exempt: false,
    label: "今の材料を削る・はがす・切る・壊す・電動工具で穴をあける（ケレン、塗膜をはがす高圧洗浄、シーリングの打ち替え、張り替え、撤去など）",
  },
  overcoat: {
    exempt: true,
    basis: "（ウ）",
    label: "今の塗装の上に塗り重ねるだけ（洗浄は汚れを落とすだけで、塗膜や仕上塗材をはがさない）",
  },
  detach: {
    exempt: true,
    basis: "（ア）",
    label: "木材・金属・石・ガラスだけでできた物や畳・電球などを、周りを傷つけずに手や電動ドライバーで外すだけ",
  },
  nail: {
    exempt: true,
    basis: "（イ）",
    label: "釘を打つ・抜くだけ（電動工具で壁などに穴をあける作業は含みません）",
  },
  unknown: { exempt: false, unknown: true, label: "分からない" },
};

const isNum = (v) => v !== "" && v !== null && v !== undefined && Number.isFinite(Number(v));

// 0.01㎡ 単位の整数（入力は小数第2位まで）
export function areaC(m2) {
  return Math.round(Number(m2) * 100);
}

// YYYY-MM-DD が実在する日付か
export function isValidDate(s) {
  if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

// 着工日が平成18年9月1日以降か（ISO の文字列は辞書順＝日付順）
export function isOnOrAfterLimit(dateStr) {
  return dateStr >= DATE_LIMIT;
}

export function calculate(input) {
  const errors = [];
  const work = input.work;
  if (!WORK_LABEL[work]) errors.push("工事の種類を選んでください。");

  const action = work === "renovate" ? input.action : null;
  if (work === "renovate" && !ACTIONS[action]) errors.push("作業の内容を選んでください。");

  const doc = input.doc === "yes" ? "yes" : input.doc === "no" ? "no" : null;
  if (!doc) errors.push("着工日を書面で確かめられるかを選んでください。");
  const startDate = doc === "yes" ? String(input.startDate ?? "") : null;
  if (doc === "yes") {
    if (!isValidDate(startDate)) errors.push("工事する部分の新築工事の着工日を正しい日付で入れてください。");
    else if (startDate < "1868-01-01" || startDate > "2100-12-31") errors.push("着工日が範囲の外です。");
  }

  let priceYen = null, areaCm = null;
  if (work === "renovate") {
    if (!isNum(input.priceYen) || !Number.isInteger(Number(input.priceYen)) || Number(input.priceYen) < 0 || Number(input.priceYen) > 1e11) {
      errors.push("請負代金は0以上の整数（円・税込）で入れてください。");
    } else priceYen = Number(input.priceYen);
  }
  if (work === "demolish") {
    if (!isNum(input.areaM2) || Number(input.areaM2) <= 0 || Number(input.areaM2) > 1000000) {
      errors.push("解体する部分の床面積の合計は0より大きい数（㎡）で入れてください。");
    } else areaCm = areaC(input.areaM2);
  }
  if (errors.length) return { ok: false, errors };

  const act = action ? ACTIONS[action] : null;
  const exempt = !!(act && act.exempt);
  const surveyRequired = !exempt;

  let post2006 = null, method = null, qualifiedRequired = null;
  if (surveyRequired) {
    post2006 = doc === "yes" && isOnOrAfterLimit(startDate);
    method = post2006 ? "date-only" : "full";
    qualifiedRequired = !post2006;
  }

  let report, reportBy, threshold, value;
  if (work === "demolish") {
    reportBy = "area";
    threshold = REPORT_AREA_M2;
    value = areaCm / 100;
    report = areaCm >= REPORT_AREA_M2 * 100 ? "required" : "not-required";
  } else {
    reportBy = "price";
    threshold = REPORT_PRICE_YEN;
    value = priceYen;
    const over = priceYen >= REPORT_PRICE_YEN;
    if (!over) report = "not-required";
    else report = exempt ? "check" : "required";
  }

  let verdict;
  if (!surveyRequired) verdict = report === "check" ? "exempt-check" : "exempt";
  else if (report === "required") verdict = "survey-and-report";
  else verdict = "survey-only";

  return {
    ok: true,
    work,
    action,
    exempt,
    exemptBasis: exempt ? act.basis : null,
    surveyRequired,
    doc,
    startDate,
    post2006,
    method,
    qualifiedRequired,
    report,
    reportBy,
    threshold,
    value,
    verdict,
    unknownUsed: !!(act && act.unknown),
  };
}
