# WHAT SOUNDS THE SAME IN SWEDISH (used by ear-check.py and short-clips.py).
# Compare rule (ours, stated once): capitals and punctuation do not count; a number in digits is the number in words; a letter is its name (S = ess);
# where the border between two written words lies is not heard (i dag = idag, mitt emot = mittemot). Pairs with the same sound are listed in SAME.
# What CAN be heard counts: glas / glass, en / ett, stor / stort, halv nio / nio, skriva / skriver. There is no "nearly right".
import re
import unicodedata

LANG = "sv"
LEAD = "Lyssna och upprepa."
# The names help with a sentence; one word alone gets LEAD instead (names do harm there: measured in the French course).
NAMES = "Svenska, i Stockholm. Karin Ekström, Hina Qureshi, Imran, Khalid Mansour, Rania, Yusuf, Erik, Johan, Maria Sandberg, Liljeholmen, Vaxholm, Södertälje, Faisalabad, Lahore, Alexandria, Pakistan, Egypten, Skatteverket, Migrationsverket, SL-appen, BankID, vårdcentralen, sfi."
ONES = "noll ett två tre fyra fem sex sju åtta nio tio elva tolv tretton fjorton femton sexton sjutton arton nitton".split()
TENS = "_ _ tjugo trettio fyrtio femtio sextio sjuttio åttio nittio".split()
FIRST = "_ första andra tredje fjärde femte sjätte sjunde åttonde nionde".split()
ORDINALS = FIRST + "tionde elfte tolfte trettonde fjortonde femtonde sextonde sjuttonde artonde nittonde tjugonde".split() + ["tjugo" + o for o in FIRST[1:]] + ["trettionde", "trettioförsta"]
W = "a-zåäöéèáàüïë"
LETTERS = dict(zip("abcdefghijklmnopqrstuvwxyzåäö", "a be se de e eff ge hå i ji kå ell em enn o pe ku ärr ess te u ve dubbelve eks y säta å ä ö".split()))
LETTERS_ALSO = {"ah": "a", "bé": "be", "ce": "se", "cé": "se", "sé": "se", "dé": "de", "eh": "e", "é": "e", "ef": "eff", "äff": "eff", "gé": "ge", "ho": "hå", "jie": "ji", "gi": "ji", "ko": "kå", "el": "ell", "äll": "ell", "emm": "em", "ämm": "em", "en": "enn", "än": "enn", "änn": "enn", "oh": "o", "pé": "pe", "q": "ku", "er": "ärr", "err": "ärr", "är": "ärr", "es": "ess", "äss": "ess", "té": "te", "uh": "u", "vé": "ve", "ex": "eks", "äks": "eks", "zäta": "säta", "zeta": "säta", "seta": "säta", "sätta": "säta"}
NAME_OF = {v: k for k, v in LETTERS.items()}
SAME = [  # in Swedish as spoken in Stockholm these are one sound: "de" and "dem" are said "dom", "mig / dig / sig" are said "mej / dej / sej"; a short e = a short ä
        "de dom dem", "mig mej", "dig dej", "sig sej", "och ock", "ägg egg", "vecka väcka", "hälsning hälsening_ helsning", "men män", "hjälp jälp jelp hjelp", "ljus jus", "djur jur", "gjort jort", "hjul jul", "hörn hörnn",
        "ok okej okay", "klockan kl", "kronor kr", "nummer nr", "moské moske mosque_", "cricket kricket kriket krikket criquet", "juice jos jous_ djus", "app app", "appen appen", "email e-mail mejl_", "halal hallal", "urdu ordu urdo_", "tv teve", "wc vece", "sfi sfi", "pendeltåg pendltåg", "cykel cyckel", "kaffe caffe", "te the t", "kö köö",
        # the normal Swedish sound of the written word: "vad" is said "va", "bredvid" is said "brevid"; c before e is s; rs in "mars" is the sch of "marsch"; "te" is also the name of the letter T
        "vad va", "bredvid brevid", "vicevärd visevärd", "mars marsch masch", "hej hei", "hejdå hejdo_",
        # names: only another way to write the same sound
        "hina hinna_ heena hena_", "khalid kalid chalid khaled_ kahlid", "imran emran_ imrahn", "rania ranja raniya", "yusuf yousuf jusuf josef_ youssuf", "karin carin", "erik eric", "johan johann", "maria marija", "qureshi kureshi koreshi quraishi qureschi kureischi kureshy", "mansour mansur mansor", "ekström ekstrom eckström", "sandberg sandbergh", "faisalabad fajsalabad faisalabat faizalabad feisalabad", "lahore lahor lahår", "liljeholmen liljeholm_ lilleholmen_ liljaholmen", "södertälje södertelje", "vaxholm waxholm", "alexandria aleksandria"]


def number(n):
    if n < 20:
        return ONES[n]
    if n < 100:
        t, u = divmod(n, 10)
        return TENS[t] + (ONES[u] if u else "")
    if n < 1000:
        h, r = divmod(n, 100)
        return ("" if h == 1 else ONES[h]) + "hundra" + (number(r) if r else "")
    if 1100 <= n < 2000:  # a year: 1995 = nittonhundranittiofem
        h, r = divmod(n, 100)
        return ONES[h] + "hundra" + (number(r) if r else "")
    if n < 10000:
        k, r = divmod(n, 1000)
        return ("" if k == 1 else ONES[k]) + "tusen" + (number(r) if r else "")
    return " ".join(ONES[int(d)] for d in str(n))


