// 손님·사장님 묻기·방문 예약(A안, 기획자 12/15 12시 47분·56분 지시)
// - 자유 글은 받지 않음: 정해진 질문·답 틀(키)과 숫자만 주고받고, 글은 받는 쪽 화면이 자기 언어로 그림(번역 틀림·나쁜 말이 끼지 않음, Claude 없이도 돎)
// - 손님 앱(5개 언어)·사장님 앱(한국어)·서버(src/live.js, 추천 답변 셈과 기록) 셋이 이 파일 하나를 씀, 화면 기능(DOM)은 쓰지 않음
// - 글 한 줄 = [한, 영, 태, 일, 중], {n} 인원, {m} 분, {h} 시, {alt} 다른 가게, {sig} 대표 메뉴, {price}·{off}·{tot} 원, {hs} 할인 시각
export const DL = ["ko", "en", "th", "ja", "zh"];
const li = (l) => Math.max(0, DL.indexOf(l));

// 손님 질문(추천 질문 칩과 보낸 말풍선)
export const QS = {
  seat: ["{n}명인데 지금 들어갈 수 있어요?", "We're {n}. Can we get a table now?", "มากัน {n} คน ตอนนี้มีที่ไหมคะ?", "{n}人ですが、今入れますか?", "我们{n}个人，现在有位子吗？"],
  wait: ["지금 가면 얼마나 기다려요?", "How long is the wait right now?", "ถ้าไปตอนนี้ต้องรอนานไหมคะ?", "今行くとどのくらい待ちますか?", "现在过去要等多久？"],
  best: ["뭐가 제일 맛있어요?", "What do you recommend?", "เมนูไหนอร่อยที่สุดคะ?", "おすすめは何ですか?", "你们推荐什么？"],
  menu: ["외국어 메뉴판 있어요?", "Do you have an English menu?", "มีเมนูภาษาอังกฤษไหมคะ?", "日本語のメニューはありますか?", "有中文菜单吗？"],
  deal: ["할인은 계산할 때 받으면 돼요?", "Do we get the discount when we pay?", "ส่วนลดได้ตอนจ่ายเงินใช่ไหมคะ?", "割引は会計のときですか?", "折扣是结账时给吗？"],
  card: ["카드 결제 돼요?", "Do you take cards?", "จ่ายด้วยบัตรได้ไหมคะ?", "カードは使えますか?", "可以刷卡吗？"],
  hold: ["{n}명 방문 예약 부탁해요, {m}분 안에 도착해요", "Please hold a table for {n}. We'll be there in {m} min.", "ขอจองที่ {n} คนค่ะ จะไปถึงภายใน {m} นาที", "{n}人の席をお願いします。{m}分以内に行きます", "请帮我们留{n}人的位子，{m}分钟内到。"],
};
// 사장님 답(추천 답변 칩과 보낸 말풍선)
export const AS = {
  seatYes: ["네, 지금 {n}명 자리 있어요, {m}분 안에 오세요", "Yes, we have a table for {n}. Please come within {m} min.", "มีค่ะ ตอนนี้มีที่สำหรับ {n} คน มาภายใน {m} นาทีนะคะ", "はい、今{n}人の席があります。{m}分以内にお越しください", "有的，现在有{n}人的位子，请{m}分钟内过来。"],
  seatSoon: ["지금은 돼요, {h}부터 붐비니 바로 오세요", "Yes for now. It gets busy from {h}, so come soon.", "ตอนนี้ได้ค่ะ ตั้งแต่ {h} คนจะเยอะ รีบมานะคะ", "今なら大丈夫です。{h}から混むので早めにどうぞ", "现在可以，{h}开始人多，请尽快过来。"],
  seatNo: ["지금은 자리가 없어요, 근처 {alt}은 빈자리가 있어요", "We're full right now. {alt} nearby has seats.", "ตอนนี้เต็มค่ะ ร้าน {alt} ใกล้ๆ ยังมีที่", "今は満席です。近くの{alt}は空いています", "现在满座了，附近的{alt}还有位子。"],
  waitNone: ["지금 오시면 바로 앉으실 수 있어요", "Come now and you can sit right away.", "มาตอนนี้นั่งได้เลยค่ะ", "今来ればすぐ座れます", "现在来马上就能坐。"],
  waitShort: ["{m}분쯤 기다리셔야 해요", "About a {m}-minute wait.", "ต้องรอประมาณ {m} นาทีค่ะ", "{m}分ほどお待ちいただきます", "大概要等{m}分钟。"],
  waitBefore: ["{h} 전에 오시면 안 기다려요", "Come before {h} and there's no wait.", "มาก่อน {h} ไม่ต้องรอค่ะ", "{h}より前なら待たずに入れます", "{h}之前来就不用等。"],
  bestSig: ["{sig}가 제일 잘 나가요", "Our {sig} is the most popular.", "{sig} ขายดีที่สุดค่ะ", "{sig}が一番人気です", "{sig}卖得最好。"],
  bestPrice: ["1인 {price}이면 배불리 드세요", "About {price} per person and you'll be full.", "คนละประมาณ {price} อิ่มแน่นอนค่ะ", "お一人{price}ほどでお腹いっぱいになります", "每人{price}左右就能吃饱。"],
  bestDeal: ["오늘 {hs}에는 1인 {off} 할인돼요", "Tonight {hs}, it's {off} off per person.", "คืนนี้ {hs} ลดคนละ {off} ค่ะ", "今夜{hs}はお一人{off}引きです", "今晚{hs}每人减{off}。"],
  menuPic: ["사진 메뉴판이 있어요, 가리키시면 돼요", "We have a picture menu. Just point.", "มีเมนูรูปภาพค่ะ ชี้เลือกได้เลย", "写真メニューがあるので指さしで大丈夫です", "有图片菜单，指一下就行。"],
  menuApp: ["직원이 번역 앱으로 도와 드려요", "Our staff will help with a translation app.", "พนักงานจะช่วยด้วยแอปแปลภาษาค่ะ", "スタッフが翻訳アプリでお手伝いします", "店员会用翻译软件帮您。"],
  dealYes: ["네, 계산대 QR을 찍고 금액을 넣으면 바로 할인돼요", "Yes. Scan the QR at the counter and enter the amount.", "ใช่ค่ะ สแกน QR ที่เคาน์เตอร์แล้วใส่ยอดเงิน", "はい、レジのQRを読んで金額を入れると割引されます", "是的，扫收银台二维码输入金额就能打折。"],
  dealCap: ["{n}명이면 최대 {tot} 할인돼요", "For {n}, up to {tot} off.", "{n} คน ลดได้สูงสุด {tot}", "{n}人なら最大{tot}引きです", "{n}个人最多减{tot}。"],
  cardYes: ["네, 카드 다 돼요", "Yes, all cards are fine.", "ได้ค่ะ รับบัตรทุกประเภท", "はい、カードは全部使えます", "可以，所有卡都能刷。"],
  cardAll: ["카드·현금 모두 돼요, 할인은 같이 받으세요", "Card or cash, both fine, with the discount.", "จ่ายบัตรหรือเงินสดก็ได้ ได้ส่วนลดเหมือนกัน", "カードも現金も大丈夫、割引も一緒にどうぞ", "刷卡现金都行，折扣照样有。"],
  holdOk: ["{n}명 예약 확정됐어요, {m}분 안에 오세요", "Table for {n} held. Please come within {m} min.", "จองที่ {n} คนแล้วค่ะ มาภายใน {m} นาทีนะคะ", "{n}人の席を取りました。{m}分以内にお越しください", "{n}人的位子留好了，请{m}分钟内到。"],
  holdLater: ["{m}분 뒤면 자리 나요, 그때 오세요", "A table opens in {m} min. Come then.", "อีก {m} นาทีจะมีที่ค่ะ มาตอนนั้นนะคะ", "{m}分後に席が空きます。その頃お越しください", "{m}分钟后有位子，那时过来吧。"],
  holdNo: ["오늘은 어려워요, 근처 {alt}에 자리 있어요", "Sorry, not tonight. {alt} nearby has seats.", "ขอโทษค่ะ คืนนี้ไม่ได้ ร้าน {alt} ใกล้ๆ มีที่", "今日は難しいです。近くの{alt}なら席があります", "今天不行，附近的{alt}有位子。"],
};
// 방문 예약 답은 손님 티켓에 표시(잡힘·나중·안 됨)
export const HOLD_ANS = { holdOk: "ok", holdLater: "later", holdNo: "no" };
export const QIDS = Object.keys(QS).filter((k) => k !== "hold");
export const HOLD_MIN = [10, 20];

