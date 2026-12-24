import React, { useEffect, useMemo, useState } from 'react';

function SchoolCrest() {
  return (
    <svg viewBox="0 0 120 135" className="receipt-crest" aria-label="Progress Schools Crest">
      <path d="M12 8 H108 V62 C108 98 60 128 60 128 C60 128 12 98 12 62 Z" fill="#13335a" stroke="#e5b828" strokeWidth="4" />
      <path d="M16 12 H104 V30 H16 Z" fill="#13335a" />
      <text x="60" y="24" textAnchor="middle" fill="#fff" fontSize="11.5" fontWeight="700" fontFamily="sans-serif">Progress schools</text>
      <circle cx="60" cy="64" r="24" fill="#1d6fa5" stroke="#e5b828" strokeWidth="2.5" />
      <g stroke="#f4d03f" strokeWidth="2.2" strokeLinecap="round">
        <line x1="60" y1="36" x2="60" y2="48" /><line x1="42" y1="43" x2="50" y2="52" />
        <line x1="78" y1="43" x2="70" y2="52" /><line x1="35" y1="58" x2="46" y2="61" />
        <line x1="85" y1="58" x2="74" y2="61" />
      </g>
      <path d="M42 74 Q51 69 60 74 Q69 69 78 74 L78 85 Q69 80 60 85 Q51 80 42 85 Z" fill="#168aad" stroke="#fff" strokeWidth="1.8" />
      <line x1="60" y1="74" x2="60" y2="85" stroke="#fff" strokeWidth="1.5" />
      <path d="M15 76 Q60 118 105 76 L98 95 Q60 124 22 95 Z" fill="#13335a" stroke="#e5b828" strokeWidth="2" />
      <text x="60" y="104" textAnchor="middle" fill="#f4d03f" fontSize="7.2" fontWeight="600" fontFamily="sans-serif">Scholastica Excellentia et Desplina</text>
    </svg>
  );
}

const numberFormat = (value) =>
  Number.isFinite(Number(value))
    ? Number(value).toLocaleString('en-US', { maximumFractionDigits: 2 })
    : '';

const amountInWordsFor = (value) => {
  const amount = Math.round(Number(value) || 0);
  if (!amount) return '';
  const ones = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
  const underHundred = (number) => number < 20
    ? ones[number]
    : `${tens[Math.floor(number / 10)]}${number % 10 ? ` ${ones[number % 10]}` : ''}`;
  const underThousand = (number) => number < 100
    ? underHundred(number)
    : `${ones[Math.floor(number / 100)]} Hundred${number % 100 ? ` ${underHundred(number % 100)}` : ''}`;
  const parts = [];
  const scales = [
    [1000000000, 'Billion'],
    [1000000, 'Million'],
    [1000, 'Thousand']
  ];
  let remainder = amount;
  scales.forEach(([scale, label]) => {
    if (remainder >= scale) {
      const count = Math.floor(remainder / scale);
      parts.push(`${underThousand(count)} ${label}`);
      remainder %= scale;
    }
  });
  if (remainder) parts.push(underThousand(remainder));
  return `${parts.join(' ')} Malawi Kwacha`;
};

