import { useSearchParams } from 'react-router-dom';
import { usePrefs } from '../app/prefs.jsx';
import InterestForm from '../interest/InterestForm.jsx';
import { FORM } from '../interest/words.js';
import { TXT } from '../landing/copy.js';
import { PLAN_KEYS } from '../interest/plans.js';
import { H1 } from '../ui/index.jsx';
import { PublicBar } from './PublicFrame.jsx';

// The interest form on its own page, for a link in an email or a social post: /contact?for=demo or /contact?for=plan&plan=team
export default function Contact() {
  const { lang } = usePrefs();
  const [params] = useSearchParams();
  const at = lang === 'ar' ? 0 : 1;
  const kind = FORM.kinds.some(([k]) => k === params.get('for')) ? params.get('for') : 'demo';
  const plan = PLAN_KEYS.includes(params.get('plan')) ? params.get('plan') : '';
  return (
    <div className="aurora min-h-dvh p-6 sm:p-10">
      <main className="mx-auto flex max-w-[760px] flex-col gap-6">
        <PublicBar />
        <div>
          <H1>{FORM.title[at]}</H1>
          <p className="text-muted">{FORM.text[at]}</p>
        </div>
        <InterestForm
          key={lang}
          lang={lang}
          plans={TXT[lang].plans.map(([name], i) => [PLAN_KEYS[i], name])}
          wanted={(START[`${kind}${plan}`] ??= { kind, plan })}
          source="contact"
        />
      </main>
    </div>
  );
}
const START = {};
