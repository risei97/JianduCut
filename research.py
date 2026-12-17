#!/usr/bin/env python3
"""JianduCut B3.14 local entry point. 李晟 (risei97). See LICENSE and RESEARCH.md."""
import argparse
import hashlib
import json
from pathlib import Path
import subprocess
import sys

VERSION = "0.2.0-alpha"
PROJECT = "https://github.com/risei97/JianduCut"
ARCHIVE = f"{PROJECT}/releases/download/v{VERSION}/JianduCut-v{VERSION}.zip"
CREDIT = f"李晟 (risei97). JianduCut v{VERSION} (B3.14). {PROJECT}"
ENGINE = Path(__file__).resolve().parent / "research" / "简牍试切"
MANIFEST = "427e2eaf6082b104922b002a6d75c5c0865933c505a9aa538fe33516743cb7ac"
ENTRY = "f26bbb4a90345c3dd9ef970a471c4564128a651f180d49cada4fa5ff0bc92f42"


def check_engine():
    """Check the complete, unmodified inference distribution before starting it."""
    manifest = ENGINE / "分段版.json"
    if not manifest.is_file():
        raise SystemExit("此目录缺少 B3.14。请下载并解压完整包 / Extract the full ZIP first.\n" + ARCHIVE)
    if ENGINE.resolve() != ENGINE or manifest.is_symlink():
        raise SystemExit("请在本机普通文件夹中解压。")
    data = manifest.read_bytes()
    if hashlib.sha256(data).hexdigest() != MANIFEST:
        raise SystemExit("B3.14 清单不匹配 / Manifest mismatch")
    files = json.loads(data)["files"]
    # The upstream manifest hashes run314.py with its embedded lock normalized.
    # Verify the exact release bytes here, including the lock itself.
    files["run314.py"] = ENTRY
    for name, expected in files.items():
        path = ENGINE / name
        if (path.resolve() != path or not path.is_file()
                or hashlib.sha256(path.read_bytes()).hexdigest() != expected):
            raise SystemExit("文件缺失或已改变 / File missing or changed: " + name)
    for path in ENGINE.rglob("*"):
        if path.is_symlink() or (path.is_file() and not path.name.startswith(".")
                                 and path != manifest and path.relative_to(ENGINE).as_posix() not in files):
            raise SystemExit("请将附加文件移出模型目录 / Unexpected file: " + str(path))
    return ENGINE / "run314.py"


def main(args):
    print(CREDIT, flush=True)
    print("非商业科研使用，须署名。Non-commercial research only. Attribution required.", flush=True)
    if args == ["--version"]:
        return 0
    entry = check_engine()
    p = argparse.ArgumentParser(add_help=False, allow_abbrev=False)
    p.add_argument("--out", type=Path)
    p.add_argument("--review", action="store_true")
    options, _ = p.parse_known_args(args)
    if options.out is not None and options.out.resolve().is_relative_to(ENGINE):
        raise SystemExit("输出目录须在模型目录之外。")
    code = subprocess.call([sys.executable, "-EBu", str(entry), *args])
    if code == 0 and options.review and options.out and (options.out / "待核" / "清单.json").is_file():
        text = CREDIT + "\n仅限非商业科研。使用、发表或分享成果时须注明上述来源。\n"
        text += "Non-commercial research only. Cite the software when using it or sharing results.\n"
        with (options.out / "CITATION.txt").open("x", encoding="utf-8") as stream:
            stream.write(text)
    return code


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
