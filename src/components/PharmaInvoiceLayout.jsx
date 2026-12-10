import React from 'react';
import { numberToWords, formatShortDate } from '../utils';
import { clientPan } from '../utils/tdsRules';
import SignatureImages from './SignatureImages';

const SLABS = [5, 12, 18, 28];

const n2 = (v) => (Number(v) || 0).toFixed(2);
const n3 = (v) => (Number(v) || 0).toFixed(3);

export default function PharmaInvoiceLayout({
  profile = {},
  client = {},
  details = {},
  items = [],
  returnItems = [],
  totals = {},
  invoiceType = 'tax-invoice',
  isInterstate = false,
  qrDataUrl = '',
  upiId = '',
  account = null,
  lineCalc,
  customNotes = '',
  sig = {},
}) {
  const bizName = profile.businessName || 'S.S.B. PHARMA';
  const bizAddr = profile.address || '';
  const bizPhone = profile.phone || '';
  const bizLicence = profile.licenceNo || '';
  const bizEmail = profile.email || '';
  const bizGstin = profile.gstin || '';
  const bizFssai = profile.fssaiNo || '';

  const bankAcc = account?.accountNumber || profile.accountNumber || '';
  const bankIfsc = account?.ifsc || profile.ifsc || '';
  const bankName = account?.bankName || profile.bankName || '';
  const payUpi = upiId || profile.upiId || '';

  const docTitle = ({
    'tax-invoice': 'GST INVOICE',
    'credit-note': 'CREDIT NOTE',
    'proforma': 'PROFORMA INVOICE',
    'quotation': 'QUOTATION',
    'delivery-challan': 'DELIVERY CHALLAN',
    'bill-of-supply': 'BILL OF SUPPLY',
    'sales-order': 'SALES ORDER',
  })[invoiceType] || 'GST INVOICE';

  const pan = clientPan(client) || profile.pan || '';
  const invDate = details.invoiceDate ? formatShortDate(details.invoiceDate) : '';
  const invTime = details.invoiceTime || '';

  const clientAddrParts = [
    client.address,
    [client.city, client.state, client.pin].filter(Boolean).join(' '),
  ].filter(Boolean);

  // Compute GST slab breakdown
  const slabMap = new Map();
  for (const s of SLABS) slabMap.set(s, { taxable: 0, sch: 0, disc: 0, tax: 0, total: 0 });
  for (const item of items || []) {
    if (!String(item?.name || '').trim()) continue;
    const lc = lineCalc ? lineCalc(item) : {
      rate: Number(item.taxPercent) || 0,
      taxable: (Number(item.quantity) || 0) * (Number(item.rate) || 0),
      discount: Number(item.discount) || 0,
      tax: ((Number(item.quantity) || 0) * (Number(item.rate) || 0)) * ((Number(item.taxPercent) || 0) / 100),
      total: ((Number(item.quantity) || 0) * (Number(item.rate) || 0)) * (1 + (Number(item.taxPercent) || 0) / 100),
    };
    const r = Number(lc.rate) || 0;
    const key = SLABS.includes(r) ? r : (r === 0 ? 0 : r);
    if (!slabMap.has(key)) slabMap.set(key, { taxable: 0, sch: 0, disc: 0, tax: 0, total: 0 });
    const row = slabMap.get(key);
    row.taxable += Number(lc.taxable) || 0;
    row.disc += Number(lc.discount) || 0;
    row.tax += Number(lc.tax) || 0;
    row.total += Number(lc.total) || 0;
  }

  const slabRows = Array.from(slabMap.entries()).sort((a, b) => a[0] - b[0]);
  const slabTotals = slabRows.reduce((acc, [, v]) => ({
    total: acc.total + v.total,
    sch: acc.sch + v.sch,
    disc: acc.disc + v.disc,
    tax: acc.tax + v.tax,
  }), { total: 0, sch: 0, disc: 0, tax: 0 });

  const subTotal = Number(totals.subtotal ?? totals.taxableAmount ?? 0);
  const totalTax = Number(totals.totalTaxAmount ?? ((Number(totals.cgst) || 0) + (Number(totals.sgst) || 0) + (Number(totals.igst) || 0)));
  const roundOff = Number(totals.roundOff || 0);
  const crDrNote = Number(totals.returnAdjustment || 0);
  const grandTotal = Number(totals.total ?? Math.max(0, subTotal + totalTax + roundOff - crDrNote));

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
    <div className="pharma-invoice" style={{
      fontFamily: 'Arial, Helvetica, sans-serif',
      color: '#000',
      background: '#fff',
      padding: '10px 14px',
      fontSize: '11px',
      lineHeight: 1.3,
      boxSizing: 'border-box',
    }}>
      <div style={{ textAlign: 'right', fontSize: '11px', fontWeight: 600, marginBottom: '2px' }}>
        Page No...1
      </div>

      <div style={{ border: '1.5px solid #000' }}>
        {/* Header Row 1: Seller | QR | Buyer */}
        <div style={{ display: 'flex', borderBottom: '1px solid #000' }}>
          <div style={{ width: '42%', padding: '5px 7px', borderRight: '1px solid #000' }}>
            <div style={{ fontSize: '18px', fontWeight: 800, letterSpacing: '0.02em', lineHeight: 1.1 }}>{bizName}</div>
            {bizAddr && <div style={{ fontSize: '10.5px', marginTop: '2px', whiteSpace: 'pre-line' }}>{bizAddr}</div>}
            {bizPhone && <div style={{ fontSize: '10.5px', marginTop: '2px' }}>Phone : {bizPhone}</div>}
          </div>

          <div style={{ width: '14%', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '4px', borderRight: '1px solid #000' }}>
            {qrDataUrl ? (
              <img src={qrDataUrl} alt="UPI QR" style={{ width: 68, height: 68, display: 'block' }} />
            ) : null}
          </div>

          <div style={{ width: '44%', padding: '5px 7px' }}>
            <div style={{ fontWeight: 700, fontSize: '11.5px' }}>
              {client.name ? (client.name.trim().toUpperCase().startsWith('M/S') ? client.name : `M/s ${client.name}`) : 'M/s CASH / WALK-IN CUSTOMER'}
            </div>
            {clientAddrParts.map((line, i) => (
              <div key={i} style={{ fontSize: '10px' }}>{line}</div>
            ))}
            <div style={{ fontSize: '10px', marginTop: '1px' }}>Ph.No.: {client.phone || ''}</div>
            <div style={{ fontSize: '9.5px', marginTop: '1px' }}>
              <span>GST : {client.gstin || ''}</span>
              {client.licenceNo && <span style={{ marginLeft: 8 }}>Licence No. : {client.licenceNo}</span>}
            </div>
          </div>
        </div>

        {/* Header Row 2: Licence/GST | GST INVOICE CREDIT | Invoice No/Date */}
        <div style={{ display: 'flex', borderBottom: '1px solid #000', fontSize: '9.8px' }}>
          <div style={{ width: '42%', padding: '4px 7px', borderRight: '1px solid #000' }}>
            {bizLicence && <div><strong>Licence No. :</strong> {bizLicence}</div>}
            {bizEmail && <div><strong>E-Mail :</strong> {bizEmail}</div>}
            <div>
              <strong>GST NO. :</strong> {bizGstin}
              {bizFssai && <span style={{ marginLeft: 8 }}><strong>FSSAI NO.</strong> {bizFssai}</span>}
            </div>
          </div>

          <div style={{ width: '18%', padding: '4px', borderRight: '1px solid #000', textAlign: 'center', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
            <div style={{ fontSize: '13px', fontWeight: 800, color: '#0f172a', letterSpacing: '0.02em' }}>{docTitle}</div>
            <div style={{ fontSize: '11px', fontWeight: 700, color: '#1d4ed8' }}>
              {details.paymentMode === 'Cash' ? 'CASH' : 'CREDIT'}
            </div>
          </div>

          <div style={{ width: '40%', padding: '4px 7px', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
              <span><strong>Invoice No. :</strong> {details.invoiceNumber || ''}</span>
              <span><strong>Date :</strong> {invDate}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, marginTop: '2px' }}>
              <span><strong>PAN NO. :</strong> {pan}</span>
              <span><strong>EWAY:</strong> {details.ewayBillNo || ''}</span>
            </div>
          </div>
        </div>

        {/* Line Items Table */}
        <table style={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed' }}>
          <thead>
            <tr style={{ borderBottom: '1px solid #000', background: '#fff', fontSize: '10px', fontWeight: 700 }}>
              <th style={{ ...cellStyle, width: '4%', textAlign: 'left' }}>Sn.</th>
              <th style={{ ...cellStyle, width: '6%', textAlign: 'right' }}>Qty.</th>
              <th style={{ ...cellStyle, width: '7%', textAlign: 'left' }}>Pack</th>
              <th style={{ ...cellStyle, width: '24%', textAlign: 'left' }}>Product</th>
              <th style={{ ...cellStyle, width: '10%', textAlign: 'left' }}>Batch</th>
              <th style={{ ...cellStyle, width: '6%', textAlign: 'left' }}>Exp.</th>
              <th style={{ ...cellStyle, width: '7%', textAlign: 'left' }}>HSN</th>
              <th style={{ ...cellStyle, width: '10%', textAlign: 'right' }}>OLD MRP<br />MRP/</th>
              <th style={{ ...cellStyle, width: '7%', textAlign: 'right' }}>Rate</th>
              <th style={{ ...cellStyle, width: '7%', textAlign: 'right' }}>NRATE</th>
              <th style={{ ...cellStyle, width: '5%', textAlign: 'right' }}>{isInterstate ? 'IGST' : 'GST%'}</th>
              <th style={{ ...cellStyle, width: '7%', textAlign: 'right', borderRight: 'none' }}>N.Amoun</th>
            </tr>
          </thead>
          <tbody>
            {validItems.map((item, idx) => {
              const lc = lineCalc ? lineCalc(item) : {
                rate: Number(item.taxPercent) || 0,
                taxable: (Number(item.quantity) || 0) * (Number(item.rate) || 0),
                tax: 0,
                total: (Number(item.quantity) || 0) * (Number(item.rate) || 0),
              };
              const qty = Number(item.quantity) || 0;
              const rate = Number(item.rate) || 0;
              const nrate = qty > 0 ? (lc.total / qty) : rate;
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
                  <td style={{ ...cellStyle, textAlign: 'right' }}>{mrp > 0 ? `0.00/ ${n2(mrp)}` : '0.00/ 0.00'}</td>
                  <td style={{ ...cellStyle, textAlign: 'right' }}>{n3(rate)}</td>
                  <td style={{ ...cellStyle, textAlign: 'right' }}>{n2(nrate)}</td>
                  <td style={{ ...cellStyle, textAlign: 'right' }}>{n2(lc.rate)}</td>
                  <td style={{ ...cellStyle, textAlign: 'right', borderRight: 'none' }}>{n2(lc.total)}</td>
                </tr>
              );
            })}

            {validReturns.length > 0 && (
              <>
                <tr style={{ borderTop: '1px dashed #000', borderBottom: '1px dashed #000', background: '#f8fafc' }}>
                  <td colSpan={12} style={{ padding: '2px 5px', fontSize: '9.5px', fontWeight: 700 }}>
                    RETURN ITEMS (CR/DR NOTE ADJUSTMENT)
                  </td>
                </tr>
                {validReturns.map((ret, idx) => {
                  const q = Number(ret.qty ?? ret.quantity) || 0;
                  const r = Number(ret.rate) || 0;
                  const tr = Number(ret.taxRate ?? ret.taxPercent) || 0;
                  const amt = q * r * (1 + tr / 100);
                  return (
                    <tr key={ret.id || idx}>
                      <td style={{ ...cellStyle, textAlign: 'left' }}>R{idx + 1}.</td>
                      <td style={{ ...cellStyle, textAlign: 'right' }}>-{q}</td>
                      <td style={{ ...cellStyle, textAlign: 'left' }}>{ret.unit || 'Nos'}</td>
                      <td style={{ ...cellStyle, textAlign: 'left' }}>{ret.name} ({ret.returnCondition || 'Good'})</td>
                      <td style={{ ...cellStyle }}>{ret.batch || ''}</td>
                      <td style={{ ...cellStyle }}>{ret.expiry || ''}</td>
                      <td style={{ ...cellStyle }}>{ret.hsn || ''}</td>
                      <td style={{ ...cellStyle, textAlign: 'right' }}>—</td>
                      <td style={{ ...cellStyle, textAlign: 'right' }}>{n3(r)}</td>
                      <td style={{ ...cellStyle, textAlign: 'right' }}>{n2(r * (1 + tr / 100))}</td>
                      <td style={{ ...cellStyle, textAlign: 'right' }}>{n2(tr)}</td>
                      <td style={{ ...cellStyle, textAlign: 'right', borderRight: 'none', fontWeight: 600 }}>-{n2(amt)}</td>
                    </tr>
                  );
                })}
              </>
            )}

            {/* Spacer rows to preserve classic full-page boxed table height */}
            {Array.from({ length: Math.max(0, 10 - validItems.length - validReturns.length) }).map((_, i) => (
              <tr key={`pad-${i}`} style={{ height: '18px' }}>
                {Array.from({ length: 12 }).map((__, c) => (
                  <td key={c} style={{ ...cellStyle, borderRight: c === 11 ? 'none' : '1px solid #000' }}>&nbsp;</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>

        {/* Brand / Notes Strip */}
        <div style={{ borderTop: '1px solid #000', borderBottom: '1px solid #000', padding: '2px 5px', fontSize: '9.5px', fontWeight: 700, letterSpacing: '0.02em' }}>
          {customNotes?.replace(/<[^>]+>/g, '').trim() || profile.brandStrip || 'HIMALAYA,ARISTO,ALKEM,FDC,CORONA,ABBOTT,REPTAKOS,RONAD,AGLOWMED,GSK,ARBRO,'}
        </div>

        {/* Bottom Summary Split: GST Breakdown Table + Totals */}
        <div style={{ display: 'flex', borderBottom: '1px solid #000' }}>
          <div style={{ width: '64%', borderRight: '1px solid #000' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '9.8px' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid #000' }}>
                  <th style={{ ...cellStyle, textAlign: 'left' }}>CLASS</th>
                  <th style={{ ...cellStyle, textAlign: 'right' }}>TOTAL</th>
                  <th style={{ ...cellStyle, textAlign: 'right' }}>SCH.</th>
                  <th style={{ ...cellStyle, textAlign: 'right' }}>DISC.</th>
                  <th style={{ ...cellStyle, textAlign: 'right' }}>{isInterstate ? 'IGST' : 'CGST'}</th>
                  <th style={{ ...cellStyle, textAlign: 'right', borderRight: 'none' }}>{isInterstate ? 'TOTAL IGST' : 'SGST'}</th>
                </tr>
              </thead>
              <tbody>
                {slabRows.map(([rate, val]) => (
                  <tr key={rate} style={{ borderBottom: '1px solid #000' }}>
                    <td style={{ ...cellStyle, textAlign: 'left' }}>{isInterstate ? `IGST ${n2(rate)}` : `GST ${n2(rate)}`}</td>
                    <td style={{ ...cellStyle, textAlign: 'right' }}>{n2(val.total)}</td>
                    <td style={{ ...cellStyle, textAlign: 'right' }}>{n2(val.sch)}</td>
                    <td style={{ ...cellStyle, textAlign: 'right' }}>{n2(val.disc)}</td>
                    <td style={{ ...cellStyle, textAlign: 'right' }}>{n2(isInterstate ? val.tax : val.tax / 2)}</td>
                    <td style={{ ...cellStyle, textAlign: 'right', borderRight: 'none' }}>{n2(isInterstate ? val.tax : val.tax / 2)}</td>
                  </tr>
                ))}
                <tr style={{ fontWeight: 700 }}>
                  <td style={{ ...cellStyle, textAlign: 'left' }}>TOTAL</td>
                  <td style={{ ...cellStyle, textAlign: 'right' }}>{n2(slabTotals.total)}</td>
                  <td style={{ ...cellStyle, textAlign: 'right' }}>{n2(slabTotals.sch)}</td>
                  <td style={{ ...cellStyle, textAlign: 'right' }}>{n2(slabTotals.disc)}</td>
                  <td style={{ ...cellStyle, textAlign: 'right' }}>{n2(isInterstate ? slabTotals.tax : slabTotals.tax / 2)}</td>
                  <td style={{ ...cellStyle, textAlign: 'right', borderRight: 'none' }}>{n2(isInterstate ? slabTotals.tax : slabTotals.tax / 2)}</td>
                </tr>
              </tbody>
            </table>
          </div>

          <div style={{ width: '36%', padding: '4px 7px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', fontSize: '10.5px' }}>
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '2px' }}>
                <span>SUB TOTAL</span>
                <span>{n2(subTotal)}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '2px' }}>
                <span>{isInterstate ? 'IGST PAYBLE' : 'CGST + SGST'}</span>
                <span>{n2(totalTax)}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '2px' }}>
                <span>PAYBLE</span>
                <span>{n2(roundOff)}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '2px' }}>
                <span>CR/DR NOTE</span>
                <span>{crDrNote > 0 ? `-${n2(crDrNote)}` : '0.00'}</span>
              </div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px solid #000', paddingTop: '3px', fontWeight: 800, fontSize: '12px' }}>
              <span>GRAND TOTAL</span>
              <span>{n2(grandTotal)}</span>
            </div>
          </div>
        </div>

        {/* Amount in Words */}
        <div style={{ borderBottom: '1px solid #000', padding: '2px 6px', fontSize: '10px', fontWeight: 600 }}>
          Rs. {numberToWords(grandTotal)} only
        </div>

        {/* Footer: Bank Details | Receiver & Time | Signature */}
        <div style={{ display: 'flex', minHeight: '56px' }}>
          <div style={{ width: '50%', padding: '4px 7px', borderRight: '1px solid #000', fontSize: '10px' }}>
            <div style={{ fontWeight: 800, fontSize: '11px' }}>BANK DETAILS</div>
            <div>A/C {bankAcc} IFSC {bankIfsc} {bankName}</div>
            <div>THANKS FOR VISITING {bizName}{payUpi ? ` (UPI ID ${payUpi})` : ''}</div>
          </div>
          <div style={{ width: '22%', padding: '4px 7px', borderRight: '1px solid #000', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', fontSize: '10.5px', fontWeight: 700 }}>
            <div>Reciver</div>
            <div>Time : {invTime}</div>
          </div>
          <div style={{ width: '28%', padding: '4px 7px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', fontSize: '10px' }}>
            <div style={{ fontWeight: 700 }}>For {bizName}</div>
            {sig?.show && (sig?.sigImg || sig?.stampImg) ? (
              <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center' }}>
                <SignatureImages sigImg={sig.sigImg} stampImg={sig.stampImg} sigHeight={36} stampHeight={40} layout={sig.layout} />
              </div>
            ) : <div style={{ height: 24 }} />}
          </div>
        </div>
      </div>
    </div>
  );
}
