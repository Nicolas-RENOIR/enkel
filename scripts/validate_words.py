#!/usr/bin/env python3
"""Valide data/words.csv.

Usage : python3 scripts/validate_words.py [chemin/vers/words.csv]

Vérifie :
  - CSV bien formé (guillemets corrects, 7 colonnes par ligne, UTF-8) ;
  - en-tête exact ;
  - exactement 365 lignes de données ;
  - colonne day = 1 à 365, dans l'ordre, sans trou ni doublon ;
  - aucun champ vide ;
  - aucun mot suédois en double ;
  - type parmi une liste connue ;
  - format du mot : article en/ett pour les noms, « att ... » pour les verbes.
Code de sortie 0 si tout est bon, 1 sinon.
"""
import csv
import sys
from pathlib import Path

EXPECTED_HEADER = ["day", "swedish", "french", "pronunciation", "type", "example_sv", "example_fr"]
EXPECTED_ROWS = 365
TYPES = {
    "nom", "verbe", "adjectif", "adverbe", "pronom", "préposition",
    "conjonction", "interjection", "numéral", "déterminant",
}
# Verbes modaux sans infinitif usuel en « att ... »
VERB_EXCEPTIONS = {"måste", "ska (skola)"}


def main() -> int:
    root = Path(__file__).resolve().parent.parent
    path = Path(sys.argv[1]) if len(sys.argv) > 1 else root / "data" / "words.csv"
    errors: list[str] = []
    warnings: list[str] = []

    try:
        raw = path.read_bytes()
        text = raw.decode("utf-8")
    except FileNotFoundError:
        print(f"ERREUR : fichier introuvable : {path}")
        return 1
    except UnicodeDecodeError as e:
        print(f"ERREUR : le fichier n'est pas en UTF-8 valide ({e})")
        return 1

    if text.startswith("﻿"):
        warnings.append("le fichier commence par un BOM UTF-8 (toléré, mais inutile)")
        text = text[1:]
    if not text.endswith("\n"):
        warnings.append("le fichier ne se termine pas par un saut de ligne")

    try:
        rows = list(csv.reader(text.splitlines(keepends=True), strict=True))
    except csv.Error as e:
        print(f"ERREUR : CSV mal formé : {e}")
        return 1

    if not rows:
        print("ERREUR : fichier vide")
        return 1

    header, data = rows[0], rows[1:]
    if header != EXPECTED_HEADER:
        errors.append(f"en-tête incorrect : {header} (attendu : {EXPECTED_HEADER})")

    # Lignes totalement vides (ex. double saut de ligne final)
    blank = [i for i, r in enumerate(data, start=2) if r == [] or r == [""]]
    for line in blank:
        errors.append(f"ligne {line} : ligne vide")
    data_lines = [(i, r) for i, r in enumerate(data, start=2) if not (r == [] or r == [""])]

    if len(data_lines) != EXPECTED_ROWS:
        errors.append(f"{len(data_lines)} lignes de données (attendu : {EXPECTED_ROWS})")

    seen_sv: dict[str, int] = {}
    seen_days: dict[int, int] = {}
    order_reported = False
    for expected_day, (line, row) in enumerate(data_lines, start=1):
        if len(row) != len(EXPECTED_HEADER):
            errors.append(f"ligne {line} : {len(row)} colonnes (attendu : {len(EXPECTED_HEADER)}) -> {row}")
            continue
        rec = dict(zip(EXPECTED_HEADER, row))

        for key, value in rec.items():
            if value.strip() == "":
                errors.append(f"ligne {line} : champ « {key} » vide")
            elif value != value.strip():
                warnings.append(f"ligne {line} : espaces en trop autour de « {key} »")

        try:
            day = int(rec["day"])
        except ValueError:
            errors.append(f"ligne {line} : day n'est pas un entier : {rec['day']!r}")
            continue
        if day in seen_days:
            errors.append(f"ligne {line} : day {day} déjà utilisé ligne {seen_days[day]}")
        seen_days[day] = line
        if day != expected_day and not order_reported:
            # On ne signale que la première rupture d'ordre, sinon tout le reste du fichier suivrait.
            errors.append(f"ligne {line} : day = {day}, attendu {expected_day} (ordre incorrect ou trou)")
            order_reported = True

        sv = rec["swedish"].strip().lower()
        if sv in seen_sv:
            errors.append(f"ligne {line} : doublon « {rec['swedish']} » (déjà ligne {seen_sv[sv]})")
        seen_sv[sv] = line

        typ = rec["type"].strip()
        if typ not in TYPES:
            errors.append(f"ligne {line} : type inconnu « {typ} » (autorisés : {', '.join(sorted(TYPES))})")
        if typ == "verbe" and not sv.startswith("att ") and sv not in VERB_EXCEPTIONS:
            errors.append(f"ligne {line} : verbe sans « att » : « {rec['swedish']} »")
        if typ == "nom" and not (
            sv.startswith(("en ", "ett ")) or sv.endswith(("(en)", "(ett)", "(pl.)"))
        ):
            errors.append(f"ligne {line} : nom sans article en/ett : « {rec['swedish']} »")

    missing = sorted(set(range(1, EXPECTED_ROWS + 1)) - set(seen_days))
    if missing:
        errors.append(f"jours manquants : {missing[:20]}{' ...' if len(missing) > 20 else ''}")

    # Fichiers audio (facultatifs) : signale ceux qui ne correspondent plus au CSV
    manifest_path = path.parent.parent / "audio" / "manifest.json"
    if manifest_path.exists() and not errors:
        import json, re
        files = json.loads(manifest_path.read_text(encoding="utf-8")).get("files", {})
        stale = []
        for _, row in data_lines:
            rec = dict(zip(EXPECTED_HEADER, row))
            d = int(rec["day"])
            word = re.sub(r"\s*\([^)]*\)", "", rec["swedish"]).strip()
            if files.get(f"{d:03d}-mot.mp3") != word:
                stale.append(f"{d:03d}-mot")
            if files.get(f"{d:03d}-exemple.mp3") != rec["example_sv"].strip():
                stale.append(f"{d:03d}-exemple")
        if stale:
            warnings.append(f"{len(stale)} fichier(s) audio absent(s) ou obsolète(s) ({', '.join(stale[:8])}"
                            f"{' ...' if len(stale) > 8 else ''}) : relancez scripts/generate_audio.py")

    for w in warnings:
        print(f"attention : {w}")
    if errors:
        for e in errors:
            print(f"ERREUR : {e}")
        print(f"\n{len(errors)} erreur(s) dans {path}")
        return 1

    print(f"OK : {path} — {len(data_lines)} mots, jours 1 à {EXPECTED_ROWS}, aucun doublon, aucun champ vide.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
