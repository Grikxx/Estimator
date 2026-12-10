// Sales Returns & Credit Notes tab on the Dashboard (always available).
// Features a prominent "+ New Sales Return" workflow with an invoice picker
// (search by invoice #, client name, phone, date), unified listing of all
// sales returns and credit notes, summary cards (Total Returns, Return Value,
// Restocked Good vs Damaged/Loss, Open Claims), period/type/claim filters,
// View/Preview, Edit/Open, Print/PDF, and marketplace/courier claim tracking.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Edit3, Eye, FileWarning, Plus, Printer, Search, Undo2, X } from 'lucide-react';
import EditDialog from './EditDialog';
import TableExport from './TableExport';
import HelpButton from './HelpButton';
import { toast } from './Toast';
import { saveBill } from '../store';
import { formatCurrency, formatShortDate, getFYOptions, localToday } from '../utils';
import { periodRange } from '../utils/period';
import {
  allReturnsReport,
  findReturnableInvoices,
  cleanClaim,
  claimStatusLabel,
  CLAIM_STATUSES,
  RETURN_TYPE_OPTIONS,
  returnTypeLabel,
} from '../utils/returns';

const money = (n) => formatCurrency(Number(n) || 0, 'INR');
const muted = { color: 'var(--text-muted)' };

function ClaimDialog({ row, onClose, onSaved }) {
  const [form, setForm] = useState(() => ({
    status: 'to-file',
    party: row.party,
    ticketId: '',
    amount: row.notGood || '',
    received: '',
    filedOn: '',
    settledOn: '',
    note: '',
    ...(row.cn.data?.details?.returnClaim || {}),
  }));
  const [saving, setSaving] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const save = async () => {
    setSaving(true);
    try {
      const { cn } = row;
      // Only the claim changes: items, totals and stock record stay as saved.
      await saveBill({ ...cn, data: { ...cn.data, details: { ...cn.data.details, returnClaim: cleanClaim(form) } } }, { overwrite: true });
      toast('Claim saved', 'success');
      onSaved();
    } catch (err) {
      toast(`Could not save the claim: ${err?.message || 'please try again'}`, 'error');
      setSaving(false);
    }
  };
  const field = (k, label, props = {}, wide = false) => (
    <div className={`form-group${wide ? ' ed-wide' : ''}`}>
      <label className="form-label" htmlFor={`claim-${k}`}>{label}</label>
      <input id={`claim-${k}`} className="form-input" value={form[k] ?? ''} onChange={set(k)} {...props} />
    </div>
  );
  return (
    <EditDialog title={`Claim for ${row.number}`} help="dashboard#returns-and-rto" saving={saving} onSave={save} onClose={onClose}>
      <div className="ed-grid">
        <div className="form-group">
          <label className="form-label" htmlFor="claim-status">Status</label>
          <select id="claim-status" className="form-input" value={form.status} onChange={set('status')} title="Where the claim is: To be filed, Filed, Approved or Rejected">
            {CLAIM_STATUSES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </div>
        {field('party', 'Marketplace / courier', { maxLength: 80, placeholder: 'e.g. Flipkart, Delhivery', title: 'Who the claim is filed with' })}
        {field('ticketId', 'Ticket ID', { maxLength: 80, placeholder: 'e.g. SPF claim or case number', title: "The marketplace's or courier's ticket, case or claim number" })}
        {field('amount', 'Claim amount (₹)', { type: 'number', min: 0, step: 'any', title: 'What you asked for. To start: the value of the items that did not come back Good' })}
        {field('received', 'Amount received (₹)', { type: 'number', min: 0, step: 'any', title: 'What was paid to you for this claim so far' })}
        {field('filedOn', 'Filed on', { type: 'date', title: 'The day you filed the claim. Days pending count from here' })}
        {field('settledOn', 'Settled on', { type: 'date', title: 'The day it was approved or rejected' })}
        <div className="form-group ed-wide">
          <label className="form-label" htmlFor="claim-note">Note, video or photo links</label>
          <textarea
            id="claim-note"
            className="form-input"
            rows={3}
            maxLength={1000}
            value={form.note ?? ''}
            onChange={set('note')}
            placeholder="e.g. packing video: https://..."
            title="Anything to remember: the packing or unboxing video link, photos, what support said"
          />
        </div>
      </div>
      <p style={{ margin: 0, fontSize: '0.78rem', ...muted }}>Saving the claim does not change the credit note, its GST or the stock.</p>
    </EditDialog>
  );
}

function InvoicePickerModal({ bills, onSelect, onClose }) {
  const [query, setQuery] = useState('');
  const searchRef = useRef(null);
  const downOnOverlay = useRef(false);

  useEffect(() => {
    searchRef.current?.focus();
    const onKey = (e) => {
      if (e.key === 'Escape' && !e.defaultPrevented) {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const candidates = useMemo(() => findReturnableInvoices(bills, query), [bills, query]);

  return (
    <div
      className="modal-overlay mc-overlay"
      onMouseDown={(e) => { downOnOverlay.current = e.target === e.currentTarget; }}
      onClick={(e) => { if (downOnOverlay.current && e.target === e.currentTarget) onClose(); }}
    >
      <div className="modal-content mc-dialog" role="dialog" aria-modal="true" aria-labelledby="return-picker-title" style={{ maxWidth: 760 }}>
        <div className="mc-head">
          <h3 id="return-picker-title" className="mc-title">
            <Undo2 size={17} /> New Sales Return — Choose Invoice
          </h3>
          <button type="button" className="mc-close" onClick={onClose} aria-label="Close" title="Close (Esc)"><X size={18} /></button>
        </div>
        <div className="mc-body">
          <div className="search-box" style={{ marginBottom: '0.75rem' }}>
            <Search size={16} className="search-icon" />
            <input
              ref={searchRef}
              type="text"
              className="search-input"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by invoice #, client name, phone, date, order or AWB..."
              aria-label="Search invoices for sales return"
            />
          </div>

          {candidates.length === 0 ? (
            <div className="empty-state" style={{ padding: '2rem 1rem' }}>
              <FileWarning size={34} />
              <p>{query.trim() ? 'No matching active sales invoices found.' : 'No active sales invoices available to return yet.'}</p>
            </div>
          ) : (
            <div className="table-scroll" style={{ maxHeight: '55vh' }}>
              <table className="data-table" style={{ minWidth: 0 }}>
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Invoice #</th>
                    <th>Client</th>
                    <th style={{ textAlign: 'right' }}>Total</th>
                    <th>Return status</th>
                    <th className="col-center">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {candidates.map((item) => {
                    const { bill, totalSold, totalReturned, totalLeft } = item;
                    const phone = bill.clientPhone || bill.data?.client?.phone || '';
                    const cur = bill.currency || bill.data?.invoiceOptions?.currency || 'INR';
                    const fullyReturned = totalSold > 0 && totalLeft <= 0;
                    return (
                      <tr key={bill.id || bill.invoiceNumber}>
                        <td>{formatShortDate(bill.invoiceDate)}</td>
                        <td><span className="invoice-badge">{bill.invoiceNumber}</span></td>
                        <td style={{ whiteSpace: 'normal' }}>
                          {bill.clientName || '—'}
                          {phone && <small style={{ display: 'block', ...muted }}>{phone}</small>}
                        </td>
                        <td style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums', fontWeight: 600 }}>
                          {formatCurrency(Number(bill.totalAmount) || 0, cur)}
                        </td>
                        <td style={{ fontSize: '0.78rem' }}>
                          {fullyReturned ? (
                            <span style={{ color: 'var(--text-muted)' }}>Fully returned ({totalReturned}/{totalSold})</span>
                          ) : totalReturned > 0 ? (
                            <span style={{ color: 'var(--warn-text, #b45309)', fontWeight: 600 }}>{totalReturned} of {totalSold} returned ({totalLeft} left)</span>
                          ) : (
                            <span style={{ color: 'var(--success, #059669)' }}>Returnable</span>
                          )}
                        </td>
                        <td className="col-center">
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            disabled={fullyReturned}
                            onClick={() => onSelect({ bill, creditNotes: item.creditNotes })}
                            title={fullyReturned ? 'All items on this invoice are already returned' : `Create sales return for ${bill.invoiceNumber}`}
                          >
                            <Undo2 size={13} /> Return
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
        <div className="mc-foot">
          <span style={{ fontSize: '0.78rem', ...muted }}>Pick any Tax Invoice or Bill of Supply to select returned items and quantities.</span>
          <button type="button" className="btn btn-secondary" onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  );
}

const claimText = (r) => (r.claim ? `${claimStatusLabel(r.claim.status)}${r.open && r.days ? ` · ${r.days} day${r.days === 1 ? '' : 's'}` : ''}` : '—');

export default function ReturnsView({ bills, onOpen, onPreview, onPrint, onStartReturn, onSaved, rtoOn = false }) {
  const fyOptions = useMemo(() => getFYOptions(), []);
  const [period, setPeriod] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [claimFilter, setClaimFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState(null);
  const [showPicker, setShowPicker] = useState(false);

  const today = localToday();
  const range = useMemo(() => periodRange(period), [period]);
  const report = useMemo(() => allReturnsReport(bills, range, today), [bills, range, today]);
  const periodLabel = period === 'all' ? 'All time' : (fyOptions.find((f) => f.value === period)?.label || (period === 'this-month' ? 'This month' : 'Last month'));

  const qNorm = query.trim().toLowerCase();
  const rows = report.rows
    .filter((r) => typeFilter === 'all' || r.type === typeFilter)
    .filter((r) => claimFilter === 'all' || (claimFilter === 'open' ? r.open : claimFilter === 'none' ? !r.claim : r.claim?.status === claimFilter))
    .filter((r) => {
      if (!qNorm) return true;
      const hay = [r.number, r.invoiceRef, r.clientName, r.orderNo, r.awb, r.party, r.reason, r.note].join(' ').toLowerCase();
      return hay.includes(qNorm);
    })
    .sort((a, b) => String(b.date).localeCompare(String(a.date)));

  const showClaimsSection = rtoOn || report.openClaims.length > 0 || report.received > 0 || report.notGood > 0;
  const tiles = [
    ['Total Returns', String(report.totalCount), 'Total sales returns and credit notes in this period'],
    ['Return Value', money(report.totalValue), 'Total value credited across all sales returns and credit notes'],
    ['Restocked (Good)', money(report.restockedValue), 'Value of Good items returned and added back into sellable stock'],
    ['Damaged / Loss', money(report.notGood), 'Value of damaged, wrong, used, missing or lost items (not restocked)'],
    ...(showClaimsSection ? [
      ['Claims Received', money(report.received), 'Money recovered on marketplace or courier claims'],
      ['Open Claims', String(report.openClaims.length), 'Claims to be filed, filed, or approved with balance pending'],
    ] : []),
  ];

  const hasAnyParty = report.byParty.some((p) => p.name !== 'Not given');

  return (
    <div style={{ padding: '0.5rem 1.25rem 1.25rem' }}>
      <div className="filters-bar" style={{ padding: 0, alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => setShowPicker(true)}
          title="Select a sales invoice and create a sales return / credit note"
        >
          <Plus size={16} /> New Sales Return
        </button>

        <div className="search-box" style={{ minWidth: 190, flex: '1 1 200px', maxWidth: 280 }}>
          <Search size={15} className="search-icon" />
          <input
            type="text"
            className="search-input"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter returns (CN #, invoice, client...)"
            aria-label="Filter returns"
          />
        </div>

        <select className="filter-select" value={period} onChange={(e) => setPeriod(e.target.value)} aria-label="Period" title="The period the figures and the list cover (by credit note date)">
          <option value="all">All time</option>
          <option value="this-month">This month</option>
          <option value="last-month">Last month</option>
          {fyOptions.map((f) => <option key={f.value} value={f.value}>{f.label}</option>)}
        </select>

        <select className="filter-select" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} aria-label="Return type" title="Filter by return type">
          <option value="all">All return types</option>
          {RETURN_TYPE_OPTIONS.map((t) => <option key={t.id} value={t.id}>{t.shortLabel}</option>)}
          <option value="manual">Credit Note (manual)</option>
        </select>

        <select className="filter-select" value={claimFilter} onChange={(e) => setClaimFilter(e.target.value)} aria-label="Claim" title="Filter by claim status">
          <option value="all">Any claim</option>
          <option value="open">Open claims</option>
          {CLAIM_STATUSES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          <option value="none">No claim needed</option>
        </select>

        <HelpButton title="Sales Returns and RTO" doc="dashboard#returns-and-rto" size={16} />

        <div style={{ marginLeft: 'auto' }}>
          <TableExport
            title="Sales Returns & Credit Notes"
            subtitle={periodLabel}
            filename={`Returns-${periodLabel}`}
            landscape
            headers={['Date', 'Credit note', 'Client', 'Against invoice', 'Order ID', 'AWB', 'Type', 'Value', 'Restocked (Good)', 'Damaged / Loss', 'Claim', 'Received', 'Reason']}
            rows={rows.map((r) => [
              r.date, r.number, r.clientName, r.invoiceRef, r.orderNo, r.awb, r.typeLabel,
              r.value, r.restockedValue, r.notGood, r.claim ? claimStatusLabel(r.claim.status) : '', r.received, r.reason,
            ])}
          />
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '0.6rem', margin: '0.75rem 0' }}>
        {tiles.map(([label, value, tip]) => (
          <div key={label} title={tip} style={{ border: '1px solid var(--border)', borderRadius: 8, padding: '0.55rem 0.75rem', background: 'var(--bg-secondary, transparent)' }}>
            <div style={{ fontSize: '0.74rem', ...muted }}>{label}</div>
            <strong style={{ fontSize: '0.98rem', fontVariantNumeric: 'tabular-nums' }}>{value}</strong>
          </div>
        ))}
      </div>

      {rows.length === 0 ? (
        <div className="empty-state">
          <FileWarning size={40} />
          <p>No sales returns or credit notes for this period and filter.</p>
          <button type="button" className="btn btn-primary" onClick={() => setShowPicker(true)}>
            <Plus size={16} /> New Sales Return
          </button>
        </div>
      ) : (
        <div className="table-scroll">
          <table className="data-table" style={{ minWidth: 0 }}>
            <thead>
              <tr>
                <th>Date</th>
                <th>Credit Note</th>
                <th>Client</th>
                <th>Against Invoice</th>
                <th>Type</th>
                <th style={{ textAlign: 'right' }}>Value</th>
                <th>Stock / Condition</th>
                <th>Claim</th>
                <th className="col-center">Actions</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.cn.id || r.number}>
                  <td>{formatShortDate(r.date)}</td>
                  <td><span className="invoice-badge">{r.number}</span></td>
                  <td style={{ whiteSpace: 'normal' }}>{r.clientName || '—'}</td>
                  <td style={{ whiteSpace: 'normal' }}>
                    {r.invoiceRef || '—'}
                    {(r.orderNo || r.awb) && (
                      <small style={{ display: 'block', ...muted }}>{[r.orderNo, r.awb].filter(Boolean).join(' · ')}</small>
                    )}
                    {r.reason && (
                      <small style={{ display: 'block', ...muted }}>{r.reason}</small>
                    )}
                  </td>
                  <td><span className="type-badge">{r.typeLabel}</span></td>
                  <td style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums', fontWeight: 600 }}>{money(r.value)}</td>
                  <td style={{ fontSize: '0.8rem' }}>
                    {r.notGood > 0 ? (
                      <>
                        {r.restockedValue > 0 && <div style={{ color: 'var(--success, #059669)' }}>Restocked {money(r.restockedValue)}</div>}
                        <div style={{ color: 'var(--warn-text, #b45309)' }}>Not restocked {money(r.notGood)}</div>
                      </>
                    ) : (
                      <span style={{ color: 'var(--success, #059669)' }}>Restocked (Good)</span>
                    )}
                  </td>
                  <td style={{ color: r.open && r.days > 30 ? 'var(--danger, #dc2626)' : undefined, fontSize: '0.82rem' }}>
                    {claimText(r)}
                  </td>
                  <td className="col-center" style={{ whiteSpace: 'nowrap' }}>
                    <div className="table-actions" style={{ justifyContent: 'center' }}>
                      {onPreview && (
                        <button type="button" className="icon-btn icon-btn-blue" onClick={() => onPreview(r.cn)} title={`View / Print / PDF ${r.number}`} aria-label={`View ${r.number}`}>
                          <Eye size={15} />
                        </button>
                      )}
                      <button type="button" className="icon-btn icon-btn-blue" onClick={() => onOpen(r.cn)} title={`Open & edit ${r.number}`} aria-label={`Open ${r.number}`}>
                        <Edit3 size={15} />
                      </button>
                      {onPrint && (
                        <button type="button" className="icon-btn icon-btn-blue" onClick={() => onPrint(r.cn)} title={`Print / PDF ${r.number}`} aria-label={`Print ${r.number}`}>
                          <Printer size={15} />
                        </button>
                      )}
                      {(r.claim || r.type === 'rto' || rtoOn) && (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => setEditing(r)}
                          title="Track claim with marketplace or courier: status, ticket ID, amounts, dates and video links"
                        >
                          Claim
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {report.byProduct.length > 0 && (
        <details style={{ marginTop: '1rem' }}>
          <summary title="Returned quantity and value of each product in this period" style={{ cursor: 'pointer', fontWeight: 600 }}>
            By product ({report.byProduct.length})
          </summary>
          <div style={{ margin: '0.5rem 0' }}>
            <TableExport
              title="Returns by product"
              subtitle={periodLabel}
              filename={`Returns-by-product-${periodLabel}`}
              headers={['Product', 'Good qty (restocked)', 'Damaged / not good qty', 'Total value', 'Damaged / Loss value']}
              rows={report.byProduct.map((p) => [p.name, p.goodQty, p.notGoodQty, p.value, p.notGood])}
            />
          </div>
          <div className="table-scroll">
            <table className="data-table" style={{ minWidth: 0 }}>
              <thead>
                <tr>
                  <th>Product</th>
                  <th style={{ textAlign: 'right' }}>Good qty (restocked)</th>
                  <th style={{ textAlign: 'right' }}>Not good qty</th>
                  <th style={{ textAlign: 'right' }}>Return value</th>
                  <th style={{ textAlign: 'right' }}>Damaged / Loss</th>
                </tr>
              </thead>
              <tbody>
                {report.byProduct.map((p) => (
                  <tr key={p.name}>
                    <td style={{ whiteSpace: 'normal' }}>{p.name}</td>
                    <td style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{p.goodQty}</td>
                    <td style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{p.notGoodQty}</td>
                    <td style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{money(p.value)}</td>
                    <td style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{money(p.notGood)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      )}

      {(hasAnyParty || rtoOn) && report.byParty.length > 0 && (
        <details style={{ marginTop: '0.75rem' }}>
          <summary title="Returns for each marketplace or courier (the invoice's Dispatched Through), with the loss" style={{ cursor: 'pointer', fontWeight: 600 }}>
            By marketplace / courier ({report.byParty.length})
          </summary>
          <div style={{ margin: '0.5rem 0' }}>
            <TableExport
              title="Returns by marketplace or courier"
              subtitle={periodLabel}
              filename={`Returns-by-marketplace-${periodLabel}`}
              headers={['Marketplace / courier', 'RTOs', 'Customer returns', 'Defective', 'Value', 'Not Good', 'Claims received', 'Loss']}
              rows={report.byParty.map((p) => [p.name, p.rto, p.customer, p.defective || 0, p.value, p.notGood, p.received, p.loss])}
            />
          </div>
          <div className="table-scroll">
            <table className="data-table" style={{ minWidth: 0 }}>
              <thead>
                <tr>
                  <th>Marketplace / courier</th>
                  <th>RTOs</th>
                  <th>Sales returns</th>
                  <th>Value</th>
                  <th>Not Good</th>
                  <th>Claims received</th>
                  <th>Loss</th>
                </tr>
              </thead>
              <tbody>
                {report.byParty.map((p) => (
                  <tr key={p.name}>
                    <td>{p.name}</td>
                    <td>{p.rto}</td>
                    <td>{(p.customer || 0) + (p.defective || 0) + (p.manual || 0)}</td>
                    <td>{money(p.value)}</td>
                    <td>{money(p.notGood)}</td>
                    <td>{money(p.received)}</td>
                    <td>{money(p.loss)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      )}

      {(report.openClaims.length > 0 || rtoOn) && (
        <details style={{ marginTop: '0.75rem' }}>
          <summary title="Claims still waiting, the oldest first" style={{ cursor: 'pointer', fontWeight: 600 }}>
            Open claims ({report.openClaims.length})
          </summary>
          <div style={{ margin: '0.5rem 0' }}>
            <TableExport
              title="Open claims"
              subtitle={periodLabel}
              filename={`Open-claims-${periodLabel}`}
              headers={['Credit note', 'Date', 'Type', 'Marketplace / courier', 'Status', 'Ticket ID', 'Claim amount', 'Received', 'Days pending']}
              rows={report.openClaims.map((r) => [
                r.number, r.date, returnTypeLabel(r.type === 'manual' ? '' : r.type),
                r.party, claimStatusLabel(r.claim.status), r.claim.ticketId || '',
                Number(r.claim.amount) || 0, r.received, r.days,
              ])}
            />
          </div>
          <div className="table-scroll">
            <table className="data-table" style={{ minWidth: 0 }}>
              <thead>
                <tr>
                  <th>Credit note</th>
                  <th>Marketplace / courier</th>
                  <th>Status</th>
                  <th>Ticket ID</th>
                  <th>Claim amount</th>
                  <th>Received</th>
                  <th>Days pending</th>
                </tr>
              </thead>
              <tbody>
                {report.openClaims.map((r) => (
                  <tr key={r.cn.id || r.number}>
                    <td>{r.number}</td>
                    <td>{r.party || '-'}</td>
                    <td>{claimStatusLabel(r.claim.status)}</td>
                    <td>{r.claim.ticketId || '-'}</td>
                    <td>{money(r.claim.amount)}</td>
                    <td>{money(r.received)}</td>
                    <td>{r.days}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      )}

      {showPicker && (
        <InvoicePickerModal
          bills={bills}
          onClose={() => setShowPicker(false)}
          onSelect={(found) => {
            setShowPicker(false);
            onStartReturn?.(found);
          }}
        />
      )}

      {editing && (
        <ClaimDialog
          row={editing}
          onClose={() => setEditing(null)}
          onSaved={() => { setEditing(null); onSaved(); }}
        />
      )}
    </div>
  );
}
