# MeetScribe Roadmap

خطة تطوير المشروع: الواجهة، الداشبورد، والمميزات.
آخر تحديث: 2026-11-30، على branch `before-speakers`.

## Context
المشروع شغال، بس الواجهة شكلها ضعيف وفيه مميزات أساسية ناقصة. الهدف: داشبورد احترافية، واجهة عربي/إنجليزي، ومميزات (بحث، تعديل النص، مشاريع وعملاء، Export ومشاركة)، وفي الآخر نرجّع الـ speakers.

القرارات اللي الخطة مبنية عليها:
- **الصفحة الرئيسية:** صفحة Overview جديدة، **و**صفحة اجتماعات محسّنة.
- **لغة الواجهة:** عربي + إنجليزي بزرار تبديل.
- **الـ speakers:** يرجعوا في مرحلة متأخرة.
- **المميزات:** بحث في كل الاجتماعات، تعديل النص من الصفحة، مشاريع/عملاء + tags، Export + مشاركة.

الوضع الحالي (من الكود):
- **التنقل في الـ frontend:** مفيش router. `App.tsx` بيستخدم `useState<View>`، فالـ refresh وزرار الرجوع بيضيّعوا الصفحة.
- **التفريغ:** شغال كـ FastAPI `BackgroundTasks`. لو السيرفر عمل restart، الاجتماع بيفضل عالق على "transcribing".
- **قاعدة البيانات:** SQLite، والبيانات متخزنة في أعمدة JSON في `meeting_model.py`، ومفيش migrations.
- **التصميم:** مفيش مكتبة charts ولا i18n. الـ stack: React 19 + Tailwind v4 + react-query + lucide.
- **التستات:** فيه 3 تستات بايظة من قبل كده (`test_llm_http_request_format`، و`test_retries_until_success` و`test_4xx_not_retried`).

كل مرحلة تتسلّم لوحدها وتشتغل، وتتعمل على branch وكل خطوة ليها commit.

## اللي خلص
- [x] **Commit للشغل اللي كان معلّق:** الـ UI الجديد، تسجيل الاجتماع + المايك، الفلتر، التصحيح بالـ LLM، وLangfuse عن طريق OTLP (`f7d0501`).
- [x] **Langfuse:** الـ token usage والتكلفة للـ LLM.
- [x] **تكلفة التفريغ:** usage بالثواني و`TRANSCRIBE_PRICE_PER_MINUTE` (`eaa6cee`).
- [x] **وقت حقيقي لكل سطر:** تقسيم الصوت عند السكوت (`eaa6cee`). **محتاج ffmpeg على الجهاز.**
- [x] **Warning في اللوج لما ffmpeg مش موجود** (`2583f88`)، والـ backend بقى يلاقي ffmpeg بتاع winget بنفسه (`0a0ce73`).
- [x] **Odoo:** رسالة واضحة لما اسم قاعدة البيانات غلط (`0ce6a73`).
- [x] **المرحلة 0:** التستات كلها خضرا (التستات كانت بتبعت traces حقيقية لـ Langfuse)، حماية في production عن طريق `APP_ENV`، الاجتماعات العالقة بتتعلّم failed عند التشغيل، وSetup في الـ README. **قرار:** بدل Alembic، استخدمنا نظام الـ `MIGRATIONS` الموجود في `database/db.py` (بيعمل `ALTER TABLE ADD COLUMN` عند التشغيل)، علشان مفيش dependency جديدة ومفيش خطوة migration يدوية. وفيه نسخة احتياطية من الـ DB في `database/backups/`.
- [x] **المرحلة 1:** Router بلينكات حقيقية، واجهة عربي/إنجليزي مع RTL، وCtrl+K (`b84ccc7`). **قرار:** i18n داخلي صغير بدل `i18next` (لغتين بس). صفحة الإعدادات اتترجمت في المرحلة 3.
- [x] **المرحلة 2:** الداشبورد (Overview) وصفحة الاجتماعات الجديدة وجدول `usage_log` للتكلفة. **قرارات:** رسم بياني بـ CSS بدل `recharts`، والـ pagination في المتصفح (كفاية لمئات الاجتماعات)، و"متأخرة" بتتحسب من مواعيد Odoo الحقيقية بس، مش من نص الـ LLM.
- [x] **المرحلة 3:** صفحة الاجتماع الجديدة (اسم بيتعدّل، player ثابت، tabs بأيقونات)، تصحيح أي سطر (dbl-click) مع حفظ الأصل في `raw` ومسح الترجمة القديمة للسطر، "اعرض الأصلي"، المصطلحات من صفحة الإعدادات أو من التصحيح نفسه، وصفحة الإعدادات اتترجمت.
- [x] **المرحلة 4:** مشاريع وtags، بحث في كل الاجتماعات (SQLite FTS5 مع توحيد الكتابة العربي وشيل "ال/و/ب" من أول الكلمة)، تصدير Word (.docx) بـ RTL، صفحة طباعة لـ PDF، ولينكات مشاركة للقراءة بس (بتنتهي، تتلغي، ومفيهاش ملاحظات ولا تسجيل). **قرار:** الـ PDF من المتصفح (Save as PDF) بدل weasyprint، لأنه على Windows محتاج GTK وتشكيل العربي فيه ضعيف.
- [x] **المرحلة 5:** طابور شغل في قاعدة البيانات مع worker جوه الـ backend (الشغل بيكمل بعد الـ restart، وبعد 3 محاولات بيتعلّم فشل)، صلاحيات الرؤية `MEETING_VISIBILITY` (all/own)، وتستات للـ frontend بـ Vitest. **قرار:** الـ worker thread جوه نفس العملية، علشان تفضل تشغّل أمر واحد بس.
- [x] **المرحلة 6:** رجوع الـ speakers كاختيار وقت الرفع ("تحديد المتكلمين")، والوضع العادي متغيرش. أجزاء كبيرة لحد ~22 دقيقة متقطعة عند السكوت، وعينات صوت تثبّت الأسماء بين الأجزاء، وتغيير الأسماء في النص والترجمة ومسؤولي المهام. لو موديل المتكلمين فشل، بيرجع للتفريغ العادي. **لسه متجربش على API حقيقي** (التستات بموديل وصوت مزيفين، ما عدا التقسيم اللي اتجرب بـ ffmpeg حقيقي). ولسه مش معروف إيه اللي كان بايظ في الـ speakers في النسخة القديمة.

