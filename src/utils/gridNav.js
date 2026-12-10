// Keyboard navigation for billing line-item grids and forms
// (Enter, ArrowLeft / ArrowRight / ArrowUp / ArrowDown — Tally / Marg / Vyapar style).
// Pure helpers are exported separately from DOM handlers so they can be unit-tested in Node.

const TEXT_INPUT_TYPES = new Set(['text', 'search', 'tel', 'url', 'email', 'password']);
const NATIVE_DATE_TYPES = new Set(['date', 'time', 'month', 'week', 'datetime-local']);
const NON_EDITABLE_INPUT_TYPES = new Set(['hidden', 'checkbox', 'radio', 'button', 'submit', 'reset', 'file', 'image']);

const DEFAULT_ROW_SELECTOR = '.line-item-row, .purchase-item-row, [data-grid-row]';
const DEFAULT_EXCLUDE_SELECTOR = '.line-item-description-row, [data-grid-skip]';

/**
 * Returns true if an input/textarea supports text caret selectionStart/selectionEnd.
 */
export function isTextSelectable(el) {
  if (!el) return false;
  const tag = String(el.tagName || '').toUpperCase();
  if (tag === 'TEXTAREA') return true;
  if (tag !== 'INPUT') return false;
  const type = String(el.type || 'text').toLowerCase();
  return TEXT_INPUT_TYPES.has(type);
}

/**
 * Determines whether ArrowLeft ('left') or ArrowRight ('right') should move focus
 * out of `el` to an adjacent grid cell.
 * - For text inputs / textareas: true when empty, all text is selected, or caret is at the edge.
 * - For number inputs, selects, checkboxes, radios: true (move cleanly across cells).
 * - For native date/time inputs: false (keep native segment navigation).
 */
export function canArrowMoveHorizontal(el, direction) {
  if (!el || (direction !== 'left' && direction !== 'right')) return false;
  const tag = String(el.tagName || '').toUpperCase();
  const type = String(el.type || 'text').toLowerCase();

  if (tag === 'SELECT') return true;
  if (tag === 'INPUT' && (type === 'number' || type === 'checkbox' || type === 'radio')) return true;
  if (tag === 'INPUT' && NATIVE_DATE_TYPES.has(type)) return false;

  if (!isTextSelectable(el)) return false;

  const val = String(el.value ?? '');
  const len = val.length;
  if (len === 0) return true;

  const start = el.selectionStart;
  const end = el.selectionEnd;
  if (typeof start !== 'number' || typeof end !== 'number') return true;

  // When the whole value is selected (e.g. via focusGridField), allow stepping straight out.
  if (start === 0 && end === len) return true;

  return direction === 'left'
    ? start === 0 && end === 0
    : start === len && end === len;
}

/**
 * Determines whether ArrowUp / ArrowDown should navigate out of `el`.
 * - Native date/time inputs keep their segment stepping.
 * - Inside a grid (`inGrid: true`), number inputs, selects, text inputs, and single-line
 *   row textareas navigate rows instead of mutating values.
 * - Outside a grid (`inGrid: false`, e.g. header forms), selects and multi-line textareas
 *   retain native ArrowUp / ArrowDown behavior.
 */
export function canArrowMoveVertical(el, { inGrid = true } = {}) {
  if (!el) return false;
  const tag = String(el.tagName || '').toUpperCase();
  const type = String(el.type || 'text').toLowerCase();

  if (tag === 'INPUT' && NATIVE_DATE_TYPES.has(type)) return false;
  if (!inGrid && (tag === 'SELECT' || tag === 'TEXTAREA')) return false;
  return tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA';
}

/**
 * Pure grid target resolver (no DOM required).
 * @param {object} params
 * @param {Array<Array<any>>} params.rows - Non-empty rows of cells.
 * @param {number} params.rowIdx - Current row index.
 * @param {number} params.colIdx - Current column index.
 * @param {'enter'|'right'|'left'|'down'|'up'} params.action - Navigation action.
 * @param {number} [params.endColIdx] - Column index where Enter finishes the row (defaults to row.length - 1).
 * @param {Array<Array<string>>} [params.rowKeys] - Optional semantic column keys per row for vertical alignment.
 * @returns {{ rowIdx: number, colIdx: number, target: any, addRow: boolean } | null}
 */
