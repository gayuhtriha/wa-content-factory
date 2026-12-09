#!/usr/bin/env python3
"""Helper Google Drive — WP-3A-3 bagian Drive (jabat tangan).

Membaca kredensial dari berkas .env repo (chmod 600, masuk .gitignore)
dan memakai alur refresh_token -> access_token untuk setiap panggilan.
Access token hanya hidup di memori proses ini; tidak pernah dicetak,
tidak pernah ditulis ke berkas. Nilai apa pun dari .env tidak pernah
dicetak di mana pun oleh skrip ini.

Perintah:
  python3 tools/drive.py folder-get
      Baca folder root (id, nama, mimeType).
  python3 tools/drive.py mkdir <nama>
      Buat subfolder di dalam folder root.
  python3 tools/drive.py upload <berkas-lokal> <id-folder-induk> [nama]
      Unggah satu berkas (multipart) ke folder induk.
  python3 tools/drive.py file-get <id-berkas>
      Baca metadata berkas (id, nama, mimeType, ukuran, induk).
  python3 tools/drive.py file-md5 <id-berkas>
      Unduh isi berkas dan cetak MD5-nya (untuk membandingkan dengan sumber).
  python3 tools/drive.py list <id-folder-induk>
      Daftar isi folder (tidak termasuk yang sudah dihapus).
  python3 tools/drive.py delete <id-berkas-atau-folder>
      Hapus berkas/folder (masuk sampah Drive).

Pemakaian uji jabat tangan (WP-3A-3):
  python3 tools/drive.py folder-get
  python3 tools/drive.py mkdir UJI-3A-20261205
  python3 tools/drive.py upload output/KAS-001_Part1/ig/slide-1.jpg <id-folder-uji>
  python3 tools/drive.py file-get <id-berkas>
  python3 tools/drive.py file-md5 <id-berkas>
  python3 tools/drive.py delete <id-berkas>
  python3 tools/drive.py delete <id-folder-uji>
"""
import argparse
import hashlib
import json
import os
import sys
import urllib.error
import urllib.parse
import urllib.request

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ENV_PATH = os.path.join(REPO, ".env")
TOKEN_URL = "https://oauth2.googleapis.com/token"
DRIVE_URL = "https://www.googleapis.com/drive/v3"
UPLOAD_URL = "https://www.googleapis.com/upload/drive/v3/files"


