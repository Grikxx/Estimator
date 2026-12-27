import React, { useEffect, useRef, useState } from 'react'
import Picker from './Picker'
import DateInput from './DateInput'
import DocumentForm from './DocumentForm'
import EstimateLedgerModal from './EstimateLedgerModal'
import { deleteDocument, convertQuote, quoteType } from './engine'
import PrintDocument from './PrintDocument'
import { today } from './store'
import { money, displayDate } from './money'
export default function Documents({ screen, books, save, locks = [], portalClientId = '', lockApi = null }) {
    const [draft, setDraft] = useState(null), [selected, setSelected] = useState(''), [error, setError] = useState(''), [remove, setRemove] = useState(false), [print, setPrint] = useState(null), [convert, setConvert] = useState(false), [ledgerOpen, setLedgerOpen] = useState(false), [billDate, setBillDate] = useState(today()), [from, setFrom] = useState(books.settings.fy.split('-')[0] + '-04-01'), [to, setTo] = useState(books.settings.fy.split('-')[1] + '-03-31'), [party, setParty] = useState('')
    const tbodyRef = useRef(null), newBtnRef = useRef(null), sectionRef = useRef(null), toolbarRef = useRef(null)
    useEffect(() => { const back = e => { if (ledgerOpen) { e.preventDefault(); setLedgerOpen(false); return } if (draft || remove || print || convert) { e.preventDefault(); setDraft(null); setRemove(false); setPrint(null); setConvert(false) } }; window.addEventListener('marg-back', back); return () => window.removeEventListener('marg-back', back) }, [draft, remove, print, convert, ledgerOpen])
    useEffect(() => { if (!draft && !print && !remove && !convert && !ledgerOpen) sectionRef.current?.focus() }, [draft, print, remove, convert, ledgerOpen])
    const parties = books.parties.filter(p => p.companyId === books.settings.companyId)
    const rows = books.documents.filter(d => d.companyId === books.settings.companyId && (screen === 'Modify Bill' ? d.type !== 'Quotations/Estimates' : d.type === screen) && (!from || d.date >= from) && (!to || d.date <= to) && (!party || d.partyId === party))
    const effectiveSelected = rows.some(x => x.id === selected) ? selected : (rows[0]?.id || '')
    const chosen = rows.find(x => x.id === effectiveSelected)
    const otherLockFor = doc => {
        if (!doc?.id) return null
        return (locks || []).find(l => l.docId === doc.id && l.clientId && l.clientId !== portalClientId) || null
    }
    const chosenLock = otherLockFor(chosen)
    function openEdit(doc) {
        if (!doc) return
        const l = otherLockFor(doc)
        if (l) {
            setError(`This bill is currently being updated by ${l.user} (${l.device}). Please wait until they finish.`)
            return
        }
        setError('')
        setDraft(doc)
    }
    async function deletion() { try { const l = otherLockFor(chosen); if (l) throw Error(`This bill is currently being updated by ${l.user} (${l.device}).`); await save(deleteDocument(books, effectiveSelected)); setRemove(false) } catch (e) { setError(e.message) } }
    async function conversion() { try { const l = otherLockFor(chosen); if (l) throw Error(`This bill is currently being updated by ${l.user} (${l.device}).`); await save(convertQuote(books, effectiveSelected, billDate)); setConvert(false); setError('') } catch (e) { setError(e.message) } }
    function move(dir) {
        if (!rows.length) return
        const cur = rows.findIndex(x => x.id === effectiveSelected)
        if (dir < 0 && cur === 0) { newBtnRef.current?.focus(); return }
        const next = cur === -1 ? (dir > 0 ? 0 : rows.length - 1) : (cur + dir + rows.length) % rows.length
        setSelected(rows[next].id)
        const tr = tbodyRef.current?.children[next]
        tr?.focus(); tr?.scrollIntoView({ block: 'nearest' })
    }
    useEffect(() => {
        if (draft || print || ledgerOpen) return
        const onKey = e => {
            if (e.defaultPrevented || e.target.closest('.pip-calc,[role="menu"]')) return
            const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase()
            const outside = !sectionRef.current?.contains(e.target) || e.target === sectionRef.current
            const inToolbar = Boolean(toolbarRef.current?.contains(e.target) && e.target.tagName === 'BUTTON')
            if (!mod && !e.altKey && !e.shiftKey && ['Enter', 'Tab', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key) && outside) { e.preventDefault(); newBtnRef.current?.focus(); return }
            if (inToolbar) {
                if (['ArrowRight', 'ArrowLeft'].includes(e.key)) { const btns = [...toolbarRef.current.querySelectorAll('button:not([disabled])')], cur = btns.indexOf(e.target); if (cur !== -1 && btns.length) { e.preventDefault(); btns[(cur + (e.key === 'ArrowRight' ? 1 : -1) + btns.length) % btns.length]?.focus() } return }
                if (e.key === 'ArrowUp') { e.preventDefault(); return }
                if (e.key === 'ArrowDown') { e.preventDefault(); if (rows.length) { const idx = Math.max(0, rows.findIndex(x => x.id === effectiveSelected)); setSelected(rows[idx].id); const tr = tbodyRef.current?.children[idx]; tr?.focus(); tr?.scrollIntoView({ block: 'nearest' }) } return }
            }
            if (['ArrowDown', 'ArrowUp'].includes(e.key) && e.target.tagName !== 'SELECT') { e.preventDefault(); move(e.key === 'ArrowDown' ? 1 : -1); return }
            if ((mod && k === 'n') || e.key === 'F2') { e.preventDefault(); setDraft({ type: screen === 'Modify Bill' ? 'Sale Bill' : screen }) }
            else if (mod && k === 'e' && chosen && !chosen.convertedTo) { e.preventDefault(); openEdit(chosen) }
            else if (mod && k === 'p' && chosen) { e.preventDefault(); setPrint(chosen) }
            else if (mod && k === 'd' && screen === quoteType && chosen) { e.preventDefault(); setDraft({ ...chosen, id: undefined, number: undefined, created: undefined, convertedTo: undefined, sourceId: undefined, status: 'draft', date: today(), validUntil: today() }) }
            else if (mod && k === 'b' && screen === quoteType && chosen && !chosen.convertedTo && !chosenLock) { e.preventDefault(); setConvert(true) }
            else if ((e.key === 'Delete' && (e.ctrlKey || !['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName))) && chosen && !chosen.convertedTo && !chosenLock) { e.preventDefault(); setRemove(true) }
        }
        window.addEventListener('keydown', onKey)
        return () => window.removeEventListener('keydown', onKey)
    })
    if (print) return <PrintDocument doc={print} books={books} back={() => setPrint(null)} />
    if (draft) return <DocumentForm books={books} save={save} draft={draft} cancel={() => setDraft(null)} onPrint={doc => { setDraft(null); setPrint(doc) }} locks={locks} portalClientId={portalClientId} lockApi={lockApi} />
    return <section ref={sectionRef} tabIndex={-1}>{error && <p className="error" role="alert">{error}</p>}<div className="toolbar" ref={toolbarRef}><button ref={newBtnRef} title="Ctrl+N or F2" onClick={() => setDraft({ type: screen === 'Modify Bill' ? 'Sale Bill' : screen })}>New</button><button title="Ctrl+E" disabled={!chosen || !!chosen.convertedTo || !!chosenLock} onClick={() => openEdit(chosen)}>Modify</button><button title="Delete" disabled={!chosen || !!chosen.convertedTo || !!chosenLock} onClick={() => setRemove(true)}>Delete</button><button title="Ctrl+P" disabled={!chosen} onClick={() => setPrint(chosen)}>Print/PDF</button>{screen === quoteType && <><button title="Ctrl+D" disabled={!chosen} onClick={() => setDraft({ ...chosen, id: undefined, number: undefined, created: undefined, convertedTo: undefined, sourceId: undefined, status: 'draft', date: today(), validUntil: today() })}>Duplicate</button><button title="Ctrl+B" disabled={!chosen || !!chosen.convertedTo || !!chosenLock} onClick={() => setConvert(true)}>Convert to Bill</button><button type="button" onClick={() => setLedgerOpen(true)}>Party Ledger</button></>}</div><div className="toolbar"><label>From<DateInput value={from} onChange={setFrom} /></label><label>To<DateInput value={to} onChange={setTo} /></label><Picker label="Party filter" rows={parties} value={party} onChange={setParty} placeholder="All parties" emptyLabel="All parties" /></div>{convert && <div className="toolbar"><span>Convert accepted quotation {chosen?.number}</span><label>Bill date<DateInput value={billDate} onChange={setBillDate} /></label><button onClick={conversion}>Confirm conversion</button><button onClick={() => setConvert(false)}>Cancel</button></div>}{remove && <p>Delete {chosen?.number}? <button onClick={deletion}>Confirm delete</button><button onClick={() => setRemove(false)}>Cancel</button></p>}<table><thead><tr><th>Number</th><th>Date</th><th>Type</th><th>Party / Narration</th><th>Total ₹</th></tr></thead><tbody ref={tbodyRef}>{rows.map(d => { const lock = otherLockFor(d); return <tr tabIndex={0} className={`${effectiveSelected === d.id ? 'selected' : ''}${lock ? ' locked-row' : ''}`} key={d.id} onFocus={() => setSelected(d.id)} onClick={() => setSelected(d.id)} onDoubleClick={() => openEdit(d)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); openEdit(d) } }}><td>{d.number}{lock && <span className="lock-badge" title={`Locked by ${lock.user} (${lock.device})`}>🔒 {lock.user} ({lock.device})</span>}</td><td>{displayDate(d.date)}</td><td>{d.type}</td><td>{books.parties.find(p => p.id === d.partyId)?.name || d.narration || '—'}</td><td className="number">{money(d.total || 0)}</td></tr> })}</tbody></table>{!rows.length && <p>No documents. Choose New to start.</p>}<p><small>↑↓: navigate list · Enter: open · Ctrl+N/F2: New · Ctrl+E: Modify · Ctrl+P: Print/PDF{screen === quoteType ? ' · Ctrl+D: Duplicate · Ctrl+B: Convert' : ''} · Del: Delete</small></p>{ledgerOpen && <EstimateLedgerModal books={books} initialPartyId={party || chosen?.partyId || ''} onClose={() => setLedgerOpen(false)} />}</section>
}