const n0 = (x) => Math.round(x).toLocaleString("en-US");
const wonL = (i, x) => [`${n0(x)}원`, `₩${n0(x)}`, `${n0(x)} วอน`, `${n0(x)}ウォン`, `${n0(x)}韩元`][i];
const hrL = (i, h) => [`${h}시`, `${h}:00`, `${h}:00 น.`, `${h}時`, `${h}点`][i];
// 할인 끝 시각: 한국어는 「21~24시」, 다른 말은 0:00
const hsL = (i, hs) => { if (!hs || !hs.length) return ""; const e = hs[hs.length - 1] + 1; return i === 0 ? `${hs[0]}~${e > 24 ? e - 24 : e}시` : `${hrL(i, hs[0])}~${hrL(i, e % 24)}`; };
// 한 줄 글: nm(언어, 한국어 이름) = 가게·메뉴 이름 번역(손님 앱은 i18n vIn, 서버·사장님은 그대로)
export function dmText(l, k, p = {}, nm = (_, x) => x) {
  const row = QS[k] || AS[k];
  if (!row) return "";
  const i = li(l);
  return row[i].replace(/\{(\w+)\}/g, (_, x) => {
    const v = p[x];
    if (v == null) return "";
    if (x === "price" || x === "off" || x === "tot") return wonL(i, v);
    if (x === "h") return hrL(i, v);
    if (x === "hs") return hsL(i, v);
    if (x === "alt" || x === "sig") return nm(l, String(v));
    return String(v);
  });
}

