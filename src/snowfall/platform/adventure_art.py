"""Presentation-only registry; no game permissions depend on artwork."""
from pathlib import Path
import re

ART_ROOT = Path(__file__).resolve().parent / "static" / "adventure-art"
PUBLIC_ROOT = "/static/adventure-art/"
CATEGORIES = frozenset({"scenes", "maps", "mysteries", "encounters", "portraits",
                        "objects", "collectibles", "puzzles", "interface", "layers", "banners"})
SAFE_NAME = re.compile(r"[a-z0-9][a-z0-9_-]*\.(?:png|webp|svg)\Z")
# Percentage positions on a 1920x1080 canvas. Only use overrides with custom art.
HOTSPOT_LAYOUTS = {
    "scene:office": {
        "inspect:drawer": (59, 73), "inspect:window": (23, 35),
        "inspect:courier": (13, 65), "inspect:clock": (63, 16),
        "inspect:door": (90, 49),
    },
    "scene:alley": {
        "inspect:crates": (19, 68), "inspect:parcel": (57, 80),
        "inspect:lantern": (49, 24), "inspect:return": (84, 51),
    },
    "scene:market": {
        "inspect:stall": (18, 50), "inspect:notice": (90, 38),
        "trail_search:cipher_market": (82, 75),
    },
    "scene:hotel": {
        "inspect:concierge": (30, 53), "inspect:directory": (87, 25),
        "inspect:hatch": (92, 59), "trail_search:cipher_hotel": (92, 35),
        "trail_search:safe_hotel": (81, 59),
    },
    "scene:station": {
        "inspect:ticket": (22, 54), "inspect:board": (88, 22),
        "trail_search:safe_station": (84, 34),
    },
    "scene:ice_house": {
        "inspect:desk": (28, 56), "inspect:frost": (68, 28),
        "trail_search:safe_ice": (67, 85),
    },
    "scene:post_office": {
        "inspect:stamp": (33, 49), "inspect:sacks": (80, 56),
        "trail_search:lantern_post": (12, 83),
    },
    "scene:press_room": {
        "inspect:proof": (35, 64), "inspect:press": (81, 36),
        "trail_search:lantern_press": (81, 76),
    },
    "scene:telegraph": {
        "inspect:tape": (17, 72), "inspect:wire": (75, 30),
        "trail_search:lantern_wire": (68, 42),
    },
    "scene:square": {"inspect:tree": (41, 30), "inspect:bench": (83, 76)},
    "scene:archive": {"inspect:cabinet": (25, 65), "inspect:register": (78, 53)},
    "scene:cipher_room": {"inspect:medal": (54, 63), "inspect:letters": (83, 36)},
    "scene:safe_room": {"inspect:emblem": (37, 57), "inspect:register": (86, 48)},
    "scene:lantern_room": {"inspect:charm": (40, 65), "inspect:receiver": (80, 36)},
}
# v2.9.10f2 — illustrated Christmas mysteries
HOTSPOT_LAYOUTS.update({
    "mystery:1": {
        "case_search:window": (16, 29),
        "case_search:counter": (54, 52),
        "case_search:door": (89, 37),
        "case_search:distraction": (89, 83),
    },
    "mystery:2": {
        "case_search:tracks": (29, 77),
        "case_search:engine": (60, 43),
        "case_search:platform": (89, 28),
        "case_search:distraction": (87, 81),
    },
    "mystery:3": {
        "case_search:lock": (84, 46),
        "case_search:floor": (49, 74),
        "case_search:receipt": (22, 31),
        "case_search:distraction": (86, 79),
    },
    "mystery:4": {
        "case_search:sleigh": (33, 79),
        "case_search:schedule": (62, 27),
        "case_search:envelope": (81, 55),
        "case_search:distraction": (82, 87),
    },
    "mystery:5": {
        "case_search:tripod": (24, 50),
        "case_search:negative": (47, 78),
        "case_search:ticket": (86, 37),
        "case_search:distraction": (86, 65),
    },
    "mystery:6": {
        "case_search:paper": (24, 72),
        "case_search:morse": (50, 34),
        "case_search:shift": (82, 77),
        "case_search:distraction": (91, 86),
    },
    "mystery:7": {
        "case_search:keyring": (13, 31),
        "case_search:footprints": (32, 54),
        "case_search:receipt": (75, 76),
        "case_search:distraction": (91, 83),
    },
})

