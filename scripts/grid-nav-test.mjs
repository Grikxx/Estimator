import assert from 'node:assert/strict';
import {
  isTextSelectable,
  canArrowMoveHorizontal,
  canArrowMoveVertical,
  resolveGridTarget,
  resolveFormTarget,
  fieldKeyOf,
  isAutocompleteOpen,
  handleGridKeyDown,
  handleFormKeyDown,
} from '../src/utils/gridNav.js';

let passed = 0;
const test = (name, fn) => {
  fn();
  passed += 1;
};

// --- Pure type & caret helpers ---
test('isTextSelectable recognizes text inputs and textareas only', () => {
  assert.equal(isTextSelectable({ tagName: 'INPUT', type: 'text' }), true);
  assert.equal(isTextSelectable({ tagName: 'INPUT', type: 'tel' }), true);
  assert.equal(isTextSelectable({ tagName: 'TEXTAREA' }), true);
  assert.equal(isTextSelectable({ tagName: 'INPUT', type: 'number' }), false);
  assert.equal(isTextSelectable({ tagName: 'INPUT', type: 'date' }), false);
  assert.equal(isTextSelectable({ tagName: 'SELECT' }), false);
  assert.equal(isTextSelectable(null), false);
});

test('canArrowMoveHorizontal respects caret edges and all-selected text', () => {
  const middle = { tagName: 'INPUT', type: 'text', value: 'Widget', selectionStart: 3, selectionEnd: 3 };
  assert.equal(canArrowMoveHorizontal(middle, 'left'), false);
  assert.equal(canArrowMoveHorizontal(middle, 'right'), false);

  const atStart = { tagName: 'INPUT', type: 'text', value: 'Widget', selectionStart: 0, selectionEnd: 0 };
  assert.equal(canArrowMoveHorizontal(atStart, 'left'), true);
  assert.equal(canArrowMoveHorizontal(atStart, 'right'), false);

  const atEnd = { tagName: 'INPUT', type: 'text', value: 'Widget', selectionStart: 6, selectionEnd: 6 };
  assert.equal(canArrowMoveHorizontal(atEnd, 'left'), false);
  assert.equal(canArrowMoveHorizontal(atEnd, 'right'), true);

  const allSelected = { tagName: 'TEXTAREA', value: 'Pen', selectionStart: 0, selectionEnd: 3 };
  assert.equal(canArrowMoveHorizontal(allSelected, 'left'), true);
  assert.equal(canArrowMoveHorizontal(allSelected, 'right'), true);

  const empty = { tagName: 'INPUT', type: 'text', value: '', selectionStart: 0, selectionEnd: 0 };
  assert.equal(canArrowMoveHorizontal(empty, 'left'), true);
  assert.equal(canArrowMoveHorizontal(empty, 'right'), true);
});

test('canArrowMoveHorizontal handles number, select, checkbox, and date inputs', () => {
  assert.equal(canArrowMoveHorizontal({ tagName: 'INPUT', type: 'number', value: '12', selectionStart: null }, 'left'), true);
  assert.equal(canArrowMoveHorizontal({ tagName: 'INPUT', type: 'number', value: '12', selectionStart: null }, 'right'), true);
  assert.equal(canArrowMoveHorizontal({ tagName: 'SELECT', value: 'Nos' }, 'left'), true);
  assert.equal(canArrowMoveHorizontal({ tagName: 'SELECT', value: 'Nos' }, 'right'), true);
  assert.equal(canArrowMoveHorizontal({ tagName: 'INPUT', type: 'date', value: '2026-04-01' }, 'left'), false);
  assert.equal(canArrowMoveHorizontal({ tagName: 'INPUT', type: 'date', value: '2026-04-01' }, 'right'), false);
});

test('canArrowMoveVertical distinguishes grid mode from header form mode', () => {
  const num = { tagName: 'INPUT', type: 'number' };
  const sel = { tagName: 'SELECT' };
  const ta = { tagName: 'TEXTAREA' };
  const date = { tagName: 'INPUT', type: 'date' };

  assert.equal(canArrowMoveVertical(num, { inGrid: true }), true);
  assert.equal(canArrowMoveVertical(sel, { inGrid: true }), true);
  assert.equal(canArrowMoveVertical(ta, { inGrid: true }), true);
  assert.equal(canArrowMoveVertical(date, { inGrid: true }), false);

  assert.equal(canArrowMoveVertical(num, { inGrid: false }), true);
  assert.equal(canArrowMoveVertical(sel, { inGrid: false }), false);
  assert.equal(canArrowMoveVertical(ta, { inGrid: false }), false);
  assert.equal(canArrowMoveVertical(date, { inGrid: false }), false);
});