// 손님 앱 화면 글
export const UI = {
  ask: ["문의하기", "Ask", "ถาม", "質問", "提问"],
  sugQ: ["추천 질문 · 이 가게 자리와 오늘 밤 예보로 골랐어요", "Suggested · picked from this shop's seats and tonight's forecast", "คำถามแนะนำ · เลือกจากที่นั่งร้านนี้และพยากรณ์คืนนี้", "おすすめの質問 · この店の空席と今夜の予報から", "推荐问题 · 根据本店空位和今晚预报挑选"],
  hold: ["{n}명 방문 예약", "Hold a table for {n}", "จองที่ {n} คน", "{n}人の席を取る", "留{n}人的位子"],
  holdIn: ["{m}분 안에 도착", "Arrive in {m} min", "ถึงภายใน {m} นาที", "{m}分以内に到着", "{m}分钟内到"],
  sent: ["사장님 앱에 바로 떴어요 · 사장님은 AI 추천 답변을 한 번 눌러 답해요", "Shown on the owner's phone now · they reply with one tap on AI-suggested answers", "ขึ้นที่มือถือเจ้าของร้านแล้ว · เจ้าของร้านตอบด้วยคำตอบที่ AI แนะนำในแตะเดียว", "店主のスマホにすぐ届きました · 店主はAIのおすすめ回答をタップして返信します", "已显示在老板手机上 · 老板点一下AI推荐回答即可回复"],
  owner: ["사장님", "Owner", "เจ้าของร้าน", "店主", "老板"],
  you: ["나", "You", "ฉัน", "自分", "我"],
  trans: ["사장님은 한국어로 답하고, 내 언어로 바뀌어 와요", "The owner replies in Korean; you see it in your language", "เจ้าของร้านตอบเป็นภาษาเกาหลี แล้วแปลเป็นภาษาของคุณ", "店主は韓国語で返信し、あなたの言語で届きます", "老板用韩语回复，你看到的是你的语言"],
  empty: ["이 가게 사장님께 문의하세요", "Ask the owner of this shop", "ถามเจ้าของร้านนี้ได้เลย", "この店の店主に聞いてみましょう", "问问这家店的老板"],
  held: ["예약 확정 · {m}분 안", "Table held · within {m} min", "จองแล้ว · ภายใน {m} นาที", "席確保 · {m}分以内", "已留位 · {m}分钟内"],
  later: ["{m}분 뒤 자리", "Table in {m} min", "อีก {m} นาทีมีที่", "{m}分後に席", "{m}分钟后有位"],
  no: ["오늘은 자리 없음", "No table tonight", "คืนนี้ไม่มีที่", "今日は満席", "今晚没位"],
  waitH: ["답 기다리는 중", "Waiting for reply", "รอคำตอบ", "返信待ち", "等待回复"],
  newR: ["사장님 답이 왔어요", "The owner replied", "เจ้าของร้านตอบแล้ว", "店主から返信が来ました", "老板回复了"],
  holdWait: ["방문 예약은 답이 온 뒤 다시 눌러요", "Wait for the reply before holding again", "รอคำตอบก่อนจองอีกครั้ง", "返信が来てから、もう一度押せます", "等回复后再留位"],
};
export const ui = (l, k, p = {}) => (UI[k] ? UI[k][li(l)] : k).replace(/\{(\w+)\}/g, (_, x) => (p[x] == null ? "" : String(p[x])));

