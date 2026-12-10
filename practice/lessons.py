"""
Tez yozish darslari: kurrikulum va mashq matnlari.

Har bir bo'lim (unit) bir nechta yangi tugmani o'rgatadi va 3 ta qisqa darsdan iborat:
  0 — harflar (yangi tugmalarni takrorlash),
  1 — so'zlar (faqat o'rganilgan harflardan),
  2 — gaplar.
Oxirgi bo'lim — bosh harflar (Shift) va tinish belgilari bilan haqiqiy gaplar.

Dars o'tilishi uchun aniqlik >= MIN_ACCURACY va tezlik >= darsning maqsadi bo'lishi kerak.
"""
import json
import random
import re
from functools import lru_cache
from pathlib import Path

MIN_ACCURACY = 90
STEPS = ("letters", "words", "sentences")

# Bo'limlar: yangi tugmalar. "*" — yakuniy bo'lim (bosh harflar va tinish belgilari).
UNITS = {
    "en": ["fj", "dk", "sl", "a;", "gh", "ei", "ru", "ty", "on", "wm", "vb", "cx", "pq", "z.,", "*"],
    "uz": ["fj", "dk", "sl", "agh", "ei", "ru", "ty", "on", "m'", "bv", "xq", "cp", "z.,", "*"],
    "ru": ["ао", "вл", "ыд", "фж", "пр", "ке", "ми", "гш", "нт", "сь", "уц", "яч", "бю", "йзх", "щэъё.", "*"],
}

# Darsdagi matn uzunligi (belgilar), bosqich bo'yicha
LENGTHS = (60, 90, 120)

DATA_FILE = Path(__file__).resolve().parent / "data" / "texts.json"
WORD_RE = {
    "uz": re.compile(r"[a-z']+"),
    "en": re.compile(r"[a-z']+"),
    "ru": re.compile(r"[а-яё]+"),
}
SENTENCE_SPLIT = re.compile(r"(?<=[.!?])\s+")
VOWELS = set("aeiouаоуыэяеёию")


def lesson_count(lang):
    return len(UNITS[lang]) * len(STEPS)


def target_wpm(lang, n):
    """Dars maqsadi (so'z/daqiqa): bo'limlar oldinga borgan sari 8 dan 26 gacha o'sadi."""
    unit, step = divmod(n, len(STEPS))
    last = len(UNITS[lang]) - 1
    base = 8 + round(18 * unit / last)
    return max(6, base - 2) if step == 0 else base


def stars_for(target, wpm, accuracy):
    if accuracy < MIN_ACCURACY or wpm < target:
        return 0
    if wpm >= target + 10 and accuracy >= 98:
        return 3
    if wpm >= target + 5 and accuracy >= 95:
        return 2
    return 1


def learned_keys(lang, unit):
    keys = set()
    for k in UNITS[lang][: unit + 1]:
        if k != "*":
            keys.update(k)
    return keys


def curriculum(lang):
    lessons = []
    for n in range(lesson_count(lang)):
        unit, step = divmod(n, len(STEPS))
        lessons.append(
            {
                "n": n,
                "unit": unit,
                "step": STEPS[step],
                "keys": UNITS[lang][unit],
                "target": target_wpm(lang, n),
            }
        )
    return {
        "lang": lang,
        "units": UNITS[lang],
        "min_accuracy": MIN_ACCURACY,
        "lessons": lessons,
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
        elif ch in ".,;:!?-—«»\"" and ch not in allowed_punct:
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


def lesson_text(lang, n, seed=None):
    rng = random.Random(seed)
    unit, step = divmod(n, len(STEPS))
    new = UNITS[lang][unit]
    keys = learned_keys(lang, unit)
    length = LENGTHS[step]

    if new == "*":
        if step == 2:
            return _sentences_drill(rng, lang, keys, "", 150, final=True)
        return _capitals_drill(rng, lang, keys, step, length)
    if step == 0:
        return _letters_drill(rng, keys, new, length)
    if step == 1:
        return _words_drill(rng, lang, keys, new, length)
    return _sentences_drill(rng, lang, keys, new, length)