// --- Pure grid movement resolution ---
test('resolveGridTarget handles Enter along a row, wrapping, and adding a row', () => {
  const rows = [
    ['r0-item', 'r0-hsn', 'r0-qty', 'r0-rate', 'r0-disc', 'r0-tax'],
    ['r1-item', 'r1-hsn', 'r1-qty', 'r1-rate', 'r1-disc', 'r1-tax'],
  ];
  // Before Rate (endColIdx=3): moves right within row 0
  assert.deepEqual(
    resolveGridTarget({ rows, rowIdx: 0, colIdx: 1, action: 'enter', endColIdx: 3 }),
    { rowIdx: 0, colIdx: 2, target: 'r0-qty', addRow: false },
  );
  // At Rate (colIdx=3): jumps to next row's Item
  assert.deepEqual(
    resolveGridTarget({ rows, rowIdx: 0, colIdx: 3, action: 'enter', endColIdx: 3 }),
    { rowIdx: 1, colIdx: 0, target: 'r1-item', addRow: false },
  );
  // Past Rate (colIdx=4 Discount) on row 0: also finishes row -> row 1 Item
  assert.deepEqual(
    resolveGridTarget({ rows, rowIdx: 0, colIdx: 4, action: 'enter', endColIdx: 3 }),
    { rowIdx: 1, colIdx: 0, target: 'r1-item', addRow: false },
  );
  // On last row at Rate: signals addRow
  assert.deepEqual(
    resolveGridTarget({ rows, rowIdx: 1, colIdx: 3, action: 'enter', endColIdx: 3 }),
    { rowIdx: 1, colIdx: 3, target: null, addRow: true },
  );
});

test('resolveGridTarget handles ArrowRight and ArrowLeft including row wrapping', () => {
  const rows = [
    ['r0-a', 'r0-b', 'r0-c'],
    ['r1-a', 'r1-b'],
  ];
  assert.deepEqual(resolveGridTarget({ rows, rowIdx: 0, colIdx: 1, action: 'right' }), { rowIdx: 0, colIdx: 2, target: 'r0-c', addRow: false });
  assert.deepEqual(resolveGridTarget({ rows, rowIdx: 0, colIdx: 2, action: 'right' }), { rowIdx: 1, colIdx: 0, target: 'r1-a', addRow: false });
  assert.equal(resolveGridTarget({ rows, rowIdx: 1, colIdx: 1, action: 'right' }), null);

  assert.deepEqual(resolveGridTarget({ rows, rowIdx: 1, colIdx: 0, action: 'left' }), { rowIdx: 0, colIdx: 2, target: 'r0-c', addRow: false });
  assert.deepEqual(resolveGridTarget({ rows, rowIdx: 0, colIdx: 2, action: 'left' }), { rowIdx: 0, colIdx: 1, target: 'r0-b', addRow: false });
  assert.equal(resolveGridTarget({ rows, rowIdx: 0, colIdx: 0, action: 'left' }), null);
});

test('resolveGridTarget handles ArrowUp and ArrowDown with clamping and semantic column keys', () => {
  const rows = [
    ['r0-item', 'r0-qty', 'r0-batch', 'r0-rate', 'r0-tax'],
    ['r1-item', 'r1-qty', 'r1-rate', 'r1-tax'],
  ];
  const rowKeys = [
    ['name', 'qty', 'batch', 'rate', 'tax'],
    ['name', 'qty', 'rate', 'tax'],
  ];
  // Rate on row 0 (col 3) -> Rate on row 1 (col 2) via semantic key
  assert.deepEqual(
    resolveGridTarget({ rows, rowIdx: 0, colIdx: 3, action: 'down', rowKeys }),
    { rowIdx: 1, colIdx: 2, target: 'r1-rate', addRow: false },
  );
  // Rate on row 1 (col 2) -> Rate on row 0 (col 3) via semantic key
  assert.deepEqual(
    resolveGridTarget({ rows, rowIdx: 1, colIdx: 2, action: 'up', rowKeys }),
    { rowIdx: 0, colIdx: 3, target: 'r0-rate', addRow: false },
  );
  // Batch on row 0 (col 2), missing in row 1 -> falls back to clamped index 2 (r1-rate)
  assert.deepEqual(
    resolveGridTarget({ rows, rowIdx: 0, colIdx: 2, action: 'down', rowKeys }),
    { rowIdx: 1, colIdx: 2, target: 'r1-rate', addRow: false },
  );
  // Without rowKeys: clamps index to target row length
  assert.deepEqual(
    resolveGridTarget({ rows, rowIdx: 0, colIdx: 4, action: 'down' }),
    { rowIdx: 1, colIdx: 3, target: 'r1-tax', addRow: false },
  );
  // Boundary: up from row 0 or down from last row returns null
  assert.equal(resolveGridTarget({ rows, rowIdx: 0, colIdx: 0, action: 'up', rowKeys }), null);
  assert.equal(resolveGridTarget({ rows, rowIdx: 1, colIdx: 0, action: 'down', rowKeys }), null);
});

