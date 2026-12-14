"""
Tez yozish darslari: kurrikulum va mashq matnlari.

Darslar juda sekin, kichik qadamlar bilan boradi. Har bir bo'lim 1-2 ta yangi tugmani o'rgatadi:
  key       — har bir yangi tugma alohida ("fff ff f"),
  pair      — bo'limning yangi tugmalari birga,
  mix       — yangi tugmalar oldin o'rganilganlar bilan aralash,
  words     — faqat o'rganilgan harflardan so'zlar,
  sentences — gaplar (haqiqiy so'zlar yetarli bo'lganda),
  review    — har uchinchi bo'limdan keyin hamma o'rganilganlarni katta takrorlash,
  intro     — bo'lim boshida animatsiyali ko'rsatma (qaysi barmoq qaysi tugmani bosadi),
  game      — har ikkinchi bo'lim oxirida o'yin: tushayotgan harf/so'zlarni yozib ushlash.
Oxirgi harf bo'limi: bosh harflar (Shift), tinish belgilari va to'liq gaplar.
Keyin tezlik bosqichlari (SPEED_STAGES): hamma tugmalar bilan tez so'zlar, gaplar, matn,
tezlik sinovi va o'yin; maqsad bosqichma-bosqich 18 dan 50 so'z/daq gacha oshadi.

Mashqlar qisqa (15-40 soniya). Hamma darslar ochiq: istalganini mashq qilish mumkin. Yozish
darsi faqat maqsad tezlikka va aniqlikka yetganda tugallangan hisoblanadi. Harflarni
o'rganishda aniqlik LEARN_ACCURACY, tezlik maqsadi 5 dan 20 gacha sekin o'sadi; yakuniy
bosqichda FINAL_SPEED va FINAL_ACCURACY.
"""
import json
import random
import re
from functools import lru_cache
from pathlib import Path

LEARN_ACCURACY = 80
FINAL_ACCURACY = 90
FINAL_SPEED = 15
# Yulduz uchun tezlik maqsadi (harflarni o'rganish bosqichlarida) 5 dan 20 gacha o'sadi
FIRST_TARGET = 5
LAST_TARGET = 20
MIN_ACCURACY = FINAL_ACCURACY

# Bo'limlar: yangi tugmalar. "*" — yakuniy bo'lim (bosh harflar va tinish belgilari).
UNITS = {
    "en": ["fj", "dk", "sl", "a;", "gh", "ei", "ru", "ty", "on", "wm", "vb", "cx", "pq", "z.,", "*"],
    "uz": ["fj", "dk", "sl", "a", "gh", "ei", "ru", "ty", "on", "m'", "bv", "xq", "cp", "z.,", "*"],
    "ru": ["ао", "вл", "ыд", "фж", "пр", "ке", "ми", "гш", "нт", "сь", "уц", "яч", "бю", "йз", "хъ", "щэ", "ё.", "*"],
}

# Tezlik bosqichlari: (maqsad tezlik, kerakli aniqlik). Hamma harflar o'rganilgandan keyin keladi.
SPEED_STAGES = [(18, 90), (22, 91), (26, 92), (30, 93), (35, 94), (40, 95), (45, 95), (50, 95)]
# Bo'limlar ro'yxatida tezlik bosqichi "+18" ko'rinishida yoziladi
SPEED_PREFIX = "+"
SPEED_LENGTHS = {"fastwords": 100, "sentences": 140, "text": 200, "test": 280}

# Maslahat bosqichlari: tez yozish haqidagi foydali matnlar (data/tips_<til>.json).
# Har bosqichda 10 ta dars; maqsad tezlik bosqich sayin 50 dan 59 gacha o'sadi.
TIP_PREFIX = "#"
TIP_FIRST_WPM = 50
TIP_ACCURACY = 95
TIPS_DIR = Path(__file__).resolve().parent / "data"

# Mashq turi -> matn uzunligi (belgilar)
LENGTHS = {
    "key": 24,
    "pair": 32,
    "mix": 40,
    "words": 56,
    "sentences": 84,
    "review": 76,
    "caps": 48,
    "punct": 64,
    "final": 120,
}
# O'yin: shuncha harf yoki so'z tushadi, o'tish uchun GAME_PASS tasini ushlash kerak
GAME_ITEMS = 20
GAME_PASS = 14
# Matnsiz mashqlar (tezlik va aniqlik o'lchanmaydi)
SPECIAL_KINDS = {"intro", "game"}
# Shu turdagi mashqlar ekranda katta kataklarda ko'rsatiladi
TILE_KINDS = {"key", "pair", "mix"}

