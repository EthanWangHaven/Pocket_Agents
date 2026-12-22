"""Generate the Pocket Agents mark across Windows, Android, iOS and embedded web pages.

The mark is a white tile with a black pocket-shaped agent glyph. It is drawn from the
same 1024-coordinate geometry for every target so the desktop and phone icons stay
identical in shape.
"""
import argparse
import io
import math
import struct
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
ICO_SIZES = (16, 20, 24, 32, 40, 48, 64, 128, 256)
BLACK = (17, 17, 19, 255)
WHITE = (255, 255, 255, 255)
CLEAR = (0, 0, 0, 0)
LANCZOS = getattr(Image, "Resampling", Image).LANCZOS
NEAREST = getattr(Image, "Resampling", Image).NEAREST

# Shared 1024x1024 geometry.
CENTER_X, CENTER_Y = 512.0, 525.0
RADIUS = 340.0
POWER = 3.0
MOUTH = (325.0, 180.0, 699.0, 360.0, 115.0)
DOTS = ((425.0, 600.0), (599.0, 600.0))
DOT_RADIUS = 47.0
TOP_CUT = 205.0

# Android adaptive icon: fit the 680-unit face inside the 66dp safe circle.
# Keep the central mark 15% smaller than the old 56dp span so it breathes like
# the desktop/iOS brand tile without changing the white background.
SAFE_SPAN = 56.0
ANDROID_MARK_SCALE = 0.85
ANDROID_SCALE = SAFE_SPAN / (2.0 * RADIUS) * ANDROID_MARK_SCALE
ANDROID_TX = 54.0 - CENTER_X * ANDROID_SCALE
ANDROID_TY = 54.0 - CENTER_Y * ANDROID_SCALE


def squircle_points(cx=CENTER_X, cy=CENTER_Y, rx=RADIUS, ry=RADIUS, power=POWER, count=360):
    points = []
    for i in range(count):
        angle = 2.0 * math.pi * i / count
        ca, sa = math.cos(angle), math.sin(angle)
        x = cx + rx * math.copysign(abs(ca) ** (2.0 / power), ca)
        y = cy + ry * math.copysign(abs(sa) ** (2.0 / power), sa)
        points.append((x, y))
    return points


def rounded_rect_path(x1, y1, x2, y2, radius):
    return (
        f"M{x1:.2f},{y1:.2f} L{x2 - radius:.2f},{y1:.2f} "
        f"Q{x2:.2f},{y1:.2f} {x2:.2f},{y1 + radius:.2f} "
        f"L{x2:.2f},{y2 - radius:.2f} Q{x2:.2f},{y2:.2f} {x2 - radius:.2f},{y2:.2f} "
        f"L{x1 + radius:.2f},{y2:.2f} Q{x1:.2f},{y2:.2f} {x1:.2f},{y2 - radius:.2f} "
        f"L{x1:.2f},{y1 + radius:.2f} Q{x1:.2f},{y1:.2f} {x1 + radius:.2f},{y1:.2f} Z"
    )


def circle_path(cx, cy, radius):
    r = radius
    return (
        f"M{cx + r:.2f},{cy:.2f} A{r:.2f},{r:.2f} 0 1 0 {cx - r:.2f},{cy:.2f} "
        f"A{r:.2f},{r:.2f} 0 1 0 {cx + r:.2f},{cy:.2f} Z"
    )


def polygon_path(points, close=True):
    body = " ".join(f"L{x:.2f},{y:.2f}" for x, y in points)
    return f"M{points[0][0]:.2f},{points[0][1]:.2f} {body}" + (" Z" if close else "")


def icon_master(tile=True, small=False):
    """Draw at 2048px, then downsample for clean edges at every target size."""
    scale = 2.0
    side = 2048
    if tile:
        image = Image.new("RGBA", (side, side), CLEAR)
        ImageDraw.Draw(image).rounded_rectangle((0, 0, side - 1, side - 1), radius=460, fill=WHITE)
    else:
        image = Image.new("RGBA", (side, side), WHITE)

    draw = ImageDraw.Draw(image)
    face = [(x * scale, y * scale) for x, y in squircle_points()]
    draw.polygon(face, fill=BLACK)

    x1, y1, x2, y2, radius = MOUTH
    draw.rounded_rectangle(
        (x1 * scale, y1 * scale, x2 * scale, y2 * scale),
        radius=radius * scale,
        fill=WHITE,
    )

    dot_radius = DOT_RADIUS + (12.0 if small else 0.0)
    for cx, cy in DOTS:
        draw.ellipse(
            ((cx - dot_radius) * scale, (cy - dot_radius) * scale,
             (cx + dot_radius) * scale, (cy + dot_radius) * scale),
            fill=WHITE,
        )
    return image