# v2.9.10f2a — hand-traced evidence regions on the 1920x1080 scene artwork.
# Coordinates are presentation only; the server still authorizes every search.
MYSTERY_REGIONS = {
    1: {
        "window": ((235, 63), (540, 112), (560, 505), (192, 539), (194, 342), (226, 225)),
        "counter": ((595, 520), (770, 515), (805, 455), (951, 450), (968, 548), (990, 470), (1130, 469), (1210, 579), (1210, 650), (1070, 670), (615, 690)),
        "door": ((1580, 202), (1840, 200), (1845, 746), (1591, 749)),
        "distraction": ((1550, 914), (1637, 882), (1675, 829), (1750, 814), (1788, 845), (1784, 893), (1740, 918), (1665, 951), (1592, 962)),
    },
    2: {
        "tracks": ((55, 520), (120, 507), (180, 578), (305, 638), (455, 728), (660, 850), (1045, 1080), (535, 1080), (344, 900), (220, 760), (111, 647), (60, 578)),
        "engine": ((890, 368), (1136, 344), (1182, 424), (1188, 574), (1150, 598), (893, 574), (905, 449)),
        "platform": ((1420, 385), (1468, 348), (1545, 345), (1570, 293), (1630, 292), (1620, 406), (1696, 388), (1770, 364), (1889, 365), (1870, 465), (1422, 459)),
        "distraction": ((1367, 905), (1530, 737), (1649, 750), (1720, 772), (1883, 801), (1834, 979), (1730, 1000), (1585, 958), (1490, 959)),
    },
    3: {
        "lock": ((1594, 358), (1620, 392), (1658, 423), (1670, 481), (1650, 530), (1610, 548), (1590, 587), (1555, 547), (1523, 515), (1520, 459), (1540, 414), (1577, 392)),
        "floor": ((834, 774), (911, 755), (990, 754), (1074, 831), (1032, 851), (909, 862), (843, 840)),
        "receipt": ((374, 292), (410, 290), (413, 260), (442, 252), (477, 283), (494, 309), (506, 479), (380, 485)),
        "distraction": ((1515, 861), (1584, 856), (1606, 819), (1650, 817), (1678, 835), (1740, 830), (1808, 843), (1810, 864), (1700, 876), (1650, 895), (1580, 889)),
    },
    4: {
        "sleigh": ((207, 932), (233, 845), (317, 807), (344, 780), (400, 783), (433, 822), (560, 796), (647, 747), (730, 746), (767, 816), (788, 888), (847, 917), (867, 862), (930, 827), (1058, 832), (1194, 875), (1206, 922), (1101, 941), (1058, 993), (985, 994), (850, 958), (757, 974), (515, 974), (415, 1011), (294, 977), (224, 975)),
        "schedule": ((1087, 194), (1268, 180), (1273, 407), (1090, 409)),
        "envelope": ((1467, 584), (1505, 530), (1630, 540), (1600, 598)),
        "distraction": ((1397, 986), (1468, 953), (1512, 950), (1542, 918), (1607, 919), (1639, 934), (1643, 887), (1680, 874), (1728, 886), (1785, 929), (1734, 932), (1694, 916), (1680, 961), (1644, 975), (1570, 950), (1519, 982), (1453, 1003)),
    },
    5: {
        "tripod": ((333, 289), (406, 277), (512, 279), (530, 325), (579, 334), (584, 425), (514, 445), (535, 480), (636, 772), (608, 785), (481, 526), (476, 681), (431, 891), (401, 895), (405, 817), (434, 660), (432, 517), (387, 636), (360, 629), (410, 466), (333, 437)),
        "negative": ((588, 828), (748, 781), (782, 745), (880, 753), (919, 716), (1060, 724), (1133, 755), (1319, 768), (1324, 835), (1412, 944), (1080, 1019), (1015, 978), (911, 993), (770, 1012), (675, 948), (633, 918)),
        "ticket": ((1442, 345), (1470, 333), (1591, 325), (1600, 381), (1640, 363), (1787, 365), (1875, 379), (1843, 476), (1530, 466), (1437, 455)),
        "distraction": ((1457, 728), (1482, 699), (1525, 684), (1545, 628), (1574, 595), (1621, 578), (1704, 580), (1755, 603), (1787, 679), (1839, 700), (1850, 734), (1814, 763), (1690, 794), (1530, 790), (1470, 770)),
    },
    6: {
        "paper": ((187, 744), (336, 718), (440, 732), (570, 743), (555, 823), (470, 842), (409, 857), (287, 834), (206, 799)),
        "morse": ((763, 445), (774, 407), (801, 381), (841, 383), (858, 414), (882, 432), (956, 432), (990, 460), (1039, 454), (1070, 406), (1106, 384), (1152, 380), (1180, 416), (1188, 496), (1074, 519), (1003, 508), (920, 512), (825, 516), (765, 500)),
        "shift": ((1347, 876), (1455, 720), (1565, 718), (1590, 702), (1638, 709), (1660, 741), (1753, 753), (1700, 918), (1512, 909)),
        "distraction": ((1572, 930), (1640, 910), (1730, 896), (1790, 889), (1831, 923), (1771, 964), (1700, 974), (1620, 990)),
    },
    7: {
        "keyring": ((103, 246), (340, 254), (350, 501), (111, 507)),
        "footprints": ((625, 472), (663, 474), (655, 502), (610, 528), (583, 559), (582, 595), (624, 622), (676, 668), (660, 727), (620, 761), (579, 751), (578, 700), (554, 663), (525, 612), (523, 565), (548, 533), (582, 506)),
        "receipt": ((1206, 736), (1371, 693), (1438, 689), (1495, 702), (1573, 687), (1670, 692), (1774, 818), (1764, 835), (1545, 846), (1500, 867), (1257, 876)),
        "distraction": ((1620, 932), (1648, 906), (1663, 871), (1682, 850), (1724, 841), (1757, 854), (1777, 889), (1775, 918), (1744, 943), (1694, 949), (1667, 935), (1641, 950)),
    },
}

