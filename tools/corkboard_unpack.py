#!/usr/bin/env python3
"""코르크판 편집 화면에서 '파일로 저장'한 파일을 저장소의 판 자료와 이미지 파일로 풉니다.

사용법 (저장소 맨 위 폴더에서):
  python3 tools/corkboard_unpack.py 코르크판-20261225.json

결과:
  _data/corkboard.json            판 자료 (사진 위치, 기울기, 짧은 글, 선)
  assets/img/corkboard/photos/    파일 안에 담긴 사진

먼저 내용만 확인하려면 --check 를 붙입니다. 이때는 아무것도 쓰지 않습니다.
  python3 tools/corkboard_unpack.py 코르크판-20261225.json --check
"""
import argparse
import base64
import binascii
import json
import math
import os
import re
import sys

FORMAT = "raflippi-corkboard"
MIN_LEN, MAX_LEN = 1200, 200000
ID_RE = re.compile(r"^[A-Za-z0-9_-]{1,64}$")
PATH_RE = re.compile(r"^/assets/[A-Za-z0-9가-힣._/-]+\.(webp|png|jpe?g|gif)$", re.IGNORECASE)
DATA_RE = re.compile(r"^data:image/(webp|png|jpeg);base64,([A-Za-z0-9+/=]+)$")
HREF_RE = re.compile(r"^/(?!/)[^\\\s\"'<>]*$")
COLOR_RE = re.compile(r"^#[0-9a-fA-F]{6}$")
MAX_IMAGE_BYTES = 25 * 1024 * 1024


class Bad(Exception):
    pass


def is_num(v):
    return isinstance(v, (int, float)) and not isinstance(v, bool) and math.isfinite(v)


def safe_path(p):
    return isinstance(p, str) and bool(PATH_RE.match(p)) and ".." not in p and "//" not in p


def image_kind(raw):
    if raw[:4] == b"RIFF" and raw[8:12] == b"WEBP":
        return "webp"
    if raw[:8] == b"\x89PNG\r\n\x1a\n":
        return "png"
    if raw[:3] == b"\xff\xd8\xff":
        return "jpg"
    return None


def check(data, root):
    if not isinstance(data, dict):
        raise Bad("파일 내용이 코르크판 형식이 아닙니다.")
    if data.get("format") != FORMAT:
        raise Bad("코르크판 파일이 아닙니다.")
    if data.get("version", 1) != 1:
        raise Bad("알 수 없는 판 번호입니다.")
    if not is_num(data.get("length")):
        raise Bad("판 길이가 올바르지 않습니다.")
    photos_in, threads_in = data.get("photos"), data.get("threads")
    if not isinstance(photos_in, list) or not isinstance(threads_in, list):
        raise Bad("사진이나 선 목록이 없습니다.")
    if len(photos_in) > 400 or len(threads_in) > 2000:
        raise Bad("사진이나 선이 너무 많습니다.")

    ids = set()
    photos, files = [], {}
    for i, p in enumerate(photos_in, 1):
        if not isinstance(p, dict):
            raise Bad(f"{i}번째 사진 정보가 올바르지 않습니다.")
        pid = p.get("id")
        if not isinstance(pid, str) or not ID_RE.match(pid) or pid in ids:
            raise Bad(f"{i}번째 사진의 이름이 올바르지 않습니다.")
        ids.add(pid)
        src = p.get("src")
        if isinstance(src, str) and DATA_RE.match(src):
            m = DATA_RE.match(src)
            try:
                raw = base64.b64decode(m.group(2), validate=True)
            except (binascii.Error, ValueError):
                raise Bad(f"{i}번째 사진의 이미지 내용이 올바르지 않습니다.")
            if len(raw) > MAX_IMAGE_BYTES:
                raise Bad(f"{i}번째 사진이 너무 큽니다.")
            kind = image_kind(raw)
            if kind is None:
                raise Bad(f"{i}번째 사진이 이미지 파일이 아닙니다.")
            name = f"{pid}.{kind}"
            files[name] = raw
            out_src = f"/assets/img/corkboard/photos/{name}"
        elif safe_path(src):
            local = os.path.join(root, src.lstrip("/"))
            if not os.path.isfile(local):
                raise Bad(f"{i}번째 사진 파일이 저장소에 없습니다: {src}")
            out_src = src
        else:
            raise Bad(f"{i}번째 사진의 이미지 경로가 올바르지 않습니다.")
        if not (is_num(p.get("x")) and is_num(p.get("y")) and is_num(p.get("w"))):
            raise Bad(f"{i}번째 사진의 위치가 올바르지 않습니다.")
        rot = p.get("rot", 0)
        if not is_num(rot):
            raise Bad(f"{i}번째 사진의 기울기가 올바르지 않습니다.")
        caption = p.get("caption") or ""
        if not isinstance(caption, str) or len(caption) > 200:
            raise Bad(f"{i}번째 사진의 짧은 글이 올바르지 않습니다.")
        href = p.get("href") or ""
        if not isinstance(href, str) or (href and (not HREF_RE.match(href) or ".." in href)):
            raise Bad(f"{i}번째 사진의 기록 링크가 올바르지 않습니다.")
        photos.append({
            "id": pid, "src": out_src,
            "x": round(p["x"], 1), "y": round(min(1.2, max(-0.2, p["y"])), 4),
            "w": round(min(2000, max(40, p["w"])), 1), "rot": round(min(45, max(-45, rot)), 1),
            "caption": caption, "href": href,
        })

    threads, tids = [], set()
    for i, t in enumerate(threads_in, 1):
        if not isinstance(t, dict):
            raise Bad(f"{i}번째 선 정보가 올바르지 않습니다.")
        a, b = t.get("a"), t.get("b")
        if a not in ids or b not in ids or a == b:
            raise Bad(f"{i}번째 선이 없는 핀을 가리킵니다.")
        tid = t.get("id")
        if not (isinstance(tid, str) and ID_RE.match(tid) and tid not in tids):
            tid = f"t-{i}"
        tids.add(tid)
        color = t.get("color") if isinstance(t.get("color"), str) and COLOR_RE.match(t.get("color")) else "#a3241c"
        threads.append({"id": tid, "a": a, "b": b, "color": color})

    length = int(min(MAX_LEN, max(MIN_LEN, round(data["length"]))))
    return {"version": 1, "length": length, "photos": photos, "threads": threads}, files


