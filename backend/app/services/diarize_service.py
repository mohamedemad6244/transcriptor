"""Transcription with speaker labels ("who said what"), used when a meeting is uploaded
with "detect speakers". The normal path (silence pieces + prompt) is not touched.

How it works:
1. Compress the whole recording to one small mp3.
2. The speaker model accepts about 23 minutes per request, so longer audio is split into
   big pieces, cut at pauses.
3. Piece 1 goes alone. A short voice sample of each of its speakers (max 4) is sent with
   every later piece, so the same voice keeps the same name across pieces.
4. Raw labels (A, B, ...) become "Speaker 1", "Speaker 2" in order of first appearance;
   users rename them afterwards (PUT /meetings/{id}/speakers).
"""

import base64
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

from app.utils.logger import logger

PIECE_MAX_SECONDS = 1300.0     # below the model's ~1400 s limit, with room for the cut search
MAX_KNOWN_SPEAKERS = 4         # the API accepts at most 4 voice samples
SAMPLE_MIN_SECONDS = 2.0
SAMPLE_MAX_SECONDS = 8.0


def friendly_names(segments: list[dict]) -> dict:
    """Rename raw labels to "Speaker N" by first appearance, in place. Returns raw -> friendly."""
    mapping: dict[str, str] = {}
    for segment in segments:
        raw = segment.get("speaker") or ""
        if raw not in mapping:
            mapping[raw] = f"Speaker {len(mapping) + 1}"
        segment["speaker"] = mapping[raw]
    return mapping


def map_later_piece(segments: list[dict], state: dict) -> None:
    """Labels matched through voice samples already carry a friendly name; give any new
    raw label the next free number, shared across pieces via `state`."""
    for segment in segments:
        raw = segment.get("speaker") or ""
        if raw in state["known"]:
            continue
        if raw not in state["mapping"]:
            while f"Speaker {state['next']}" in state["known"]:
                state["next"] += 1
            state["mapping"][raw] = f"Speaker {state['next']}"
            state["known"].add(state["mapping"][raw])
            state["next"] += 1
        segment["speaker"] = state["mapping"][raw]


def rename_speakers(meeting, renames: dict) -> dict:
    """Changes to store when renaming speakers: transcript, English transcript and the
    owners of summary action items (which feed the tasks page and Odoo)."""
    import json
    clean = {str(old).strip(): str(new).strip() for old, new in (renames or {}).items()
             if str(old).strip() and str(new).strip() and str(old).strip() != str(new).strip()}
    if not clean:
        return {}

    def apply(segments):
        changed = False
        for segment in segments or []:
            if segment.get("speaker") in clean:
                segment["speaker"] = clean[segment["speaker"]]
                changed = True
        return changed

    updates = {}
    segments = json.loads(json.dumps(meeting.segments or []))
    if apply(segments):
        updates["segments"] = segments
    if meeting.segments_en:
        english = json.loads(json.dumps(meeting.segments_en))
        if apply(english):
            updates["segments_en"] = english
    if meeting.summary:
        summary = json.loads(json.dumps(meeting.summary))
        changed = False
        for item in summary.get("action_items") or []:
            if item.get("owner") in clean:
                item["owner"] = clean[item["owner"]]
                changed = True
        if changed:
            updates["summary"] = summary
    return updates


class DiarizeService:
    def __init__(self, audio_service, transcription_service):
        self.audio = audio_service
        self.transcription = transcription_service

    def transcribe(self, media: Path, workdir: Path, on_progress=None) -> tuple[list[dict], float]:
        """Return (segments with speakers, seconds of audio sent)."""
        full = self.audio.compress(media, workdir)
        pieces = self.audio.split_long(full, workdir / "long", PIECE_MAX_SECONDS)
        total_seconds = sum((end or 0) - start for start, end, _ in pieces)
        if on_progress:
            on_progress(0, len(pieces))

        first_start, first_end, first_path = pieces[0]
        first = self.transcription.transcribe_diarized(first_path, seconds=(first_end or 0) - first_start)
        friendly_names(first)
        if on_progress:
            on_progress(1, len(pieces))
        if len(pieces) == 1:
            return first, total_seconds

        samples = self._voice_samples(first_path, first, workdir / "samples")
        later: dict[int, list[dict]] = {}
        with ThreadPoolExecutor(max_workers=3) as pool:
            futures = {
                pool.submit(self.transcription.transcribe_diarized, path, samples, (end or 0) - start): index
                for index, (start, end, path) in enumerate(pieces) if index > 0
            }
            for done, future in enumerate(as_completed(futures), start=2):
                later[futures[future]] = future.result()
                if on_progress:
                    on_progress(done, len(pieces))

        # one shared mapping, applied in piece order, so a label keeps its name everywhere
        state = {"known": {name for name, _ in samples}, "mapping": {}, "next": len(samples) + 1}
        state["known"].update(s["speaker"] for s in first)
        result = list(first)
        for index in sorted(later):
            segments = later[index]
            map_later_piece(segments, state)
            offset = pieces[index][0]
            for segment in segments:
                segment["start"] += offset
                segment["end"] += offset
            result.extend(segments)
        logger.info("diarized %.0fs of audio in %d pieces", total_seconds, len(pieces))
        return result, total_seconds

    def _voice_samples(self, piece: Path, segments: list[dict], out_dir: Path) -> list[tuple[str, str]]:
        """The longest clear line of each speaker (max 4), as base64 data URLs."""
        longest: dict[str, tuple[dict, float]] = {}
        for segment in segments:
            name = segment.get("speaker") or ""
            length = float(segment.get("end") or 0) - float(segment.get("start") or 0)
            if name and length >= SAMPLE_MIN_SECONDS and (name not in longest or length > longest[name][1]):
                longest[name] = (segment, length)
        samples: list[tuple[str, str]] = []
        for name in list(longest)[:MAX_KNOWN_SPEAKERS]:
            segment, length = longest[name]
            try:
                clip = self.audio.clip(piece, float(segment["start"]), min(length, SAMPLE_MAX_SECONDS),
                                       out_dir / f"sample_{len(samples):02d}.wav")
            except Exception as error:
                logger.warning("voice sample for %s failed: %s", name, error)
                continue
            samples.append((name, "data:audio/wav;base64," + base64.b64encode(clip.read_bytes()).decode()))
        return samples
