import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { usePrefs } from './prefs.jsx';
import { Icon } from '../ui/index.jsx';

const Toasts = createContext(null);
export const useToast = () => useContext(Toasts);

export function ToastProvider({ children }) {
  const { t } = usePrefs();
  const [items, setItems] = useState([]);
  const next = useRef(0);
  const box = useRef(null);
  const show = useCallback((text, bad) => {
    const id = ++next.current;
    setItems((x) => [...x.slice(-2), { id, text, bad }]);
    // Shown again on top, so it is also visible over an open dialog.
    box.current?.hidePopover?.();
    box.current?.showPopover?.();
    setTimeout(() => setItems((x) => x.filter((y) => y.id !== id)), bad ? 8000 : 4000);
  }, []);
  const value = useMemo(
    () => ({
      done: (text) => show(text),
      fail: (error) =>
        show(error?.status === 403 ? t('noAccess') : error?.status === 0 ? t('offline') : error?.message || t('somethingWrong'), true),
    }),
    [show, t],
  );
  return (
    <Toasts value={value}>
      {children}
      <div
        ref={box}
        popover="manual"
        role="status"
        className="pointer-events-none fixed inset-x-0 top-auto bottom-20 m-0 flex w-full flex-col items-center gap-2 border-0 bg-transparent p-4 md:bottom-4"
      >
        {items.map((x) => (
          <p
            key={x.id}
            className={`flex max-w-[480px] items-center gap-3 rounded-md px-4 py-3 shadow-overlay ${x.bad ? 'bg-danger-bg text-danger' : 'bg-night text-white dark:bg-raised'}`}
          >
            <Icon name={x.bad ? 'warn' : 'check'} accent="currentColor" />
            {x.text}
          </p>
        ))}
      </div>
    </Toasts>
  );
}

// Runs a change: shows it is busy, says when it worked, and says why when it did not.
// Returns true when it worked.
export function useAction() {
  const toast = useToast();
  const [busy, setBusy] = useState('');
  const run = useCallback(
    async (work, done, name = 'on') => {
      setBusy(name);
      try {
        await work();
        if (done) toast.done(done);
        return true;
      } catch (error) {
        toast.fail(error);
        return false;
      } finally {
        setBusy('');
      }
    },
    [toast],
  );
  return [run, busy];
}
