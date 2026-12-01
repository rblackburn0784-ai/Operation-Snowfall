"""Illustrated detective case files; locally generated, spoiler-safe, pure graphics."""
from __future__ import annotations

from pathlib import Path

from PIL import Image, ImageDraw, ImageOps

from snowfall.graphics.cards import _canvas, _fit, _png, font

INK = "#f7ebd4"
GOLD = "#ffda8f"


# v2.9.10f2 — illustrated Christmas mysteries
_MYSTERY_ART = Path(__file__).resolve().parents[1] / "platform" / "static" / "adventure-art"


def _case_art(category, filename, size):
    try:
        with Image.open(_MYSTERY_ART / category / filename) as source:
            return ImageOps.fit(source.convert("RGB"), size, method=Image.Resampling.LANCZOS)
    except (OSError, ValueError):
        return None


def _illustrated_case(snap):
    case = snap.case
    background = _case_art("mysteries", f"mystery_day_{case.day}.webp", (960, 540))
    if background is None:
        return None
    im = background.convert("RGBA")
    mask = Image.new("RGBA", im.size, (0, 0, 0, 0))
    m = ImageDraw.Draw(mask)
    m.rectangle((0, 0, 960, 136), fill=(12, 19, 30, 215))
    m.rectangle((0, 458, 960, 540), fill=(12, 19, 30, 235))
    im = Image.alpha_composite(im, mask)
    d = ImageDraw.Draw(im)
    d.text((30, 18), f"OPERATION SNOWFALL  /  CASE {case.day:02d}",
           font=font(20, True), fill=GOLD)
    d.text((30, 57), _fit(d, case.title.upper(), 900, font(32, True)),
           font=font(32, True), fill=INK)
    for i, clue in enumerate(snap.clues):
        x = 30 + i * 304
        d.rounded_rectangle((x, 267, x+292, 445), radius=10,
                            fill=(20, 27, 38, 235), outline=(235, 197, 126, 230), width=2)
        thumb = None
        if clue.found:
            thumb = _case_art("objects", f"mystery_day_{case.day}_{clue.key}.png", (106, 106))
        if thumb is not None:
            im.paste(thumb, (x+93, 277))
        else:
            d.rounded_rectangle((x+93, 277, x+199, 383), radius=8, fill=(47, 54, 62))
            d.text((x+134, 298), "?" if not clue.found else "✓",
                   font=font(46, True), fill=GOLD)
        d.text((x+10, 390), _fit(d, clue.label.upper(), 272, font(16, True)),
               font=font(16, True), fill=INK)
        d.text((x+10, 416), "EXAMINED" if clue.found else "SEALED",
               font=font(14, True), fill="#b8edcb" if clue.found else "#e6a8a0")
    found = sum(c.found for c in snap.clues)
    d.text((30, 470), f"LEADS {found}/3  •  ACCUSATIONS {snap.guesses}/2  •  "
           + ("CASE CLOSED" if snap.solved else "INVESTIGATION OPEN"),
           font=font(18, True), fill=GOLD)
    line = ("SECRET DISCOVERED" if snap.secret is not None else
            "SECRET AVAILABLE" if snap.secret_ready else
            "SECRET HIDDEN • 2 CLUES + DAILY ACTIVITY")
    d.text((30, 501), line, font=font(16, True), fill="#bdebe5")
    return _png(im)


def _evidence_note(draw, x, y, number, clue):
    # 1930s paper evidence pinned to the wall; no culprit text or answers.
    draw.rounded_rectangle((x, y, x+255, y+150), radius=9,
                           fill=(238, 226, 193, 247), outline=(109, 83, 50, 255), width=3)
    draw.ellipse((x+117, y+7, x+130, y+20), fill=(151, 41, 45, 255))
    draw.text((x+15, y+32), f"EVIDENCE NO. {number:02d}", font=font(15, True),
              fill="#60392f")
    draw.text((x+15, y+64), _fit(draw, clue.label.upper(), 221, font(16, True)),
              font=font(16, True), fill="#2a3542")
    status = "EXAMINED" if clue.found else "SEALED"
    colour = "#347852" if clue.found else "#92433c"
    draw.rectangle((x+14, y+109, x+241, y+135), fill=colour)
    draw.text((x+52, y+111), status, font=font(16, True), fill="#ffffff")


