#!/usr/bin/env python3
"""Build a complete static, Ukrainian-only catalog from verified release artifacts."""
import argparse
import gzip
import hashlib
import json
import re
import shutil
import ssl
import subprocess
from pathlib import Path
from urllib.parse import quote
from zipfile import ZipFile

from google.protobuf import json_format

import index_pb2


def single(path, pattern):
    paths = list(path.glob(pattern))
    if len(paths) != 1 or not paths[0].stat().st_size:
        raise ValueError(f"{path}: expected one nonempty {pattern}, got {paths}")
    return paths[0]


def build(root: Path, out: Path, repo: str, signer: str, apksigner: str, aapt2: str):
    if not re.fullmatch(r"[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+", repo):
        raise ValueError("Bad GitHub repository")
    signer = signer.lower()
    if not re.fullmatch(r"[0-9a-f]{64}", signer):
        raise ValueError("Missing pinned SHA-256 certificate fingerprint")
    if out.exists():
        raise FileExistsError(out)
    out.mkdir()
    for directory in ("apk", "jar", "icon"):
        (out / directory).mkdir()
    base = f"https://raw.githubusercontent.com/{repo}/repo"
    catalog = index_pb2.Index(name="МанґаСіч", badgeLabel="СІЧ", signingKey=signer)
    catalog.contact.website = f"https://github.com/{repo}"
    packages, ids, sizes = set(), set(), []
    modules = sorted(path.parent for path in (root / "src/uk").glob("*/build.gradle.kts"))
    if not modules:
        raise ValueError("No Ukrainian modules found")
    for module in modules:
        build_dir = module / "build"
        info = json.loads((build_dir / "keiyoushi-source-info.json").read_text())
        package = info["packageName"]
        if not re.fullmatch(r"eu\.kanade\.tachiyomi\.extension\.[a-zA-Z0-9_.]+", package) or package in packages:
            raise ValueError(f"Invalid or duplicate package: {package}")
        packages.add(package)
        apk = single(build_dir / "outputs/apk/release", "*.apk")
        jar = single(build_dir / "outputs/jar/release", "*.jar")
        if apk.stem != jar.stem:
            raise ValueError(f"{module}: APK and JAR names differ")
        verification = subprocess.check_output(
            [apksigner, "verify", "--verbose", "--print-certs-pem", str(apk)], text=True
        )
        # Android Build Tools 37 prints labels like "V3.0 Signer", not "Signer #1".
        # Hash the verified DER certificate rather than parsing the human-readable digest label.
        certs = re.findall(r"-----BEGIN CERTIFICATE-----[\s\S]*?-----END CERTIFICATE-----", verification)
        actual = [hashlib.sha256(ssl.PEM_cert_to_DER_cert(cert)).hexdigest() for cert in certs]
        if not re.search(r"^Number of signers: 1\s*$", verification, re.MULTILINE) or actual != [signer]:
            raise ValueError(f"{package}: APK does not match the single pinned signer (found {actual})")
        mapping = build_dir / "outputs/mapping/release/mapping.txt"
        if not mapping.is_file() or not mapping.stat().st_size:
            raise ValueError(f"{package}: missing release R8 mapping")
        with ZipFile(jar) as archive:
            if "keiyoushi/source/Generated.class" not in archive.namelist():
                raise ValueError(f"{package}: JAR is missing the generated source entry point")
        apk_badging = subprocess.check_output([aapt2, "dump", "badging", str(apk)], text=True)
        if f"package: name='{package}'" not in apk_badging or "application-icon-" not in apk_badging:
            raise ValueError(f"{package}: APK application ID or launcher icon missing after shrinking")
        sizes.append({"package": package, "apkBytes": apk.stat().st_size, "jarBytes": jar.stat().st_size})
        shutil.copyfile(apk, out / "apk" / apk.name)
        shutil.copyfile(jar, out / "jar" / jar.name)
        icon_name = f"{package}.png"
        icon_rel = "res/mipmap-xhdpi/ic_launcher.png"
        icons = [module / icon_rel]
        if info.get("theme"):
            icons.append(root / "lib-multisrc" / info["theme"] / icon_rel)
        icons.append(root / "core/src/main" / icon_rel)
        shutil.copyfile(next(path for path in icons if path.is_file()), out / "icon" / icon_name)
        ext = catalog.extensionList.extensions.add(
            name=info["name"], packageName=package, extensionLib=info["extensionLib"],
            versionCode=int(info["versionCode"]), versionName=info["versionName"],
            contentWarning=info["contentWarning"],
        )
        ext.resources.apkUrl = f"{base}/apk/{quote(apk.name)}"
        ext.resources.jarUrl = f"{base}/jar/{quote(jar.name)}"
        ext.resources.iconUrl = f"{base}/icon/{quote(icon_name)}"
        if not info["sources"]:
            raise ValueError(f"{package}: missing sources")
        for source in info["sources"]:
            source_id = int(source["id"])
            if source["lang"] != "uk" or source_id in ids:
                raise ValueError(f"{package}: non-Ukrainian or duplicate source {source_id}")
            ids.add(source_id)
            ext.sources.add(id=source_id, name=source["name"], language="uk", homeUrl=source["baseUrl"])
        print(f"{module.name}: signed APK/JAR, {len(ext.sources)} uk source(s)")
    payload = catalog.SerializeToString(deterministic=True)
    (out / "index.pb").write_bytes(gzip.compress(payload, mtime=0))
    if index_pb2.Index.FromString(gzip.decompress((out / "index.pb").read_bytes())) != catalog:
        raise ValueError("Index round-trip mismatch")
    (out / "index.json").write_text(json_format.MessageToJson(catalog, preserving_proto_field_name=True) + "\n")
    (out / "sizes.json").write_text(json.dumps(sizes, indent=2) + "\n")
    assets = sorted(path for path in out.rglob("*") if path.is_file())
    (out / "SHA256SUMS").write_text("".join(
        f"{hashlib.sha256(path.read_bytes()).hexdigest()}  {path.relative_to(out).as_posix()}\n" for path in assets
    ))
    print(f"Verified {len(modules)} modules, {len(ids)} source IDs")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--repo", required=True)
    parser.add_argument("--signer", required=True)
    parser.add_argument("--apksigner", required=True)
    parser.add_argument("--aapt2", required=True)
    parser.add_argument("--out", required=True, type=Path)
    args = parser.parse_args()
    build(Path.cwd(), args.out, args.repo, args.signer, args.apksigner, args.aapt2)