# v2.9.10f2b — traced scene and trail regions, in native 1920x1080 coordinates.
SCENE_REGIONS = {
    "office": {
        "inspect:drawer": ((1035, 670), (1218, 671), (1220, 940), (1032, 923)),
        "inspect:window": ((215, 142), (626, 219), (634, 524), (214, 539)),
        "inspect:courier": ((779, 544), (797, 520), (850, 518), (881, 533), (884, 580), (897, 594), (774, 599)),
        "inspect:clock": ((1130, 170), (1146, 120), (1178, 95), (1224, 86), (1269, 108), (1299, 151), (1301, 196), (1275, 238), (1226, 260), (1177, 247), (1141, 217)),
        "inspect:door": ((1580, 174), (1904, 169), (1908, 774), (1586, 767)),
    },
    "alley": {
        "inspect:crates": ((147, 513), (285, 487), (428, 509), (431, 660), (502, 669), (504, 923), (340, 953), (147, 917)),
        "inspect:parcel": ((974, 832), (1020, 818), (1070, 800), (1117, 799), (1165, 814), (1211, 831), (1210, 909), (1101, 941), (980, 918)),
        "inspect:lantern": ((928, 145), (963, 144), (971, 204), (1008, 221), (1034, 259), (1010, 274), (975, 277), (963, 301), (938, 301), (924, 276), (866, 268), (869, 248), (900, 217), (926, 203)),
        "inspect:return": ((1493, 301), (1730, 287), (1730, 746), (1496, 740)),
    },
    "market": {
        "inspect:stall": ((226, 477), (386, 474), (452, 620), (289, 635), (225, 592)),
        "inspect:notice": ((1594, 299), (1850, 285), (1854, 546), (1594, 565)),
        "trail_search:cipher_market": ((1380, 773), (1618, 772), (1630, 863), (1400, 874)),
    },
    "hotel": {
        "inspect:concierge": ((491, 551), (573, 541), (678, 582), (690, 568), (712, 561), (721, 595), (685, 608), (498, 609)),
        "inspect:directory": ((1549, 168), (1594, 143), (1650, 100), (1732, 108), (1788, 140), (1792, 411), (1545, 433)),
        "inspect:hatch": ((1712, 440), (1881, 418), (1878, 854), (1720, 839)),
        "trail_search:cipher_hotel": ((1818, 222), (1903, 218), (1901, 344), (1808, 344)),
        "trail_search:safe_hotel": ((1544, 591), (1563, 593), (1594, 629), (1584, 657), (1550, 653), (1529, 615)),
    },
    "station": {
        "inspect:ticket": ((357, 566), (446, 568), (466, 585), (454, 599), (363, 594)),
        "inspect:board": ((1579, 174), (1749, 144), (1906, 119), (1905, 336), (1580, 367)),
        "trail_search:safe_station": ((1580, 368), (1900, 338), (1896, 384), (1588, 395)),
    },
    "ice_house": {
        "inspect:desk": ((461, 622), (511, 610), (507, 557), (521, 537), (550, 540), (558, 561), (550, 620), (604, 635), (594, 656), (464, 657)),
        "inspect:frost": ((1181, 135), (1449, 104), (1442, 372), (1435, 491), (1186, 514)),
        "trail_search:safe_ice": ((889, 980), (1163, 849), (1677, 900), (1551, 1059), (1267, 1041)),
    },
    "post_office": {
        "inspect:stamp": ((504, 471), (735, 481), (754, 583), (508, 593)),
        "inspect:sacks": ((1381, 505), (1419, 475), (1490, 468), (1523, 505), (1558, 462), (1620, 451), (1697, 497), (1695, 658), (1660, 770), (1535, 770), (1379, 738)),
        "trail_search:lantern_post": ((90, 885), (229, 853), (344, 911), (205, 948)),
    },
    "press_room": {
        "inspect:proof": ((477, 648), (729, 612), (900, 711), (619, 781)),
        "inspect:press": ((1240, 336), (1354, 228), (1459, 186), (1726, 152), (1813, 185), (1918, 220), (1918, 487), (1764, 503), (1710, 538), (1434, 554), (1190, 570), (1170, 531), (1220, 440)),
        "trail_search:lantern_press": ((1407, 755), (1599, 775), (1610, 856), (1405, 824)),
    },
    "telegraph": {
        "inspect:tape": ((139, 669), (219, 653), (269, 681), (284, 741), (354, 758), (393, 795), (428, 842), (449, 933), (412, 933), (397, 860), (344, 866), (264, 878), (231, 850), (245, 804), (170, 799), (133, 765)),
        "inspect:wire": ((1294, 192), (1592, 185), (1598, 469), (1294, 487)),
        "trail_search:lantern_wire": ((1228, 457), (1300, 457), (1300, 507), (1218, 510)),
    },
    "square": {
        "inspect:tree": ((727, 65), (760, 13), (795, 45), (839, 68), (801, 91), (855, 164), (876, 209), (908, 262), (920, 324), (960, 385), (963, 448), (1000, 515), (979, 551), (903, 570), (800, 558), (658, 578), (592, 551), (645, 477), (662, 407), (682, 357), (674, 301), (713, 236), (709, 184), (749, 111)),
        "inspect:bench": ((1325, 776), (1390, 754), (1485, 779), (1519, 709), (1572, 683), (1745, 664), (1836, 650), (1837, 737), (1740, 784), (1735, 891), (1680, 916), (1565, 982), (1518, 992), (1481, 924), (1380, 950), (1325, 972), (1325, 910), (1308, 865)),
    },
    "archive": {
        "inspect:cabinet": ((382, 640), (448, 617), (538, 628), (660, 698), (655, 850), (494, 897), (383, 817)),
        "inspect:register": ((1290, 660), (1417, 505), (1510, 495), (1553, 502), (1681, 510), (1611, 688), (1461, 682)),
    },
    "cipher_room": {
        "inspect:medal": ((974, 600), (1084, 600), (1082, 745), (963, 746)),
        "inspect:letters": ((1396, 500), (1499, 309), (1769, 276), (1707, 514), (1390, 533)),
    },
    "safe_room": {
        "inspect:emblem": ((631, 581), (673, 555), (708, 534), (755, 554), (789, 586), (794, 646), (768, 689), (719, 706), (671, 689), (630, 653)),
        "inspect:register": ((1540, 563), (1604, 470), (1785, 465), (1734, 580)),
    },
    "lantern_room": {
        "inspect:charm": ((744, 659), (754, 640), (776, 643), (782, 669), (792, 689), (797, 735), (787, 752), (747, 752), (740, 730)),
        "inspect:receiver": ((1380, 331), (1649, 309), (1714, 333), (1710, 456), (1651, 478), (1376, 472)),
    },
}

