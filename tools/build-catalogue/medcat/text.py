"""Name and batch normalising, shared with the app (mobile/src/lib/core/matching.ts, batches.ts): keep them in step."""
import re

_NOISE = {"tablet", "tablets", "tab", "tabs", "capsule", "capsules", "cap", "caps", "ip", "bp", "usp",
          "mg", "mcg", "ml", "syrup", "strip", "churna", "powder"}


def normalise(text: str) -> str:
    t = text.lower()
    t = re.sub(r"(\d)\s*(mg|mcg|ml)\b", r"\1", t)  # "650mg" -> "650"
    t = re.sub(r"[^a-z0-9.%]+", " ", t)  # "Pan-D" -> "pan d"; never merges it with "pan"
    return " ".join(w for w in t.split() if w not in _NOISE)


def batch_key(batch_no: str) -> str:
    """'dl-24 11' and 'DL2411' are the same printed batch; letters and digits are never altered."""
    return re.sub(r"[^A-Z0-9]", "", batch_no.upper())