DATA_FILE = Path(__file__).resolve().parent / "data" / "texts.json"
WORD_RE = {
    "uz": re.compile(r"[a-z']+"),
    "en": re.compile(r"[a-z']+"),
    "ru": re.compile(r"[а-яё]+"),
}
SENTENCE_SPLIT = re.compile(r"(?<=[.!?])\s+")
VOWELS = set("aeiouаоуыэяеёию")
# Gaplar mashqi shuncha haqiqiy so'z topilgandan keyin qo'shiladi
SENTENCE_MIN_WORDS = 25


@lru_cache(maxsize=None)
def tips(lang):
    """[(sarlavha, [matnlar]), ...] — matnlar shu tilning tugmalari bilan yoziladigan qilib tozalangan."""
    keys = set()
    for k in UNITS[lang]:
        if k != "*":
            keys.update(k)
    data = json.loads((TIPS_DIR / f"tips_{lang}.json").read_text(encoding="utf-8"))
    out = []
    for stage in data:
        texts = []
        for t in stage["texts"]:
            clean = _clean_sentence(t, keys, keep_case=True)
            if clean:
                texts.append(clean)
        out.append((stage["title"], texts))
    return tuple(out)


def all_units(lang):
    """Harf bo'limlari, tezlik bosqichlari va maslahat bosqichlari."""
    return (
        UNITS[lang]
        + [f"{SPEED_PREFIX}{wpm}" for wpm, _ in SPEED_STAGES]
        + [f"{TIP_PREFIX}{i + 1}" for i in range(len(tips(lang)))]
    )


def is_speed_unit(marker):
    return marker.startswith(SPEED_PREFIX)


def is_tip_unit(marker):
    return marker.startswith(TIP_PREFIX)


def learned_keys(lang, unit):
    keys = set()
    for k in all_units(lang)[: unit + 1]:
        if k != "*" and not is_speed_unit(k) and not is_tip_unit(k):
            keys.update(k)
    return keys


@lru_cache(maxsize=None)
def _lessons(lang):
    lessons = []
    units = UNITS[lang]
    for u, new in enumerate(units):
        lessons.append({"unit": u, "kind": "intro", "keys": "" if new == "*" else new})
        if new == "*":
            for kind in ("caps", "punct", "final", "game", "final"):
                lessons.append({"unit": u, "kind": kind, "keys": ""})
            continue
        for key in new:
            lessons.append({"unit": u, "kind": "key", "keys": key})
        if len(new) > 1:
            lessons.append({"unit": u, "kind": "pair", "keys": new})
        if u > 0:
            lessons.append({"unit": u, "kind": "mix", "keys": new})
        lessons.append({"unit": u, "kind": "words", "keys": new})
        if len(_words_for(lang, learned_keys(lang, u))) >= SENTENCE_MIN_WORDS:
            lessons.append({"unit": u, "kind": "sentences", "keys": new})
        if u % 3 == 2:
            lessons.append({"unit": u, "kind": "review", "keys": ""})
        if u % 2 == 1:
            lessons.append({"unit": u, "kind": "game", "keys": ""})
    last = len(lessons) - 1
    for n, lesson in enumerate(lessons):
        target = FIRST_TARGET + round((LAST_TARGET - FIRST_TARGET) * n / last)
        if lesson["kind"] == "key":
            target = max(FIRST_TARGET, target - 1)
        final = units[lesson["unit"]] == "*"
        lesson.update(
            n=n,
            target=FINAL_SPEED if final else target,
            tiles=lesson["kind"] in TILE_KINDS,
            require_speed=True,
            min_accuracy=FINAL_ACCURACY if final else LEARN_ACCURACY,
        )
        if lesson["kind"] in SPECIAL_KINDS:
            lesson["target"] = 0
        if lesson["kind"] == "game":
            lesson["game"] = {"items": GAME_ITEMS, "pass": GAME_PASS}

    # Tezlik bosqichlari oxiriga qo'shiladi, shuning uchun oldingi darslar raqami o'zgarmaydi
    for i, (wpm, accuracy) in enumerate(SPEED_STAGES):
        u = len(units) + i
        kinds = ["fastwords", "sentences", "text"] + (["game"] if i % 2 == 1 else []) + ["test"]
        for kind in kinds:
            lesson = {
                "unit": u,
                "kind": kind,
                "keys": "",
                "n": len(lessons),
                "target": 0 if kind == "game" else wpm,
                "tiles": False,
                "require_speed": True,
                "min_accuracy": accuracy,
            }
            if kind == "game":
                # O'yin ham bosqich sayin tezlashadi
                lesson["game"] = {"items": GAME_ITEMS, "pass": GAME_PASS, "speed": round(1.15 + 0.1 * i, 2)}
            lessons.append(lesson)

    # Maslahat bosqichlari eng oxirida: har bir matn alohida dars
    base = len(units) + len(SPEED_STAGES)
    for i, (_, texts) in enumerate(tips(lang)):
        for j in range(len(texts)):
            lessons.append({
                "unit": base + i,
                "kind": "tip",
                "keys": "",
                "n": len(lessons),
                "tip": j,
                "target": TIP_FIRST_WPM + i,
                "tiles": False,
                "require_speed": True,
                "min_accuracy": TIP_ACCURACY,
            })
    return tuple(lessons)


