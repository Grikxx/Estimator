import { useEffect, useMemo, useState } from 'react';
import { Copy, FileText, Plus, Search, Trash2, Printer, ArrowRightLeft } from 'lucide-react';
import { getAllBills, deleteBill, getProfile, saveBill } from '../store';
import { belongsToProfile, formatCurrency } from '../utils';
import { toast } from './Toast';
import { confirmAction } from './ConfirmModal';
import PageHeader from './PageHeader';

const amount = (b) => Number(b?.data?.totals?.grandTotal ?? b?.data?.grandTotal ?? b?.total ?? 0) || 0;
const dueDate = (b) => b?.data?.details?.validUntil || b?.validUntil || '';

export default function QuotationsView({ onNew, onEdit, onDuplicate, onPrint, onConvert }) {
  const [bills, setBills] = useState([]);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const reload = async () => {
    try {
      const [all, profile] = await Promise.all([getAllBills(), getProfile().catch(() => null)]);
      setBills((all || []).filter(b => belongsToProfile(b, profile) && (b.invoiceType || b.data?.invoiceType) === 'quotation'));
    } catch { toast('Could not load quotations', 'error'); }
  };
  useEffect(() => { reload(); const changed = () => reload(); window.addEventListener('fgsb:data-saved', changed); window.addEventListener('marg:quotation-changed', changed); return () => { window.removeEventListener('fgsb:data-saved', changed); window.removeEventListener('marg:quotation-changed', changed); }; }, []);
  const rows = useMemo(() => bills.filter(b => {
    const d = b.date || b.data?.date || '';
    const hay = `${b.clientName || b.client?.name || b.data?.client?.name || ''} ${b.invoiceNumber || ''}`.toLowerCase();
    const st = String(b.quotationStatus || b.data?.quotationStatus || 'draft').toLowerCase();
    return (!search || hay.includes(search.toLowerCase())) && (status === 'all' || st === status) && (!from || d >= from) && (!to || d <= to);
  }).sort((a,b) => String(b.date || '').localeCompare(String(a.date || ''))), [bills, search, status, from, to]);
  const remove = async (bill) => {
    if (!await confirmAction({ title: `Delete quotation ${bill.invoiceNumber || ''}?`, message: 'This removes the quotation permanently.', confirmLabel: 'Delete', tone: 'danger' })) return;
    try { await deleteBill(bill.id); toast('Quotation deleted', 'success'); reload(); }
    catch { toast('Could not delete quotation', 'error'); }
  };
  return <div className="dashboard-container marg-quotations">
    <PageHeader title="Quotations / Estimates" subtitle={`${rows.length} quotation${rows.length === 1 ? '' : 's'}`} />
    <div className="marg-toolbar">
      <label className="marg-search"><Search size={14}/><input autoFocus value={search} onChange={e => setSearch(e.target.value)} placeholder="Search party or quotation no." aria-label="Search quotations" /></label>
      <select value={status} onChange={e => setStatus(e.target.value)} aria-label="Quotation status"><option value="all">All statuses</option>{['draft','sent','accepted','rejected'].map(x => <option key={x} value={x}>{x[0].toUpperCase()+x.slice(1)}</option>)}</select>
      <label>From <input type="date" value={from} onChange={e => setFrom(e.target.value)} /></label><label>To <input type="date" value={to} onChange={e => setTo(e.target.value)} /></label>
      <button className="marg-primary" onClick={onNew}><Plus size={14}/> New quotation</button>
    </div>
    <div className="marg-table-wrap"><table className="marg-table"><thead><tr><th>No.</th><th>Date</th><th>Party</th><th>Valid through</th><th>Status</th><th className="num">Total</th><th>Actions</th></tr></thead><tbody>
      {rows.length ? rows.map((b, i) => <tr key={b.id} tabIndex={0} onDoubleClick={() => onEdit(b)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); onEdit(b); } }} className={i === 0 ? 'marg-row-first' : ''}>
        <td>{b.invoiceNumber || '—'}</td><td>{b.invoiceDate || b.date || b.data?.details?.invoiceDate || '—'}</td><td>{b.clientName || b.client?.name || b.data?.client?.name || 'Cash Customer'}</td><td>{dueDate(b) || '—'}</td><td>{b.quotationStatus || b.data?.quotationStatus || 'Draft'}</td><td className="num">{formatCurrency(amount(b), b.currency || b.data?.invoiceOptions?.currency || 'INR')}</td>
        <td className="marg-actions"><button title="Modify" onClick={() => onEdit(b)}>Modify</button><button title="Duplicate" onClick={() => onDuplicate(b)}><Copy size={13}/></button><button title="Print / PDF" onClick={() => onPrint(b)}><Printer size={13}/></button><button title="Convert to Bill" onClick={() => onConvert(b)}><ArrowRightLeft size={13}/></button><button title="Delete" onClick={() => remove(b)}><Trash2 size={13}/></button><select aria-label={`Set quotation status ${b.invoiceNumber}`} value={String(b.quotationStatus || b.data?.quotationStatus || 'draft').toLowerCase()} onChange={async e => { const status = e.target.value; try { await saveBill({ ...b, quotationStatus: status, data: { ...b.data, quotationStatus: status } }, { overwrite: true }); reload(); } catch { toast('Could not update quotation status', 'error'); } }}><option value="draft">Draft</option><option value="sent">Sent</option><option value="accepted">Accepted</option><option value="rejected">Rejected</option></select></td>
      </tr>) : <tr><td colSpan="7" className="marg-empty"><FileText size={26}/><span>No quotations match. Press New quotation to create one.</span></td></tr>}
    </tbody></table></div>
    <div className="marg-hintbar">Enter Modify&nbsp;&nbsp; Esc Back&nbsp;&nbsp; Alt+E Quotations&nbsp;&nbsp; F1 Company&nbsp;&nbsp; Ctrl+L Party</div>
  </div>;
}