test('resolveFormTarget handles header form stepping and exitToGrid', () => {
  const fields = ['f0', 'f1', 'f2'];
  assert.deepEqual(resolveFormTarget({ fields, index: 0, action: 'enter' }), { index: 1, target: 'f1', exitToGrid: false });
  assert.deepEqual(resolveFormTarget({ fields, index: 2, action: 'enter' }), { index: 2, target: null, exitToGrid: true });
  assert.deepEqual(resolveFormTarget({ fields, index: 2, action: 'up' }), { index: 1, target: 'f1', exitToGrid: false });
  assert.equal(resolveFormTarget({ fields, index: 0, action: 'up' }), null);
});

// --- Lightweight DOM mock tests ---
function makeMockEl({ tagName = 'INPUT', type = 'text', value = '', classes = [], dataset = {}, attrs = {}, disabled = false, selectionStart = 0, selectionEnd = 0 } = {}) {
  let focused = false;
  let selected = false;
  const classSet = new Set(classes);
  const el = {
    tagName,
    type,
    value,
    dataset,
    disabled,
    selectionStart,
    selectionEnd,
    offsetParent: {},
    parentElement: null,
    classList: { contains: (c) => classSet.has(c) },
    getAttribute: (k) => (k in attrs ? attrs[k] : null),
    matches: (sel) => sel.split(',').some((s) => {
      const t = s.trim();
      if (t.startsWith('.')) return classSet.has(t.slice(1));
      return t.toUpperCase() === tagName.toUpperCase();
    }),
    closest: (sel) => {
      let cur = el;
      while (cur) {
        if (cur.matches?.(sel)) return cur;
        cur = cur.parentElement;
      }
      return null;
    },
    focus: () => { focused = true; },
    select: () => { selected = true; },
    get _focused() { return focused; },
    get _selected() { return selected; },
  };
  return el;
}

function makeMockRow(fields, { classes = ['line-item-row'] } = {}) {
  const classSet = new Set(classes);
  const row = {
    tagName: 'DIV',
    parentElement: null,
    classList: { contains: (c) => classSet.has(c) },
    matches: (sel) => sel.split(',').some((s) => s.trim().startsWith('.') && classSet.has(s.trim().slice(1))),
    closest: (sel) => (row.matches(sel) ? row : row.parentElement?.closest?.(sel) || null),
    querySelectorAll: () => fields,
  };
  for (const f of fields) f.parentElement = row;
  return row;
}

function makeEvent(key, target, extra = {}) {
  let prevented = false;
  return {
    key,
    target,
    shiftKey: false,
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    defaultPrevented: false,
    ...extra,
    preventDefault: () => { prevented = true; },
    get _prevented() { return prevented; },
  };
}

test('fieldKeyOf reads data-grid-col and semantic classes', () => {
  assert.equal(fieldKeyOf(makeMockEl({ dataset: { gridCol: 'qty' } })), 'qty');
  assert.equal(fieldKeyOf(makeMockEl({ classes: ['line-item-rate'] })), 'rate');
  assert.equal(fieldKeyOf(makeMockEl({ classes: ['line-item-batch'] })), 'batch');
});

test('isAutocompleteOpen detects aria-expanded="true"', () => {
  assert.equal(isAutocompleteOpen(makeMockEl({ attrs: { 'aria-expanded': 'true' } })), true);
  assert.equal(isAutocompleteOpen(makeMockEl({ attrs: { 'aria-expanded': 'false' } })), false);
});

