import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, CalendarClock, CalendarX2, ChevronRight, UserX, AlarmClock } from 'lucide-react';
import { useI18n } from '../../i18n';
import { Overview, Project } from '../../types';
import { formatTime } from '../../utils/time';

/**
 * The Overview dashboard under the banner. Every number comes from data MeetScribe already
 * stores (GET /dashboard/overview): nothing is estimated.
 */
export default function OverviewDashboard({ data, projects, odooOn }: { data: Overview; projects: Project[]; odooOn: boolean }) {
  const { t, locale } = useI18n();
  const ins = data.insights;
  const totals = data.totals;
  // Western digits in every language (design system: Languages, "Counts use Western digits").
  const latn = `${locale}-u-nu-latn`;
  const n = (value: number) => value.toLocaleString(latn);
  const pct = (part: number, whole: number) => (whole ? Math.round((part / whole) * 100) : 0);

  const found = ins?.action_items ?? 0;
  const withOwner = found - (ins?.tasks_no_owner ?? 0);
  const sent = ins?.sent_to_odoo ?? 0;
  const done = ins?.done_in_odoo ?? 0;
  const weeks = data.weekly.slice(-8);
  const peak = Math.max(1, ...weeks.map((w) => w.meetings));
  const thisWeek = weeks.at(-1)?.meetings ?? 0;
  const usual = weeks.length > 1 ? weeks.slice(0, -1).reduce((s, w) => s + w.meetings, 0) / (weeks.length - 1) : 0;
  const owners = ins?.top_owners ?? [];
  const ownerRows = [...(ins?.tasks_no_owner ? [{ name: t('No owner'), tasks: ins.tasks_no_owner, none: true }] : []),
    ...owners.map((o) => ({ ...o, none: false }))];
  const ownerPeak = Math.max(1, ...ownerRows.map((o) => o.tasks));
  const questions = data.open_questions ?? [];

  const kpis = [
    { label: t('Meetings this week'), value: n(thisWeek), of: t('usual pace {n} a week', { n: usual.toFixed(1) }),
      bar: pct(thisWeek, Math.max(thisWeek, Math.ceil(usual) || 1)), tone: 'brand', to: '/meetings' },
    { label: t('Tasks with an owner'), value: `${pct(withOwner, found)}%`, of: t('{a} of {b} tasks', { a: n(withOwner), b: n(found) }),
      bar: pct(withOwner, found), tone: ins?.tasks_no_owner ? 'warn' : 'brand', to: '/tasks',
      note: ins?.tasks_no_owner ? t('{n} have no owner', { n: n(ins.tasks_no_owner) }) : t('Every task has an owner') },
    ...(odooOn ? [{ label: t('Sent to Odoo'), value: n(sent), of: t('of {n} tasks', { n: n(found) }), bar: pct(sent, found),
      tone: 'info', to: '/tasks', note: t('{n} done in Odoo', { n: n(done) }) }] : []),
    { label: t('Open questions'), value: n(totals.open_questions ?? questions.length), of: t('across your meetings'),
      bar: 0, tone: 'warn', to: '/gaps', note: t('Need a decision') },
  ];

  const funnel = [
    { label: t('Found in meetings'), value: found },
    { label: t('Have an owner'), value: withOwner },
    ...(odooOn ? [{ label: t('Sent to Odoo'), value: sent }, { label: t('Done in Odoo'), value: done }] : []),
  ];

  const health = [
    { label: t('No owner'), value: ins?.tasks_no_owner ?? 0, icon: UserX, tone: 'warn', to: '/tasks' },
    { label: t('No due date'), value: ins?.tasks_no_due ?? 0, icon: CalendarX2, tone: 'warn', to: '/tasks' },
    { label: t('Overdue'), value: totals.overdue_tasks, icon: AlarmClock, tone: 'danger', to: '/tasks' },
    { label: t('Due this week'), value: totals.due_this_week, icon: CalendarClock, tone: 'info', to: '/tasks' },
  ];

  return (
    <div className="space-y-5">
      <section className={`grid gap-4 sm:grid-cols-2 ${kpis.length === 4 ? 'xl:grid-cols-4' : 'xl:grid-cols-3'}`}>
        {kpis.map((k) => (
          <Link key={k.label} to={k.to} className="card dash-card flex flex-col gap-1.5 p-5">
            <span className="text-sm text-[var(--workspace-muted)]">{k.label}</span>
            <span className="flex items-baseline gap-2">
              <strong className="text-3xl font-bold tracking-tight tabular-nums">{k.value}</strong>
              <small className="text-[13px] text-[var(--workspace-muted)]">{k.of}</small>
            </span>
            <span className="dash-track"><span className={`dash-fill ${k.tone}`} style={{ width: `${k.bar}%` }} /></span>
            {k.note && <span className={`dash-chip ${k.tone === 'warn' ? 'warn' : 'plain'}`}>{k.note}</span>}
          </Link>
        ))}
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="card p-5">
          <h2 className="text-base font-semibold">{odooOn ? t('From meeting to Odoo') : t('Tasks from your meetings')}</h2>
          <p className="mb-4 mt-1 text-[13px] text-[var(--workspace-muted)]">
            {found ? t('Where the {n} tasks from your meetings stand.', { n: n(found) }) : t('Tasks appear here once a meeting has a summary.')}
          </p>
          <div className="space-y-3">
            {funnel.map((f) => (
              <div key={f.label} className="grid grid-cols-[120px_minmax(0,1fr)_72px] items-center gap-3" title={`${f.label}: ${f.value}`}>
                <span className="text-sm text-[var(--workspace-muted)]">{f.label}</span>
                <span className="dash-track !h-[22px] !rounded"><span className="dash-fill brand !rounded-e" style={{ width: `${pct(f.value, found)}%` }} /></span>
                <span className="text-end text-sm font-semibold tabular-nums">{n(f.value)} <small className="font-normal text-[var(--workspace-muted)]">{pct(f.value, found)}%</small></span>
              </div>
            ))}
          </div>
          <Link to="/tasks" className="studio-link mt-4 inline-flex">{t('Open the Task board')} <ArrowUpRight size={13} /></Link>
        </section>

        <section className="card p-5">
          <div className="flex items-start gap-3">
            <div className="flex-1">
              <h2 className="text-base font-semibold">{t('Meetings per week')}</h2>
              <p className="mt-1 text-[13px] text-[var(--workspace-muted)]">{t('Last {n} weeks.', { n: weeks.length })}</p>
            </div>
            {usual > 0 && thisWeek < usual && <span className="dash-chip warn">{t('Quieter than usual')}</span>}
          </div>
          <div className="mt-4 flex h-40 items-end gap-3 border-b border-[var(--workspace-line)] px-1">
            {weeks.map((w, i) => (
              <div key={w.week} className="flex h-full flex-1 flex-col items-center justify-end gap-1" title={t('{n} meetings in the week of {d}', { n: w.meetings, d: w.week })}>
                <span className="text-xs font-semibold text-[var(--workspace-muted)]">{w.meetings}</span>
                <span className={`w-3/5 rounded-t ${i === weeks.length - 1 ? 'bg-amber-500' : 'bg-blue-600'}`}
                  style={{ height: `${Math.max((w.meetings / peak) * 112, 2)}px` }} />
              </div>
            ))}
          </div>
          <div className="mt-1.5 flex gap-3 px-1">
            {weeks.map((w) => (
              <span key={w.week} className="flex-1 text-center text-[11px] text-[var(--workspace-muted)]">
                {new Date(w.week).toLocaleDateString(latn, { month: 'short', day: 'numeric' })}
              </span>
            ))}
          </div>
        </section>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <section className="card p-5">
          <h2 className="mb-3 text-base font-semibold">{t('Task health')}</h2>
          <div className="space-y-2">
            {health.map(({ label, value, icon: Icon, tone, to }) => (
              <Link key={label} to={to} className={`dash-health ${tone}`}>
                <Icon size={16} /> <span className="flex-1 text-sm font-medium">{label}</span>
                <strong className="text-base tabular-nums">{n(value)}</strong>
              </Link>
            ))}
          </div>
        </section>

        <section className="card p-5">
          <h2 className="text-base font-semibold">{t('Who has the work')}</h2>
          <p className="mb-3 mt-1 text-[13px] text-[var(--workspace-muted)]">{t('Tasks per owner, from meeting summaries.')}</p>
          {ownerRows.length ? (
            <div className="space-y-2.5">
              {ownerRows.map((o) => (
                <div key={o.name} className="grid grid-cols-[96px_minmax(0,1fr)_32px] items-center gap-2.5" title={`${o.name}: ${o.tasks}`}>
                  <span dir="auto" className={`truncate text-sm font-medium ${o.none ? 'text-amber-700 dark:text-amber-300' : ''}`}>{o.name}</span>
                  <span className="dash-track !h-3.5 !rounded"><span className={`dash-fill ${o.none ? 'warn' : 'brand'} !rounded-e`} style={{ width: `${(o.tasks / ownerPeak) * 100}%` }} /></span>
                  <span className="text-end text-sm font-semibold tabular-nums">{o.tasks}</span>
                </div>
              ))}
            </div>
          ) : <p className="studio-empty">{t('No tasks yet')}</p>}
        </section>

        <section className="card p-5">
          <h2 className="mb-3 text-base font-semibold">{t('Questions still open')}</h2>
          <div className="space-y-3">
            {questions.slice(0, 3).map((q, i) => (
              <Link key={i} to={`/meetings/${q.meeting_id}?tab=summary`} className="block border-b border-[var(--workspace-line)] pb-3 last:border-0">
                <span dir="auto" className="block text-sm leading-5">{q.text}</span>
                <small dir="auto" className="text-xs text-[var(--workspace-muted)]">{q.meeting_title}</small>
              </Link>
            ))}
            {!questions.length && <p className="studio-empty">{t('No open questions')}</p>}
          </div>
          {questions.length > 3 && <Link to="/gaps" className="studio-link mt-2 inline-flex">{t('All {n} questions', { n: questions.length })} <ArrowUpRight size={13} /></Link>}
        </section>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <section className="card overflow-hidden">
          <div className="flex items-center px-5 py-4"><h2 className="flex-1 text-base font-semibold">{t('Projects')}</h2>
            <Link to="/projects" className="studio-link">{t('All projects')} <ArrowUpRight size={13} /></Link></div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[460px] text-sm">
              <thead className="bg-neutral-50 text-xs font-semibold text-neutral-600 dark:bg-neutral-800/60 dark:text-neutral-300">
                <tr><th className="px-5 py-2.5 text-start">{t('Project')}</th><th className="px-3 py-2.5 text-start">{t('Meetings')}</th>
                  <th className="px-3 py-2.5 text-start">{t('Recorded')}</th><th className="px-3 py-2.5 text-start">{t('Open tasks')}</th></tr>
              </thead>
              <tbody>
                {projects.slice(0, 6).map((p) => (
                  <tr key={p.id} className="border-t border-[var(--workspace-line)]">
                    <td className="px-5 py-3"><Link to={`/meetings?project=${p.id}`} dir="auto" className="font-semibold">{p.name}</Link></td>
                    <td className="px-3 py-3 tabular-nums">{n(p.meetings)}</td>
                    <td className="px-3 py-3 tabular-nums text-[var(--workspace-muted)]">{Math.round(p.minutes)} {t('min')}</td>
                    <td className="px-3 py-3"><span className={`dash-chip ${p.open_action_items ? 'warn' : 'plain'}`}>{n(p.open_action_items)}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!projects.length && <p className="studio-empty px-5 pb-5">{t('No projects yet')}</p>}
          </div>
        </section>

        <section className="card overflow-hidden">
          <div className="flex items-center px-5 py-4"><h2 className="flex-1 text-base font-semibold">{t('Recent meetings')}</h2>
            <Link className="studio-link" to="/meetings">{t('Library')} <ArrowUpRight size={13} /></Link></div>
          {data.recent_meetings.slice(0, 5).map((m) => (
            <Link key={m.id} to={`/meetings/${m.id}`} className="flex items-center gap-3 border-t border-[var(--workspace-line)] px-5 py-3">
              <span className="min-w-0 flex-1">
                <strong dir="auto" className="block truncate text-sm">{m.title}</strong>
                <small className="text-xs text-[var(--workspace-muted)]">
                  {[new Date(m.created_at + 'Z').toLocaleDateString(latn, { month: 'short', day: 'numeric' }), m.duration && formatTime(m.duration)].filter(Boolean).join(' · ')}
                </small>
              </span>
              <span className={`dash-chip ${m.status === 'failed' ? 'danger' : m.status === 'transcribed' ? 'ok' : 'info'}`}>
                {m.status === 'failed' ? t('Failed') : m.status === 'transcribed' ? t('Ready') : t('In progress')}
              </span>
              <ChevronRight size={15} className="shrink-0 rtl:rotate-180" />
            </Link>
          ))}
          {!data.recent_meetings.length && <p className="studio-empty px-5 pb-5">{t('No meetings yet')}</p>}
        </section>
      </div>
    </div>
  );
}
