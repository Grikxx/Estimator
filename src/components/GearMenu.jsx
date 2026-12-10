// v1.10.88 - the gear at the top right of every screen (maintainer: "instead
// of so many buttons here give a settings drop down and show lock and new
// invoice only"). The bar keeps Search, Lock, the screen's main button and
// the bell; everything else is in here:
//   - the screen's own extra buttons (PageHeader's `secondary`, drawn into
//     `slotRef` through a portal),
//   - the app's buttons (`children`: help, phone, offline mode, dark mode),
//   - the Accessibility switches (utils/appLook.js A11Y), which stay open so
//     several can be ticked.
import { useEffect, useRef, useState } from 'react';
import { Settings, Check } from 'lucide-react';
import { A11Y, A11Y_EVENT, getA11y, setA11y } from '../utils/appLook';

const readA11y = () => Object.fromEntries(A11Y.map((a) => [a.id, getA11y(a.id)]));

export default function GearMenu({ slotRef, children }) {
  const [open, setOpen] = useState(false);
  const [a11y, setA11yState] = useState(readA11y);
  const box = useRef(null);
  const btn = useRef(null);

  useEffect(() => {
    const sync = () => setA11yState(readA11y());
    window.addEventListener(A11Y_EVENT, sync);
    return () => window.removeEventListener(A11Y_EVENT, sync);
  }, []);

  useEffect(() => {
    if (!open) return undefined;
    // Focus the first menu item when opened so keyboard users can act immediately
    const panel = box.current?.querySelector('.gear-panel');
    const firstItem = panel?.querySelector('button:not(:disabled), a[href]');
    requestAnimationFrame(() => firstItem?.focus({ preventScroll: true }));

    const close = (e) => {
      if (e.type === 'keydown' && e.key !== 'Escape') return;
      if (e.type === 'mousedown' && box.current?.contains(e.target)) return;
      setOpen(false);
      if (e.type === 'keydown') btn.current?.focus();
    };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', close);
    };
  }, [open]);

  const onPanelKeyDown = (e) => {
    const panel = box.current?.querySelector('.gear-panel');
    if (!panel) return;
    const items = Array.from(panel.querySelectorAll('button:not(:disabled), a[href]')).filter((el) => el.offsetParent !== null);
    if (!items.length) return;
    const idx = items.indexOf(document.activeElement);
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      items[(idx + 1) % items.length]?.focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      items[(idx - 1 + items.length) % items.length]?.focus();
    } else if (e.key === 'Home') {
      e.preventDefault();
      items[0]?.focus();
    } else if (e.key === 'End') {
      e.preventDefault();
      items[items.length - 1]?.focus();
    } else if (e.key === 'Tab') {
      setOpen(false);
    }
  };

  // A click on any button in the menu closes it, except the Accessibility switches.
  const onPanelClick = (e) => {
    const hit = e.target.closest('button, a');
    if (hit && !hit.closest('.gear-a11y')) setOpen(false);
  };

  return (
    <div className="gear-menu" ref={box}>
      <button ref={btn} type="button" className="topbar-btn gear-btn" onClick={() => setOpen((o) => !o)}
        title="More: this screen's other buttons, help, phone, offline mode, dark mode and accessibility"
        aria-label="More options" aria-haspopup="true" aria-expanded={open}>
        <Settings size={18} />
      </button>
      <div className={`gear-panel${open ? ' is-open' : ''}`} onClick={onPanelClick} onKeyDown={onPanelKeyDown}>
        <div className="gear-page" ref={slotRef} />
        <div className="gear-app">{children}</div>
        <div className="gear-a11y" role="group" aria-labelledby="gear-a11y-head">
          <div className="gear-head" id="gear-a11y-head">Accessibility</div>
          {A11Y.map((a) => (
            <button key={a.id} type="button" className="topbar-btn page-bar-btn" role="menuitemcheckbox" aria-checked={a11y[a.id]}
              title={a.hint} onClick={() => setA11y(a.id, !a11y[a.id])}>
              <span className={`gear-tick${a11y[a.id] ? ' on' : ''}`} aria-hidden="true">{a11y[a.id] && <Check size={13} strokeWidth={3} />}</span>
              <span className="pb-label">{a.name}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