// ---------- AI 추천(손님 질문 3개·사장님 답 3개) ----------
// 손님 추천 질문: 이 가게 자리(빈자리·오는 손님)·지금 할인·다음 시각 붐빔 예보(붐빔 예보 AI)·손님 언어로 고름, 이미 물은 것은 뒤로
//   c = { lang, free, people, deal, busy }
export function sugQ(c, asked = []) {
  const want = [];
  want.push(c.free != null && c.free < c.people ? "wait" : "seat");
  if (c.lang !== "ko") want.push("menu");
  if (c.deal) want.push("deal");
  if (c.busy) want.push("wait");
  want.push("best", "seat", "card", "wait");
  const out = [];
  for (const k of want) if (!out.includes(k) && !asked.includes(k)) out.push(k);
  for (const k of want) if (out.length < 3 && !out.includes(k)) out.push(k);
  return out.slice(0, 3);
}
// 사장님 추천 답변 3개: 지금 빈자리(사장님이 올린 빈자리 − 다른 오는 손님), 다음 붐빌 시각(붐빔 예보 AI), 대표 메뉴·값·할인, 근처 여유 가게
//   c = { n, free, busyH, busyP, sig, price, offer, hs, alt, rate }, 답마다 why(사장님만 보는 까닭 한 줄)와 ai(예보를 썼으면 true)
export function sugA(q, c) {
  const ok = c.free >= c.n;
  const A = (k, p, why, ai = false) => ({ k, p, why, ai });
  const no = c.alt ? A(q === "hold" ? "holdNo" : "seatNo", { alt: c.alt }, `근처 ${c.alt} 빈자리 ${c.altFree}석`) : A("waitShort", { m: 20 }, "자리 없을 때");
  const soon = c.busyH != null ? A("seatSoon", { h: c.busyH }, `AI 예보 ${c.busyH}시 평소보다 +${c.busyP}%`, true) : A("waitNone", {}, `빈자리 ${c.free}석`);
  if (q === "hold") return ok
    ? [A("holdOk", { n: c.n, m: c.m || 10 }, `빈자리 ${c.free}석, ${c.n}명`), A("holdLater", { m: 20 }, "지금 바쁠 때"), no]
    : [A("holdLater", { m: 20 }, `빈자리 ${c.free}석뿐`), no, A("holdOk", { n: c.n, m: c.m || 10 }, "곧 자리 나면")];
  if (q === "seat") return ok
    ? [A("seatYes", { n: c.n, m: 10 }, `빈자리 ${c.free}석, ${c.n}명`), soon, c.offer ? A("bestDeal", { hs: c.hs, off: c.offer }, "오늘 할인도 알려 줌") : A("waitShort", { m: 10 }, "주문이 밀릴 때")]
    : [no, A("waitShort", { m: 20 }, `빈자리 ${c.free}석뿐`), A("seatYes", { n: c.n, m: 10 }, "곧 자리 나면")];
  if (q === "wait") return ok
    ? [A("waitNone", {}, `빈자리 ${c.free}석`), c.busyH != null ? A("waitBefore", { h: c.busyH }, `AI 예보 ${c.busyH}시 평소보다 +${c.busyP}%`, true) : A("seatYes", { n: c.n, m: 10 }, `빈자리 ${c.free}석`), A("waitShort", { m: 10 }, "주문이 밀릴 때")]
    : [A("waitShort", { m: 20 }, `빈자리 ${c.free}석뿐`), no, c.busyH != null ? A("waitBefore", { h: c.busyH }, `AI 예보 ${c.busyH}시 붐빔`, true) : A("waitShort", { m: 10 }, "곧 자리 나면")];
  if (q === "best") return [A("bestSig", { sig: c.sig }, "대표 메뉴"), A("bestPrice", { price: c.price }, "1인 값"), c.offer ? A("bestDeal", { hs: c.hs, off: c.offer }, "오늘 할인") : A("menuPic", {}, "메뉴판")];
  if (q === "menu") return [A("menuPic", {}, "사진 메뉴판"), A("menuApp", {}, "번역 앱"), A("bestSig", { sig: c.sig }, "대표 메뉴")];
  if (q === "deal") return c.offer
    ? [A("dealYes", {}, "계산 방법"), A("dealCap", { n: c.n, tot: c.n * c.offer }, `1인 ${c.offer.toLocaleString("en-US")}원 × ${c.n}명`), A("bestDeal", { hs: c.hs, off: c.offer }, "할인 시각")]
    : [A("cardAll", {}, "할인 없을 때"), A("bestSig", { sig: c.sig }, "대표 메뉴"), A("bestPrice", { price: c.price }, "1인 값")];
  return [A("cardYes", {}, "카드"), A("cardAll", {}, "카드·현금"), A("dealYes", {}, "할인 방법")];
}
