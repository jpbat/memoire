"""Transcribe audio files locally with faster-whisper (CPU, free).
Usage: python transcribe.py <audio> [<audio> ...]  -> one JSON line per file: {"file","language","text"} or {"file","error"}
"""
import json
import os
import sys

from faster_whisper import WhisperModel

MODEL = os.environ.get("WHISPER_MODEL", "small")
model = WhisperModel(MODEL, device="cpu", compute_type="int8",
                     download_root=os.environ.get("WHISPER_MODELS_DIR") or os.path.join(os.path.dirname(__file__), "..", "models"))

for f in sys.argv[1:]:
    try:
        segments, info = model.transcribe(f, vad_filter=True, beam_size=1)
        text = " ".join(s.text.strip() for s in segments).strip()
        print(json.dumps({"file": f, "language": info.language, "text": text}, ensure_ascii=False), flush=True)
    except Exception as e:  # keep going with the other files
        print(json.dumps({"file": f, "error": str(e)}, ensure_ascii=False), flush=True)