# Hand-traced silhouettes on a 960x720 viewBox of the 1920x1440 atlas.
# These trace only public buildings/areas; hidden rooms use their host entrance.
MAP_REGIONS = {
    "office": ((9, 292), (54, 275), (53, 258), (67, 255), (70, 273),
               (155, 265), (155, 254), (173, 252), (176, 270), (222, 280),
               (224, 355), (230, 389), (225, 429), (191, 443), (181, 469),
               (139, 473), (119, 454), (110, 423), (68, 406), (66, 365),
               (23, 354), (12, 334)),
    "hotel": ((411, 63), (432, 50), (519, 48), (537, 42), (555, 51),
              (571, 41), (588, 56), (619, 56), (639, 86), (650, 101),
              (649, 207), (623, 221), (608, 235), (541, 242), (524, 229),
              (412, 228), (402, 178), (402, 100)),
    "market": ((68, 526), (99, 508), (129, 518), (160, 540), (205, 508),
               (227, 498), (263, 513), (282, 490), (319, 509), (349, 518),
               (385, 535), (399, 577), (415, 600), (401, 630), (360, 651),
               (324, 668), (278, 682), (235, 702), (180, 699), (139, 680),
               (115, 652), (114, 621), (97, 594), (86, 564)),
    "alley": ((0, 126), (24, 122), (67, 133), (110, 143), (168, 149),
              (171, 169), (207, 171), (211, 205), (194, 233), (153, 244),
              (100, 252), (45, 254), (0, 244)),
    "station": ((682, 80), (719, 56), (797, 49), (829, 36), (853, 32),
                (880, 39), (900, 52), (933, 52), (960, 67), (960, 121),
                (933, 136), (888, 153), (852, 173), (804, 194),
                (769, 181), (724, 164), (676, 147)),
    "ice_house": ((103, 60), (125, 42), (216, 29), (258, 32), (296, 47),
                  (298, 111), (267, 123), (248, 133), (247, 172),
                  (212, 186), (184, 171), (174, 150), (161, 117),
                  (108, 96)),
    "post_office": ((773, 310), (798, 294), (837, 282), (863, 281),
                    (884, 273), (929, 284), (960, 296), (960, 476),
                    (918, 478), (889, 464), (857, 463), (827, 445),
                    (785, 422), (777, 379)),
    "press_room": ((690, 207), (716, 194), (749, 196), (758, 184),
                   (774, 195), (810, 208), (852, 210), (862, 230),
                   (861, 253), (843, 277), (813, 283), (777, 301),
                   (769, 332), (740, 341), (702, 326), (689, 292)),
    "telegraph": ((578, 473), (608, 459), (649, 453), (680, 432), (686, 390),
                  (694, 383), (710, 387), (723, 444), (759, 456), (801, 472),
                  (823, 490), (824, 542), (849, 548), (845, 579),
                  (812, 594), (794, 638), (738, 656), (686, 645),
                  (641, 626), (605, 609), (580, 579)),
    "square": ((310, 292), (354, 269), (400, 271), (417, 234), (434, 238),
               (449, 275), (496, 277), (544, 259), (581, 277),
               (607, 305), (638, 326), (650, 363), (639, 403),
               (609, 435), (555, 456), (505, 466), (446, 471),
               (390, 463), (340, 449), (294, 424), (275, 387),
               (278, 347)),
}
MAP_PARENTS = {"archive": "hotel", "cipher_room": "hotel",
               "safe_room": "ice_house", "lantern_room": "telegraph"}
