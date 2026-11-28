import json
import re


def parse_json(text: str) -> dict:
    """Parse a model answer that should be JSON, tolerating text around it."""
    try:
        return json.loads(text)
    except ValueError:
        match = re.search(r"\{.*\}", text, re.S)
        if match:
            return json.loads(match.group(0))
        raise RuntimeError("The model did not return valid JSON")
