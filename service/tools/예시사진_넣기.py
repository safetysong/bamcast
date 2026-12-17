# 가게 사진 넣기(#129): 같은 음식 예시 사진과 그 가게를 찍은 사진
# 쓰는 법: python3 -I tools/예시사진_넣기.py <credits.json> <사진 폴더> [<credits2.json> <사진 폴더2> ...]
#   credits.json: {가게id: {by, site, lic, url(이용 조건 주소), page(사진 원본 쪽), kind}}
#   kind: 「같은 음식」(예시) 또는 「겉모습」「가게 안」「그 가게 음식」(그 가게를 찍은 사진, 손님 화면이 먼저 씀)
#   사진 폴더: <가게id>.jpg, 뒤에 준 묶음이 앞 묶음의 같은 가게를 덮어씀
# 하는 일: 사진을 가로 720px·jpg 품질 80으로 줄이고 사진 속 기록(EXIF)을 지워 public/img/x_<가게id>.jpg로 두고,
#   사진이 있는 가게만 public/app/expic.js에 적음(출처는 사진 아래가 아니라 사진 출처 쪽 /photos에 모아 보임)
import json, os, sys, re
from PIL import Image

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
IMG = os.path.join(HERE, "public", "img")
OUT = os.path.join(HERE, "public", "app", "expic.js")
OK_LIC = re.compile(r"^(CC0|CC BY(-SA)? \d\.\d( kr)?|Public domain|공공누리 제1유형)$")
REAL = {"겉모습", "가게 안", "그 가게 음식"}


def https(u):
    u = str(u or "").strip()
    return u.replace("http://", "https://", 1) if u.startswith(("https://", "http://")) else ""


def main(pairs):
    out, skip = {}, []
    for cred_path, pic_dir in pairs:
        take(json.load(open(cred_path, encoding="utf-8")), pic_dir, out, skip)
    head = "// tools/예시사진_넣기.py가 만든 파일(손으로 고치지 않음): 가게 id → 사진 파일과 출처(real이면 그 가게를 찍은 사진)\n"
    open(OUT, "w", encoding="utf-8").write(head + "export default " + json.dumps(dict(sorted(out.items())), ensure_ascii=False) + ";\n")
    print(f"넣음 {len(out)}곳(그 가게 사진 {sum(1 for x in out.values() if x.get('real'))}곳), 뺌 {len(skip)}곳")
    for s in skip:
        print("  뺌", *s)


def take(cred, pic_dir, out, skip):
    for sid, c in sorted(cred.items()):
        src = os.path.join(pic_dir, sid + ".jpg")
        if not re.fullmatch(r"[a-z]{1,4}", sid) or not os.path.isfile(src):
            skip.append((sid, "사진 파일 없음"))
            continue
        lic, url = str(c.get("lic", "")).strip(), str(c.get("url", "")).strip()
        if not OK_LIC.match(lic) or not url.startswith(("https://", "http://")):
            skip.append((sid, f"이용 조건 확인 필요: {lic}"))
            continue
        im = Image.open(src)
        im = im.convert("RGB")
        if im.width > 720:
            im = im.resize((720, round(im.height * 720 / im.width)), Image.LANCZOS)
        im.save(os.path.join(IMG, f"x_{sid}.jpg"), "JPEG", quality=80, optimize=True)
        x = {"pic": f"x_{sid}", "by": str(c.get("by", "")).strip()[:60], "site": str(c.get("site", "")).strip()[:40], "lic": lic, "url": https(url)}
        if https(c.get("page")):
            x["page"] = https(c.get("page"))
        if str(c.get("kind", "")).strip() in REAL:
            x["real"] = 1
        out[sid] = x


if __name__ == "__main__":
    a = sys.argv[1:]
    if not a or len(a) % 2:
        sys.exit("쓰는 법: python3 -I tools/예시사진_넣기.py <credits.json> <사진 폴더> [<credits2.json> <사진 폴더2> ...]")
    main(list(zip(a[::2], a[1::2])))
