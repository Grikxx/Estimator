import React from 'react';
import { numberToWords, formatShortDate } from '../utils';
import SignatureImages from './SignatureImages';

const n2 = (v) => (Number(v) || 0).toFixed(2);
const n3 = (v) => (Number(v) || 0).toFixed(3);

/**
 * Classic boxed Pharma Estimate / Cash pad layout:
 * - Page No...1 header
 * - Cyan-tinted ESTIMATE / CASH center badge + Estimate No. & Date
 * - 11-column item table (Sn., Qty., Pack, Product, Batch, Exp., HSN, MRP, Rate, NRATE, N.Amoun)
 * - Brand strip and totals breakdown (no GST columns or slab summary)
 */
export default function PharmaEstimateLayout({
  profile = {},
  client = {},
  details = {},
  items = [],
  returnItems = [],
  totals = {},
  invoiceType = 'quotation',
  lineCalc,
  customNotes = '',
  sig = {},
  showInvoiceNumber = true,
}) {
  const docTitle = ({
    'quotation': 'ESTIMATE',
    'proforma': 'PROFORMA',
    'tax-invoice': 'ESTIMATE',
    'credit-note': 'CREDIT NOTE',
    'delivery-challan': 'CHALLAN',
    'bill-of-supply': 'ESTIMATE',
    'sales-order': 'ORDER',
  })[invoiceType] || 'ESTIMATE';

  const payLabel = details.paymentMode === 'Credit' ? 'CREDIT' : 'CASH';
  const invDate = details.invoiceDate ? formatShortDate(details.invoiceDate) : '';

  const clientAddrParts = [
    client.address,
    [client.city, client.state, client.pin].filter(Boolean).join(' '),
  ].filter(Boolean);

  const subTotal = Number(totals.subtotal ?? totals.taxableAmount ?? 0);
  const roundOff = Number(totals.roundOff || 0);
  const crDrNote = Number(totals.crDrNote ?? totals.returnAdjustment ?? 0);
  const rawGrandTotal = (crDrNote > 0 && totals.grossTotalBeforeReturns != null)
    ? Math.round((Number(totals.grossTotalBeforeReturns) - crDrNote) * 100) / 100
    : (totals.total != null ? Number(totals.total) : Math.round((subTotal + roundOff - crDrNote) * 100) / 100);
  const grandTotal = Number.isFinite(rawGrandTotal) ? rawGrandTotal : 0;
  const grandTotalWords = grandTotal < 0
    ? `Minus ${numberToWords(Math.abs(grandTotal))}`
    : numberToWords(grandTotal);

  const validItems = (items || []).filter(it => String(it?.name || '').trim() || Number(it?.rate) > 0);
  const validReturns = (returnItems || []).filter(it => String(it?.name || '').trim() || Number(it?.rate) > 0);

  const cellStyle = {
    borderRight: '1px solid #000',
    padding: '2px 4px',
    verticalAlign: 'top',
    fontSize: '10.5px',
    lineHeight: 1.28,
  };

  return (
    <div className="pharma-estimate" style={{
      fontFamily: 'Arial, Helvetica, sans-serif',
      color: '#000',
      background: '#fff',
      padding: '10px 14px',
      fontSize: '11px',
      lineHeight: 1.3,
      boxSizing: 'border-box',
    }}>
      <div style={{ textAlign: 'right', fontSize: '11px', fontWeight: 600, marginBottom: '2px', fontFamily: 'Georgia, serif', textDecoration: 'underline' }}>
        Page No...1
      </div>

      <div style={{ border: '1.5px solid #000' }}>
        {/* Header Row: Optional Party | Cyan ESTIMATE / CASH Badge | Estimate No. & Date */}
        <div style={{ display: 'flex', borderBottom: '1px solid #000', minHeight: '42px' }}>
          <div style={{ width: '44%', padding: '4px 7px', borderRight: '1px solid #000', fontSize: '10px' }}>
            {client.name && client.name !== 'Cash Sale' && (
              <>
                <div style={{ fontWeight: 700, fontSize: '11px' }}>{client.name}</div>
                {clientAddrParts.map((line, i) => (
                  <div key={i}>{line}</div>
                ))}
                {client.phone && <div>Ph: {client.phone}</div>}
              </>
            )}
          </div>

          <div style={{
            width: '18%',
            padding: '4px',
            borderRight: '1px solid #000',
            background: '#a5f3fc',
            textAlign: 'center',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
          }}>
            <div style={{ fontSize: '15px', fontWeight: 800, fontFamily: 'Georgia, serif', color: '#000', letterSpacing: '0.03em', lineHeight: 1.1 }}>
              {docTitle}
            </div>
            <div style={{ fontSize: '11px', fontWeight: 700, color: '#1d4ed8', marginTop: '1px' }}>
              {payLabel}
            </div>
          </div>

          <div style={{ width: '38%', padding: '5px 8px', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', fontSize: '10.5px', fontFamily: 'Georgia, serif' }}>
            <span>{showInvoiceNumber !== false ? `Estimate No. : ${details.invoiceNumber || ''}` : ''}</span>
            <span>Date : {invDate}</span>
          </div>
        </div>

        {/* 11-Column Line Items Table (no GST columns in Estimate) */}
        <table style={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed' }}>
          <thead>
            <tr style={{ borderBottom: '1px solid #000', background: '#fff', fontSize: '10px', fontWeight: 700 }}>
              <th style={{ ...cellStyle, width: '4%', textAlign: 'left' }}>Sn.</th>
              <th style={{ ...cellStyle, width: '6%', textAlign: 'right' }}>Qty.</th>
              <th style={{ ...cellStyle, width: '6.5%', textAlign: 'left' }}>Pack</th>
              <th style={{ ...cellStyle, width: '29.5%', textAlign: 'left' }}>Product</th>
              <th style={{ ...cellStyle, width: '10.5%', textAlign: 'left' }}>Batch</th>
              <th style={{ ...cellStyle, width: '5.5%', textAlign: 'left' }}>Exp.</th>
              <th style={{ ...cellStyle, width: '6.5%', textAlign: 'left' }}>HSN</th>
              <th style={{ ...cellStyle, width: '8%', textAlign: 'right' }}>MRP</th>
              <th style={{ ...cellStyle, width: '8%', textAlign: 'right' }}>Rate</th>
              <th style={{ ...cellStyle, width: '6.5%', textAlign: 'right' }}>NRATE</th>
              <th style={{ ...cellStyle, width: '9%', textAlign: 'right', borderRight: 'none' }}>N.Amoun</th>
            </tr>
          </thead>
          <tbody>
            {validItems.map((item, idx) => {
              const lc = lineCalc ? lineCalc(item) : {
                taxable: (Number(item.quantity) || 0) * (Number(item.rate) || 0),
              };
              const qty = Number(item.quantity) || 0;
              const rate = Number(item.rate) || 0;
              const lineAmt = Number(lc.total ?? lc.taxable ?? 0);
              const nrate = qty > 0 ? (lineAmt / qty) : rate;
              const mrp = Number(item.mrp) || 0;
              return (
                <tr key={item.id || idx}>
                  <td style={{ ...cellStyle, textAlign: 'left' }}>{idx + 1}.</td>
                  <td style={{ ...cellStyle, textAlign: 'right' }}>{qty}</td>
                  <td style={{ ...cellStyle, textAlign: 'left' }}>{item.unit || 'Nos'}</td>
                  <td style={{ ...cellStyle, textAlign: 'left', fontWeight: 500 }}>
                    {item.name}
                    {item.description && <div style={{ fontSize: '9px', color: '#333' }}>{item.description}</div>}
                  </td>
                  <td style={{ ...cellStyle, textAlign: 'left' }}>{item.batch || ''}</td>
                  <td style={{ ...cellStyle, textAlign: 'left' }}>{item.expiry || ''}</td>
                  <td style={{ ...cellStyle, textAlign: 'left' }}>{item.hsn || ''}</td>
                  <td style={{ ...cellStyle, textAlign: 'right' }}>{n2(mrp)}</td>
                  <td style={{ ...cellStyle, textAlign: 'right' }}>{n3(rate)}</td>
                  <td style={{ ...cellStyle, textAlign: 'right' }}>{n2(nrate)}</td>
                  <td style={{ ...cellStyle, textAlign: 'right', borderRight: 'none' }}>{n2(lineAmt)}</td>
                </tr>
              );
            })}

            {validReturns.length > 0 && (
              <>
                <tr style={{ borderTop: '1px dashed #000', borderBottom: '1px dashed #000', background: '#f8fafc' }}>
                  <td colSpan={11} style={{ padding: '2px 5px', fontSize: '9.5px', fontWeight: 700 }}>
                    RETURN ITEMS (CR/DR NOTE ADJUSTMENT)
                  </td>
                </tr>
                {validReturns.map((ret, idx) => {
                  const q = Number(ret.qty ?? ret.quantity) || 0;
                  const r = Number(ret.rate) || 0;
                  const gross = q * r;
                  const rawDisc = Math.max(0, Number(ret.discount) || 0);
                  const disc = ret.discountType === 'percent'
                    ? Math.min(gross, (gross * Math.min(rawDisc, 100)) / 100)
                    : Math.min(gross, rawDisc);
                  const netGross = Math.max(0, gross - disc);
                  const amt = netGross;
                  const nrate = q > 0 ? (amt / q) : r;
                  return (
                    <tr key={ret.id || idx}>
                      <td style={{ ...cellStyle, textAlign: 'left' }}>R{idx + 1}.</td>
                      <td style={{ ...cellStyle, textAlign: 'right' }}>-{q}</td>
                      <td style={{ ...cellStyle, textAlign: 'left' }}>{ret.unit || 'Nos'}</td>
                      <td style={{ ...cellStyle, textAlign: 'left' }}>
                        {ret.name} ({ret.returnCondition || 'Good'})
                        {disc > 0 && <span style={{ fontSize: '9px', color: '#333' }}> [Disc: {ret.discountType === 'percent' ? `${rawDisc}%` : `-${n2(disc)}`}]</span>}
                      </td>
                      <td style={{ ...cellStyle }}>{ret.batch || ''}</td>
                      <td style={{ ...cellStyle }}>{ret.expiry || ''}</td>
                      <td style={{ ...cellStyle }}>{ret.hsn || ''}</td>
                      <td style={{ ...cellStyle, textAlign: 'right' }}>—</td>
                      <td style={{ ...cellStyle, textAlign: 'right' }}>{n3(r)}</td>
                      <td style={{ ...cellStyle, textAlign: 'right' }}>{n2(nrate)}</td>
                      <td style={{ ...cellStyle, textAlign: 'right', borderRight: 'none', fontWeight: 600 }}>-{n2(amt)}</td>
                    </tr>
                  );
                })}
              </>
            )}

            {/* Spacer rows to preserve classic full-page boxed table height */}
            {Array.from({ length: Math.max(0, 12 - validItems.length - validReturns.length) }).map((_, i) => (
              <tr key={`pad-${i}`} style={{ height: '18px' }}>
                {Array.from({ length: 11 }).map((__, c) => (
                  <td key={c} style={{ ...cellStyle, borderRight: c === 10 ? 'none' : '1px solid #000' }}>&nbsp;</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>

        {/* Brand / Notes Strip */}
        <div style={{ borderTop: '1px solid #000', borderBottom: '1px solid #000', padding: '2px 5px', fontSize: '9.5px', fontWeight: 700, letterSpacing: '0.02em' }}>
          {customNotes?.replace(/<[^>]+>/g, '').trim() || profile.brandStrip || 'HIMALAYA,ARISTO,ALKEM,FDC,CORONA,ABBOTT,REPTAKOS,RONAD,AGLOWMED,GSK,ARBRO,'}
        </div>

        {/* Bottom Summary Split: Left Spacer + Right Totals (no GST breakdown in Estimate) */}
        <div style={{ display: 'flex', borderBottom: '1px solid #000' }}>
          <div style={{ width: '64%', borderRight: '1px solid #000', padding: '4px 7px', fontSize: '9.8px' }} />

          <div style={{ width: '36%', padding: '4px 7px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', fontSize: '10.5px' }}>
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '2px' }}>
                <span>SUB TOTAL</span>
                <span>{n2(subTotal)}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '2px' }}>
                <span>CR/DR NOTE</span>
                <span>{crDrNote > 0 ? `-${n2(crDrNote)}` : '0.00'}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '2px' }}>
                <span>ROUND OFF</span>
                <span>{n2(roundOff)}</span>
              </div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px solid #000', paddingTop: '3px', fontWeight: 800, fontSize: '11.5px' }}>
              <span>GRAND TOTAL</span>
              <span>{n2(grandTotal)}</span>
            </div>
          </div>
        </div>

        {/* Amount in Words */}
        <div style={{ borderBottom: '1px solid #000', padding: '3px 6px', fontSize: '10px', fontWeight: 600 }}>
          <span style={{ textDecoration: 'underline' }}>Rs. {grandTotalWords} only</span>
        </div>

        {/* Footer Boxes */}
        <div style={{ display: 'flex', minHeight: '52px' }}>
          <div style={{ width: '49%', padding: '4px 7px', borderRight: '1px solid #000', fontSize: '10px' }} />
          <div style={{ width: '15%', padding: '4px 7px', borderRight: '1px solid #000', fontSize: '10px' }} />
          <div style={{ width: '36%', padding: '4px 7px', display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', alignItems: 'flex-end', fontSize: '10px' }}>
            {sig?.show && (sig?.sigImg || sig?.stampImg) ? (
              <SignatureImages sigImg={sig.sigImg} stampImg={sig.stampImg} sigHeight={36} stampHeight={40} layout={sig.layout} />
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
