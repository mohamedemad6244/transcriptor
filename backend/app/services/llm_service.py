import httpx

from app.core.config import settings
from app.services.observability_service import observability
from app.services.usage_service import record_llm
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
 "action_items": [{"task": "المهمة", "owner": "المسؤول لو اتذكر وإلا null", "due": "الموعد لو اتذكر وإلا null", "time": "mm:ss"}],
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


CORRECT_FORMAT = """إنت بتصحح تفريغ صوتي لاجتماع بالعربي المصري فيه كلام إنجليزي.
المطلوب حاجة واحدة بس: أي كلمة إنجليزي اتكتبت بحروف عربي، اكتبها بالحروف الإنجليزي.
أمثلة: الصفتوير -> الـ software، الفانكشن -> الـ function، الفيدباك -> الـ feedback، دباج -> debug، الكونفجيريشن -> الـ configuration.
لو الكلمة موجودة في قايمة المصطلحات اكتبها بنفس الشكل اللي في القايمة بالظبط.
ممنوع: تغيّر أي كلمة عربي، تصحح النحو، تلخص، تحذف، تضيف، أو تغيّر الترتيب. لو مش متأكد سيب الكلمة زي ما هي.
رجّع JSON فقط بنفس الترتيب ونفس الأرقام: {"segments": [{"i": 0, "text": "..."}]}"""


TASK_DETAILS_FORMAT = """إنت بتكتب تفاصيل مهام هتتبعت لفريق التنفيذ في Odoo، من اجتماع متطلبات.
لكل مهمة، باختصار شديد: brief (جملة أو جملتين بس، أقل من 35 كلمة: المطلوب إيه وليه)، requirements (من 2 لـ 4 نقط قصيرة، كل نقطة سطر واحد)، acceptance (من 1 لـ 3 نقط قصيرة: إزاي نعرف إن المهمة خلصت صح). من غير مقدمات ولا تكرار.
اعتمد على كلام الاجتماع والملاحظات وتحليل المتطلبات بس، ومتألفش تفاصيل مش موجودة. لو حاجة مش واضحة اكتبها كسؤال في requirements.
اكتب بنفس لغة الاجتماع، وخلّي المصطلحات التقنية بالإنجليزي.
رجّع JSON فقط: {"tasks": [{"i": 0, "brief": "...", "requirements": ["..."], "acceptance": ["..."]}]}"""


class LLMService:
    """Summary, requirements gap analysis, translation and questions through the OpenAI Responses API."""

    def _call(self, instructions: str, user_input: str, json_mode: bool = False, trace_name: str = "llm") -> str:
        key = settings.OPENAI_API_KEY
        if not key or key.startswith("put-your"):
            raise RuntimeError("OPENAI_API_KEY مش موجود في ملف backend/app/.env")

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
            payload = response.json()
            text = self._text_of(payload)
            record_llm(settings.LLM_MODEL, payload.get("usage"))
            try:
                generation.update(output=text[:20000], usage=payload.get("usage"))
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
        lines = [f"[{format_timestamp(s['start'])}] {s['text']}" for s in (meeting.segments or [])]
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

    def correct_terms(self, items: list[dict], glossary: list[str]) -> list[dict]:
        """items: [{"i": int, "text": str}] -> [{"i": int, "text": str}] with English terms in Latin letters."""
        import json
        payload = {"glossary": glossary, "segments": items}
        user_input = json.dumps(payload, ensure_ascii=False)
        text = self._call(CORRECT_FORMAT, user_input, json_mode=True, trace_name="correct_terms")
        return parse_json(text).get("segments", [])

    def task_details(self, meeting, tasks: list[str]) -> list[dict]:
        """[{"i", "brief", "requirements", "acceptance"}] for the given action items."""
        import json
        material = self.build_material(meeting)
        requirements = (meeting.analysis or {}).get("requirements") or []
        if requirements:
            material += "\n\nتحليل المتطلبات:\n" + "\n".join(f"- {r.get('id', '')}: {r.get('text', '')}" for r in requirements)
        user_input = material + "\n\nالمهام:\n" + json.dumps([{"i": i, "task": t} for i, t in enumerate(tasks)], ensure_ascii=False)
        text = self._call(SYSTEM + "\n" + TASK_DETAILS_FORMAT, user_input, json_mode=True, trace_name="task_details")
        return parse_json(text).get("tasks", [])

    def ask(self, meeting, question: str) -> str:
        history = (meeting.chat or [])[-6:]
        past = "\n".join(f"{'سؤال' if h['role'] == 'user' else 'إجابة'}: {h['text']}" for h in history)
        user_input = self.build_material(meeting)
        if past:
            user_input += f"\n\nالمحادثة السابقة:\n{past}"
        user_input += f"\n\nالسؤال: {question}"
        instructions = SYSTEM + "\nجاوب من نص الاجتماع والملاحظات بس. لما تستشهد بجملة اذكر وقتها بالشكل [mm:ss]."
        return self._call(instructions, user_input, trace_name="ask")
