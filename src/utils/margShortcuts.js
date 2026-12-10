// Single source of truth for Marg-style shortcuts. App.jsx owns the one global
// listener; screens announce actions through `marg:action` custom events.
export const MARG_SHORTCUTS = [
  ['F1', 'Change Company', 'company'], ['Ctrl+U', 'Change User', 'user'],
  ['Alt+Insert', 'Counter Challan', 'challan'], ['Ctrl+F7', 'Data Entry', 'data-entry'],
  ['Ctrl+F3', 'Modify Bill', 'modify-bill'], ['Ctrl+F9', 'Bill-Adjustments', 'adjustments'],
  ['Ctrl+I', 'Item List', 'items'], ['Ctrl+L', 'Party List', 'parties'],
  ['Shift+F12', 'Calendar', 'calendar'], ['F12', 'Calculator', 'calculator'],
  ['Ctrl+F1', 'Personal Directory', 'directory'], ['Ctrl+F11', 'Printer Setup', 'printer'],
  ['Ctrl+J', 'Switch Over', 'switch-over'], ['Ctrl+F12', 'Standard Narration', 'narration'],
  ['Ctrl+S', 'Flush Memory / Save', 'flush'], ['Ctrl+Q', 'Quit', 'quit'],
  ['Alt+V', 'Voucher Entry', 'voucher'], ['Alt+I', 'Single Entry', 'single-entry'],
  ['Alt+U', 'Cheques/Cash', 'cheques'], ['Alt+Q', 'P.D. Cheques/Cash', 'postdated'],
  ['Alt+L', 'All Ledgers', 'ledgers'], ['Alt+O', 'Outstandings', 'outstanding'],
  ['Alt+E', 'Quotations / Estimates', 'quotations'],
];

const chord = (e) => {
  const parts = [];
  if (e.ctrlKey || e.metaKey) parts.push('Ctrl');
  if (e.shiftKey) parts.push('Shift');
  if (e.altKey) parts.push('Alt');
  let key = e.key;
  if (key === 'Insert') key = 'Insert';
  else if (key.length > 1) key = key.toUpperCase();
  else key = key.toUpperCase();
  parts.push(key);
  return parts.join('+');
};

const ACTION_BY_CHORD = new Map(MARG_SHORTCUTS.map(([label, title, action]) => [label.toUpperCase(), { title, action }]));

export function matchMargShortcut(event) {
  if (event.key === 'F1' && !event.ctrlKey && !event.altKey && !event.shiftKey && !event.metaKey) return ACTION_BY_CHORD.get('F1');
  const found = ACTION_BY_CHORD.get(chord(event));
  if (!found) return null;
  return found;
}

export function fireMargAction(action) {
  window.dispatchEvent(new CustomEvent('marg:action', { detail: { action } }));
}
