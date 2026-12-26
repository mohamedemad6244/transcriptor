import { useEffect, useId, useRef, useState } from 'react';
import { sendInterest, validMail } from './send.js';
import { FORM } from './words.js';
import './interest.css';

const EMPTY = { kind: 'demo', plan: '', name: '', email: '', company: '', phone: '', size: '', message: '', agree: false, website: '' };

// The form for a demo, a plan or a question. Used on the landing page and on /contact.
// plans: the names of the plans. wanted: { kind, plan } fills the choice when someone presses a plan.
export default function InterestForm({ lang, plans, wanted, source }) {
  const at = lang === 'ar' ? 0 : 1;
  const w = (key) => FORM[key][at];
  const id = useId();
  const [f, setF] = useState({ ...EMPTY, ...wanted });
  const [bad, setBad] = useState({});
  const [state, setState] = useState(''); // '', sending, done, or the code of an error
  const form = useRef(null);
  useEffect(() => {
    if (wanted) setF((x) => ({ ...x, ...wanted }));
  }, [wanted]);
  const set = (k) => (e) => {
    const value = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
    setF((x) => ({ ...x, [k]: value }));
    setBad((x) => ({ ...x, [k]: false }));
  };

  const submit = async (e) => {
    e.preventDefault();
    const wrong = {
      name: !f.name.trim(),
      email: !validMail(f.email),
      message: f.kind === 'question' && !f.message.trim(),
      agree: !f.agree,
    };
    setBad(wrong);
    const first = Object.keys(wrong).find((k) => wrong[k]);
    if (first) return form.current.elements[first].focus();
    setState('sending');
    try {
      const { agree, ...rest } = f;
      await sendInterest({
        ...Object.fromEntries(Object.entries(rest).map(([k, v]) => [k, v.trim()])),
        plan: f.kind === 'plan' ? f.plan : '',
        consent: agree,
        lang,
        source,
      });
      setState('done');
    } catch (error) {
      setState(error.code ?? 'failed');
    }
  };

  if (state === 'done')
    return (
      <div className="itr itr-done" role="status">
        <svg aria-hidden="true" width="56" height="56" viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="4">
          <path d="M7 25L19 37L42 11" />
        </svg>
        <h3>{w('doneTitle')}</h3>
        <p>
          <bdi>{w('doneText').replace('{mail}', `\u2068${f.email.trim()}\u2069`)}</bdi>
        </p>
        <button
          type="button"
          className="itr-quiet"
          onClick={() => {
            setF(EMPTY);
            setState('');
          }}
        >
          {w('again')}
        </button>
      </div>
    );

  const field = (name, props = {}) => (
    <div className="itr-field">
      <label htmlFor={`${id}${name}`}>
        {w(props.words ?? name)}
        {props.optional && <span> ({w('optional')})</span>}
      </label>
      <input
        id={`${id}${name}`}
        name={name}
        type={props.type ?? 'text'}
        dir={props.dir ?? 'auto'}
        autoComplete={props.auto}
        maxLength={160}
        value={f[name]}
        onChange={set(name)}
        aria-invalid={bad[name] || undefined}
        aria-describedby={bad[name] ? `${id}${name}-bad` : undefined}
      />
      {bad[name] && (
        <span id={`${id}${name}-bad`} className="itr-bad">
          {w(props.need)}
        </span>
      )}
    </div>
  );
  const pick = (name, value, label, text) => (
    <label key={value} className={`itr-pick${f[name] === value ? ' on' : ''}${text ? ' big' : ''}`}>
      <input type="radio" name={name} value={value} checked={f[name] === value} onChange={set(name)} />
      <b>{label}</b>
      {text && <span>{text}</span>}
    </label>
  );

  return (
    <form ref={form} noValidate className="itr" onSubmit={submit}>
      <fieldset>
        <legend>{w('kind')}</legend>
        <div className="itr-kinds">{FORM.kinds.map(([k, name, text]) => pick('kind', k, name[at], text[at]))}</div>
      </fieldset>
      {f.kind === 'plan' && (
        <fieldset>
          <legend>{w('plan')}</legend>
          <div className="itr-row">{[...plans.map(([k, name]) => pick('plan', k, name)), pick('plan', '', w('notSure'))]}</div>
        </fieldset>
      )}
      <div className="itr-two">
        {field('name', { need: 'needName', auto: 'name' })}
        {field('email', { words: 'mail', need: 'needMail', type: 'email', dir: 'ltr', auto: 'email' })}
        {field('company', { optional: true, auto: 'organization' })}
        {field('phone', { optional: true, type: 'tel', dir: 'ltr', auto: 'tel' })}
      </div>
      <fieldset>
        <legend>{w('size')}</legend>
        <div className="itr-row">{FORM.sizes.map((x) => pick('size', x, <bdi dir="ltr">{x}</bdi>))}</div>
      </fieldset>
      <div className="itr-field">
        <label htmlFor={`${id}message`}>
          {w('message')}
          {f.kind !== 'question' && <span> ({w('optional')})</span>}
        </label>
        <textarea
          id={`${id}message`}
          name="message"
          rows={3}
          dir="auto"
          maxLength={2000}
          placeholder={w('messageHelp')}
          value={f.message}
          onChange={set('message')}
          aria-invalid={bad.message || undefined}
        />
        {bad.message && <span className="itr-bad">{w('needMessage')}</span>}
      </div>
      {/* People never see this field. Only a robot fills it in, so the server can ignore the request. */}
      <input
        className="itr-hide"
        type="text"
        name="website"
        tabIndex={-1}
        autoComplete="off"
        aria-hidden="true"
        value={f.website}
        onChange={set('website')}
      />
      <label className="itr-agree">
        <input type="checkbox" name="agree" checked={f.agree} onChange={set('agree')} aria-invalid={bad.agree || undefined} />
        <span>
          {w('agree')}
          {bad.agree && <span className="itr-bad">{w('needAgree')}</span>}
        </span>
      </label>
      {state && state !== 'sending' && (
        <p role="alert" className="itr-error">
          {w(state)}
        </p>
      )}
      <button type="submit" className="itr-send" disabled={state === 'sending'} aria-busy={state === 'sending'}>
        {w(state === 'sending' ? 'sending' : 'send')}
      </button>
    </form>
  );
}