SCENE_LAYERS = {
    "scene:office": (("office_drawer_open.png", "i:brass_key"),
                     ("office_door_open.png", "door_open")),
    "scene:alley": (("alley_parcel_recovered.png", "i:dispatch"),),
}
ICONS = {"courier": "speak", "concierge": "speak", "door": "enter",
         "return": "enter", "hatch": "enter", "parcel": "collect"}


def asset(category, filename):
    if category not in CATEGORIES or not isinstance(filename, str) or not SAFE_NAME.fullmatch(filename):
        return None
    if not (ART_ROOT / category / filename).is_file():
        return None
    return PUBLIC_ROOT + category + "/" + filename


def scene_visual(kind, key, fallback, state):
    if kind == "scene":
        category, filename = "scenes", f"scene_{key}.webp"
    elif kind in ("mystery", "encounter"):
        category = "mysteries" if kind == "mystery" else "encounters"
        filename = f"{kind}_day_{key}.webp"
    else:
        category, filename = "maps", "winter_underworld_map.webp"
    primary = asset(category, filename)
    facts = set(state.get("flags", [])) | {"i:" + item for item in state.get("items", [])}
    layers = []
    if primary:
        for name, condition in SCENE_LAYERS.get(f"{kind}:{key}", ()):
            image = asset("layers", name) if condition in facts else None
            if image:
                layers.append({"src": image})
    return {"background": primary or fallback, "fallback": fallback, "layers": layers,
            "custom": bool(primary), "canvas": {"width": 1920, "height": 1440 if kind == "map" and primary else 1080}}


