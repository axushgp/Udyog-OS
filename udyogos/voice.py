"""Hinglish/English Voice Transcription (ElevenLabs Scribe primary + Groq Whisper fallback) & Intent Extractor."""

from __future__ import annotations

import http.client
import json
import logging
import os
import re
import urllib.error
import urllib.request
import uuid
from typing import Any, Final

from .agents import ops_agent
from .llm import tls_context

log = logging.getLogger("udyogos.voice")

GROQ_DEFAULT_BASE: Final = "https://api.groq.com/openai/v1"
WHISPER_MODELS: Final[tuple[str, ...]] = ("whisper-large-v3-turbo", "whisper-large-v3")
ELEVENLABS_STT_URL: Final = "https://api.elevenlabs.io/v1/speech-to-text"
ELEVENLABS_STT_MODELS: Final[tuple[str, ...]] = ("scribe_v2", "scribe_v1")

_NON_SPEECH_TAG_RE: Final = re.compile(
    r"\[(?:music|silence|noise|applause|laughs|laughter|phone beeping|inaudible|background noise|cough|sigh)[^\]]*\]"
    r"|\((?:music|silence|noise|inaudible|background noise)\)",
    re.I,
)

_MIME_EXT_MAP: Final[dict[str, str]] = {
    "audio/webm": "webm",
    "video/webm": "webm",
    "audio/wav": "wav",
    "audio/x-wav": "wav",
    "audio/wave": "wav",
    "audio/mpeg": "mp3",
    "audio/mp3": "mp3",
    "audio/ogg": "ogg",
    "audio/mp4": "m4a",
    "audio/m4a": "m4a",
    "audio/aac": "aac",
    "audio/flac": "flac",
}

_LOCATION_DISTRICT_MAP: Final[tuple[tuple[str, str, str, str], ...]] = (
    ("pithampur", "Dhar", "Pithampur", "pithampur-sector-1-2-3"),
    ("natrax", "Dhar", "NATRAX Pithampur", "natrax-smart-industrial-park"),
    ("dhar", "Dhar", "Dhar", "pithampur-sector-1-2-3"),
    ("dewas", "Dewas", "Dewas", "dewas-industrial-area"),
    ("mandideep", "Raisen", "Mandideep", "mandideep-industrial-area"),
    ("raisen", "Raisen", "Mandideep", "mandideep-industrial-area"),
    ("sanwer", "Indore", "Sanwer Road, Indore", "sanwer-road-indore"),
    ("indore", "Indore", "Indore", "sanwer-road-indore"),
    ("bhopal", "Bhopal", "Bhopal", "mandideep-industrial-area"),
    ("ujjain", "Ujjain", "Ujjain", "dewas-industrial-area"),
    ("mohasa", "Narmadapuram", "Mohasa-Babai", "mohasa-babai-bulk-drug"),
    ("babai", "Narmadapuram", "Mohasa-Babai", "mohasa-babai-bulk-drug"),
    ("narmadapuram", "Narmadapuram", "Narmadapuram", "mohasa-babai-bulk-drug"),
)

_SECTOR_RULES: Final[tuple[tuple[tuple[str, ...], str], ...]] = (
    (("pharma", "tablet", "capsule", "dawai", "api", "bulk drug", "formulation"), "Pharmaceuticals"),
    (("corrugat", "carton", "box", "dibba", "gatta", "packaging"), "Packaging & Corrugated Boxes"),
    (("warehous", "godown", "cold storage", "cold chain", "3pl", "logistics"), "Grade-A Warehousing"),
    (("auto", "ev", "cnc", "stamping", "brake", "gear", "axle", "chassis"), "Auto Components"),
    (("food", "agro", "dairy", "snack", "namkeen", "masala", "atta", "beverage"), "Food Processing"),
    (("textile", "garment", "kapda", "spinning", "weaving", "apparel"), "Textiles & Apparel"),
    (("electronic", "pcb", "esdm", "semiconductor"), "Electronics & ESDM"),
    (("solar", "pv", "panel", "renewable", "battery", "wind"), "Renewable Equipment"),
    (("chemical", "solvent", "resin", "polymer", "agrochem", "coating"), "Specialty Chemicals"),
)


def _strip_audio_artifacts(text: str) -> str:
    cleaned = _NON_SPEECH_TAG_RE.sub(" ", text or "")
    cleaned = re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f]", " ", cleaned)
    return re.sub(r"\s+", " ", cleaned).strip()


