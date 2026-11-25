"""Shared veterinary domain glossary, Whisper biasing prompts, and deterministic drug/allergy resolver."""
from __future__ import annotations

import re
from difflib import SequenceMatcher
from typing import Any, Dict, List, Optional, Tuple


VET_DRUG_CATALOG: Tuple[Dict[str, Any], ...] = (
    {
        "canonical_name": "Posatex Otic Suspension",
        "aliases": ("Posatex", "Posatex ear drops", "Posatex drops", "Orbifloxacin Mometasone Posaconazole"),
        "ingredient_class": "Orbifloxacin / Mometasone / Posaconazole",
        "default_route": "otic (ear)",
        "allergy_classes": ("fluoroquinolone", "steroid"),
    },
    {
        "canonical_name": "Epi-Otic Advanced Ear Cleaner",
        "aliases": ("Epi-Otic", "EpiOtic", "daily ear cleaner", "medicated ear cleaner"),
        "ingredient_class": "Salicylic Acid Otic Cleanser",
        "default_route": "otic (ear)",
        "allergy_classes": ("salicylate",),
    },
    {
        "canonical_name": "Apoquel 16mg Chewable",
        "aliases": ("Apoquel", "Apoquel 16mg", "Apoquel 16 mg", "Oclacitinib"),
        "ingredient_class": "JAK Inhibitor",
        "default_route": "oral",
        "allergy_classes": ("jak inhibitor",),
        "contains_animal_protein": True,
    },
    {
        "canonical_name": "Clavamox Drops / Tablets",
        "aliases": ("Clavamox", "Amoxicillin-Clavulanate", "Amoxicillin Clavulanate", "Augmentin"),
        "ingredient_class": "Penicillin / Beta-Lactam",
        "default_route": "oral",
        "allergy_classes": ("penicillin", "beta-lactam", "amoxicillin"),
    },
    {
        "canonical_name": "Metacam Oral Suspension",
        "aliases": ("Metacam", "Meloxicam"),
        "ingredient_class": "NSAIDs / Meloxicam",
        "default_route": "oral",
        "allergy_classes": ("nsaid", "nsaids", "meloxicam"),
    },
    {
        "canonical_name": "Simplicef (Cefpodoxime Proxetil)",
        "aliases": ("Simplicef", "Cefpodoxime", "Cefpodoxime Proxetil"),
        "ingredient_class": "Cephalosporin / Beta-Lactam Cross-Reactive",
        "default_route": "oral",
        "allergy_classes": ("cephalosporin", "beta-lactam"),
    },
    {
        "canonical_name": "Terramycin Ophthalmic Ointment",
        "aliases": ("Terramycin", "Terramycin eye ointment", "Oxytetracycline"),
        "ingredient_class": "Tetracycline Ophthalmic",
        "default_route": "ophthalmic",
        "allergy_classes": ("tetracycline",),
    },
    {
        "canonical_name": "Rimadyl (Carprofen)",
        "aliases": ("Rimadyl", "Carprofen", "Carprofen chewable"),
        "ingredient_class": "NSAIDs / Carprofen",
        "default_route": "oral",
        "allergy_classes": ("nsaid", "nsaids", "carprofen"),
        "contains_animal_protein": True,
    },
    {
        "canonical_name": "Gabapentin",
        "aliases": ("Gabapentin", "Neurontin"),
        "ingredient_class": "Gabapentinoid Analgesic",
        "default_route": "oral",
        "allergy_classes": ("gabapentin",),
    },
    {
        "canonical_name": "Semintra Oral Solution",
        "aliases": ("Semintra", "Telmisartan"),
        "ingredient_class": "Angiotensin Receptor Blocker",
        "default_route": "oral",
        "allergy_classes": ("arb", "telmisartan"),
    },
    {
        "canonical_name": "Revolution Plus",
        "aliases": ("Revolution Plus", "Revolution", "Selamectin", "Sarolaner"),
        "ingredient_class": "Isoxazoline / Avermectin Parasiticide",
        "default_route": "topical",
        "allergy_classes": ("isoxazoline", "selamectin"),
    },
    {
        "canonical_name": "Cerenia (Maropitant)",
        "aliases": ("Cerenia", "Maropitant", "Maropitant citrate"),
        "ingredient_class": "NK-1 Receptor Antagonist Antiemetic",
        "default_route": "oral / subcutaneous",
        "allergy_classes": ("maropitant",),
    },
    {
        "canonical_name": "Metronidazole",
        "aliases": ("Metronidazole", "Flagyl"),
        "ingredient_class": "Nitroimidazole Antibiotic",
        "default_route": "oral",
        "allergy_classes": ("metronidazole", "nitroimidazole"),
    },
    {
        "canonical_name": "FortiFlora Probiotic",
        "aliases": ("FortiFlora", "Purina FortiFlora", "Fortiflora probiotic"),
        "ingredient_class": "Probiotic Supplement",
        "default_route": "oral (top-dressed)",
        "allergy_classes": (),
        "contains_animal_protein": True,
    },
    {
        "canonical_name": "Sulfadimethoxine (Albon)",
        "aliases": ("Sulfadimethoxine", "Albon", "TMS", "Trimethoprim-Sulfa", "Sulfa"),
        "ingredient_class": "Sulfonamides",
        "default_route": "oral",
        "allergy_classes": ("sulfonamide", "sulfonamides", "sulfa"),
    },
)

