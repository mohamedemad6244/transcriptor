import { useState } from 'react';
import { api } from '../../api/index.js';
import { useLoad } from '../../app/hooks.js';
import { useSession } from '../../app/session.jsx';
import { usePrefs } from '../../app/prefs.jsx';
import { useAction } from '../../app/toast.jsx';
import { Button, Card, H2, Icon, Input, Load } from '../../ui/index.jsx';

export default function Glossary() {
  const { t, count } = usePrefs();
  const { can } = useSession();
  const [run, busy] = useAction();
  const load = useLoad(api.glossary);
  const [term, setTerm] = useState('');
  const save = (terms) =>
    run(
      async () => {
        await api.saveGlossary(terms);
        load.setData(terms);
      },
      t('saved'),
      'remove',
    );
  return (
    <Card className="flex flex-col gap-4">
      <div>
        <H2>{t('glossary')}</H2>
        <p className="text-muted">{t('glossaryText')}</p>
      </div>
      <form
        className="flex items-end gap-2"
        onSubmit={async (e) => {
          e.preventDefault();
          const x = term.trim();
          if (!x) return;
          if (load.data?.includes(x)) return setTerm('');
          if (
            await run(async () => {
              await api.addTerm(x);
              load.setData((all) => [...(all ?? []), x]);
            }, t('termAdded'))
          )
            setTerm('');
        }}
      >
        <Input label={t('term')} value={term} onChange={(e) => setTerm(e.target.value)} dir="auto" className="flex-1" />
        <Button type="submit" kind="main" busy={busy === 'on'} disabled={!term.trim()}>
          {t('add')}
        </Button>
      </form>
      <Load load={load} rows={1} isEmpty={(x) => !x.length} empty={<p className="text-muted">{t('noTerms')}</p>}>
        {(x) => (
          <>
            <span className="text-sm text-muted">{count('term', x.length)}</span>
            <ul className="flex flex-wrap gap-2">
              {x.map((w) => (
                <li key={w} className="inline-flex items-center min-h-11 rounded-md bg-selected px-3 font-semibold">
                  <bdi>{w}</bdi>
                  {can('glossary') && (
                    <button
                      type="button"
                      aria-label={t('removeTerm', { name: w })}
                      disabled={!!busy}
                      onClick={() => save(x.filter((y) => y !== w))}
                      className="-me-3 inline-flex size-11 cursor-pointer items-center justify-center rounded-md text-muted hover:text-danger"
                    >
                      <Icon name="close" size={16} />
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </>
        )}
      </Load>
    </Card>
  );
}
