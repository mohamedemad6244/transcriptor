import { useEffect, useState } from 'react';
import FeatherCanvas from '../feathers/FeatherCanvas.jsx';
import { FEATHER } from '../feathers/feathers.js';
import { DEMO, PRICE, TXT } from './copy.js';
import InterestForm from '../interest/InterestForm.jsx';
import { PLAN_KEYS } from '../interest/plans.js';
import { FORM } from '../interest/words.js';
import { LOGO, lessMotion } from './shared.js';

// Splits a sentence into words that appear one by one. *stars* mark the highlighted words, _ keeps words together.
const words = (x) => {
  return x.split(' ').flatMap((w, i) => {
    const k = /\*/.test(w);
    const end = w.replace(/^\*/, '').split('*');
    const d = i * 0.11 + 's';
    return [
      { w: (end[0] + (end[1] || '')).replace(/_/g, '\u00a0'), k: k ? 'k' : '', d },
      { w: ' ', k: 's', d },
    ];
  });
};

export default function LandingPage({ lang, theme, still, links, onLang, onTheme, onStill, onStart }) {
  const [line, setLine] = useState(0);
  const [wing, setWing] = useState(0);
  const [ask, setAsk] = useState(0);
  const [playing, setPlaying] = useState(false);
  const t = TXT[lang];
  const at = lang === 'ar' ? 0 : 1;
  const [wanted, setWanted] = useState(null);
  // Opens the form with the right choice already made.
  const askFor = (kind, plan = '') => {
    setWanted({ kind, plan });
    document.getElementById('dw-talk').scrollIntoView({ behavior: still || lessMotion() ? 'auto' : 'smooth' });
  };

  // The spoken sentence and the active feather move on by themselves.
  useEffect(() => {
    const timer = setInterval(() => {
      if (still || lessMotion()) return;
      setLine((n) => (n + 1) % 3);
      setWing((n) => (n + 1) % 3);
    }, 5200);
    return () => clearInterval(timer);
  }, [still]);

  const name = {
    otherLang: lang === 'ar' ? 'en' : 'ar',
    logo: LOGO[lang + theme],
    themeLabel: theme === 'dark' ? t.toLight : t.toDark,
    motionLabel: still ? t.go : t.pause,
  };
  const { otherLang, logo, themeLabel, motionLabel } = name;
  const flipLang = onLang,
    flipTheme = onTheme,
    flipMotion = onStill,
    goAccount = onStart;
  const togglePlay = () => setPlaying(!playing);
  const ctaFeather = theme === 'dark' ? '#0C2E33' : '#F2B84B';
  const says = DEMO[lang].map((d, i) => ({
    who: d.who,
    at: d.at,
    words: words(d.say),
    on: i === line,
    cls: 'say' + (i === line ? ' on' : ''),
    pick: () => setLine(i),
  }));
  const outs = DEMO[lang].map((d, i) => ({
    kind: d.kind,
    title: d.title,
    chips: d.chips.map((c) => ({ t: c[0], k: 'chip ' + c[1] })),
    cls: 'out' + (i <= line ? ' has' : '') + (i === line ? ' on' : ''),
  }));
  const wings = t.wing.map((w, i) => ({
    h: w[0],
    p: w[1],
    on: i === wing,
    cls: 'tri' + (i === wing ? ' on' : ''),
    pick: () => setWing(i),
  }));
  const draft = t.draft.map((d, i) => ({ k: d[0], v: d[1], d: i * 0.7 + 's' }));
  const wordsA = [...t.wa, ...t.wa].map((w, i) => ({ t: w, c: 'wd' + (i % 6 === 0 ? ' k' : '') }));
  const wordsB = [...t.wb, ...t.wb].map((w, i) => ({ t: w, c: 'wd' + (i % 6 === 3 ? ' k' : '') }));
  const wordsC = [...t.wc, ...t.wc].map((w, i) => ({ t: w, c: 'wd' + (i % 6 === 4 ? ' k' : '') }));
  const spk = t.spk.map((k, i) => ({ a: k[0], z: k[1], d: i * 0.15 + 's', w: ['92%', '64%', '78%'][i] }));
  const deps = t.deps.map((x, i) => ({ t: x, d: 1.4 + i * 0.3 + 's' }));
  const asks = t.asks.map((q, i) => ({
    q: q[0],
    on: i === ask,
    cls: 'qb' + (i === ask ? ' on' : ''),
    pick: () => {
      setAsk(i);
      setPlaying(false);
    },
  }));
  const cur = { q: t.asks[ask][0], words: words(t.asks[ask][1]), who: t.asks[ask][2], at: t.asks[ask][3], text: t.asks[ask][4] };
  const plans = t.plans.map((p, i) => ({
    n: p[0],
    p: p[1],
    inc: p[2],
    price: PRICE[lang][i] || t.soon,
    cls: 'plan' + (i === 1 ? ' mid' : ''),
    two: i > 0,
    three: i > 1,
    f: i === 1 ? '#A8C4C0' : 'var(--f1)',
  }));
  const playIcon = playing ? 'M3 2H7V14H3ZM9 2H13V14H9Z' : 'M3 1L15 8L3 15Z';
  const barCls = 'bars' + (playing ? ' go' : '');
  const playLabel = playing ? t.stop : t.play;

  return (
    <div>
      <a className="skip" href="#dw-main">
        {t.skip}
      </a>
      <section className="hero">
        <FeatherCanvas scene="hero" lang={lang} theme={theme} still={still} label={t.canvas} />
        <div className="wrap" style={{ width: '100%' }}>
          <header>
            <a className="logo" href="#dw-main" aria-label={t.name} style={{ display: 'flex' }}>
              <img src={logo} alt={t.name} style={{ height: '60px', width: 'auto', display: 'block' }} />
            </a>
            <nav aria-label={t.menu}>
              <a className="ghost" href="#dw-how">
                {t.nav1}
              </a>
              <a className="ghost" href="#dw-more">
                {t.navM}
              </a>
              <a className="ghost" href="#dw-price">
                {t.navP}
              </a>
              <a className="ghost" href="#dw-faq">
                {t.nav3}
              </a>
              <a className="ghost" href="#dw-talk">
                {t.navT}
              </a>
            </nav>
            <button type="button" className="ghost" onClick={flipLang} lang={otherLang}>
              {t.other}
            </button>
            <button type="button" className="ghost" onClick={flipTheme} aria-label={themeLabel}>
              <svg aria-hidden="true" width="24" height="24" viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="3.6">
                <circle cx="24" cy="24" r="17" />
                <path d="M24 7A17 17 0 0 1 24 41Z" fill="var(--accent)" stroke="none" />
              </svg>
            </button>
            <a className="ghost" href={links.signIn}>
              {t.signin}
            </a>
            <button type="button" className="btn main sm hide" onClick={goAccount}>
              {t.cta}
            </button>
          </header>
        </div>
        <div className="wrap" style={{ width: '100%', flex: '1', display: 'flex' }}>
          <div className="copy" id="dw-main">
            <h1>
              <span className="in">{t.h1a}</span>
              <span className="in" style={{ animationDelay: '.18s' }}>
                {t.h1b}{' '}
                <span className="under">
                  {t.h1c}
                  <svg aria-hidden="true" viewBox="0 0 400 30" preserveAspectRatio="none">
                    <path d="M396 9C300 24 120 27 4 14" />
                  </svg>
                </span>
              </span>
            </h1>
            <p className="lead in" style={{ animationDelay: '.36s' }}>
              {t.sub}
            </p>
            <div className="row in" style={{ animationDelay: '.5s', width: '100%' }}>
              <button type="button" className="btn main" onClick={goAccount}>
                {t.cta}
                <svg className="fe" aria-hidden="true" width="26" height="14" viewBox="-52 -20 104 40">
                  <path d={FEATHER} fill="var(--accentOn, #F2B84B)" style={{ fill: ctaFeather }} />
                </svg>
              </button>
              <button type="button" className="btn" onClick={() => askFor('demo')}>
                {FORM.book[at]}
              </button>
            </div>
            <p className="note in" style={{ animationDelay: '.62s' }}>
              {t.langs}
            </p>
          </div>
        </div>
        <button type="button" className="ghost hint" onClick={flipMotion} aria-pressed={still}>
          {motionLabel}
        </button>
      </section>
      <section className="night sec" id="dw-how">
        <div className="wrap">
          <h2 className="h2 rise">{t.demoH}</h2>
          <p className="lead rise" style={{ marginTop: '16px' }}>
            {t.demoP}
          </p>
          <div className="demo">
            <div>
              {says.map((s, i1) => (
                <button key={i1} type="button" className={s.cls} onClick={s.pick} aria-pressed={s.on}>
                  <b>
                    <span>{s.who}</span>
                    <span dir="ltr">{s.at}</span>
                  </b>
                  <span className="big">
                    {s.words.map((w, i2) => (
                      <i key={i2} className={w.k} style={{ animationDelay: w.d }}>
                        {w.w}
                      </i>
                    ))}
                  </span>
                </button>
              ))}
            </div>
            <div className="outs" aria-live="off">
              {outs.map((o, i3) => (
                <div key={i3} className={o.cls}>
                  <small>
                    <svg aria-hidden="true" width="26" height="12" viewBox="-52 -20 104 40">
                      <path d={FEATHER} fill="#F2B84B" />
                    </svg>
                    {o.kind}
                  </small>
                  <strong>{o.title}</strong>
                  <div className="chips">
                    {o.chips.map((c, i4) => (
                      <span key={i4} className={c.k}>
                        {c.t}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
      <section className="sec">
        <div className="wrap">
          <h2 className="h2 rise">{t.wingH}</h2>
          <p className="lead rise" style={{ marginTop: '12px' }}>
            {t.wingP}
          </p>
          <div className="trio">
            <button
              type="button"
              className={wings[0].cls}
              onClick={wings[0].pick}
              onMouseEnter={wings[0].pick}
              onFocus={wings[0].pick}
              aria-pressed={wings[0].on}
            >
              <span className="plume" aria-hidden="true">
                <span className="land a" style={{ display: 'block', height: '100%' }}>
                  <svg viewBox="-52 -20 104 40">
                    <g>
                      <path d={FEATHER} style={{ fill: 'var(--f1)' }} />
                    </g>
                  </svg>
                </span>
              </span>
              <h3>{wings[0].h}</h3>
              <p>{wings[0].p}</p>
              <span className="slip">
                <span className="ln">
                  <b>{t.s0a}</b>
                  <span>{t.s0b}</span>
                </span>
                <span className="ln">
                  <b>{t.s0c}</b>
                  <span>{t.s0d}</span>
                </span>
              </span>
            </button>
            <button
              type="button"
              className={wings[1].cls}
              onClick={wings[1].pick}
              onMouseEnter={wings[1].pick}
              onFocus={wings[1].pick}
              aria-pressed={wings[1].on}
            >
              <span className="plume" aria-hidden="true">
                <span className="land b" style={{ display: 'block', height: '100%' }}>
                  <svg viewBox="-52 -20 104 40">
                    <g>
                      <path d={FEATHER} style={{ fill: 'var(--f3)' }} />
                    </g>
                  </svg>
                </span>
              </span>
              <h3>{wings[1].h}</h3>
              <p>{wings[1].p}</p>
              <span className="slip">
                <span className="ln">
                  <span className="tg">{t.s1a}</span>
                  <span>{t.s1b}</span>
                </span>
                <span className="ln">
                  <span className="tg w">{t.s1c}</span>
                  <span>{t.s1d}</span>
                </span>
              </span>
            </button>
            <button
              type="button"
              className={wings[2].cls}
              onClick={wings[2].pick}
              onMouseEnter={wings[2].pick}
              onFocus={wings[2].pick}
              aria-pressed={wings[2].on}
            >
              <span className="plume" aria-hidden="true">
                <span className="land c" style={{ display: 'block', height: '100%' }}>
                  <svg viewBox="-52 -20 104 40">
                    <g>
                      <path d={FEATHER} style={{ fill: 'var(--accent)' }} />
                    </g>
                  </svg>
                </span>
              </span>
              <h3>{wings[2].h}</h3>
              <p>{wings[2].p}</p>
              <span className="slip">
                <span className="ln">
                  <span className="tg o">{t.s2a}</span>
                  <span>{t.s2b}</span>
                  <b>{t.s2c}</b>
                </span>
                <span className="ln">
                  <span className="tg w">{t.s2d}</span>
                  <span>{t.s2e}</span>
                </span>
              </span>
            </button>
          </div>
        </div>
      </section>
      <section className="sec" id="dw-more" style={{ paddingTop: '0' }}>
        <div className="wrap">
          <h2 className="h2 rise">{t.moreH}</h2>
          <p className="lead rise" style={{ marginTop: '12px' }}>
            {t.moreP}
          </p>
          <div className="bento">
            <article className="cell c7 deep rise">
              <h3>{t.f1h}</h3>
              <p>{t.f1p}</p>
              <div className="pic">
                <div className="draft">
                  {draft.map((d, i5) => (
                    <div key={i5} className="dr" style={{ animationDelay: d.d }}>
                      <b>{d.k}</b>
                      <span>{d.v}</span>
                    </div>
                  ))}
                </div>
              </div>
            </article>
            <article className="cell c5 rise">
              <h3>{t.f2h}</h3>
              <p>{t.f2p}</p>
              <div className="pic">
                <div className="mq" aria-hidden="true">
                  <div className="mqr">
                    {wordsA.map((w, i6) => (
                      <span key={i6} className={w.c}>
                        {w.t}
                      </span>
                    ))}
                  </div>
                  <div className="mqr bk">
                    {wordsB.map((w, i7) => (
                      <span key={i7} className={w.c}>
                        {w.t}
                      </span>
                    ))}
                  </div>
                  <div className="mqr sl">
                    {wordsC.map((w, i8) => (
                      <span key={i8} className={w.c}>
                        {w.t}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </article>
            <article className="cell rise">
              <h3>{t.f3h}</h3>
              <p>{t.f3p}</p>
              <div className="pic" aria-hidden="true">
                {spk.map((k, i9) => (
                  <div key={i9} className="sp">
                    <span className="sw">
                      <span className="a" style={{ animationDelay: k.d }}>
                        {k.a}
                      </span>
                      <span className="z" style={{ animationDelay: k.d }}>
                        {k.z}
                      </span>
                    </span>
                    <span className="bar" style={{ width: k.w }}></span>
                  </div>
                ))}
              </div>
            </article>
            <article className="cell rise">
              <h3>{t.f4h}</h3>
              <p>{t.f4p}</p>
              <div className="pic" aria-hidden="true">
                <div className="lk">
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                    <path d="M10 14L14 10M8.5 11L6 13.5A3.6 3.6 0 0 0 11 18.6L13.5 16M10.5 8L13 5.5A3.6 3.6 0 0 1 18.1 10.6L15.5 13" />
                  </svg>
                  {t.f4a}
                </div>
                <div className="tm">
                  <i></i>
                </div>
                <p className="note" style={{ marginTop: '8px' }}>
                  {t.f4b}
                </p>
              </div>
            </article>
            <article className="cell rise">
              <h3>{t.f5h}</h3>
              <p>{t.f5p}</p>
              <div className="pic" aria-hidden="true">
                <div className="fl">
                  <b>{t.f5a}</b>
                  <b>Markdown</b>
                  <b>Word</b>
                </div>
              </div>
            </article>
            <article className="cell c5 rise">
              <h3>{t.f6h}</h3>
              <p>{t.f6p}</p>
              <div className="pic" aria-hidden="true">
                <div className="wk">
                  <div>
                    {t.f6a}
                    <span className="wt">{t.wk1}</span>
                    <i></i>
                    <i style={{ width: '70%', animationDelay: '.2s' }}></i>
                    <i style={{ width: '45%', animationDelay: '.4s' }}></i>
                  </div>
                  <div>
                    {t.f6b}
                    <span className="wt">{t.wk2}</span>
                    <i style={{ width: '85%', animationDelay: '.3s' }}></i>
                    <i style={{ width: '60%', animationDelay: '.5s' }}></i>
                  </div>
                  <div>
                    {t.f6c}
                    <span className="wt">{t.wk3}</span>
                    <i style={{ width: '90%', animationDelay: '.5s' }}></i>
                    <i style={{ width: '65%', animationDelay: '.7s' }}></i>
                    <i style={{ width: '80%', animationDelay: '.9s' }}></i>
                  </div>
                </div>
              </div>
            </article>
            <article className="cell c7 rise">
              <h3>{t.f7h}</h3>
              <p>{t.f7p}</p>
              <div className="pic" aria-hidden="true">
                <div className="rl">
                  <span></span>
                  <span className="hd">{t.r1}</span>
                  <span className="hd">{t.r2}</span>
                  <span className="hd">{t.r3}</span>
                  <span className="ro">{t.ra}</span>
                  <span className="tc">
                    <span className="tog y"></span>
                  </span>
                  <span className="tc">
                    <span className="tog y"></span>
                  </span>
                  <span className="tc">
                    <span className="tog y"></span>
                  </span>
                  <span className="ro">{t.rb}</span>
                  <span className="tc">
                    <span className="tog y"></span>
                  </span>
                  <span className="tc">
                    <span className="tog f"></span>
                  </span>
                  <span className="tc">
                    <span className="tog"></span>
                  </span>
                </div>
              </div>
            </article>
            <article className="cell c12 rise">
              <div className="auto">
                <div style={{ display: 'grid', gap: '8px' }}>
                  <h3>{t.f8h}</h3>
                  <p>{t.f8p}</p>
                </div>
                <div className="fly" aria-hidden="true">
                  <svg viewBox="0 0 640 150">
                    <g fill="none" stroke="var(--strong)" strokeWidth="1.5" strokeDasharray="3 8">
                      <path d="M40 22C230 22 330 75 560 75" />
                      <path d="M40 75H560" />
                      <path d="M40 128C230 128 330 75 560 75" />
                    </g>
                    <g fill="var(--bg)" stroke="var(--strong)" strokeWidth="1.5">
                      <rect x="4" y="4" width="36" height="36" rx="8" />
                      <rect x="4" y="57" width="36" height="36" rx="8" />
                      <rect x="4" y="110" width="36" height="36" rx="8" />
                    </g>
                    <g fill="var(--text)">
                      <path d="M18 15L28 22L18 29Z" />
                      <path d="M18 68L28 75L18 82Z" />
                      <path d="M18 121L28 128L18 135Z" />
                    </g>
                    <circle cx="592" cy="75" r="42" fill="var(--action)" />
                    <g transform="translate(592 75) rotate(-14) scale(.6)">
                      <path d={FEATHER} style={{ fill: 'var(--core)' }} className="core" />
                    </g>
                    <g className="mv" style={{ offsetPath: "path(\'M40 22C230 22 330 75 560 75\')" }}>
                      <path d={FEATHER} transform="scale(.42)" style={{ fill: 'var(--f1)' }} />
                    </g>
                    <g className="mv b" style={{ offsetPath: "path(\'M40 75H560\')" }}>
                      <path d={FEATHER} transform="scale(.42)" style={{ fill: 'var(--accent)' }} />
                    </g>
                    <g className="mv c" style={{ offsetPath: "path(\'M40 128C230 128 330 75 560 75\')" }}>
                      <path d={FEATHER} transform="scale(.42)" style={{ fill: 'var(--f3)' }} />
                    </g>
                  </svg>
                </div>
              </div>
            </article>
          </div>
        </div>
      </section>
      <section className="night sec" id="dw-ask">
        <div className="wrap ask">
          <div>
            <h2 className="h2 rise">{t.askH}</h2>
            <p className="lead rise" style={{ marginTop: '12px' }}>
              {t.askP}
            </p>
            <div className="qs">
              {asks.map((q, i10) => (
                <button key={i10} type="button" className={q.cls} onClick={q.pick} aria-pressed={q.on}>
                  <svg aria-hidden="true" width="30" height="13" viewBox="-52 -20 104 40">
                    <path d={FEATHER} fill="#F2B84B" />
                  </svg>
                  <span>{q.q}</span>
                </button>
              ))}
            </div>
          </div>
          <figure className="talk rise">
            <p className="q">{cur.q}</p>
            <p className="ans" aria-live="polite">
              {cur.words.map((w, i11) => (
                <i key={`${ask}-${i11}`} className={w.k} style={{ animationDelay: w.d }}>
                  {w.w}
                </i>
              ))}
            </p>
            <div className="src">
              <button type="button" className="play" onClick={togglePlay} aria-label={playLabel} aria-pressed={playing}>
                <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
                  <path d={playIcon} />
                </svg>
              </button>
              <span>
                <b style={{ fontWeight: '600' }}>{cur.who}</b> <span className="note">{cur.at}</span>
                <br />
                {cur.text}
              </span>
              <div className={barCls}>
                <span></span>
              </div>
            </div>
            <figcaption className="note">{t.sample}</figcaption>
          </figure>
        </div>
      </section>
      <section className="sec" id="dw-start">
        <div className="wrap">
          <h2 className="h2 rise">{t.startH}</h2>
          <div className="way" aria-hidden="true">
            <svg viewBox="0 0 1200 120" preserveAspectRatio="none">
              <path
                d="M60 100C200 -10 420 -10 600 70C780 150 980 110 1140 24"
                fill="none"
                stroke="var(--strong)"
                strokeWidth="1.5"
                strokeDasharray="3 9"
              />
              <g className="mv" style={{ offsetPath: "path(\'M60 100C200 -10 420 -10 600 70C780 150 980 110 1140 24\')" }}>
                <path d={FEATHER} transform="scale(.8)" style={{ fill: 'var(--accent)' }} />
              </g>
            </svg>
          </div>
          <ol className="steps">
            <li className="step rise">
              <span className="num" aria-hidden="true">
                1
              </span>
              <h3>{t.steps[0].h}</h3>
              <p>{t.steps[0].p}</p>
              <div className="shot" aria-hidden="true">
                <div className="fi">
                  <i>{t.g1}</i>
                </div>
                <div className="fi" dir="ltr">
                  <i style={{ animationDelay: '.8s' }}>name@company.com</i>
                </div>
                <div className="fb">{t.accGo}</div>
              </div>
            </li>
            <li className="step rise">
              <span className="num" aria-hidden="true">
                2
              </span>
              <h3>{t.steps[1].h}</h3>
              <p>{t.steps[1].p}</p>
              <div className="shot" aria-hidden="true">
                <div className="fi">
                  <i>{t.g2}</i>
                </div>
                <div className="chips">
                  {deps.map((d, i12) => (
                    <span key={i12} className="tg pop" style={{ animationDelay: d.d }}>
                      {d.t}
                    </span>
                  ))}
                </div>
              </div>
            </li>
            <li className="step rise">
              <span className="num" aria-hidden="true">
                3
              </span>
              <h3>{t.steps[2].h}</h3>
              <p>{t.steps[2].p}</p>
              <div className="shot" aria-hidden="true">
                <b style={{ fontWeight: '600', fontSize: '16px' }}>{t.g3}</b>
                <div className="up">
                  <i></i>
                </div>
                <span className="tg o pop" style={{ animationDelay: '4.6s' }}>
                  {t.g4}
                </span>
              </div>
            </li>
          </ol>
        </div>
      </section>
      <section className="sec" id="dw-price" style={{ paddingTop: '0' }}>
        <div className="wrap">
          <h2 className="h2 rise">{t.priceH}</h2>
          <p className="lead rise" style={{ marginTop: '12px' }}>
            {t.priceP}
          </p>
          <div className="plans">
            {plans.map((p, i13) => (
              <article key={i13} className={p.cls}>
                <div className="fs" aria-hidden="true">
                  {p.three && (
                    <svg className="p2" viewBox="-52 -20 104 40">
                      <path d={FEATHER} style={{ fill: 'var(--f3)' }} />
                    </svg>
                  )}
                  {p.two && (
                    <svg className="p1" viewBox="-52 -20 104 40">
                      <path d={FEATHER} style={{ fill: p.f }} />
                    </svg>
                  )}
                  <svg className="p0" viewBox="-52 -20 104 40">
                    <path d={FEATHER} style={{ fill: 'var(--accent)' }} />
                  </svg>
                </div>
                <h3>{p.n}</h3>
                <p className="note" style={{ fontSize: '17px', lineHeight: '28px', minHeight: '56px' }}>
                  {p.p}
                </p>
                <div className="price">{p.price}</div>
                <ul className="inc">
                  {p.inc.map((i, i14) => (
                    <li key={i14}>
                      <svg
                        className="ck"
                        aria-hidden="true"
                        width="20"
                        height="20"
                        viewBox="0 0 20 20"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.4"
                      >
                        <path d="M3 10.5L8 15.5L17 5" />
                      </svg>
                      <span>{i}</span>
                    </li>
                  ))}
                </ul>
                <button type="button" className="btn" onClick={goAccount}>
                  {t.cta}
                </button>
                <button type="button" className="ghost planask" onClick={() => askFor('plan', PLAN_KEYS[i13])}>
                  {FORM.planAsk[at]}
                </button>
              </article>
            ))}
          </div>
        </div>
      </section>
      <section className="sec" id="dw-faq" style={{ paddingTop: '0' }}>
        <div className="wrap faq">
          <div>
            <h2 className="h2">{t.faqH}</h2>
            <svg className="lone" aria-hidden="true" viewBox="-52 -20 104 40">
              <g>
                <path d={FEATHER} style={{ fill: 'var(--accent)' }} />
              </g>
            </svg>
          </div>
          <div>
            {t.faq.map((f, i15) => (
              <details key={i15}>
                <summary>
                  {f.q}
                  <svg aria-hidden="true" width="24" height="24" viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="4">
                    <path d="M12 18L24 30L36 18" />
                  </svg>
                </summary>
                <p>{f.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>
      <section className="sec" id="dw-talk" style={{ paddingTop: '0' }}>
        <div className="wrap talk-in">
          <div>
            <h2 className="h2 rise">{FORM.title[at]}</h2>
            <p className="lead rise" style={{ marginTop: '12px' }}>
              {FORM.text[at]}
            </p>
            <div className="talk-fe" aria-hidden="true">
              {[0, 1, 2, 3, 4].map((i) => (
                <svg key={i} viewBox="-52 -20 104 40" style={{ '--i': i }}>
                  <path d={FEATHER} style={{ fill: ['var(--f1)', '#1fa592', 'var(--accent)', 'var(--f3)', 'var(--f1)'][i] }} />
                </svg>
              ))}
            </div>
          </div>
          <InterestForm lang={lang} plans={t.plans.map((p, i) => [PLAN_KEYS[i], p[0]])} wanted={wanted} source="landing" />
        </div>
      </section>
      <section className="last">
        <FeatherCanvas scene="last" lang={lang} theme={theme} still={still} />
        <div className="wrap">
          <h2 className="h2">{t.lastH}</h2>
          <button type="button" className="btn" onClick={goAccount}>
            {t.cta}
          </button>
        </div>
      </section>
      <footer>
        <div className="wrap">
          <img src={logo} alt={t.name} style={{ height: '44px', width: 'auto' }} />
          <span className="note" style={{ marginInlineEnd: 'auto' }}>
            {t.slogan}
          </span>
          <button type="button" className="ghost" onClick={flipLang} lang={otherLang}>
            {t.other}
          </button>
          <button type="button" className="ghost" onClick={flipTheme}>
            {themeLabel}
          </button>
        </div>
      </footer>
    </div>
  );
}