def parse_hinglish_setup(transcript: str) -> dict[str, Any]:
    """Parse Hinglish or English industrial setup instructions into structured workspace fields."""
    text = _strip_audio_artifacts(transcript)
    low = text.lower()

    capex_cr: float | None = None
    cr_m = re.search(r"(\d+(?:\.\d+)?)\s*(?:cr|crore|crores|karod|karor)\b", low)
    if cr_m:
        capex_cr = round(float(cr_m.group(1)), 2)
    else:
        lakh_m = re.search(r"(\d+(?:\.\d+)?)\s*(?:lakh|lakhs|lac|lacs|l)\b", low)
        if lakh_m:
            capex_cr = round(float(lakh_m.group(1)) / 100.0, 2)

    acres: float | None = None
    acre_m = re.search(r"(\d+(?:\.\d+)?)\s*(?:acre|acres|ekad|ac)\b", low)
    if acre_m:
        acres = round(float(acre_m.group(1)), 2)
    else:
        ha_m = re.search(r"(\d+(?:\.\d+)?)\s*(?:hectare|hectares|ha)\b", low)
        if ha_m:
            acres = round(float(ha_m.group(1)) * 2.47105, 2)

    workers: int | None = None
    emp_m = re.search(
        r"(\d+)\s*(?:employees|employee|workers|worker|staff|jobs|log|logon|aadmi|mazdoor|bande|people)\b",
        low,
    )
    if emp_m:
        workers = int(emp_m.group(1))

    district = "Dhar"
    location = "Pithampur"
    zone_id = "pithampur-sector-1-2-3"
    matched_location = False
    for kw, dist, loc_label, zid in _LOCATION_DISTRICT_MAP:
        if kw in low:
            district = dist
            location = loc_label
            zone_id = zid
            matched_location = True
            break

    sector = "Auto Components"
    matched_sector = False
    for keywords, sec_label in _SECTOR_RULES:
        if any(kw in low for kw in keywords):
            sector = sec_label
            matched_sector = True
            break

    if sector == "Pharmaceuticals" and zone_id == "pithampur-sector-1-2-3":
        zone_id = "pithampur-pharma-sez"

    parsed_count = sum(
        1 for flag in (matched_location, matched_sector, capex_cr is not None, acres is not None, workers is not None) if flag
    )
    eff_acres = acres if acres is not None else 3.0
    eff_capex = capex_cr if capex_cr is not None else 10.0
    eff_workers = workers if workers is not None else 60
    structured_summary = (
        f"Set up a {sector} unit near {location} ({district} district, MP), "
        f"{eff_acres:g} acres, INR {eff_capex:g} Cr CapEx, {eff_workers} workers."
    )

    return {
        "sector": sector,
        "sector_detected": matched_sector,
        "district": district,
        "location": location,
        "location_detected": matched_location,
        "zone_id": zone_id,
        "acres": acres,
        "capex_cr": capex_cr,
        "workers": workers,
        "parsed_fields_count": parsed_count,
        "structured_summary": structured_summary if parsed_count >= 2 else text,
        "clean_prompt": text,
    }


def _build_multipart_body(
    audio_bytes: bytes,
    content_type: str,
    model_name: str,
    model_field: str = "model",
) -> tuple[bytes, str]:
    clean_ct = (content_type or "audio/webm").split(";")[0].strip().lower()
    ext = _MIME_EXT_MAP.get(clean_ct, "webm")
    filename = f"audio.{ext}"
    boundary = f"----UdyogOSBoundary{uuid.uuid4().hex}"

    parts: list[bytes] = [
        (
            f"--{boundary}\r\n"
            f'Content-Disposition: form-data; name="file"; filename="{filename}"\r\n'
            f"Content-Type: {clean_ct}\r\n\r\n"
        ).encode("utf-8")
        + audio_bytes
        + b"\r\n"
    ]
    extra_fields: tuple[tuple[str, str], ...] = (
        ((model_field, model_name), ("response_format", "json"))
        if model_field == "model"
        else ((model_field, model_name),)
    )
    for field_name, field_val in extra_fields:
        parts.append(
            (
                f"--{boundary}\r\n"
                f'Content-Disposition: form-data; name="{field_name}"\r\n\r\n'
                f"{field_val}\r\n"
            ).encode("utf-8")
        )
    parts.append(f"--{boundary}--\r\n".encode("utf-8"))
    return b"".join(parts), f"multipart/form-data; boundary={boundary}"


def _call_elevenlabs_stt(audio_bytes: bytes, content_type: str) -> tuple[str, str, str | None]:
    """Call ElevenLabs Speech-to-Text (/v1/speech-to-text, Scribe v2/v1); return (text, source, error_msg)."""
    api_key = os.getenv("ELEVENLABS_API_KEY", "").strip()
    if not api_key:
        return "", "unconfigured", "ELEVENLABS_API_KEY is not configured."

    last_err = "ElevenLabs transcription failed."
    for model_name in ELEVENLABS_STT_MODELS:
        body, ct_header = _build_multipart_body(
            audio_bytes, content_type, model_name, model_field="model_id"
        )
        req = urllib.request.Request(
            ELEVENLABS_STT_URL,
            data=body,
            method="POST",
            headers={
                "xi-api-key": api_key,
                "Content-Type": ct_header,
                "User-Agent": "UDYOG-OS/0.2",
            },
        )
        try:
            with urllib.request.urlopen(req, timeout=22, context=tls_context()) as resp:
                payload = json.loads(resp.read().decode("utf-8"))
            text = _strip_audio_artifacts(str(payload.get("text") or ""))
            if not text:
                return "", f"elevenlabs:{model_name}", "No clear speech detected — speak closer to your mic and try again."
            return text, f"elevenlabs:{model_name}", None
        except urllib.error.HTTPError as exc:
            detail = exc.read().decode("utf-8", errors="replace")[:200]
            log.warning("ElevenLabs STT HTTP %s (%s): %s", exc.code, model_name, detail)
            last_err = f"ElevenLabs STT HTTP {exc.code}."
        except (OSError, http.client.HTTPException, ValueError) as exc:
            log.warning("ElevenLabs STT failed (%s): %s", model_name, exc)
            last_err = f"Could not reach ElevenLabs STT: {exc}"

    return "", "elevenlabs_error", last_err


