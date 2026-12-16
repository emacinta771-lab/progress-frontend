import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { studentAPI, paymentAPI } from '../services/api';

const NAV = [
  ['Dashboard', '/accountant-dashboard', '⌂'], ['Students', '/students', '♟'],
  ['Payments', '/payments', '▣'], ['Receipts', '/receipt-repository', '▤'],
  ['Reports', '/reports', '▥'], ['Fee Structure', '/fee-structure', '▧']
];
const TABS = [
  ['financial', 'Financial Report', '▥'], ['payments', 'Payment Report', '▣'],
  ['outstanding', 'Outstanding Fees', '◷'], ['statement', 'Student Statement', '▤']
];
const money = (n) => `MK ${Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
const num = (v) => Number.isFinite(Number(v)) ? Number(v) : 0;
const studentName = (s) => `${s.first_name || ''} ${s.last_name || ''}`.trim() || 'Unnamed student';
const paymentDate = (p) => {
  const d = new Date(p.payment_date || p.created_at || '');
  return Number.isNaN(d.getTime()) ? null : d;
};
const paid = (p) => ['completed', 'paid', 'success', 'successful'].includes(String(p.status || '').toLowerCase());

export default function Reports({ embedded = false }) {
  const { user } = useAuth();
  const [tab, setTab] = useState('financial');
  const [students, setStudents] = useState([]);
  const [payments, setPayments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const yearNow = new Date().getFullYear();
  const [year, setYear] = useState(String(yearNow));
  const [from, setFrom] = useState(`${yearNow}-01-01`);
  const [to, setTo] = useState(`${yearNow}-12-31`);
  const [term, setTerm] = useState('all');
  const [standard, setStandard] = useState('all');
  const [studentId, setStudentId] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const [s, p] = await Promise.all([studentAPI.getAll(), paymentAPI.getAllPayments(100)]);
      setStudents(s.data?.students || []);
      setPayments(p.data?.payments || []);
    } catch (e) {
      setError(e.response?.data?.error || e.message || 'Unable to load financial report data.');
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  const filteredStudents = useMemo(() => students.filter(s =>
    standard === 'all' || String(s.current_standard ?? s.standard ?? '') === standard
  ), [students, standard]);

  const filteredPayments = useMemo(() => payments.filter(p => {
    const d = paymentDate(p);
    if (!d) return false;
    const iso = d.toISOString().slice(0, 10);
    if (from && iso < from) return false;
    if (to && iso > to) return false;
    if (term !== 'all' && String(p.term || '').toLowerCase() !== term.toLowerCase()) return false;
    if (standard !== 'all' && String(p.current_standard ?? p.standard ?? '') !== standard) return false;
    return true;
  }), [payments, from, to, term, standard]);

  const completed = filteredPayments.filter(paid);
  const collected = completed.reduce((a, p) => a + num(p.amount), 0);
  const outstanding = filteredStudents.reduce((a, s) => a + num(s.outstanding_balance), 0);
  const billedExists = filteredStudents.some(s => s.total_fees != null || s.fees_billed != null || s.fee_total != null);
  const billed = filteredStudents.reduce((a, s) => a + num(s.total_fees ?? s.fees_billed ?? s.fee_total), 0);
  const rate = billedExists && billed > 0 ? collected / billed * 100 : null;

  const standards = useMemo(() => {
    const keys = [...new Set(filteredStudents.map(s => String(s.current_standard ?? s.standard ?? '')).filter(Boolean))]
      .sort((a, b) => Number(a) - Number(b));
    return keys.map(k => {
      const group = filteredStudents.filter(s => String(s.current_standard ?? s.standard ?? '') === k);
      const groupPayments = completed.filter(p => String(p.current_standard ?? p.standard ?? '') === k);
      const b = group.reduce((a, s) => a + num(s.total_fees ?? s.fees_billed ?? s.fee_total), 0);
      const c = groupPayments.reduce((a, p) => a + num(p.amount), 0);
      return { standard: k, count: group.length, billed: b,
        collected: c, outstanding: group.reduce((a, s) => a + num(s.outstanding_balance), 0),
        rate: b > 0 ? c / b * 100 : null };
    });
  }, [filteredStudents, completed]);

  const terms = ['Term 1', 'Term 2', 'Term 3'].map(t => {
    const ps = payments.filter(p => String(p.term || '').toLowerCase() === t.toLowerCase() && paid(p));
    const termBilled = filteredStudents.reduce((a, s) =>
      a + num(s.term_fees?.[t] ?? s[`${t.toLowerCase().replace(' ', '_')}_fees`]), 0);
    return { name: t, billed: termBilled, collected: ps.reduce((a, p) => a + num(p.amount), 0) };
  });
  const maxBar = Math.max(1, ...terms.flatMap(t => [t.billed, t.collected]));

  const selectedStudent = students.find(s => String(s.id) === String(studentId));
  const studentPayments = payments.filter(p =>
    String(p.student_id ?? p.student?.id ?? '') === String(studentId)
  ).sort((a, b) => (paymentDate(b)?.getTime() || 0) - (paymentDate(a)?.getTime() || 0));

  const exportCSV = () => {
    let rows;
    if (tab === 'outstanding') rows = filteredStudents.filter(s => num(s.outstanding_balance) > 0).map(s => ({
      Student: studentName(s), Code: s.student_code || s.student_id || '',
      Standard: s.current_standard || s.standard || '', 'Outstanding MK': num(s.outstanding_balance)
    }));
    else rows = filteredPayments.map(p => ({
      Student: p.student_name || 'N/A', Amount: num(p.amount), Method: p.payment_method || 'Cash',
      Receipt: p.receipt_number || 'N/A', Date: paymentDate(p)?.toLocaleDateString() || '',
      Status: p.status || 'Pending'
    }));
    if (!rows.length) { setError('No records available to export for these filters.'); return; }
    const headers = Object.keys(rows[0]);
    const csv = [headers.join(','), ...rows.map(r => headers.map(h => `"${String(r[h] ?? '').replace(/"/g, '""')}"`).join(','))].join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
    const a = document.createElement('a'); a.href = url;
    a.download = `progress-primary-${tab}-report-${new Date().toISOString().slice(0,10)}.csv`;
    document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
    setNotice('Report exported successfully.');
  };

  const refresh = async () => {
    setRefreshing(true); setNotice('');
    await load();
    setRefreshing(false);
    setNotice('Report data refreshed.');
  };

  const paymentTable = (rows) => (
    <div className="fr-table-scroll"><table className="fr-table">
      <thead><tr><th>Student</th><th>Amount</th><th>Method</th><th>Receipt</th><th>Date</th><th>Status</th></tr></thead>
      <tbody>{rows.map((p, i) => <tr key={p.id || p.receipt_number || i}>
        <td>{p.student_name || 'N/A'}</td><td className="fr-money">{money(p.amount)}</td>
        <td>{p.payment_method || 'Cash'}</td><td>{p.receipt_number || 'N/A'}</td>
        <td>{paymentDate(p)?.toLocaleDateString() || 'N/A'}</td>
        <td><span className={`fr-status ${paid(p) ? 'is-paid' : 'is-pending'}`}>{p.status || 'Pending'}</span></td>
      </tr>)}</tbody></table></div>
  );

  return <div className={`fr-page ${embedded ? 'is-embedded' : ''}`}>
    <style>{`
      .fr-page{--navy:#061d59;--azure:#078cf0;--ice:#f3f9ff;--line:#d5e6f8;min-height:100vh;background:var(--ice);color:var(--navy);font-family:Inter,system-ui,sans-serif;padding-bottom:28px}
      .fr-page *{box-sizing:border-box}.fr-layout{display:grid;grid-template-columns:220px minmax(0,1fr);min-height:100vh}
      .fr-sidebar{background:linear-gradient(180deg,#061d59,#082b70);color:white;padding:18px 13px}
      .fr-brand{display:flex;flex-direction:column;align-items:center;text-align:center;padding:8px 8px 20px;border-bottom:1px solid #ffffff40;font-size:16px;font-weight:800;line-height:1.35}
      .fr-brand img{width:92px;height:92px;object-fit:contain;background:white;border-radius:12px;margin-bottom:10px}
      .fr-nav{display:grid;gap:7px;margin-top:20px}.fr-nav a{display:flex;align-items:center;gap:13px;padding:11px 12px;border-radius:9px;color:#eaf3ff;text-decoration:none;font-size:13px;font-weight:650}
      .fr-nav a.active,.fr-nav a:hover{background:var(--azure);color:white}.fr-nav-icon{width:22px;text-align:center;font-size:18px}
      .fr-main{min-width:0}.fr-topbar{height:65px;background:white;border-bottom:1px solid var(--line);display:flex;align-items:center;gap:16px;padding:0 22px}
      .fr-menu{border:0;background:transparent;color:var(--navy);font-size:24px;cursor:pointer}.fr-title{font-size:24px;font-weight:850;flex:1;margin:0}
      .fr-top-actions{display:flex;align-items:center;gap:15px}.fr-year{border:1px solid #c9d9eb;border-radius:9px;padding:9px 12px;color:var(--navy);background:white;font-weight:700}
      .fr-user{font-size:13px;font-weight:750;white-space:nowrap}.fr-content{padding:17px 20px 28px;max-width:1700px;margin:auto}
      .fr-tabs{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;margin-bottom:15px}
      .fr-tab{border:1px solid var(--line);border-radius:10px;padding:11px 8px;background:#dceeff;color:var(--navy);font-weight:800;font-size:13px;cursor:pointer}
      .fr-tab.active{background:var(--azure);border-color:var(--azure);color:white}.fr-tab span{font-size:16px;margin-right:7px}
      .fr-filters{display:grid;grid-template-columns:1.2fr 1.2fr .9fr .9fr auto;gap:11px;align-items:end;background:white;border:1px solid var(--line);border-radius:13px;padding:14px;margin-bottom:15px}
      .fr-field{display:grid;gap:5px;min-width:0}.fr-field label{font-size:11px;font-weight:800;color:#263d60}
      .fr-field input,.fr-field select{height:39px;width:100%;min-width:0;border:1px solid #c8d8eb;border-radius:8px;padding:7px 10px;background:white;color:#152d54;font-size:12px}
      .fr-primary{height:40px;padding:0 16px;border:1px solid var(--azure);border-radius:9px;background:var(--azure);color:white;font-size:12px;font-weight:800;cursor:pointer;white-space:nowrap}
      .fr-primary:disabled{opacity:.6}.fr-kpis{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:13px;margin-bottom:15px}
      .fr-kpi{display:flex;align-items:center;gap:13px;padding:14px;border-radius:14px;border:1px solid transparent;min-width:0}
      .fr-kpi.blue{background:#dceeff;border-color:#c5e2fb}.fr-kpi.green{background:#e0f8ee;border-color:#c9f0df}.fr-kpi.amber{background:#fff5dc;border-color:#f9e8bd}.fr-kpi.sky{background:#e1f2ff;border-color:#cbe7fb}
      .fr-kpi-icon{width:49px;height:49px;min-width:49px;border-radius:50%;display:grid;place-items:center;color:white;background:var(--azure);font-size:23px;font-weight:900}
      .fr-kpi.green .fr-kpi-icon{background:#31c64c}.fr-kpi.amber .fr-kpi-icon{background:#f5b91d}.fr-kpi-label{font-size:11px;font-weight:800;color:#263b5c}
      .fr-kpi-value{font-size:clamp(15px,1.5vw,23px);font-weight:900;margin-top:3px;overflow-wrap:anywhere}
      .fr-middle{display:grid;grid-template-columns:1.35fr .95fr;gap:15px;margin-bottom:15px}.fr-panel{background:white;border:1px solid var(--line);border-radius:13px;padding:14px;box-shadow:0 3px 12px #14416e0a;min-width:0}
      .fr-panel h2{font-size:17px;font-weight:900;margin:0 0 12px;padding-bottom:9px;border-bottom:1px solid #dce8f5}
      .fr-chart{height:205px;display:flex;align-items:flex-end;justify-content:space-around;gap:18px;padding:12px 10px 0;border-bottom:1px solid #cbd9e8;background:repeating-linear-gradient(to bottom,transparent 0,transparent 39px,#e7eef7 40px)}
      .fr-chart-group{height:100%;flex:1;display:flex;align-items:flex-end;justify-content:center;gap:6px;position:relative;padding-bottom:25px}
      .fr-bar{width:min(30%,48px);min-height:2px;border-radius:6px 6px 0 0;background:linear-gradient(#0da5f5,#0877dc)}
      .fr-bar.collected{background:linear-gradient(#51dc5c,#28b83e)}.fr-chart-label{position:absolute;bottom:3px;left:0;right:0;text-align:center;font-size:11px;font-weight:800}
      .fr-legend{display:flex;justify-content:center;gap:20px;margin-top:12px;font-size:11px;font-weight:800}.fr-legend span{display:inline-flex;align-items:center;gap:6px}
      .fr-dot{width:10px;height:10px;border-radius:3px;background:#078cf0}.fr-dot.green{background:#31c64c}
      .fr-summary{display:grid;gap:7px}.fr-summary-line{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:10px;border-radius:8px;font-size:12px;font-weight:750}
      .fr-summary-line strong{font-size:14px;text-align:right}.fr-summary-line.green{background:#e2f8ef}.fr-summary-line.red{background:#fff0f0}.fr-summary-line.blue{background:#e2f1ff}
      .fr-bottom{display:grid;grid-template-columns:minmax(0,1fr) 260px;gap:15px}.fr-table-scroll{width:100%;overflow-x:auto}
      .fr-table{width:100%;border-collapse:collapse;min-width:680px;text-align:left}.fr-table th{padding:9px 10px;background:#dceeff;color:#18345e;font-size:11px;white-space:nowrap}
      .fr-table td{padding:9px 10px;border-bottom:1px solid #e7eef6;font-size:11px;color:#344966;white-space:nowrap}
      .fr-table .fr-money{font-weight:850;color:var(--navy)}.fr-total td{background:#d8efff;font-weight:900;color:var(--navy)}
      .fr-rate,.fr-status{display:inline-block;padding:4px 9px;border-radius:20px;font-weight:850;font-size:10px}.fr-rate,.fr-status.is-paid{background:#d9f8df;color:#167337}.fr-status.is-pending{background:#fff0bd;color:#8c6200}
      .fr-actions{display:grid;gap:10px}.fr-action{min-height:42px;border:1px solid var(--azure);border-radius:9px;background:white;color:#0755a8;font-weight:850;font-size:12px;cursor:pointer}.fr-action.primary{background:var(--azure);color:white}
      .fr-alert{padding:10px 13px;margin-bottom:12px;border-radius:9px;font-size:12px}.fr-error{background:#fff0f0;color:#a52b35;border:1px solid #f4caca}.fr-success{background:#eafaf0;color:#176c43;border:1px solid #c8ecd5}
      .fr-empty{padding:32px;text-align:center;color:#73839a;font-size:13px}.fr-statement-head{display:flex;align-items:center;gap:12px;margin-bottom:13px}.fr-statement-head select{min-height:38px;border:1px solid #c8d8eb;border-radius:8px;padding:7px 10px}
      .fr-mobile-menu{display:none}
      @media(max-width:1100px){.fr-layout{grid-template-columns:190px minmax(0,1fr)}.fr-filters{grid-template-columns:repeat(2,minmax(0,1fr))}.fr-filters .fr-primary{grid-column:1/-1}.fr-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}.fr-middle{grid-template-columns:1fr}.fr-bottom{grid-template-columns:1fr}}
      @media(max-width:700px){.fr-layout{display:block}.fr-sidebar{display:none}.fr-topbar{height:60px;padding:0 12px;gap:9px}.fr-title{font-size:18px}.fr-top-actions{gap:8px}.fr-year{max-width:120px;padding:7px;font-size:10px}.fr-user{display:none}.fr-content{padding:12px 10px 24px}.fr-tabs{grid-template-columns:repeat(2,minmax(0,1fr));gap:7px}.fr-tab{font-size:11px;padding:10px 5px}.fr-filters{grid-template-columns:1fr 1fr;padding:11px;gap:9px}.fr-filters .fr-primary{grid-column:1/-1;width:100%}.fr-kpis{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.fr-kpi{padding:10px;gap:8px;border-radius:11px}.fr-kpi-icon{width:36px;height:36px;min-width:36px;font-size:18px}.fr-kpi-label{font-size:9px}.fr-kpi-value{font-size:13px}.fr-panel{padding:11px}.fr-panel h2{font-size:14px}.fr-chart{height:170px;gap:8px}.fr-chart-label{font-size:9px}.fr-summary-line{font-size:10px;padding:9px}.fr-summary-line strong{font-size:11px}.fr-bottom{grid-template-columns:1fr}.fr-actions{grid-template-columns:1fr 1fr}.fr-action{font-size:10px}.fr-mobile-menu{display:block;position:fixed;inset:0;z-index:100;background:#0008;opacity:0;pointer-events:none;transition:opacity .2s}.fr-mobile-menu.open{opacity:1;pointer-events:auto}.fr-mobile-drawer{width:min(80vw,290px);height:100%;background:#061d59;padding:20px 14px;transform:translateX(-100%);transition:transform .2s}.fr-mobile-menu.open .fr-mobile-drawer{transform:translateX(0)}.fr-mobile-drawer .fr-brand{margin-bottom:15px}.fr-mobile-drawer .fr-nav{margin-top:10px}}
      @media(max-width:380px){.fr-kpi{align-items:flex-start;flex-direction:column}.fr-kpi-value{font-size:12px}.fr-filters{grid-template-columns:1fr}.fr-filters .fr-primary{grid-column:auto}.fr-actions{grid-template-columns:1fr}.fr-title{font-size:16px}}
      @media print{.fr-sidebar,.fr-topbar,.fr-tabs,.fr-filters,.fr-actions,.fr-menu,.fr-mobile-menu{display:none!important}.fr-layout{display:block}.fr-content{padding:0;max-width:none}.fr-page{background:white}.fr-panel,.fr-kpi{break-inside:avoid;box-shadow:none}}
    `}</style>

    <div className="fr-layout">
      {!embedded && <aside className="fr-sidebar">
        <div className="fr-brand"><img src="/image.png" alt="Progress Primary School crest" onError={e => { e.currentTarget.style.display = 'none'; }} /><span>Progress<br/>Primary School</span></div>
        <nav className="fr-nav">{NAV.map(([label, path, icon]) => <Link key={path} to={path} className={path === '/reports' ? 'active' : ''}><span className="fr-nav-icon">{icon}</span>{label}</Link>)}</nav>
      </aside>}

      <main className="fr-main">
        {!embedded && <header className="fr-topbar">
          <button className="fr-menu" type="button" aria-label="Open navigation" onClick={() => setMenuOpen(true)}>☰</button>
          <h1 className="fr-title">▥ Financial Report</h1>
          <div className="fr-top-actions">
            <select className="fr-year" value={year} aria-label="Academic year" onChange={e => {setYear(e.target.value);setFrom(`${e.target.value}-01-01`);setTo(`${e.target.value}-12-31`);}}>
              {[2024,2025,2026,2027].map(y => <option key={y} value={y}>Academic Year: {y}</option>)}
            </select>
            <span aria-label="Notifications">♧</span><span className="fr-user">{user?.first_name || 'Accountant'} ▾</span>
          </div>
        </header>}

        {!embedded && <div className={`fr-mobile-menu ${menuOpen ? 'open' : ''}`} onClick={() => setMenuOpen(false)}>
          <div className="fr-mobile-drawer" onClick={e => e.stopPropagation()}>
            <div className="fr-brand"><img src="/image.png" alt="School crest" onError={e => {e.currentTarget.style.display='none';}}/><span>Progress<br/>Primary School</span></div>
            <nav className="fr-nav">{NAV.map(([label,path,icon]) => <Link key={path} to={path} onClick={() => setMenuOpen(false)}><span className="fr-nav-icon">{icon}</span>{label}</Link>)}</nav>
          </div>
        </div>}

        <div className="fr-content">
          {error && <div className="fr-alert fr-error" role="alert">{error}</div>}
          {notice && <div className="fr-alert fr-success" role="status">{notice}</div>}
          <div className="fr-tabs">{TABS.map(([id,label,icon]) => <button type="button" key={id} className={`fr-tab ${tab===id?'active':''}`} onClick={() => {setTab(id);setError('');setNotice('');}}><span>{icon}</span>{label}</button>)}</div>

          <section className="fr-filters">
            <div className="fr-field"><label htmlFor="fr-from">Report Period · From</label><input id="fr-from" type="date" value={from} onChange={e=>setFrom(e.target.value)}/></div>
            <div className="fr-field"><label htmlFor="fr-to">To</label><input id="fr-to" type="date" value={to} onChange={e=>setTo(e.target.value)}/></div>
            <div className="fr-field"><label htmlFor="fr-term">Term</label><select id="fr-term" value={term} onChange={e=>setTerm(e.target.value)}><option value="all">All Terms</option>{['Term 1','Term 2','Term 3'].map(t=><option key={t}>{t}</option>)}</select></div>
            <div className="fr-field"><label htmlFor="fr-standard">Standard</label><select id="fr-standard" value={standard} onChange={e=>setStandard(e.target.value)}><option value="all">All Standards</option>{[1,2,3,4,5,6,7,8].map(s=><option key={s} value={s}>Standard {s}</option>)}</select></div>
            <button className="fr-primary" type="button" disabled={loading||refreshing} onClick={refresh}>{refreshing?'Generating…':'⟳ Generate Report'}</button>
          </section>

          {loading ? <div className="fr-panel fr-empty">Loading financial information…</div> : <>
            {tab === 'financial' && <>
              <section className="fr-kpis">
                <div className="fr-kpi blue"><div className="fr-kpi-icon">▤</div><div><div className="fr-kpi-label">Total Fees Billed</div><div className="fr-kpi-value">{billedExists?money(billed):'Not available'}</div></div></div>
                <div className="fr-kpi green"><div className="fr-kpi-icon">✓</div><div><div className="fr-kpi-label">Total Amount Collected</div><div className="fr-kpi-value">{money(collected)}</div></div></div>
                <div className="fr-kpi amber"><div className="fr-kpi-icon">⌛</div><div><div className="fr-kpi-label">Outstanding Balance</div><div className="fr-kpi-value">{money(outstanding)}</div></div></div>
                <div className="fr-kpi sky"><div className="fr-kpi-icon">％</div><div><div className="fr-kpi-label">Collection Rate</div><div className="fr-kpi-value">{rate==null?'Not available':`${rate.toFixed(1)}%`}</div></div></div>
              </section>
              <section className="fr-middle">
                <div className="fr-panel"><h2>▥ Collections by Term</h2><div className="fr-chart">{terms.map(t=><div className="fr-chart-group" key={t.name}><div className="fr-bar" title={`Billed: ${money(t.billed)}`} style={{height:`${Math.max(2,t.billed/maxBar*100)}%`}}/><div className="fr-bar collected" title={`Collected: ${money(t.collected)}`} style={{height:`${Math.max(2,t.collected/maxBar*100)}%`}}/><div className="fr-chart-label">{t.name}</div></div>)}</div><div className="fr-legend"><span><i className="fr-dot"/> Fees Billed</span><span><i className="fr-dot green"/> Amount Collected</span></div></div>
                <div className="fr-panel"><h2>▤ Financial Summary</h2><div className="fr-summary">
                  <div className="fr-summary-line"><span>Total Fees Billed</span><strong>{billedExists?money(billed):'Not available'}</strong></div>
                  <div className="fr-summary-line green"><span>Total Amount Collected</span><strong>{money(collected)}</strong></div>
                  <div className="fr-summary-line red"><span>Outstanding Balance</span><strong>{money(outstanding)}</strong></div>
                  <div className="fr-summary-line blue"><span>Collection Rate</span><strong>{rate==null?'Not available':`${rate.toFixed(1)}%`}</strong></div>
                </div></div>
              </section>
              <section className="fr-bottom">
                <div className="fr-panel"><h2>▦ Detailed Breakdown by Standard</h2>{standards.length?<div className="fr-table-scroll"><table className="fr-table">
                  <thead><tr><th>Standard</th><th>No. of Students</th><th>Fees Billed (MK)</th><th>Amount Collected (MK)</th><th>Outstanding (MK)</th><th>Collection Rate</th></tr></thead>
                  <tbody>{standards.map(r=><tr key={r.standard}><td>Standard {r.standard}</td><td>{r.count}</td><td>{billedExists?money(r.billed):'—'}</td><td>{money(r.collected)}</td><td>{money(r.outstanding)}</td><td>{r.rate==null?'—':<span className="fr-rate">{r.rate.toFixed(1)}%</span>}</td></tr>)}
                  <tr className="fr-total"><td>Total</td><td>{filteredStudents.length}</td><td>{billedExists?money(billed):'—'}</td><td>{money(collected)}</td><td>{money(outstanding)}</td><td>{rate==null?'—':`${rate.toFixed(1)}%`}</td></tr></tbody>
                </table></div>:<div className="fr-empty">No student records for this selection.</div>}</div>
                <div className="fr-panel"><h2>⇩ Report Actions</h2><div className="fr-actions">
                  <button className="fr-action primary" onClick={()=>window.print()}>▤ Download / Save as PDF</button>
                  <button className="fr-action" onClick={exportCSV}>▦ Export to Excel (CSV)</button>
                  <button className="fr-action" onClick={()=>window.print()}>▣ Print Report</button>
                </div></div>
              </section>
            </>}

            {tab==='payments' && <section className="fr-panel"><h2>Payment Report</h2><div className="fr-summary" style={{marginBottom:12}}><div className="fr-summary-line green"><span>Completed payments</span><strong>{completed.length}</strong></div><div className="fr-summary-line blue"><span>Amount collected</span><strong>{money(collected)}</strong></div><div className="fr-summary-line"><span>Payments in selected period</span><strong>{filteredPayments.length}</strong></div></div>{filteredPayments.length?paymentTable(filteredPayments):<div className="fr-empty">No payments found for the selected filters.</div>}<div className="fr-actions" style={{marginTop:14}}><button className="fr-action" onClick={exportCSV}>Export payment report</button><button className="fr-action" onClick={()=>window.print()}>Print payment report</button></div></section>}

            {tab==='outstanding' && <section className="fr-panel"><h2>Outstanding Fees</h2><div className="fr-summary-line red" style={{marginBottom:12}}><span>Total outstanding balance</span><strong>{money(outstanding)}</strong></div><div className="fr-table-scroll"><table className="fr-table"><thead><tr><th>Student</th><th>Student Code</th><th>Standard</th><th>Outstanding Balance</th></tr></thead><tbody>{filteredStudents.filter(s=>num(s.outstanding_balance)>0).map(s=><tr key={s.id}><td>{studentName(s)}</td><td>{s.student_code||s.student_id||'N/A'}</td><td>Standard {s.current_standard||s.standard||'—'}</td><td className="fr-money">{money(s.outstanding_balance)}</td></tr>)}</tbody></table></div>{!filteredStudents.some(s=>num(s.outstanding_balance)>0)&&<div className="fr-empty">No outstanding balances found.</div>}<div className="fr-actions" style={{marginTop:14}}><button className="fr-action" onClick={exportCSV}>Export outstanding fees</button><button className="fr-action" onClick={()=>window.print()}>Print report</button></div></section>}

            {tab==='statement' && <section className="fr-panel"><h2>Student Statement</h2><div className="fr-statement-head"><label htmlFor="fr-student">Select student</label><select id="fr-student" value={studentId} onChange={e=>setStudentId(e.target.value)}><option value="">Choose a student</option>{students.map(s=><option key={s.id} value={s.id}>{studentName(s)} · {s.student_code||s.student_id||s.id}</option>)}</select></div>{selectedStudent?<><div className="fr-summary"><div className="fr-summary-line"><span>Student</span><strong>{studentName(selectedStudent)}</strong></div><div className="fr-summary-line blue"><span>Standard</span><strong>{selectedStudent.current_standard||selectedStudent.standard||'—'}</strong></div><div className="fr-summary-line red"><span>Outstanding balance</span><strong>{money(selectedStudent.outstanding_balance)}</strong></div></div><div style={{marginTop:14}}>{studentPayments.length?paymentTable(studentPayments):<div className="fr-empty">No payment history found for this student.</div>}</div><div className="fr-actions" style={{marginTop:14}}><button className="fr-action" onClick={()=>window.print()}>Print student statement</button></div></>:<div className="fr-empty">Select a student to view their payment statement.</div>}</section>}
          </>}
          <div style={{fontSize:10,color:'#7b8ca3',marginTop:12}}>Payment data is based on the payment records returned by the current API. Some fee totals may display as unavailable if the student records do not include total fee amounts.</div>
        </div>
      </main>
    </div>
  </div>;
}
