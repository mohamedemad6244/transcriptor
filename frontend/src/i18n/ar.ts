/**
 * Arabic UI text. Keys are the English text used in the components.
 * A key that is missing here falls back to English, so the UI never shows a blank.
 * Check for missing keys with the i18n_keys script described in docs/ROADMAP.md.
 */
export const ar: Record<string, string> = {
  // Navigation and shell
  'Overview': 'نظرة عامة',
  'Meetings': 'الاجتماعات',
  'Meeting': 'اجتماع',
  'Projects': 'المشاريع',
  'Search': 'بحث',
  'Tasks': 'المهام',
  'Users': 'المستخدمين',
  'Settings': 'الإعدادات',
  'Page': 'صفحة',
  'Jump to...': 'انتقل إلى...',
  'Type a page or meeting name...': 'اكتب اسم صفحة أو اجتماع...',
  'No matches': 'مفيش نتايج',
  'Switch language': 'تغيير اللغة',
  'Switch to dark mode': 'الوضع الداكن',
  'Switch to light mode': 'الوضع الفاتح',
  'Sign out': 'تسجيل الخروج',
  'Admin': 'مدير النظام',
  'Manager': 'مدير',
  'Member': 'عضو',
  'Coming soon': 'قريبًا',
  'Summaries and analysis are generated from the transcript. Review the transcript before acting on any decision or task.':
    'الملخصات والتحليل متولّدة من نص الاجتماع. راجع النص قبل ما تعتمد على أي قرار أو مهمة.',

  // Overview
  'Good morning, {name}': 'صباح الخير يا {name}',
  'Good afternoon, {name}': 'مساء الخير يا {name}',
  'Good evening, {name}': 'مساء الخير يا {name}',
  '{n} meetings are being transcribed right now.': '{n} اجتماع بيتفرّغ دلوقتي.',
  '{n} action items are waiting for an owner.': '{n} مهمة مستنية حد يمسكها.',
  'Everything is up to date.': 'كله تمام ومتحدّث.',
  '{n} failed': '{n} فشل',
  '{n} ready': '{n} جاهز',
  'Hours transcribed': 'ساعات متفرّغة',
  'Open action items': 'مهام مفتوحة',
  '{n} overdue in Odoo': '{n} متأخرة في Odoo',
  '{n} due this week': '{n} ميعادها الأسبوع ده',
  'Cost this month': 'تكلفة الشهر ده',
  'Prices not set': 'الأسعار مش متحددة',
  '{minutes} audio min · {tokens}k tokens': '{minutes} دقيقة صوت · {tokens} ألف token',
  'Recorded minutes per week': 'دقايق التسجيل في الأسبوع',
  'Week of {date}: {minutes} min · {meetings} meetings': 'أسبوع {date}: {minutes} دقيقة · {meetings} اجتماع',
  'This week': 'الأسبوع ده',
  'Waiting for an owner': 'مستنية حد يمسكها',
  'No open action items': 'مفيش مهام مفتوحة',
  'Recent meetings': 'آخر الاجتماعات',
  'View all': 'عرض الكل',
  'No meetings yet': 'لسه مفيش اجتماعات',
  'Upload a recording or record a meeting to get your first transcript, summary and action items.':
    'ارفع تسجيل أو سجّل اجتماع علشان تاخد أول نص وملخص ومهام.',
  '{n} open tasks': '{n} مهام مفتوحة',

  // Meetings list
  'Upload or record a meeting to transcribe, summarize, and assign its action items.':
    'ارفع أو سجّل اجتماع علشان يتفرّغ ويتلخّص وتتوزّع مهامه.',
  'Search meetings by title or summary': 'ابحث في الاجتماعات بالعنوان أو الملخص',
  'All': 'الكل',
  'Ready': 'جاهز',
  'In progress': 'شغال',
  'Failed': 'فشل',
  'Transcribing': 'جاري التفريغ',
  'Newest first': 'الأحدث الأول',
  'Oldest first': 'الأقدم الأول',
  'Longest first': 'الأطول الأول',
  'Title A-Z': 'العنوان أ-ي',
  'Cards': 'كروت',
  'List': 'قايمة',
  'No meetings match these filters.': 'مفيش اجتماعات بالفلاتر دي.',
  'Delete meeting': 'امسح الاجتماع',
  'Delete "{title}" permanently, with its file and transcript?': 'تمسح "{title}" نهائيًا، بالملف والنص؟',
  'Deleted': 'اتمسح',
  'Previous': 'السابق',
  'Next': 'التالي',
  'Page {page} of {pages}': 'صفحة {page} من {pages}',

  // New meeting
  'Drop a recording here, or click to choose': 'اسحب التسجيل هنا، أو دوس علشان تختار',
  'or record now': 'أو سجّل دلوقتي',
  'That file type is not supported.': 'نوع الملف ده مش مدعوم.',
  'Uploading file...': 'جاري رفع الملف...',
  'A recording is running. Stop it and lose the recording?': 'فيه تسجيل شغال. توقفه وتخسر التسجيل؟',
  'Upload complete': 'الرفع خلص',
  'Transcription started.': 'التفريغ بدأ.',
  'Upload failed': 'الرفع فشل',
  'Recording': 'التسجيل',

  // Login
  'Sign in to your workspace': 'سجّل الدخول لمساحة العمل',
  'Username': 'اسم المستخدم',
  'Password': 'كلمة السر',
  'Sign in': 'دخول',
  'Something went wrong': 'حصلت مشكلة',

  // Upload / record
  'New meeting': 'اجتماع جديد',
  'What is the meeting about? (optional, improves the transcript and analysis)':
    'الاجتماع عن إيه؟ (اختياري، بيحسّن التفريغ والتحليل)',
  'e.g. HR system requirements review with the client': 'مثال: مراجعة متطلبات نظام الموارد البشرية مع العميل',
  'Upload audio or video': 'ارفع ملف صوت أو فيديو',
  'Stop recording': 'إيقاف التسجيل',
  'Record mic': 'سجّل من المايك',
  'Record meeting + my mic': 'سجّل الاجتماع + صوتي',
  'Recording... press Stop when the meeting ends.': 'جاري التسجيل... دوس إيقاف لما الاجتماع يخلص.',
  'Supported: mp3, wav, m4a, ogg, flac, webm, mp4. Large files are compressed automatically (needs ffmpeg).':
    'المدعوم: mp3, wav, m4a, ogg, flac, webm, mp4. الملفات الكبيرة بتتضغط لوحدها (محتاج ffmpeg).',
  'No audio in what you shared. For tab recording, tick "Share tab audio".':
    'مفيش صوت في اللي اخترته. في تسجيل التاب لازم تعلّم "Share tab audio".',
  'Microphone not available: recording the meeting audio only, without your voice.':
    'المايك مش متاح: هيتسجل صوت الاجتماع بس من غير صوتك.',
  'Could not start recording': 'مقدرتش أبدأ التسجيل',

  // Meeting tabs
  'Transcript': 'النص',
  'Summary': 'الملخص',
  'Requirements': 'المتطلبات',
  'My notes': 'ملاحظاتي',
  'Ask': 'اسأل',

  // Meeting page
  'This meeting could not be found.': 'الاجتماع ده مش موجود.',
  'Export failed': 'التصدير فشل',
  'Full report (.md)': 'التقرير الكامل (.md)',
  'Transcript (.txt)': 'النص (.txt)',
  'Transcription failed': 'التفريغ فشل',
  'Retry failed': 'إعادة المحاولة فشلت',
  'Try again': 'حاول تاني',
  'Transcribing ({done} of {total} parts)': 'جاري التفريغ ({done} من {total} جزء)',
  'Transcribing...': 'جاري التفريغ...',
  'You can close this page and come back; transcription continues in the background.':
    'تقدر تقفل الصفحة وترجع، التفريغ بيكمل في الخلفية.',
  'Translation failed': 'الترجمة فشلت',
  'Speakers renamed': 'أسماء المتكلمين اتغيرت',
  'Transcript and summary updated.': 'النص والملخص اتحدّثوا.',
  'Rename failed': 'تغيير الاسم فشل',
  'Summarization failed': 'التلخيص فشل',
  'Analysis failed': 'التحليل فشل',
  'Saving notes failed': 'حفظ الملاحظات فشل',
  'Question failed': 'السؤال فشل',

  // Transcript
  'Search the transcript': 'ابحث في النص',
  '{n} result': 'نتيجة واحدة',
  '{n} results': '{n} نتيجة',
  'Original': 'الأصلي',
  'English': 'إنجليزي',
  'Both': 'الاتنين',
  'Translating...': 'جاري الترجمة...',
  'Translate to English': 'ترجم للإنجليزي',
  'Translation failed:': 'الترجمة فشلت:',
  'Speakers:': 'المتكلمين:',
  'Speaker name': 'اسم المتكلم',
  'Rename speaker': 'غيّر اسم المتكلم',
  'Click any line to jump the player to that moment.': 'دوس على أي سطر علشان تسمع اللحظة دي.',
  'Click any line to jump the player to that moment. Click a speaker name above to rename them everywhere, including the summary and tasks.':
    'دوس على أي سطر علشان تسمع اللحظة دي. دوس على اسم المتكلم فوق علشان تغيّره في كل مكان، حتى في الملخص والمهام.',

  // Summary
  'No summary yet': 'لسه مفيش ملخص',
  'Generate an executive summary with decisions, action items with owners and due dates, risks, and open questions.':
    'اعمل ملخص تنفيذي فيه القرارات، والمهام بالمسؤول والميعاد، والمخاطر، والأسئلة المفتوحة.',
  'Summarizing...': 'جاري التلخيص...',
  'Summarize this meeting': 'لخّص الاجتماع',
  'Updating...': 'جاري التحديث...',
  'Regenerate': 'اعمله تاني',
  'Decisions': 'القرارات',
  'Action items': 'المهام المطلوبة',
  'None': 'مفيش',
  'Task': 'المهمة',
  'Owner': 'المسؤول',
  'Due': 'الميعاد',
  'At': 'الوقت',
  'Unassigned': 'من غير مسؤول',
  'No date': 'من غير ميعاد',
  'Risks': 'المخاطر',
  'Open questions': 'أسئلة مفتوحة',
  'Next steps': 'الخطوات الجاية',

  // Requirements
  'No requirements analysis yet': 'لسه مفيش تحليل متطلبات',
  'Extract the requirements mentioned, what is missing, what is unclear, any conflicts, and the questions to ask before starting.':
    'طلّع المتطلبات اللي اتقالت، واللي ناقص، واللي مش واضح، والتعارضات، والأسئلة اللي لازم تتسأل قبل البداية.',
  'Analyzing...': 'جاري التحليل...',
  'Analyze requirements': 'حلّل المتطلبات',
  'Requirements analysis': 'تحليل المتطلبات',
  'Mentioned requirements': 'المتطلبات اللي اتقالت',
  'No clear requirements in this meeting': 'مفيش متطلبات واضحة في الاجتماع ده',
  'High': 'عالية',
  'Medium': 'متوسطة',
  'Low': 'منخفضة',
  'Unknown': 'مش معروفة',
  'Unclear': 'مش واضح',
  'Missing requirements': 'متطلبات ناقصة',
  'Conflicts': 'تعارضات',
  'Questions to ask the client or team': 'أسئلة للعميل أو الفريق',

  // Notes
  'Insert current time ({time})': 'حط الوقت الحالي ({time})',
  'Saving...': 'جاري الحفظ...',
  'Saved': 'اتحفظ',
  'Write your notes here: decisions, concerns, things to follow up on...':
    'اكتب ملاحظاتك هنا: قرارات، مخاوف، حاجات محتاجة متابعة...',
  'Notes save automatically and are included in the summary, requirements analysis, and answers.':
    'الملاحظات بتتحفظ لوحدها وبتدخل في الملخص وتحليل المتطلبات والإجابات.',

  // Ask
  'What requirements are missing or unclear?': 'إيه المتطلبات الناقصة أو اللي مش واضحة؟',
  'Who owns what, and what are the deadlines?': 'مين مسؤول عن إيه، وإيه المواعيد؟',
  'What decisions were made?': 'إيه القرارات اللي اتاخدت؟',
  'Are there any contradictions in what was said?': 'فيه تناقض في الكلام اللي اتقال؟',
  'What should I ask the client?': 'أسأل العميل في إيه؟',
  'Ask anything about the meeting. Answers come only from the transcript and your notes.':
    'اسأل أي حاجة عن الاجتماع. الإجابات من نص الاجتماع وملاحظاتك بس.',
  'Thinking...': 'بفكر...',
  'Ask about requirements, tasks, decisions...': 'اسأل عن المتطلبات، المهام، القرارات...',
  'Clear conversation': 'امسح المحادثة',

  // Tasks / Odoo
  '{open} open · {done} assigned, from action items across your meetings.':
    '{open} مفتوحة · {done} متوزعة، من مهام كل الاجتماعات.',
  'Refresh': 'تحديث',
  'Assign to Odoo': 'وزّع على Odoo',
  'No action items yet': 'لسه مفيش مهام',
  'Open a meeting and generate its summary first. Action items from all meetings show up here.':
    'افتح اجتماع واعمل الملخص الأول. مهام كل الاجتماعات بتظهر هنا.',
  'Assigned': 'متوزعة',
  '{n} task created in Odoo.': 'اتعملت مهمة واحدة في Odoo.',
  '{n} tasks created in Odoo.': 'اتعمل {n} مهام في Odoo.',
  'Assignment failed': 'التوزيع فشل',
  'Project': 'المشروع',
  'Loading projects...': 'جاري تحميل المشاريع...',
  'Choose a project': 'اختار مشروع',
  'Assignee': 'المسؤول',
  'Loading people...': 'جاري تحميل الأشخاص...',
  'Deadline': 'الميعاد النهائي',
  'Assign {n} task': 'وزّع مهمة واحدة',
  'Assign {n} tasks': 'وزّع {n} مهام',

  // Users
  'User added': 'المستخدم اتضاف',
  'Could not add user': 'مقدرتش أضيف المستخدم',
  'Members view and transcribe meetings. Managers can also assign tasks to Odoo. Admins also manage users and settings.':
    'الأعضاء بيشوفوا ويفرّغوا الاجتماعات. المديرين كمان بيوزّعوا المهام على Odoo. ومدير النظام كمان بيدير المستخدمين والإعدادات.',
  'New user': 'مستخدم جديد',
  'Display name (optional)': 'الاسم الظاهر (اختياري)',
  'Password (min 6 characters)': 'كلمة السر (6 حروف على الأقل)',
  'Add user': 'أضف مستخدم',
  'Disabled': 'متوقف',
  'Update failed': 'التحديث فشل',
  'Disable': 'وقّف',
  'Enable': 'شغّل',
  'Delete {name} permanently?': 'تمسح {name} نهائيًا؟',
  'Delete failed': 'المسح فشل',
};