VET_APPROVED_VACCINES = (
    "DHPP",
    "DA2PP",
    "DAPP",
    "Rabies",
    "Bordetella",
    "Leptospirosis",
    "Lyme",
    "Canine Influenza",
    "FVRCP",
    "FeLV",
)
_VACCINE_CANONICAL_LOOKUP = {v.lower(): v for v in VET_APPROVED_VACCINES}
_VACCINE_CANONICAL_LOOKUP.update({
    "fvrcp booster": "FVRCP",
    "dhpp booster": "DHPP",
    "da2pp booster": "DA2PP",
    "dapp booster": "DAPP",
    "rabies vaccine": "Rabies",
    "bordetella vaccine": "Bordetella",
    "leptospirosis vaccine": "Leptospirosis",
    "lepto": "Leptospirosis",
    "lyme vaccine": "Lyme",
    "felv vaccine": "FeLV",
    "influenza": "Canine Influenza",
})


CANINE_ONLY_VACCINES = frozenset({"DHPP", "DA2PP", "DAPP", "Leptospirosis", "Canine Influenza", "Lyme"})
FELINE_ONLY_VACCINES = frozenset({"FVRCP", "FeLV"})


def infer_patient_species(transcript: Optional[str]) -> Optional[str]:
    """Deterministically infer canine/feline/other species when clearly mentioned."""
    low = (transcript or "").lower()
    if not low:
        return None
    feline_hits = len(re.findall(r"\b(cat|cats|kitten|kitty|feline|fvrcp|felv|fiv|tabby|siamese|persian|billi)\b", low))
    canine_hits = len(re.findall(r"\b(dog|dogs|puppy|pup|canine|dhpp|da2pp|dapp|leptospirosis|bordetella|kutta)\b", low))
    other_hits = len(
        re.findall(
            r"\b(rabbit|bunny|avian|bird|parrot|cockatiel|parakeet|hamster|guinea pig|ferret|reptile|turtle|tortoise|snake|lizard|horse|equine|goat|sheep)\b",
            low,
        )
    )
    if feline_hits > canine_hits and feline_hits >= other_hits:
        return "feline"
    if canine_hits > feline_hits and canine_hits >= other_hits:
        return "canine"
    if other_hits > 0:
        return "other"
    return None


def canonicalize_vaccines(
    raw_items: List[str],
    transcript: Optional[str] = None,
    species: Optional[str] = None,
) -> List[str]:
    """Allow only canonical vet vaccines, enforce transcript grounding + species compatibility, and deduplicate."""
    seen = set()
    cleaned: List[str] = []
    t_low = (transcript or "").lower()
    eff_species = species or (infer_patient_species(transcript) if transcript else None)
    for raw in raw_items or []:
        text = str(raw or "").strip()
        if not text:
            continue
        low = text.lower()
        # Block allergy classes or medication names from leaking into administered vaccines
        if any(bad in low for bad in ("sulfonamide", "sulfa", "penicillin", "beta-lactam", "nsaid", "carprofen", "allergy")):
            continue
        segments = re.split(r"[,/&+]|\band\b|\bor\b", low)
        for seg in segments:
            seg = seg.strip()
            if not seg:
                continue
            for key, canonical in _VACCINE_CANONICAL_LOOKUP.items():
                if not re.search(rf"\b{re.escape(key)}\b", seg):
                    continue
                if eff_species == "feline" and canonical in CANINE_ONLY_VACCINES:
                    continue
                if eff_species == "canine" and canonical in FELINE_ONLY_VACCINES:
                    continue
                if transcript is not None:
                    # Must have transcript evidence matching canonical name or alias key
                    if not (
                        re.search(rf"\b{re.escape(canonical.lower())}\b", t_low)
                        or re.search(rf"\b{re.escape(key)}\b", t_low)
                    ):
                        continue
                if canonical not in seen:
                    seen.add(canonical)
                    cleaned.append(canonical)
    return cleaned