---

## المرحلة 0: تثبيت الأساس (~1 يوم)
1. **ffmpeg:** تسطيبه (`winget install Gyan.FFmpeg`)، والتأكد إن تست `test_real_split_at_silence` بقى بينجح بدل ما يتعمله skip.
2. **الـ venv:** إصلاحه (Python من python.org بدل نسخة الـ Store)، وقسم Setup في `README.md` فيه أوامر PowerShell.
3. **التستات:** إصلاح الـ 3 تستات البايظة، أو توثيق سببها لو كان من البيئة.
4. **الأمان:** الأبلكيشن يرفض يشتغل في production لو `JWT_SECRET` لسه على `change-me-in-production` أو لو `ADMIN_PASSWORD` لسه `admin123`، وده في `core/config.py`.
5. **الاجتماعات العالقة:** عند بداية تشغيل السيرفر، أي اجتماع حالته `transcribing` يتعلّم `failed`، والسبب يبقى "server restarted"، وزرار Retry الموجود يكمّل.
6. **Alembic:** يتضاف قبل أي تغيير في الـ schema، وأول migration يبقى baseline للجداول الحالية.

**القبول:** كل التستات خضرا، و`git status` نضيف، والـ venv بيتعمل بأمر واحد.

## المرحلة 1: أساس الواجهة (~2–3 أيام)
1. **Router** (`react-router-dom`). المسارات:
   - `/` (Overview)
   - `/meetings`
   - `/meetings/:id` (مع `?t=` للوقت و`?tab=`)
   - `/tasks`، `/search`، `/projects`، `/users`، `/settings`، `/share/:token`

   التعديل في `App.tsx` و`AppShell.tsx` (`navItems`).
2. **i18n** (`i18next` + `react-i18next`):
   - ملفات `locales/en.json` و`locales/ar.json`.
   - زرار تبديل في `AppShell`، واللغة تتحفظ في `localStorage`.
   - `<html dir>` يتغيّر لـ rtl أو ltr حسب اللغة.
   - كل النصوص الثابتة في الصفحات تتنقل للملفات دي.
3. **RTL:** استبدال `left`/`right`/`pl`/`pr` بالـ logical classes بتاعة Tailwind (`ps`/`pe`/`start`/`end`).
4. **Design system** في `index.css`:
   - tokens للألوان والمسافات والـ radius والظلال.
   - مكوّنات موحدة: `Button`، `Card`، `Badge`، `StatCard`، `Tabs`، `Modal`، `Dropdown`، `Skeleton`، `EmptyState` (الموجود).
   - خطوط Inter + Noto Sans Arabic (موجودين في `index.html`).