export function resolveGridTarget({ rows, rowIdx, colIdx, action, endColIdx, rowKeys } = {}) {
  if (!Array.isArray(rows) || !rows.length) return null;
  if (rowIdx < 0 || rowIdx >= rows.length) return null;
  const row = rows[rowIdx];
  if (!Array.isArray(row) || colIdx < 0 || colIdx >= row.length) return null;

  if (action === 'enter') {
    const limit = typeof endColIdx === 'number' && endColIdx >= 0 ? endColIdx : row.length - 1;
    if (colIdx < limit && colIdx + 1 < row.length) {
      return { rowIdx, colIdx: colIdx + 1, target: row[colIdx + 1], addRow: false };
    }
    if (rowIdx < rows.length - 1) {
      const nextRow = rows[rowIdx + 1];
      if (!nextRow?.length) return null;
      return { rowIdx: rowIdx + 1, colIdx: 0, target: nextRow[0], addRow: false };
    }
    return { rowIdx, colIdx, target: null, addRow: true };
  }

  if (action === 'right') {
    if (colIdx + 1 < row.length) {
      return { rowIdx, colIdx: colIdx + 1, target: row[colIdx + 1], addRow: false };
    }
    if (rowIdx < rows.length - 1) {
      const nextRow = rows[rowIdx + 1];
      if (!nextRow?.length) return null;
      return { rowIdx: rowIdx + 1, colIdx: 0, target: nextRow[0], addRow: false };
    }
    return null;
  }

  if (action === 'left') {
    if (colIdx > 0) {
      return { rowIdx, colIdx: colIdx - 1, target: row[colIdx - 1], addRow: false };
    }
    if (rowIdx > 0) {
      const prevRow = rows[rowIdx - 1];
      if (!prevRow?.length) return null;
      const lastCol = prevRow.length - 1;
      return { rowIdx: rowIdx - 1, colIdx: lastCol, target: prevRow[lastCol], addRow: false };
    }
    return null;
  }

  if (action === 'down' || action === 'up') {
    const nextRowIdx = action === 'down' ? rowIdx + 1 : rowIdx - 1;
    if (nextRowIdx < 0 || nextRowIdx >= rows.length) return null;
    const targetRow = rows[nextRowIdx];
    if (!targetRow?.length) return null;

    let nextCol = Math.min(colIdx, targetRow.length - 1);
    const key = rowKeys?.[rowIdx]?.[colIdx];
    const targetKeys = rowKeys?.[nextRowIdx];
    if (key && Array.isArray(targetKeys)) {
      const matched = targetKeys.indexOf(key);
      if (matched >= 0 && matched < targetRow.length) nextCol = matched;
    }
    return { rowIdx: nextRowIdx, colIdx: nextCol, target: targetRow[nextCol], addRow: false };
  }

  return null;
}

/**
 * Pure linear form target resolver (for header / non-grid fields).
 */
export function resolveFormTarget({ fields, index, action } = {}) {
  if (!Array.isArray(fields) || !fields.length) return null;
  if (index < 0 || index >= fields.length) return null;

  if (action === 'enter' || action === 'down') {
    if (index + 1 < fields.length) {
      return { index: index + 1, target: fields[index + 1], exitToGrid: false };
    }
    return { index, target: null, exitToGrid: true };
  }

  if (action === 'up') {
    if (index > 0) {
      return { index: index - 1, target: fields[index - 1], exitToGrid: false };
    }
    return null;
  }

  return null;
}

/**
 * Semantic column key for a DOM field so vertical ArrowUp/ArrowDown aligns
 * matching columns even when rows have conditional fields (Batch, Size, Discount base, etc.).
 */
