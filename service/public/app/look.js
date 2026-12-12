// #70 손님 가게 추천: 가게마다 음식 사진·사장님 한마디·장점 표·대표 메뉴(기획자 12/12 지시)
// 사진은 자유 이용 실제 사진(기획자 12/12 지시), 가게는 시연용 예시라 사진은 그 메뉴의 예시 사진, 출처는 가게 판 사진 아래에 적음
// 한마디·장점·메뉴 설명은 시연용 예시 문구(별점·후기는 지어내지 않음), 첫 메뉴 값은 shops.json 1인 값과 같게
// 글은 [한국어, 영어, 태국어, 일본어, 중국어] 순서(i18n.js LANGS와 같음)
const CC_BY = "https://creativecommons.org/licenses/by/2.0/";
export const CREDIT = {
  makafood: { by: "makafood", site: "Pexels", lic: "Pexels License", url: "https://www.pexels.com/license/" },
  chomjong: { by: "chomjong", site: "Wikimedia Commons", lic: "CC BY 2.0", url: CC_BY },
  alpha: { by: "Alpha", site: "Wikimedia Commons", lic: "CC BY-SA 2.0", url: "https://creativecommons.org/licenses/by-sa/2.0/" },
  egg: { by: "egg (Hong, Yun Seon)", site: "Wikimedia Commons", lic: "CC BY 2.0", url: CC_BY },
  ocdp: { by: "Ocdp", site: "Wikimedia Commons", lic: "CC0", url: "https://creativecommons.org/publicdomain/zero/1.0/" },
  suohros: { by: "Suohros", site: "Wikimedia Commons", lic: "CC BY-SA 4.0", url: "https://creativecommons.org/licenses/by-sa/4.0/" },
  hatami: { by: "Arash Hatami", site: "Unsplash", lic: "Unsplash License", url: "https://unsplash.com/license" },
};
export const LOOK = {
  na: {
    pic: "na", cr: "makafood",
    one: ["전복 내장을 넣고 지어 밥이 고소해요, 마지막은 누룽지 숭늉으로", "Rice cooked with abalone innards for a rich, nutty taste, finished with scorched-rice tea", "ข้าวหุงกับเครื่องในหอยเป๋าฮื้อ หอมมัน ปิดท้ายด้วยน้ำข้าวตังร้อน", "アワビの肝で炊いた香ばしいご飯、最後はおこげのお茶で", "用鲍鱼内脏焖饭，香浓可口，最后来一碗锅巴汤"],
    tags: [["조용한 안쪽 자리", "Quiet inner seats", "ที่นั่งด้านในเงียบ", "静かな奥の席", "安静的里座"], ["혼밥 환영", "Solo diners welcome", "มาคนเดียวได้", "おひとり様歓迎", "欢迎一人用餐"]],
    menus: [
      { pic: "na", n: ["전복 솥밥", "Abalone pot rice", "ข้าวหม้อหินเป๋าฮื้อ", "アワビ釜飯", "鲍鱼石锅饭"], d: ["버터 한 조각 올려 비벼요", "Mix in a pat of butter", "ใส่เนยแล้วคลุก", "バターをのせて混ぜて", "放一块黄油拌着吃"], p: 17000 },
      { pic: "na2", n: ["오징어 솥밥", "Squid pot rice", "ข้าวหม้อหินปลาหมึก", "イカ釜飯", "鱿鱼石锅饭"], d: ["통오징어 넣고 바로 지어요", "Cooked to order with whole squid", "หุงสดกับปลาหมึกทั้งตัว", "イカ丸ごと、注文後に炊きます", "整只鱿鱼现点现做"], p: 15000 },
    ],
  },
  da: {
    pic: "da", cr: "chomjong",
    one: ["돼지 뼈를 밤새 고아 국물이 진하고 잡내가 없어요", "Pork bones simmered all night for a deep, clean broth", "ต้มกระดูกหมูข้ามคืน น้ำซุปเข้มข้น ไม่มีกลิ่นคาว", "豚骨をひと晩煮込んだ、臭みのない濃いスープ", "猪骨熬一整夜，汤浓无腥味"],
    tags: [["늦게까지 영업", "Open late", "เปิดดึก", "遅くまで営業", "营业到很晚"], ["해장에 좋아요", "Great for hangovers", "แก้แฮงค์", "二日酔いに", "解酒好选择"]],
    menus: [
      { pic: "da", n: ["돼지국밥", "Pork rice soup", "ข้าวต้มซุปหมู", "テジクッパ", "猪肉汤饭"], d: ["부추 듬뿍, 새우젓으로 간해요", "Lots of chives, salted shrimp to season", "ใส่กุยช่ายเยอะ ปรุงด้วยกุ้งดอง", "ニラたっぷり、アミの塩辛で味付け", "多放韭菜，用虾酱调味"], p: 13000 },
      { n: ["수육 (소)", "Boiled pork (small)", "หมูต้มสไลซ์ (เล็ก)", "スユク (小)", "白切猪肉 (小)"], d: ["국물과 같이 삶아 부드러워요", "Tender, boiled in the same broth", "ต้มในน้ำซุปเดียวกัน นุ่ม", "同じスープで茹でて柔らか", "用同一锅汤煮，软嫩"], p: 25000 },
    ],
  },
  ra: {
    pic: "ra", cr: "alpha",
    one: ["묵은지를 돼지고기와 오래 끓여 깊고 새콤해요, 반찬은 매일 바꿔요", "Aged kimchi stewed long with pork, deep and tangy, side dishes change daily", "กิมจิหมักนานต้มกับหมูจนเข้มข้นเปรี้ยวกลมกล่อม เครื่องเคียงเปลี่ยนทุกวัน", "熟成キムチを豚肉とじっくり煮込んだ深い酸味、おかずは毎日替わります", "老泡菜和猪肉慢炖，酸香浓郁，小菜每天更换"],
    tags: [["혼밥 환영", "Solo diners welcome", "มาคนเดียวได้", "おひとり様歓迎", "欢迎一人用餐"], ["반찬 더 드려요", "Free side refills", "เติมเครื่องเคียงได้", "おかずおかわり自由", "小菜免费续"]],
    menus: [
      { pic: "ra", n: ["김치찌개 백반", "Kimchi stew set meal", "ชุดซุปกิมจิ", "キムチチゲ定食", "泡菜汤套餐"], d: ["밥과 반찬 다섯 가지 함께", "With rice and five side dishes", "พร้อมข้าวและเครื่องเคียง 5 อย่าง", "ご飯とおかず5品つき", "配米饭和五样小菜"], p: 15000 },
      { n: ["제육볶음 백반", "Spicy pork set meal", "ชุดหมูผัดเผ็ด", "豚肉炒め定食", "辣炒猪肉套餐"], d: ["센 불에 볶아 불맛이 나요", "Wok-fried for a smoky flavor", "ผัดไฟแรง หอมกลิ่นกระทะ", "強火で炒めた香ばしさ", "大火快炒，有锅气"], p: 15000 },
    ],
  },
  ba: {
    pic: "ba", cr: "egg",
    one: ["달지 않은 간장 양념, 참숯에 구워 불향이 진해요", "Not-too-sweet soy marinade, grilled over hardwood charcoal for a smoky taste", "ซอสถั่วเหลืองไม่หวาน ย่างบนถ่านไม้ หอมควันชัด", "甘すぎない醤油ダレ、備長炭で焼いた香ばしさ", "不甜的酱油腌料，木炭烤出浓浓炭香"],
    tags: [["단체석", "Group tables", "โต๊ะกลุ่ม", "団体席あり", "有团体座位"], ["직원이 구워 줘요", "Staff grill for you", "พนักงานย่างให้", "スタッフが焼きます", "店员帮忙烤"]],
    menus: [
      { pic: "ba", n: ["숯불 돼지갈비", "Charcoal pork ribs", "ซี่โครงหมูย่างถ่าน", "炭火豚カルビ", "炭烤猪排骨"], d: ["1인분 기준, 쌈 채소 함께", "Per serving, with lettuce wraps", "ต่อที่ พร้อมผักห่อ", "1人前、包み野菜つき", "一人份，配生菜包饭"], p: 26000 },
      { n: ["된장찌개", "Soybean paste stew", "ซุปเต้าเจี้ยวเกาหลี", "テンジャンチゲ", "大酱汤"], d: ["갈비 먹고 마무리로", "The classic way to finish", "ปิดท้ายหลังกินซี่โครง", "カルビの締めに", "吃完排骨收尾"], p: 5000 },
    ],
  },
  aa: {
    pic: "aa", cr: "ocdp",
    one: ["숯불에 바로 구워 겉은 바삭, 속은 촉촉한 꼬치", "Skewers grilled to order over charcoal, crisp outside and juicy inside", "ไม้เสียบย่างถ่านสดๆ กรอบนอก ฉ่ำใน", "注文ごとに炭火で焼く、外はカリッと中はジューシーな串", "现点现烤炭火串，外脆里嫩"],
    tags: [["바 자리", "Bar seats", "ที่นั่งบาร์", "カウンター席", "吧台座"], ["2차로 좋음", "Good for a second round", "เหมาะเป็นร้านที่สอง", "2軒目にぴったり", "适合续摊"], ["하이볼", "Highballs", "ไฮบอล", "ハイボール", "嗨棒"]],
    menus: [
      { pic: "aa", n: ["꼬치 모둠", "Assorted skewers", "ไม้เสียบรวม", "串盛り合わせ", "烤串拼盘"], d: ["닭다리·대파·염통 등 여덟 꼬치", "Eight skewers: thigh, leek, heart and more", "8 ไม้: สะโพกไก่ ต้นหอม หัวใจ ฯลฯ", "もも・ねぎま・ハツなど8本", "鸡腿、大葱、鸡心等八串"], p: 25000 },
      { n: ["하이볼", "Highball", "ไฮบอล", "ハイボール", "嗨棒"], d: ["생레몬을 짜 넣어요", "Fresh-squeezed lemon", "บีบมะนาวสด", "生レモンを搾って", "现挤柠檬"], p: 7000 },
    ],
  },
  cha: {
    pic: "cha", cr: "suohros",
    one: ["쫄깃한 쌀떡에 달지 않은 매콤 소스, 튀김은 바로 튀겨요", "Chewy rice cakes in a spicy, not-too-sweet sauce, fritters fried to order", "ต็อกข้าวเหนียวนุ่มในซอสเผ็ดไม่หวาน ของทอดทอดสดๆ", "もちもちの米トッポッキに甘すぎない辛いソース、天ぷらは揚げたて", "Q弹米糕配不甜的辣酱，炸物现炸"],
    tags: [["포장 가능", "Takeout", "สั่งกลับบ้านได้", "テイクアウト可", "可外带"], ["가볍게 한 끼", "Light meal", "มื้อเบาๆ", "軽く一食", "简单吃一顿"]],
    menus: [
      { pic: "cha", n: ["떡볶이·튀김", "Tteokbokki and fritters", "ต็อกบกกีและของทอด", "トッポッキと天ぷら", "炒年糕和炸物"], d: ["튀김을 소스에 찍어 드세요", "Dip the fritters in the sauce", "จิ้มของทอดกับซอส", "天ぷらをソースにつけて", "炸物蘸酱吃"], p: 9000 },
      { n: ["김밥", "Gimbap", "คิมบับ", "キンパ", "紫菜包饭"], d: ["참기름 발라 고소해요", "Brushed with sesame oil", "ทาน้ำมันงา หอม", "ごま油で香ばしく", "抹香油，香喷喷"], p: 4000 },
    ],
  },
  ka: {
    pic: "ka", cr: "chomjong",
    one: ["바지락을 듬뿍 넣어 국물이 시원하고, 면은 매일 직접 밀어요", "Loaded with clams for a clean, refreshing broth, noodles hand-rolled daily", "ใส่หอยลายเยอะ น้ำซุปสดชื่น เส้นนวดเองทุกวัน", "アサリたっぷりのすっきりスープ、麺は毎日手打ち", "蛤蜊满满，汤头清爽，面条每天手擀"],
    tags: [["해장에 좋아요", "Great for hangovers", "แก้แฮงค์", "二日酔いに", "解酒好选择"], ["안 매움", "Not spicy", "ไม่เผ็ด", "辛くない", "不辣"]],
    menus: [
      { pic: "ka", n: ["바지락 칼국수", "Clam knife-cut noodles", "บะหมี่ตัดหอยลาย", "アサリカルグクス", "蛤蜊刀削面"], d: ["김치와 같이 드세요", "Best with kimchi", "กินคู่กิมจิ", "キムチと一緒に", "配泡菜吃"], p: 16000 },
      { n: ["보쌈 (소)", "Bossam pork (small)", "หมูต้มห่อผัก (เล็ก)", "ポッサム (小)", "菜包肉 (小)"], d: ["칼국수와 나눠 먹기 좋아요", "Nice to share with the noodles", "แบ่งกินกับบะหมี่", "カルグクスとシェアに", "适合配面分享"], p: 28000 },
    ],
  },
  ta: {
    pic: "ta", cr: "hatami",
    one: ["매일 아침 굽는 케이크와 직접 볶은 원두 커피", "Cake baked every morning and coffee from beans we roast ourselves", "เค้กอบทุกเช้ากับกาแฟจากเมล็ดที่คั่วเอง", "毎朝焼くケーキと自家焙煎コーヒー", "每天早上烤的蛋糕和自家烘焙咖啡"],
    tags: [["디저트", "Desserts", "ของหวาน", "デザート", "甜点"], ["늦게까지 영업", "Open late", "เปิดดึก", "遅くまで営業", "营业到很晚"]],
    menus: [
      { pic: "ta", n: ["케이크·커피", "Cake and coffee", "เค้กและกาแฟ", "ケーキとコーヒー", "蛋糕和咖啡"], d: ["오늘의 케이크 한 조각과 커피", "Today's cake slice with coffee", "เค้กประจำวันกับกาแฟ", "本日のケーキとコーヒー", "今日蛋糕一块配咖啡"], p: 9000 },
      { n: ["디카페인 라테", "Decaf latte", "ลาเต้ไม่มีคาเฟอีน", "デカフェラテ", "低因拿铁"], d: ["밤에도 편하게", "Easy on a late night", "ดื่มกลางคืนได้สบาย", "夜でも安心", "晚上喝也安心"], p: 5500 },
    ],
  },
};