export default function ProgressSchoolsReceipt({ payment, student, onClose }) {
  const [receiptNo, setReceiptNo] = useState('');
  const [date, setDate] = useState('');
  const [receivedFrom, setReceivedFrom] = useState('');
  const [amountInWords, setAmountInWords] = useState('');
  const [purpose, setPurpose] = useState({ schoolFees: true, examFees: false, uniform: false, other: false, otherText: '' });
  const [rows, setRows] = useState([{ id: 1, description: '', qty: '1', unitPrice: '' }, { id: 2, description: '', qty: '', unitPrice: '' }, { id: 3, description: '', qty: '', unitPrice: '' }, { id: 4, description: '', qty: '', unitPrice: '' }, { id: 5, description: '', qty: '', unitPrice: '' }]);
  const [paymentMethod, setPaymentMethod] = useState({ cash: true, mobileMoney: false, bankTransfer: false, other: false, otherText: '' });
  const [discount, setDiscount] = useState('');
  const [receivedBy, setReceivedBy] = useState('');
  const [issuedBy, setIssuedBy] = useState('');

  useEffect(() => {
    if (!payment) return;
    const name = student?.first_name && student?.last_name
      ? `${student.first_name} ${student.last_name}`
      : payment.student_name || '';
    setReceiptNo(payment.receipt_number || '');
    setDate(payment.payment_date || '');
    setReceivedFrom(name);
    setAmountInWords(amountInWordsFor(payment.amount));
    setRows((prev) => prev.map((row, index) =>
      index === 0
        ? { ...row, description: payment.payment_type || payment.notes || 'School Fees', qty: '1', unitPrice: String(payment.amount || '') }
        : row
    ));
    setPurpose({
      schoolFees: (payment.payment_type || '').toLowerCase().includes('school'),
      examFees: (payment.payment_type || '').toLowerCase().includes('exam'),
      uniform: (payment.payment_type || '').toLowerCase().includes('uniform'),
      other: !(payment.payment_type || '').match(/school|exam|uniform/i),
      otherText: !(payment.payment_type || '').match(/school|exam|uniform/i) ? payment.payment_type || '' : ''
    });
    const method = (payment.payment_method || '').toLowerCase();
    setPaymentMethod({
      cash: method === 'cash',
      mobileMoney: method.includes('mobile'),
      bankTransfer: method.includes('bank') || method.includes('transfer'),
      other: method && !['cash'].includes(method) && !method.includes('mobile') && !method.includes('bank') && !method.includes('transfer'),
      otherText: method && !['cash'].includes(method) && !method.includes('mobile') && !method.includes('bank') && !method.includes('transfer') ? payment.payment_method : ''
    });
  }, [payment, student]);

  const total = useMemo(() => {
    const subtotal = rows.reduce((sum, row) => sum + (parseFloat(row.qty) || 0) * (parseFloat(row.unitPrice) || 0), 0);
    return Math.max(0, subtotal - (parseFloat(discount) || 0));
  }, [rows, discount]);

  const subtotal = useMemo(
    () => rows.reduce((sum, row) => sum + (parseFloat(row.qty) || 0) * (parseFloat(row.unitPrice) || 0), 0),
    [rows]
  );

  const updateRow = (index, field, value) => {
    setRows((prev) => prev.map((row, i) => i === index ? { ...row, [field]: value } : row));
  };

  return (
    <div className="receipt-modal-overlay">
      <style>{`
        .receipt-modal-overlay { position: fixed; inset: 0; z-index: 1000; overflow:auto; background:rgba(8,31,58,.72); padding:24px; }
        .receipt-action-bar { max-width:1000px; margin:0 auto 12px; display:flex; justify-content:flex-end; gap:8px; }
        .receipt-action-bar button { border:0; border-radius:8px; padding:10px 16px; font-weight:800; cursor:pointer; }
        .receipt-action-bar .close { background:#eef4fb; color:#0d3b66; }
        .receipt-action-bar .print { background:#0f6b99; color:#fff; }
        .progress-schools-receipt { position:relative; max-width:1000px; margin:auto; background:#fff; overflow:hidden; color:#14243a; box-shadow:0 18px 50px rgba(0,0,0,.25); }
        .receipt-wave-top { height:78px; width:100%; display:block; }
        .receipt-body { padding:0 40px 36px; }
        .receipt-header { display:flex; align-items:center; justify-content:space-between; gap:24px; margin-top:-28px; }
        .receipt-brand { display:flex; align-items:center; gap:14px; }
        .receipt-crest { width:100px; height:112px; flex:none; filter:drop-shadow(0 2px 2px rgba(0,0,0,.12)); }
        .receipt-school-name { border-left:2px solid #0d3b66; padding-left:14px; }
        .receipt-school-name h1 { margin:0; color:#0d3b66; font-size:36px; line-height:1; font-weight:900; letter-spacing:-1px; }
        .receipt-school-name p { margin:5px 0 0; color:#0f6b99; font-size:16px; font-style:italic; }
        .receipt-meta { width:270px; display:grid; gap:7px; }
        .receipt-meta-row { display:flex; align-items:center; justify-content:flex-end; gap:8px; font-size:13px; font-weight:800; color:#0d3b66; }
        .receipt-meta input { width:145px; border:2px solid #0f6b99; border-radius:5px; padding:6px 8px; }
        .receipt-ribbon { display:flex; align-items:center; gap:8px; margin-top:8px; }
        .receipt-ribbon-main { background:#0d6d7a; color:#fff; font-size:20px; font-weight:900; letter-spacing:3px; padding:7px 30px 7px 24px; border-radius:0 8px 8px 0; }
        .receipt-ribbon-tail { width:32px; height:34px; transform:skewX(-24deg); background:#29b6d8; }
        .receipt-fields { margin-top:18px; display:grid; gap:10px; font-size:14px; }
        .receipt-field { display:flex; align-items:end; gap:8px; }
        .receipt-field label,.receipt-purpose>span { color:#0d3b66; font-weight:800; flex:none; }
        .receipt-field input,.receipt-purpose input[type=text] { width:100%; border:0; border-bottom:2px solid #0f6b99; padding:3px 5px; background:transparent; }
        .receipt-purpose { display:flex; flex-wrap:wrap; align-items:center; gap:14px; }
        .receipt-purpose label { display:flex; align-items:center; gap:6px; }
        .receipt-purpose input[type=checkbox] { width:17px; height:17px; accent-color:#0f6b99; }
        .receipt-purpose label:last-child { flex:1; } .receipt-purpose label:last-child input[type=text] { min-width:120px; }
        .receipt-table { width:100%; border-collapse:collapse; margin-top:18px; font-size:14px; }
        .receipt-table th { background:#0d6d7a; color:#fff; border:1px solid #29b6d8; padding:7px 4px; }
        .receipt-table td { border:1px solid #29b6d8; height:38px; }
        .receipt-table td:first-child { width:46px; text-align:center; background:#0d6d7a; color:#fff; font-weight:800; }
        .receipt-table td:nth-child(3){width:85px}.receipt-table td:nth-child(4){width:150px}.receipt-table td:nth-child(5){width:150px;text-align:right;padding-right:10px}
        .receipt-table input { width:100%; height:36px; border:0; padding:0 8px; background:transparent; }
        .receipt-table input[type=number]{text-align:right}
        .receipt-bottom { display:flex; justify-content:space-between; align-items:flex-start; gap:24px; margin-top:18px; }
        .receipt-method { display:grid; gap:8px; font-size:14px; }
        .receipt-method-title { color:#0f6b99; font-weight:900; }
        .receipt-method label { display:flex; align-items:center; gap:8px; color:#0d3b66; font-weight:800; }
        .receipt-method input[type=checkbox]{width:18px;height:18px;accent-color:#0f6b99}.receipt-method input[type=text]{border:0;border-bottom:2px solid #0f6b99;padding:3px}
        .receipt-totals { width:320px; border:1px solid #29b6d8; }
        .receipt-total-row { display:grid; grid-template-columns:1fr 140px; border-bottom:1px solid #29b6d8; }
        .receipt-total-row:last-child{border-bottom:0}.receipt-total-label{background:#0d6d7a;color:#fff;text-align:center;padding:8px;font-weight:800}
        .receipt-total-value{padding:8px;text-align:right;font-weight:800}.receipt-total-row:last-child .receipt-total-label{background:#0d3b66;font-size:16px}.receipt-total-row:last-child .receipt-total-value{background:#edf8fc;color:#0d3b66;font-size:16px}
        .receipt-total-value input{width:100%;border:0;text-align:right;font-weight:800}
        .receipt-signatures { display:grid; grid-template-columns:1fr 1fr; gap:70px; margin-top:42px; }
        .receipt-signature { text-align:center }.receipt-signature input{width:100%;border:0;border-bottom:2px solid #0d3b66;text-align:center;padding:3px}.receipt-signature p{margin:6px 0 0;color:#0d3b66;font-size:13px;font-weight:800}
        .receipt-wave-bottom { height:62px; width:100%; display:block; }
        @media (max-width:700px) { .receipt-modal-overlay{padding:8px}.receipt-body{padding:0 16px 24px}.receipt-header{align-items:flex-start}.receipt-school-name h1{font-size:24px}.receipt-crest{width:72px;height:82px}.receipt-meta{width:210px}.receipt-bottom{flex-direction:column}.receipt-totals{width:100%}.receipt-signatures{gap:20px}.receipt-table{min-width:680px}.progress-schools-receipt{overflow-x:auto} }
        @media print {
          @page { size:A4 portrait; margin:8mm; }
          body * { visibility:hidden !important; }
          .progress-schools-receipt, .progress-schools-receipt * { visibility:visible !important; }
          .progress-schools-receipt { position:absolute; left:0; top:0; width:194mm; max-width:none; box-shadow:none; overflow:hidden; }
          .receipt-modal-overlay { position:static; padding:0; background:#fff; overflow:visible; }
          .receipt-action-bar { display:none !important; }
        }
      `}</style>

      <div className="receipt-action-bar">
        <button type="button" className="close" onClick={onClose}>Close</button>
        <button type="button" className="print" onClick={() => window.print()}>Print Receipt</button>
      </div>

      <div className="progress-schools-receipt">
        <svg className="receipt-wave-top" viewBox="0 0 1200 110" preserveAspectRatio="none">
          <path d="M0,0 L1200,0 L1200,95 C980,120 830,15 560,55 C340,88 170,40 0,72 Z" fill="#14a3c7" opacity=".7" />
          <path d="M0,0 L1200,0 L1200,58 C950,90 770,5 490,48 C270,82 110,28 0,48 Z" fill="#0d3b66" />
        </svg>
        <div className="receipt-body">
          <div className="receipt-header">
            <div className="receipt-brand">
              <SchoolCrest />
              <div className="receipt-school-name"><h1>PROGRESS SCHOOLS</h1><p>Scholastica Excellentia et Desplina</p></div>
            </div>
            <div className="receipt-meta">
              <div className="receipt-meta-row"><label>Receipt No:</label><input value={receiptNo} onChange={(e) => setReceiptNo(e.target.value)} /></div>
              <div className="receipt-meta-row"><label>Date:</label><input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></div>
            </div>
          </div>
          <div className="receipt-ribbon"><div className="receipt-ribbon-main">RECEIPT</div><div className="receipt-ribbon-tail" /></div>
          <div className="receipt-fields">
            <div className="receipt-field"><label>Received from:</label><input value={receivedFrom} onChange={(e) => setReceivedFrom(e.target.value)} /></div>
            <div className="receipt-field"><label>Amount in words:</label><input value={amountInWords} onChange={(e) => setAmountInWords(e.target.value)} /></div>
            <div className="receipt-purpose">
              <span>For:</span>
              {[['schoolFees','School Fees'],['examFees','Examination Fees'],['uniform','Uniform']].map(([key,label]) =>
                <label key={key}><input type="checkbox" checked={purpose[key]} onChange={(e) => setPurpose((p) => ({ ...p, [key]: e.target.checked }))} />{label}</label>
              )}
              <label><input type="checkbox" checked={purpose.other} onChange={(e) => setPurpose((p) => ({ ...p, other:e.target.checked }))} />Other:<input type="text" value={purpose.otherText} onChange={(e) => setPurpose((p) => ({ ...p, other:true, otherText:e.target.value }))} /></label>
            </div>
          </div>
          <table className="receipt-table">
            <thead><tr><th>No.</th><th>Description</th><th>Qty</th><th>Unit Price (MWK)</th><th>Amount (MWK)</th></tr></thead>
            <tbody>{rows.map((row, index) => <tr key={row.id}>
              <td>{row.id}</td>
              <td><input value={row.description} onChange={(e) => updateRow(index,'description',e.target.value)} /></td>
              <td><input type="number" min="0" value={row.qty} onChange={(e) => updateRow(index,'qty',e.target.value)} /></td>
              <td><input type="number" min="0" value={row.unitPrice} onChange={(e) => updateRow(index,'unitPrice',e.target.value)} /></td>
              <td>{((parseFloat(row.qty)||0)*(parseFloat(row.unitPrice)||0)) ? numberFormat((parseFloat(row.qty)||0)*(parseFloat(row.unitPrice)||0)) : ''}</td>
            </tr>)}</tbody>
          </table>
          <div className="receipt-bottom">
            <div className="receipt-method">
              <div className="receipt-method-title">Payment Method:</div>
              {[['cash','Cash'],['mobileMoney','Mobile Money'],['bankTransfer','Bank Transfer']].map(([key,label]) =>
                <label key={key}><input type="checkbox" checked={paymentMethod[key]} onChange={(e) => setPaymentMethod((p) => ({ ...p, [key]:e.target.checked }))} />{label}</label>
              )}
              <label><input type="checkbox" checked={paymentMethod.other} onChange={(e) => setPaymentMethod((p) => ({ ...p, other:e.target.checked }))} />Other:<input type="text" value={paymentMethod.otherText} onChange={(e) => setPaymentMethod((p) => ({ ...p, other:true, otherText:e.target.value }))} /></label>
            </div>
            <div className="receipt-totals">
              <div className="receipt-total-row"><div className="receipt-total-label">Subtotal (MWK)</div><div className="receipt-total-value">{subtotal ? numberFormat(subtotal) : ''}</div></div>
              <div className="receipt-total-row"><div className="receipt-total-label">Discount (MWK)</div><div className="receipt-total-value"><input type="number" min="0" value={discount} onChange={(e) => setDiscount(e.target.value)} /></div></div>
              <div className="receipt-total-row"><div className="receipt-total-label">Total (MWK)</div><div className="receipt-total-value">{numberFormat(total)}</div></div>
            </div>
          </div>
          <div className="receipt-signatures">
            <div className="receipt-signature"><input value={receivedBy} onChange={(e) => setReceivedBy(e.target.value)} /><p>Received By (Name &amp; Signature)</p></div>
            <div className="receipt-signature"><input value={issuedBy} onChange={(e) => setIssuedBy(e.target.value)} /><p>Issued By (Name &amp; Signature)</p></div>
          </div>
        </div>
        <svg className="receipt-wave-bottom" viewBox="0 0 1200 100" preserveAspectRatio="none">
          <path d="M0,35 C220,90 430,5 710,45 C920,75 1070,35 1200,15 L1200,100 L0,100 Z" fill="#14a3c7" opacity=".75" />
          <path d="M0,65 C260,20 520,95 820,40 C990,10 1120,45 1200,55 L1200,100 L0,100 Z" fill="#0d6d7a" />
        </svg>
      </div>
    </div>
  );
}