export function fieldKeyOf(el) {
  if (!el) return '';
  const explicit = el.dataset?.gridCol || el.closest?.('[data-grid-col]')?.dataset?.gridCol;
  if (explicit) return explicit;
  const cls = el.classList;
  if (cls?.contains('line-item-name') || el.closest?.('.pi-name')) return 'name';
  if (cls?.contains('line-item-hsn') || el.closest?.('.pi-hsn')) return 'hsn';
  if (el.closest?.('.pi-qty')) return 'qty';
  if (el.closest?.('.pi-unit')) return 'unit';
  if (cls?.contains('line-item-mrp') || el.closest?.('.pi-mrp')) return 'mrp';
  if (cls?.contains('line-item-batch')) return 'batch';
  if (cls?.contains('line-item-condition')) return 'condition';
  if (cls?.contains('line-item-rate') || el.closest?.('.pi-rate')) return 'rate';
  if (el.closest?.('.pi-discount')) return 'discount';
  if (el.closest?.('.pi-tax')) return 'tax';
  if (el.closest?.('.pi-cess')) return 'cess';
  return '';
}

function isElementVisible(el) {
  if (!el || el.disabled) return false;
  const type = String(el.type || '').toLowerCase();
  if (type === 'hidden') return false;
  if (el.offsetParent !== null) return true;
  return typeof el.getClientRects === 'function' && el.getClientRects().length > 0;
}

/**
 * Collects focusable editable fields in a line-item row in DOM order.
 */
export function getRowFields(row, { excludeSelector = DEFAULT_EXCLUDE_SELECTOR, includeCheckboxes = false } = {}) {
  if (!row?.querySelectorAll) return [];
  return [...row.querySelectorAll('input, select, textarea')].filter((el) => {
    if (!isElementVisible(el)) return false;
    const type = String(el.type || '').toLowerCase();
    if (NON_EDITABLE_INPUT_TYPES.has(type)) {
      if (!(includeCheckboxes && type === 'checkbox')) return false;
    }
    if (excludeSelector && el.closest?.(excludeSelector)) return false;
    return true;
  });
}

/**
 * Focuses a grid or form field, selects its text (except for <select>),
 * and smoothly scrolls it into view without jumping.
 */
