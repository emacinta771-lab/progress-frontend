import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import html2canvas from 'html2canvas';

function SchoolCrest() {
  return (
    <img
      src="/image.png"
      className="receipt-crest"
      alt="Progress Schools logo"
    />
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
  const receiptRef = useRef(null);
  const [exporting, setExporting] = useState(false);
  const [pngPreview, setPngPreview] = useState('');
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

  const formatDateForReceipt = (value) => {
    if (!value) return '';
    const match = String(value).match(/^(\d{4})-(\d{2})-(\d{2})/);
    return match ? `${match[3]}/${match[2]}/${match[1]}` : String(value);
  };

  useEffect(() => {
    if (!payment) return;
    const name = student?.first_name && student?.last_name
      ? `${student.first_name} ${student.last_name}`
      : payment.student_name || '';
    setReceiptNo(payment.receipt_number || '');
    setDate(formatDateForReceipt(payment.payment_date));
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

  const createPng = useCallback(async () => {
    if (!receiptRef.current) return '';
    const canvas = await html2canvas(receiptRef.current, {
      scale: 3,
      useCORS: true,
      backgroundColor: '#ffffff',
      logging: false
    });
    return canvas.toDataURL('image/png');
  }, []);

  useEffect(() => {
    if (!payment) return undefined;
    setPngPreview('');
    const timer = window.setTimeout(async () => {
      try {
        const png = await createPng();
        if (png) setPngPreview(png);
      } catch (error) {
        console.error('Failed to create PNG receipt preview:', error);
      }
    }, 500);
    return () => window.clearTimeout(timer);
  }, [payment, student, createPng]);

  const downloadPng = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      const png = pngPreview || await createPng();
      if (!png) return;
      const link = document.createElement('a');
      const safeReceiptNo = (receiptNo || 'receipt').replace(/[^a-z0-9_-]/gi, '-');
      link.download = `Progress-Schools-Receipt-${safeReceiptNo}.png`;
      link.href = png;
      link.click();
    } finally {
      setExporting(false);
    }
  };

  const printPng = () => {
    if (!pngPreview) return;
    const printWindow = window.open('', '_blank');
    if (!printWindow) return;
    printWindow.document.write(`<!doctype html><html><head><title>Receipt</title><style>@page{size:A5 portrait;margin:5mm}html,body{margin:0;display:flex;justify-content:center}img{width:138mm;height:auto}</style></head><body><img src="${pngPreview}" /></body></html>`);
    printWindow.document.close();
    printWindow.onload = () => printWindow.print();
  };

  return (
    <div className="receipt-modal-overlay">
      <style>{`
        .receipt-modal-overlay { position: fixed; inset: 0; z-index: 1000; overflow:auto; background:rgba(8,31,58,.72); padding:16px; }
        .receipt-action-bar { max-width:620px; margin:0 auto 8px; display:flex; justify-content:flex-end; gap:6px; }
        .receipt-action-bar button { border:0; border-radius:8px; padding:10px 16px; font-weight:800; cursor:pointer; }
        .receipt-action-bar .close { background:#f5f9ff; color:#092f63; }
        .receipt-action-bar .print { background:#0e5fd8; color:#fff; }
        .progress-schools-receipt { position:relative; max-width:620px; margin:auto; background:#f5f9ff; overflow:hidden; color:#092f63; box-shadow:0 12px 32px rgba(9,47,99,.22); }
        .receipt-capture-host { position:fixed !important; left:-10000px !important; top:0 !important; visibility:hidden !important; }
        .receipt-png-preview { display:block; max-width:620px; width:100%; height:auto; margin:auto; background:#f5f9ff; box-shadow:0 12px 32px rgba(9,47,99,.22); }
        .receipt-wave-top { height:44px; width:100%; display:block; }
        .receipt-body { padding:0 18px 16px; }
        .receipt-header { display:flex; align-items:center; justify-content:space-between; gap:12px; margin-top:-18px; }
        .receipt-brand { display:flex; align-items:center; gap:8px; }
        .receipt-crest { width:64px; height:64px; flex:none; object-fit:contain; filter:drop-shadow(0 2px 2px rgba(9,47,99,.12)); }
        .receipt-school-name { border-left:2px solid #092f63; padding-left:10px; }
        .receipt-school-name h1 { margin:0; color:#092f63; font-size:22px; line-height:1; font-weight:900; letter-spacing:-1px; }
        .receipt-school-name p { margin:3px 0 0; color:#55b8e8; font-size:10px; font-style:italic; }
        .receipt-meta { width:180px; display:grid; gap:3px; }
        .receipt-meta-row { display:flex; align-items:center; justify-content:flex-end; gap:5px; font-size:10px; font-weight:800; color:#092f63; }
        .receipt-meta input { width:102px; border:2px solid #55b8e8; border-radius:4px; padding:3px 5px; font-size:10px; background:#f5f9ff; }
        .receipt-ribbon { display:flex; align-items:center; gap:6px; margin-top:5px; }
        .receipt-ribbon-main { background:#092f63; color:#f5f9ff; font-size:14px; font-weight:900; letter-spacing:2px; padding:4px 18px 4px 14px; border-radius:0 6px 6px 0; }
        .receipt-ribbon-tail { width:22px; height:24px; transform:skewX(-24deg); background:#55b8e8; }
        .receipt-fields { margin-top:8px; display:grid; gap:5px; font-size:10px; }
        .receipt-field { display:flex; align-items:end; gap:8px; }
        .receipt-field label,.receipt-purpose>span { color:#092f63; font-weight:800; flex:none; }
        .receipt-field input,.receipt-purpose input[type=text] { width:100%; border:0; border-bottom:2px solid #55b8e8; padding:2px 4px; background:transparent; }
        .receipt-purpose { display:flex; flex-wrap:wrap; align-items:center; gap:14px; }
        .receipt-purpose label { display:flex; align-items:center; gap:6px; }
        .receipt-purpose input[type=checkbox] { width:14px; height:14px; accent-color:#0e5fd8; }
        .receipt-purpose label:last-child { flex:1; } .receipt-purpose label:last-child input[type=text] { min-width:120px; }
        .receipt-table { width:100%; border-collapse:collapse; margin-top:8px; font-size:10px; }
        .receipt-table th { background:#092f63; color:#f5f9ff; border:1px solid #55b8e8; padding:4px 3px; }
        .receipt-table td { border:1px solid #55b8e8; height:24px; background:#f5f9ff; }
        .receipt-table td:first-child { width:38px; text-align:center; background:#092f63; color:#f5f9ff; font-weight:800; }
        .receipt-table td:nth-child(3){width:45px}.receipt-table td:nth-child(4){width:92px}.receipt-table td:nth-child(5){width:92px;text-align:right;padding-right:6px}
        .receipt-table input { width:100%; height:22px; border:0; padding:0 5px; background:transparent; }
        .receipt-table input[type=number]{text-align:right}
        .receipt-bottom { display:flex; justify-content:space-between; align-items:flex-start; gap:12px; margin-top:8px; }
        .receipt-method { display:grid; gap:3px; font-size:10px; }
        .receipt-method-title { color:#092f63; font-weight:900; }
        .receipt-method label { display:flex; align-items:center; gap:6px; color:#092f63; font-weight:800; }
        .receipt-method input[type=checkbox]{width:14px;height:14px;accent-color:#0e5fd8}.receipt-method input[type=text]{border:0;border-bottom:2px solid #55b8e8;padding:2px;background:#f5f9ff}
        .receipt-totals { width:220px; border:1px solid #55b8e8; }
        .receipt-total-row { display:grid; grid-template-columns:1fr 92px; border-bottom:1px solid #55b8e8; }
        .receipt-total-row:last-child{border-bottom:0}.receipt-total-label{background:#092f63;color:#f5f9ff;text-align:center;padding:4px;font-weight:800}
        .receipt-total-value{padding:4px;text-align:right;font-weight:800;background:#f5f9ff}.receipt-total-row:last-child .receipt-total-label{background:#092f63;font-size:11px}.receipt-total-row:last-child .receipt-total-value{background:#eaf6ff;color:#092f63;font-size:11px}
        .receipt-total-value input{width:100%;border:0;text-align:right;font-weight:800}
        .receipt-signatures { display:grid; grid-template-columns:1fr 1fr; gap:28px; margin-top:16px; }
        .receipt-signature { text-align:center }.receipt-signature input{width:100%;border:0;border-bottom:2px solid #092f63;text-align:center;padding:2px;background:#f5f9ff}.receipt-signature p{margin:4px 0 0;color:#092f63;font-size:10px;font-weight:800}
        .receipt-wave-bottom { height:34px; width:100%; display:block; }
        @media (max-width:700px) { .receipt-modal-overlay{padding:8px}.receipt-body{padding:0 16px 24px}.receipt-header{align-items:flex-start}.receipt-school-name h1{font-size:24px}.receipt-crest{width:72px;height:82px}.receipt-meta{width:210px}.receipt-bottom{flex-direction:column}.receipt-totals{width:100%}.receipt-signatures{gap:20px}.receipt-table{min-width:680px}.progress-schools-receipt{overflow-x:auto} }
        @media print {
          @page { size:A5 portrait; margin:5mm; }
          body * { visibility:hidden !important; }
          .progress-schools-receipt, .progress-schools-receipt * { visibility:visible !important; }
          .progress-schools-receipt { position:absolute; left:0; top:0; width:138mm; max-width:none; box-shadow:none; overflow:hidden; }
          .receipt-modal-overlay { position:static; padding:0; background:#fff; overflow:visible; }
          .receipt-action-bar { display:none !important; }
        }
      `}</style>

      <div className="receipt-action-bar">
        <button type="button" className="close" onClick={onClose}>Close</button>
        <button type="button" className="print" onClick={downloadPng} disabled={exporting}>
          {exporting ? 'Creating PNG...' : 'Download PNG'}
        </button>
        <button type="button" className="print" onClick={printPng} disabled={!pngPreview}>Print PNG</button>
      </div>

      {pngPreview && (
        <img className="receipt-png-preview" src={pngPreview} alt={`Progress Schools receipt ${receiptNo}`} />
      )}

      <div ref={receiptRef} className={`progress-schools-receipt${pngPreview ? ' receipt-capture-host' : ''}`}>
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
              <div className="receipt-meta-row"><label>Date:</label><input type="text" inputMode="numeric" placeholder="DD/MM/YYYY" value={date} onChange={(e) => setDate(e.target.value)} /></div>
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