def main():
    ap = argparse.ArgumentParser(description="코르크판 저장 파일을 저장소의 판 자료와 이미지로 풉니다.")
    ap.add_argument("file", help="편집 화면에서 '파일로 저장'한 파일")
    ap.add_argument("--root", default=os.path.dirname(os.path.dirname(os.path.abspath(__file__))), help="저장소 맨 위 폴더")
    ap.add_argument("--check", action="store_true", help="검사만 하고 파일은 쓰지 않습니다")
    args = ap.parse_args()

    root = os.path.abspath(args.root)
    if not os.path.isfile(os.path.join(root, "_config.yml")):
        print("저장소 맨 위 폴더를 찾지 못했습니다. --root 로 알려 주세요.", file=sys.stderr)
        return 2
    try:
        with open(args.file, encoding="utf-8") as f:
            data = json.load(f)
    except (OSError, ValueError) as e:
        print(f"파일을 읽지 못했습니다: {e}", file=sys.stderr)
        return 2
    try:
        board, files = check(data, root)
    except Bad as e:
        print(f"반영하지 않았습니다: {e}", file=sys.stderr)
        return 1

    if args.check:
        print(f"괜찮습니다. 사진 {len(board['photos'])}장, 선 {len(board['threads'])}개, 판 길이 {board['length']}.")
        return 0

    photo_dir = os.path.join(root, "assets", "img", "corkboard", "photos")
    os.makedirs(photo_dir, exist_ok=True)
    for name, raw in files.items():
        with open(os.path.join(photo_dir, name), "wb") as f:
            f.write(raw)
    data_path = os.path.join(root, "_data", "corkboard.json")
    with open(data_path, "w", encoding="utf-8") as f:
        json.dump(board, f, ensure_ascii=False, indent=2)
        f.write("\n")

    # 이번 판에서 쓰지 않게 된, 전에 풀어 둔 사진은 알려만 줍니다.
    used = {os.path.basename(p["src"]) for p in board["photos"] if p["src"].startswith("/assets/img/corkboard/photos/")}
    unused = sorted(n for n in os.listdir(photo_dir) if n not in used)
    print(f"반영했습니다. 사진 {len(board['photos'])}장, 선 {len(board['threads'])}개, 새 이미지 파일 {len(files)}개.")
    if unused:
        print("이번 판에서 쓰지 않는 이전 이미지: " + ", ".join(unused))
    print("로컬에서 확인한 뒤 저장소에 올려 주세요.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
