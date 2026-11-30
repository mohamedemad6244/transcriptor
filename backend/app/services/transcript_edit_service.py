"""Manual corrections to a transcript line."""


def edit_segment(segments: list[dict], segments_en: list[dict] | None, index: int, text: str):
    """Return (segments, segments_en) with line `index` replaced by `text`.

    - The model's own text is kept in "raw" (set once, never overwritten), so the
      "before / after" view always shows what the model heard.
    - The English line for that index is cleared instead of left stale, keeping
      segments_en aligned one-to-one with segments.
    """
    if not 0 <= index < len(segments):
        raise IndexError("segment index out of range")
    text = text.strip()
    if not text:
        raise ValueError("the text cannot be empty")

    new_segments = [dict(s) for s in segments]
    line = new_segments[index]
    line.setdefault("raw", line.get("text", ""))
    if line.get("raw") is None:
        line["raw"] = line.get("text", "")
    line["text"] = text
    line["edited"] = text != line["raw"]

    new_en = None
    if segments_en is not None:
        new_en = [dict(s) for s in segments_en]
        if index < len(new_en):
            new_en[index]["text"] = ""
    return new_segments, new_en
