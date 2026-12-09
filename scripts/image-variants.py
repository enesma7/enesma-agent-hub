#!/usr/bin/env python3
"""Write WebP and AVIF siblings for large Hub photos. Originals stay in place."""
import json
import os
import subprocess
import tempfile
from concurrent.futures import ThreadPoolExecutor, as_completed
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
ASSETS = os.path.join(ROOT, "assets")
MIN_BYTES = 40_000
MAX_W = 1600
PHONE_W = 800

def candidates():
    out = []
    for dirpath, _, files in os.walk(ASSETS):
        for name in files:
            low = name.lower()
            if not low.endswith((".jpg", ".jpeg", ".png")):
                continue
            path = os.path.join(dirpath, name)
            if os.path.getsize(path) < MIN_BYTES:
                continue
            out.append(path)
    return out

def encode(src_path, dest_webp, dest_avif, width):
    ext = os.path.splitext(src_path)[1].lower()
    png = ext == ".png"
    webp_q = "90" if png else "78"
    avif_q = "62" if png else "52"
    cmd_webp = ["cwebp", "-q", webp_q, "-m", "4", "-quiet"]
    if png:
        cmd_webp += ["-alpha_q", "100"]
    if width:
        cmd_webp += ["-resize", str(width), "0"]
    cmd_webp += [src_path, "-o", dest_webp]
    subprocess.check_call(cmd_webp)
    with tempfile.NamedTemporaryFile(suffix=".png" if png else ".jpg", delete=False) as tmp:
        tmp_path = tmp.name
    try:
        if width:
            im = Image.open(src_path)
            w, h = im.size
            nh = max(1, round(h * width / w))
            im = im.resize((width, nh), Image.Resampling.LANCZOS)
            im.save(tmp_path, "PNG" if png else "JPEG", quality=90)
            avif_src = tmp_path
        else:
            avif_src = src_path
        cmd_avif = ["avifenc", "-s", "8", "-q", avif_q, "--jobs", "2", "-y", "420", avif_src, dest_avif]
        subprocess.check_call(cmd_avif, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    finally:
        if os.path.exists(tmp_path):
            os.remove(tmp_path)

def one(path):
    rel = os.path.relpath(path, ROOT).replace(os.sep, "/")
    im = Image.open(path)
    w, h = im.size
    im.close()
    stem, ext = os.path.splitext(path)
    flags = 0
    full_webp = stem + ".webp"
    full_avif = stem + ".avif"
    try:
        encode(path, full_webp, full_avif, MAX_W if w > MAX_W else 0)
        if os.path.getsize(full_webp) < os.path.getsize(path):
            flags |= 2
        else:
            os.remove(full_webp)
        if os.path.getsize(full_avif) < os.path.getsize(path):
            flags |= 1
        else:
            os.remove(full_avif)
    except subprocess.CalledProcessError:
        return rel, None
    phone = 0
    if w > PHONE_W + 80:
        phone_webp = stem + "-800.webp"
        phone_avif = stem + "-800.avif"
        try:
            encode(path, phone_webp, phone_avif, PHONE_W)
            if flags & 2:
                phone |= 4
            else:
                os.remove(phone_webp)
            if flags & 1:
                phone |= 4
            else:
                os.remove(phone_avif)
            if not (flags & 1) and os.path.exists(phone_avif):
                os.remove(phone_avif)
            if not (flags & 2) and os.path.exists(phone_webp):
                os.remove(phone_webp)
            if phone:
                flags |= 4
        except subprocess.CalledProcessError:
            pass
    if w > MAX_W:
        w = MAX_W
        h = max(1, round(h * MAX_W / Image.open(path).size[0]))
    if not flags:
        return rel, None
    return rel, [w, h, flags]

def main():
    files = candidates()
    manifest = {}
    with ThreadPoolExecutor(max_workers=6) as pool:
        futs = [pool.submit(one, path) for path in files]
        done = 0
        for fut in as_completed(futs):
            rel, info = fut.result()
            done += 1
            if info:
                manifest[rel] = info
            if done % 20 == 0:
                print(done, "/", len(files), flush=True)
    out = os.path.join(ROOT, "img-srcset.js")
    body = "window.ENESMA_SRC=" + json.dumps(manifest, separators=(",", ":")) + ";\n"
    with open(out, "w", encoding="utf-8") as fh:
        fh.write(body)
    precache = []
    for rel, info in sorted(manifest.items()):
        flags = info[2]
        stem = rel.rsplit(".", 1)[0]
        if flags & 4 and flags & 2:
            precache.append("/" + stem + "-800.webp")
        elif flags & 2:
            precache.append("/" + stem + ".webp")
    shell = [
        "/",
        "/index.html",
        "/app.css?v=45",
        "/app.js?v=60",
        "/badges.js?v=1",
        "/auth.js?v=3",
        "/config.js?v=3",
        "/content.js?v=30",
        "/img-srcset.js?v=1",
        "/sw-register.js?v=1",
        "/favicon-32.png",
        "/apple-touch-icon.png",
        "/assets/logo-white.webp",
        "/assets/logo-white.png",
        "/assets/hero-lockup.webp",
    ]
    seen = []
    for item in shell + precache:
        if item not in seen:
            seen.append(item)
    with open(os.path.join(ROOT, "precache-list.js"), "w", encoding="utf-8") as fh:
        fh.write("self.ENESMA_PRECACHE=" + json.dumps(seen) + ";\n")
    print("manifest", len(manifest), "precache", len(seen))

if __name__ == "__main__":
    main()
