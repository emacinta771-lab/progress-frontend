import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { studentAPI, paymentAPI } from '../services/api';

/*
 * EXPENSE INTEGRATION:
 * Pass the expense records from your existing expense API into this component:
 * <Reports expenses={expenseResponse.data.expenses || []} />
 *
 * Supported expense fields:
 * date / expense_date / created_at, category / expense_category,
 * description / title, amount, payment_method, reference_number / receipt_number,
 * status, term, academic_year.
 */
const NAV = [
  ['Dashboard', '/accountant-dashboard', '⌂'],
  ['Students', '/students', '♟'],
  ['Payments', '/payments', '▣'],
  ['Receipts', '/receipt-repository', '▤'],
  ['Reports', '/reports', '▥'],
  ['Fee Structure', '/fee-structure', '▧']
];

const TABS = [
  ['financial', 'Financial Report', '▥'],
  ['payments', 'Income Report', '▣'],
  ['expenses', 'Expense Report', '↘'],
  ['outstanding', 'Outstanding Fees', '◷'],
  ['statement', 'Student Statement', '▤']
];

const money = (n) =>
  `MK ${Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
const num = (v) => Number.isFinite(Number(v)) ? Number(v) : 0;
const studentName = (s) =>
  `${s.first_name || ''} ${s.last_name || ''}`.trim() || 'Unnamed student';

const asDate = (value) => {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
};
const paymentDate = (p) =>
  asDate(p.payment_date || p.transaction_date || p.created_at || p.date);
const expenseDate = (e) =>
  asDate(e.expense_date || e.date || e.transaction_date || e.created_at);
const dateKey = (d) => {
  if (!d) return '';
  const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
};
const isPaid = (p) =>
  ['completed', 'paid', 'success', 'successful'].includes(
    String(p.status || '').toLowerCase()
  );
const isExpensePaid = (e) =>
  !e.status || ['completed', 'paid', 'success', 'successful'].includes(
    String(e.status).toLowerCase()
  );
const displayDate = (d) => d ? d.toLocaleDateString('en-GB') : 'N/A';

export default function Reports({ embedded = false, expenses = [] }) {
  const { user } = useAuth();
  const [tab, setTab] = useState('financial');
  const [students, setStudents] = useState([]);
  const [payments, setPayments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const currentYear = new Date().getFullYear();
  const [year, setYear] = useState(String(currentYear));
  const [term, setTerm] = useState('Term 1');
  const [from, setFrom] = useState(`${currentYear}-01-01`);
  const [to, setTo] = useState(`${currentYear}-04-30`);
  const [standard, setStandard] = useState('all');
  const [studentId, setStudentId] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [studentResponse, paymentResponse] = await Promise.all([
        studentAPI.getAll(),
        paymentAPI.getAllPayments(1000)
      ]);
      setStudents(studentResponse.data?.students || []);
      setPayments(paymentResponse.data?.payments || []);
    } catch (e) {
      setError(
        e.response?.data?.error ||
        e.message ||
        'Unable to load financial report data.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const inSelectedPeriod = (date) => {
    if (!date) return false;
    const key = dateKey(date);
    return (!from || key >= from) && (!to || key <= to);
  };

  const filteredStudents = useMemo(() => students.filter((s) =>
    standard === 'all' ||
    String(s.current_standard ?? s.standard ?? '') === standard
  ), [students, standard]);

  // Income is taken from successful payment/receipt transactions only.
  const incomeRecords = useMemo(() => payments.filter((p) => {
    const d = paymentDate(p);
    const recordTerm = String(p.term || '').toLowerCase();
    const recordYear = String(p.academic_year || p.year || '');
    return isPaid(p) &&
      inSelectedPeriod(d) &&
      (term === 'all' || !p.term || recordTerm === term.toLowerCase()) &&
      (!recordYear || recordYear.includes(year)) &&
      (standard === 'all' ||
        String(p.current_standard ?? p.standard ?? '') === standard);
  }), [payments, from, to, term, year, standard]);

  const expenseReportRecords = useMemo(() => (Array.isArray(expenses) ? expenses : []).filter((e) => {
    const d = expenseDate(e);
    const recordTerm = String(e.term || '').toLowerCase();
    const recordYear = String(e.academic_year || e.year || '');
    return isExpensePaid(e) &&
      inSelectedPeriod(d) &&
      (term === 'all' || !e.term || recordTerm === term.toLowerCase()) &&
      (!recordYear || recordYear.includes(year));
  }), [expenses, from, to, term, year]);

  const totalIncome = incomeRecords.reduce((sum, p) => sum + num(p.amount), 0);
  const totalExpenses = expenseReportRecords.reduce((sum, e) => sum + num(e.amount), 0);
  const netCashFlow = totalIncome - totalExpenses;

  const collected = totalIncome;
  const outstanding = filteredStudents.reduce(
    (sum, s) => sum + num(s.outstanding_balance), 0
  );
  const billedExists = filteredStudents.some((s) =>
    s.total_fees != null || s.fees_billed != null || s.fee_total != null
  );
  const billed = filteredStudents.reduce((sum, s) =>
    sum + num(s.total_fees ?? s.fees_billed ?? s.fee_total), 0
  );
  const collectionRate = billedExists && billed > 0
    ? (collected / billed) * 100
    : null;

  const openingCash = 0; // Set from a real opening-balance field/API when available.
  const closingCash = openingCash + netCashFlow;

  const monthlyCashFlow = useMemo(() => {
    const months = [];
    if (!from || !to) return months;
    const start = new Date(`${from}T12:00:00`);
    const end = new Date(`${to}T12:00:00`);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || start > end) return months;

    const cursor = new Date(start.getFullYear(), start.getMonth(), 1);
    const last = new Date(end.getFullYear(), end.getMonth(), 1);
    while (cursor <= last) {
      const month = cursor.getMonth();
      const y = cursor.getFullYear();
      const monthIncome = incomeRecords
        .filter((p) => {
          const d = paymentDate(p);
          return d && d.getMonth() === month && d.getFullYear() === y;
        })
        .reduce((sum, p) => sum + num(p.amount), 0);
      const monthExpenses = expenseReportRecords
        .filter((e) => {
          const d = expenseDate(e);
          return d && d.getMonth() === month && d.getFullYear() === y;
        })
        .reduce((sum, e) => sum + num(e.amount), 0);
      months.push({
        label: cursor.toLocaleDateString('en', { month: 'short' }),
        income: monthIncome,
        expenses: monthExpenses,
        net: monthIncome - monthExpenses
      });
      cursor.setMonth(cursor.getMonth() + 1);
    }
    return months;
  }, [from, to, incomeRecords, expenseReportRecords]);

  const standards = useMemo(() => {
    const keys = [...new Set(filteredStudents.map((s) =>
      String(s.current_standard ?? s.standard ?? '').trim()
    ).filter(Boolean))].sort((a, b) => Number(a) - Number(b));

    return keys.map((key) => {
      const group = filteredStudents.filter((s) =>
        String(s.current_standard ?? s.standard ?? '') === key
      );
      const fees = group.reduce((sum, s) =>
        sum + num(s.total_fees ?? s.fees_billed ?? s.fee_total), 0
      );
      const balance = group.reduce((sum, s) =>
        sum + num(s.outstanding_balance), 0
      );
      return {
        standard: key,
        count: group.length,
        billed: fees,
        outstanding: balance,
        rate: fees > 0 ? ((fees - balance) / fees) * 100 : null
      };
    });
  }, [filteredStudents]);

  const selectedStudent = students.find((s) => String(s.id) === String(studentId));
  const studentPayments = payments.filter((p) =>
    String(p.student_id ?? p.student?.id ?? '') === String(studentId)
  ).sort((a, b) =>
    (paymentDate(b)?.getTime() || 0) - (paymentDate(a)?.getTime() || 0)
  );

  const exportCSV = (kind = tab) => {
    let rows = [];
    if (kind === 'expenses') {
      rows = expenseReportRecords.map((e) => ({
        Date: displayDate(expenseDate(e)),
        Category: e.category || e.expense_category || 'General',
        Description: e.description || e.title || 'Expense',
        Amount_MK: num(e.amount),
        Method: e.payment_method || 'N/A',
        Reference: e.reference_number || e.receipt_number || 'N/A'
      }));
    } else if (kind === 'outstanding') {
      rows = filteredStudents.filter((s) => num(s.outstanding_balance) > 0).map((s) => ({
        Student: studentName(s),
        Code: s.student_code || s.student_id || '',
        Standard: s.current_standard || s.standard || '',
        Outstanding_MK: num(s.outstanding_balance)
      }));
    } else {
      rows = incomeRecords.map((p) => ({
        Date: displayDate(paymentDate(p)),
        Student: p.student_name || p.student?.name || 'N/A',
        Source: p.description || p.payment_type || 'School Fees',
        Amount_MK: num(p.amount),
        Method: p.payment_method || 'Cash',
        Receipt: p.receipt_number || p.reference_number || 'N/A'
      }));
    }

    if (!rows.length) {
      setError('No records available to export for this report period.');
      return;
    }

    const headers = Object.keys(rows[0]);
    const csv = [
      headers.join(','),
      ...rows.map((row) => headers.map((header) =>
        `"${String(row[header] ?? '').replace(/"/g, '""')}"`
      ).join(','))
    ].join('\n');

    const url = URL.createObjectURL(new Blob([csv], {
      type: 'text/csv;charset=utf-8;'
    }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `progress-primary-${kind}-${year}-${term.replace(/\s/g, '-')}.csv`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
    setNotice('Report exported successfully.');
  };

  const refresh = async () => {
    setRefreshing(true);
    setNotice('');
    await load();
    setRefreshing(false);
    setNotice('Income and student data refreshed. Expense records refresh through the expense data source.');
  };

  const paymentTable = (rows) => (
    <div className="fr-table-scroll">
      <table className="fr-table">
        <thead>
          <tr><th>Date</th><th>Student / Source</th><th>Amount (MK)</th><th>Method</th><th>Receipt / Reference</th><th>Status</th></tr>
        </thead>
        <tbody>
          {rows.map((p, i) => (
            <tr key={p.id || p.receipt_number || i}>
              <td>{displayDate(paymentDate(p))}</td>
              <td>{p.student_name || p.student?.name || p.description || 'School Fees'}</td>
              <td className="fr-money">{money(p.amount)}</td>
              <td>{p.payment_method || 'Cash'}</td>
              <td>{p.receipt_number || p.reference_number || 'N/A'}</td>
              <td><span className="fr-status is-paid">{p.status || 'Paid'}</span></td>
            </tr>
          ))}
          <tr className="fr-total"><td colSpan="2">Total Income</td><td>{money(rows.reduce((s, p) => s + num(p.amount), 0))}</td><td colSpan="3"></td></tr>
        </tbody>
      </table>
    </div>
  );

  const expenseTable = (rows) => (
    <div className="fr-table-scroll">
      <table className="fr-table">
        <thead>
          <tr><th>Date</th><th>Expense Item / Description</th><th>Category</th><th>Amount (MK)</th><th>Method</th><th>Reference</th></tr>
        </thead>
        <tbody>
          {rows.map((e, i) => (
            <tr key={e.id || e.reference_number || i}>
              <td>{displayDate(expenseDate(e))}</td>
              <td>{e.description || e.title || 'Expense'}</td>
              <td>{e.category || e.expense_category || 'General'}</td>
              <td className="fr-money">{money(e.amount)}</td>
              <td>{e.payment_method || 'N/A'}</td>
              <td>{e.reference_number || e.receipt_number || 'N/A'}</td>
            </tr>
          ))}
          <tr className="fr-total"><td colSpan="3">Total Expenses</td><td>{money(rows.reduce((s, e) => s + num(e.amount), 0))}</td><td colSpan="2"></td></tr>
        </tbody>
      </table>
    </div>
  );

  const maxMonthlyValue = Math.max(
    1,
    ...monthlyCashFlow.flatMap((m) => [m.income, m.expenses, Math.abs(m.net)])
  );

  return (
    <div className={`fr-page ${embedded ? 'is-embedded' : ''}`}>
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
        .fr-top-actions{display:flex;align-items:center;gap:15px}.fr-user{font-size:13px;font-weight:750;white-space:nowrap}
        .fr-content{padding:17px 20px 28px;max-width:1700px;margin:auto}
        .fr-tabs{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:9px;margin-bottom:15px}
        .fr-tab{border:1px solid var(--line);border-radius:10px;padding:11px 7px;background:#dceeff;color:var(--navy);font-weight:800;font-size:12px;cursor:pointer}
        .fr-tab.active{background:var(--azure);border-color:var(--azure);color:white}.fr-tab span{font-size:16px;margin-right:6px}
        .fr-filters{display:grid;grid-template-columns:1fr 1fr .9fr .9fr auto;gap:11px;align-items:end;background:white;border:1px solid var(--line);border-radius:13px;padding:14px;margin-bottom:15px}
        .fr-field{display:grid;gap:5px;min-width:0}.fr-field label{font-size:11px;font-weight:800;color:#263d60}
        .fr-field input,.fr-field select{height:39px;width:100%;min-width:0;border:1px solid #c8d8eb;border-radius:8px;padding:7px 10px;background:white;color:#152d54;font-size:12px}
        .fr-primary{height:40px;padding:0 16px;border:1px solid var(--azure);border-radius:9px;background:var(--azure);color:white;font-size:12px;font-weight:800;cursor:pointer;white-space:nowrap}
        .fr-primary:disabled{opacity:.6}.fr-kpis{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:13px;margin-bottom:15px}
        .fr-kpi{display:flex;align-items:center;gap:13px;padding:14px;border-radius:14px;border:1px solid transparent;min-width:0}
        .fr-kpi.blue{background:#dceeff;border-color:#c5e2fb}.fr-kpi.green{background:#e0f8ee;border-color:#c9f0df}.fr-kpi.amber{background:#fff5dc;border-color:#f9e8bd}.fr-kpi.sky{background:#e1f2ff;border-color:#cbe7fb}
        .fr-kpi-icon{width:47px;height:47px;min-width:47px;border-radius:50%;display:grid;place-items:center;color:white;background:var(--azure);font-size:22px;font-weight:900}
        .fr-kpi.green .fr-kpi-icon{background:#31b94b}.fr-kpi.amber .fr-kpi-icon{background:#efb51b}.fr-kpi-label{font-size:11px;font-weight:800;color:#263b5c}
        .fr-kpi-value{font-size:clamp(14px,1.4vw,22px);font-weight:900;margin-top:3px;overflow-wrap:anywhere}
        .fr-grid-two{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-bottom:14px}
        .fr-panel{background:white;border:1px solid var(--line);border-radius:13px;padding:14px;box-shadow:0 3px 12px #14416e0a;min-width:0}
        .fr-panel h2{font-size:16px;font-weight:900;margin:0 0 12px;padding:10px 12px;border-radius:8px;background:#07316c;color:white}
        .fr-table-scroll{width:100%;overflow-x:auto}.fr-table{width:100%;border-collapse:collapse;min-width:600px;text-align:left}
        .fr-table th{padding:9px 10px;background:#dceeff;color:#18345e;font-size:11px;white-space:nowrap}
        .fr-table td{padding:9px 10px;border-bottom:1px solid #e7eef6;font-size:11px;color:#344966;white-space:nowrap}
        .fr-table .fr-money{font-weight:850;color:var(--navy)}.fr-total td{background:#d8efff;font-weight:900;color:var(--navy)}
        .fr-summary{display:grid;gap:7px}.fr-summary-line{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:10px;border-radius:8px;font-size:12px;font-weight:750}
        .fr-summary-line strong{font-size:14px;text-align:right}.fr-summary-line.green{background:#e2f8ef}.fr-summary-line.red{background:#fff0f0}.fr-summary-line.blue{background:#e2f1ff}.fr-summary-line.amber{background:#fff5dc}
        .fr-status{display:inline-block;padding:4px 9px;border-radius:20px;font-weight:850;font-size:10px;background:#d9f8df;color:#167337}
        .fr-chart-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin-top:14px}
        .fr-chart-card{border:1px solid var(--line);border-radius:10px;padding:10px;min-width:0}
        .fr-chart-card h3{text-align:center;font-size:12px;margin:0 0 9px}
        .fr-bars{height:135px;display:flex;align-items:flex-end;justify-content:space-around;gap:7px;border-bottom:1px solid #9eacc0;padding:0 5px}
        .fr-bar-wrap{height:100%;flex:1;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;gap:4px;min-width:0}
        .fr-bar{width:75%;max-width:34px;min-height:2px;border-radius:4px 4px 0 0;background:#078cf0}
        .fr-bar.expense{background:#e34c4c}.fr-bar.net{background:#35b94a}
        .fr-bar-month{font-size:9px;color:#344966;padding-top:4px}
        .fr-line-chart{height:135px;display:flex;align-items:flex-end;gap:6px;border-bottom:1px solid #9eacc0;padding:0 5px}
        .fr-line-point{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;height:100%;gap:4px}
        .fr-line-point i{width:9px;height:9px;border-radius:50%;background:#7a31a5}
        .fr-line-point span{font-size:9px}
        .fr-actions{display:flex;flex-wrap:wrap;gap:9px;margin-top:13px}
        .fr-action{min-height:40px;padding:8px 13px;border:1px solid var(--azure);border-radius:9px;background:white;color:#0755a8;font-weight:850;font-size:12px;cursor:pointer}
        .fr-action.primary{background:var(--azure);color:white}
        .fr-alert{padding:10px 13px;margin-bottom:12px;border-radius:9px;font-size:12px}.fr-error{background:#fff0f0;color:#a52b35;border:1px solid #f4caca}.fr-success{background:#eafaf0;color:#176c43;border:1px solid #c8ecd5}
        .fr-empty{padding:28px;text-align:center;color:#73839a;font-size:13px}.fr-mobile-menu{display:none}
        .fr-report-heading{display:flex;justify-content:space-between;gap:12px;align-items:center;margin-bottom:12px}
        .fr-report-heading h2{margin:0;font-size:19px}.fr-period{font-size:12px;color:#536985;font-weight:750;text-align:right}
        .fr-report-footer{display:flex;justify-content:space-between;gap:12px;border-top:1px solid #8bbbe9;padding-top:10px;margin-top:16px;font-size:10px;color:#52647c}
        @media(max-width:1100px){.fr-layout{grid-template-columns:190px minmax(0,1fr)}.fr-filters{grid-template-columns:repeat(2,minmax(0,1fr))}.fr-filters .fr-primary{grid-column:1/-1}.fr-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}.fr-chart-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
        @media(max-width:700px){.fr-layout{display:block}.fr-sidebar{display:none}.fr-topbar{height:60px;padding:0 12px;gap:9px}.fr-title{font-size:18px}.fr-top-actions{gap:8px}.fr-user{display:none}.fr-content{padding:12px 10px 24px}.fr-tabs{grid-template-columns:repeat(2,minmax(0,1fr));gap:7px}.fr-tab{font-size:11px;padding:10px 5px}.fr-filters{grid-template-columns:1fr 1fr;padding:11px;gap:9px}.fr-filters .fr-primary{grid-column:1/-1;width:100%}.fr-kpis{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.fr-kpi{padding:10px;gap:8px;border-radius:11px}.fr-kpi-icon{width:35px;height:35px;min-width:35px;font-size:17px}.fr-kpi-label{font-size:9px}.fr-kpi-value{font-size:12px}.fr-grid-two{grid-template-columns:1fr}.fr-panel{padding:10px}.fr-panel h2{font-size:13px}.fr-chart-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:7px}.fr-chart-card{padding:7px}.fr-chart-card h3{font-size:10px}.fr-bars,.fr-line-chart{height:105px}.fr-report-heading h2{font-size:15px}.fr-period{font-size:10px}.fr-report-footer{font-size:9px}.fr-mobile-menu{display:block;position:fixed;inset:0;z-index:100;background:#0008;opacity:0;pointer-events:none;transition:opacity .2s}.fr-mobile-menu.open{opacity:1;pointer-events:auto}.fr-mobile-drawer{width:min(80vw,290px);height:100%;background:#061d59;padding:20px 14px;transform:translateX(-100%);transition:transform .2s}.fr-mobile-menu.open .fr-mobile-drawer{transform:translateX(0)}.fr-mobile-drawer .fr-brand{margin-bottom:15px}.fr-mobile-drawer .fr-nav{margin-top:10px}}
        @media(max-width:380px){.fr-kpi{align-items:flex-start;flex-direction:column}.fr-filters{grid-template-columns:1fr}.fr-filters .fr-primary{grid-column:auto}.fr-chart-grid{grid-template-columns:1fr}.fr-title{font-size:16px}}
        @media print{
          @page{size:A4 portrait;margin:10mm}
          body{background:white!important;-webkit-print-color-adjust:exact;print-color-adjust:exact}
          .fr-sidebar,.fr-topbar,.fr-tabs,.fr-filters,.fr-actions,.fr-menu,.fr-mobile-menu,.fr-hide-print{display:none!important}
          .fr-layout{display:block}.fr-content{padding:0;max-width:none}.fr-page{background:white!important;padding:0;min-height:0}
          .fr-report-print{display:block!important}.fr-panel,.fr-kpi,.fr-chart-card{break-inside:avoid;box-shadow:none}
          .fr-grid-two{grid-template-columns:1fr 1fr;gap:8px}.fr-kpis{grid-template-columns:repeat(4,1fr);gap:7px}
          .fr-kpi{padding:8px}.fr-kpi-icon{width:30px;height:30px;min-width:30px;font-size:14px}
          .fr-kpi-label{font-size:8px}.fr-kpi-value{font-size:11px}
          .fr-panel{padding:8px}.fr-panel h2{font-size:11px;padding:7px}
          .fr-table{min-width:0}.fr-table th,.fr-table td{font-size:8px;padding:5px 6px;white-space:normal}
          .fr-chart-grid{grid-template-columns:repeat(4,1fr);gap:6px}.fr-chart-card{padding:6px}
          .fr-bars,.fr-line-chart{height:95px}.fr-report-heading h2{font-size:16px}
        }
      `}</style>

      <div className="fr-layout">
        {!embedded && (
          <aside className="fr-sidebar">
            <div className="fr-brand">
              <img src="/image.png" alt="Progress Primary School crest"
                onError={(e) => { e.currentTarget.style.display = 'none'; }} />
              <span>Progress<br />Primary School</span>
            </div>
            <nav className="fr-nav">
              {NAV.map(([label, path, icon]) => (
                <Link key={path} to={path} className={path === '/reports' ? 'active' : ''}>
                  <span className="fr-nav-icon">{icon}</span>{label}
                </Link>
              ))}
            </nav>
          </aside>
        )}

        <main className="fr-main">
          {!embedded && (
            <header className="fr-topbar">
              <button className="fr-menu" type="button" aria-label="Open navigation"
                onClick={() => setMenuOpen(true)}>☰</button>
              <h1 className="fr-title">▥ Financial Reports</h1>
              <div className="fr-top-actions">
                <span aria-label="Notifications">♧</span>
                <span className="fr-user">{user?.first_name || 'Accountant'} ▾</span>
              </div>
            </header>
          )}

          {!embedded && (
            <div className={`fr-mobile-menu ${menuOpen ? 'open' : ''}`} onClick={() => setMenuOpen(false)}>
              <div className="fr-mobile-drawer" onClick={(e) => e.stopPropagation()}>
                <div className="fr-brand">
                  <img src="/image.png" alt="School crest"
                    onError={(e) => { e.currentTarget.style.display = 'none'; }} />
                  <span>Progress<br />Primary School</span>
                </div>
                <nav className="fr-nav">
                  {NAV.map(([label, path, icon]) => (
                    <Link key={path} to={path} onClick={() => setMenuOpen(false)}>
                      <span className="fr-nav-icon">{icon}</span>{label}
                    </Link>
                  ))}
                </nav>
              </div>
            </div>
          )}

          <div className="fr-content">
            {error && <div className="fr-alert fr-error" role="alert">{error}</div>}
            {notice && <div className="fr-alert fr-success" role="status">{notice}</div>}

            <div className="fr-tabs fr-hide-print">
              {TABS.map(([id, label, icon]) => (
                <button type="button" key={id}
                  className={`fr-tab ${tab === id ? 'active' : ''}`}
                  onClick={() => { setTab(id); setError(''); setNotice(''); }}>
                  <span>{icon}</span>{label}
                </button>
              ))}
            </div>

            <section className="fr-filters fr-hide-print">
              <div className="fr-field">
                <label htmlFor="fr-year">Academic Year</label>
                <select id="fr-year" value={year} onChange={(e) => setYear(e.target.value)}>
                  {[2024, 2025, 2026, 2027, 2028].map((y) =>
                    <option key={y} value={y}>{y}</option>
                  )}
                </select>
              </div>
              <div className="fr-field">
                <label htmlFor="fr-term">Term</label>
                <select id="fr-term" value={term} onChange={(e) => setTerm(e.target.value)}>
                  {['Term 1', 'Term 2', 'Term 3'].map((t) =>
                    <option key={t} value={t}>{t}</option>
                  )}
                </select>
              </div>
              <div className="fr-field">
                <label htmlFor="fr-from">Start Date</label>
                <input id="fr-from" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
              </div>
              <div className="fr-field">
                <label htmlFor="fr-to">End Date</label>
                <input id="fr-to" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
              </div>
              <div className="fr-field">
                <label htmlFor="fr-standard">Standard</label>
                <select id="fr-standard" value={standard} onChange={(e) => setStandard(e.target.value)}>
                  <option value="all">All Standards</option>
                  {[1, 2, 3, 4, 5, 6, 7, 8].map((s) =>
                    <option key={s} value={s}>Standard {s}</option>
                  )}
                </select>
              </div>
              <button className="fr-primary" type="button" disabled={loading || refreshing}
                onClick={refresh}>
                {refreshing ? 'Refreshing…' : '⟳ Refresh Report'}
              </button>
            </section>

            {loading ? (
              <div className="fr-panel fr-empty">Loading financial information…</div>
            ) : (
              <>
                {tab === 'financial' && (
                  <div className="fr-report-print">
                    <div className="fr-report-heading">
                      <div>
                        <h2>Progress Primary School</h2>
                        <div style={{ fontWeight: 800, color: '#087bd3' }}>Financial Report — {term}</div>
                      </div>
                      <div className="fr-period">
                        Academic Year: {year}<br />
                        Period: {displayDate(asDate(from))} – {displayDate(asDate(to))}
                      </div>
                    </div>

                    <section className="fr-grid-two">
                      <div className="fr-panel">
                        <h2>↑ Income (Receipts)</h2>
                        {incomeRecords.length ? paymentTable(incomeRecords) :
                          <div className="fr-empty">No income transactions recorded for this term and date range.</div>}
                      </div>
                      <div className="fr-panel">
                        <h2>↓ Expenses (Payments)</h2>
                        {expenseReportRecords.length ? expenseTable(expenseReportRecords) :
                          <div className="fr-empty">
                            No expense records supplied for this report. Connect the expense records to display them here.
                          </div>}
                      </div>
                    </section>

                    <section className="fr-grid-two">
                      <div className="fr-panel">
                        <h2>▤ Cash Flow Statement — {term}</h2>
                        <div className="fr-table-scroll">
                          <table className="fr-table">
                            <thead><tr><th>Description</th><th>Amount (MK)</th></tr></thead>
                            <tbody>
                              <tr><td>Opening Cash Balance</td><td>{money(openingCash)}</td></tr>
                              <tr><td>Add: Total Income</td><td>{money(totalIncome)}</td></tr>
                              <tr><td>Less: Total Expenses</td><td>({money(totalExpenses)})</td></tr>
                              <tr className="fr-total"><td>Net Cash Movement</td><td>{money(netCashFlow)}</td></tr>
                              <tr className="fr-total"><td>Closing Cash Balance</td><td>{money(closingCash)}</td></tr>
                            </tbody>
                          </table>
                        </div>
                      </div>
                      <div className="fr-panel">
                        <h2>▥ Financial Summary — {term}</h2>
                        <div className="fr-summary">
                          <div className="fr-summary-line blue"><span>Total Income</span><strong>{money(totalIncome)}</strong></div>
                          <div className="fr-summary-line red"><span>Total Expenses</span><strong>{money(totalExpenses)}</strong></div>
                          <div className="fr-summary-line green"><span>Net Surplus / (Deficit)</span><strong>{money(netCashFlow)}</strong></div>
                          <div className="fr-summary-line"><span>Opening Cash Balance</span><strong>{money(openingCash)}</strong></div>
                          <div className="fr-summary-line blue"><span>Closing Cash Balance</span><strong>{money(closingCash)}</strong></div>
                        </div>
                      </div>
                    </section>

                    <section className="fr-kpis">
                      <div className="fr-kpi blue"><div className="fr-kpi-icon">▤</div><div><div className="fr-kpi-label">Total Fees Billed</div><div className="fr-kpi-value">{billedExists ? money(billed) : 'Not available'}</div></div></div>
                      <div className="fr-kpi green"><div className="fr-kpi-icon">✓</div><div><div className="fr-kpi-label">Fees Collected</div><div className="fr-kpi-value">{money(collected)}</div></div></div>
                      <div className="fr-kpi amber"><div className="fr-kpi-icon">⌛</div><div><div className="fr-kpi-label">Outstanding Fees</div><div className="fr-kpi-value">{money(outstanding)}</div></div></div>
                      <div className="fr-kpi sky"><div className="fr-kpi-icon">％</div><div><div className="fr-kpi-label">Collection Rate</div><div className="fr-kpi-value">{collectionRate == null ? 'Not available' : `${collectionRate.toFixed(1)}%`}</div></div></div>
                    </section>

                    <div className="fr-panel">
                      <h2>▥ Graphs — {term} (Monthly)</h2>
                      {monthlyCashFlow.length ? (
                        <div className="fr-chart-grid">
                          {[
                            ['Income (Receipts)', 'income', ''],
                            ['Expenses (Payments)', 'expenses', 'expense'],
                            ['Net Cash Flow', 'net', 'net']
                          ].map(([label, key, className]) => (
                            <div className="fr-chart-card" key={key}>
                              <h3>{label}</h3>
                              <div className="fr-bars">
                                {monthlyCashFlow.map((m) => (
                                  <div className="fr-bar-wrap" key={`${key}-${m.label}`}>
                                    <div className={`fr-bar ${className}`}
                                      title={`${m.label}: ${money(m[key])}`}
                                      style={{ height: `${Math.max(2, Math.abs(m[key]) / maxMonthlyValue * 100)}%` }} />
                                    <span className="fr-bar-month">{m.label}</span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          ))}
                          <div className="fr-chart-card">
                            <h3>Closing Cash (Cumulative)</h3>
                            <div className="fr-line-chart">
                              {monthlyCashFlow.map((m, i) => {
                                const cumulative = openingCash + monthlyCashFlow
                                  .slice(0, i + 1)
                                  .reduce((sum, item) => sum + item.net, 0);
                                const maxCash = Math.max(1, ...monthlyCashFlow.map((item, index) =>
                                  openingCash + monthlyCashFlow.slice(0, index + 1)
                                    .reduce((sum, x) => sum + x.net, 0)
                                ));
                                return (
                                  <div className="fr-line-point" key={`cash-${m.label}`}>
                                    <i style={{ marginBottom: `${Math.max(0, cumulative / maxCash * 65)}px` }} />
                                    <span>{m.label}</span>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        </div>
                      ) : <div className="fr-empty">Choose a valid date range to display monthly graphs.</div>}
                    </div>

                    <div className="fr-report-footer">
                      <span>Generated: {new Date().toLocaleString()}</span>
                      <span>Prepared by: {user?.first_name || 'Accountant'}</span>
                      <span>Progress Primary School · {term}</span>
                    </div>
                    <div className="fr-actions fr-hide-print">
                      <button className="fr-action primary" onClick={() => window.print()}>▤ Download / Save as PDF</button>
                      <button className="fr-action" onClick={() => exportCSV('financial')}>⇩ Export Income CSV</button>
                      <button className="fr-action" onClick={() => exportCSV('expenses')}>⇩ Export Expenses CSV</button>
                    </div>
                  </div>
                )}

                {tab === 'payments' && (
                  <section className="fr-panel">
                    <h2>Income Report — {term}</h2>
                    {incomeRecords.length ? paymentTable(incomeRecords) : <div className="fr-empty">No income records found.</div>}
                    <div className="fr-actions"><button className="fr-action" onClick={() => exportCSV('payments')}>Export Income CSV</button><button className="fr-action" onClick={() => window.print()}>Print</button></div>
                  </section>
                )}

                {tab === 'expenses' && (
                  <section className="fr-panel">
                    <h2>Expense Report — {term}</h2>
                    <div className="fr-summary-line red" style={{ marginBottom: 12 }}>
                      <span>Total Expenses</span><strong>{money(totalExpenses)}</strong>
                    </div>
                    {expenseReportRecords.length ? expenseTable(expenseReportRecords) :
                      <div className="fr-empty">No expense records supplied. Connect the expense API to show dated expenses.</div>}
                    <div className="fr-actions"><button className="fr-action" onClick={() => exportCSV('expenses')}>Export Expenses CSV</button><button className="fr-action" onClick={() => window.print()}>Print</button></div>
                  </section>
                )}

                {tab === 'outstanding' && (
                  <section className="fr-panel">
                    <h2>Outstanding Fees — {term}</h2>
                    <div className="fr-summary-line red" style={{ marginBottom: 12 }}>
                      <span>Total outstanding balance</span><strong>{money(outstanding)}</strong>
                    </div>
                    <div className="fr-table-scroll">
                      <table className="fr-table">
                        <thead><tr><th>Student</th><th>Student Code</th><th>Standard</th><th>Outstanding Balance</th></tr></thead>
                        <tbody>
                          {filteredStudents.filter((s) => num(s.outstanding_balance) > 0).map((s) => (
                            <tr key={s.id}><td>{studentName(s)}</td><td>{s.student_code || s.student_id || 'N/A'}</td><td>Standard {s.current_standard || s.standard || '—'}</td><td className="fr-money">{money(s.outstanding_balance)}</td></tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    {!filteredStudents.some((s) => num(s.outstanding_balance) > 0) && <div className="fr-empty">No outstanding balances found.</div>}
                    <div className="fr-actions"><button className="fr-action" onClick={() => exportCSV('outstanding')}>Export Outstanding Fees</button><button className="fr-action" onClick={() => window.print()}>Print</button></div>
                  </section>
                )}

                {tab === 'statement' && (
                  <section className="fr-panel">
                    <h2>Student Statement</h2>
                    <div className="fr-field" style={{ maxWidth: 420, marginBottom: 14 }}>
                      <label htmlFor="fr-student">Select student</label>
                      <select id="fr-student" value={studentId} onChange={(e) => setStudentId(e.target.value)}>
                        <option value="">Choose a student</option>
                        {students.map((s) => <option key={s.id} value={s.id}>{studentName(s)} · {s.student_code || s.student_id || s.id}</option>)}
                      </select>
                    </div>
                    {selectedStudent ? (
                      <>
                        <div className="fr-summary">
                          <div className="fr-summary-line"><span>Student</span><strong>{studentName(selectedStudent)}</strong></div>
                          <div className="fr-summary-line blue"><span>Standard</span><strong>{selectedStudent.current_standard || selectedStudent.standard || '—'}</strong></div>
                          <div className="fr-summary-line red"><span>Outstanding balance</span><strong>{money(selectedStudent.outstanding_balance)}</strong></div>
                        </div>
                        <div style={{ marginTop: 14 }}>{studentPayments.length ? paymentTable(studentPayments) : <div className="fr-empty">No payment history found.</div>}</div>
                        <div className="fr-actions"><button className="fr-action" onClick={() => window.print()}>Print Student Statement</button></div>
                      </>
                    ) : <div className="fr-empty">Select a student to view their payment statement.</div>}
                  </section>
                )}
              </>
            )}

            <div className="fr-hide-print" style={{ fontSize: 10, color: '#7b8ca3', marginTop: 12 }}>
              Income is calculated from successful payment records. Expenses require expense records to be passed into this component. Opening cash balance is currently set to MK 0 until an opening-balance source is connected.
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