def lesson_count(lang):
    return len(_lessons(lang))


def target_wpm(lang, n):
    return _lessons(lang)[n]["target"]


def lesson_kind(lang, n):
    return _lessons(lang)[n]["kind"]


def game_stars(caught, total, errors):
    if total != GAME_ITEMS or caught < GAME_PASS:
        return 0
    if caught == total and errors <= 2:
        return 3
    if caught >= 17:
        return 2
    return 1


def stars_for(target, wpm, accuracy, require_speed=True, min_accuracy=MIN_ACCURACY):
    """0 — o'tilmadi. Tezlik talab qilinmasa, maqsad faqat 2-3 yulduz uchun kerak."""
    if accuracy < min_accuracy:
        return 0
    if require_speed:
        if wpm < target:
            return 0
        if wpm >= target + 10 and accuracy >= 98:
            return 3
        if wpm >= target + 5 and accuracy >= 95:
            return 2
        return 1
    if wpm >= target + 5 and accuracy >= 97:
        return 3
    if wpm >= target and accuracy >= 92:
        return 2
    return 1


def lesson_stars(lang, n, wpm, accuracy):
    lesson = _lessons(lang)[n]
    return stars_for(lesson["target"], wpm, accuracy, lesson["require_speed"], lesson["min_accuracy"])


def curriculum(lang):
    return {
        "lang": lang,
        "units": all_units(lang),
        "tip_titles": [title for title, _ in tips(lang)],
        "min_accuracy": MIN_ACCURACY,
        "lessons": [dict(lesson) for lesson in _lessons(lang)],
    }