export function focusGridField(el, { scroll = true } = {}) {
  if (!el) return false;
  el.focus({ preventScroll: true });
  if (typeof el.select === 'function' && String(el.tagName || '').toUpperCase() !== 'SELECT') {
    try { el.select(); } catch { /* input type may not support select() */ }
  }
  if (scroll) {
    el.scrollIntoView?.({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
  }
  return true;
}

const ADD_ROW_COOLDOWN_MS = 400;
let lastAddRowAt = 0;

/**
 * Resets the add-row spam cooldown (intended for unit tests).
 */
export function resetAddRowCooldown() {
  lastAddRowAt = 0;
}

/**
 * Returns true when a grid row's identifying/pricing fields (name, rate, hsn) are all blank/zero,
 * ignoring default quantity (e.g. qty=1) so spamming Enter on an empty row cannot spawn more rows.
 */
export function isRowBlank(fields) {
  if (!Array.isArray(fields) || fields.length === 0) return false;
  let checkedAny = false;
  for (const el of fields) {
    const key = fieldKeyOf(el);
    if (key === 'name' || key === 'hsn') {
      checkedAny = true;
      if (String(el.value ?? '').trim() !== '') return false;
    } else if (key === 'rate') {
      checkedAny = true;
      if (Number(el.value) > 0) return false;
    }
  }
  return checkedAny;
}

/**
 * Detects whether an autocomplete / suggestion popup is currently open for `el`.
 */
export function isAutocompleteOpen(el) {
  if (!el) return false;
  if (el.getAttribute?.('aria-expanded') === 'true') return true;
  if (el.classList?.contains('line-item-name')) {
    if (el.parentElement?.querySelector('.product-suggestions')) return true;
  }
  if (el.closest?.('.form-group')?.querySelector('.client-suggestions')) return true;
  return false;
}

/**
 * Keydown handler for billing line-item grids (InvoiceGenerator, PurchaseBills, ReturnDialog, etc.).
 * Returns true when the event was handled.
 */
export function handleGridKeyDown(e, options = {}) {
  if (!e || e.isComposing || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return false;

  const keyActionMap = {
    Enter: 'enter',
    ArrowRight: 'right',
    ArrowLeft: 'left',
    ArrowDown: 'down',
    ArrowUp: 'up',
  };
  const action = keyActionMap[e.key];
  if (!action && e.key !== 'Escape') return false;

  const target = e.target;
  if (!target) return false;
  const tag = String(target.tagName || '').toUpperCase();
  if (tag !== 'INPUT' && tag !== 'SELECT' && tag !== 'TEXTAREA') return false;

  const {
    rowSelector = DEFAULT_ROW_SELECTOR,
    gridSelector = null,
    rowEndSelector = null,
    isLastRow: isLastRowOpt = undefined,
    canAddRow = true,
    onAddRow = null,
    onEndOfGrid = null,
    onExitUp = null,
    onExitDown = null,
    onEscape = null,
    excludeSelector = DEFAULT_EXCLUDE_SELECTOR,
    includeCheckboxes = false,
  } = options;

  if (excludeSelector && target.closest?.(excludeSelector)) return false;

  const row = target.closest?.(rowSelector);
  if (!row) return false;

  if (e.key === 'Escape' && !isAutocompleteOpen(target)) {
    if (typeof onEscape === 'function') {
      e.preventDefault();
      onEscape(target, row);
      return true;
    }
    return false;
  }

  // When an autocomplete list is open on this input, let the dropdown consume Up/Down/Enter.
  if (isAutocompleteOpen(target) && (action === 'up' || action === 'down' || action === 'enter')) {
    return false;
  }

  if (action === 'left' || action === 'right') {
    if (!canArrowMoveHorizontal(target, action)) return false;
  } else if (action === 'up' || action === 'down') {
    if (!canArrowMoveVertical(target, { inGrid: true })) return false;
  }

  const grid = (gridSelector ? row.closest?.(gridSelector) : null) || row.parentElement;
  const allRows = grid
    ? [...grid.children].filter((child) => child.matches?.(rowSelector))
    : [row];

  const populated = [];
  for (const r of allRows) {
    const fields = getRowFields(r, { excludeSelector, includeCheckboxes });
    if (fields.length > 0) populated.push({ row: r, fields });
  }

  const rowIdx = populated.findIndex((entry) => entry.row === row);
  if (rowIdx < 0) return false;

  const currentFields = populated[rowIdx].fields;
  const colIdx = currentFields.indexOf(target);
  if (colIdx < 0) return false;

  const endColIdx = rowEndSelector
    ? currentFields.findIndex((el) => el.matches?.(rowEndSelector))
    : -1;

  const rowsMatrix = populated.map((entry) => entry.fields);
  const rowKeys = populated.map((entry) => entry.fields.map(fieldKeyOf));

  const next = resolveGridTarget({
    rows: rowsMatrix,
    rowIdx,
    colIdx,
    action,
    endColIdx: endColIdx >= 0 ? endColIdx : undefined,
    rowKeys,
  });

  // Always suppress native number increment or select option cycling inside grid rows.
  if (action === 'up' || action === 'down' || tag === 'SELECT') {
    e.preventDefault();
  }

  if (!next) {
    if ((action === 'left' || action === 'right') && tag === 'SELECT') e.preventDefault();
    if (action === 'up' && rowIdx === 0 && typeof onExitUp === 'function') {
      e.preventDefault();
      onExitUp(target, row);
      return true;
    }
    if (action === 'down' && rowIdx === populated.length - 1 && typeof onExitDown === 'function') {
      e.preventDefault();
      onExitDown(target, row);
      return true;
    }
    return false;
  }

  if (next.addRow) {
    const lastCheck = typeof isLastRowOpt === 'function'
      ? isLastRowOpt(row, allRows)
      : isLastRowOpt ?? (rowIdx === populated.length - 1);
    if (!lastCheck) return false;
    e.preventDefault();
    const now = Date.now();
    const isSpam = Boolean(e.repeat) || (now - lastAddRowAt < ADD_ROW_COOLDOWN_MS) || isRowBlank(currentFields);
    const allowAdd = !isSpam && (typeof canAddRow === 'function' ? canAddRow() : !!canAddRow);
    if (allowAdd && typeof onAddRow === 'function') {
      lastAddRowAt = now;
      onAddRow();
      return true;
    }
    if (typeof onEndOfGrid === 'function') {
      onEndOfGrid();
      return true;
    }
    return isSpam;
  }

  if (next.target) {
    e.preventDefault();
    focusGridField(next.target);
    return true;
  }

  return false;
}

/**
 * Collects focusable header/form fields outside line-item rows and rich-text editors.
 */
export function getFormFields(container, { excludeSelector = '.line-item-row, .purchase-item-row, [data-grid-row], .rich-editor, .modal-overlay, [data-grid-skip]' } = {}) {
  if (!container?.querySelectorAll) return [];
  return [...container.querySelectorAll('input, select')].filter((el) => {
    if (!isElementVisible(el)) return false;
    const type = String(el.type || '').toLowerCase();
    if (NON_EDITABLE_INPUT_TYPES.has(type)) return false;
    if (excludeSelector && el.closest?.(excludeSelector)) return false;
    return true;
  });
}

/**
 * Keydown handler for invoice/purchase header forms (Enter moves forward and into the items grid;
 * ArrowUp/ArrowDown moves between header inputs without breaking selects, textareas, dates, or modals).
 */
export function handleFormKeyDown(e, options = {}) {
  if (!e || e.defaultPrevented || e.isComposing || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return false;

  const action = e.key === 'Enter' ? 'enter'
    : e.key === 'ArrowDown' ? 'down'
      : e.key === 'ArrowUp' ? 'up'
        : e.key === 'ArrowRight' ? 'right'
          : e.key === 'ArrowLeft' ? 'left'
            : null;
  if (!action) return false;

  const target = e.target;
  if (!target) return false;
  if (target.closest?.('.rich-editor, [contenteditable="true"], .modal-overlay, .combo-pop, .product-suggestions, .client-suggestions')) {
    return false;
  }
  if (target.closest?.('.line-item-row, .purchase-item-row, [data-grid-row]')) {
    return false;
  }

  const tag = String(target.tagName || '').toUpperCase();
  if (tag !== 'INPUT' && tag !== 'SELECT') return false;

  const type = String(target.type || '').toLowerCase();
  if (NON_EDITABLE_INPUT_TYPES.has(type)) return false;

  if (isAutocompleteOpen(target)) return false;

  if ((action === 'left' || action === 'right') && !canArrowMoveHorizontal(target, action)) {
    return false;
  }
  if ((action === 'up' || action === 'down') && !canArrowMoveVertical(target, { inGrid: false })) {
    return false;
  }

  const container = options.container || e.currentTarget;
  if (!container) return false;

  const fields = getFormFields(container, options);
  const index = fields.indexOf(target);
  if (index < 0) return false;

  // If the target sits inside a header card before the items grid and the next form field
  // is actually in a card *after* the items grid, prefer jumping into the grid first on Enter.
  const gridFirst = options.enterIntoGridSelector
    ? container.querySelector?.(options.enterIntoGridSelector)
    : null;

  const normalizedAction = action === 'right' ? 'down' : action === 'left' ? 'up' : action;
  const next = resolveFormTarget({ fields, index, action: normalizedAction });
  if (!next) return false;

  if ((normalizedAction === 'enter' || normalizedAction === 'down') && gridFirst && isElementVisible(gridFirst)) {
    const pos = target.compareDocumentPosition?.(gridFirst) ?? 0;
    const gridIsAfterTarget = (pos & 4) !== 0; // Node.DOCUMENT_POSITION_FOLLOWING
    if (gridIsAfterTarget) {
      const nextIsAfterGrid = !next.target || ((gridFirst.compareDocumentPosition?.(next.target) ?? 0) & 4) !== 0;
      if (nextIsAfterGrid) {
        e.preventDefault();
        focusGridField(gridFirst);
        return true;
      }
    }
  }

  if (next.target) {
    e.preventDefault();
    focusGridField(next.target);
    return true;
  }

  if (next.exitToGrid && gridFirst && isElementVisible(gridFirst)) {
    e.preventDefault();
    focusGridField(gridFirst);
    return true;
  }

  return false;
}