def render_icon(size, tile=True, small=None):
    if small is None:
        small = size <= 24
    return icon_master(tile=tile, small=small).resize((size, size), LANCZOS)


def build_web_favicon(path):
    face = polygon_path(squircle_points())
    mouth = rounded_rect_path(*MOUTH)
    dots = " ".join(circle_path(cx, cy, DOT_RADIUS) for cx, cy in DOTS)
    lines = [
        '<svg xmlns="http://www.w3.org/2000/svg" width="180" height="180" viewBox="0 0 1024 1024" shape-rendering="geometricPrecision">',
        '  <title>Pocket Agents</title>',
        '  <rect x="0" y="0" width="1024" height="1024" rx="230" fill="#FFFFFF" stroke="#ECECF0" stroke-width="6"/>',
        f'  <path fill="#111113" d="{face}"/>',
        f'  <path fill="#FFFFFF" d="{mouth}"/>',
        f'  <path fill="#FFFFFF" d="{dots}"/>',
        '</svg>',
        '',
    ]
    path.write_text("\n".join(lines), encoding="utf-8", newline="\n")


def _vector_header():
    return [
        '<?xml version="1.0" encoding="utf-8"?>',
        '<vector xmlns:android="http://schemas.android.com/apk/res/android"',
        '    android:width="108dp" android:height="108dp" android:viewportWidth="108" android:viewportHeight="108">',
    ]


def _android_group_start():
    return (
        f'  <group android:scaleX="{ANDROID_SCALE:.6f}" android:scaleY="{ANDROID_SCALE:.6f}" '
        f'android:translateX="{ANDROID_TX:.6f}" android:translateY="{ANDROID_TY:.6f}">'
    )


def build_android_drawables(res):
    drawable = res / "drawable"
    drawable.mkdir(parents=True, exist_ok=True)

    background = _vector_header() + [
        '  <path android:fillColor="#FFFFFFFF" android:pathData="M0,0h108v108h-108z"/>',
        '</vector>',
        '',
    ]
    (drawable / "ic_launcher_background.xml").write_text("\n".join(background), encoding="utf-8", newline="\n")

    face = polygon_path(squircle_points())
    mouth = rounded_rect_path(*MOUTH)
    dots = " ".join(circle_path(cx, cy, DOT_RADIUS) for cx, cy in DOTS)
    foreground = _vector_header() + [
        _android_group_start(),
        f'    <path android:fillColor="#FF111113" android:pathData="{face}"/>',
        f'    <path android:fillColor="#FFFFFFFF" android:pathData="{mouth}"/>',
        f'    <path android:fillColor="#FFFFFFFF" android:pathData="{dots}"/>',
        '  </group>',
        '</vector>',
        '',
    ]
    (drawable / "ic_launcher_foreground.xml").write_text("\n".join(foreground), encoding="utf-8", newline="\n")

    # Monochrome layer: a clean open-pocket outline and two filled agent dots.
    points = squircle_points(count=720)
    inside = [y >= TOP_CUT for _, y in points]
    n = len(points)
    start = next(i for i in range(n) if inside[i] and not inside[(i - 1) % n])
    arc = []
    i = start
    while inside[i]:
        arc.append(points[i])
        i = (i + 1) % n
    arc = [(325.0, TOP_CUT)] + arc + [(699.0, TOP_CUT)]
    outline = polygon_path(arc, close=False)
    monochrome = _vector_header() + [
        _android_group_start(),
        f'    <path android:fillColor="#00000000" android:strokeColor="#FFFFFFFF" android:strokeWidth="34" '
        f'android:strokeLineCap="round" android:strokeLineJoin="round" android:pathData="{outline}"/>',
        f'    <path android:fillColor="#FFFFFFFF" android:pathData="{dots}"/>',
        '  </group>',
        '</vector>',
        '',
    ]
    (drawable / "ic_launcher_monochrome.xml").write_text("\n".join(monochrome), encoding="utf-8", newline="\n")


