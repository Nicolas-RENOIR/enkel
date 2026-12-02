#!/usr/bin/env python3
"""Génère les fichiers audio (voix suédoise) du site à partir de data/words.csv.

Pour chaque jour N, crée :
  audio/NNN-mot.mp3      le mot   (ex. « en dag »)
  audio/NNN-exemple.mp3  la phrase d'exemple
et audio/manifest.json, qui associe chaque fichier au texte prononcé.
Le site ne joue un fichier que si ce texte correspond encore au CSV : après la
modification d'un mot, l'ancien audio n'est plus utilisé tant qu'on n'a pas relancé
ce script (qui ne régénère que ce qui a changé).

Voix : Piper (synthèse vocale libre, locale) avec une voix suédoise libre,
par défaut sv_SE-nst-medium (KBLab / Bibliothèque nationale de Suède, données CC0).

Installation (une fois) :
  python3 -m venv .venv-audio
  .venv-audio/bin/pip install piper-tts lameenc
  .venv-audio/bin/python -m piper.download_voices sv_SE-nst-medium --download-dir voices

Utilisation :
  .venv-audio/bin/python scripts/generate_audio.py --voice voices/sv_SE-nst-medium.onnx
Options : --force (tout régénérer), --only 1-10 (quelques jours, pour essayer).
"""
import argparse
import csv
import io
import json
import re
import sys
import wave
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CSV_PATH = ROOT / "data" / "words.csv"
AUDIO_DIR = ROOT / "audio"
MANIFEST = AUDIO_DIR / "manifest.json"

BITRATE_KBPS = 48        # mono, largement suffisant pour la voix
WORD_SLOWDOWN = 1.15     # le mot seul un peu plus lent que la phrase (length_scale Piper)
SENTENCE_SLOWDOWN = 1.05


def speakable(text: str) -> str:
    """Même règle que speakableText() dans app.js : on retire les annotations entre parenthèses."""
    return re.sub(r"\s*\([^)]*\)", "", text).strip()


def parse_range(spec: str) -> set:
    days = set()
    for part in spec.split(","):
        if "-" in part:
            a, b = part.split("-")
            days.update(range(int(a), int(b) + 1))
        else:
            days.add(int(part))
    return days


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--voice", required=True, help="chemin du modèle Piper .onnx (le .onnx.json doit être à côté)")
    ap.add_argument("--force", action="store_true", help="régénérer tous les fichiers")
    ap.add_argument("--only", help="jours à générer, ex. 1-10 ou 1,5,24")
    args = ap.parse_args()

    try:
        from piper import PiperVoice, SynthesisConfig
        import lameenc
    except ImportError as e:
        print(f"Module manquant ({e.name}). Installez : pip install piper-tts lameenc")
        return 1

    voice_path = Path(args.voice)
    if not voice_path.exists():
        print(f"Modèle introuvable : {voice_path}")
        return 1
    voice = PiperVoice.load(str(voice_path))
    voice_name = voice_path.name.replace(".onnx", "")

    with CSV_PATH.open(encoding="utf-8", newline="") as f:
        rows = list(csv.DictReader(f))
    only = parse_range(args.only) if args.only else None

    AUDIO_DIR.mkdir(exist_ok=True)
    manifest = {"voice": voice_name, "files": {}}
    if MANIFEST.exists() and not args.force:
        old = json.loads(MANIFEST.read_text(encoding="utf-8"))
        if old.get("voice") == voice_name:
            manifest["files"] = old.get("files", {})

    def synth_mp3(text: str, slowdown: float) -> bytes:
        buf = io.BytesIO()
        with wave.open(buf, "wb") as wav:
            voice.synthesize_wav(text, wav, syn_config=SynthesisConfig(length_scale=slowdown))
        buf.seek(0)
        with wave.open(buf, "rb") as wav:
            rate, channels, pcm = wav.getframerate(), wav.getnchannels(), wav.readframes(wav.getnframes())
        enc = lameenc.Encoder()
        enc.set_bit_rate(BITRATE_KBPS)
        enc.set_in_sample_rate(rate)
        enc.set_channels(channels)
        enc.set_quality(2)
        return enc.encode(pcm) + enc.flush()

    made = skipped = 0
    for row in rows:
        day = int(row["day"])
        if only and day not in only:
            continue
        for kind, text, slow in (("mot", speakable(row["swedish"]), WORD_SLOWDOWN),
                                 ("exemple", row["example_sv"].strip(), SENTENCE_SLOWDOWN)):
            name = f"{day:03d}-{kind}.mp3"
            path = AUDIO_DIR / name
            if not args.force and path.exists() and manifest["files"].get(name) == text:
                skipped += 1
                continue
            path.write_bytes(synth_mp3(text, slow))
            manifest["files"][name] = text
            made += 1
            print(f"  {name}  {text}")

    # On retire du manifeste les fichiers qui n'existent plus
    manifest["files"] = {k: v for k, v in sorted(manifest["files"].items()) if (AUDIO_DIR / k).exists()}
    MANIFEST.write_text(json.dumps(manifest, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    total = sum(p.stat().st_size for p in AUDIO_DIR.glob("*.mp3"))
    print(f"\n{made} fichier(s) généré(s), {skipped} déjà à jour. Dossier audio : {total / 1e6:.1f} Mo.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
