"""
生成文章封面图（纯 Python，无第三方依赖）。

用法：
    python tools/make-cover.py [输出路径]

默认输出 assets/img/cover.png，1600x900 PNG。
图案：Primer 蓝色系对角渐变 + 48px 网格 + 斜向光带 + 左下同心圆弧。
上传到后台「媒体库」后即可设为文章封面。
"""
import math
import os
import struct
import sys
import zlib

W, H = 1600, 900

# 渐变端点：深靛蓝 → 云蓝
C1 = (13, 27, 61)
C2 = (37, 99, 235)
C3 = (125, 211, 252)


def lerp(a, b, t):
    return a + (b - a) * t


def clamp8(v):
    return 0 if v < 0 else (255 if v > 255 else int(v))


def build():
    buf = bytearray()
    for y in range(H):
        buf.append(0)  # PNG filter: None
        for x in range(W):
            # 对角渐变
            t = (x / W * 0.65 + y / H * 0.35)
            if t < 0.55:
                k = t / 0.55
                r, g, b = (lerp(C1[i], C2[i], k) for i in range(3))
            else:
                k = (t - 0.55) / 0.45
                r, g, b = (lerp(C2[i], C3[i], k) for i in range(3))

            # 右上角光晕
            dx = (x - W * 0.74) / (W * 0.42)
            dy = (y - H * 0.28) / (H * 0.60)
            glow = max(0.0, 1.0 - (dx * dx + dy * dy)) ** 2
            r = lerp(r, 255, glow * 0.42)
            g = lerp(g, 255, glow * 0.42)
            b = lerp(b, 255, glow * 0.34)

            # 细网格
            if x % 48 == 0 or y % 48 == 0:
                r = lerp(r, 255, 0.055)
                g = lerp(g, 255, 0.055)
                b = lerp(b, 255, 0.055)

            # 斜向光带
            d = (x * 0.72 + y * 0.69) % 420
            if 150 < d < 200:
                band = (1.0 - abs((d - 175) / 25.0)) * 0.10
                r = lerp(r, 255, band)
                g = lerp(g, 255, band)
                b = lerp(b, 255, band)

            # 左下同心圆弧
            cx, cy = W * 0.18, H * 1.06
            rr = math.hypot(x - cx, y - cy)
            if abs(((rr - 520) % 96) - 48) < 1.6:
                a = 0.16 * (1.0 - min(1.0, rr / (W * 0.72)))
                r = lerp(r, 255, a)
                g = lerp(g, 255, a)
                b = lerp(b, 255, a)

            buf.append(clamp8(r))
            buf.append(clamp8(g))
            buf.append(clamp8(b))
            buf.append(255)
    return bytes(buf)


def chunk(tag, data):
    return (struct.pack(">I", len(data)) + tag + data
            + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF))


def main():
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(root, "assets", "img", "cover.png")
    os.makedirs(os.path.dirname(out), exist_ok=True)
    raw = build()
    png = b"\x89PNG\r\n\x1a\n"
    png += chunk(b"IHDR", struct.pack(">IIBBBBB", W, H, 8, 6, 0, 0, 0))
    png += chunk(b"IDAT", zlib.compress(raw, 6))
    png += chunk(b"IEND", b"")
    with open(out, "wb") as f:
        f.write(png)
    print(f"WROTE {out} ({len(png)} bytes, {W}x{H})")


if __name__ == "__main__":
    main()