def hotspot_visual(spot, scene_id, action, visual, *, icon=None):
    out = dict(spot)
    position = HOTSPOT_LAYOUTS.get(scene_id, {}).get(action + ":" + spot["key"]) if visual["custom"] else None
    out["fallback_x"], out["fallback_y"] = spot["x"], spot["y"]
    if position:
        out["x"], out["y"] = position
    out["x"] = max(8, min(92, float(out["x"])))
    out["y"] = max(10, min(90, float(out["y"])))
    out["icon"] = icon or ICONS.get(spot["key"], "examine")
    if visual["custom"] and scene_id.startswith("scene:"):
        out["region"] = SCENE_REGIONS.get(scene_id.split(":", 1)[1], {}).get(
            action + ":" + spot["key"])
    return out


def decorate_trail_art(data):
    """Optional artwork follows server-owned discoveries and unlock state."""
    for trail in data:
        key = trail["key"]
        for clue in trail["found"]:
            if clue.get("key"):
                clue["image"] = asset("puzzles", f"trail_{key}_{clue['key']}.webp")
        if trail["solved"]:
            trail["open_image"] = asset("puzzles", f"{key}_open.webp")
    return data


# Visual tiers only; not reward odds. Only earned records are decorated.
COLLECTIBLE_RARITY = {"dispatch": "Rare", "city": "Common",
                      "encounter": "Uncommon", "secret": "Epic", "npc_quest": "Uncommon"}


def collectible_image(key):
    """Stable slot artwork, preserving the legacy PNG names."""
    from snowfall.platform.adventure_city import DISCOVERIES
    from snowfall.platform.adventure_quest_art import quest_art
    if key.startswith("npc_quest:"):
        return quest_art("collectibles", key.split(":", 1)[1])
    from snowfall.services.mysteries import CASES
    from snowfall.services.winter_fun import ENCOUNTERS

    registry = {"dispatch": "dispatch"}
    registry.update({f"city:{name}": name for name in DISCOVERIES})
    registry.update({f"encounter:{day}": f"encounter_{day}"
                     for day in range(1, len(ENCOUNTERS) + 1)})
    registry.update({f"secret:{case.day}": f"secret_{case.day}" for case in CASES})
    name = registry.get(key)
    if name is None:
        return None
    return (asset("collectibles", f"collectible_{name}.webp")
            or asset("collectibles", f"collectible_{name}.png"))


def decorate_casebook(book):
    from snowfall.platform.adventure_quest_art import decorate_quest_rows, quest_art
    decorate_quest_rows(book.get("npc_quests", []))
    book["quest_interface"] = {key: quest_art("interface", key) for key in ("journal_cover", "journal_pages", "showcase")}
    from snowfall.platform.adventure_characters import encounter_character, suspect_character

    for loc in book["locations"]:
        loc["image"] = asset("maps", f"map_{loc['key']}.webp")
    for item in book["collectibles"]:
        item["image"] = collectible_image(item["key"])
        item["rarity"] = COLLECTIBLE_RARITY.get(item["category"], "Common")
    for day in book["days"]:
        if day["status"] == "upcoming":
            continue
        for note in day["mystery"]["evidence"]:
            if note.get("key"):
                note["image"] = asset("objects", f"mystery_day_{day['day']}_{note['key']}.png")
        for note in day["mystery"]["interviews"]:
            if note.get("key"):
                note["character"] = suspect_character(day["day"], note["key"])
                note["image"] = (note["character"] or {}).get("image")
        mystery = day["mystery"]
        if mystery.get("status") == "solved" and mystery.get("culprit_key"):
            mystery["culprit"] = suspect_character(day["day"], mystery["culprit_key"])
        encounter = day.get("encounter")
        if encounter:
            from snowfall.platform.adventure_encounter_art import object_image

            for note in encounter.get("notes", []):
                if note.get("key"):
                    note["image"] = object_image(day["day"], note["key"], note.get("route_key", encounter.get("route_key")))
            if encounter.get("status") == "completed":
                encounter["character"] = encounter_character(day["day"])
                route = encounter.get("route_key")
                if route in ("help", "investigate", "prank"):
                    encounter["outcome_image"] = asset(
                        "encounters", f"encounter_day_{day['day']}_{route}_outcome.webp")
    decorate_trail_art(book.get("trails", []))
    return book


