import { useCallback, useEffect, useRef, useState } from 'react';
import { Calculator, Check, Copy, Delete, GripHorizontal, X } from 'lucide-react';

const MAX_DISPLAY_LEN = 18;

/**
 * Formats a numeric result cleanly, avoiding floating-point artifacts
 * like 0.1 + 0.2 = 0.30000000000000004.
 */
function formatResult(num) {
  if (!Number.isFinite(num)) return 'Error';
  const rounded = Number(num.toPrecision(12));
  if (Object.is(rounded, -0)) return '0';
  const str = String(rounded);
  if (str.length <= MAX_DISPLAY_LEN) return str;
  return rounded.toExponential(8);
}

/**
 * Tokenizes and evaluates a basic arithmetic expression (+, -, *, /, %)
 * without using eval(). Supports standard calculator percentage semantics:
 *   a + b%  => a + (a * b / 100)
 *   a - b%  => a - (a * b / 100)
 *   a * b%  => a * (b / 100)
 *   a / b%  => a / (b / 100)
 *   b%      => b / 100
 */
function evaluateExpression(expr) {
  const cleaned = expr.replace(/\s+/g, '');
  if (!cleaned) return '0';

  const tokens = [];
  let i = 0;
  while (i < cleaned.length) {
    const ch = cleaned[i];
    const prev = tokens[tokens.length - 1];
    const isUnaryMinus =
      ch === '-' &&
      (tokens.length === 0 || (prev && prev.type === 'op'));

    if ((ch >= '0' && ch <= '9') || ch === '.' || isUnaryMinus) {
      let numStr = ch;
      i += 1;
      while (i < cleaned.length && ((cleaned[i] >= '0' && cleaned[i] <= '9') || cleaned[i] === '.')) {
        numStr += cleaned[i];
        i += 1;
      }
      if (numStr === '-' || numStr === '.' || numStr === '-.') {
        return 'Error';
      }
      const value = Number(numStr);
      if (!Number.isFinite(value)) return 'Error';
      let isPercent = false;
      if (i < cleaned.length && cleaned[i] === '%') {
        isPercent = true;
        i += 1;
      }
      tokens.push({ type: 'num', value, isPercent });
    } else if (ch === '+' || ch === '-' || ch === '*' || ch === '/') {
      tokens.push({ type: 'op', value: ch });
      i += 1;
    } else {
      return 'Error';
    }
  }

  // Drop trailing operator if user pressed '=' right after an operator.
  if (tokens.length > 0 && tokens[tokens.length - 1].type === 'op') {
    tokens.pop();
  }
  if (tokens.length === 0) return '0';

  // Resolve standalone or multiplicative/additive percentages left-to-right
  // for * and / first, then + and - with base-value percentage semantics.
  // First pass: handle * and / (higher precedence).
  const addSubTokens = [];
  let idx = 0;
  while (idx < tokens.length) {
    const tok = tokens[idx];
    if (tok.type === 'num') {
      const val = tok.isPercent ? tok.value / 100 : tok.value;
      addSubTokens.push({ type: 'num', value: val, wasPercent: tok.isPercent, raw: tok.value });
      idx += 1;
    } else if (tok.type === 'op' && (tok.value === '*' || tok.value === '/')) {
      const left = addSubTokens.pop();
      const right = tokens[idx + 1];
      if (!left || !right || right.type !== 'num') return 'Error';
      const rightVal = right.isPercent ? right.value / 100 : right.value;
      if (tok.value === '/' && rightVal === 0) return 'Error';
      const combined = tok.value === '*' ? left.value * rightVal : left.value / rightVal;
      addSubTokens.push({ type: 'num', value: combined, wasPercent: false, raw: combined });
      idx += 2;
    } else {
      addSubTokens.push(tok);
      idx += 1;
    }
  }

  // Second pass: handle + and -.
  let acc = addSubTokens[0]?.type === 'num' ? addSubTokens[0].value : 0;
  for (let j = 1; j < addSubTokens.length; j += 2) {
    const op = addSubTokens[j];
    const right = addSubTokens[j + 1];
    if (!op || !right || right.type !== 'num') return 'Error';
    const delta = right.wasPercent ? (acc * right.raw) / 100 : right.value;
    acc = op.value === '+' ? acc + delta : acc - delta;
  }

  return formatResult(acc);
}

