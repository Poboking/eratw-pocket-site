#!/usr/bin/env python3
"""把思源宋体（Source Han Serif SC，SIL OFL 1.1）按页面实际用字子集化成 woff2。

页面只用系统字体时会缺明朝体：Android 上 serif 直接回落黑体，竖排与字距立不住。
本脚本扫出站点 HTML 里真正出现的字符，只保留这些字形，产物放进 fonts/。

源字体体积大（单字重约 24 MB），不入库。取法：
    curl -L -o SourceHanSerifSC-Regular.otf \
      https://github.com/adobe-fonts/source-han-serif/raw/release/OTF/SimplifiedChinese/SourceHanSerifSC-Regular.otf
    同理取 SourceHanSerifSC-SemiBold.otf

用法：
    python tools/subset-font.py --regular <Regular.otf> --semibold <SemiBold.otf>
    python tools/subset-font.py --regular ... --semibold ... --inline-into preview/hero.html

--inline-into 把指定 HTML 里的 ../fonts/*.subset.woff2 引用换成 data URI，
让预览稿双击即可打开（file:// 下浏览器会按 CORS 拦掉本地字体文件）。
正式页面走 http，不需要这一步。
"""
from __future__ import annotations

import argparse
import base64
import re
from pathlib import Path

from fontTools import subset

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "fonts"

# 基础字符集：ASCII 全量 + 常用中西文标点，保证数字、版本号、SHA、文件名不缺字。
BASE_CHARS = "".join(chr(c) for c in range(0x20, 0x7F)) + (
    "　、。，．・：；？！゛゜´｀¨"
    "（）［］｛｝〈〉《》「」『』【】〔〕"
    "—–…‥·‧•＊／＼～〜｜＿"
    "×÷±°′″‰￥＄％＃＆＠§※"
    "①②③④⑤⑥⑦⑧⑨⑩"
    "一二三四五六七八九十百千万零壹贰叁肆伍陆柒捌玖拾"
)


def collect_chars(paths: list[Path]) -> str:
    chars: set[str] = set(BASE_CHARS)
    for path in paths:
        text = path.read_text(encoding="utf-8")
        # 去掉标签与样式/脚本正文，只留会渲染到屏上的字符。
        text = re.sub(r"(?s)<style.*?</style>", "", text)
        text = re.sub(r"(?s)<script.*?</script>", "", text)
        text = re.sub(r"(?s)<!--.*?-->", "", text)
        text = re.sub(r"(?s)<[^>]+>", "", text)
        chars.update(ch for ch in text if not ch.isspace())
    return "".join(sorted(chars))


def build(src: Path, out: Path, text: str) -> None:
    options = subset.Options()
    options.flavor = "woff2"
    options.layout_features = ["*"]  # 竖排靠 vert 特性转标点，必须整保留
    options.name_IDs = ["*"]
    options.notdef_outline = True
    options.hinting = False
    options.desubroutinize = True

    font = subset.load_font(str(src), options)
    subsetter = subset.Subsetter(options=options)
    subsetter.populate(text=text)
    subsetter.subset(font)
    out.parent.mkdir(parents=True, exist_ok=True)
    subset.save_font(font, str(out), options)
    print(f"{out.relative_to(ROOT)}  {out.stat().st_size:,} B  字形 {len(text)}")


def inline(html: Path) -> None:
    html = html.resolve()
    text = html.read_text(encoding="utf-8")

    def repl(match: re.Match[str]) -> str:
        target = (html.parent / match.group(1)).resolve()
        data = base64.b64encode(target.read_bytes()).decode("ascii")
        return f'url("data:font/woff2;base64,{data}")'

    patched = re.sub(r'url\("(\.\./fonts/[^"]+\.woff2)"\)', repl, text)
    html.write_text(patched, encoding="utf-8")
    print(f"已内联字体到 {html.relative_to(ROOT)}")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--regular", required=True, type=Path)
    parser.add_argument("--semibold", required=True, type=Path)
    parser.add_argument(
        "--sources",
        nargs="*",
        type=Path,
        default=[ROOT / "index.html", ROOT / "styles.css", ROOT / "app.js", *sorted((ROOT / "preview").glob("*.html"))],
        help="扫描用字的文件，缺省 = index.html + styles.css + app.js + preview/*.html",
    )
    parser.add_argument("--inline-into", type=Path)
    args = parser.parse_args()

    sources = [p for p in args.sources if p.exists()]
    text = collect_chars(sources)
    print(f"扫描 {len(sources)} 个文件，用字 {len(text)}")

    build(args.regular, OUT_DIR / "shs-regular.subset.woff2", text)
    build(args.semibold, OUT_DIR / "shs-semibold.subset.woff2", text)

    if args.inline_into:
        inline(args.inline_into)


if __name__ == "__main__":
    main()
