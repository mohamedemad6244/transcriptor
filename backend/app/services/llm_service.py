import httpx

from app.core.config import settings
from app.services.observability_service import observability
from app.utils.json_utils import parse_json
from app.utils.time_utils import format_timestamp

API_URL = "https://api.openai.com/v1/responses"

SYSTEM = (
    "أنت مساعد لمدير مشروع (Project Manager) في شركة. بتحلل اجتماعات متطلبات وتخطيط مشاريع "
    "بالعربي (لهجة مصرية مع مصطلحات إنجليزية). اعتمد على نص الاجتماع والملاحظات بس. "
    "لو معلومة مش مذكورة قول إنها مش مذكورة ولا تخمّن، ولا تألف أسماء أو مواعيد. "
    "اكتب بالعربية البسيطة وخلي المصطلحات التقنية بالإنجليزي."
)

SUMMARY_FORMAT = """رجّع JSON فقط بالشكل ده (اترك القائمة فاضية لو مفيش):
{"summary": "ملخص تنفيذي من 3 لـ 6 جمل",
 "topics": ["مواضيع الاجتماع"],
 "decisions": ["قرارات اتاخدت فعلاً"],
 "action_items": [{"task": "المهمة", "owner": "اسم المتحدث اللي اتسندتله المهمة زي ما ظاهر في النص، أو null لو مش مذكور", "due": "الموعد لو اتذكر وإلا null", "time": "mm:ss"}],
 "risks": ["مخاطر أو عوائق اتذكرت"],
 "open_questions": ["أسئلة لسه من غير إجابة"],
 "next_steps": ["الخطوات الجاية"]}"""

ANALYSIS_FORMAT = """حلّل المتطلبات في الاجتماع. رجّع JSON فقط بالشكل ده (اترك القائمة فاضية لو مفيش):
{"requirements": [{"id": "R1", "text": "المتطلب", "type": "functional أو non-functional", "priority": "high أو medium أو low أو unknown", "clear": true, "time": "mm:ss", "evidence": "جملة قصيرة من النص"}],
 "missing": [{"area": "مجال ناقص (المستخدمين والصلاحيات، الأداء، الأمان، التكاملات، البيانات، معايير القبول، الميزانية، الجدول الزمني، الدعم)", "why": "ليه ده مهم هنا"}],
 "unclear": [{"item": "حاجة غامضة", "question": "السؤال اللي يوضحها"}],
 "conflicts": [{"a": "كلام الأول", "b": "كلام بيتعارض معاه", "time": "mm:ss"}],
 "questions_to_ask": ["أسئلة تتسأل للعميل أو الفريق قبل ما نبدأ"]}
المطلوب: اللي اتذكر فعلاً في requirements، واللي ناقص بحسب خبرة إدارة المشاريع في missing. متخترعش متطلبات."""

TRANSLATE_FORMAT = """ترجم كل جملة من الجمل دي من العربي (لهجة مصرية مع مصطلحات إنجليزية) لإنجليزي واضح وبسيط.
خلّي المصطلحات التقنية (API، deadline، requirements...) زي ما هي. ترجم المعنى مش حرفي.
رجّع JSON فقط بنفس الترتيب ونفس الأرقام: {"segments": [{"i": 0, "en": "..."}]}"""


class LLMService:
    """Summary, requirements gap analysis, translation and questions through the OpenAI Responses API."""

    def _call(self, instructions: str, user_input: str, json_mode: bool = False, trace_name: str = "llm") -> str:
        key = settings.OPENAI_API_KEY
        if not key or key.startswith("put-your"):
            raise RuntimeError("OPENAI_API_KEY is missing in backend/app/.env")

        body = {"model": settings.LLM_MODEL, "instructions": instructions, "input": user_input}
        if json_mode:
            # The API requires the word "json" inside the input messages themselves.
            body["input"] = user_input + "\n\nReturn the answer as a JSON object only (JSON)."
            body["text"] = {"format": {"type": "json_object"}}

        with observability.generation(trace_name, settings.LLM_MODEL,
                                      {"instructions": instructions[:2000], "input": user_input[:20000]}) as generation:
            response = httpx.post(API_URL, headers={"Authorization": f"Bearer {key}"}, json=body, timeout=600)
            if response.status_code != 200:
                raise RuntimeError(f"OpenAI LLM error {response.status_code}: {response.text[:300]}")
            text = self._text_of(response.json())
            try:
                generation.update(output=text[:20000])
            except Exception:
                pass
        observability.flush()
        return text

    @staticmethod
    def _text_of(payload: dict) -> str:
        if isinstance(payload.get("output_text"), str):
            return payload["output_text"]
        parts = []
        for item in payload.get("output", []):
            for content in item.get("content", []) or []:
                if content.get("type") == "output_text":
                    parts.append(content.get("text", ""))
        return "".join(parts).strip()

    @staticmethod
    def build_material(meeting) -> str:
        lines = []
        for s in (meeting.segments or []):
            speaker = f"{s['speaker']}: " if s.get('speaker') else ""
            lines.append(f"[{format_timestamp(s['start'])}] {speaker}{s['text']}")
        material = "نص الاجتماع:\n" + "\n".join(lines)
        if meeting.context:
            material = f"موضوع الاجتماع: {meeting.context}\n\n" + material
        if (meeting.notes or "").strip():
            material += "\n\nملاحظات مدير المشروع:\n" + meeting.notes
        return material

    def summarize(self, meeting) -> dict:
        text = self._call(SYSTEM + "\n" + SUMMARY_FORMAT, self.build_material(meeting),
                          json_mode=True, trace_name="summarize")
        return parse_json(text)

    def analyze_requirements(self, meeting) -> dict:
        text = self._call(SYSTEM + "\n" + ANALYSIS_FORMAT, self.build_material(meeting),
                          json_mode=True, trace_name="analyze_requirements")
        return parse_json(text)

    def translate_chunk(self, items: list[dict]) -> list[dict]:
        """items: [{"i": int, "text": str}] -> [{"i": int, "en": str}]"""
        import json
        user_input = json.dumps({"segments": items}, ensure_ascii=False)
        text = self._call(SYSTEM + "\n" + TRANSLATE_FORMAT, user_input, json_mode=True, trace_name="translate")
        data = parse_json(text)
        return data.get("segments", [])

    def ask(self, meeting, question: str) -> str:
        history = (meeting.chat or [])[-6:]
        past = "\n".join(f"{'سؤال' if h['role'] == 'user' else 'إجابة'}: {h['text']}" for h in history)
        user_input = self.build_material(meeting)
        if past:
            user_input += f"\n\nالمحادثة السابقة:\n{past}"
        user_input += f"\n\nالسؤال: {question}"
        instructions = SYSTEM + "\nجاوب من نص الاجتماع والملاحظات بس. لما تستشهد بجملة اذكر وقتها بالشكل [mm:ss]."
        return self._call(instructions, user_input, trace_name="ask")