def _encode_ico_dib(img):
    w, h = img.size
    header = struct.pack("<IiiHHIIiiII", 40, w, h * 2, 1, 32, 0, 0, 0, 0, 0, 0)
    px = img.load()
    xor_rows = bytearray()
    and_stride = ((w + 31) // 32) * 4
    and_rows = bytearray()
    for y in range(h - 1, -1, -1):
        row_and = bytearray(and_stride)
        for x in range(w):
            r, g, b, a = px[x, y]
            xor_rows.extend((b, g, r, a))
            if a == 0:
                row_and[x // 8] |= 1 << (7 - (x % 8))
        and_rows.extend(row_and)
    return header + bytes(xor_rows) + bytes(and_rows)


def _encode_png(img):
    buf = io.BytesIO()
    img.convert("RGBA").save(buf, format="PNG", optimize=True)
    return buf.getvalue()


def build_ico(path):
    """Multi-size Windows ICO: 32-bit DIB for <=64px and PNG for 128/256px."""
    entries = []
    for size in ICO_SIZES:
        image = render_icon(size, tile=True, small=size <= 24)
        data = _encode_png(image) if size >= 128 else _encode_ico_dib(image)
        entries.append((size, data))

    count = len(entries)
    out = bytearray(struct.pack("<HHH", 0, 1, count))
    offset = 6 + count * 16
    for size, data in entries:
        dim = 0 if size >= 256 else size
        out.extend(struct.pack("<BBBBHHII", dim, dim, 0, 0, 1, 32, len(data), offset))
        offset += len(data)
    for _, data in entries:
        out.extend(data)
    path.write_bytes(bytes(out))


def _extract_ico_frames(ico_path):
    raw = ico_path.read_bytes()
    _, _, count = struct.unpack_from("<HHH", raw)
    frames = {}
    for i in range(count):
        w, h, _, _, _, bpp, sz, off = struct.unpack_from("<BBBBHHII", raw, 6 + i * 16)
        size = w or 256
        chunk = raw[off:off + sz]
        if chunk[:4] == b"\x89PNG":
            frames[size] = Image.open(io.BytesIO(chunk)).convert("RGBA")
        else:
            header_sz, bw, bh, _, bit_cnt = struct.unpack_from("<IiiHH", chunk)
            assert bit_cnt == 32 and bw == size and bh == size * 2
            image = Image.new("RGBA", (size, size))
            px = image.load()
            pos = header_sz
            for y in range(size - 1, -1, -1):
                for x in range(size):
                    b, g, r, a = chunk[pos:pos + 4]
                    px[x, y] = (r, g, b, a)
                    pos += 4
            frames[size] = image
    return frames


def _shape_mask(size, kind):
    ss = 4
    w = size * ss
    mask = Image.new("L", (w, w), 0)
    draw = ImageDraw.Draw(mask)
    if kind == "circle":
        draw.ellipse([0, 0, w - 1, w - 1], fill=255)
    elif kind == "rounded":
        draw.rounded_rectangle([0, 0, w - 1, w - 1], radius=w * 0.225, fill=255)
    elif kind == "squircle":
        pts = []
        half = w / 2.0
        for i in range(180):
            ang = 2 * math.pi * i / 180
            ca, sa = math.cos(ang), math.sin(ang)
            x = half + (half - 1) * math.copysign(abs(ca) ** 0.55, ca)
            y = half + (half - 1) * math.copysign(abs(sa) ** 0.55, sa)
            pts.append((x, y))
        draw.polygon(pts, fill=255)
    elif kind == "teardrop":
        draw.ellipse([0, 0, w - 1, w - 1], fill=255)
        draw.pieslice([0, 0, w - 1, w - 1], 0, 90, fill=255)
        draw.rectangle([w // 2, w // 2, w - 1, w - 1], fill=255)
        cr = int(round(w * 0.16))
        corner = Image.new("L", (w, w), 255)
        cdraw = ImageDraw.Draw(corner)
        cdraw.rectangle([w - cr, w - cr, w - 1, w - 1], fill=0)
        cdraw.pieslice([w - 2 * cr, w - 2 * cr, w - 1, w - 1], 0, 90, fill=255)
        mask = ImageChops.darker(mask, corner)
    return mask.resize((size, size), LANCZOS)


def _android_full(size):
    scale = size / 108.0
    image = Image.new("RGBA", (size, size), WHITE)
    draw = ImageDraw.Draw(image)
    face = [((ANDROID_TX + x * ANDROID_SCALE) * scale,
             (ANDROID_TY + y * ANDROID_SCALE) * scale) for x, y in squircle_points()]
    draw.polygon(face, fill=BLACK)
    x1, y1, x2, y2, radius = MOUTH
    draw.rounded_rectangle(
        ((ANDROID_TX + x1 * ANDROID_SCALE) * scale,
         (ANDROID_TY + y1 * ANDROID_SCALE) * scale,
         (ANDROID_TX + x2 * ANDROID_SCALE) * scale,
         (ANDROID_TY + y2 * ANDROID_SCALE) * scale),
        radius=radius * ANDROID_SCALE * scale,
        fill=WHITE,
    )
    for cx, cy in DOTS:
        r = DOT_RADIUS * ANDROID_SCALE * scale
        px = (ANDROID_TX + cx * ANDROID_SCALE) * scale
        py = (ANDROID_TY + cy * ANDROID_SCALE) * scale
        draw.ellipse((px - r, py - r, px + r, py + r), fill=WHITE)
    return image


def build_previews(out_dir, ico_path):
    out_dir.mkdir(parents=True, exist_ok=True)

    full = _android_full(432)
    visible = full.crop((72, 72, 360, 360))

    sheet = Image.new("RGBA", (1120, 620), (244, 246, 250, 255))
    draw = ImageDraw.Draw(sheet)
    draw.rectangle([0, 330, 1120, 620], fill=(22, 25, 34, 255))
    draw.text((36, 24), "Pocket Agents Android adaptive canvas (72dp visible / 66dp safe)", fill=(30, 41, 59, 255))

    shapes = [("Circle", "circle"), ("Squircle", "squircle"), ("Rounded", "rounded"), ("Teardrop", "teardrop")]
    for idx, (label, kind) in enumerate(shapes):
        x = 300 + idx * 196
        icon = visible.resize((160, 160), LANCZOS)
        mask = _shape_mask(160, kind)
        cropped = Image.new("RGBA", (160, 160), (0, 0, 0, 0))
        cropped.paste(icon, (0, 0), mask)
        sheet.alpha_composite(cropped, (x, 76))
        draw.text((x + 48, 46), label, fill=(30, 41, 59, 255))
        sheet.alpha_composite(cropped, (x, 388))
        draw.text((x + 48, 358), label, fill=(226, 232, 240, 255))

    for idx, (_, kind) in enumerate(shapes):
        small = visible.resize((60, 60), LANCZOS)
        mask = _shape_mask(60, kind)
        cropped = Image.new("RGBA", (60, 60), (0, 0, 0, 0))
        cropped.paste(small, (0, 0), mask)
        sheet.alpha_composite(cropped, (36 + (idx % 2) * 86, 404 + (idx // 2) * 86))

    android_preview = out_dir / "android-crop-preview.png"
    sheet.save(android_preview)

    frames = _extract_ico_frames(ico_path)
    win = Image.new("RGBA", (1120, 560), (243, 245, 249, 255))
    wdraw = ImageDraw.Draw(win)
    wdraw.rectangle([0, 290, 1120, 560], fill=(24, 27, 34, 255))
    wdraw.text((32, 20), "Pocket Agents Windows ICO extracted frames", fill=(30, 41, 59, 255))

    cx = 36
    for size in (16, 20, 24, 32, 48, 64):
        image = frames[size]
        win.alpha_composite(image, (cx, 120 - size // 2))
        wdraw.text((cx, 168), f"{size}px", fill=(51, 65, 85, 255))
        win.alpha_composite(image, (cx, 410 - size // 2))
        wdraw.text((cx, 458), f"{size}px", fill=(203, 213, 225, 255))
        cx += max(size, 36) + 26

    for bx, label, image in ((520, "16x16", frames[16].resize((160, 160), NEAREST)),
                             (720, "32x32", frames[32].resize((160, 160), NEAREST)),
                             (920, "256x256", frames[256].resize((160, 160), LANCZOS))):
        wdraw.text((bx, 48), label, fill=(30, 41, 59, 255))
        win.alpha_composite(image, (bx, 76))
        wdraw.text((bx, 318), label, fill=(226, 232, 240, 255))
        win.alpha_composite(image, (bx, 346))

    frames[16].save(out_dir / "windows-16px.png")
    frames[32].save(out_dir / "windows-32px.png")
    windows_preview = out_dir / "windows-16-32-preview.png"
    win.save(windows_preview)
    return android_preview, windows_preview


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--preview", type=Path, default=None, help="Write Android crop and Windows icon previews to this folder")
    args = parser.parse_args()

    ico_path = ROOT / "agent-windows" / "remote-ai.ico"
    build_ico(ico_path)
    build_web_favicon(ROOT / "web" / "favicon.svg")
    build_android_drawables(ROOT / "android" / "res")
    ios = ROOT / "ios/Resources/Assets.xcassets/AppIcon.appiconset/AppIcon-1024.png"
    render_icon(1024, tile=False).convert("RGB").save(ios)
    render_icon(180, tile=False).convert("RGB").save(ROOT / "web/apple-touch-icon.png")
    print("Generated Pocket Agents Windows, Android, iOS and web icons.")

    if args.preview:
        android_preview, windows_preview = build_previews(args.preview, ico_path)
        print(f"Previews saved: {android_preview}, {windows_preview}")


if __name__ == "__main__":
    main()