def extract_transcript_vaccines(transcript: Optional[str]) -> List[str]:
    """Deterministically rescue spoken administered/due vaccines from transcript."""
    if not transcript:
        return []
    found: List[str] = []
    # Scan sentences mentioning vaccination/shot/booster/today/ki
    for sent in re.split(r"[.!?\n]+", transcript):
        if re.search(r"\b(vaccin\w*|booster|shot|teeka|administer\w*|give|ki)\b", sent, re.IGNORECASE):
            for v in canonicalize_vaccines([sent], transcript=transcript):
                if v not in found:
                    found.append(v)
    return found


VET_ALLERGY_CLASSES = (
    "Sulfonamides",
    "Penicillin",
    "Beta-Lactam",
    "NSAIDs",
    "Carprofen",
    "Chicken protein",
    "Beef protein",
)

# Concise natural-prose prompt kept <= 48 Whisper tokens for English mode;
# ur / ur-en / auto translate mode intentionally uses 0 prompt tokens to avoid non-English corruption.
_WHISPER_EN_PROMPT = (
    "Veterinary SOAP: Semintra, Cerenia, Revolution Plus, Simplicef, Carprofen, "
    "Clavamox, FVRCP, DHPP, Rabies."
)


def build_whisper_initial_prompt(language: str) -> str:
    """Return <= 48-token EN natural prose prompt for 'en', or '' (0 tokens) for ur/ur-en/auto/ur-script."""
    lang = (language or "ur").strip().lower()
    if lang == "en":
        return _WHISPER_EN_PROMPT
    return ""


_ASR_VET_REPLACEMENTS: Tuple[Tuple[re.Pattern[str], str], ...] = (
    (re.compile(r"\bair\s+mites?\b", re.IGNORECASE), "ear mites"),
    (re.compile(r"\bblurred\s+test\b", re.IGNORECASE), "blood test"),
    (re.compile(r"\bpanel\s+blurred\b", re.IGNORECASE), "panel blood"),
    (re.compile(r"\b(?:serenia|sirenia)\b", re.IGNORECASE), "Cerenia"),
    (re.compile(r"\b(?:smintra|symitra|semintraliquid)\b", re.IGNORECASE), "Semintra"),
    (
        re.compile(r"\brevolution\s+plus\s+tropical\s+piped\b", re.IGNORECASE),
        "Revolution Plus topical pipette",
    ),
    (re.compile(r"\bnosia\b", re.IGNORECASE), "nausea"),
    (re.compile(r"\b(?:tarar|tarter)\b", re.IGNORECASE), "tartar"),
    (
        re.compile(r"\bheart\s+and\s+lungs?\s+excretion\b", re.IGNORECASE),
        "heart and lungs auscultation",
    ),
    (re.compile(r"\bfvrcp\b", re.IGNORECASE), "FVRCP"),
    (re.compile(r"\bsdma\b", re.IGNORECASE), "SDMA"),
)


def has_hydration_double_negation(text: str) -> bool:
    """Detect Urdu/English double-negation ambiguity like 'hydration status mild. dehydration is not good'."""
    if not text:
        return False
    return bool(
        re.search(
            r"\bhydration(?:\s+status)?[^.\n]{0,20}\bmild\b[^.\n]{0,20}(?:dehydration\s+is\s+not|not\s+dehydrated|no\s+dehydration)"
            r"|\bmild\.?\s+dehydration\s+is\s+not\s+good\b"
            r"|\bmild\s+dehydration\b(?:\W+\w+){0,6}\W+\b(?:not|no)\b",
            text,
            re.IGNORECASE,
        )
    )


def normalize_vet_asr_text(text: str) -> str:
    """Deterministic post-ASR veterinary phrase normalizer (runs before SOAP extraction)."""
    if not text:
        return ""
    out = text
    for pat, repl in _ASR_VET_REPLACEMENTS:
        out = pat.sub(repl, out)
    # Strip stray Roman-Urdu auxiliary 'ham'/'hain' sandwiched inside English clinical phrases
    out = re.sub(
        r"\b([A-Za-z]{4,})\s+(?:ham|hain)\b(?=\s*[.,;!?]|\s+(?:and|or|with|for|on|in|today|is|are|after|so)\b|$)",
        r"\1",
        out,
        flags=re.IGNORECASE,
    )
    out = re.sub(r"[ \t]+", " ", out).strip()
    if has_hydration_double_negation(out) and "[VERIFY HYDRATION:" not in out:
        out = f"{out} [VERIFY HYDRATION: double-negation ambiguity detected in audio]".strip()
    return out


