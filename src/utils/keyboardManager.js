// Global keyboard-only management: modal focus trapping + auto-focus +
// focus restoration, tab-bar arrow navigation, popover/menu arrow navigation,
// and Enter/Space activation for custom clickable elements.

const FOCUSABLE_SEL = [
  'a[href]',
  'button:not(:disabled)',
  'input:not([type="hidden"]):not(:disabled)',
  'select:not(:disabled)',
  'textarea:not(:disabled)',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

const isVisible = (el) => {
  if (!el || !el.isConnected) return false;
  if (el.offsetParent !== null) return true;
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0;
};

export function getFocusable(root = document) {
  return Array.from(root.querySelectorAll(FOCUSABLE_SEL)).filter(isVisible);
}

export function focusMainContent() {
  const main = document.querySelector('.main-content');
  if (!main) return false;
  // Prefer the page body below the topbar so the user lands directly on page controls.
  const candidates = getFocusable(main).filter((el) => !el.closest('.app-topbar'));
  const target = candidates[0] || getFocusable(main)[0];
  if (target) {
    target.focus({ preventScroll: true });
    target.scrollIntoView?.({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
    return true;
  }
  return false;
}

export function focusPageSearch() {
  const main = document.querySelector('.main-content') || document;
  const inputs = Array.from(
    main.querySelectorAll('input.search-input, input[type="search"], input[placeholder*="Search" i], input[placeholder*="Filter" i]')
  ).filter((el) => !el.disabled && isVisible(el));
  const target = inputs[0];
  if (target) {
    target.focus();
    target.select?.();
    return true;
  }
  return false;
}

const KEY_NAV_KEYS = new Set([
  'Tab', 'Enter', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End', 'PageUp', 'PageDown',
]);
const NON_STEP_INPUT_TYPES = new Set([
  'hidden', 'checkbox', 'radio', 'button', 'submit', 'reset', 'file', 'image', 'search',
]);

export function initKeyboardManager() {
  const modalStack = [];
  let lastKeyNavAt = 0;

  const focusInsideModal = (overlay) => {
    const content = overlay.querySelector('.modal-content') || overlay;
    if (overlay.contains(document.activeElement)) return;
    const focusables = getFocusable(content);
    // Prefer the first form input/select/textarea (excluding close X buttons) if available.
    const preferred = focusables.find((el) => {
      const tag = el.tagName.toLowerCase();
      return tag === 'input' || tag === 'select' || tag === 'textarea';
    }) || focusables.find((el) => !el.classList.contains('icon-btn')) || focusables[0];
    if (preferred) preferred.focus({ preventScroll: true });
  };

  const syncModals = () => {
    const current = Array.from(document.querySelectorAll('.modal-overlay')).filter(isVisible);
    // Pop closed modals and restore focus
    while (modalStack.length > 0) {
      const top = modalStack[modalStack.length - 1];
      if (current.includes(top.el)) break;
      modalStack.pop();
      if (modalStack.length === 0 && top.prevFocus && top.prevFocus.isConnected && isVisible(top.prevFocus)) {
        requestAnimationFrame(() => top.prevFocus.focus({ preventScroll: true }));
      }
    }
    // Push newly opened modals
    for (const el of current) {
      if (!modalStack.some((m) => m.el === el)) {
        const prevFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        modalStack.push({ el, prevFocus });
        requestAnimationFrame(() => focusInsideModal(el));
      }
    }
  };

  const observer = new MutationObserver(syncModals);
  observer.observe(document.body, { childList: true, subtree: true });
  syncModals();

  const onKeyDown = (e) => {
    if (KEY_NAV_KEYS.has(e.key)) {
      lastKeyNavAt = Date.now();
    }

    // 1. Modal Tab focus trap
    if (e.key === 'Tab') {
      const overlays = Array.from(document.querySelectorAll('.modal-overlay')).filter(isVisible);
      const topOverlay = overlays[overlays.length - 1];
      if (topOverlay) {
        const focusables = getFocusable(topOverlay);
        if (focusables.length === 0) {
          e.preventDefault();
          return;
        }
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (!topOverlay.contains(document.activeElement)) {
          e.preventDefault();
          const dest = e.shiftKey ? last : first;
          dest.focus({ preventScroll: true });
          dest.scrollIntoView?.({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
          return;
        }
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus({ preventScroll: true });
          last.scrollIntoView?.({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
          return;
        }
        if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus({ preventScroll: true });
          first.scrollIntoView?.({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
          return;
        }
      }
    }

    // 2. Popover / Dropdown menu arrow navigation (profile-switcher-menu, notifications-popover)
    const menuBox = e.target?.closest?.('.profile-switcher-menu, .notifications-popover, [role="menu"]');
    if (menuBox && (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Home' || e.key === 'End')) {
      const items = getFocusable(menuBox);
      if (items.length > 0) {
        e.preventDefault();
        const idx = items.indexOf(document.activeElement);
        let next = 0;
        if (e.key === 'ArrowDown') next = (idx + 1) % items.length;
        else if (e.key === 'ArrowUp') next = (idx - 1 + items.length) % items.length;
        else if (e.key === 'End') next = items.length - 1;
        items[next]?.focus({ preventScroll: true });
        items[next]?.scrollIntoView?.({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
        return;
      }
    }

    // 3. Tab bar ArrowLeft / ArrowRight navigation
    const tabEl = e.target?.closest?.('[role="tab"], .tab-btn, .settings-tab, .sub-tab');
    if (tabEl && (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'Home' || e.key === 'End')) {
      const container = tabEl.closest('[role="tablist"], .tabs-bar, .settings-tabs, .sub-tabs') || tabEl.parentElement;
      if (container) {
        const tabs = Array.from(container.querySelectorAll('[role="tab"]:not(:disabled), .tab-btn:not(:disabled), .settings-tab:not(:disabled), .sub-tab:not(:disabled)')).filter(isVisible);
        const idx = tabs.indexOf(tabEl);
        if (idx >= 0 && tabs.length > 1) {
          e.preventDefault();
          let nextIdx = idx;
          if (e.key === 'ArrowRight') nextIdx = (idx + 1) % tabs.length;
          else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + tabs.length) % tabs.length;
          else if (e.key === 'Home') nextIdx = 0;
          else if (e.key === 'End') nextIdx = tabs.length - 1;
          const nextTab = tabs[nextIdx];
          nextTab?.focus({ preventScroll: true });
          nextTab?.scrollIntoView?.({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
          nextTab?.click();
          return;
        }
      }
    }

    // 4. Enter / Space on custom role="button" elements
    if ((e.key === 'Enter' || e.key === ' ') && e.target?.getAttribute?.('role') === 'button') {
      const tag = e.target.tagName.toLowerCase();
      if (tag !== 'button' && tag !== 'a' && tag !== 'input') {
        e.preventDefault();
        e.target.click();
      }
    }
  };

  // Bubble phase: Enter moves to the next input/select in general forms & modals
  // when component-level handlers (gridNav, ComboInput, QuickSearch, etc.) did not consume it.
  const onKeyDownBubble = (e) => {
    if (e.defaultPrevented || e.isComposing || e.key !== 'Enter') return;
    if (e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) return;
    const target = e.target;
    if (!(target instanceof HTMLElement)) return;
    if (target.closest?.('.rich-editor, [contenteditable="true"], .combo-pop, .product-suggestions, .client-suggestions, .qs-panel, .calc-modal, .onscreen-calc, .line-item-row, .purchase-item-row, [data-grid-row]')) {
      return;
    }
    if (target.getAttribute('aria-expanded') === 'true') return;
    if (target.classList.contains('search-input') || target.classList.contains('topbar-search')) return;

    const tag = target.tagName.toUpperCase();
    if (tag !== 'INPUT' && tag !== 'SELECT') return;
    const type = String(target.type || 'text').toLowerCase();
    if (NON_STEP_INPUT_TYPES.has(type)) return;

    const scope = target.closest('.modal-content, form, .card, .main-content') || document.body;
    const focusables = getFocusable(scope).filter((el) => {
      if (el.closest('.rich-editor, [contenteditable="true"], .combo-pop')) return false;
      const t = el.tagName.toUpperCase();
      if (t === 'INPUT' && String(el.type || '').toLowerCase() === 'hidden') return false;
      return true;
    });
    const idx = focusables.indexOf(target);
    if (idx < 0 || idx + 1 >= focusables.length) return;

    const nextEl = focusables[idx + 1];
    e.preventDefault();
    nextEl.focus({ preventScroll: true });
    if (nextEl.tagName.toUpperCase() === 'INPUT' && typeof nextEl.select === 'function') {
      try { nextEl.select(); } catch { /* ignore */ }
    }
    nextEl.scrollIntoView?.({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
  };

  // Ensure any keyboard-driven focus change smoothly scrolls the focused element into view
  const onFocusIn = (e) => {
    if (Date.now() - lastKeyNavAt > 200) return;
    const target = e.target;
    if (!(target instanceof HTMLElement)) return;
    if (target.closest?.('.combo-pop, .product-suggestions, .client-suggestions, .rich-editor, [contenteditable="true"]')) return;
    target.scrollIntoView?.({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
  };

  // Capture phase so Tab trap runs before anything else can mishandle it
  window.addEventListener('keydown', onKeyDown, true);
  window.addEventListener('keydown', onKeyDownBubble, false);
  window.addEventListener('focusin', onFocusIn, true);
  return () => {
    observer.disconnect();
    window.removeEventListener('keydown', onKeyDown, true);
    window.removeEventListener('keydown', onKeyDownBubble, false);
    window.removeEventListener('focusin', onFocusIn, true);
  };
}
