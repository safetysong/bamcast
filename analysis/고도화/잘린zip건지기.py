# 잘린 zip(.part)에서 끝까지 받힌 달 csv만 꺼내 새 zip으로 씀(이미 줄인 달은 건너뜀)
import struct, sys, os, zlib, zipfile
part, outzip, doned = sys.argv[1], sys.argv[2], sys.argv[3]
size = os.path.getsize(part); f = open(part, 'rb'); pos = 0; got = []
zo = None
while True:
    f.seek(pos); h = f.read(30)
    if len(h) < 30 or h[:4] != b'PK\x03\x04': break
    ver, flag, meth, t, d, crc, cs, us, nl, el = struct.unpack('<HHHHHIIIHH', h[4:30])
    raw = f.read(nl)
    try: name = raw.decode('cp949')
    except Exception: name = raw.decode('utf-8', 'replace')
    start = pos + 30 + nl + el; end = start + cs
    if flag & 8 or end > size or meth != 8: break
    ym = ''.join(c for c in os.path.basename(name) if c.isdigit())[:6]
    if not os.path.exists(os.path.join(doned, ym + '.pkl')):
        if zo is None: zo = zipfile.ZipFile(outzip + '.tmp', 'w', zipfile.ZIP_DEFLATED, compresslevel=1)
        dec = zlib.decompressobj(-15); c = 0; left = cs; f.seek(start)
        with zo.open(os.path.basename(name), 'w', force_zip64=True) as w:
            while left:
                b = f.read(min(left, 1 << 22)); left -= len(b)
                o = dec.decompress(b); c = zlib.crc32(o, c); w.write(o)
            o = dec.flush(); c = zlib.crc32(o, c); w.write(o)
        if c != crc: print('crc 틀림', name); sys.exit(1)
        got.append(ym)
    pos = end
if zo is not None:
    zo.close(); os.rename(outzip + '.tmp', outzip)
print('건짐', os.path.basename(part), got)