def _call_whisper(audio_bytes: bytes, content_type: str) -> tuple[str, str, str | None]:
    """Call OpenAI-compatible Whisper transcription endpoint; return (text, source, error_msg)."""
    api_key = os.getenv("OPENAI_API_KEY", "").strip()
    if not api_key:
        return "", "unconfigured", "OPENAI_API_KEY is not configured for audio transcription."

    base = (os.getenv("OPENAI_BASE_URL") or GROQ_DEFAULT_BASE).strip() or GROQ_DEFAULT_BASE
    url = base.rstrip("/") + "/audio/transcriptions"

    last_err = "Whisper transcription failed."
    for model_name in WHISPER_MODELS:
        body, ct_header = _build_multipart_body(audio_bytes, content_type, model_name)
        req = urllib.request.Request(
            url,
            data=body,
            method="POST",
            headers={
                "Authorization": f"Bearer {api_key}",
                "Content-Type": ct_header,
                "User-Agent": "UDYOG-OS/0.2",
            },
        )
        try:
            with urllib.request.urlopen(req, timeout=20, context=tls_context()) as resp:
                payload = json.loads(resp.read().decode("utf-8"))
            text = _strip_audio_artifacts(str(payload.get("text") or ""))
            if not text:
                return "", f"whisper:{model_name}", "No clear speech detected — speak closer to your mic and try again."
            return text, f"whisper:{model_name}", None
        except urllib.error.HTTPError as exc:
            detail = exc.read().decode("utf-8", errors="replace")[:200]
            log.warning("Whisper HTTP %s (%s): %s", exc.code, model_name, detail)
            last_err = f"Whisper API error HTTP {exc.code}."
        except (OSError, http.client.HTTPException, ValueError) as exc:
            log.warning("Whisper request failed (%s): %s", model_name, exc)
            last_err = f"Could not reach Whisper API: {exc}"

    return "", "whisper_error", last_err


def transcribe_and_extract(
    audio_bytes: bytes,
    content_type: str,
    mode: str = "setup",
    text_override: str = "",
) -> dict[str, Any]:
    """Transcribe audio via ElevenLabs Scribe (primary) or Whisper (fallback) and extract setup or shop-floor fields."""
    norm_mode = "shopfloor" if "shop" in (mode or "").lower() else "setup"
    override = _strip_audio_artifacts(text_override or "")

    if override:
        transcript = override
        voice_source = "text_override"
    else:
        if not audio_bytes:
            return {
                "error": "Empty audio payload received.",
                "status_code": 400,
                "voice_source": "none",
                "mode": norm_mode,
                "transcript": "",
                "extracted": {},
                "clean_prompt": "",
            }
        transcript = ""
        voice_source = "unconfigured"
        err: str | None = "No speech transcription provider configured (set ELEVENLABS_API_KEY or OPENAI_API_KEY)."

        if os.getenv("ELEVENLABS_API_KEY", "").strip():
            transcript, voice_source, err = _call_elevenlabs_stt(audio_bytes, content_type)

        if err and os.getenv("OPENAI_API_KEY", "").strip():
            # Keep Whisper fallback when ElevenLabs fails, times out, or isn't configured.
            w_text, w_source, w_err = _call_whisper(audio_bytes, content_type)
            if not w_err and w_text:
                transcript, voice_source, err = w_text, w_source, None
            else:
                voice_source = w_source
                err = w_err or err

        if err:
            return {
                "error": err,
                "status_code": 503 if voice_source != "none" else 400,
                "voice_source": voice_source,
                "mode": norm_mode,
                "transcript": "",
                "extracted": {},
                "clean_prompt": "",
            }

    if norm_mode == "shopfloor":
        extracted = ops_agent.parse_shop_floor_log(transcript, sector="Manufacturing")
        clean_prompt = f"[{extracted['severity']}] {extracted['line_name']}: {extracted['action_item']}"
    else:
        extracted = parse_hinglish_setup(transcript)
        clean_prompt = str(extracted.get("clean_prompt") or transcript)

    return {
        "mode": norm_mode,
        "transcript": transcript,
        "voice_source": voice_source,
        "extracted": extracted,
        "clean_prompt": clean_prompt,
    }