5. **Command palette (Ctrl+K):** للتنقل السريع وفتح أي اجتماع.

**القبول:** الـ refresh بيرجّع لنفس الصفحة ونفس الـ tab، زرار الرجوع شغال، وتبديل اللغة بيقلب الواجهة كلها RTL/LTR من غير ما حاجة تتكسر.

## المرحلة 2: الداشبورد (~3 أيام)
**Backend:** endpoint جديد `GET /dashboard/overview`، والحسابات في `services/dashboard_service.py`:
- **العدادات:** عدد الاجتماعات، إجمالي الدقايق، عدد الـ action items المفتوحة والمتأخرة (من `summary.action_items` + `assignments`)، وعدد الاجتماعات اللي بتتفرّغ أو فشلت.
- **الرسم:** سلسلة "اجتماعات/دقايق لكل أسبوع" لآخر 12 أسبوع.
- **التكلفة:** تتحسب من حقل `usage` جديد بيتخزن لكل اجتماع. الـ usage بقى متاح خلاص من `transcription_service` و`llm_service`، والأسعار من الإعدادات، ومن غير أسعار متخمّنة.

**صفحة Overview `/`** (مكتبة `recharts`):
- 4 StatCards فوق.
- رسم بياني أسبوعي.
- آخر الاجتماعات وحالتها live (polling بـ react-query).
- المهام المفتوحة والمتأخرة، مع زرار "Assign to Odoo" (يستخدم `AssignModal.tsx` الموجود).
- لو مفيش بيانات، تظهر حالة فاضية بتشرح أول خطوة.

**صفحة الاجتماعات `/meetings`** (إعادة تصميم `MeetingsPage.tsx`):
- عرض Grid/List مع زرار تبديل.
- الكارت فيه: العنوان، المدة، الحالة مع progress bar، عدد المهام، أول سطر من الملخص، المشروع والـ tags.
- فلاتر: الحالة، المشروع، التاريخ، الـ tag، وترتيب. والفلاتر تتحفظ في الـ URL.
- الرفع والتسجيل يتنقلوا لـ modal ("+ New meeting")، مع drag & drop للملفات.
- Pagination (عند `GET /meetings?page=&q=&status=&project=`).

**القبول:** الأرقام بتطابق البيانات الحقيقية (فيه تست للـ service)، والصفحة سريعة مع 200 اجتماع.

## المرحلة 3: صفحة الاجتماع (~3 أيام)
1. **Layout جديد** لـ `MeetingPage.tsx`:
   - Header فيه العنوان (قابل للتعديل)، المشروع، الـ tags، المدة، وأزرار Export/Share.
   - الـ player فوق، ثابت (sticky).
   - Tabs: Transcript / Summary / Requirements / Ask / Notes / Tasks.
2. **التعديل في النص:**
   - double-click على أي سطر يفتح تعديله، والحفظ عن طريق `PATCH /meetings/{id}/segments/{index}`.
   - النص الأصلي يفضل في `raw` (موجود في `meeting_service.improve_segments`).
   - علامة "edited" على السطر.
   - زرار "أضف للمصطلحات" على أي كلمة.
3. **قايمة المصطلحات من الواجهة:** صفحة في Settings، متخزنة في `AppSettingModel`. `TRANSCRIBE_GLOSSARY` في `.env` يفضل قيمة افتراضية. والقايمة بتتستخدم في `build_prompt` و`correct_terms`.
4. **وضع "قبل/بعد":** يعرض `raw` جنب النص المصحح.
5. ~~توقيت لكل جملة~~ **خلص.** الصوت بيتقسم عند السكوت (`audio_service.split_at_silence`).

**القبول:** التعديل بيتحفظ وبيظهر في الـ Export والـ Ask.

## المرحلة 4: المميزات (~5 أيام)
1. **مشاريع/عملاء + tags:**
   - جدول `projects` جديد (id، name، client، color)، و`project_id` + `tags` (JSON) في `meetings`، عن طريق Alembic.
   - صفحة `/projects` فيها اجتماعات كل مشروع ومهامه.
   - اختيار المشروع وقت الرفع.
