'use strict';

const $ = selector => document.querySelector(selector);
const icon = name => `<svg class="ic" aria-hidden="true"><use href="#i-${name}"></use></svg>`;
const esc = value => String(value).replace(/[&<>"']/g, c => ({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;'
})[c]);
const fmt = s => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const initials = name => name.split(' ').map(p => p[0]).slice(0, 2).join('').toUpperCase();
const nav = [['Overview', 'LayoutDashboard'], ['Meetings', 'AudioLines'], ['Projects', 'FolderOpen'], ['Search', 'Search'], ['Tasks', 'SquareCheckBig'], ['Users', 'Users'], ['Settings', 'Settings']];
const tabs = [['Transcript', 'FileText'], ['Summary', 'Sparkles'], ['Requirements', 'ListChecks'], ['My notes', 'NotebookPen'], ['Ask', 'MessagesSquare']];
const key = s => s.toLowerCase().replaceAll(' ', '-');
function read(k, fallback) {
  try {
    return JSON.parse(localStorage.getItem('ms-page-design:' + k)) ?? fallback;
  } catch {
    return fallback;
  }
}
function save(k, v) {
  try {
    localStorage.setItem('ms-page-design:' + k, JSON.stringify(v));
    return true;
  } catch {
    return false;
  }
}
const people = ['Mariam Adel', 'Omar Hassan', 'Salma Nabil'];
const projects = read('projects', [{
  name: 'Commerce integrations',
  client: 'Nile Commerce',
  color: 'blue'
}, {
  name: 'Warehouse rollout',
  client: 'Atlas Operations',
  color: 'violet'
}]);
const users = read('users', people.map((name, i) => ({
  name,
  role: ['Admin', 'Manager', 'Member'][i],
  status: 'Active'
})));
const meetings = [{
  title: 'Commerce integration standup',
  date: '01 Dec 2026',
  project: 0,
  length: 652,
  summary: 'The team traced the Plenty sync issue, agreed to review returns with Omar, and assigned the eBay order documentation. The cause of duplicate Otto orders still needs confirmation.',
  lines: [[0, 0, 'راجعنا مشكلة الـ Plenty sync وفتحنا merge request للإصلاح.', 'We traced the Plenty sync issue and opened a merge request.', 'Plenty sync'], [33, 1, 'أنا هكمّل مشكلة eBay وأكتب الـ documentation بتاعة صفحة الطلبات.', 'I’ll finish the eBay fix and document the order page.', 'eBay orders'], [44, 0, 'هنراجع موضوع الـ AI mapping مع محمد قبل ما ناخد قرار.', 'We’ll review AI mapping with Mohamed before making a decision.', 'AI mapping'], [157, 2, 'هكمّل شغل الـ invoices وأراجع الـ VAT مع الفريق.', 'I’ll continue the invoice work and review VAT with the team.', 'Invoices & VAT'], [546, 1, 'اتفقنا نراجع الـ return وrefund في Shopify وKaufland سوا.', 'We agreed to review Shopify and Kaufland returns and refunds together.', 'Returns review'], [626, 2, 'لسه مش واضح سبب تكرار Otto order. نراجع الـ logs بعد الـ standup.', 'The cause of duplicate Otto orders is unclear. Let’s review the logs after standup.', 'Duplicate orders']],
  decisions: [['Review returns with Omar', 4]],
  tasks: [['Document the eBay order page', 1, 'Omar Hassan'], ['Review invoice VAT', 3, 'Salma Nabil']],
  gaps: [['Duplicate order trigger', 'Which event creates a second Otto order?', 5], ['AI mapping approval', 'Who will approve the mapping after the review with Mohamed?', 2]]
}, {
  title: 'Warehouse pilot review',
  date: '30 Nov 2026',
  project: 1,
  length: 804,
  summary: 'The operations team selected a single warehouse for the pilot and assigned the receiving checklist. The cutover date still needs confirmation.',
  lines: [[0, 2, 'هنبدأ الـ pilot في مخزن واحد.', 'We’ll start the pilot in one warehouse.', 'Pilot scope'], [258, 1, 'أنا هجهز checklist للاستلام قبل التشغيل.', 'I’ll prepare the receiving checklist before launch.', 'Inbound checklist'], [572, 0, 'لسه محتاجين نحدد يوم التشغيل.', 'We still need to agree on a cutover date.', 'Cutover date']],
  decisions: [['Start with one warehouse', 0]],
  tasks: [['Prepare the receiving checklist', 1, 'Omar Hassan']],
  gaps: [['Cutover date', 'When will the warehouse pilot go live?', 2]]
}];
const settings = [['AI and transcription', 'Bot', 'Configure speech recognition and meeting analysis.', [['OpenAI API key', 'password', ''], ['Transcription model', 'text', 'gpt-transcribe'], ['Speaker detection model', 'text', 'gpt-4o-transcribe-diarize'], ['Summary model', 'text', 'Workspace default']]], ['Prices', 'Wallet', 'Set the rates used to estimate meeting costs.', [['Transcription · USD per minute', 'number', '0.006'], ['LLM input · USD per million tokens', 'number', '0'], ['LLM output · USD per million tokens', 'number', '0']]], ['Glossary', 'BookOpen', 'Keep client names and technical terms consistent.', [['Workspace terms', 'text', 'Odoo, settlement, VAT, invoice, Plenty']]], ['Odoo connection', 'Cable', 'Map meeting actions to your delivery system.', [['Odoo URL', 'url', 'https://example.odoo.com'], ['Database name', 'text', 'delivery'], ['Login email', 'email', ''], ['API key', 'password', '']]], ['Langfuse', 'Activity', 'Configure tracing for meeting analysis.', [['Langfuse URL', 'url', 'https://cloud.langfuse.com'], ['Public key', 'text', ''], ['Secret key', 'password', '']]], ['Access', 'ShieldCheck', 'Choose which meetings members can open.', [['Members can see', 'select', 'Their own meetings|All workspace meetings']]]];
const state = {
  page: 'meeting',
  tab: 'transcript',
  id: 0,
  at: 0,
  playing: false,
  speed: 1,
  lang: 'Both',
  transcript: '',
  query: '',
  projectFilter: 'all',
  taskFilter: 'Open',
  taskQuery: '',
  selected: new Set(),
  sent: read('sent', []),
  userQuery: '',
  role: 'All roles',
  chat: {},
  section: 0
};
const current = () => meetings[state.id];
const meetingURL = (i = state.id, tab = 'transcript', line) => `#meeting/${i}/${tab}${line === undefined ? '' : '/' + line}`;
const btn = (label, ic, action, style = 'secondary') => `<button type="button" class="${style}" data-action="${action}">${ic ? icon(ic) : ''}${esc(label)}</button>`;
const pill = (label, style = 'blue', ic = '') => `<span class="pill ${style}">${ic ? icon(ic) : ''}${esc(label)}</span>`;
const labelIcon = (name, tone = 'blue') => `<span class="label-icon ${tone}">${icon(name)}</span>`;
const field = (id, label, value = '') => `<label class="field">${icon('Search')}<input id="${id}" type="search" aria-label="${esc(label)}" placeholder="${esc(label)}" value="${esc(value)}"></label>`;
const seg = (arr, active, action) => `<div class="seg">${arr.map((x, i) => `<button aria-pressed="${active === x}" class="${active === x ? 'on' : ''}" data-action="${action}:${i}">${x}</button>`).join('')}</div>`;
const metric = (label, n) => `<div class="panel metric"><small>${esc(label)}</small><strong>${esc(n)}</strong></div>`;
const heading = (label, desc, action = '') => `<div class="page-head"><div><h1>${esc(label)}</h1><p class="desc">${esc(desc)}</p></div>${action}</div>`;
const source = (row, i = state.id) => `<a aria-label="Open transcript at ${fmt(meetings[i].lines[row][0])}" class="stamp" href="${meetingURL(i, 'transcript', row)}">${fmt(meetings[i].lines[row][0])}</a>`;
const actionItems = () => meetings.flatMap((m, i) => m.tasks.map(([title, line, owner], j) => ({
  id: `${i}-${j}`,
  title,
  line,
  owner,
  i
})));
function activeLine() {
  return current().lines.reduce((a, r, i) => r[0] <= state.at ? i : a, 0);
}
function player() {
  const m = current();
  const wave = Array.from({
    length: 172
  }, (_, i) => {
    const sample = Math.abs(Math.sin(i * 2.17) + Math.cos(i * .61) * .6);
    const envelope = .32 + .68 * Math.abs(Math.sin(i * .11) * Math.cos(i * .027));
    return `<i style="height:${Math.round(4 + sample * 22 * envelope)}px"></i>`;
  }).join('');
  return `<section class="player" aria-label="Recording preview"><div class="player-head"><span class="overline"><span class="motif" aria-hidden="true"><i></i><i></i><i></i><i></i></span> Meeting recording</span><small>Arabic + English</small></div><div class="player-body"><button class="play" data-action="play" aria-label="Play recording preview">${icon('Play')}</button><div class="wavebox"><div class="wave" aria-hidden="true">${wave}</div><input type="range" id="seek" min="0" max="${m.length}" value="${state.at}" aria-label="Recording position"></div><span class="time"><span id="elapsed">${fmt(state.at)}</span> / ${fmt(m.length)}</span><button class="speed" data-action="speed" aria-label="Playback speed">${state.speed}×</button></div></section>`;
}
function transcriptRows() {
  const lines = current().lines.map((r, i) => ({
    r,
    i
  })).filter(({
    r
  }) => [r[2], r[3], people[r[1]]].join(' ').toLowerCase().includes(state.transcript.toLowerCase()));
  return lines.map(({
    r,
    i
  }) => `<button class="entry ${activeLine() === i ? 'active' : ''}" data-action="seek:${i}"><span class="stamp">${fmt(r[0])}</span><span class="entry-copy"><strong>${people[r[1]]}</strong>${state.lang !== 'English' ? `<span class="speech" lang="ar" dir="rtl">${r[2]}</span>` : ''}${state.lang !== 'Original' ? `<span class="${state.lang === 'Both' ? 'translation' : 'speech'}">${r[3]}</span>` : ''}</span></button>`).join('') || '<p class="empty">No matching transcript lines.</p>';
}
function transcript() {
  const m = current();
  return `<div class="cols"><div class="panel"><div class="panel-head"><h2>Transcript</h2><span class="overline">${m.lines.length} excerpts</span></div><div class="pad" style="padding-block:13px"><div class="toolbar" style="margin:0">${field('transcript-filter', 'Search transcript', state.transcript)}${seg(['Original', 'English', 'Both'], state.lang, 'lang')}</div></div><div id="excerpts">${transcriptRows()}</div></div><aside class="stack"><div class="panel pad"><div class="row-title">${labelIcon('ListMusic')}<h3>Chapters</h3></div><div class="space">${m.lines.map((r, i) => `<button class="chapter" data-action="seek:${i}"><span>${r[4]}</span><span class="stamp">${fmt(r[0])}</span></button>`).join('')}</div></div><div class="panel pad"><h3>Participants</h3>${[...new Set(m.lines.map(r => r[1]))].map(i => `<div class="participant"><span class="initial ${['blue', 'violet', 'green'][i]}">${initials(people[i])}</span>${people[i]}</div>`).join('')}</div></aside></div>`;
}
function summary() {
  const m = current();
  function group(title, tone, ic, rows) {
    return `<section class="panel pad"><h3 class="row-title">${labelIcon(ic, tone)}${title}</h3><div class="space">${rows.map(([t, line]) => `<div class="outcome"><p>${t}</p>${source(line)}</div>`).join('')}</div></section>`;
  }
  return `<div class="stack"><section class="panel pad"><div class="eyebrow">${icon('Sparkles')} Meeting summary</div><h2>Discussion brief</h2><p class="space callout">${m.summary}</p></section><div class="three">${group('Decisions', 'green', 'CircleCheck', m.decisions)}${group('Open questions', 'amber', 'CircleHelp', m.gaps.map(x => [x[1], x[2]]))}</div><div class="panel"><div class="panel-head"><h3>Action items</h3><a class="text-link" href="#tasks">Review tasks ${icon('ArrowRight')}</a></div><div class="table-wrap"><table><thead><tr><th>Task</th><th>Owner</th><th>Source</th><th>Odoo</th></tr></thead><tbody>${m.tasks.map(([t, line, owner], j) => `<tr><td>${t}</td><td>${owner}</td><td>${source(line)}</td><td>${pill(state.sent.includes(state.id + '-' + j) ? 'In Odoo' : 'Open', state.sent.includes(state.id + '-' + j) ? 'green' : 'blue')}</td></tr>`).join('')}</tbody></table></div></div></div>`;
}
function requirements() {
  const m = current();
  return `<section class="panel"><div class="panel-head"><div><div class="eyebrow">${icon('ListChecks')} Requirements review</div><h2>Clarifications needed</h2></div>${pill(m.gaps.length + ' open', 'amber')}</div><div class="pad stack">${m.gaps.map(([t, q, line]) => `<div class="callout"><div class="between"><h3>${t}</h3>${source(line)}</div><p class="desc">${q}</p></div>`).join('')}</div></section>`;
}
function notes() {
  return `<div class="panel pad"><div class="between"><h2>My notes</h2><small id="note-status">Local draft</small></div><div class="toolbar space">${btn('Insert current time', 'Clock', 'insert-time')}</div><textarea class="notes" id="notes" aria-label="Meeting notes" placeholder="Write a decision, concern or follow-up…">${esc(read('notes-' + state.id, ''))}</textarea></div>`;
}
function ask() {
  const messages = state.chat[state.id] || [];
  return `<div class="panel pad"><div class="between"><div class="row-title">${labelIcon('MessagesSquare')}<h2>Ask the meeting</h2></div>${messages.length ? btn('Clear conversation', '', 'clear-chat') : ''}</div><p class="desc">Explore a question using the sample transcript.</p><div class="chat space">${messages.map(x => `<div class="bubble mine">${esc(x.q)}</div><div class="bubble">${esc(x.a)}${x.line === undefined ? '' : `<br>${source(x.line)}`}</div>`).join('')}</div><div class="chips space">${['What was decided?', 'Who owns the follow-up?', 'What is still unclear?'].map((q, i) => btn(q, '', 'ask-prompt:' + i, 'chip')).join('')}</div><form id="ask-form" class="toolbar space"><label class="field"><input required id="question" autocomplete="off" aria-label="Question" placeholder="Ask about this meeting…"></label><button class="primary">${icon('Send')} Ask</button></form></div>`;
}
function meeting() {
  const m = current();
  return `<div class="eyebrow">${icon('FolderOpen')} ${esc(projects[m.project].name)}</div><div class="page-head"><div><h1>${m.title}</h1><div class="meta">${pill('Ready', 'green', 'CircleCheck')}<span>${icon('Calendar')}${m.date}</span><span>${icon('Clock')}${fmt(m.length)}</span><span>${icon('Users')}${new Set(m.lines.map(r => r[1])).size} participants</span></div></div><div class="inline">${btn('Export', 'Download', 'export')}${btn('Share', 'Share2', 'share', 'primary')}</div></div>${player()}<nav class="tabs" aria-label="Meeting sections">${tabs.map(([t, ic]) => `<a ${state.tab === key(t) ? 'aria-current="page"' : ''} class="tab ${state.tab === key(t) ? 'active' : ''}" href="${meetingURL(state.id, key(t))}">${icon(ic)}${t}</a>`).join('')}</nav>${{
    transcript,
    summary,
    requirements,
    'my-notes': notes,
    ask
  }[state.tab]()}`;
}
function meetingRecord(m, i) {
  return `<a class="record" href="${meetingURL(i)}">${labelIcon('AudioLines', 'blue')}<span><strong>${m.title}</strong><small>${esc(projects[m.project].name)} · ${m.date} · ${fmt(m.length)}</small></span>${icon('ChevronRight')}</a>`;
}
function library() {
  const id = Number(location.hash.split('/')[1] ?? -1);
  return heading(id >= 0 && projects[id] ? projects[id].name : 'Meetings', 'Open a recording to review its transcript, outcomes and follow-up.') + `<div class="panel pad"><h3>Meeting library</h3>${meetings.map((m, i) => id < 0 || id === m.project ? meetingRecord(m, i) : '').join('') || '<p class="empty">No meetings in this project yet.</p>'}</div>`;
}
function overview() {
  return heading('Workspace overview', 'Recent conversations and delivery work across your projects.') + `<div class="metrics">${metric('Meetings', meetings.length)}${metric('Projects', projects.length)}${metric('Open tasks', actionItems().length - state.sent.length)}</div><div class="panel pad"><div class="between"><h2>Recent meetings</h2><a class="text-link" href="#meetings">View all ${icon('ArrowRight')}</a></div>${meetings.map(meetingRecord).join('')}</div>`;
}
function projectPage() {
  return heading('Projects', 'Meetings and follow-up work grouped by client.', btn('New project', 'Plus', 'new-project', 'primary')) + `<div class="cards">${projects.map((p, i) => {
    const ms = meetings.filter(m => m.project === i);
    const items = actionItems().filter(x => meetings[x.i].project === i && !state.sent.includes(x.id));
    return `<article class="panel card">${labelIcon('FolderOpen', p.color)}<h3>${esc(p.name)}</h3><p>${esc(p.client || 'No client assigned')}</p><div class="meta"><span>${icon('AudioLines')}${ms.length} ${ms.length === 1 ? 'meeting' : 'meetings'}</span><span>${icon('ListChecks')}${items.length} open ${items.length === 1 ? 'task' : 'tasks'}</span></div><div class="card-foot space"><span class="muted">${ms.length ? ms[0].date : 'No recordings yet'}</span><a class="text-link" href="#meetings/${i}">Open meetings ${icon('ArrowUpRight')}</a></div></article>`;
  }).join('')}</div>`;
}
function selectProjects() {
  return `<select class="select" aria-label="Filter by project" id="project-filter"><option value="all">All projects</option>${projects.map((p, i) => `<option ${state.projectFilter === String(i) ? 'selected' : ''} value="${i}">${esc(p.name)}</option>`).join('')}</select>`;
}
function searchResults() {
  const query = state.query.trim().toLowerCase();
  if (!query) {
    return `<div class="three">${[['eBay', 'Order documentation', 'FileText'], ['VAT', 'Invoice review', 'Wallet'], ['warehouse', 'Warehouse pilot', 'FolderOpen']].map(([term, title, ic], i) => `<article class="card panel">${labelIcon(ic, ['blue', 'green', 'violet'][i])}<h3>${title}</h3><div class="space">${btn('Search “' + term + '”', 'Search', 'example:' + i, 'chip')}</div></article>`).join('')}</div>`;
  }
  const matches = meetings.flatMap((m, i) => state.projectFilter === 'all' || state.projectFilter === String(m.project) ? m.lines.flatMap((r, j) => [r[2], r[3], r[4], m.title, people[r[1]]].join(' ').toLowerCase().includes(query) ? [{
    m,
    i,
    r,
    j
  }] : []) : []);
  return `<div class="panel pad"><div class="between"><h2>Matching moments</h2>${pill(String(matches.length))}</div>${matches.map(({
    m,
    i,
    r,
    j
  }) => `<a class="record" href="${meetingURL(i, 'transcript', j)}"><span class="stamp">${fmt(r[0])}</span><span><strong>${r[3]}</strong><small>${m.title} · ${people[r[1]]}</small></span>${icon('ChevronRight')}</a>`).join('') || '<p class="empty">No matching moments. Try another term or project.</p>'}</div>`;
}
function searchPage() {
  return `<section class="search-hero"><div class="eyebrow">${icon('Search')} Workspace search</div><h1>Search every meeting</h1><p>Find a phrase in Arabic or English, then open the exact moment it was said.</p><div class="toolbar">${field('workspace-search', 'Search by phrase, speaker or topic', state.query)}${selectProjects()}</div></section><div id="results">${searchResults()}</div>`;
}
function taskRows() {
  const items = actionItems().filter(x => {
    const sent = state.sent.includes(x.id);
    return (state.taskFilter === 'All' || (state.taskFilter === 'Open' ? !sent : sent)) && (state.projectFilter === 'all' || String(meetings[x.i].project) === state.projectFilter) && [x.title, x.owner, meetings[x.i].title].join(' ').toLowerCase().includes(state.taskQuery.toLowerCase());
  });
  return meetings.map((m, i) => {
    const group = items.filter(x => x.i === i);
    if (!group.length) return '';
    return `<section class="panel"><div class="panel-head"><span class="row-title">${icon('AudioLines')}${m.title}</span>${pill(String(group.length))}</div>${group.map(x => `<div class="action-row">${!state.sent.includes(x.id) ? `<input type="checkbox" aria-label="Select ${x.title}" data-task="${x.id}" ${state.selected.has(x.id) ? 'checked' : ''}>` : icon('CircleCheck')}<div class="copy"><strong>${x.title}</strong><small>${x.owner} · ${esc(projects[m.project].name)}</small></div>${source(x.line, i)}${state.sent.includes(x.id) ? pill('In Odoo', 'green') : btn('Send to Odoo', 'Send', 'send:' + x.id)}</div>`).join('')}</section>`;
  }).join('') || '<div class="panel empty">No tasks match these filters.</div>';
}
function taskPage() {
  const total = actionItems().length;
  return heading('Tasks', 'Review action items from your meetings before sending them to Odoo.', state.selected.size ? btn('Send selected (' + state.selected.size + ')', 'Send', 'send-selected', 'primary') : '') + `<div class="panel pad"><div class="between"><h3>Odoo handoff</h3><small>${state.sent.length} of ${total} sent</small></div><div class="progress space"><i style="width:${100 * state.sent.length / total}%"></i></div></div><div class="toolbar space">${seg(['Open', 'In Odoo', 'All'], state.taskFilter, 'tasks')}${selectProjects()}${field('task-search', 'Search tasks or owners', state.taskQuery)}</div><div class="stack" id="task-rows">${taskRows()}</div>`;
}
function userRows() {
  const matches = users.filter(u => (state.role === 'All roles' || state.role === u.role) && u.name.toLowerCase().includes(state.userQuery.toLowerCase()));
  return matches.map(u => `<tr><td><div class="row-title"><span class="initial">${esc(initials(u.name))}</span>${esc(u.name)}</div></td><td>${pill(u.role, u.role === 'Admin' ? 'violet' : 'blue')}</td><td>${pill(u.status, u.status === 'Active' ? 'green' : 'amber')}</td></tr>`).join('') || '<tr><td colspan="3">No matching people.</td></tr>';
}
function usersPage() {
  return heading('Users', 'Manage workspace members and their access.', btn('Invite user', 'Plus', 'invite', 'primary')) + `<div class="metrics">${metric('All users', users.length)}${metric('Admins and managers', users.filter(u => u.role !== 'Member').length)}${metric('Awaiting first sign-in', users.filter(u => u.status === 'Invited').length)}${metric('Blocked or on hold', 0)}</div><section class="panel"><div class="panel-head">${field('user-search', 'Search users', state.userQuery)}<select id="role" class="select" aria-label="Filter users by role">${['All roles', 'Admin', 'Manager', 'Member'].map(s => `<option ${state.role === s ? 'selected' : ''}>${s}</option>`).join('')}</select></div><div class="table-wrap"><table><thead><tr><th>User</th><th>Role</th><th>Status</th></tr></thead><tbody id="user-rows">${userRows()}</tbody></table></div></section>`;
}
function settingsPage() {
  const [title, ic, desc, fields] = settings[state.section];
  const saved = read('settings-' + state.section, {});
  return heading('Settings', 'Manage transcription, integrations and workspace access.') + `<div class="settings-grid"><nav class="panel settings-nav" aria-label="Settings categories">${settings.map(([label, iconName], i) => `<a href="#settings/${i}" class="${i === state.section ? 'active' : ''}" ${i === state.section ? 'aria-current="page"' : ''}>${icon(iconName)}${label}</a>`).join('')}</nav><section class="panel"><div class="panel-head"><div class="row-title">${labelIcon(ic)}<h2>${title}</h2></div></div><form id="settings-form" class="pad stack"><p class="muted">${desc}</p><div class="fields">${fields.map(([label, type, v], i) => `<label class="form-field">${label}${type === 'select' ? `<select class="select" name="f${i}">${v.split('|').map(x => `<option ${saved[i] === x ? 'selected' : ''}>${x}</option>`).join('')}</select>` : `<input name="f${i}" type="${type}" ${type === 'number' ? 'min="0" step="any"' : ''} ${type === 'password' ? 'placeholder="Sample key only" autocomplete="off"' : ''} value="${type === 'password' ? '' : esc(saved[i] ?? v)}">`}</label>`).join('')}</div>${state.section === 0 ? `<label><input name="fix" type="checkbox" ${saved.fix !== false ? 'checked' : ''}> Correct English terms written in Arabic letters</label>` : ''}<div class="inline"><button class="primary">${icon('Check')} Save changes</button><small>Preview settings apply in this browser.</small></div></form></section></div>`;
}
function appearance() {
  const dark = document.documentElement.dataset.theme === 'dark';
  $('#theme').innerHTML = icon(dark ? 'Sun' : 'Moon') + (dark ? 'Light mode' : 'Dark mode');
  $('#theme').setAttribute('aria-pressed', String(dark));
  const motion = document.documentElement.dataset.motion === 'on';
  $('#motion').innerHTML = icon('Activity') + (motion ? 'Motion on' : 'Motion off');
  $('#motion').setAttribute('aria-pressed', String(motion));
}
function render(animate = false) {
  const page = state.page === 'meeting' ? 'Meetings' : nav.find(([n]) => key(n) === state.page)[0];
  $('#nav').innerHTML = nav.map(([name, ic], i) => `${i === 0 || i === 5 ? `<div class="nav-label">${i === 0 ? 'Workspace' : 'Administration'}</div>` : ''}<a href="#${key(name)}" class="navlink ${name === page ? 'active' : ''}" ${page === name ? 'aria-current="page"' : ''}>${icon(ic)}${name}</a>`).join('');
  $('#crumb').innerHTML = `Workspace ${icon('ChevronRight')}<strong>${page}</strong>`;
  const routes = {
    overview,
    meeting,
    meetings: library,
    projects: projectPage,
    search: searchPage,
    tasks: taskPage,
    users: usersPage,
    settings: settingsPage
  };
  const main = $('#content');
  main.innerHTML = routes[state.page]();
  if (animate) {
    main.classList.remove('enter');
    void main.offsetWidth;
    main.classList.add('enter');
  }
  document.title = `${state.page === 'meeting' ? current().title : page} · MeetScribe`;
  if (state.page === 'meeting') syncPlayer();
}
function route() {
  const [page = '', id, tab, line] = location.hash.slice(1).split('/');
  const nextPage = nav.some(([n]) => key(n) === page) ? page : 'meeting';
  if (nextPage !== state.page) {
    state.playing = false;
    state.projectFilter = 'all';
    state.selected.clear();
  }
  if (nextPage === 'meeting') {
    const nextId = Number(id) === 1 ? 1 : 0;
    if (nextId !== state.id) {
      state.at = 0;
      state.playing = false;
      state.transcript = '';
    }
    state.id = nextId;
    state.tab = tabs.some(([t]) => key(t) === tab) ? tab : 'transcript';
    if (line !== undefined && current().lines[Number(line)]) {
      state.at = current().lines[Number(line)][0];
      state.transcript = '';
    }
  }
  state.page = nextPage;
  if (nextPage === 'settings') state.section = settings[Number(id)] ? Number(id) : 0;
  document.body.classList.remove('nav-open');
  $('#menu').setAttribute('aria-expanded', 'false');
  $('#scrim').hidden = true;
  render(true);
  window.scrollTo(0, 0);
  if (nextPage === 'meeting' && line !== undefined) $('#excerpts .active')?.scrollIntoView({
    block: 'nearest'
  });
}
function syncPlayer() {
  if (!$('#seek')) return;
  const m = current(),
    elapsed = Math.floor(state.at);
  $('#seek').value = state.at;
  $('#seek').setAttribute('aria-valuetext', fmt(elapsed));
  $('#elapsed').textContent = fmt(elapsed);
  $('.play').innerHTML = icon(state.playing ? 'Pause' : 'Play');
  $('.play').setAttribute('aria-label', state.playing ? 'Pause recording preview' : 'Play recording preview');
  $('.player').classList.toggle('playing', state.playing);
  document.querySelectorAll('.wave i').forEach((bar, i, bars) => bar.classList.toggle('past', i / bars.length <= state.at / m.length));
  document.querySelectorAll('[data-action^="seek:"]').forEach(el => {
    const active = Number(el.dataset.action.split(':')[1]) === activeLine();
    el.classList.toggle(el.classList.contains('entry') ? 'active' : 'on', active);
  });
}
function setTime(t) {
  state.at = Math.min(current().length, Math.max(0, t));
  syncPlayer();
}
function seekLine(i) {
  setTime(current().lines[i][0]);
  $('#excerpts .active')?.scrollIntoView({
    block: 'nearest'
  });
}
let noticeTimer;
function note(text) {
  $('#notice').textContent = text;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => $('#notice').textContent = '', 2800);
}
function answer(q) {
  const m = current(),
    text = q.toLowerCase();
  let line, a;
  if (/decid|decision|اتفق/.test(text)) {
    [a, line] = m.decisions[0];
  } else if (/owns?|follow.up|assign|task|مسؤول/.test(text)) {
    const t = m.tasks[0];
    line = t[1];
    a = t[2] + ' — ' + t[0] + '.';
  } else if (/unclear|open question|missing|غامض/.test(text)) {
    [a, line] = [m.gaps[0][1], m.gaps[0][2]];
  } else {
    const words = text.split(/\s+/).map(w => w.replace(/[?.!,؟]/g, '')).filter(w => w.length > 2 && !['the', 'what', 'was', 'who', 'did', 'how', 'about', 'with', 'and', 'for'].includes(w));
    const scored = m.lines.map((r, i) => ({
      i,
      count: words.filter(w => [r[2], r[3], r[4]].join(' ').toLowerCase().includes(w)).length
    })).sort((x, y) => y.count - x.count);
    if (scored[0].count) {
      line = scored[0].i;
      a = m.lines[line][3];
    } else {
      a = 'There is no matching excerpt in this sample transcript.';
    }
  }
  (state.chat[state.id] ??= []).push({
    q,
    a,
    line
  });
  render();
  const chat = $('.chat');
  chat.scrollTop = chat.scrollHeight;
}
const prompts = ['What was decided?', 'Who owns the follow-up?', 'What is still unclear?'];
const languages = ['Original', 'English', 'Both'];
const taskFilters = ['Open', 'In Odoo', 'All'];
function openDialog(action) {
  const dialog = $('#dialog');
  dialog.dataset.action = action;
  const title = $('#dialog-title'),
    fields = $('#fields'),
    confirm = $('#confirm');
  if (action === 'share') {
    title.textContent = 'Share meeting design';
    fields.innerHTML = '<p class="muted">This link opens the meeting in this local design file.</p><label class="form-field">Preview link<input id="share-link" readonly></label>';
    $('#share-link').value = location.href.split('#')[0] + meetingURL(state.id, state.tab);
    confirm.textContent = 'Copy link';
  } else if (action === 'new-project') {
    title.textContent = 'New project';
    fields.innerHTML = '<label class="form-field">Project name<input name="name" required maxlength="80"></label><label class="form-field">Client<input name="client" maxlength="80"></label>';
    confirm.textContent = 'Create project';
  } else {
    title.textContent = 'Invite user';
    fields.innerHTML = '<label class="form-field">Name<input name="name" required maxlength="80"></label><label class="form-field">Email<input name="email" type="email" required></label><label class="form-field">Role<select name="role" class="select"><option>Member</option><option>Manager</option><option>Admin</option></select></label><small>This creates a sample invitation in your browser.</small>';
    confirm.textContent = 'Create invitation';
  }
  dialog.showModal();
}
function exportTranscript() {
  const m = current();
  const content = [m.title, m.date, '', ...m.lines.map(r => `${fmt(r[0])} · ${people[r[1]]}\n${r[2]}\n${r[3]}\n`)].join('\n');
  const url = URL.createObjectURL(new Blob([content], {
    type: 'text/plain;charset=utf-8'
  }));
  const a = document.createElement('a');
  a.href = url;
  a.download = key(m.title) + '-transcript.txt';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  note('Sample transcript exported.');
}
function handoff(ids) {
  state.sent = [...new Set([...state.sent, ...ids])];
  ids.forEach(id => state.selected.delete(id));
  save('sent', state.sent);
  render();
  note('Sample Odoo handoff recorded.');
}
document.addEventListener('click', e => {
  const btnEl = e.target.closest('button[data-action]');
  if (!btnEl) return;
  const [action, value] = btnEl.dataset.action.split(':');
  switch (action) {
    case 'play':
      if (state.at >= current().length) state.at = 0;
      state.playing = !state.playing;
      syncPlayer();
      break;
    case 'speed':
      state.speed = {
        1: 1.5,
        1.5: 2,
        2: 1
      }[state.speed];
      btnEl.textContent = state.speed + '×';
      break;
    case 'seek':
      seekLine(Number(value));
      break;
    case 'lang':
      state.lang = languages[Number(value)];
      render();
      break;
    case 'tasks':
      state.taskFilter = taskFilters[Number(value)];
      state.selected.clear();
      render();
      break;
    case 'example':
      state.query = ['eBay', 'VAT', 'warehouse'][Number(value)];
      render();
      $('#workspace-search').focus();
      break;
    case 'insert-time':
      {
        const n = $('#notes');
        n.setRangeText('[' + fmt(state.at) + '] ', n.selectionStart, n.selectionEnd, 'end');
        n.dispatchEvent(new Event('input', {
          bubbles: true
        }));
        n.focus();
        break;
      }
    case 'clear-chat':
      state.chat[state.id] = [];
      render();
      break;
    case 'ask-prompt':
      answer(prompts[Number(value)]);
      break;
    case 'new-project':
    case 'invite':
    case 'share':
      openDialog(action);
      break;
    case 'export':
      exportTranscript();
      break;
    case 'send':
      handoff([value]);
      break;
    case 'send-selected':
      handoff([...state.selected]);
      break;
  }
});
document.addEventListener('input', e => {
  const el = e.target;
  switch (el.id) {
    case 'seek':
      setTime(Number(el.value));
      break;
    case 'transcript-filter':
      state.transcript = el.value;
      $('#excerpts').innerHTML = transcriptRows();
      break;
    case 'workspace-search':
      state.query = el.value;
      $('#results').innerHTML = searchResults();
      break;
    case 'user-search':
      state.userQuery = el.value;
      $('#user-rows').innerHTML = userRows();
      break;
    case 'task-search':
      state.taskQuery = el.value;
      state.selected.clear();
      render();
      $('#task-search').focus();
      break;
    case 'notes':
      $('#note-status').textContent = save('notes-' + state.id, el.value) ? 'Saved in this browser' : 'Draft in this tab';
      break;
  }
});
document.addEventListener('change', e => {
  const el = e.target;
  if (el.id === 'project-filter') {
    state.projectFilter = el.value;
    state.selected.clear();
    render();
  }
  if (el.id === 'role') {
    state.role = el.value;
    $('#user-rows').innerHTML = userRows();
  }
  if (el.dataset.task) {
    if (el.checked) state.selected.add(el.dataset.task);else state.selected.delete(el.dataset.task);
    render();
  }
});
document.addEventListener('submit', async e => {
  e.preventDefault();
  const form = e.target;
  const data = new FormData(form);
  if (form.id === 'ask-form') {
    const q = $('#question').value.trim();
    if (q) answer(q);
  }
  if (form.id === 'settings-form') {
    const values = {};
    settings[state.section][3].forEach((field, i) => {
      if (field[1] !== 'password') values[i] = data.get('f' + i);
    });
    values.fix = data.has('fix');
    save('settings-' + state.section, values);
    render();
    note('Preview settings saved.');
  }
  if (form.id === 'dialog-form') {
    const action = $('#dialog').dataset.action;
    if (action === 'share') {
      const input = $('#share-link');
      input.select();
      try {
        await navigator.clipboard.writeText(input.value);
      } catch {
        if (!document.execCommand('copy')) {
          note('Select and copy the preview link.');
          return;
        }
      }
      note('Preview link copied.');
    } else {
      const name = String(data.get('name') || '').trim();
      if (!name) {
        form.elements.name.focus();
        return;
      }
      if (action === 'new-project') {
        projects.push({
          name,
          client: data.get('client').trim(),
          color: 'green'
        });
        save('projects', projects);
        note('Project added to the design.');
      }
      if (action === 'invite') {
        users.push({
          name,
          role: data.get('role'),
          status: 'Invited'
        });
        save('users', users);
        note('Sample invitation created.');
      }
      render();
    }
    $('#dialog').close();
  }
});
$('#close-dialog').onclick = () => $('#dialog').close();
$('#menu').innerHTML = icon('Menu');
function toggleMenu(open) {
  document.body.classList.toggle('nav-open', open);
  $('#scrim').hidden = !open;
  $('#menu').setAttribute('aria-expanded', String(open));
  if (open) $('#nav a').focus();else $('#menu').focus();
}
$('#menu').onclick = () => toggleMenu(true);
$('#scrim').onclick = () => toggleMenu(false);
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && document.body.classList.contains('nav-open')) toggleMenu(false);
});
document.documentElement.dataset.theme = read('theme', 'light');
document.documentElement.dataset.motion = read('motion', matchMedia('(prefers-reduced-motion: reduce)').matches ? 'off' : 'on');
$('#theme').onclick = () => {
  const el = document.documentElement;
  el.dataset.theme = el.dataset.theme === 'light' ? 'dark' : 'light';
  save('theme', el.dataset.theme);
  appearance();
};
$('#motion').onclick = () => {
  const el = document.documentElement;
  el.dataset.motion = el.dataset.motion === 'on' ? 'off' : 'on';
  save('motion', el.dataset.motion);
  appearance();
};
setInterval(() => {
  if (state.playing) {
    if (state.at + state.speed >= current().length) state.playing = false;
    setTime(state.at + state.speed);
  }
}, 1000);
window.addEventListener('hashchange', route);
appearance();
route();
