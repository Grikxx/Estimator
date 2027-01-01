import React, { useEffect, useRef, useState } from 'react'
import Picker from './Picker'
import DateInput from './DateInput'
import ReturnItems from './ReturnItems'
import { quotationTotals } from './quotation'
import ItemGrid from './ItemGrid'
import { blankLine } from './line'
import { calculate, displayDate, fixed, money } from './money'
import { cashTypes, nextDocumentNumber, quoteType, replay, saveDocument } from './engine'
import { lastSuppliedRates } from './reports'
import { validateMaster } from './masters'
import { today, financialYear } from './store'
export default function DocumentForm({ books, save, draft, cancel, onPrint, locks = [], portalClientId = '', lockApi = null }) {
    const initialDate = financialYear(today()) === books.settings.fy ? today() : books.settings.fy.split('-')[0] + '-04-01'
    const isQuoteDraft = draft.type === quoteType
    const [d, setD] = useState({ ...draft, gstRate: isQuoteDraft ? '0' : draft.gstRate, lines: draft.lines || [blankLine('0')], returnLines: draft.returnLines || [], date: draft.date || initialDate, validUntil: draft.validUntil || initialDate, dueDate: draft.dueDate || draft.date || initialDate, status: draft.status || 'draft', amount: draft.amount || '0', debit: draft.debit || (draft.type === 'Payment' ? '' : 'cash'), credit: draft.credit || (draft.type === 'Payment' ? 'cash' : ''), terms: draft.terms || 'Rates valid until the validity date. Subject to stock availability.' }), [error, setError] = useState(''), [busy, setBusy] = useState(false), [dirty, setDirty] = useState(false), [qc, setQc] = useState(null), [qcError, setQcError] = useState(''), [blockedLock, setBlockedLock] = useState(null), [activeRow, setActiveRow] = useState(null)
    const focusTarget = useRef(''), printRef = useRef(null), formRef = useRef(null), actionsRef = useRef(null)
    const patch = p => { setDirty(true); setD({ ...d, ...p }) }, cash = cashTypes.includes(d.type), quote = d.type === quoteType, needsParty = !cash && !d.partyId, companyId = books.settings.companyId, parties = books.parties.filter(x => x.companyId === companyId), items = books.items.filter(x => x.companyId === companyId)
    const stripEmptyRows = form => ({
        ...form,
        lines: (form.lines || []).filter(l => l.itemId),
        returnLines: (form.returnLines || []).filter(l => l.itemId)
    })
    const defaultItemTax = quote ? '0' : d.gstRate
    const autoSeriesNo = d.number || nextDocumentNumber(books, d.type, d.date)
    const liveOtherLock = d.id ? (locks || []).find(l => l.docId === d.id && l.clientId && l.clientId !== portalClientId) || null : null
    const activeBlock = blockedLock || liveOtherLock
    const lockApiRef = useRef(lockApi)
    useEffect(() => { lockApiRef.current = lockApi }, [lockApi])
    useEffect(() => {
        if (!draft.id || !lockApiRef.current) return
        let cancelled = false
        let acquired = false
        const acquireNow = async () => {
            try {
                await lockApiRef.current.acquire(draft.id, draft.number || '')
                if (!cancelled) { acquired = true; setBlockedLock(null) }
            } catch (e) {
                if (!cancelled) {
                    setBlockedLock(e.data?.lock || { user: 'another user', device: 'LAN' })
                    setError(e.message)
                }
            }
        }
        void acquireNow()
        const timer = setInterval(() => { if (acquired) void acquireNow() }, 30000)
        return () => {
            cancelled = true
            clearInterval(timer)
            if (acquired && lockApiRef.current) void lockApiRef.current.release(draft.id).catch(() => {})
        }
    }, [draft.id, draft.number])
    function openQc(type, name, extra = {}) {
        const companyState = books.companies.find(c => c.id === companyId)?.state || '27'
        setQcError('')
        setQc(type === 'parties' ? { type: 'parties', name, kind: 'Debtor', phone: '', gstin: '', state: companyState, address: 'Aligarh, Uttar Pradesh, India 202001' } : { type: 'items', name, rate: '', cost: '', mrp: '', tax: quote ? '0' : '5', code: '', batch: '', hsn: '', expiry: '', ...extra })
    }
    async function saveQc() {
        try {
            const id = crypto.randomUUID()
            const row = validateMaster(qc.type, { ...qc, id, companyId }, books)
            const nextBooks = qc.type === 'items' ? replay({ ...books, items: [...books.items, row] }) : { ...books, parties: [...books.parties, row] }
            await save(nextBooks)
            if (qc.type === 'parties') {
                setError(''); patch({ partyId: row.id, ...(d.type.endsWith('Return') ? { sourceId: undefined } : {}) })
            } else {
                const key = qc.target || 'lines', purchase = d.type.startsWith('Purchase')
                const updated = (d[key] || []).map((r, i) => i === qc.rowIndex ? { ...r, itemId: row.id, rate: fixed(row[purchase ? 'costPaise' : 'ratePaise'] || 0), mrp: fixed(row.mrpPaise || 0), tax: quote ? '0' : (d.gstRate !== undefined && d.gstRate !== '' ? d.gstRate : (row.tax || '0')), disc: row.returnDisc || '0', name: row.name, batch: row.batch, hsn: row.hsn, pack: row.pack, expiry: row.expiry } : r)
                patch({ [key]: updated })
            }
            setQc(null); setQcError('')
        } catch (e) { setQcError(e.message) }
    }
    let totals = null, mathError = ''; try { if (!cash) { const interstate = parties.find(p => p.id === d.partyId)?.state !== books.companies.find(c => c.id === companyId).state; totals = quote ? quotationTotals(d.lines, d.returnLines, interstate) : calculate(d.lines, interstate) } } catch (e) { mathError = e.message }
    useEffect(() => { if (!focusTarget.current) return; const prefix = focusTarget.current === 'return' ? 'Return Item ' : 'Item '; focusTarget.current = ''; const fields = document.querySelectorAll(`[aria-label^="${prefix}"]`); fields[fields.length - 1]?.focus() }, [d.lines.length, d.returnLines.length])
    useEffect(() => { if (cash || activeBlock) return; const add = () => { if (!d.partyId) { setError('Select a party first'); formRef.current?.querySelector('[aria-label="Party"]')?.focus(); return } setDirty(true); focusTarget.current = 'sale'; setD(current => ({ ...current, lines: [...(current.lines || []), blankLine(quote ? '0' : (current.gstRate !== undefined && current.gstRate !== '' ? current.gstRate : '0'))] })) }; window.addEventListener('marg-add-item', add); return () => window.removeEventListener('marg-add-item', add) }, [cash, quote, d.partyId, activeBlock])
    useEffect(() => { if (!quote || activeBlock) return; const add = () => { if (!d.partyId) { setError('Select a party first'); formRef.current?.querySelector('[aria-label="Party"]')?.focus(); return } setDirty(true); focusTarget.current = 'return'; setD(current => ({ ...current, lines: (current.lines || []).filter(l => l.itemId), returnLines: [...(current.returnLines || []), blankLine('0')] })) }; window.addEventListener('marg-return-item', add); return () => window.removeEventListener('marg-return-item', add) }, [quote, d.partyId, activeBlock])
    async function submit(e) { e.preventDefault(); if (activeBlock) { setError(`This bill is currently being updated by ${activeBlock.user} (${activeBlock.device}).`); return } if (needsParty) { setError('Select a party first'); formRef.current?.querySelector('[aria-label="Party"]')?.focus(); return } setBusy(true); try { const stripped = cash ? d : stripEmptyRows(d); if (!cash) setD(stripped); const clean = quote ? { ...stripped, validUntil: stripped.validUntil && stripped.validUntil >= stripped.date ? stripped.validUntil : stripped.date } : stripped; await save(saveDocument(books, clean)); setDirty(false); cancel() } catch (e) { setError(e.message) } finally { setBusy(false) } }
    async function saveAndPrint() {
        if (activeBlock) { setError(`This bill is currently being updated by ${activeBlock.user} (${activeBlock.device}).`); return }
        if (needsParty) { setError('Select a party first'); formRef.current?.querySelector('[aria-label="Party"]')?.focus(); return }
        setBusy(true); setError('')
        try {
            const id = d.id || crypto.randomUUID()
            const stripped = cash ? d : stripEmptyRows(d)
            if (!cash) setD(stripped)
            const clean = quote ? { ...stripped, id, validUntil: stripped.validUntil && stripped.validUntil >= stripped.date ? stripped.validUntil : stripped.date } : { ...stripped, id }
            const next = saveDocument(books, clean)
            await save(next)
            setDirty(false)
            const saved = next.documents.find(x => x.id === id)
            if (onPrint && saved) onPrint(saved)
            else cancel()
        } catch (e) { setError(e.message) } finally { setBusy(false) }
    }
    useEffect(() => {
        const onKey = e => {
            if (e.defaultPrevented || qc || busy || e.target.closest('.pip-calc,[role="menu"]')) return
            if (e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && e.key.toLowerCase() === 'p') { e.preventDefault(); saveAndPrint(); return }
            if (e.key === 'End' && !e.ctrlKey && !e.altKey && !e.metaKey && !e.shiftKey) {
                e.preventDefault()
                if (needsParty) { setError('Select a party first'); const party = formRef.current?.querySelector('[aria-label="Party"]'); party?.focus(); party?.scrollIntoView({ block: 'center' }) }
                else {
                    if (!cash) {
                        setD(curr => {
                            const hasEmpty = (curr.lines || []).some(l => !l.itemId) || (curr.returnLines || []).some(l => !l.itemId)
                            return hasEmpty ? stripEmptyRows(curr) : curr
                        })
                    }
                    printRef.current?.focus(); window.scrollTo({ top: document.documentElement.scrollHeight })
                }
                return
            }
            if (['ArrowLeft', 'ArrowRight'].includes(e.key) && !e.ctrlKey && !e.altKey && !e.metaKey && !e.shiftKey && actionsRef.current?.contains(e.target) && e.target.tagName === 'BUTTON') { const btns = [...actionsRef.current.querySelectorAll('button:not([disabled])')], cur = btns.indexOf(e.target); if (cur !== -1 && btns.length) { e.preventDefault(); btns[(cur + (e.key === 'ArrowRight' ? 1 : -1) + btns.length) % btns.length]?.focus() } return }
            if (e.key === 'Enter' && !e.ctrlKey && !e.altKey && !e.metaKey && !e.shiftKey && !formRef.current?.contains(e.target)) { e.preventDefault(); formRef.current?.querySelector('input:not([disabled]):not([type="hidden"])')?.focus() }
        }
        window.addEventListener('keydown', onKey)
        return () => window.removeEventListener('keydown', onKey)
    })
    const accounts = [{ id: 'cash', name: 'Cash' }, { id: 'bank', name: 'Bank' }, ...parties]
    const hasQuoteTax = Boolean(totals && (totals.cgst || totals.sgst || totals.igst))
    let focusedTarget = activeRow?.target || 'lines'
    let focusedLine = activeRow ? (d[focusedTarget] || [])[activeRow.index] : null
    if (!focusedLine?.itemId) {
        const lastSale = [...(d.lines || [])].reverse().find(l => l.itemId)
        const lastRet = [...(d.returnLines || [])].reverse().find(l => l.itemId)
        if (lastSale) { focusedTarget = 'lines'; focusedLine = lastSale }
        else if (lastRet) { focusedTarget = 'returnLines'; focusedLine = lastRet }
        else focusedLine = null
    }
    const activeItem = focusedLine?.itemId ? items.find(x => x.id === focusedLine.itemId) : null
    const activeParty = d.partyId ? parties.find(x => x.id === d.partyId) : null
    const lastRates = (!cash && d.partyId && focusedLine?.itemId)
        ? lastSuppliedRates(books, { companyId, partyId: d.partyId, itemId: focusedLine.itemId, docType: d.type, excludeDocId: d.id || '', includeReturns: focusedTarget === 'returnLines', limit: 4 })
        : []
    function handleFormFocus(e) {
        const label = e.target?.getAttribute?.('aria-label') || ''
        const m = label.match(/^(Return )?(?:Item|qty|rate|disc|mrp) (\d+)$/)
        if (!m) return
        setActiveRow({ target: m[1] ? 'returnLines' : 'lines', index: Number(m[2]) - 1 })
    }
    return <form ref={formRef} onFocusCapture={handleFormFocus} data-dirty={dirty && !activeBlock ? 'true' : undefined} data-quotation={quote ? 'true' : undefined} onSubmit={submit}><h3>{d.id ? 'Modify' : 'New'} {d.type} · {autoSeriesNo}</h3>{activeBlock && <div className="lock-banner" role="alert">🔒 This bill is currently being updated by {activeBlock.user} ({activeBlock.device}). Editing is disabled until they close it.</div>}{(error || mathError) && <p role="alert" className="error">{error || mathError}</p>}
        <fieldset disabled={Boolean(activeBlock)} style={{ border: 'none', padding: 0, margin: 0 }}>
        <label>Date<DateInput value={d.date} required onChange={date => patch(quote ? { date, validUntil: date } : { date })} /></label>
        {cash ? <><label>Amount ₹<input value={d.amount} onChange={e => patch({ amount: e.target.value })} /></label>{['debit', 'credit'].map(k => <label key={k}>{k === 'debit' ? 'Debit account' : 'Credit account'}<select value={d[k]} onChange={e => patch({ [k]: e.target.value })}><option value="">Select account</option>{accounts.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</select></label>)}{['Cheques/Cash', 'P.D. Cheques/Cash'].includes(d.type) && <><label>Cheque/reference<input value={d.reference || ''} onChange={e => patch({ reference: e.target.value })} /></label><label>Due date<DateInput value={d.dueDate || d.date} onChange={dueDate => patch({ dueDate })} /></label><label>Status<select aria-label="Status" value={d.status} onChange={e => patch({ status: e.target.value })}><option value="draft">Pending</option><option value="cleared">Cleared</option></select></label></>}</> : <><Picker label="Party" rows={parties} value={d.partyId} onChange={partyId => { if (partyId) setError(''); patch({ partyId, ...(d.type.endsWith('Return') ? { sourceId: undefined } : {}) }) }} onCreate={name => openQc('parties', name)} />
            {d.type.endsWith('Return') && <label>Original bill<select value={d.sourceId || ''} onChange={e => patch({ sourceId: e.target.value })}><option value="">Select original bill</option>{books.documents.filter(x => x.companyId === companyId && x.partyId === d.partyId && x.type === (d.type === 'Sale Return' ? 'Sale Bill' : 'Purchase Bill')).map(x => <option key={x.id} value={x.id}>{x.number}</option>)}</select></label>}
            {needsParty && <p role="status"><small>Please select a party before entering items, saving, or printing.</small></p>}
            <fieldset disabled={needsParty} style={{ border: 'none', padding: 0, margin: 0 }}>
                <h3>{quote ? 'Sale Items' : 'Items'}</h3><ItemGrid lines={d.lines} setLines={lines => patch({ lines })} items={items} purchase={d.type.startsWith('Purchase')} totals={totals} defaultTax={defaultItemTax} onCreateItem={(rowIndex, name) => openQc('items', name, { target: 'lines', rowIndex })} />{quote && <ReturnItems draft={d} books={books} patch={patch} defaultTax="0" onCreateItem={(rowIndex, name) => openQc('items', name, { target: 'returnLines', rowIndex })} />}
            </fieldset>
            {qc && <div className="portal-box" role="dialog" aria-label={`Quick create ${qc.type === 'parties' ? 'client' : 'item'}`} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); saveQc() } else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setQc(null) } }}>
                <h4>Quick Create {qc.type === 'parties' ? 'Client / Party' : 'Item'} (only Name is required)</h4>
                {qcError && <p role="alert" className="error">{qcError}</p>}
                <div className="toolbar">
                    <label>Name<input value={qc.name} onChange={e => setQc({ ...qc, name: e.target.value })} /></label>
                    {qc.type === 'parties' ? <>
                        <label>Phone<input autoFocus value={qc.phone} onChange={e => setQc({ ...qc, phone: e.target.value })} /></label>
                        <label>GSTIN<input value={qc.gstin} onChange={e => setQc({ ...qc, gstin: e.target.value })} /></label>
                        <label>State<input value={qc.state} onChange={e => setQc({ ...qc, state: e.target.value })} /></label>
                        <label>Address<input value={qc.address} onChange={e => setQc({ ...qc, address: e.target.value })} /></label>
                    </> : <>
                        <label>Sale rate ₹<input autoFocus inputMode="decimal" value={qc.rate} onChange={e => setQc({ ...qc, rate: e.target.value })} /></label>
                        <label>MRP ₹<input inputMode="decimal" value={qc.mrp} onChange={e => setQc({ ...qc, mrp: e.target.value })} /></label>
                        {!quote && <label>GST %<select value={qc.tax} onChange={e => setQc({ ...qc, tax: e.target.value })}>{['0', '5', '12', '18', '28', '40'].map(t => <option key={t}>{t}</option>)}</select></label>}
                        <label>Code<input value={qc.code} onChange={e => setQc({ ...qc, code: e.target.value })} /></label>
                        <label>Batch<input value={qc.batch} onChange={e => setQc({ ...qc, batch: e.target.value })} /></label>
                    </>}
                </div>
                <div className="toolbar"><button type="button" onClick={saveQc}>Save &amp; Select (Enter)</button><button type="button" onClick={() => setQc(null)}>Cancel (Esc)</button></div>
            </div>}
            {totals && <div className="total">{(!quote || hasQuoteTax) && <>Taxable: ₹{money(totals.net)} · CGST: {money(totals.cgst)} · SGST: {money(totals.sgst)} · IGST: {money(totals.igst)} · </>}Round: {money(totals.rounding)}{quote && <p>Sale value ₹{money(totals.salesTotal)} − Return credit ₹{money(totals.returnsTotal)}</p>}<h3>{quote ? 'Net estimate' : 'Total'} ₹{money(totals.total)}</h3></div>}
            {d.partyId && focusedLine?.itemId && <div className="portal-box last-rates" aria-label="Last supplied rates">
                <b>Last Supplied Rates{activeParty ? ` — ${activeParty.name}` : ''}{activeItem || focusedLine.name ? ` · ${focusedLine.name || activeItem?.name}` : ''}</b>
                {lastRates.length > 0 ? <table style={{ marginTop: '4px', fontSize: '12px' }}><thead><tr><th>Date</th><th>Doc No.</th><th>Type</th><th className="number">Qty</th><th className="number">MRP ₹</th><th className="number">Rate ₹</th><th className="number">Disc %</th><th className="number">Net Rate ₹</th></tr></thead><tbody>{lastRates.map((r, i) => <tr key={`${r.docId}-${r.kind}-${i}`}><td>{displayDate(r.date)}</td><td>{r.number}</td><td>{r.kind === 'Return' ? `${r.type} (Return)` : r.type}</td><td className="number">{r.qty}</td><td className="number">{money(r.mrpPaise)}</td><td className="number">{money(r.ratePaise)}</td><td className="number">{r.disc}</td><td className="number">{money(r.netRatePaise)}</td></tr>)}</tbody></table> : <p style={{ margin: '4px 0 0' }}><small>No previous supplied rates found for this party and item.</small></p>}
            </div>}</>}
        {(quote || !cash) && <fieldset disabled={needsParty} className="toolbar" style={{ border: 'none', padding: 0, margin: 0 }}>{quote && <label>Terms<textarea value={d.terms} onChange={e => patch({ terms: e.target.value })} /></label>}{!cash && !quote && <label>GST %<input aria-label="GST %" inputMode="decimal" placeholder="Per item" value={d.gstRate ?? ''} onChange={e => { const val = e.target.value; const valid = /^\d+(?:\.\d{1,2})?$/.test(val.trim()); setDirty(true); setD(curr => ({ ...curr, gstRate: val, ...(valid ? { lines: (curr.lines || []).map(l => ({ ...l, tax: val.trim() })), returnLines: (curr.returnLines || []).map(l => ({ ...l, tax: val.trim() })) } : {}) })) }} /></label>}</fieldset>}
        </fieldset>
        <div ref={actionsRef}><button ref={printRef} type="button" disabled={busy || needsParty || Boolean(activeBlock)} onClick={saveAndPrint}>Print (Alt+P)</button><button disabled={busy || needsParty || Boolean(activeBlock)}>Save (Ctrl+S)</button><button type="button" onClick={() => { if (!dirty || activeBlock || window.confirm('You have unsaved changes. Leave without saving?')) cancel() }}>Cancel (Esc)</button></div></form>
}