test('handleGridKeyDown navigates ArrowDown/ArrowUp across rows and suppresses number increment', () => {
  const r0Name = makeMockEl({ tagName: 'TEXTAREA', classes: ['line-item-name'], value: 'Pen' });
  const r0Qty = makeMockEl({ type: 'number', value: '2', dataset: { gridCol: 'qty' } });
  const r0Rate = makeMockEl({ type: 'number', value: '10', classes: ['line-item-rate'] });
  const r1Name = makeMockEl({ tagName: 'TEXTAREA', classes: ['line-item-name'], value: 'Book' });
  const r1Qty = makeMockEl({ type: 'number', value: '5', dataset: { gridCol: 'qty' } });
  const r1Rate = makeMockEl({ type: 'number', value: '50', classes: ['line-item-rate'] });

  const row0 = makeMockRow([r0Name, r0Qty, r0Rate]);
  const row1 = makeMockRow([r1Name, r1Qty, r1Rate]);
  const grid = { children: [row0, row1] };
  row0.parentElement = grid;
  row1.parentElement = grid;

  // ArrowDown on row0 Qty moves to row1 Qty and prevents number decrement
  const downEv = makeEvent('ArrowDown', r0Qty);
  assert.equal(handleGridKeyDown(downEv, { rowSelector: '.line-item-row', rowEndSelector: '.line-item-rate' }), true);
  assert.equal(downEv._prevented, true);
  assert.equal(r1Qty._focused, true);

  // ArrowUp on row0 Qty stays put, STILL preventing default number increment!
  const upAtTop = makeEvent('ArrowUp', r0Qty);
  assert.equal(handleGridKeyDown(upAtTop, { rowSelector: '.line-item-row', rowEndSelector: '.line-item-rate' }), false);
  assert.equal(upAtTop._prevented, true);

  // ArrowRight on row0 Rate wraps to row1 Name
  const rightEv = makeEvent('ArrowRight', r0Rate);
  assert.equal(handleGridKeyDown(rightEv, { rowSelector: '.line-item-row', rowEndSelector: '.line-item-rate' }), true);
  assert.equal(r1Name._focused, true);

  // Enter on row1 Rate (last row) calls onAddRow
  let added = false;
  const enterLast = makeEvent('Enter', r1Rate);
  assert.equal(handleGridKeyDown(enterLast, {
    rowSelector: '.line-item-row',
    rowEndSelector: '.line-item-rate',
    isLastRow: true,
    canAddRow: true,
    onAddRow: () => { added = true; },
  }), true);
  assert.equal(added, true);
});

test('handleGridKeyDown yields to open autocomplete and Shift+Enter', () => {
  const r0NameOpen = makeMockEl({
    tagName: 'TEXTAREA',
    classes: ['line-item-name'],
    attrs: { 'aria-expanded': 'true' },
  });
  const r0Qty = makeMockEl({ type: 'number', value: '1' });
  const r1Name = makeMockEl({ tagName: 'TEXTAREA', classes: ['line-item-name'] });
  const row0 = makeMockRow([r0NameOpen, r0Qty]);
  const row1 = makeMockRow([r1Name]);
  const grid = { children: [row0, row1] };
  row0.parentElement = grid;
  row1.parentElement = grid;

  // Open dropdown: ArrowDown must NOT navigate rows
  const downOpen = makeEvent('ArrowDown', r0NameOpen);
  assert.equal(handleGridKeyDown(downOpen, { rowSelector: '.line-item-row' }), false);
  assert.equal(downOpen._prevented, false);
  assert.equal(r1Name._focused, false);

  // Shift+Enter must NOT navigate
  const shiftEnter = makeEvent('Enter', r0Qty, { shiftKey: true });
  assert.equal(handleGridKeyDown(shiftEnter, { rowSelector: '.line-item-row' }), false);
});

test('handleFormKeyDown advances header inputs and enters grid on Enter', () => {
  const h1 = makeMockEl({ type: 'text', value: 'INV-1' });
  const h2 = makeMockEl({ type: 'text', value: 'Acme' });
  const gridItem = makeMockEl({ tagName: 'TEXTAREA', classes: ['line-item-name'] });
  const gridRow = makeMockRow([gridItem]);
  h1.compareDocumentPosition = () => 4; // DOCUMENT_POSITION_FOLLOWING
  h2.compareDocumentPosition = () => 4;
  gridItem.compareDocumentPosition = () => 2;

  const container = {
    querySelectorAll: () => [h1, h2, gridItem],
    querySelector: (sel) => (sel.includes('line-item-name') ? gridItem : null),
  };
  gridRow.parentElement = container;

  const ev1 = makeEvent('Enter', h1);
  assert.equal(handleFormKeyDown(ev1, { container, enterIntoGridSelector: '.line-item-row .line-item-name' }), true);
  assert.equal(h2._focused, true);

  const ev2 = makeEvent('Enter', h2);
  assert.equal(handleFormKeyDown(ev2, { container, enterIntoGridSelector: '.line-item-row .line-item-name' }), true);
  assert.equal(gridItem._focused, true);
});

console.log(`grid-nav-test: ${passed} passed, 0 failed`);