def decorate_adventure(view, state):
    from snowfall.platform.adventure_quest_art import decorate_quest_npcs
    decorate_quest_npcs(view["npcs"])
    from snowfall.platform.adventure_characters import (
        dialogue_character, encounter_character, suspect_character,
    )

    if view.get("dialogue"):
        view["dialogue"]["character"] = dialogue_character(view["dialogue"]["speaker"])
    scene = view["scene"]
    key = scene["key"]
    visual = scene_visual("map" if key == "city" else "scene", key, scene["art"], state)
    scene["visual"] = visual
    scene["hotspots"] = [hotspot_visual(h, f"scene:{key}", "inspect", visual) for h in scene["hotspots"]]
    for loc in view["city"]["locations"]:
        loc["image"] = asset("maps", f"map_{loc['key']}.webp")
        loc["map_region"] = MAP_REGIONS.get(loc["key"])
        loc["map_parent"] = MAP_PARENTS.get(loc["key"])
    for item in view["inventory"]:
        name = "dispatch_envelope" if item["key"] == "dispatch" else item["key"]
        item["image"] = asset("objects", f"item_{name}.png")
    for h in view["trails"]["objects"]:
        h.update(hotspot_visual(h, f"scene:{key}", "trail_search", visual, icon="search"))
    decorate_trail_art(view["trails"]["trails"])
    for lock in view["trails"]["locks"]:
        lock["image"] = (asset("puzzles", f"{lock['key']}_panel.webp")
                         or asset("puzzles", f"{lock['key']}_panel.png"))
    case = view.get("investigation")
    if case:
        day = case["day"]
        visual = scene_visual("mystery", day, case["art"], state)
        case["visual"] = visual
        case["puzzle"]["image"] = asset("puzzles", f"case_day_{day}.webp")
        case["clues"] = [hotspot_visual(h, f"mystery:{day}", "case_search", visual) for h in case["clues"]]
        case["distraction"] = hotspot_visual({"key": "distraction", "label": "Unusual object", "x": 90, "y": 85},
                                             f"mystery:{day}", "case_search", visual)
        # Never highlight an object until the canonical discovery has been saved.
        case["distraction"]["found"] = bool(case.get("red_herring"))
        case["distraction"]["accessible"] = True
        if visual["custom"]:
            regions = MYSTERY_REGIONS.get(day, {})
            for obj in [*case["clues"], case["distraction"]]:
                obj["region"] = regions.get(obj["key"])
        if case.get("red_herring"):
            case["distraction"]["image"] = asset(
                "objects", f"mystery_day_{day}_distraction.png")
        for clue in case["clues"]:
            if clue["found"]:
                clue["image"] = asset("objects", f"mystery_day_{day}_{clue['key']}.png")
        for suspect in case["suspects"]:
            suspect["character"] = suspect_character(day, suspect["key"])
            suspect["image"] = (suspect["character"] or {}).get("image")
        if case.get("solved") and case.get("culprit_key"):
            case["culprit"] = suspect_character(day, case["culprit_key"])
    encounter = view.get("encounter")
    if encounter:
        from snowfall.platform.adventure_encounter_art import decorate_encounter

        day = encounter["day"]
        encounter["character_profile"] = encounter_character(day)
        encounter["portrait"] = (encounter["character_profile"] or {}).get("image")
        decorate_encounter(encounter, state)
    decorate_casebook(view["casebook"])
    return view