def _load_env(path):
    values = {}
    with open(path, encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, val = line.split("=", 1)
            values[key.strip()] = val.strip()
    return values


def _access_token(env):
    """Tukar refresh token menjadi access token (hanya di memori)."""
    data = urllib.parse.urlencode(
        {
            "refresh_token": env["GOOGLE_DRIVE_REFRESH_TOKEN"],
            "client_id": env["GOOGLE_DRIVE_CLIENT_ID"],
            "client_secret": env["GOOGLE_DRIVE_CLIENT_SECRET"],
            "grant_type": "refresh_token",
        }
    ).encode()
    req = urllib.request.Request(
        TOKEN_URL,
        data=data,
        headers={"Content-Type": "application/x-www-form-urlencoded"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=60) as resp:
            body = json.loads(resp.read().decode())
    except urllib.error.HTTPError as e:
        raise RuntimeError(
            f"penukaran refresh token gagal: HTTP {e.code} "
            f"{e.read().decode()[:200]}"
        )
    token = body.get("access_token")
    if not token:
        raise RuntimeError("penukaran refresh token gagal: tanpa access_token")
    return token


def _call(token, method, url, data=None, headers=None):
    req = urllib.request.Request(
        url, data=data, headers=headers or {}, method=method
    )
    req.add_header("Authorization", "Bearer " + token)
    try:
        with urllib.request.urlopen(req, timeout=60) as resp:
            raw = resp.read()
            return resp.status, json.loads(raw.decode()) if raw else {}
    except urllib.error.HTTPError as e:
        raw = e.read().decode()
        try:
            return e.code, json.loads(raw) if raw else {}
        except json.JSONDecodeError:
            return e.code, {"raw": raw[:200]}


def _multipart_metadata(media_bytes, metadata, mime):
    boundary = "----muse-drive-boundary-3a"
    meta = json.dumps(metadata).encode("utf-8")
    parts = [
        b"--" + boundary.encode() + b"\r\n",
        b"Content-Type: application/json; charset=UTF-8\r\n\r\n",
        meta + b"\r\n",
        b"--" + boundary.encode() + b"\r\n",
        f"Content-Type: {mime}\r\n\r\n".encode(),
        media_bytes + b"\r\n",
        b"--" + boundary.encode() + b"--\r\n",
    ]
    return b"".join(parts), "multipart/related; boundary=" + boundary


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description="Helper Google Drive WP-3A-3")
    sub = parser.add_subparsers(dest="command", required=True)

    sub.add_parser("folder-get", help="Baca folder root dari .env")

    p_mkdir = sub.add_parser("mkdir", help="Buat subfolder di folder root")
    p_mkdir.add_argument("name")

    p_up = sub.add_parser("upload", help="Unggah satu berkas ke folder induk")
    p_up.add_argument("local_path")
    p_up.add_argument("parent_id")
    p_up.add_argument("name", nargs="?")

    p_get = sub.add_parser("file-get", help="Baca metadata berkas")
    p_get.add_argument("file_id")

    p_md5 = sub.add_parser("file-md5", help="Unduh berkas, cetak MD5 isinya")
    p_md5.add_argument("file_id")

    p_list = sub.add_parser("list", help="Daftar isi folder")
    p_list.add_argument("parent_id")

    p_del = sub.add_parser("delete", help="Hapus berkas/folder")
    p_del.add_argument("file_id")

    args = parser.parse_args(argv)
    env = _load_env(ENV_PATH)
    for key in (
        "GOOGLE_DRIVE_CLIENT_ID",
        "GOOGLE_DRIVE_CLIENT_SECRET",
        "GOOGLE_DRIVE_REFRESH_TOKEN",
        "GOOGLE_DRIVE_ROOT_FOLDER_ID",
    ):
        if not env.get(key):
            print(f"BLOCKED: {key} kosong di .env")
            return 2
    root_id = env["GOOGLE_DRIVE_ROOT_FOLDER_ID"]
    token = _access_token(env)

    if args.command == "folder-get":
        st, body = _call(
            token,
            "GET",
            f"{DRIVE_URL}/files/{urllib.parse.quote(root_id)}"
            "?fields=id,name,mimeType",
        )
        print(json.dumps({"status": st, **body}, ensure_ascii=False))

    elif args.command == "mkdir":
        st, body = _call(
            token,
            "POST",
            f"{DRIVE_URL}/files?fields=id,name,mimeType,parents",
            data=json.dumps(
                {
                    "name": args.name,
                    "mimeType": "application/vnd.google-apps.folder",
                    "parents": [root_id],
                }
            ).encode(),
            headers={"Content-Type": "application/json"},
        )
        print(json.dumps({"status": st, **body}, ensure_ascii=False))

    elif args.command == "upload":
        with open(args.local_path, "rb") as f:
            media = f.read()
        name = args.name or os.path.basename(args.local_path)
        body_bytes, ctype = _multipart_metadata(
            media,
            {"name": name, "parents": [args.parent_id]},
            "image/jpeg" if name.lower().endswith((".jpg", ".jpeg"))
            else "application/octet-stream",
        )
        st, body = _call(
            token,
            "POST",
            f"{UPLOAD_URL}?uploadType=multipart"
            "&fields=id,name,mimeType,size,parents",
            data=body_bytes,
            headers={"Content-Type": ctype},
        )
        print(json.dumps({"status": st, **body}, ensure_ascii=False))

    elif args.command == "file-get":
        st, body = _call(
            token,
            "GET",
            f"{DRIVE_URL}/files/{urllib.parse.quote(args.file_id)}"
            "?fields=id,name,mimeType,size,parents",
        )
        print(json.dumps({"status": st, **body}, ensure_ascii=False))

    elif args.command == "file-md5":
        req = urllib.request.Request(
            f"{DRIVE_URL}/files/{urllib.parse.quote(args.file_id)}?alt=media",
            method="GET",
        )
        req.add_header("Authorization", "Bearer " + token)
        try:
            with urllib.request.urlopen(req, timeout=60) as resp:
                data = resp.read()
            print(json.dumps(
                {"status": resp.status,
                 "md5": hashlib.md5(data).hexdigest(),
                 "bytes": len(data)},
                ensure_ascii=False))
        except urllib.error.HTTPError as e:
            print(json.dumps(
                {"status": e.code, "error": e.read().decode()[:200]},
                ensure_ascii=False))

    elif args.command == "list":
        q = (
            f"'{args.parent_id}' in parents and trashed=false"
        )
        st, body = _call(
            token,
            "GET",
            f"{DRIVE_URL}/files?q={urllib.parse.quote(q)}"
            "&fields=files(id,name,mimeType)",
        )
        print(json.dumps({"status": st, **body}, ensure_ascii=False))

    elif args.command == "delete":
        st, body = _call(
            token,
            "DELETE",
            f"{DRIVE_URL}/files/{urllib.parse.quote(args.file_id)}",
        )
        print(json.dumps({"status": st, **body}, ensure_ascii=False))

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