def case_file_card(snap, city="Chicago") -> bytes:
    if snap.case is None:
        return casebook_card(snap, city)
    illustrated = _illustrated_case(snap)
    if illustrated is not None:
        return illustrated
    case = snap.case
    im, d = _canvas(city, f"CASE {case.day:02d} • CONFIDENTIAL",
                    case.title.upper())
    d.rounded_rectangle((46, 204, 915, 454), radius=17,
                        fill=(36, 27, 28, 238), outline=(235, 197, 126, 190), width=3)
    for i, clue in enumerate(snap.clues):
        _evidence_note(d, 63 + 278*i, 231, i+1, clue)
    found = sum(c.found for c in snap.clues)
    d.text((73, 404), f"LEADS {found}/3  •  ACCUSATIONS {snap.guesses}/2  •  "
           + ("CASE CLOSED" if snap.solved else "INVESTIGATION OPEN"),
           font=font(19, True), fill=GOLD)
    d.rounded_rectangle((50, 471, 911, 514), radius=12,
                        fill=(11, 25, 42, 240))
    line = ("SECRET DISCOVERED" if snap.secret is not None else
            "SECRET AVAILABLE" if snap.secret_ready else
            "SECRET HIDDEN • 2 CLUES + DAILY ACTIVITY")
    d.text((66, 481), _fit(d, line, 808, font(19, True)),
           font=font(19, True), fill="#bdebe5")
    return _png(im)


def casebook_card(snap, city="Chicago") -> bytes:
    im, d = _canvas(city, "THE WINTER CASEBOOK",
                    "SEVEN DAYS  •  SEVEN CASES  •  SEVEN HIDDEN MEMENTOS")
    for i, entry in enumerate(snap.history):
        y = 218 + i*39
        d.rounded_rectangle((55, y, 902, y+34), radius=9,
                            fill=(16, 32, 49, 235),
                            outline=(164, 198, 213, 95))
        tint = "#b8edcb" if entry.solved else "#c7d9e5"
        d.text((70, y+6), f"{entry.day:02d}", font=font(18, True), fill=GOLD)
        d.text((117, y+7), _fit(d, entry.title, 410, font(17, True)),
               font=font(17, True), fill=INK)
        d.text((552, y+8), f"{entry.clues}/3 clues", font=font(13, True),
               fill="#d2e5ef")
        d.text((666, y+7), "SOLVED" if entry.solved else "OPEN",
               font=font(15, True), fill=tint)
        d.text((775, y+7), "MEMENTO" if entry.secret else "—",
               font=font(13, True), fill="#ffdf9b" if entry.secret else "#879da9")
    d.text((59, 500), f"CASES CLOSED: {snap.solved_count}/7  •  "
           f"SECRET MEMENTOS: {snap.souvenirs_count}/7",
           font=font(16, True), fill=GOLD)
    return _png(im)


def secret_postcard_card(snap, city="Chicago") -> bytes:
    im, d = _canvas(city, "SECRET CHRISTMAS ENCOUNTER",
                    f"DAY {snap.day or '—'}  •  THE UNDERWORLD WHISPERS")
    d.rounded_rectangle((60, 217, 892, 468), radius=21,
                        fill=(20, 36, 55, 242), outline=(241, 207, 145, 232), width=4)
    # Geometric winter star, sealed envelope and twinkling snowfall.
    d.polygon([(479, 241), (501, 292), (558, 300), (514, 338),
               (529, 397), (479, 363), (429, 397), (445, 338),
               (400, 300), (458, 292)], fill="#f6dfa1")
    d.rounded_rectangle((390, 339, 568, 411), radius=8,
                        fill="#e7e6da", outline="#e3b972", width=3)
    d.line((390, 340, 479, 385, 568, 340), fill="#987f67", width=3)
    d.text((89, 257), "CLASSIFIED", font=font(24, True), fill=GOLD)
    d.text((87, 429), _fit(d, snap.secret.souvenir if snap.secret else
                          "MYSTERY AWAITS", 700, font(20, True)),
           font=font(20, True), fill="#deecf5")
    d.text((62, 494), "HONORARY SOUVENIR ONLY • NO POINTS, SNOWFLAKES OR PRIZES",
           font=font(14, True), fill="#c4ddea")
    return _png(im)