2. **بحث في كل الاجتماعات `/search`:**
   - SQLite FTS5: جدول `segments_fts` بيتحدّث بعد التفريغ أو التعديل.
   - نفس الـ normalisation العربي (إزالة التشكيل، توحيد الألف، ى→ي) على النص المتخزن وعلى كلمة البحث.
   - النتايج: الاجتماع + السطر + الوقت، والضغط على نتيجة بيفتح `/meetings/:id?t=`.
   - `GET /search?q=&project=`.
3. **Export:**
   - الموجود: `/export` (Markdown/text).
   - الجديد: **DOCX** (بـ `python-docx`) و**PDF**، فيهم الملخص والمتطلبات والمهام والنص، مع دعم RTL. **ملحوظة:** PDF بالعربي محتاج اختبار للخطوط.
4. **مشاركة بلينك:**
   - `POST /meetings/{id}/share` بيرجّع token، وفيه انتهاء صلاحية وإلغاء.
   - صفحة `/share/:token` للقراءة بس (ملخص، مهام، ونص اختياري)، من غير login.
   - صلاحية إنشاء اللينك للـ admin والـ manager.

**القبول:** تستات للـ endpoints الجديدة، ولينك المشاركة مش بيكشف أي اجتماع تاني.

## المرحلة 5: تشغيل وجودة (~2 يوم)
- **التفريغ:** نقله من `BackgroundTasks` لـ worker بسيط بيقرا من جدول jobs، ويعيش بعد الـ restart.
- **الصلاحيات:** مراجعة على مستوى الاجتماع: مين يشوف إيه (owner + مشاركين).
- **Frontend tests:** إضافة Vitest، وتستات للـ components المهمة (Transcript، Dashboard).

## المرحلة 6: رجوع الـ speakers (~3 أيام)
- **الكود:** دمج كود الـ diarization من `29cba07` → `01ee43b` → `1c75ca1` على الـ branch الجديد. الـ UI بتاعه موجود خلاص في `TranscriptPanel.tsx`.
- **التفاصيل:**
  - `PUT /meetings/{id}/speakers`، والـ frontend بينادي عليه أصلًا.
  - اختيار وقت الرفع: "مع تحديد المتكلمين" أو "من غير".
  - الفلتر والتصحيح بالـ LLM يشتغلوا على الـ segments بتاعة المتكلمين.

---

## ملفات أساسية
- **Frontend:**
  - `App.tsx`
  - `components/layout/AppShell.tsx`
  - `pages/Meetings/MeetingsPage.tsx`
  - `pages/Meeting/MeetingPage.tsx`
  - `components/meeting/TranscriptPanel.tsx`
  - `components/meeting/UploadCard.tsx`
  - `hooks/useApi.ts`
  - `services/api.ts`
  - `index.css`
  - جديد: `pages/Overview/`، `pages/Search/`، `pages/Projects/`، `pages/Share/`، `i18n/`، `components/ui/*`
- **Backend:**
  - `api/routes/v1/meeting_routes.py`
  - `controllers/meeting_controller.py`
  - `services/meeting_service.py`
  - `services/transcript_cleanup.py`
  - `services/audio_service.py`
  - `models/meeting_model.py`
  - `core/config.py`
  - جديد: `services/dashboard_service.py`، `services/search_service.py`، `services/share_service.py`، `models/project_model.py`، `alembic/`

## Dependencies جديدة
- **Frontend:** `react-router-dom`، `i18next`، `react-i18next`، `recharts`.
- **Backend:** `alembic`، `python-docx`، وبديل للـ PDF.
- **الجهاز:** ffmpeg (ضروري للتقسيم عند السكوت).

## Verification
- **كل مرحلة:**
  - `python -m pytest app/test`
  - `npx tsc --noEmit`
  - `npx vite build`
  - تجربة يدوية في المتصفح بالعربي والإنجليزي، وفي الـ dark mode.
- **الداشبورد:** مقارنة الأرقام مع عدّ يدوي على 3–5 اجتماعات.
- **البحث:** كلمة بتشكيل أو بألف مختلفة لازم تلاقي نفس السطر.
- **المشاركة:** فتح اللينك في نافذة incognito، وبعد الإلغاء اللينك يرجّع 404.

## الترتيب والمدة التقريبية
المراحل بالترتيب، من 0 لـ 6: حوالي 18–20 يوم شغل لمطوّر واحد، وده تقدير (المدة قلّت شوية بعد اللي خلص).
