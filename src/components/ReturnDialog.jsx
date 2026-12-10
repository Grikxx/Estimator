// Sales return / RTO dialog: defaults to Customer Return / Sales Return so it
// works smoothly for walk-in, retail, B2B, and online/RTO sellers alike.
// Lets the user pick return type, quantity per item (up to remaining returnable),
// item condition (Good -> restocks, Damaged/Wrong/Used/Missing/Lost -> no restock),
// and optional reason/notes, with Enter + Arrow key grid navigation.
import { useMemo, useRef, useState } from 'react';
import EditDialog from './EditDialog';
import ComboInput from './ComboInput';
import { toast } from './Toast';
import { formatShortDate } from '../utils';
import {
  returnLines,
  returnDraft,
  RETURN_CONDITIONS,
  RETURN_CONDITION_TIP,
  RETURN_TYPE_OPTIONS,
  RETURN_REASONS,
} from '../utils/returns';
import { handleGridKeyDown } from '../utils/gridNav';

export default function ReturnDialog({ found, onClose, onMake }) {
  const { bill, creditNotes } = found;
  const lines = useMemo(() => returnLines(bill, creditNotes), [bill, creditNotes]);
  const [type, setType] = useState('customer');
  const [picks, setPicks] = useState(() => lines.map((l) => ({ qty: l.left, condition: 'Good' })));
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  const reasonRef = useRef(null);

  const setPick = (i, patch) => setPicks((all) => all.map((p, j) => (j === i ? { ...p, ...patch } : p)));
  const hasReturnable = lines.some((l) => l.left > 0);
  const firstReturnableIdx = lines.findIndex((l) => l.left > 0);

  const applyAllCondition = (condition) => {
    setPicks((all) => all.map((p, i) => (lines[i]?.goods && lines[i]?.left > 0 ? { ...p, condition } : p)));
  };

  const make = () => {
    if (!hasReturnable) {
      toast('All items on this invoice have already been returned', 'info');
      return;
    }
    const clean = picks.map((p, i) => ({
      ...p,
      qty: Math.min(lines[i].left, Math.max(0, Number(p.qty) || 0)),
    }));
    if (!clean.some((p) => p.qty > 0)) {
      toast('Enter return quantity for at least one item', 'warning');
      return;
    }
    onMake(returnDraft(bill, type || 'customer', clean, { reason, note }));
  };

  const d = bill.data?.details || {};
  const metaParts = [
    bill.clientName,
    bill.invoiceDate && formatShortDate(bill.invoiceDate),
    d.buyerOrderNo && `Order ${d.buyerOrderNo}`,
    d.dispatchDocNo && `AWB ${d.dispatchDocNo}`,
  ].filter(Boolean);

  return (
    <EditDialog
      title={`Sales Return · ${bill.invoiceNumber}`}
      help="dashboard#returns-and-rto"
      onClose={onClose}
      onSave={make}
      saveLabel="Make credit note"
      saveTitle="Open the credit note with these returned items, to review and save"
    >
      {metaParts.length > 0 && (
        <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginBottom: '0.5rem' }}>
          {metaParts.join(' · ')}
        </div>
      )}

      <div role="radiogroup" aria-label="Type of return" style={{ display: 'flex', gap: '0.9rem 1.25rem', flexWrap: 'wrap', marginBottom: '0.65rem' }}>
        {RETURN_TYPE_OPTIONS.map((opt) => (
          <label
            key={opt.id}
            title={opt.tip}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontWeight: 600, fontSize: '0.85rem', cursor: 'pointer' }}
          >
            <input
              type="radio"
              name="return-type"
              value={opt.id}
              checked={type === opt.id}
              onChange={() => setType(opt.id)}
            />
            {opt.label}
          </label>
        ))}
      </div>

      {!hasReturnable && (
        <div className="notice notice-info" role="status" style={{ padding: '0.5rem 0.75rem', borderRadius: 6, marginBottom: '0.65rem', fontSize: '0.82rem' }}>
          All quantities from invoice {bill.invoiceNumber} have already been returned on earlier credit notes.
        </div>
      )}

      <div className="table-scroll">
        <table className="data-table" style={{ minWidth: 0 }}>
          <thead>
            <tr>
              <th>Item</th>
              <th style={{ textAlign: 'right' }}>Sold</th>
              <th style={{ textAlign: 'right' }}>Returned</th>
              <th style={{ textAlign: 'right' }}>Remaining</th>
              <th style={{ textAlign: 'right' }}>Return qty</th>
              <th>Condition</th>
            </tr>
          </thead>
          <tbody
            onKeyDown={(e) => handleGridKeyDown(e, {
              rowSelector: 'tr',
              gridSelector: 'tbody',
              canAddRow: false,
              onEndOfGrid: () => reasonRef.current?.focus?.(),
            })}
          >
            {lines.map((l, i) => {
              const cond = picks[i]?.condition || 'Good';
              const restocks = cond === 'Good';
              return (
                <tr key={`${l.id ?? ''}-${i}`}>
                  <td style={{ whiteSpace: 'normal' }}>{l.name || '(no name)'}</td>
                  <td style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{l.sold}</td>
                  <td style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums', color: 'var(--text-muted)' }}>
                    {l.returned > 0 ? l.returned : '—'}
                  </td>
                  <td style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums', fontWeight: 600 }}>
                    {l.left}
                  </td>
                  <td style={{ textAlign: 'right' }}>
                    {l.left > 0 ? (
                      <input
                        type="number"
                        className="form-input"
                        data-grid-col="qty"
                        data-autofocus={i === firstReturnableIdx ? '' : undefined}
                        min="0"
                        max={l.left}
                        step="any"
                        style={{ width: '5.5rem', textAlign: 'right' }}
                        value={picks[i].qty}
                        onFocus={(e) => e.target.select()}
                        onChange={(e) => setPick(i, { qty: e.target.value })}
                        aria-label={`Return quantity of ${l.name || 'this item'}`}
                        title={`Up to ${l.left}. Enter 0 if this item is not returned.`}
                      />
                    ) : (
                      <span style={{ color: 'var(--text-muted)', fontSize: '0.78rem' }} title="All sold quantity already returned">
                        All returned
                      </span>
                    )}
                  </td>
                  <td>
                    {l.goods && l.left > 0 ? (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                        <select
                          className="form-input line-item-condition"
                          data-grid-col="condition"
                          value={cond}
                          title={RETURN_CONDITION_TIP}
                          aria-label={`Condition of ${l.name || 'this item'}`}
                          onChange={(e) => setPick(i, { condition: e.target.value })}
                        >
                          {RETURN_CONDITIONS.map(([value, label]) => (
                            <option key={value} value={value}>{label}</option>
                          ))}
                        </select>
                        <small style={{ fontSize: '0.7rem', whiteSpace: 'nowrap', color: restocks ? 'var(--success, #059669)' : 'var(--warn-text, #b45309)' }}>
                          {restocks ? 'Restocks' : 'No restock'}
                        </small>
                      </div>
                    ) : (
                      <span style={{ color: 'var(--text-muted)', fontSize: '0.78rem' }}>
                        {l.left > 0 ? 'Non-stock' : '—'}
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {hasReturnable && lines.some((l) => l.goods && l.left > 0) && (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap', marginTop: '0.5rem' }}>
          <span style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
            Tip: Use Enter or Arrow keys to move across Qty and Condition cells.
          </span>
          {type === 'defective' && (
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => applyAllCondition('Damaged')}>
              Set all Damaged
            </button>
          )}
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.6rem', marginTop: '0.65rem' }}>
        <div className="form-group">
          <label className="form-label" htmlFor="return-reason">Return reason (optional)</label>
          <ComboInput
            ref={reasonRef}
            id="return-reason"
            className="form-input"
            options={RETURN_REASONS}
            listLabel="Common return reasons"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g. Defective, Customer changed mind"
            maxLength={120}
          />
        </div>
        <div className="form-group">
          <label className="form-label" htmlFor="return-note">Notes (optional)</label>
          <input
            id="return-note"
            type="text"
            className="form-input"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="e.g. Refund by UPI, replacement sent"
            maxLength={500}
          />
        </div>
      </div>

      <p style={{ margin: '0.35rem 0 0', fontSize: '0.78rem', color: 'var(--text-muted)' }}>
        Only <strong>Good</strong> items go back into stock. Damaged, wrong, used, missing, or lost items are credited without restocking (and can be tracked as claims in the Returns tab).
      </p>
    </EditDialog>
  );
}
