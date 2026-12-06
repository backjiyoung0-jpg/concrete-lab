# 점검 스크립트(tests/site-check.js)가 저장한 애니메이션 프레임을 GIF로 변환
# 실행: python tests/make_gif.py <프레임 폴더> <출력.gif> <최대 폭px>   (Pillow 필요)
import json, sys, os, glob
from PIL import Image
src, out, width = sys.argv[1], sys.argv[2], int(sys.argv[3])
files = sorted(glob.glob(os.path.join(src, "*.png")))
times = json.load(open(os.path.join(src, "times.json")))
frames = []
for f in files:
    raw = Image.open(f).convert("RGBA")
    im = Image.new("RGB", raw.size, (247, 246, 242))
    im.paste(raw, mask=raw.split()[3])
    if os.path.exists(os.path.join(src, "clip.json")):
        c = json.load(open(os.path.join(src, "clip.json")))
        im = im.crop((c["x"], c["y"], c["x"] + c["width"], c["y"] + c["height"]))
    if im.width > width:
        im = im.resize((width, round(im.height * width / im.width)), Image.LANCZOS)
    frames.append(im.quantize(colors=128, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE))
durs = [max(20, times[i+1]-times[i]) for i in range(len(times)-1)] + [1600]
frames[0].save(out, save_all=True, append_images=frames[1:], duration=durs, loop=0, optimize=True)
print(out, len(frames), os.path.getsize(out)//1024, "KB")
