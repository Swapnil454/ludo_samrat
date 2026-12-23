"""
Generates cohesive, 4x supersampled, glossy 3D-shaded mobile game UI button & icon assets
for the LUDO सम्राट Home Page into mobile/src/assets/home/ (zero Android emojis, zero watermarks).
"""
import math
import os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

OUT_DIR = r"d:\projects\mobile_Ludo\mobile\src\assets\home"
os.makedirs(OUT_DIR, exist_ok=True)

# Pick a bold rounded/heavy Windows font available on the machine for crisp arcade labels
def load_bold_font(size):
    candidates = [
        r"C:\Windows\Fonts\ariblk.ttf",      # Arial Black (ultra chunky arcade!)
        r"C:\Windows\Fonts\impact.ttf",
        r"C:\Windows\Fonts\segoeuib.ttf",
        r"C:\Windows\Fonts\arialbd.ttf",
    ]
    for p in candidates:
        if os.path.exists(p):
            return ImageFont.truetype(p, size)
    return ImageFont.load_default()

def load_cond_font(size):
    candidates = [
        r"C:\Windows\Fonts\impact.ttf",
        r"C:\Windows\Fonts\ariblk.ttf",
        r"C:\Windows\Fonts\arialbd.ttf",
    ]
    for p in candidates:
        if os.path.exists(p):
            return ImageFont.truetype(p, size)
    return ImageFont.load_default()

def v_grad(w, h, c_top, c_bot):
    y = np.linspace(0.0, 1.0, h, dtype=np.float32)[:, None, None]
    ct = np.array(c_top, dtype=np.float32)[None, None, :]
    cb = np.array(c_bot, dtype=np.float32)[None, None, :]
    arr = ct * (1.0 - y) + cb * y
    return Image.fromarray(np.clip(np.broadcast_to(arr, (h, w, 4)), 0, 255).astype(np.uint8), "RGBA")

def r_grad(w, h, cx, cy, radius, c_in, c_out):
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    d = np.clip(np.sqrt((xx - cx) ** 2 + (yy - cy) ** 2) / radius, 0.0, 1.0)[..., None]
    ci = np.array(c_in, dtype=np.float32)[None, None, :]
    co = np.array(c_out, dtype=np.float32)[None, None, :]
    return Image.fromarray(np.clip(ci * (1.0 - d) + co * d, 0, 255).astype(np.uint8), "RGBA")

def round_mask(w, h, r):
    m = Image.new("L", (w, h), 0)
    ImageDraw.Draw(m).rounded_rectangle([0, 0, w - 1, h - 1], radius=r, fill=255)
    return m

def draw_outlined_text(draw, cx, cy, text, font, fill, stroke, stroke_w, shadow_off=4):
    bbox = draw.textbbox((0, 0), text, font=font, stroke_width=stroke_w)
    tw = bbox[2] - bbox[0]
    th = bbox[3] - bbox[1]
    x = cx - tw / 2 - bbox[0]
    y = cy - th / 2 - bbox[1]
    if shadow_off > 0:
        draw.text((x, y + shadow_off), text, font=font, fill=(65, 32, 0, 200), stroke_width=stroke_w, stroke_fill=(65, 32, 0, 180))
    draw.text((x, y), text, font=font, fill=fill, stroke_width=stroke_w, stroke_fill=stroke)

