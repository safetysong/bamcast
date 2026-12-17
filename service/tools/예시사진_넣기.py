# 사진이 없던 가게에 같은 음식 예시 사진 넣기(#129)
# 쓰는 법: python3 -I tools/예시사진_넣기.py <credits.json> <사진 폴더>
#   credits.json: {가게id: {by, site, lic, url(이용 조건 주소), page(사진 원본 쪽)}}
#   사진 폴더: <가게id>.jpg
# 하는 일: 사진을 가로 720px·jpg 품질 80으로 줄이고 사진 속 기록(EXIF)을 지워 public/img/x_<가게id>.jpg로 두고,
#   사진이 있는 가게만 public/app/expic.js에 적음(손님 화면이 사진 아래 「예시 사진: 찍은 사람 · 사이트 · 이용 조건」을 보임)
import json, os, sys, re
from PIL import Image

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
IMG = os.path.join(HERE, "public", "img")
OUT = os.path.join(HERE, "public", "app", "expic.js")
OK_LIC = re.compile(r"^(CC0|CC BY(-SA)? \d\.\d|Public domain)$")


def main(cred_path, pic_dir):
    cred = json.load(open(cred_path, encoding="utf-8"))
    out, skip = {}, []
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
        out[sid] = {"pic": f"x_{sid}", "by": str(c.get("by", "")).strip()[:60], "site": str(c.get("site", "")).strip()[:40], "lic": lic, "url": url.replace("http://", "https://", 1)}
    head = "// tools/예시사진_넣기.py가 만든 파일(손으로 고치지 않음): 가게 id → 예시 사진 파일과 출처\n"
    open(OUT, "w", encoding="utf-8").write(head + "export default " + json.dumps(out, ensure_ascii=False) + ";\n")
    print(f"넣음 {len(out)}곳, 뺌 {len(skip)}곳")
    for s in skip:
        print("  뺌", *s)


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
