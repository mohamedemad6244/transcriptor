def format_timestamp(seconds: float) -> str:
    """Seconds -> mm:ss (or h:mm:ss for long meetings)."""
    total = int(seconds)
    h, rest = divmod(total, 3600)
    m, s = divmod(rest, 60)
    if h:
        return f"{h}:{m:02d}:{s:02d}"
    return f"{m:02d}:{s:02d}"
