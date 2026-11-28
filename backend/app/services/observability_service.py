from app.core.config import settings


class _NullGeneration:
    def __enter__(self):
        return self

    def __exit__(self, *args):
        return False

    def update(self, **kwargs):
        pass


class ObservabilityService:
    """Langfuse tracing for every LLM and transcription call.

    No-op until LANGFUSE_PUBLIC_KEY and LANGFUSE_SECRET_KEY are set in .env,
    so the app works exactly the same without Langfuse.
    """

    def __init__(self):
        self._client = None
        self._checked = False

    @property
    def configured(self) -> bool:
        return bool(settings.LANGFUSE_PUBLIC_KEY and settings.LANGFUSE_SECRET_KEY)

    def _get_client(self):
        if self._checked:
            return self._client
        self._checked = True
        if not self.configured:
            return None
        try:
            import os
            os.environ.setdefault("LANGFUSE_PUBLIC_KEY", settings.LANGFUSE_PUBLIC_KEY)
            os.environ.setdefault("LANGFUSE_SECRET_KEY", settings.LANGFUSE_SECRET_KEY)
            os.environ.setdefault("LANGFUSE_HOST", settings.LANGFUSE_HOST)
            from langfuse import get_client
            self._client = get_client()
        except Exception:
            self._client = None
        return self._client

    def generation(self, name: str, model: str, input_data: dict):
        """Context manager recording one model call; silently no-ops when disabled."""
        client = self._get_client()
        if client is None:
            return _NullGeneration()
        try:
            return client.start_as_current_generation(name=name, model=model, input=input_data)
        except Exception:
            return _NullGeneration()

    def flush(self):
        client = self._get_client()
        if client is not None:
            try:
                client.flush()
            except Exception:
                pass


observability = ObservabilityService()
