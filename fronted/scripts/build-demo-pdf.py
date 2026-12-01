"""Regenerate public/sample.pdf using ReportLab and a Chinese TrueType font."""

import argparse
from pathlib import Path

from reportlab.lib.colors import HexColor
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen import canvas

TOPICS = [
    ("植物的营养与能量", "光合作用学习讲义", [
        ("核心问题", "植物如何把阳光转化成可用的化学能？"),
        ("阅读方法", "先看叶片结构，然后比较光反应与碳固定。"),
        ("学习任务", "用自己的语言说明氧气和有机物的来源。"),
    ]),
    ("叶片与叶绿体", "光合作用发生在哪里？", [
        ("叶片的分工", "表皮保护叶片，气孔调节气体交换。"),
        ("叶绿体", "叶绿体内的色素能够吸收一部分可见光。"),
        ("类囊体和基质", "不同的结构为空间分工提供了条件。"),
    ]),
    ("光反应与碳固定", "植物利用光能，把二氧化碳转化为有机物。", [
        ("光反应", "类囊体膜上，光能驱动 ATP 和 NADPH 的形成。"),
        ("碳固定", "叶绿体基质中，ATP 和 NADPH 帮助同化二氧化碳。"),
        ("想一想", "光反应的哪些产物连接了这两个过程？"),
    ]),
    ("影响光合作用的因素", "寻找限制条件，才能解释结果。", [
        ("光照强度", "光不足时，增强光照通常会使速率提高。"),
        ("二氧化碳浓度", "它是反应原料，浓度过低会限制碳固定。"),
        ("温度", "温度会影响与光合作用相关的酶活性。"),
    ]),
    ("本节练习", "做完再回看前面的讲义。", [
        ("请排序", "光能输入、ATP 形成、二氧化碳固定。"),
        ("请解释", "光反应和碳固定为什么会相互影响？"),
        ("请回顾", "取一个课堂现象，说明它最可能受哪个因素限制。"),
    ]),
]


def ink(page, color):
    page.setFillColor(HexColor(color))


def label(page, x, y, message, size=14, color="#25283e"):
    ink(page, color)
    page.setFont("AiloDemo", size)
    page.drawString(x, y, message)


def leaf(page):
    page.setStrokeColor(HexColor("#6c9d75"))
    page.setLineWidth(4)
    page.line(112, 526, 105, 628)
    for x, y, angle, fill in [
        (112, 557, 37, "#9dc39b"),
        (109, 583, 136, "#9cc392"),
        (106, 610, 55, "#8cb180"),
        (112, 573, 40, "#b2cda1"),
    ]:
        page.saveState()
        page.translate(x, y)
        page.rotate(angle)
        ink(page, fill)
        page.ellipse(0, -8, 49, 11, fill=1, stroke=0)
        page.restoreState()


parser = argparse.ArgumentParser()
parser.add_argument("--font", default=r"C:\Windows\Fonts\simhei.ttf")
parser.add_argument("--output", default=Path("public/sample.pdf"), type=Path)
args = parser.parse_args()
args.output.parent.mkdir(parents=True, exist_ok=True)
pdfmetrics.registerFont(TTFont("AiloDemo", args.font))
pdf = canvas.Canvas(str(args.output), pagesize=(595, 842), invariant=1)
pdf.setTitle("Ailo · 光合作用")
pdf.setAuthor("爱学纪 Ailo")
for number, (title, subtitle, sections) in enumerate(TOPICS, 1):
    label(pdf, 52, 782, "AILO  /  生物  /  植物的营养与能量", 12, "#427558")
    label(pdf, 52, 731, title, 28)
    label(pdf, 52, 694, subtitle, 14, "#54586e")
    ink(pdf, "#ebf4ec")
    pdf.roundRect(52, 500, 491, 160, 16, fill=1, stroke=0)
    leaf(pdf)
    label(pdf, 203, 595, "光能进入叶绿体", 19, "#315f45")
    label(pdf, 203, 563, "光反应和碳固定相互衔接", 14, "#427558")
    for section_index, (name, body) in enumerate(sections, 1):
        y = 453 - (section_index - 1) * 110
        pdf.setStrokeColor(HexColor("#dedbe7"))
        pdf.line(52, y - 54, 543, y - 54)
        label(pdf, 52, y, f"{section_index:02d}", 16, "#6b52c5")
        label(pdf, 93, y, name, 20)
        label(pdf, 93, y - 31, body, 14, "#54586e")
    label(pdf, 52, 53, "爱学纪 · 示例讲义", 11, "#777487")
    label(pdf, 495, 53, f"{number} / {len(TOPICS)}", 11, "#777487")
    pdf.showPage()
pdf.save()
