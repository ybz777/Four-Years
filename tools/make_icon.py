"""Build the Four Years Windows icon from the existing book-mark identity."""

from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "build"
OUT.mkdir(exist_ok=True)

SIZE = 512
img = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
draw = ImageDraw.Draw(img)

draw.rounded_rectangle((16, 16, 496, 496), radius=96, fill=(34, 24, 22, 255))
draw.rounded_rectangle((112, 88, 400, 424), radius=18, fill=(231, 201, 138, 255))
draw.rectangle((148, 140, 236, 248), fill=(196, 85, 42, 255))
draw.rectangle((276, 140, 364, 248), fill=(60, 92, 138, 255))
draw.rectangle((168, 300, 344, 318), fill=(90, 62, 42, 255))
draw.rectangle((168, 340, 300, 356), fill=(90, 62, 42, 255))

png = OUT / "icon.png"
ico = OUT / "icon.ico"
img.save(png)
img.save(ico, sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])
print(png)
print(ico)