CLASS = {}
for group in SAME:
    g = [w.replace("-", "") for w in group.split() if not w.endswith("_")]
    for w in g:
        CLASS[w] = g[0]
MONTHS = "januari|februari|mars|april|maj|juni|juli|augusti|september|oktober|november|december"


def words(s, digits="number", letters=False, ett=False):
    """what is heard, as a list of sounds-alike classes"""
    s = unicodedata.normalize("NFC", s).replace("’", "'").replace("\u00a0", " ")
    if letters:  # H, I, N, A → the listener writes HINA
        s = re.sub(rf"\b[A-ZÅÄÖ]{{2,}}\b", lambda m: " ".join(m[0]), s)
        s = re.sub(r"\bdubbel[ -]?(?:ve|v)\b", "dubbelve", s.lower())
    s = s.lower().replace("'", "")
    s = re.sub(rf"\b([12]?\d|3[01]):?[ea]?\b\.?(?= (?:{MONTHS}|våning))", lambda m: ORDINALS[int(m[1])] if int(m[1]) else m[0], s)
    s = re.sub(r"\b([12]?\d|3[01]):[ea]\b", lambda m: ORDINALS[int(m[1])] if int(m[1]) else m[0], s)
    # a time in digits is read as it stands: 8.30 = åtta trettio. "halv nio", "kvart över" must be heard as words
    s = re.sub(r"\b(\d{1,2})[:.](\d\d)\b(?! ?kr)", lambda m: number(int(m[1])) + ("" if m[2] == "00" else " " + number(int(m[2]))), s)
    s = re.sub(r"(\d+)(?:[,:]00|:-|,-)? ?(?:kr\b\.?|(?<=:-))", r"\1 kronor", s)
    s = re.sub(r"(\d+) ?kg\b\.?", r"\1 kilo", re.sub(r"(\d+) ?%", r"\1 procent", s))
    s = re.sub(r"(?<=\d)[ .](?=\d{3}\b)", "", s)
    s = re.sub(r"\d+", (lambda m: " " + " ".join(ONES[int(d)] for d in m[0]) + " ") if digits == "digits" else (lambda m: " " + number(int(m[0])) + " "), s)
    if ett:  # 100 = etthundra, 1000 = ettusen
        s = re.sub(r"\bhundra", "etthundra", re.sub(r"\btusen", "ettusen", s))
    s = re.sub(rf"(?<=[{W}])-(?=[{W}])", "" if not letters else " ", s)
    out = []
    for w in re.findall(rf"[{W}]+", s):
        if letters:
            w = LETTERS.get(w, w)
            w = LETTERS_ALSO.get(w, w)
        out.append(CLASS.get(w, w) if not letters or w not in NAME_OF else w)
    return out


def spelled(s):
    """a row of three letters or letter names: "Y, I, U", "hå, i, enn, a" """
    t = re.split(r"[,.:?!–— -]+", s.strip(" .?!"))
    one = [x in NAME_OF or (len(x) == 1 and x.isalpha() and x.isupper()) for x in t]
    return any(all(one[i:i + 3]) for i in range(len(one) - 2))


def same(want, heard, voice=""):
    a = words(want)
    has_digit = re.search(r"\d", heard)
    for b in [words(heard)] + ([words(heard, "digits"), words(heard, ett=True)] if has_digit else []):
        # where the border between two words is written is not heard: i dag = idag
        if a == b or "".join(a) == "".join(b):
            return True
    # the listener sometimes writes a short sentence twice; the clip's length is measured, so a clip that really says it twice fails there
    if any(len(b) == k * len(a) and b == a * k for b in (words(heard), words(heard, "digits")) for k in (2, 3)):
        return True
    row = spelled(want)
    if (row or len(want.strip(" .!?")) == 1) and words(want, letters=True) == words(heard, letters=True):
        return True
    # letters said one by one may be written as one word: hå, i, enn, a → HINA. The names around the row are compared by their class first
    if row:
        raw = lambda s: "".join(NAME_OF.get(w, w) for w in words(s, letters=True))
        # the letter Q is called "ku", and the listener may write that name as it sounds: KU, U, R, E, S, H, I
        return raw(heard) in (raw(want), raw(want).replace("q", "ku"))
    return False


