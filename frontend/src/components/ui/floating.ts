import React, { useEffect, useLayoutEffect, useState } from 'react';

/**
 * Position for a dropdown panel rendered in a portal (document.body), so modals and
 * scrolling containers cannot clip it. Opens below the trigger, or above it when the
 * space below is short. Closes on outside click, Escape is handled by the caller.
 */
export function useFloating(
  open: boolean,
  trigger: React.RefObject<HTMLElement | null>,
  panel: React.RefObject<HTMLElement | null>,
  onClose: () => void,
  minWidth = 0,
  panelHeight = 300,
): React.CSSProperties {
  const [style, setStyle] = useState<React.CSSProperties>({ position: 'fixed', visibility: 'hidden' });

  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const r = trigger.current?.getBoundingClientRect();
      if (!r) return;
      const width = Math.max(r.width, minWidth);
      const left = Math.min(Math.max(8, document.dir === 'rtl' ? r.right - width : r.left), window.innerWidth - width - 8);
      const below = window.innerHeight - r.bottom;
      const up = below < panelHeight && r.top > below;
      setStyle({
        position: 'fixed', left, width, zIndex: 1000,
        ...(up ? { bottom: window.innerHeight - r.top + 6 } : { top: r.bottom + 6 }),
        maxHeight: Math.max(160, (up ? r.top : below) - 16),
      });
    };
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [open, minWidth, panelHeight]);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      const target = e.target as Node;
      if (!trigger.current?.contains(target) && !panel.current?.contains(target)) onClose();
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  return style;
}