def clean_asr_transcript(text: str) -> str:
    """Structural post-ASR cleanup plus deterministic veterinary phrase normalization."""
    if not text:
        return ""
    cleaned = re.sub(r"[ \t]+", " ", text).strip()
    cleaned = re.sub(r"\s+([,.;?!])", r"\1", cleaned)
    cleaned = re.sub(r"([,.;])\s*\1+", r"\1", cleaned)
    cleaned = re.sub(
        r"(?:(?<=^)|(?<=\n)|(?<=[.?!]\s))\b(doctor|dr|vet|veterinarian|owner|pet owner)\s*:\s*",
        lambda m: f"{m.group(1).title()}: ",
        cleaned,
        flags=re.IGNORECASE,
    )
    cleaned = normalize_vet_asr_text(cleaned)
    return re.sub(r"\n{3,}", "\n\n", cleaned).strip()


def _phonetic_key(raw: str) -> str:
    """Deterministic Double-Metaphone-inspired phonetic skeleton tuned for vet pharmacology."""
    s = re.sub(r"[^a-z0-9]", "", (raw or "").lower())
    if not s:
        return ""
    # Common vet ASR phonetic equivalences (e.g. Kef Podoxyme -> cefpodoxime, ph->f)
    replacements = (
        ("ph", "f"),
        ("kef", "sef"),
        ("cef", "sef"),
        ("ci", "si"),
        ("ce", "se"),
        ("cy", "si"),
        ("c", "k"),
        ("q", "k"),
        ("x", "ks"),
        ("z", "s"),
        ("y", "i"),
        ("wh", "w"),
        ("sh", "s"),
        ("ch", "k"),
        ("th", "t"),
        ("mycin", "misin"),
        ("myzin", "misin"),
        ("brizin", "misin"),
    )
    for src, dst in replacements:
        s = s.replace(src, dst)
    # Collapse consecutive duplicate characters
    deduped = []
    for ch in s:
        if not deduped or deduped[-1] != ch:
            deduped.append(ch)
    s = "".join(deduped)
    if len(s) <= 2:
        return s
    # Keep first char plus consonant skeleton so vowel shifts weigh less phonetically
    return s[0] + re.sub(r"[aeiou]", "", s[1:])


def _levenshtein_similarity(a: str, b: str) -> float:
    s1 = re.sub(r"[^a-z0-9]+", "", (a or "").lower())
    s2 = re.sub(r"[^a-z0-9]+", "", (b or "").lower())
    if not s1 or not s2:
        return 0.0
    if s1 == s2:
        return 1.0
    la, lb = len(s1), len(s2)
    prev = list(range(lb + 1))
    for i, ca in enumerate(s1, start=1):
        curr = [i]
        for j, cb in enumerate(s2, start=1):
            cost = 0 if ca == cb else 1
            curr.append(min(curr[-1] + 1, prev[j] + 1, prev[j - 1] + cost))
        prev = curr
    return 1.0 - (prev[-1] / max(la, lb, 1))


def _composite_drug_similarity(spoken: str, candidate: str) -> float:
    spoken_norm = re.sub(r"[^a-z0-9]+", "", (spoken or "").lower())
    cand_norm = re.sub(r"[^a-z0-9]+", "", (candidate or "").lower())
    if not spoken_norm or not cand_norm:
        return 0.0
    if spoken_norm == cand_norm:
        return 1.0
    lev = _levenshtein_similarity(spoken_norm, cand_norm)
    seq = SequenceMatcher(None, spoken_norm, cand_norm).ratio()
    phon_a = _phonetic_key(spoken)
    phon_b = _phonetic_key(candidate)
    phon_sim = _levenshtein_similarity(phon_a, phon_b) if phon_a and phon_b else 0.0
    # Slight boost when the longer term clearly embeds a brand/generic token (>=5 chars)
    if len(spoken_norm) >= 5 and (spoken_norm in cand_norm or cand_norm in spoken_norm):
        return round(min(0.95, max(lev, seq, 0.85)), 3)
    return round(0.45 * lev + 0.20 * seq + 0.35 * phon_sim, 3)


