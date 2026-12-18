// #70 손님 가게 추천: 가게마다 음식 사진·가게 소개·사실 표·대표 메뉴(기획자 12/12 지시)
// #114 실제 가게로(기획자 12/17 지시): 을지로3가역 둘레 실제 가게 8곳(골목)
// 가게 소개·표·메뉴·값은 12/17 웹에서 확인한 사실만 씀(지어낸 맛 자랑·사장님 말 없음), 출처는 shops.json 가게마다 src
// 사진은 자유 이용 실제 사진이지만 그 가게 사진이 아니라 같은 음식의 예시 사진, 출처는 사진 출처 쪽(/photos)에 모음
// 사진을 못 구한 가게(우기식당 회, 만선호프 치킨)는 pic을 비워 화면이 메뉴 그림으로 대신 그림
// 메뉴 설명(d)은 없으면 그리지 않음, 글은 [한국어, 영어, 태국어, 일본어, 중국어] 순서(i18n.js LANGS와 같음)
import MORE from "./look_more.js";
import EX from "./expic.js";
const CC_BY = "https://creativecommons.org/licenses/by/2.0/";
export const CREDIT = {
  chomjong: { by: "chomjong", site: "Wikimedia Commons", lic: "CC BY 2.0", url: CC_BY },
  alpha: { by: "Alpha", site: "Wikimedia Commons", lic: "CC BY-SA 2.0", url: "https://creativecommons.org/licenses/by-sa/2.0/" },
  egg: { by: "egg (Hong, Yun Seon)", site: "Wikimedia Commons", lic: "CC BY 2.0", url: CC_BY },
  ocdp: { by: "Ocdp", site: "Wikimedia Commons", lic: "CC0", url: "https://creativecommons.org/publicdomain/zero/1.0/" },
  hatami: { by: "Arash Hatami", site: "Unsplash", lic: "Unsplash License", url: "https://unsplash.com/license" },
  suohros: { by: "Suohros", site: "Wikimedia Commons", lic: "CC BY-SA 4.0", url: "https://creativecommons.org/licenses/by-sa/4.0/" },
};
const TILL = (ko, h) => [ko, `Open till ${h}`, `เปิดถึง ${h}`, `${h}まで営業`, `营业到${h}`];
export const LOOK = {
  na: {
    pic: "ba", cr: "egg",
    one: ["깍둑 썬 삼겹살(깍둑삼겹)을 내는 을지로 고깃집, 낮 1시부터 밤 10시 30분까지 문을 열어요", "Euljiro BBQ spot known for cubed pork belly, open 1 p.m. to 10:30 p.m.", "ร้านปิ้งย่างในอึลจีโร ขึ้นชื่อเรื่องหมูสามชั้นหั่นเต๋า เปิด 13:00–22:30", "角切りサムギョプサルの乙支路の焼肉店、13時から22時30分まで営業", "以方块五花肉闻名的乙支路烤肉店，营业时间13:00至22:30"],
    tags: [TILL("22:30까지", "22:30"), ["연중무휴", "Open every day", "เปิดทุกวัน", "年中無休", "全年无休"]],
    menus: [
      { n: ["깍둑삼겹", "Cubed pork belly", "หมูสามชั้นหั่นเต๋า", "角切りサムギョプサル", "方块五花肉"], p: 18000 },
      { n: ["깍둑목살", "Cubed pork neck", "สันคอหมูหั่นเต๋า", "角切り豚肩ロース", "方块猪颈肉"], p: 18000 },
    ],
  },
  da: {
    pic: "da", cr: "chomjong",
    one: ["점심마다 줄이 길다는 후기가 많은 을지로 순대국집, 일요일은 쉬어요", "Euljiro sundae-soup spot with many reviews of long lunch lines, closed Sundays", "ร้านซุปซุนแดในอึลจีโรที่รีวิวบอกว่าคิวยาวช่วงกลางวัน หยุดวันอาทิตย์", "昼に行列ができるという口コミが多い乙支路のスンデクク店、日曜定休", "很多评价说午餐要排长队的乙支路血肠汤店，周日休息"],
    tags: [TILL("22:00까지", "22:00"), ["일요일 휴무", "Closed Sundays", "หยุดวันอาทิตย์", "日曜定休", "周日休息"]],
    menus: [
      { pic: "da", n: ["순대국", "Sundae soup", "ซุปซุนแด", "スンデクク", "血肠汤"], p: 11000 },
      { n: ["순대육개장", "Spicy beef soup with sundae", "ซุปเนื้อเผ็ดใส่ซุนแด", "スンデユッケジャン", "血肠辣牛肉汤"], p: 13000 },
    ],
  },
  ra: {
    pic: "ra", cr: "alpha",
    one: ["뚝배기에 끓여 내는 김치찌개(오모가리찌개) 집, 마른내로 건물 2층이에요", "Kimchi stew served bubbling in earthenware pots, on the 2nd floor on Mareunnae-ro", "ร้านซุปกิมจิในหม้อดิน อยู่ชั้น 2 ถนนมารึนแนโร", "土鍋で煮込むキムチチゲの店、マルンネロのビル2階", "用砂锅煮的泡菜汤店，位于马伦内路一栋楼的2楼"],
    tags: [TILL("22:00까지", "22:00"), ["2층", "2nd floor", "ชั้น 2", "2階", "2楼"]],
    menus: [
      { pic: "ra", n: ["김치찌개", "Kimchi stew", "ซุปกิมจิ", "キムチチゲ", "泡菜汤"], p: 11000 },
      { n: ["들깨순두부", "Perilla soft tofu stew", "ซุปเต้าหู้อ่อนงาขี้ม้อน", "エゴマスンドゥブ", "紫苏嫩豆腐汤"], p: 11000 },
    ],
  },
  ba: {
    one: ["숙성회와 해물 안주를 내는 을지로 술집, 금요일은 새벽 2시까지 열어요", "Euljiro pub serving aged sashimi and seafood, open till 2 a.m. on Fridays", "ร้านเหล้าในอึลจีโร เสิร์ฟซาชิมิบ่มและอาหารทะเล วันศุกร์เปิดถึงตี 2", "熟成刺身と海鮮つまみの乙支路の酒場、金曜は深夜2時まで", "供应熟成生鱼片和海鲜下酒菜的乙支路酒馆，周五营业到凌晨2点"],
    tags: [["02:00까지(금)", "Till 2 a.m. (Fri)", "ถึงตี 2 (ศุกร์)", "深夜2時まで(金)", "营业到凌晨2点(周五)"], ["웨이팅", "Waitlist", "ต่อคิวออนไลน์", "リモート順番待ち", "远程排队"]],
    menus: [
      { n: ["숙성회 모둠 한상(소)", "Aged sashimi set (small)", "ชุดซาชิมิบ่ม (เล็ก)", "熟成刺身盛り合わせ (小)", "熟成生鱼片套餐 (小)"], p: 46000 },
    ],
  },
  aa: {
    pic: "aa", cr: "ocdp",
    one: ["닭 특수부위를 숯불 화로에 구워 주는 닭구이집, 월요일은 쉬어요", "Chicken grill serving special cuts over a charcoal brazier, closed Mondays", "ร้านไก่ย่างส่วนพิเศษบนเตาถ่าน หยุดวันจันทร์", "鶏の希少部位を炭火で焼く鶏焼き店、月曜定休", "炭火烤鸡特殊部位的烤鸡店，周一休息"],
    tags: [TILL("24:00까지", "24:00"), ["월요일 휴무", "Closed Mondays", "หยุดวันจันทร์", "月曜定休", "周一休息"]],
    menus: [
      { pic: "aa", n: ["닭 모둠구이 600g", "Assorted grilled chicken 600 g", "ไก่ย่างรวม 600 กรัม", "鶏の盛り合わせ焼き 600g", "烤鸡拼盘 600克"], p: 39000 },
    ],
  },
  cha: {
    one: ["을지로 노가리 골목의 호프집, 치킨·먹태·골뱅이 같은 안주를 내요", "Beer hall in Euljiro's Nogari Alley, with fried chicken, dried pollock and sea snail dishes", "ร้านเบียร์ในซอยโนการีอึลจีโร มีไก่ทอด ปลาพอลล็อคแห้ง และหอยทะเล", "乙支路ノガリ横丁のビアホール、チキン・干しスケトウダラ・ツブ貝のつまみ", "乙支路明太鱼干胡同的啤酒屋，有炸鸡、干明太鱼、海螺等下酒菜"],
    tags: [["노가리 골목", "Nogari Alley", "ซอยโนการี", "ノガリ横丁", "明太鱼干胡同"], ["연중무휴", "Open every day", "เปิดทุกวัน", "年中無休", "全年无休"]],
    menus: [
      { n: ["후라이드치킨", "Fried chicken", "ไก่ทอด", "フライドチキン", "炸鸡"], p: 19000 },
      { n: ["먹태", "Dried pollock", "ปลาพอลล็อคแห้ง", "干しスケトウダラ", "干明太鱼"], p: 18000 },
    ],
  },
  ka: {
    pic: "ka", cr: "chomjong",
    one: ["닭 반 마리 백숙백반으로도 알려진 칼국숫집", "Noodle house also known for its half-chicken baeksuk set meal", "ร้านบะหมี่คัลกุกซูที่ขึ้นชื่อเรื่องชุดไก่ต้มครึ่งตัวด้วย", "鶏半羽のペクスク定食でも知られるカルグクス店", "也以半只鸡白煮套餐闻名的刀切面店"],
    tags: [TILL("21:40까지", "21:40")],
    menus: [
      { pic: "ka", n: ["칼국수", "Knife-cut noodle soup", "บะหมี่คัลกุกซู", "カルグクス", "刀切面"], p: 8000 },
      { n: ["계란넣은칼국수", "Knife-cut noodles with egg", "คัลกุกซูใส่ไข่", "卵入りカルグクス", "鸡蛋刀切面"], p: 8500 },
    ],
  },
  ta: {
    pic: "ta", cr: "hatami",
    one: ["밤 10시까지 여는 을지로 카페, 대표 음료는 섹터 크림 라테", "Euljiro café open till 10 p.m., signature drink Sector cream latte", "คาเฟ่ในอึลจีโร เปิดถึง 22:00 เครื่องดื่มเด่นคือ Sector ครีมลาเต้", "22時まで営業の乙支路のカフェ、看板はセクタークリームラテ", "营业到22:00的乙支路咖啡馆，招牌饮品是Sector奶油拿铁"],
    tags: [TILL("22:00까지", "22:00")],
    menus: [
      { pic: "ta", n: ["섹터 크림 라테", "Sector cream latte", "Sector ครีมลาเต้", "セクタークリームラテ", "Sector 奶油拿铁"], p: 6000 },
    ],
  },
};
// #121 가게 넓히기(12/17): 웹 조사로 더한 골목 가게 소개(tools/가게_넓히기.py가 만든 look_more.js), 위 8곳은 손으로 쓴 그대로
for (const [k, x] of Object.entries(MORE)) LOOK[k] ??= x;
// #129 사진이 없던 가게의 같은 음식 예시 사진과 그 가게를 찍은 사진(tools/예시사진_넣기.py가 만든 expic.js, 자유 이용 사진, real이면 그 가게 사진)
export const EXPIC = EX;
// 가게 사진 고르기: 가게마다 따로 넣은 사진(expic.js, 그 가게를 찍은 사진이나 그 가게 메뉴 사진) → 위에서 고른 같은 음식 사진(여러 가게가 함께 씀)
// 출처는 사진 아래가 아니라 /photos(사진 출처 쪽)에 모음
export const shopPic = (id) => {
  const e = EX[id], l = LOOK[id];
  if (e) return { pic: e.pic, cr: e };
  return l?.pic ? { pic: l.pic, cr: CREDIT[l.cr] } : null;
};
// 메뉴 사진(12/18): 메뉴마다 따로 찍은 사진이 없으면 메뉴 이름에 맞는 예시 음식 사진(위 자유 이용 사진, 출처는 /photos) → 그 가게 사진
//   시범 서비스라 예시 사진을 쓰고, 실제 서비스에서는 사장님 앱에서 가게·메뉴 사진을 올림
const MPIC = [
  [/페퍼로니/, "x_xaa"], [/피자|마르게리/, "x_xaf"], [/후라이드|치킨/, "x_cha"], [/노가리|먹태/, "x_xca"], [/골뱅이/, "x_xbm"],
  [/타코|부리또/, "x_xbk"], [/IPA/, "x_xbb"], [/생맥주|맥주/, "x_xbh"], [/와인/, "x_xby"], [/닭한마리|닭볶음탕/, "x_xbi"],
  [/오뎅/, "x_xat"], [/뼈해장국/, "x_xbq"], [/순대국|모듬순대/, "x_xbl"], [/목살/, "x_ma"], [/깍둑삼겹/, "x_sa"],
  [/김치/, "x_xbj"], [/곰탕/, "x_xar"], [/대창|막창/, "x_xaq"], [/호르몬/, "x_xay"], [/삼계탕|반계탕/, "x_xbe"],
  [/만두칼국수/, "x_xac"], [/칼국수/, "ka"], [/꼼장어/, "x_xan"], [/쯔꾸네/, "x_xad"], [/핸드드립|아메리카노/, "x_xag"],
  [/타르트/, "x_xav"], [/다리살|모듬 중/, "x_xba"], [/갈비/, "x_xce"], [/숙성회|회 모둠/, "x_ba"], [/시래기/, "x_xaj"],
  [/오마카세/, "x_xbz"], [/동태탕|육개장/, "x_xao"], [/순두부/, "x_xbj"], [/테바사키|가라아게/, "x_cha"], [/마제소바/, "x_xbf"], [/칩스/, "x_xbc"], [/우육면/, "x_xci"],
];
export const menuPic = (m, id) => m.pic || MPIC.find(([re]) => re.test(m.n[0]))?.[1] || shopPic(id)?.pic || "";
