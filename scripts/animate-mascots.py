"""Regenerate the original-character banner GIFs (requires Pillow).
No new character artwork: only continuous subtle movement of the approved assets.
"""
from PIL import Image
from pathlib import Path
import math

brand = Path(__file__).resolve().parent.parent / "public" / "brand"
for name in ("yunzai-hero", "yunzai-recipe-pack", "yunzai-explore"):
    src = Image.open(brand / (name + ".webp")).convert("RGBA")
    src.thumbnail((346, 346), Image.Resampling.LANCZOS)
    w, h = src.size
    size = (w + 14, h + 14)
    frames = []
    palette = src.convert("RGB").quantize(colors=255, method=Image.Quantize.MEDIANCUT)
    pal = palette.getpalette()[:765] + [0, 0, 0]
    for i in range(32):
        breath = (1 - math.cos(i / 32 * math.tau)) * .5
        nw, nh = round(w * (1 + .009 * breath)), round(h * (1 + .012 * breath))
        pose = src.resize((nw, nh), Image.Resampling.LANCZOS)
        canvas = Image.new("RGBA", size)
        canvas.alpha_composite(pose, ((size[0] - nw) // 2, (size[1] - nh) // 2 - round(3 * breath)))
        frame = canvas.convert("RGB").quantize(palette=palette, dither=Image.Dither.NONE)
        frame.putpalette(pal)
        frame.paste(255, mask=canvas.getchannel("A").point(lambda a: 255 if a < 100 else 0))
        frame.info["transparency"] = 255
        frames.append(frame)
    out = brand / (name + "-motion.gif")
    frames[0].save(out, save_all=True, append_images=frames[1:], duration=80, loop=0, transparency=255, disposal=2, optimize=False)
    with Image.open(out) as gif:
        print(f"{out.name}: {gif.size}, {gif.n_frames} frames, {out.stat().st_size} bytes")