def check_allergy_conflict(
    entry: Dict[str, Any], known_allergies: Optional[List[str]]
) -> Optional[str]:
    if not known_allergies:
        return None
    classes = [c.lower() for c in entry.get("allergy_classes", ())]
    ing = str(entry.get("ingredient_class", "")).lower()
    name = str(entry.get("canonical_name", "")).lower()
    for raw_allergy in known_allergies:
        allergy = (raw_allergy or "").strip().lower()
        if not allergy:
            continue
        if (
            allergy in ing
            or allergy in name
            or any(allergy in c or c in allergy for c in classes)
        ):
            return f"Documented allergy '{raw_allergy}' conflicts with {entry['ingredient_class']}."
        if ("chicken" in allergy or "beef" in allergy or "protein" in allergy) and entry.get(
            "contains_animal_protein"
        ):
            return (
                f"Documented food sensitivity '{raw_allergy}' may conflict with flavored chewable/"
                f"protein base in {entry['canonical_name']} — verify hypoallergenic formulation."
            )
    return None


_DOSE_ROUTE_NOISE_RE = re.compile(
    r"\b(?:\d+(?:\.\d+)?\s*(?:mg|ml|mcg|g|drops?|tablets?|tabs?|capsules?)|"
    r"topical(?:\s+application)?|oral(?:\s+administration|ly)?|subcutaneous(?:ly)?|"
    r"intramuscular|ophthalmic(?:\s+ointment)?|otic|eye\s+ointment|ear\s+drops?|"
    r"once\s+daily|twice\s+daily|monthly|daily|sq|im)\b",
    re.IGNORECASE,
)


def _strip_dose_route_noise(raw: str) -> str:
    cleaned = _DOSE_ROUTE_NOISE_RE.sub(" ", raw or "")
    return re.sub(r"\s+", " ", cleaned).strip()


def resolve_drug_name(
    spoken_name: str, known_allergies: Optional[List[str]] = None
) -> Dict[str, Any]:
    """Two-stage deterministic fuzzy + phonetic catalog resolver with 3 confidence tiers.

    Tiers:
      - >= 0.88: High confidence (MATCH / MISMATCH on allergy)
      - 0.55 - 0.87: Medium confidence (NEEDS_REVIEW — "Needs Confirmation — Did you mean ...?")
      - < 0.55: Low confidence (UNKNOWN — preserves `[UNVERIFIED DRUG: "<verbatim>"]`, no substitute)
    """
    verbatim = (spoken_name or "").strip()
    if not verbatim:
        return {
            "verbatim": "",
            "tier": "low",
            "status": "UNKNOWN",
            "score": 0.0,
            "matched_canonical": None,
            "ingredient_class": None,
            "display_label": '[UNVERIFIED DRUG: ""]',
            "prompt_text": None,
            "allergy_conflict": None,
            "blocks_confirmation": True,
        }

    core_name = _strip_dose_route_noise(verbatim)
    candidates_to_score = [verbatim]
    if core_name and len(core_name) >= 4 and core_name.lower() != verbatim.lower():
        candidates_to_score.append(core_name)

    best_entry: Optional[Dict[str, Any]] = None
    best_score = 0.0
    for entry in VET_DRUG_CATALOG:
        candidates = (entry["canonical_name"], *entry["aliases"])
        score = max(
            _composite_drug_similarity(probe, cand)
            for probe in candidates_to_score
            for cand in candidates
        )
        if score > best_score:
            best_score = score
            best_entry = entry

    allergy_reason = check_allergy_conflict(best_entry, known_allergies) if best_entry else None

    if best_entry and best_score >= 0.88:
        return {
            "verbatim": verbatim,
            "tier": "high",
            "status": "MISMATCH" if allergy_reason else "MATCH",
            "score": round(best_score, 2),
            "matched_canonical": best_entry["canonical_name"],
            "ingredient_class": best_entry["ingredient_class"],
            "display_label": best_entry["canonical_name"],
            "prompt_text": None,
            "allergy_conflict": allergy_reason,
            "blocks_confirmation": bool(allergy_reason),
        }

    if best_entry and best_score >= 0.55:
        return {
            "verbatim": verbatim,
            "tier": "medium",
            "status": "NEEDS_REVIEW",
            "score": round(best_score, 2),
            "matched_canonical": best_entry["canonical_name"],
            "ingredient_class": best_entry["ingredient_class"],
            "display_label": verbatim,
            "prompt_text": f"Needs Confirmation — Did you mean {best_entry['canonical_name']}?",
            "allergy_conflict": allergy_reason,
            "blocks_confirmation": True,
        }

    return {
        "verbatim": verbatim,
        "tier": "low",
        "status": "UNKNOWN",
        "score": round(best_score, 2),
        "matched_canonical": None,
        "ingredient_class": None,
        "display_label": f'[UNVERIFIED DRUG: "{verbatim}"]',
        "prompt_text": f'[UNVERIFIED DRUG: "{verbatim}"] — manual clinician entry required.',
        "allergy_conflict": None,
        "blocks_confirmation": True,
    }