@lru_cache(maxsize=1)
def _corpus():
    """Matnlar bazasidan so'zlar (chastotasi bilan) va gaplar."""
    try:
        texts = json.loads(DATA_FILE.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        texts = []
    words = {lang: {} for lang in UNITS}
    sentences = {lang: [] for lang in UNITS}
    for item in texts:
        lang = item.get("lang")
        if lang not in UNITS:
            continue
        body = item.get("body", "")
        for w in WORD_RE[lang].findall(body.lower()):
            w = w.strip("'")
            if 2 <= len(w) <= 9:
                words[lang][w] = words[lang].get(w, 0) + 1
        for s in SENTENCE_SPLIT.split(body):
            s = s.strip()
            if 20 <= len(s) <= 110:
                sentences[lang].append(s)
    return words, sentences


def _words_for(lang, keys):
    """O'rganilgan harflar bilan yoziladigan, unli harfi bor haqiqiy so'zlar (ko'p uchraydiganlari oldin)."""
    words, _ = _corpus()
    allowed = [w for w in words[lang] if set(w) <= keys and set(w) & VOWELS and len(set(w)) > 1]
    allowed.sort(key=lambda w: -words[lang][w])
    return allowed[:150]


def _pseudo_word(rng, keys, new):
    """O'rganilgan harflardan so'zga o'xshash birikma: undosh-unli navbatma-navbat, yangi harflarga urg'u."""
    pool = sorted(keys - set(".,;'"))
    vowels = [c for c in pool if c in VOWELS]
    consonants = [c for c in pool if c not in VOWELS]
    new_v = [c for c in new if c in vowels]
    new_c = [c for c in new if c in consonants]
    if not vowels or not consonants:
        return "".join(rng.choice(pool) for _ in range(rng.randint(2, 4)))
    word = []
    first_vowel = rng.random() < 0.3
    for i in range(rng.randint(3, 5)):
        if (i % 2 == 0) != first_vowel:
            word.append(rng.choice(new_c if new_c and rng.random() < 0.5 else consonants))
        else:
            word.append(rng.choice(new_v if new_v and rng.random() < 0.5 else vowels))
    return "".join(word)


def _fill(parts_source, length):
    out = []
    size = 0
    while size < length:
        part = parts_source()
        if out and part == out[-1]:
            part = parts_source()
        out.append(part)
        size += len(part) + 1
    return " ".join(out)


def _letters_drill(rng, keys, new, length):
    new_keys = list(new)
    pool = sorted(keys)

    def group():
        kind = rng.random()
        if kind < 0.3:
            return rng.choice(new_keys) * rng.randint(2, 3)
        if kind < 0.65:
            return "".join(rng.choice(new_keys) for _ in range(rng.randint(2, 4)))
        return "".join(rng.choice(new_keys if rng.random() < 0.5 else pool) for _ in range(rng.randint(3, 5)))

    return _fill(group, length)


def _words_drill(rng, lang, keys, new, length):
    words = _words_for(lang, keys)[:80]
    with_new = [w for w in words if set(w) & set(new)][:50]
    # Haqiqiy so'z kam bo'lsa (dastlabki bo'limlar), so'zga o'xshash birikmalar ko'proq qo'shiladi
    real_share = min(0.9, len(words) / 25)

    def word():
        if words and rng.random() < real_share:
            return rng.choice(with_new if with_new and rng.random() < 0.6 else words)
        return _pseudo_word(rng, keys, new)

    return _fill(word, length)


def _clean_sentence(s, keys, keep_case):
    """Gapni o'rganilgan tugmalar bilan yoziladigan ko'rinishga keltiradi (yoki None)."""
    if not keep_case:
        s = s.lower()
    allowed_punct = {c for c in ".,;'" if c in keys}
    out = []
    for ch in s:
        low = ch.lower()
        if ch == " " or low in keys:
            out.append(ch)
        elif ch in "-—":
            out.append(" ")
        elif ch in ".,;:!?«»\"" and ch not in allowed_punct:
            continue
        else:
            return None
    text = re.sub(r"\s+", " ", "".join(out)).strip()
    return text if len(text) >= 15 else None


def _sentences_drill(rng, lang, keys, new, length, final=False):
    _, sentences = _corpus()
    pool = []
    for s in sentences[lang]:
        cleaned = _clean_sentence(s, keys, keep_case=final)
        if cleaned:
            if final and not cleaned[0].isupper():
                continue
            pool.append(cleaned)
    if len(pool) >= 4:
        rng.shuffle(pool)
        out = []
        size = 0
        for s in pool:
            if size >= length:
                break
            if size and size + len(s) > length + 40:
                continue
            out.append(s)
            size += len(s) + 1
        if size >= length * 0.6:
            return " ".join(out)
    # Haqiqiy gap topilmasa — so'zlardan uzunroq ibora
    return _words_drill(rng, lang, keys, new, length)


def _capitals_drill(rng, lang, keys, step, length):
    words = _words_for(lang, keys)[:120]
    if step == 0:
        def part():
            w = rng.choice(words)
            return w[0].upper() + w[1:]
        return _fill(part, length)

    def phrase():
        n = rng.randint(2, 4)
        ws = [rng.choice(words) for _ in range(n)]
        ws[0] = ws[0][0].upper() + ws[0][1:]
        return " ".join(ws) + rng.choice([".", ".", ","])

    text = _fill(phrase, length)
    return text.rstrip(",") + ("" if text.endswith(".") else ".")


PUNCT = set(".,;'")


def _punct_drill(rng, lang, keys, marks, length):
    """Tinish belgisi so'zga yopishib yoziladi: "dala. kel, o'g'il"."""
    words = _words_for(lang, keys - PUNCT)[:60]

    def part():
        mark = rng.choice(marks)
        if mark == "'":
            # O'zbekcha o' va g' — apostrof harfdan keyin keladi
            if words and rng.random() < 0.5:
                with_apo = [w for w in _words_for(lang, keys) if "'" in w][:40]
                if with_apo:
                    return rng.choice(with_apo)
            return rng.choice([c for c in "og" if c in keys] or ["o"]) + "'"
        base = rng.choice(words) if words else _pseudo_word(rng, keys - PUNCT, "")
        return base + mark

    return _fill(part, length)


def _game_items(rng, lang, keys, new, final=False):
    """O'yin uchun harflar (dastlabki bo'limlar) yoki qisqa so'zlar."""
    words = [w for w in _words_for(lang, keys - PUNCT) if len(w) <= 6][:80]
    letters = sorted(keys - PUNCT)
    items = []
    while len(items) < GAME_ITEMS:
        if len(words) >= 12:
            item = rng.choice(words)
            if final and rng.random() < 0.4:
                item = item[0].upper() + item[1:]
        elif len(words) >= 4 and rng.random() < 0.5:
            item = rng.choice(words)
        else:
            pool = [c for c in new if c in letters] if new and rng.random() < 0.5 else letters
            item = "".join(rng.choice(pool) for _ in range(rng.randint(1, 2)))
        if not items or item != items[-1]:
            items.append(item)
    return items


def _key_drill(rng, lang, keys, key, length):
    """Bitta yangi tugma: "fff ff f ffff"."""
    if key in PUNCT:
        return _punct_drill(rng, lang, keys, [key], length)
    return _fill(lambda: key * rng.randint(1, 4), length)


def _speed_text(rng, lang, keys, kind):
    """Tezlik bosqichlari: hamma tugmalar, haqiqiy so'zlar va bosh harfli, tinish belgili gaplar."""
    if kind == "game":
        return " ".join(_game_items(rng, lang, keys, "", final=True))
    length = SPEED_LENGTHS[kind]
    if kind == "fastwords":
        # Eng ko'p uchraydigan so'zlar: ularni tez yozish umumiy tezlikni eng ko'p oshiradi
        words = _words_for(lang, keys - PUNCT)[:60]
        return _fill(lambda: rng.choice(words), length)
    return _sentences_drill(rng, lang, keys, "", length, final=True)


def lesson_text(lang, n, seed=None):
    rng = random.Random(seed)
    lesson = _lessons(lang)[n]
    unit, kind = lesson["unit"], lesson["kind"]
    keys = learned_keys(lang, unit)
    new = all_units(lang)[unit]
    if is_tip_unit(new):
        return tips(lang)[unit - len(UNITS[lang]) - len(SPEED_STAGES)][1][lesson["tip"]]
    if is_speed_unit(new):
        return _speed_text(rng, lang, keys, kind)
    length = LENGTHS.get(kind, 0)

    marks = [c for c in new if c in PUNCT]
    if kind == "intro":
        return ""
    if kind == "game":
        return " ".join(_game_items(rng, lang, keys, "" if new == "*" else new, final=new == "*"))
    if kind == "key":
        return _key_drill(rng, lang, keys, lesson["keys"], length)
    if kind == "pair":
        if marks:
            return _punct_drill(rng, lang, keys, marks, length)
        return _letters_drill(rng, set(new), new, length)
    if kind == "mix" and marks:
        return _punct_drill(rng, lang, keys, marks, length)
    if kind == "mix":
        return _letters_drill(rng, keys, new, length)
    if kind == "words":
        return _words_drill(rng, lang, keys, new, length)
    if kind == "sentences":
        return _sentences_drill(rng, lang, keys, new, length)
    if kind == "review":
        return _words_drill(rng, lang, keys, "".join(sorted(keys)), length)
    if kind == "caps":
        return _capitals_drill(rng, lang, keys, 0, length)
    if kind == "punct":
        return _capitals_drill(rng, lang, keys, 1, length)
    return _sentences_drill(rng, lang, keys, "", length, final=True)