def draw_gold_phone(canvas, cx, cy, w, h, angle_deg, show_vs=False):
    pw, ph = int(w * 1.4), int(h * 1.4)
    p = Image.new("RGBA", (pw, ph), (0, 0, 0, 0))
    d = ImageDraw.Draw(p)
    x0, y0 = (pw - w) // 2, (ph - h) // 2
    # Shadow rim
    d.rounded_rectangle([x0 - 4, y0 - 2, x0 + w + 4, y0 + h + 6], radius=w // 5, fill=(24, 14, 2, 230))
    # Metallic gold casing
    body = v_grad(w, h, (255, 236, 128, 255), (202, 132, 10, 255))
    p.paste(body, (x0, y0), round_mask(w, h, w // 5))
    # Dark inner glass screen
    pad = max(6, w // 9)
    sw, sh = w - pad * 2, h - pad * 2 - pad // 2
    screen = v_grad(sw, sh, (42, 92, 168, 255), (14, 34, 72, 255))
    p.paste(screen, (x0 + pad, y0 + pad), round_mask(sw, sh, max(4, w // 12)))
    # Top speaker dot
    d.ellipse([x0 + w // 2 - 4, y0 + pad // 2 - 2, x0 + w // 2 + 4, y0 + pad // 2 + 6], fill=(95, 58, 4, 255))
    # Bottom home dot
    d.ellipse([x0 + w // 2 - 6, y0 + h - pad - 4, x0 + w // 2 + 6, y0 + h - pad + 8], fill=(255, 236, 150, 255))
    # Screen gloss slash
    gloss = Image.new("RGBA", (pw, ph), (0, 0, 0, 0))
    ImageDraw.Draw(gloss).polygon([
        (x0 + pad, y0 + pad),
        (x0 + pad + int(sw * 0.65), y0 + pad),
        (x0 + pad + int(sw * 0.18), y0 + pad + sh),
        (x0 + pad, y0 + pad + sh),
    ], fill=(255, 255, 255, 52))
    p.alpha_composite(gloss)
    if show_vs:
        font = load_cond_font(int(sw * 0.66))
        draw_outlined_text(ImageDraw.Draw(p), x0 + w / 2, y0 + pad + sh / 2, "VS", font, (255, 224, 96, 255), (72, 34, 0, 255), max(4, w // 18), shadow_off=4)
    rot = p.rotate(angle_deg, resample=Image.Resampling.BICUBIC, expand=True)
    canvas.alpha_composite(rot, (int(cx - rot.width / 2), int(cy - rot.height / 2)))

def draw_snow_cap(card_w, card_h, cap_y_top, heavy_right=False, heavy_left=False):
    layer = Image.new("RGBA", (card_w, card_h), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    # Soft pale ice-blue shadow lip beneath snow
    sh_lobes = []
    # Main undulating snow wave across top edge
    n = 11
    for i in range(n + 1):
        t = i / n
        lx = int(t * card_w)
        wave = 0.032 * card_h * (0.5 + 0.5 * math.sin(t * math.pi * 4.5 + 0.4))
        if heavy_right and t > 0.62:
            wave += (t - 0.62) * 0.24 * card_h
        if heavy_left and t < 0.38:
            wave += (0.38 - t) * 0.24 * card_h
        # Slight edge drip on sides
        if i in (0, n):
            wave += 0.08 * card_h
        sh_lobes.append((lx, int(cap_y_top + 38 + wave)))
    pts_sh = [(0, 0), (card_w, 0)] + list(reversed(sh_lobes))
    d.polygon(pts_sh, fill=(166, 214, 248, 255))
    # Fluffy bright white overlapping snow puffs
    puff_positions = [
        (0.05, 26, 46), (0.16, 22, 52), (0.29, 25, 48), (0.43, 21, 46),
        (0.57, 23, 48), (0.71, 21, 50), (0.84, 24, 52), (0.95, 28, 48),
    ]
    for fx, ry_off, rad in puff_positions:
        px = int(fx * card_w)
        py = int(cap_y_top + ry_off)
        rr = rad
        if heavy_right and fx > 0.72:
            rr = int(rad * 1.38)
            py += 16
        if heavy_left and fx < 0.28:
            rr = int(rad * 1.38)
            py += 16
        d.ellipse([px - rr, py - rr + 8, px + rr, py + rr + 8], fill=(176, 220, 250, 255))
        d.ellipse([px - rr, py - rr, px + rr, py + rr], fill=(250, 253, 255, 255))
    # Smooth white crown fill at very top
    d.rectangle([0, 0, card_w, cap_y_top + 28], fill=(252, 254, 255, 255))
    # Soft glossy white sheen band
    d.ellipse([-card_w // 4, -22, card_w + card_w // 4, cap_y_top + 22], fill=(255, 255, 255, 255))
    return layer

def make_mode_card(filename, w_out, h_out, label, font_sz, art_fn, heavy_right=False, heavy_left=False):
    # Full canvas allows 3D artwork to burst above the snow rim!
    cw, ch = w_out * 2, h_out * 2
    card_top = int(ch * 0.23)
    card_h = ch - card_top - 22
    card_w = cw - 32
    cx0 = 16
    rad = 48

    canvas = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))

    # Drop shadow beneath card
    sh = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    ImageDraw.Draw(sh).rounded_rectangle([cx0 + 2, card_top + 14, cx0 + card_w - 2, card_top + card_h + 12], radius=rad, fill=(0, 10, 32, 165))
    sh = sh.filter(ImageFilter.GaussianBlur(10))
    canvas.alpha_composite(sh)

    # Outer sculpted metallic gold bevel rim
    gold_rim = v_grad(card_w, card_h, (255, 232, 118, 255), (176, 108, 6, 255))
    canvas.paste(gold_rim, (cx0, card_top), round_mask(card_w, card_h, rad))

    # Inner card body inset
    b = 10
    iw, ih = card_w - b * 2, card_h - b * 2
    ix0, iy0 = cx0 + b, card_top + b
    inner = Image.new("RGBA", (iw, ih), (0, 0, 0, 0))
    # Glossy royal blue upper body
    blue_bg = v_grad(iw, ih, (26, 112, 214, 255), (6, 46, 116, 255))
    inner.alpha_composite(blue_bg)
    # Center luminous spotlight inside blue cavity
    spot = r_grad(iw, ih, iw * 0.5, ih * 0.34, iw * 0.55, (72, 168, 255, 115), (0, 0, 0, 0))
    inner.alpha_composite(spot)

    # Fluffy sculpted snow cap draped along top inside border
    snow = draw_snow_cap(iw, ih, 10, heavy_right=heavy_right, heavy_left=heavy_left)
    inner.alpha_composite(snow)

    # Thick chunky beveled golden-amber lower bar
    bar_h = int(ih * 0.34)
    bar_y = ih - bar_h
    bar_shadow = Image.new("RGBA", (iw, bar_h + 8), (112, 58, 0, 220))
    inner.alpha_composite(bar_shadow, (0, bar_y - 4))
    gold_bar = v_grad(iw, bar_h, (255, 228, 96, 255), (242, 162, 12, 255))
    inner.alpha_composite(gold_bar, (0, bar_y))
    # Bright gloss highlight lip on top edge of gold bar
    ImageDraw.Draw(inner).rectangle([0, bar_y, iw, bar_y + 6], fill=(255, 248, 190, 210))
    # Rich dark-gold bottom bevel shade
    ImageDraw.Draw(inner).rectangle([0, ih - 12, iw, ih], fill=(184, 108, 2, 235))

    canvas.paste(inner, (ix0, iy0), round_mask(iw, ih, rad - 8))

    # Draw custom 3D artwork OVER the card (can burst joyfully above the snow rim!)
    art_fn(canvas, cx0 + card_w / 2, card_top + ih * 0.31, card_w, ih)

    # Crisp bold white-on-dark-outline embossed arcade label inside the bottom gold bar
    d = ImageDraw.Draw(canvas)
    font = load_cond_font(font_sz * 2)
    draw_outlined_text(
        d,
        cx0 + card_w / 2,
        iy0 + bar_y + bar_h * 0.50,
        label,
        font,
        fill=(255, 255, 255, 255),
        stroke=(34, 18, 4, 255),
        stroke_w=8,
        shadow_off=5,
    )

    out = canvas.resize((w_out, h_out), Image.Resampling.LANCZOS)
    p = os.path.join(OUT_DIR, filename)
    out.save(p, optimize=True)
    print(f"SAVED {filename}: {out.size} ({os.path.getsize(p)} bytes)")

# ---- Custom 3D Artwork Callbacks ----
def art_online(canvas, cx, cy, cw, ih):
    # Subtle dotted golden arc linking phones
    d = ImageDraw.Draw(canvas)
    for t in np.linspace(0.18, 0.82, 11):
        px = cx + (t - 0.5) * cw * 0.70
        py = cy + 32 + 26 * math.sin(t * math.pi)
        d.ellipse([px - 5, py - 5, px + 5, py + 5], fill=(255, 224, 102, 240))
    # Glossy 3D Earth globe bursting above snow cap
    gr = int(cw * 0.22)
    gx, gy = cx, cy - 30
    globe = Image.new("RGBA", (gr * 2 + 20, gr * 2 + 20), (0, 0, 0, 0))
    gd = ImageDraw.Draw(globe)
    ocean = r_grad(gr * 2, gr * 2, gr * 0.72, gr * 0.65, gr * 1.25, (72, 198, 255, 255), (14, 72, 196, 255))
    # Stylized green continents inside circle
    cd = ImageDraw.Draw(ocean)
    cd.ellipse([int(gr * 0.18), int(gr * 0.35), int(gr * 0.95), int(gr * 1.05)], fill=(48, 204, 88, 255))
    cd.ellipse([int(gr * 0.92), int(gr * 0.72), int(gr * 1.72), int(gr * 1.55)], fill=(38, 182, 76, 255))
    cd.ellipse([int(gr * 1.05), int(gr * 0.18), int(gr * 1.65), int(gr * 0.68)], fill=(62, 218, 98, 255))
    cd.ellipse([int(gr * 0.38), int(gr * 1.28), int(gr * 0.88), int(gr * 1.72)], fill=(42, 192, 82, 255))
    # Specular globe gloss highlight
    gd.ellipse([10, 10, gr * 2 + 10, gr * 2 + 10], fill=(10, 32, 88, 235))
    globe.paste(ocean, (10, 10), round_mask(gr * 2, gr * 2, gr))
    gd.ellipse([10 + int(gr * 0.32), 10 + int(gr * 0.2), 10 + int(gr * 0.95), 10 + int(gr * 0.56)], fill=(255, 255, 255, 110))
    canvas.alpha_composite(globe, (int(gx - globe.width / 2), int(gy - globe.height / 2)))
    # Two flanking tilted golden smartphones
    draw_gold_phone(canvas, cx - cw * 0.30, cy + 28, int(cw * 0.20), int(cw * 0.28), 16)
    draw_gold_phone(canvas, cx + cw * 0.30, cy + 28, int(cw * 0.20), int(cw * 0.28), -16)

def draw_pin(canvas, cx, cy, size, c_light, c_dark, angle_deg):
    pw = int(size * 1.6)
    p = Image.new("RGBA", (pw, pw), (0, 0, 0, 0))
    d = ImageDraw.Draw(p)
    r = size * 0.44
    px, py = pw / 2, pw * 0.38
    # Dark border silhouette
    d.polygon([(px - r * 0.95, py + r * 0.3), (px + r * 0.95, py + r * 0.3), (px, py + size * 0.92)], fill=(18, 22, 34, 240))
    d.ellipse([px - r - 4, py - r - 4, px + r + 4, py + r + 4], fill=(18, 22, 34, 240))
    # Main glossy pin
    d.polygon([(px - r * 0.85, py + r * 0.25), (px + r * 0.85, py + r * 0.25), (px, py + size * 0.82)], fill=c_dark)
    d.ellipse([px - r, py - r, px + r, py + r], fill=c_light)
    # White center ring
    ir = r * 0.46
    d.ellipse([px - ir, py - ir, px + ir, py + ir], fill=(248, 252, 255, 255))
    d.ellipse([px - ir * 0.55, py - ir * 0.55, px + ir * 0.55, py + ir * 0.55], fill=c_dark)
    rot = p.rotate(angle_deg, resample=Image.Resampling.BICUBIC, expand=True)
    canvas.alpha_composite(rot, (int(cx - rot.width / 2), int(cy - rot.height / 2)))

def art_teamup(canvas, cx, cy, cw, ih):
    # Radiant soft aura behind sword
    aura = r_grad(220, 220, 110, 110, 108, (255, 238, 130, 150), (255, 210, 60, 0))
    canvas.alpha_composite(aura, (int(cx - 110), int(cy - 125)))
    # Flanking colored teardrop pawns
    draw_pin(canvas, cx - cw * 0.31, cy + 4, int(cw * 0.22), (62, 214, 112, 255), (22, 138, 62, 255), 14)
    draw_pin(canvas, cx - cw * 0.21, cy + 20, int(cw * 0.20), (88, 174, 255, 255), (28, 96, 198, 255), 8)
    draw_pin(canvas, cx + cw * 0.31, cy + 4, int(cw * 0.22), (255, 92, 92, 255), (186, 24, 34, 255), -14)
    draw_pin(canvas, cx + cw * 0.21, cy + 20, int(cw * 0.20), (255, 224, 72, 255), (208, 138, 8, 255), -8)
    # Upright gleaming silver-and-gold sword
    sw, sh = 110, 240
    s = Image.new("RGBA", (sw, sh), (0, 0, 0, 0))
    sd = ImageDraw.Draw(s)
    # Blade outline + dual-tone gleaming steel blade
    sd.polygon([(55, 6), (78, 48), (74, 162), (36, 162), (32, 48)], fill=(38, 48, 72, 255))
    sd.polygon([(55, 16), (72, 50), (68, 158), (55, 158)], fill=(238, 246, 255, 255))
    sd.polygon([(55, 16), (38, 50), (42, 158), (55, 158)], fill=(168, 196, 228, 255))
    # Crossguard gold bar
    sd.rounded_rectangle([14, 154, 96, 178], radius=10, fill=(92, 50, 0, 255))
    sd.rounded_rectangle([18, 158, 92, 174], radius=8, fill=(255, 214, 62, 255))
    # Ruby-red handle + gold pommel
    sd.rounded_rectangle([42, 176, 68, 214], radius=8, fill=(178, 42, 42, 255), outline=(72, 20, 14, 255), width=4)
    sd.ellipse([38, 206, 72, 236], fill=(255, 206, 52, 255), outline=(92, 50, 0, 255), width=4)
    canvas.alpha_composite(s, (int(cx - sw / 2), int(cy - 135)))

def draw_glossy_heart(canvas, cx, cy, size, angle_deg):
    hw = int(size * 1.45)
    h = Image.new("RGBA", (hw, hw), (0, 0, 0, 0))
    d = ImageDraw.Draw(h)
    mx = hw / 2
    my = hw * 0.48
    pts = []
    for i in range(60):
        t = (i / 60) * 2 * math.pi
        hx = 16 * (math.sin(t) ** 3)
        hy = -(13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t))
        pts.append((mx + hx * size / 38, my + hy * size / 38))
    # Dark crimson outline
    d.polygon(pts, fill=(116, 10, 24, 255))
    inner_pts = [(mx + (x - mx) * 0.90, my + (y - my) * 0.90) for x, y in pts]
    d.polygon(inner_pts, fill=(238, 34, 48, 255))
    # Bright curved specular gloss highlight
    d.ellipse([int(mx - size * 0.30), int(my - size * 0.28), int(mx - size * 0.05), int(my - size * 0.04)], fill=(255, 198, 204, 185))
    rot = h.rotate(angle_deg, resample=Image.Resampling.BICUBIC, expand=True)
    canvas.alpha_composite(rot, (int(cx - rot.width / 2), int(cy - rot.height / 2)))

def art_friends(canvas, cx, cy, cw, ih):
    d = ImageDraw.Draw(canvas)
    for t in np.linspace(0.18, 0.82, 11):
        px = cx + (t - 0.5) * cw * 0.70
        py = cy + 32 + 26 * math.sin(t * math.pi)
        d.ellipse([px - 5, py - 5, px + 5, py + 5], fill=(255, 224, 102, 240))
    draw_glossy_heart(canvas, cx - 10, cy - 30, cw * 0.33, 14)
    draw_glossy_heart(canvas, cx + 30, cy - 2, cw * 0.22, -16)
    draw_gold_phone(canvas, cx - cw * 0.30, cy + 28, int(cw * 0.20), int(cw * 0.28), 16)
    draw_gold_phone(canvas, cx + cw * 0.30, cy + 28, int(cw * 0.20), int(cw * 0.28), -16)

def art_computer(canvas, cx, cy, cw, ih):
    draw_gold_phone(canvas, cx, cy + 24, int(cw * 0.27), int(cw * 0.36), 0, show_vs=True)

def art_passnplay(canvas, cx, cy, cw, ih):
    # Two stylized glossy golden seated silhouettes facing a tilted board diamond
    d = ImageDraw.Draw(canvas)
    # Central tilted gold diamond board
    bx, by = cx, cy + 44
    d.polygon([(bx, by - 22), (bx + 44, by), (bx, by + 22), (bx - 44, by)], fill=(70, 36, 0, 255))
    d.polygon([(bx, by - 16), (bx + 36, by), (bx, by + 16), (bx - 36, by)], fill=(255, 220, 74, 255))
    # Left & right stylized players (clean rounded head + torso + seated legs)
    for sign in (-1, 1):
        px = cx + sign * cw * 0.20
        py = cy + 8
        # Outline pass
        col_out = (12, 24, 52, 255)
        col_gold = (255, 214, 56, 255)
        d.ellipse([px - 28, py - 30, px + 28, py + 26], fill=col_out)
        d.rounded_rectangle([px - 32, py + 16, px + 32, py + 76], radius=18, fill=col_out)
        d.rounded_rectangle([px - 10 if sign == -1 else px - 58, py + 58, px + 58 if sign == -1 else px + 10, py + 82], radius=12, fill=col_out)
        # Golden fill
        d.ellipse([px - 22, py - 24, px + 22, py + 20], fill=col_gold)
        d.rounded_rectangle([px - 26, py + 22, px + 26, py + 70], radius=14, fill=col_gold)
        d.rounded_rectangle([px - 6 if sign == -1 else px - 52, py + 64, px + 52 if sign == -1 else px + 6, py + 76], radius=9, fill=col_gold)
        # Reaching forearm toward board
        arm_x1 = px + (-sign) * 20
        arm_x2 = px + (-sign) * 52
        d.line([(arm_x1, py + 34), (arm_x2, py + 44)], fill=col_out, width=18)
        d.line([(arm_x1, py + 34), (arm_x2, py + 44)], fill=col_gold, width=10)

# Generate the 5 hero snow-capped mode buttons!
make_mode_card("btn_online.png", 260, 250, "ONLINE", 24, art_online)
make_mode_card("btn_teamup.png", 260, 250, "TEAM UP", 22, art_teamup)
make_mode_card("btn_friends.png", 260, 250, "FRIENDS", 22, art_friends)
make_mode_card("btn_computer.png", 310, 240, "COMPUTER", 21, art_computer, heavy_right=True)
make_mode_card("btn_passnplay.png", 310, 240, "PASS N PLAY", 19, art_passnplay, heavy_left=True)

# 6. TOURNAMENT Golden Crowned Crest
def make_tournament():
    cw, ch = 560, 240
    canvas = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    d = ImageDraw.Draw(canvas)
    # Dark navy sculpted shield ring behind lettering
    d.ellipse([142, 42, 418, 224], fill=(247, 196, 67, 255), outline=(30, 18, 4, 255), width=6)
    d.ellipse([156, 56, 404, 210], fill=(10, 42, 94, 255))
    # Gleaming 3-point royal crown perched atop crest
    c_pts = [(220, 88), (206, 26), (252, 54), (280, 10), (308, 54), (354, 26), (340, 88)]
    d.polygon(c_pts, fill=(88, 42, 0, 255))
    c_in = [(228, 82), (218, 38), (254, 62), (280, 22), (306, 62), (342, 38), (332, 82)]
    d.polygon(c_in, fill=(255, 214, 52, 255))
    d.rounded_rectangle([224, 72, 336, 92], radius=8, fill=(242, 168, 12, 255), outline=(88, 42, 0, 255), width=4)
    # Center ruby gem
    d.ellipse([268, 50, 292, 74], fill=(238, 32, 54, 255), outline=(255, 232, 140, 255), width=3)
    # Banner backing strip behind text
    d.rounded_rectangle([22, 106, 538, 190], radius=18, fill=(8, 26, 64, 235), outline=(247, 196, 67, 255), width=6)
    # Bold tall gold condensed TOURNAMENT text
    font = load_cond_font(84)
    draw_outlined_text(d, cw / 2, 148, "TOURNAMENT", font, (255, 226, 92, 255), (28, 14, 2, 255), 10, shadow_off=6)
    out = canvas.resize((280, 120), Image.Resampling.LANCZOS)
    out.save(os.path.join(OUT_DIR, "btn_tournament.png"), optimize=True)
    print("SAVED btn_tournament.png")

make_tournament()

# 7. SEASON 1 | CLAIM Gold Ribbon Button
def make_season_claim():
    cw, ch = 560, 168
    canvas = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    # Outer glowing gold bevel bar
    bx0, by0, bw, bh = 88, 26, 444, 114
    sh = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    ImageDraw.Draw(sh).rounded_rectangle([bx0, by0 + 10, bx0 + bw, by0 + bh + 10], radius=24, fill=(0, 10, 32, 150))
    canvas.alpha_composite(sh.filter(ImageFilter.GaussianBlur(8)))

    rim = v_grad(bw, bh, (255, 240, 150, 255), (186, 108, 2, 255))
    canvas.paste(rim, (bx0, by0), round_mask(bw, bh, 22))
    bar = v_grad(bw - 16, bh - 16, (255, 234, 88, 255), (244, 168, 14, 255))
    canvas.paste(bar, (bx0 + 8, by0 + 8), round_mask(bw - 16, bh - 16, 16))
    d = ImageDraw.Draw(canvas)
    # Bold carved CLAIM label
    font_c = load_bold_font(62)
    draw_outlined_text(d, bx0 + bw * 0.62, by0 + bh * 0.50, "CLAIM", font_c, (255, 248, 200, 255), (146, 68, 0, 255), 7, shadow_off=4)

    # Overlapping Royal Purple/Gold SEASON 1 shield badge on left
    sx, sy = 104, 84
    s_pts = [(sx - 72, sy - 64), (sx + 72, sy - 64), (sx + 68, sy + 20), (sx, sy + 72), (sx - 68, sy + 20)]
    d.polygon(s_pts, fill=(247, 196, 67, 255), outline=(42, 18, 6, 255), width=6)
    si_pts = [(sx - 58, sy - 50), (sx + 58, sy - 50), (sx + 54, sy + 14), (sx, sy + 56), (sx - 54, sy + 14)]
    d.polygon(si_pts, fill=(108, 40, 214, 255))
    d.rounded_rectangle([sx - 80, sy - 58, sx + 80, sy - 16], radius=10, fill=(142, 56, 242, 255), outline=(255, 224, 112, 255), width=4)
    draw_outlined_text(d, sx, sy - 37, "SEASON", load_cond_font(30), (255, 255, 255, 255), (42, 12, 82, 255), 3, shadow_off=2)
    draw_outlined_text(d, sx, sy + 18, "1", load_bold_font(54), (255, 232, 110, 255), (42, 12, 82, 255), 5, shadow_off=3)

    out = canvas.resize((280, 84), Image.Resampling.LANCZOS)
    out.save(os.path.join(OUT_DIR, "btn_season_claim.png"), optimize=True)
    print("SAVED btn_season_claim.png")

make_season_claim()

# 8. Glossy SPIN Wheel on gold coins pile
def make_spin_wheel():
    cw, ch = 220, 220
    canvas = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    d = ImageDraw.Draw(canvas)
    cx, cy, R = 110, 92, 74
    d.ellipse([cx - R - 8, cy - R - 8, cx + R + 8, cy + R + 8], fill=(247, 196, 67, 255), outline=(88, 44, 0, 255), width=5)
    cols = [(245, 196, 32, 255), (32, 118, 224, 255)]
    for i in range(8):
        a0, a1 = i * 45, (i + 1) * 45
        d.pieslice([cx - R, cy - R, cx + R, cy + R], a0, a1, fill=cols[i % 2], outline=(255, 238, 160, 255), width=3)
    d.ellipse([cx - 32, cy - 32, cx + 32, cy + 32], fill=(255, 228, 92, 255), outline=(120, 62, 0, 255), width=4)
    draw_outlined_text(d, cx, cy, "SPIN", load_cond_font(26), (120, 56, 0, 255), (255, 255, 255, 255), 2, shadow_off=0)
    # Pointer triangle at top
    d.polygon([(cx - 14, cy - R - 12), (cx + 14, cy - R - 12), (cx, cy - R + 16)], fill=(238, 42, 54, 255), outline=(255, 232, 128, 255), width=3)
    # Pile of gold coins beneath
    for ox, oy in [(-42, 180), (-14, 186), (16, 184), (42, 178), (-26, 168), (2, 172), (28, 168)]:
        d.ellipse([cx + ox - 20, oy - 10, cx + ox + 20, oy + 12], fill=(198, 124, 8, 255), outline=(88, 44, 0, 255), width=3)
        d.ellipse([cx + ox - 18, oy - 14, cx + ox + 18, oy + 6], fill=(255, 224, 72, 255), outline=(146, 86, 0, 255), width=2)
    canvas.resize((128, 128), Image.Resampling.LANCZOS).save(os.path.join(OUT_DIR, "icon_spin.png"), optimize=True)
    print("SAVED icon_spin.png")

make_spin_wheel()

# 9. Quick-play Gold Coin Stack / FREE chest / Dice / Home / Event / Wallet / Store / Social crisp icons
def make_small_icon(name, draw_fn):
    s = 192
    img = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    draw_fn(ImageDraw.Draw(img), s)
    img.resize((96, 96), Image.Resampling.LANCZOS).save(os.path.join(OUT_DIR, name), optimize=True)
    print("SAVED", name)

def draw_coin(d, s):
    d.ellipse([16, 18, s - 16, s - 14], fill=(168, 94, 0, 255))
    d.ellipse([20, 14, s - 20, s - 22], fill=(255, 214, 48, 255), outline=(255, 246, 178, 255), width=6)
    d.ellipse([44, 38, s - 44, s - 46], fill=(238, 168, 16, 255), outline=(176, 102, 4, 255), width=4)

def draw_gem(d, s):
    pts_top = [(52, 44), (140, 44), (170, 82), (22, 82)]
    pts_bot = [(22, 82), (170, 82), (96, 162)]
    d.polygon(pts_top, fill=(138, 232, 255, 255), outline=(16, 92, 168, 255), width=5)
    d.polygon(pts_bot, fill=(36, 158, 246, 255), outline=(16, 92, 168, 255), width=5)
    d.polygon([(74, 44), (118, 44), (124, 82), (68, 82)], fill=(214, 248, 255, 255))
    d.polygon([(68, 82), (124, 82), (96, 162)], fill=(92, 206, 255, 255))

def draw_home(d, s):
    d.polygon([(96, 22), (22, 86), (170, 86)], fill=(242, 174, 24, 255), outline=(112, 58, 0, 255), width=6)
    d.rounded_rectangle([40, 80, 152, 166], radius=14, fill=(255, 246, 212, 255), outline=(112, 58, 0, 255), width=6)
    d.rounded_rectangle([72, 106, 120, 166], radius=10, fill=(245, 184, 34, 255), outline=(112, 58, 0, 255), width=4)
    # 4 mini Ludo window squares
    for wx, wy in [(80, 114), (100, 114), (80, 134), (100, 134)]:
        d.rectangle([wx, wy, wx + 12, wy + 12], fill=(255, 244, 184, 255))

def draw_event(d, s):
    d.rounded_rectangle([28, 44, 164, 164], radius=20, fill=(255, 255, 255, 255), outline=(28, 52, 104, 255), width=6)
    d.rounded_rectangle([28, 44, 164, 82], radius=16, fill=(238, 62, 72, 255), outline=(28, 52, 104, 255), width=6)
    d.rounded_rectangle([54, 26, 74, 62], radius=8, fill=(247, 196, 67, 255), outline=(88, 44, 0, 255), width=4)
    d.rounded_rectangle([118, 26, 138, 62], radius=8, fill=(247, 196, 67, 255), outline=(88, 44, 0, 255), width=4)
    draw_outlined_text(d, 96, 124, "★", load_bold_font(62), (247, 186, 28, 255), (146, 78, 0, 255), 3, shadow_off=2)

def draw_wallet(d, s):
    d.rounded_rectangle([24, 52, 168, 152], radius=22, fill=(142, 76, 18, 255), outline=(48, 22, 4, 255), width=6)
    d.rounded_rectangle([32, 60, 160, 144], radius=16, fill=(214, 132, 34, 255))
    d.rounded_rectangle([116, 86, 174, 122], radius=14, fill=(255, 214, 56, 255), outline=(88, 44, 0, 255), width=5)
    d.ellipse([130, 96, 148, 114], fill=(112, 58, 0, 255))

def draw_store(d, s):
    # Glossy 3D die + gold pawn
    d.rounded_rectangle([26, 66, 114, 154], radius=20, fill=(255, 255, 255, 255), outline=(36, 48, 72, 255), width=6)
    for px, py in [(48, 88), (92, 88), (70, 110), (48, 132), (92, 132)]:
        d.ellipse([px - 8, py - 8, px + 8, py + 8], fill=(24, 28, 36, 255))
    d.polygon([(114, 156), (168, 156), (150, 74), (132, 74)], fill=(255, 208, 46, 255), outline=(92, 50, 0, 255), width=5)
    d.ellipse([118, 34, 164, 80], fill=(255, 228, 92, 255), outline=(92, 50, 0, 255), width=5)

def draw_social(d, s):
    d.ellipse([22, 42, 126, 126], fill=(255, 255, 255, 255), outline=(28, 48, 92, 255), width=6)
    d.polygon([(40, 112), (32, 148), (68, 122)], fill=(255, 255, 255, 255), outline=(28, 48, 92, 255), width=5)
    d.ellipse([78, 66, 170, 142], fill=(255, 220, 62, 255), outline=(92, 50, 0, 255), width=6)
    d.polygon([(144, 130), (160, 162), (124, 138)], fill=(255, 220, 62, 255), outline=(92, 50, 0, 255), width=5)
    for dx in [54, 74, 94]:
        d.ellipse([dx - 5, 79, dx + 5, 89], fill=(72, 108, 172, 255))

def draw_gear(d, s):
    cx, cy = 96, 96
    for i in range(8):
        a = i * math.pi / 4
        gx = cx + math.cos(a) * 62
        gy = cy + math.sin(a) * 62
        d.ellipse([gx - 18, gy - 18, gx + 18, gy + 18], fill=(255, 255, 255, 255))
    d.ellipse([36, 36, 156, 156], fill=(242, 248, 255, 255))
    d.ellipse([66, 66, 126, 126], fill=(8, 42, 102, 255))

def draw_mail(d, s):
    d.rounded_rectangle([18, 44, 174, 148], radius=16, fill=(255, 214, 52, 255), outline=(120, 68, 0, 255), width=6)
    d.line([(24, 52), (96, 106), (168, 52)], fill=(120, 68, 0, 255), width=8)

def draw_cart(d, s):
    d.line([(24, 40), (50, 40), (66, 126), (154, 126), (170, 62), (56, 62)], fill=(255, 214, 52, 255), width=10)
    d.ellipse([66, 134, 94, 162], fill=(255, 228, 112, 255))
    d.ellipse([128, 134, 156, 162], fill=(255, 228, 112, 255))

def draw_chest(d, s):
    d.rounded_rectangle([24, 72, 168, 156], radius=16, fill=(214, 124, 16, 255), outline=(72, 34, 0, 255), width=6)
    d.rounded_rectangle([20, 46, 172, 92], radius=22, fill=(255, 198, 44, 255), outline=(72, 34, 0, 255), width=6)
    d.rectangle([82, 74, 110, 118], fill=(255, 236, 118, 255), outline=(72, 34, 0, 255), width=4)

def draw_target(d, s):
    d.ellipse([20, 20, 172, 172], fill=(238, 42, 54, 255), outline=(255, 255, 255, 255), width=6)
    d.ellipse([46, 46, 146, 146], fill=(255, 255, 255, 255))
    d.ellipse([70, 70, 122, 122], fill=(238, 42, 54, 255))
    d.ellipse([86, 86, 106, 106], fill=(255, 224, 72, 255))

def draw_crown_k(d, s):
    d.ellipse([22, 42, 170, 178], fill=(18, 22, 34, 255), outline=(247, 196, 67, 255), width=8)
    d.polygon([(56, 52), (48, 18), (80, 38), (96, 10), (112, 38), (144, 18), (136, 52)], fill=(255, 214, 52, 255), outline=(92, 50, 0, 255), width=4)
    draw_outlined_text(d, 96, 110, "D", load_bold_font(68), (255, 226, 92, 255), (56, 28, 0, 255), 4, shadow_off=3)

make_small_icon("icon_coin.png", draw_coin)
make_small_icon("icon_gem.png", draw_gem)
make_small_icon("nav_home.png", draw_home)
make_small_icon("nav_event.png", draw_event)
make_small_icon("nav_wallet.png", draw_wallet)
make_small_icon("nav_store.png", draw_store)
make_small_icon("nav_social.png", draw_social)
make_small_icon("top_gear.png", draw_gear)
make_small_icon("top_mail.png", draw_mail)
make_small_icon("top_cart.png", draw_cart)
make_small_icon("side_chest.png", draw_chest)
make_small_icon("side_target.png", draw_target)
make_small_icon("side_crown.png", draw_crown_k)

print("ALL HOME UI ASSETS GENERATED SUCCESSFULLY!")