function toDisplayExpr(expr) {
  return expr
    .replace(/\*/g, '×')
    .replace(/\//g, '÷')
    .replace(/-/g, '−');
}

function getLastNumberSegment(expr) {
  const match = expr.match(/(-?\d*\.?\d*%?)$/);
  return match ? match[1] : '';
}

export default function OnScreenCalculator({ open, onClose }) {
  const [expression, setExpression] = useState('');
  const [display, setDisplay] = useState('0');
  const [justEvaluated, setJustEvaluated] = useState(false);
  const [copied, setCopied] = useState(false);
  const [position, setPosition] = useState(null);

  const dialogRef = useRef(null);
  const dragRef = useRef({ active: false, startX: 0, startY: 0, origX: 0, origY: 0 });
  const copyTimerRef = useRef(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  // Center on first open and restore focus when closed.
  useEffect(() => {
    if (!open) return undefined;
    const prevFocus = document.activeElement;
    setPosition(null);
    const raf = requestAnimationFrame(() => {
      dialogRef.current?.focus();
    });
    return () => {
      cancelAnimationFrame(raf);
      prevFocus?.focus?.();
    };
  }, [open]);

  const handleClear = useCallback(() => {
    setExpression('');
    setDisplay('0');
    setJustEvaluated(false);
  }, []);

  const handleDigit = useCallback((digit) => {
    if (display === 'Error' || justEvaluated) {
      const next = digit === '.' ? '0.' : digit;
      setExpression(next);
      setDisplay(next);
      setJustEvaluated(false);
      return;
    }

    const lastChar = expression.slice(-1);
    if (lastChar === '%') return;

    const currentSeg = getLastNumberSegment(expression);
    if (digit === '.' && currentSeg.includes('.')) return;

    if (digit === '.' && (!currentSeg || /[+\-*/]$/.test(expression))) {
      const next = `${expression}0.`;
      setExpression(next);
      setDisplay(toDisplayExpr(next));
      return;
    }

    if (currentSeg === '0' && digit !== '.') {
      const next = `${expression.slice(0, -1)}${digit}`;
      setExpression(next);
      setDisplay(toDisplayExpr(next));
      return;
    }

    const next = `${expression}${digit}`;
    setExpression(next);
    setDisplay(toDisplayExpr(next));
  }, [display, expression, justEvaluated]);

  const handleOperator = useCallback((op) => {
    if (display === 'Error') {
      if (op === '-') {
        setExpression('-');
        setDisplay('−');
        setJustEvaluated(false);
      }
      return;
    }

    if (justEvaluated) {
      const next = `${display}${op}`;
      setExpression(next);
      setDisplay(toDisplayExpr(next));
      setJustEvaluated(false);
      return;
    }

    if (!expression) {
      if (op === '-') {
        setExpression('-');
        setDisplay('−');
      } else {
        const next = `0${op}`;
        setExpression(next);
        setDisplay(toDisplayExpr(next));
      }
      return;
    }

    const lastChar = expression.slice(-1);
    if (lastChar === '-' && expression.length === 1) return;

    if (/[+\-*/]$/.test(expression)) {
      const next = `${expression.slice(0, -1)}${op}`;
      setExpression(next);
      setDisplay(toDisplayExpr(next));
      return;
    }

    const next = `${expression}${op}`;
    setExpression(next);
    setDisplay(toDisplayExpr(next));
  }, [display, expression, justEvaluated]);

  const handlePercent = useCallback(() => {
    if (display === 'Error') return;
    if (justEvaluated) {
      const result = evaluateExpression(`${display}%`);
      setExpression(result === 'Error' ? '' : result);
      setDisplay(result);
      setJustEvaluated(true);
      return;
    }
    if (!expression || /[+\-*/%]$/.test(expression)) return;
    const next = `${expression}%`;
    setExpression(next);
    setDisplay(toDisplayExpr(next));
  }, [display, expression, justEvaluated]);

  const handleBackspace = useCallback(() => {
    if (display === 'Error' || justEvaluated) {
      handleClear();
      return;
    }
    if (!expression) return;
    const next = expression.slice(0, -1);
    setExpression(next);
    setDisplay(next ? toDisplayExpr(next) : '0');
  }, [display, expression, justEvaluated, handleClear]);

  const handleEquals = useCallback(() => {
    if (!expression || display === 'Error') return;
    const result = evaluateExpression(expression);
    setExpression(result === 'Error' ? '' : result);
    setDisplay(result);
    setJustEvaluated(true);
  }, [display, expression]);

  const handleCopy = useCallback(async () => {
    const textToCopy = display === 'Error' ? '' : display;
    if (!textToCopy) return;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(textToCopy);
      } else {
        const ta = document.createElement('textarea');
        ta.value = textToCopy;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      setCopied(true);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopied(false), 1500);
    } catch {
      // Ignore clipboard permission errors silently
    }
  }, [display]);

  // Global keyboard support while calculator is open.
  useEffect(() => {
    if (!open) return undefined;

    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onCloseRef.current?.();
        return;
      }

      // Avoid hijacking typing if focus is inside an external input/textarea/select.
      const active = document.activeElement;
      const inExternalInput =
        active &&
        !dialogRef.current?.contains(active) &&
        (['INPUT', 'TEXTAREA', 'SELECT'].includes(active.tagName) || active.isContentEditable);
      if (inExternalInput) return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c') {
        const selection = window.getSelection?.()?.toString();
        if (!selection) {
          e.preventDefault();
          handleCopy();
        }
        return;
      }

      if (e.ctrlKey || e.metaKey || e.altKey) return;

      if (e.key >= '0' && e.key <= '9') {
        e.preventDefault();
        handleDigit(e.key);
      } else if (e.key === '.') {
        e.preventDefault();
        handleDigit('.');
      } else if (e.key === '+' || e.key === '-' || e.key === '*' || e.key === '/') {
        e.preventDefault();
        handleOperator(e.key);
      } else if (e.key === '%') {
        e.preventDefault();
        handlePercent();
      } else if (e.key === 'Enter' || e.key === '=') {
        e.preventDefault();
        handleEquals();
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        handleBackspace();
      } else if (e.key === 'c' || e.key === 'C' || e.key === 'Delete') {
        e.preventDefault();
        handleClear();
      }
    };

    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [open, handleBackspace, handleClear, handleCopy, handleDigit, handleEquals, handleOperator, handlePercent]);

  // Dragging handlers for the floating header bar.
  useEffect(() => {
    if (!open) return undefined;

    const onPointerMove = (e) => {
      if (!dragRef.current.active || !dialogRef.current) return;
      const rect = dialogRef.current.getBoundingClientRect();
      const maxX = Math.max(8, window.innerWidth - rect.width - 8);
      const maxY = Math.max(8, window.innerHeight - rect.height - 8);
      const nextX = Math.min(maxX, Math.max(8, dragRef.current.origX + (e.clientX - dragRef.current.startX)));
      const nextY = Math.min(maxY, Math.max(8, dragRef.current.origY + (e.clientY - dragRef.current.startY)));
      setPosition({ x: nextX, y: nextY });
    };

    const onPointerUp = () => {
      dragRef.current.active = false;
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
    };
  }, [open]);

  const startDrag = (e) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if (e.target.closest('button')) return;
    const rect = dialogRef.current?.getBoundingClientRect();
    if (!rect) return;
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      origX: rect.left,
      origY: rect.top,
    };
  };

  if (!open) return null;

  const floatingStyle = position
    ? { left: `${position.x}px`, top: `${position.y}px`, right: 'auto', bottom: 'auto', transform: 'none' }
    : {};

  return (
    <div
      ref={dialogRef}
      tabIndex={-1}
      role="dialog"
      aria-label="On-screen calculator"
      className="osc-window"
      style={floatingStyle}
    >
      <style>{`
        .osc-window {
          position: fixed;
          right: 20px;
          bottom: 20px;
          z-index: 1100;
          width: 288px;
          max-width: calc(100vw - 16px);
          background: var(--bg-card, var(--card-bg, #ffffff));
          color: var(--text, #1f1f1f);
          border: 1px solid var(--border-strong, var(--border, #e5e5e5));
          border-top: 3px solid var(--primary, #0f766e);
          border-radius: var(--radius-lg, 6px);
          box-shadow: 0 18px 40px rgba(15, 23, 42, 0.28);
          overflow: hidden;
          user-select: none;
          outline: none;
          font-family: inherit;
        }
        .osc-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 0.5rem 0.65rem;
          background: var(--panel-head-bg, var(--bg-secondary, #f8f8f8));
          border-bottom: 1px solid var(--border, #e5e5e5);
          cursor: grab;
          touch-action: none;
        }
        .osc-header:active {
          cursor: grabbing;
        }
        .osc-title {
          display: flex;
          align-items: center;
          gap: 0.4rem;
          font-size: 0.82rem;
          font-weight: 600;
          color: var(--text, #1f1f1f);
        }
        .osc-hint {
          font-size: 0.7rem;
          font-weight: 500;
          color: var(--text-muted, #6e7681);
          margin-left: 0.25rem;
        }
        .osc-close {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          width: 26px;
          height: 26px;
          border: none;
          border-radius: var(--radius, 4px);
          background: transparent;
          color: var(--text-secondary, #4b5563);
          cursor: pointer;
        }
        .osc-close:hover {
          background: var(--bg-tertiary, #e8e8e8);
          color: var(--text, #1f1f1f);
        }
        .osc-close:focus-visible,
        .osc-copy:focus-visible,
        .osc-key:focus-visible {
          outline: 2px solid var(--primary, #0f766e);
          outline-offset: 1px;
        }
        .osc-display-wrap {
          padding: 0.65rem 0.75rem 0.55rem;
          background: var(--bg-secondary, #f8f8f8);
          border-bottom: 1px solid var(--border, #e5e5e5);
        }
        .osc-display-top {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 0.5rem;
          margin-bottom: 0.25rem;
        }
        .osc-sub {
          font-size: 0.72rem;
          color: var(--text-muted, #6e7681);
          min-height: 1rem;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }
        .osc-copy {
          display: inline-flex;
          align-items: center;
          gap: 0.25rem;
          padding: 0.18rem 0.45rem;
          font-size: 0.72rem;
          font-weight: 500;
          border: 1px solid var(--border-strong, var(--border, #e5e5e5));
          border-radius: var(--radius, 4px);
          background: var(--bg-card, var(--card-bg, #ffffff));
          color: var(--text-secondary, #4b5563);
          cursor: pointer;
          flex-shrink: 0;
        }
        .osc-copy:hover {
          border-color: var(--primary, #0f766e);
          color: var(--primary, #0f766e);
        }
        .osc-copy.is-copied {
          border-color: var(--success, #059669);
          color: var(--success, #059669);
          background: var(--success-light, rgba(5, 150, 105, 0.1));
        }
        .osc-display {
          font-size: 1.55rem;
          font-weight: 700;
          line-height: 1.25;
          text-align: right;
          font-variant-numeric: tabular-nums;
          color: var(--text-primary, var(--text, #1f1f1f));
          overflow-x: auto;
          white-space: nowrap;
          scrollbar-width: thin;
        }
        .osc-display.is-error {
          color: var(--danger, #dc2626);
        }
        .osc-grid {
          display: grid;
          grid-template-columns: repeat(4, 1fr);
          gap: 6px;
          padding: 0.65rem;
          background: var(--bg-card, var(--card-bg, #ffffff));
        }
        .osc-key {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          height: 40px;
          border: 1px solid var(--border, #e5e5e5);
          border-radius: var(--radius, 4px);
          background: var(--bg-secondary, #f8f8f8);
          color: var(--text-primary, var(--text, #1f1f1f));
          font-size: 0.98rem;
          font-weight: 600;
          cursor: pointer;
          transition: background-color 0.1s ease, border-color 0.1s ease, transform 0.05s ease;
        }
        .osc-key:hover {
          background: var(--bg-tertiary, #e8e8e8);
          border-color: var(--border-strong, var(--border, #e5e5e5));
        }
        .osc-key:active {
          transform: scale(0.97);
        }
        .osc-key.is-fn {
          background: var(--bg-tertiary, #e8e8e8);
          color: var(--text-secondary, #4b5563);
        }
        .osc-key.is-clear {
          color: var(--danger, #dc2626);
          background: var(--danger-light, rgba(220, 38, 38, 0.1));
          border-color: transparent;
        }
        .osc-key.is-clear:hover {
          filter: brightness(0.96);
        }
        .osc-key.is-op {
          color: var(--primary, #0f766e);
          background: var(--primary-light, rgba(15, 118, 110, 0.1));
          border-color: transparent;
          font-size: 1.1rem;
        }
        .osc-key.is-op:hover {
          border-color: var(--primary, #0f766e);
        }
        .osc-key.is-eq {
          background: var(--primary, #0f766e);
          color: #ffffff;
          border-color: var(--primary, #0f766e);
          font-size: 1.15rem;
        }
        .osc-key.is-eq:hover {
          background: var(--primary-hover, #0d5c56);
          border-color: var(--primary-hover, #0d5c56);
        }
        .osc-key.is-zero {
          grid-column: span 2;
        }
      `}</style>

      <div className="osc-header" onPointerDown={startDrag} title="Drag to move">
        <div className="osc-title">
          <GripHorizontal size={14} style={{ opacity: 0.6 }} />
          <Calculator size={15} style={{ color: 'var(--primary)' }} />
          <span>Calculator</span>
          <span className="osc-hint">(Esc)</span>
        </div>
        <button
          type="button"
          className="osc-close"
          onClick={onClose}
          aria-label="Close calculator"
          title="Close (Esc)"
        >
          <X size={16} />
        </button>
      </div>

      <div className="osc-display-wrap">
        <div className="osc-display-top">
          <span className="osc-sub">{justEvaluated ? 'Result' : 'Type or click keys'}</span>
          <button
            type="button"
            className={`osc-copy${copied ? ' is-copied' : ''}`}
            onClick={handleCopy}
            title="Copy result (Ctrl+C)"
            aria-label="Copy result"
          >
            {copied ? <Check size={12} /> : <Copy size={12} />}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>
        </div>
        <div
          className={`osc-display${display === 'Error' ? ' is-error' : ''}`}
          aria-live="polite"
        >
          {display}
        </div>
      </div>

      <div className="osc-grid">
        <button type="button" className="osc-key is-clear" onClick={handleClear} title="Clear (C / Del)">C</button>
        <button type="button" className="osc-key is-fn" onClick={handleBackspace} aria-label="Backspace" title="Backspace">
          <Delete size={16} />
        </button>
        <button type="button" className="osc-key is-fn" onClick={handlePercent} title="Percent (%)">%</button>
        <button type="button" className="osc-key is-op" onClick={() => handleOperator('/')} aria-label="Divide" title="Divide (/)">÷</button>

        <button type="button" className="osc-key" onClick={() => handleDigit('7')}>7</button>
        <button type="button" className="osc-key" onClick={() => handleDigit('8')}>8</button>
        <button type="button" className="osc-key" onClick={() => handleDigit('9')}>9</button>
        <button type="button" className="osc-key is-op" onClick={() => handleOperator('*')} aria-label="Multiply" title="Multiply (*)">×</button>

        <button type="button" className="osc-key" onClick={() => handleDigit('4')}>4</button>
        <button type="button" className="osc-key" onClick={() => handleDigit('5')}>5</button>
        <button type="button" className="osc-key" onClick={() => handleDigit('6')}>6</button>
        <button type="button" className="osc-key is-op" onClick={() => handleOperator('-')} aria-label="Subtract" title="Subtract (-)">−</button>

        <button type="button" className="osc-key" onClick={() => handleDigit('1')}>1</button>
        <button type="button" className="osc-key" onClick={() => handleDigit('2')}>2</button>
        <button type="button" className="osc-key" onClick={() => handleDigit('3')}>3</button>
        <button type="button" className="osc-key is-op" onClick={() => handleOperator('+')} aria-label="Add" title="Add (+)">+</button>

        <button type="button" className="osc-key is-zero" onClick={() => handleDigit('0')}>0</button>
        <button type="button" className="osc-key" onClick={() => handleDigit('.')}>.</button>
        <button type="button" className="osc-key is-eq" onClick={handleEquals} aria-label="Equals" title="Calculate (Enter / =)">=</button>
      </div>
    </div>
  );
}