RULES = [  # want, heard, is it the same sound?
    ("Jag heter Khalid.", "jag heter Kalid", True), ("Klockan är halv nio.", "Klockan är halv 9.", True), ("Klockan är halv nio.", "Klockan är 8.30.", False), ("Klockan är halv nio.", "Klockan är nio.", False), ("Klockan är kvart i nio.", "Klockan är kvart i 9.", True), ("Klockan är kvart i nio.", "Klockan är kvart över nio.", False), ("tjugosju", "27", True), ("trettiotvå", "32", True), ("tjugoåtta", "28", True), ("tjugoåtta", "82", False), ("hundra", "100", True), ("etthundra", "100", True), ("tjugoett", "21", True), ("sjutton", "17", True), ("sjutton", "sjuttio", False), ("fyrtio", "fjorton", False), ("tretton", "trettio", False),
    ("Åttahundra kronor!", "800 kronor!", True), ("Åttahundra kronor!", "800 kr", True), ("Tvåhundra kronor.", "300 kronor", False), ("nittonhundranittiofem", "1995", True), ("Ett kilo tomater, tjugo kronor.", "1 kilo tomater, 20 kronor.", True), ("Hina fyller år den fjärde februari.", "Hina fyller år den 4 februari.", True), ("Hina fyller år den fjärde februari.", "Hina fyller år den 4:e februari.", True), ("Hina fyller år den fjärde februari.", "Hina fyller år den 6 februari.", False), ("Lördag den sjätte februari har vi fest.", "Lördag den 6 februari har vi fest.", True), ("Vi bor på tredje våningen.", "Vi bor på 3:e våningen.", True), ("Vi bor på tredje våningen.", "Vi bor på 3 våningen.", True), ("den första september", "den 1 september", True),
    ("Hina: hå, i, enn, a.", "Hina, H, I, N, A.", True), ("Hina: hå, i, enn, a.", "Hina, H-I-N-A.", True), ("Hina: hå, i, enn, a.", "Hina, HINA.", True), ("Hina: hå, i, enn, a.", "Hina, H, I, M, A.", False), ("Ku, u, ärr, e, ess, hå, i.", "Q-U-R-E-S-H-I.", True), ("Ku, u, ärr, e, ess, hå, i.", "Q, U, R, E, S, H, I.", True), ("Ku, u, ärr, e, ess, hå, i.", "Q, U, R, E, S, H, E.", False), ("Ku, u, ärr, e, ess, hå, i.", "K-U-U-R-E-S-H-I.", True), ("Ku, u, ärr, e, ess, hå, i.", "K-U-R-E-S-H-I.", False), ("Ku, u, ärr, e, ess, hå, i.", "K-U-U-R-E-S-H-Y.", False), ("Erik: e, ärr, i, kå.", "Erik, E, R, I, K.", True), ("A, Y, I, U, O, Å.", "A, Y, I, U, O, Å.", True), ("A, Y, I, U, O, Å.", "A, Y, I, U, Å, Å.", False), ("B, P, D, T, G, K.", "BPDTGK", True), ("Hej! H, E, J.", "Hej! H-E-J.", True), ("Hej! H, E, J.", "Hej! H-E.", False),
    ("H", "Hå.", True), ("W", "Dubbel-v.", True), ("Z", "Säta!", True), ("J", "Ji.", True), ("S", "Es.", True), ("D", "De.", True), ("E", "Ä.", False), ("Å", "O.", False), ("B", "D.", False), ("Y", "I.", False), ("K", "Kå", True), ("G", "J.", False), ("N", "M.", False),
    ("Vad bra! Vi ses.", "Va bra! Vi ses.", True), ("Vad bra! Vi ses.", "Var bra! Vi ses.", False), ("bredvid", "Brevid.", True), ("bredvid", "bred", False), ("vicevärd", "Visevärd.", True), ("vicevärd", "värd", False), ("mars", "Marsch.", True), ("mars", "maj", False), ("te", "T.", True), ("te", "D.", False), ("vykort", "vikort", False), ("jag", "ja", False),
    ("Glas. Glass.", "Glas. Glass.", True), ("Glas. Glass.", "Glass. Glass.", False), ("Glas. Glass.", "Glas. Glas.", False), ("en", "ett", False), ("Huset är stort.", "Huset är stor.", False), ("skriva", "Skriver.", False), ("hus", "huset", False), ("De bor här.", "Dom bor här.", True), ("I dag är det tisdag.", "Idag är det tisdag.", True), ("mitt emot", "mittemot", True), ("Vi ses på torsdag.", "Vi ses på tisdag.", False), ("Ja, i SL-appen.", "Ja, i SL-appen.", True), ("Ja, i SL-appen.", "Ja, i SL appen.", True), ("Ja, jag älskar cricket!", "Ja, jag älskar kricket!", True), ("Tack.", "Tack. Tack.", True), ("Tack. Hej då!", "Tack. Tack.", False), ("Varsågod.", "Var så god.", True),
    ("Jag har ont i halsen.", "Jag har ont i magen.", False), ("Jag är trött.", "Jag är trött, tack.", False), ("Jag är trött i dag.", "Jag är trött.", False), ("Den är billig.", "Det är billigt.", False), ("sju", "tjugo", False), ("sju", "sjuk", False), ("sex", "sexton", False), ("bil", "bild", False), ("kort", "kor", False), ("bord", "bor", False), ("barn", "ban", False), ("min", "din", False), ("hans", "hennes", False), ("vill", "vilja", False), ("tåg", "tog", False), ("öga", "höga", False), ("Han är här.", "Hon är här.", False), ("Var är Khalid?", "Vad är Khalid?", False), ("nej", "Nej, nej, ja.", False),
]
