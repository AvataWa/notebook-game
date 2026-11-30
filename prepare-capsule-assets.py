from pathlib import Path
from PIL import Image

root = Path(__file__).resolve().parent
out = root / 'steam-store' / 'capsule-shared'
out.mkdir(parents=True, exist_ok=True)

scene = Image.open(root / 'steam-store' / 'screenshots' / '02-four-color-finisher.jpg').convert('RGB')
# 仅保留真实战场，去掉 HUD、木桌边缘和操作提示。
battle = scene.crop((720, 190, 2130, 1370))
battle.save(out / 'battle-crop.jpg', quality=95, optimize=True)

sheet = Image.open(root / 'assets' / 'color-combo' / 'ring.png').convert('RGBA')
# 第四帧是完整且仍有手绘粗细变化的圆环。
ring = sheet.crop((384 * 3, 0, 384 * 4, 384))
ring.save(out / 'ring-frame.png', optimize=True)

for file in sorted(out.iterdir()):
    image = Image.open(file)
    print(f'{file}: {image.size}, {file.stat().st_size / 1024:.1f} KB')
