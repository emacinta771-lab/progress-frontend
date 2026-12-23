import { useCallback, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import {
  attendanceAPI, expenseAPI, gradeAPI, paymentAPI, studentAPI
} from '../services/api';
import PdfViewerModal from './PdfViewerModal';

/*
 * Supported expense fields:
 * date / expense_date / created_at, category / expense_category,
 * description / title, amount, payment_method, reference / reference_number,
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
const SCHOOL_TABS = [
  ['attendance', 'Attendance Report', '✓'],
  ['academic', 'Academic Report', '▤']
];
const EMPTY_ARRAY = Object.freeze([]);

const money = (n) =>
  `MK ${Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
const num = (v) => Number.isFinite(Number(v)) ? Number(v) : 0;
const studentPaid = (student) => num(student.amount_paid);
const studentFees = (student) => {
  const billed = student.total_fees ?? student.fees_billed ?? student.fee_total;
  if (billed != null) return num(billed);
  const balance = Number.parseFloat(student.outstanding_balance);
  return Number.isFinite(balance)
    ? Math.max(balance, 0) + studentPaid(student)
    : 0;
};
const studentOutstanding = (student) => {
  const fees = studentFees(student);
  const paid = studentPaid(student);
  if (fees > 0) return Math.max(fees - paid, 0);
  const balance = Number.parseFloat(student.outstanding_balance);
  return Number.isFinite(balance)
    ? Math.max(balance, 0)
    : Math.max(studentFees(student) - studentPaid(student), 0);
};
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
  const role = String(user?.role || '').toLowerCase();
  const canViewFinancialReports = role === 'admin' || role === 'accountant';
  const availableTabs = role === 'admin'
    ? [...TABS, ...SCHOOL_TABS]
    : role === 'accountant' ? TABS : SCHOOL_TABS;
  const [tab, setTab] = useState('financial');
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
  const activeTab = availableTabs.some(([id]) => id === tab)
    ? tab
    : availableTabs[0]?.[0];

  const financialQuery = useQuery({
    queryKey: ['financial-reports', role],
    enabled: canViewFinancialReports,
    queryFn: async () => {
      const [studentResponse, paymentResponse] = await Promise.all([
        studentAPI.getAll(),
        paymentAPI.getAllPayments(1000)
      ]);
      return {
        students: studentResponse.data?.students || [],
        payments: paymentResponse.data?.payments || []
      };
    }
  });

  const schoolQuery = useQuery({
    queryKey: ['school-reports', role],
    enabled: role === 'admin' || role === 'teacher',
    queryFn: async () => {
      const [attendanceResponse, gradeResponse] = await Promise.all([
        attendanceAPI.getAll(),
        gradeAPI.getAll()
      ]);
      return {
        attendance: attendanceResponse.data?.attendance || [],
        grades: gradeResponse.data?.grades || []
      };
    }
  });

  const expenseQuery = useQuery({
    queryKey: ['report-expenses', role],
    enabled: canViewFinancialReports && expenses.length === 0,
    retry: false,
    queryFn: async () => {
      const response = await expenseAPI.getAll();
      return response.data?.expenses || [];
    }
  });

  const students = financialQuery.data?.students || EMPTY_ARRAY;
  const payments = financialQuery.data?.payments || EMPTY_ARRAY;
  const attendance = schoolQuery.data?.attendance || EMPTY_ARRAY;
  const grades = schoolQuery.data?.grades || EMPTY_ARRAY;
  const viewingSchoolReport = activeTab === 'attendance' || activeTab === 'academic';
  const loading = viewingSchoolReport
    ? schoolQuery.isPending
    : financialQuery.isPending || (expenseQuery.isEnabled && expenseQuery.isPending);
  const refreshing = financialQuery.isFetching || schoolQuery.isFetching || expenseQuery.isFetching;
  const expenseError = expenseQuery.error?.response?.data?.error ||
    expenseQuery.error?.message || '';

  const inSelectedPeriod = useCallback((date) => {
    if (!date) return false;
    const key = dateKey(date);
    return (!from || key >= from) && (!to || key <= to);
  }, [from, to]);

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
  }), [payments, inSelectedPeriod, term, year, standard]);

  const hasSuppliedExpenses = Array.isArray(expenses) && expenses.length > 0;
  const expenseRecords = useMemo(() =>
    hasSuppliedExpenses
      ? expenses
      : expenseQuery.data || EMPTY_ARRAY,
  [expenses, expenseQuery.data, hasSuppliedExpenses]);
  const expenseReportRecords = useMemo(() => expenseRecords.filter((e) => {
    const d = expenseDate(e);
    const recordTerm = String(e.term || '').toLowerCase();
    const recordYear = String(e.academic_year || e.year || '');
    return isExpensePaid(e) &&
      inSelectedPeriod(d) &&
      (term === 'all' || !e.term || recordTerm === term.toLowerCase()) &&
      (!recordYear || recordYear.includes(year));
  }), [expenseRecords, inSelectedPeriod, term, year]);

  const attendanceRecords = useMemo(() => attendance.filter((record) => {
    const date = asDate(record.date);
    return inSelectedPeriod(date) && (!date || date.getFullYear() === Number(year));
  }), [attendance, inSelectedPeriod, year]);

  const academicRecords = useMemo(() => grades.filter((record) => {
    const recordYear = String(record.academic_year || record.year || '');
    const recordTerm = String(record.term || '').toLowerCase();
    return (!recordYear || recordYear.includes(year)) &&
      (term === 'all' || !record.term || recordTerm.includes(term.match(/\d+/)?.[0] || term.toLowerCase()));
  }), [grades, term, year]);

  const totalIncome = incomeRecords.reduce((sum, p) => sum + num(p.amount), 0);
  const expenseDataUnavailable = canViewFinancialReports &&
    !hasSuppliedExpenses && expenseQuery.isError;
  const totalExpenses = expenseDataUnavailable
    ? null
    : expenseReportRecords.reduce((sum, e) => sum + num(e.amount), 0);
  const netCashFlow = totalExpenses == null ? null : totalIncome - totalExpenses;

  const collected = totalIncome;
  const studentsOwing = useMemo(() =>
    filteredStudents
      .filter((student) => studentOutstanding(student) > 0)
      .sort((a, b) => studentOutstanding(b) - studentOutstanding(a)),
  [filteredStudents]);
  const outstanding = studentsOwing.reduce(
    (sum, student) => sum + studentOutstanding(student), 0
  );
  const balanceSheetFees = studentsOwing.reduce(
    (sum, student) => sum + studentFees(student), 0
  );
  const balanceSheetPaid = studentsOwing.reduce(
    (sum, student) => sum + studentPaid(student), 0
  );
  const billedExists = filteredStudents.some((s) =>
    s.total_fees != null || s.fees_billed != null || s.fee_total != null ||
    s.outstanding_balance != null
  );
  const billed = filteredStudents.reduce((sum, s) => sum + studentFees(s), 0);
  const collectionRate = billedExists && billed > 0
    ? (collected / billed) * 100
    : null;

  const openingCash = null;
  const closingCash = openingCash == null ? null : openingCash + netCashFlow;

  const monthlyCashFlow = useMemo(() => {
    const months = [];
    if (expenseDataUnavailable || !from || !to) return months;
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
  }, [from, to, incomeRecords, expenseReportRecords, expenseDataUnavailable]);

  const standards = useMemo(() => {
    const keys = [...new Set(filteredStudents.map((s) =>
      String(s.current_standard ?? s.standard ?? '').trim()
    ).filter(Boolean))].sort((a, b) => Number(a) - Number(b));

    return keys.map((key) => {
      const group = filteredStudents.filter((s) =>
        String(s.current_standard ?? s.standard ?? '') === key
      );
      const fees = group.reduce((sum, s) => sum + studentFees(s), 0);
      const balance = group.reduce((sum, s) => sum + studentOutstanding(s), 0);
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
    let rows;
    if (kind === 'expenses') {
      rows = expenseReportRecords.map((e) => ({
        Date: displayDate(expenseDate(e)),
        Category: e.category || e.expense_category || 'General',
        Description: e.description || e.title || 'Expense',
        Amount_MK: num(e.amount),
        Method: e.payment_method || 'N/A',
        Reference: e.reference || e.reference_number || e.receipt_number || 'N/A'
      }));
    } else if (kind === 'attendance') {
      rows = attendanceRecords.map((record) => ({
        Date: displayDate(asDate(record.date)),
        Student: `${record.first_name || ''} ${record.last_name || ''}`.trim() || 'N/A',
        Code: record.student_code || 'N/A',
        Status: record.status || 'N/A'
      }));
    } else if (kind === 'academic') {
      rows = academicRecords.map((record) => ({
        Student: `${record.first_name || ''} ${record.last_name || ''}`.trim() || 'N/A',
        Code: record.student_code || 'N/A',
        Subject: record.subject || 'N/A',
        Score: record.score == null || !Number.isFinite(Number(record.score))
          ? 'N/A'
          : Number(record.score),
        Grade: record.grade || 'N/A',
        Term: record.term || 'N/A',
        Academic_Year: record.academic_year || 'N/A'
      }));
    } else if (kind === 'outstanding') {
      rows = studentsOwing.map((student) => ({
        Student: studentName(student),
        Code: student.student_code || student.student_id || '',
        Standard: student.current_standard || student.standard || '',
        Fees_Billed_MK: studentFees(student),
        Amount_Paid_MK: studentPaid(student),
        Remaining_Balance_MK: studentOutstanding(student)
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

  const [reportBlob, setReportBlob] = useState(null);

  const buildReportHtml = useCallback(() => {
    const period = `${from} to ${to} · ${term} · ${year}`;
    const generated = new Date().toLocaleString('en-GB');
    const baseStyle = `
      <style>
        @page{size:A4 landscape;margin:12mm}
        *{box-sizing:border-box;margin:0;padding:0}
        body{font-family:Arial,sans-serif;font-size:11px;color:#111;background:#fff;
             -webkit-print-color-adjust:exact;print-color-adjust:exact}
        .header{background:linear-gradient(135deg,#061d59 0%,#078cf0 100%);
                color:#fff;padding:12px 16px;border-radius:6px;margin-bottom:14px;
                display:flex;justify-content:space-between;align-items:flex-end}
        .header h1{font-size:18px;font-weight:900;margin-bottom:3px}
        .header p{font-size:9px;color:#b8d4f8;letter-spacing:.08em;text-transform:uppercase}
        .header-meta{font-size:9px;color:#b8d4f8;text-align:right;line-height:1.7}
        .section-title{font-size:9px;font-weight:900;color:#fff;background:#061d59;
                       padding:3px 8px;margin:12px 0 5px;text-transform:uppercase;
                       letter-spacing:.1em;border-radius:3px}
        .kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-bottom:12px}
        .kpi{border:1px solid #c8d8f0;padding:8px 10px;border-radius:6px;background:#f0f6ff}
        .kpi span{display:block;font-size:8px;font-weight:700;color:#075ccb;
                  text-transform:uppercase;letter-spacing:.06em;margin-bottom:3px}
        .kpi strong{font-size:14px;font-weight:900;color:#061d59}
        table{width:100%;border-collapse:collapse;font-size:9.5px}
        th,td{border:1px solid #c8d8f0;padding:5px 7px;text-align:left;vertical-align:top}
        th{background:#f0f6ff;color:#075ccb;font-weight:900;text-transform:uppercase;font-size:8px}
        tr:nth-child(even) td{background:#f8fbff}
        .money{text-align:right;font-weight:700}
        .total td{background:#e8f0fc!important;font-weight:900;color:#061d59}
        .footer{border-top:1px solid #c8d8f0;margin-top:12px;padding-top:6px;
                display:flex;justify-content:space-between;font-size:8px;color:#94a3b8}
      </style>`;

    let body = '';

    if (activeTab === 'financial') {
      body = `
        <div class="kpis">
          <div class="kpi"><span>Total Income</span><strong>${money(totalIncome)}</strong></div>
          <div class="kpi"><span>Total Expenses</span><strong>${totalExpenses == null ? 'N/A' : money(totalExpenses)}</strong></div>
          <div class="kpi"><span>Net Cash Flow</span><strong>${netCashFlow == null ? 'N/A' : money(netCashFlow)}</strong></div>
          <div class="kpi"><span>Outstanding</span><strong>${money(outstanding)}</strong></div>
        </div>
        <div class="section-title">Income Transactions</div>
        <table><thead><tr><th>Date</th><th>Student / Source</th><th>Amount (MK)</th><th>Method</th><th>Receipt</th></tr></thead>
        <tbody>
          ${incomeRecords.map(p => `<tr>
            <td>${displayDate(paymentDate(p))}</td>
            <td>${p.student_name || p.description || 'School Fees'}</td>
            <td class="money">${money(p.amount)}</td>
            <td>${p.payment_method || 'Cash'}</td>
            <td>${p.receipt_number || p.reference_number || 'N/A'}</td>
          </tr>`).join('')}
          <tr class="total"><td colspan="2">Total</td><td class="money">${money(totalIncome)}</td><td colspan="2"></td></tr>
        </tbody></table>
        ${expenseReportRecords.length ? `
        <div class="section-title" style="margin-top:14px">Expense Transactions</div>
        <table><thead><tr><th>Date</th><th>Description</th><th>Category</th><th>Amount (MK)</th><th>Method</th></tr></thead>
        <tbody>
          ${expenseReportRecords.map(e => `<tr>
            <td>${displayDate(expenseDate(e))}</td>
            <td>${e.description || e.title || 'Expense'}</td>
            <td>${e.category || 'General'}</td>
            <td class="money">${money(e.amount)}</td>
            <td>${e.payment_method || 'N/A'}</td>
          </tr>`).join('')}
          <tr class="total"><td colspan="3">Total</td><td class="money">${money(totalExpenses || 0)}</td><td></td></tr>
        </tbody></table>` : ''}`;
    } else if (activeTab === 'payments') {
      body = `
        <table><thead><tr><th>Date</th><th>Student / Source</th><th>Amount (MK)</th><th>Method</th><th>Receipt</th><th>Status</th></tr></thead>
        <tbody>
          ${incomeRecords.map(p => `<tr>
            <td>${displayDate(paymentDate(p))}</td>
            <td>${p.student_name || p.description || 'School Fees'}</td>
            <td class="money">${money(p.amount)}</td>
            <td>${p.payment_method || 'Cash'}</td>
            <td>${p.receipt_number || 'N/A'}</td>
            <td>Paid</td>
          </tr>`).join('')}
          <tr class="total"><td colspan="2">Total Income</td><td class="money">${money(totalIncome)}</td><td colspan="3"></td></tr>
        </tbody></table>`;
    } else if (activeTab === 'expenses') {
      body = `
        <table><thead><tr><th>Date</th><th>Description</th><th>Category</th><th>Amount (MK)</th><th>Method</th><th>Reference</th></tr></thead>
        <tbody>
          ${expenseReportRecords.map(e => `<tr>
            <td>${displayDate(expenseDate(e))}</td>
            <td>${e.description || e.title || 'Expense'}</td>
            <td>${e.category || 'General'}</td>
            <td class="money">${money(e.amount)}</td>
            <td>${e.payment_method || 'N/A'}</td>
            <td>${e.reference || e.reference_number || 'N/A'}</td>
          </tr>`).join('')}
          <tr class="total"><td colspan="3">Total Expenses</td><td class="money">${money(totalExpenses || 0)}</td><td colspan="2"></td></tr>
        </tbody></table>`;
    } else if (activeTab === 'outstanding') {
      body = `
        <div class="kpis">
          <div class="kpi"><span>Students Owing</span><strong>${studentsOwing.length}</strong></div>
          <div class="kpi"><span>Total Billed</span><strong>${money(balanceSheetFees)}</strong></div>
          <div class="kpi"><span>Total Paid</span><strong>${money(balanceSheetPaid)}</strong></div>
          <div class="kpi"><span>Outstanding</span><strong>${money(outstanding)}</strong></div>
        </div>
        <table><thead><tr><th>Student</th><th>LIN Code</th><th>Standard</th><th>Fees Billed (MK)</th><th>Paid (MK)</th><th>Outstanding (MK)</th></tr></thead>
        <tbody>
          ${studentsOwing.map(s => `<tr>
            <td>${studentName(s)}</td>
            <td>${s.student_code || s.student_id || 'N/A'}</td>
            <td>Std ${s.current_standard || 'N/A'}</td>
            <td class="money">${money(studentFees(s))}</td>
            <td class="money">${money(studentPaid(s))}</td>
            <td class="money">${money(studentOutstanding(s))}</td>
          </tr>`).join('')}
          <tr class="total"><td colspan="3">Total</td><td class="money">${money(balanceSheetFees)}</td><td class="money">${money(balanceSheetPaid)}</td><td class="money">${money(outstanding)}</td></tr>
        </tbody></table>`;
    } else if (activeTab === 'attendance') {
      body = `
        <div class="kpis">
          <div class="kpi"><span>Total Records</span><strong>${attendanceRecords.length}</strong></div>
          <div class="kpi"><span>Present</span><strong>${presentAttendance}</strong></div>
          <div class="kpi"><span>Absent</span><strong>${absentAttendance}</strong></div>
          <div class="kpi"><span>Rate</span><strong>${attendanceRecords.length ? Math.round((presentAttendance/attendanceRecords.length)*100) : 0}%</strong></div>
        </div>
        <table><thead><tr><th>Date</th><th>Student</th><th>LIN Code</th><th>Status</th></tr></thead>
        <tbody>
          ${attendanceRecords.map(r => `<tr>
            <td>${displayDate(asDate(r.date))}</td>
            <td>${(r.first_name||'')} ${(r.last_name||'')}</td>
            <td>${r.student_code || 'N/A'}</td>
            <td>${r.status || 'N/A'}</td>
          </tr>`).join('')}
        </tbody></table>`;
    } else if (activeTab === 'academic') {
      body = `
        <div class="kpis">
          <div class="kpi"><span>Total Records</span><strong>${academicRecords.length}</strong></div>
          <div class="kpi"><span>Average Score</span><strong>${averageScore != null ? averageScore.toFixed(1) : 'N/A'}</strong></div>
          <div class="kpi"><span>Term</span><strong>${term}</strong></div>
          <div class="kpi"><span>Year</span><strong>${year}</strong></div>
        </div>
        <table><thead><tr><th>Student</th><th>LIN Code</th><th>Subject</th><th>Score</th><th>Grade</th><th>Assessment</th><th>Term</th></tr></thead>
        <tbody>
          ${academicRecords.map(r => `<tr>
            <td>${(r.first_name||'')} ${(r.last_name||'')}</td>
            <td>${r.student_code || 'N/A'}</td>
            <td>${r.subject || 'N/A'}</td>
            <td class="money">${r.score ?? 'N/A'}</td>
            <td>${r.grade || 'N/A'}</td>
            <td>${r.assessment_type || 'N/A'}</td>
            <td>${r.term || 'N/A'}</td>
          </tr>`).join('')}
        </tbody></table>`;
    }

    const tabLabel = [...TABS, ...SCHOOL_TABS].find(([id]) => id === activeTab)?.[1] || 'Report';

    return `<!DOCTYPE html><html><head><meta charset="utf-8"/><title>${tabLabel}</title>${baseStyle}</head>
    <body>
      <div class="header">
        <div>
          <h1>Progress Primary School — ${tabLabel}</h1>
          <p>Official Report Document</p>
        </div>
        <div class="header-meta">Period: ${period}<br/>Generated: ${generated}</div>
      </div>
      ${body}
      <div class="footer">
        <span>Progress Primary School · School Management System</span>
        <span>Printed: ${generated}</span>
      </div>
    </body></html>`;
  }, [activeTab, from, to, term, year, incomeRecords, expenseReportRecords, totalIncome,
      totalExpenses, netCashFlow, outstanding, studentsOwing, balanceSheetFees,
      balanceSheetPaid, attendanceRecords, academicRecords, presentAttendance,
      absentAttendance, averageScore]);

  const handleViewReport = useCallback(() => {
    const html = buildReportHtml();
    setReportBlob(new Blob([html], { type: 'text/html' }));
  }, [buildReportHtml]);

  const refresh = async () => {
    setNotice('');
    const reportQueries = [];
    if (canViewFinancialReports) reportQueries.push(financialQuery.refetch());
    if (role === 'admin' || role === 'teacher') reportQueries.push(schoolQuery.refetch());
    const [reportResults, expenseResult] = await Promise.all([
      Promise.all(reportQueries),
      expenseQuery.isEnabled ? expenseQuery.refetch() : Promise.resolve(null)
    ]);
    const failedResult = reportResults.find((result) => result.isError);
    if (failedResult) {
      setError(failedResult.error?.response?.data?.error || failedResult.error?.message || 'Unable to refresh report data.');
    } else {
      setError('');
      setNotice(expenseResult?.isError
        ? 'Report data refreshed, but expense data could not be loaded.'
        : 'Report data refreshed.');
    }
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
              <td>{e.reference || e.reference_number || e.receipt_number || 'N/A'}</td>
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
  const cumulativeMonthlyNet = monthlyCashFlow.map((_, index) =>
    monthlyCashFlow.slice(0, index + 1).reduce((sum, month) => sum + month.net, 0)
  );
  const maxCumulativeNet = Math.max(1, ...cumulativeMonthlyNet.map(Math.abs));
  const presentAttendance = attendanceRecords.filter((record) =>
    ['present', 'late'].includes(String(record.status || '').toLowerCase())
  ).length;
  const absentAttendance = attendanceRecords.filter((record) =>
    String(record.status || '').toLowerCase() === 'absent'
  ).length;
  const scoredAcademicRecords = academicRecords.filter((record) =>
    record.score != null && Number.isFinite(Number(record.score))
  );
  const averageScore = scoredAcademicRecords.length
    ? scoredAcademicRecords.reduce((sum, record) => sum + Number(record.score), 0) / scoredAcademicRecords.length
    : null;
  const activeQueryError = viewingSchoolReport ? schoolQuery.error : financialQuery.error;
  const reportLoadError = error || activeQueryError?.response?.data?.error ||
    activeQueryError?.message || '';

  return (
    <div className={`fr-page ${embedded ? 'is-embedded' : ''} ${activeTab === 'outstanding' ? 'is-balance-report' : ''}`}>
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
        .fr-print-document{display:none}
        .fr-balance-print{display:none}
        @media print{
          @page{size:A4 portrait;margin:12mm}
          body{background:white!important;color:#17233b!important;-webkit-print-color-adjust:exact;print-color-adjust:exact}
          .fr-sidebar,.fr-topbar,.fr-intro,.fr-tabs,.fr-filters,.fr-actions,.fr-menu,.fr-mobile-menu,.fr-hide-print,.fr-alert{display:none!important}
          .fr-layout{display:block;min-height:0}.fr-main{display:block}.fr-content{padding:0;max-width:none;margin:0}
          .fr-page{background:white!important;color:#17233b!important;padding:0;min-height:0}
          .fr-report-print{display:block!important}
          .fr-report-print>:not(.fr-print-document){display:none!important}
          .fr-print-document{display:block!important;color:#17233b;font-family:Arial,sans-serif}
          .fr-print-header{display:flex;justify-content:space-between;align-items:flex-start;gap:16px;padding-bottom:12px;margin-bottom:16px;border-bottom:2px solid #061d59}
          .fr-print-header h1{margin:0;color:#061d59;font-size:20px}
          .fr-print-header p{margin:4px 0 0;color:#52647c;font-size:11px}
          .fr-print-period{text-align:right;font-size:10px;line-height:1.6}
          .fr-print-document h2{margin:16px 0 7px;color:#061d59;font-size:12px}
          .fr-print-summary{width:100%;border-collapse:collapse;margin-bottom:14px}
          .fr-print-summary th,.fr-print-summary td{padding:6px 8px;border-bottom:1px solid #dbe3ee;text-align:left;font-size:10px}
          .fr-print-summary th{background:#f1f5f9;color:#334155}
          .fr-print-summary td:last-child{text-align:right;font-weight:700}
          .fr-print-document .fr-table-scroll{overflow:visible}
          .fr-print-document .fr-table{width:100%;min-width:0;border-collapse:collapse}
          .fr-print-document .fr-table thead{display:table-header-group}
          .fr-print-document .fr-table tr{break-inside:avoid}
          .fr-print-document .fr-table th,.fr-print-document .fr-table td{padding:6px 7px;border:1px solid #dbe3ee;font-size:9px;white-space:normal}
          .fr-print-document .fr-table th{background:#f1f5f9;color:#334155}
          .fr-print-document .fr-table .fr-money{text-align:right}
          .fr-print-empty{padding:7px 0;color:#52647c;font-size:10px}
          .fr-print-footer{margin-top:18px;padding-top:7px;border-top:1px solid #dbe3ee;color:#64748b;font-size:9px}
          .fr-panel{padding:0;border:0;border-radius:0;background:white;box-shadow:none;break-inside:avoid}
          .fr-panel h2{padding:0 0 6px;margin:0 0 8px;border-bottom:1px solid #dbe3ee;border-radius:0;background:white;color:#061d59;font-size:12px}
          .fr-kpis{grid-template-columns:repeat(4,minmax(0,1fr));gap:8px}
          .fr-kpi{padding:0;border:0!important;border-radius:0;background:white!important;box-shadow:none}
          .fr-kpi-icon{display:none}.fr-kpi-label{font-size:8px}.fr-kpi-value{font-size:11px}
          .fr-summary-line{padding:6px 0;border-bottom:1px solid #dbe3ee;border-radius:0;background:white!important;font-size:10px}
          .fr-summary-line strong{font-size:10px}
          .fr-table{min-width:0}
          .fr-table th,.fr-table td{padding:6px 7px;font-size:9px;white-space:normal}
          .fr-page.is-balance-report .fr-content>*:not(.fr-balance-print){display:none!important}
          .fr-page.is-balance-report .fr-balance-print{display:block!important;color:#17233b;font-family:Arial,sans-serif}
          .fr-balance-print h1{margin:0;color:#061d59;font-size:21px}
          .fr-balance-print .fr-balance-meta{display:flex;justify-content:space-between;gap:14px;margin:9px 0 16px;padding-bottom:10px;border-bottom:2px solid #061d59;font-size:10px}
          .fr-balance-print .fr-balance-summary{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;margin-bottom:16px}
          .fr-balance-print .fr-balance-summary div{padding:8px;border:1px solid #dbe3ee}
          .fr-balance-print .fr-balance-summary span{display:block;margin-bottom:4px;color:#52647c;font-size:9px}
          .fr-balance-print .fr-balance-summary strong{color:#061d59;font-size:11px}
          .fr-balance-print .fr-table{width:100%;min-width:0;border-collapse:collapse}
          .fr-balance-print .fr-table thead{display:table-header-group}
          .fr-balance-print .fr-table tr{break-inside:avoid}
          .fr-balance-print .fr-table th,.fr-balance-print .fr-table td{padding:7px 6px;border:1px solid #dbe3ee;font-size:9px;white-space:normal}
          .fr-balance-print .fr-table th{background:#f1f5f9;color:#334155}
          .fr-balance-print .fr-table td:nth-child(n+5){text-align:right}
          .fr-balance-print .fr-total td{font-weight:700;background:#f1f5f9!important}
          .fr-balance-print .fr-balance-footer{margin-top:16px;padding-top:7px;border-top:1px solid #dbe3ee;color:#64748b;font-size:9px}
        }
        .fr-page{background:#f4f8fd;color:#10275d}
        .fr-layout{grid-template-columns:232px minmax(0,1fr)}
        .fr-page.is-embedded{min-height:0;padding-bottom:0}
        .fr-page.is-embedded .fr-layout{grid-template-columns:minmax(0,1fr);min-height:0}
        .fr-sidebar{padding:22px 15px;background:linear-gradient(180deg,#061d59 0%,#082b70 100%)}
        .fr-brand{padding-bottom:22px;font-size:17px}
        .fr-brand img{width:98px;height:98px}
        .fr-nav{gap:6px;margin-top:22px}
        .fr-nav a{min-height:44px;padding:11px 13px;border:1px solid transparent;transition:background .16s ease,border-color .16s ease}
        .fr-nav a.active{background:#078cf0;border-color:#51b6ff;box-shadow:0 6px 16px #00133d40}
        .fr-nav a:not(.active):hover{background:#ffffff18;border-color:#ffffff20}
        .fr-main{min-width:0}
        .fr-topbar{position:sticky;top:0;z-index:20;height:72px;padding:0 28px;border-color:#e3ebf5;box-shadow:0 3px 12px #15386608}
        .fr-menu{width:40px;height:40px;border-radius:10px;transition:background .15s ease}
        .fr-menu:hover{background:#e8f4ff}
        .fr-title{font-size:22px;letter-spacing:-.4px}
        .fr-top-actions{gap:12px}
        .fr-top-actions>span:first-child{width:36px;height:36px;display:grid;place-items:center;border:1px solid #e3ebf5;border-radius:50%;color:#526a89}
        .fr-user{padding:9px 12px;border:1px solid #e3ebf5;border-radius:22px;background:#f8fbff;color:#203a61}
        .fr-content{max-width:1680px;padding:25px 30px 38px}
        .fr-page.is-embedded .fr-content{max-width:none;padding:22px 24px 32px}
        .fr-intro{display:flex;align-items:center;justify-content:space-between;gap:18px;margin-bottom:17px;padding:22px 24px;border:1px solid #d5e6f8;border-radius:17px;background:linear-gradient(112deg,#fff 0%,#edf7ff 100%);box-shadow:0 7px 22px #143b6808}
        .fr-eyebrow{display:block;margin-bottom:6px;color:#078cf0;font-size:10px;font-weight:900;letter-spacing:1.35px}
        .fr-intro h2{margin:0;color:#061d59;font-size:clamp(20px,2vw,27px);font-weight:900;letter-spacing:-.6px}
        .fr-intro p{margin:6px 0 0;color:#657792;font-size:13px;line-height:1.5}
        .fr-intro-period{display:flex;align-items:center;gap:11px;min-width:190px;padding:12px 15px;border:1px solid #d5e6f8;border-radius:12px;background:#fff}
        .fr-intro-icon{width:38px;height:38px;display:grid;place-items:center;border-radius:11px;color:#fff;background:#078cf0;font-size:20px}
        .fr-intro-period span:last-child{display:grid;gap:3px}
        .fr-intro-period strong{color:#10275d;font-size:12px}
        .fr-intro-period small{color:#75859a;font-size:10px}
        .fr-tabs{display:flex;gap:9px;margin-bottom:14px;overflow-x:auto;padding:2px 1px 5px;scrollbar-width:thin}
        .fr-tab{display:flex;flex:1 0 135px;align-items:center;justify-content:center;gap:8px;min-height:48px;padding:10px 12px;border-radius:11px;background:#e6f2ff;font-size:12px;transition:transform .15s ease,box-shadow .15s ease,background .15s ease}
        .fr-tab:hover{transform:translateY(-1px);box-shadow:0 5px 13px #15386615}
        .fr-tab.active{background:linear-gradient(135deg,#078cf0,#0875d1);box-shadow:0 5px 14px #078cf033}
        .fr-tab span{margin:0;font-size:17px}
        .fr-filters{grid-template-columns:repeat(5,minmax(115px,1fr)) auto;gap:12px;margin-bottom:16px;padding:16px;border-radius:14px;box-shadow:0 4px 14px #143b6806}
        .fr-filters.is-balance-filter{grid-template-columns:minmax(180px,1fr) auto;max-width:560px}
        .fr-field label{color:#52647d;font-size:10px;letter-spacing:.25px}
        .fr-field input,.fr-field select{height:42px;border-color:#d6e0ec;border-radius:9px;color:#18345e;font-size:12px;transition:border-color .15s ease,box-shadow .15s ease}
        .fr-field input:focus,.fr-field select:focus{outline:none;border-color:#078cf0;box-shadow:0 0 0 3px #078cf01c}
        .fr-primary{height:42px;padding:0 17px;border-radius:9px;box-shadow:0 4px 10px #078cf026;transition:transform .15s ease,box-shadow .15s ease}
        .fr-primary:hover:not(:disabled){transform:translateY(-1px);box-shadow:0 7px 15px #078cf033}
        .fr-kpis{gap:12px;margin-bottom:16px}
        .fr-kpi{min-height:95px;padding:16px;border:1px solid #e1eaf4;border-left:4px solid #078cf0;border-radius:14px;background:#fff;box-shadow:0 5px 16px #143b6808;transition:transform .15s ease,box-shadow .15s ease}
        .fr-kpi:hover{transform:translateY(-2px);box-shadow:0 8px 20px #143b6813}
        .fr-kpi.blue{border-left-color:#078cf0;background:#fff}
        .fr-kpi.green{border-left-color:#28a96b;background:#fff}
        .fr-kpi.amber{border-left-color:#e2a510;background:#fff}
        .fr-kpi.sky{border-left-color:#694bd1;background:#fff}
        .fr-kpi-icon{width:43px;height:43px;min-width:43px;border-radius:12px}
        .fr-kpi.blue .fr-kpi-icon{background:#078cf0}
        .fr-kpi.green .fr-kpi-icon{background:#28a96b}
        .fr-kpi.amber .fr-kpi-icon{background:#e2a510}
        .fr-kpi.sky .fr-kpi-icon{background:#694bd1}
        .fr-kpi-label{color:#687a93;font-size:10px;letter-spacing:.35px;text-transform:uppercase}
        .fr-kpi-value{color:#10275d;font-size:clamp(15px,1.35vw,21px)}
        .fr-grid-two{gap:16px;margin-bottom:16px}
        .fr-panel{padding:17px;border-color:#e0e9f3;border-radius:15px;box-shadow:0 5px 18px #143b6808}
        .fr-panel h2{margin-bottom:13px;padding:12px 14px;border-radius:10px;background:linear-gradient(105deg,#061d59,#0b397d);font-size:14px;letter-spacing:.05px}
        .fr-table{min-width:620px}
        .fr-table th{padding:11px 12px;background:#edf5fd;color:#294469;font-size:10px;font-weight:850;text-transform:uppercase;letter-spacing:.35px}
        .fr-table td{padding:11px 12px;border-bottom-color:#edf1f6;font-size:11px}
        .fr-table tbody tr:not(.fr-total):hover{background:#f8fbff}
        .fr-total td{background:#e9f4ff}
        .fr-chart-grid{gap:12px}
        .fr-chart-card{padding:13px;border-color:#e2eaf3;border-radius:12px;background:#fff}
        .fr-chart-card h3{color:#263d60;font-size:11px;font-weight:800}
        .fr-bars,.fr-line-chart{border-color:#d7e1ed}
        .fr-line-point i.is-negative{background:#e34c4c}
        .fr-expense-error{color:#a52b35;background:#fff0f0}
        .fr-report-heading{margin-bottom:16px;padding:17px 19px;border:1px solid #dbe8f5;border-radius:14px;background:linear-gradient(110deg,#fff,#edf7ff)}
        .fr-report-heading h2{color:#061d59;font-size:21px}
        .fr-report-heading>div>div{margin-top:5px}
        .fr-period{padding:9px 12px;border:1px solid #dbe8f5;border-radius:10px;background:#fff}
        .fr-actions{gap:10px}
        .fr-action{border-radius:9px;transition:background .15s ease,transform .15s ease}
        .fr-action:hover{transform:translateY(-1px);background:#eff7ff}
        .fr-action.primary:hover{background:#0875d1}
        .fr-report-footer{border-color:#dbe8f5;color:#6b7d94}
        .fr-page.is-embedded .fr-topbar,.fr-page.is-embedded .fr-sidebar{display:none}
        @media(max-width:1100px){
          .fr-filters{grid-template-columns:repeat(3,minmax(0,1fr))}
          .fr-filters.is-balance-filter{grid-template-columns:minmax(0,1fr) auto}
          .fr-filters .fr-primary{grid-column:1/-1}
          .fr-filters.is-balance-filter .fr-primary{grid-column:auto}
          .fr-content{padding:20px}
          .fr-page.is-embedded .fr-content{padding:18px}
        }
        @media(max-width:700px){
          .fr-content,.fr-page.is-embedded .fr-content{padding:14px 12px 24px}
          .fr-intro{align-items:flex-start;flex-direction:column;padding:17px;border-radius:14px}
          .fr-intro-period{width:100%;min-width:0}
          .fr-tabs{margin-right:-12px;padding-right:12px}
          .fr-tab{flex:0 0 155px;min-height:45px;padding:9px 10px}
          .fr-filters{grid-template-columns:repeat(2,minmax(0,1fr));padding:12px}
          .fr-filters.is-balance-filter{grid-template-columns:minmax(0,1fr) auto}
          .fr-filters .fr-primary{grid-column:1/-1}
          .fr-filters.is-balance-filter .fr-primary{grid-column:auto;width:auto}
          .fr-kpis{grid-template-columns:repeat(2,minmax(0,1fr));gap:9px}
          .fr-kpi{min-height:82px;padding:11px;gap:9px}
          .fr-kpi-icon{width:36px;height:36px;min-width:36px;border-radius:10px;font-size:16px}
          .fr-kpi-label{font-size:9px}
          .fr-kpi-value{font-size:13px}
          .fr-panel{padding:12px}
          .fr-panel h2{padding:10px 11px;font-size:12px}
          .fr-report-heading{align-items:flex-start;flex-direction:column;padding:14px}
          .fr-period{text-align:left}
          .fr-chart-grid{grid-template-columns:repeat(2,minmax(0,1fr))}
          .fr-report-footer{flex-direction:column;gap:5px}
        }
        @media(max-width:380px){
          .fr-filters{grid-template-columns:1fr}
          .fr-filters.is-balance-filter{grid-template-columns:1fr}
          .fr-filters .fr-primary{grid-column:auto}
          .fr-filters.is-balance-filter .fr-primary{width:100%}
          .fr-kpi{align-items:flex-start;flex-direction:column}
          .fr-kpi-value{font-size:12px}
          .fr-chart-grid{grid-template-columns:1fr}
        }
        @media print{
          .fr-page.is-embedded .fr-layout{display:block}
          .fr-panel{padding:0!important;border:0!important;border-radius:0!important;background:white!important;box-shadow:none!important}
          .fr-panel h2{padding:0 0 6px!important;margin:0 0 8px!important;border-bottom:1px solid #dbe3ee;border-radius:0!important;background:white!important;color:#061d59!important;font-size:12px!important}
          .fr-panel>.fr-field{display:none!important}
          .fr-kpi{padding:0!important;border:0!important;background:white!important;box-shadow:none!important}
          .fr-kpi-icon{display:none!important}
          .fr-summary-line{padding:6px 0!important;border-bottom:1px solid #dbe3ee;border-radius:0!important;background:white!important}
          .fr-chart-card{border:0!important;border-radius:0!important;background:white!important;box-shadow:none!important}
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
              <h1 className="fr-title">{canViewFinancialReports ? '▥ Financial Reports' : '▥ School Reports'}</h1>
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
            {reportLoadError && <div className="fr-alert fr-error" role="alert">{reportLoadError}</div>}
            {notice && <div className="fr-alert fr-success" role="status">{notice}</div>}

            <section className="fr-intro">
              <div>
                <span className="fr-eyebrow">{canViewFinancialReports ? 'FINANCE OVERVIEW' : 'SCHOOL OVERVIEW'}</span>
                <h2>{canViewFinancialReports ? 'Financial reports' : 'Attendance & academic reports'}</h2>
                <p>{canViewFinancialReports
                  ? 'Review collections, expenses, and outstanding balances for the selected period.'
                  : 'Review attendance records and student academic results.'}</p>
              </div>
              <div className="fr-intro-period">
                <span className="fr-intro-icon">▥</span>
                <span><strong>{term === 'all' ? 'All terms' : term}</strong><small>Academic year {year}</small></span>
              </div>
            </section>

            <div className="fr-tabs fr-hide-print">
              {availableTabs.map(([id, label, icon]) => (
                <button type="button" key={id}
                  className={`fr-tab ${activeTab === id ? 'active' : ''}`}
                  onClick={() => { setTab(id); setError(''); setNotice(''); }}>
                  <span>{icon}</span>{label}
                </button>
              ))}
            </div>

            <section className={`fr-filters fr-hide-print ${activeTab === 'outstanding' ? 'is-balance-filter' : ''}`}>
              {activeTab !== 'outstanding' && <div className="fr-field">
                <label htmlFor="fr-year">Academic Year</label>
                <select id="fr-year" value={year} onChange={(e) => setYear(e.target.value)}>
                  {[2024, 2025, 2026, 2027, 2028].map((y) =>
                    <option key={y} value={y}>{y}</option>
                  )}
                </select>
              </div>}
              {activeTab !== 'outstanding' && <div className="fr-field">
                <label htmlFor="fr-term">Term</label>
                <select id="fr-term" value={term} onChange={(e) => setTerm(e.target.value)}>
                  {['Term 1', 'Term 2', 'Term 3'].map((t) =>
                    <option key={t} value={t}>{t}</option>
                  )}
                </select>
              </div>}
              {activeTab !== 'outstanding' && (canViewFinancialReports || activeTab === 'attendance') && <div className="fr-field">
                <label htmlFor="fr-from">Start Date</label>
                <input id="fr-from" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
              </div>}
              {activeTab !== 'outstanding' && (canViewFinancialReports || activeTab === 'attendance') && <div className="fr-field">
                <label htmlFor="fr-to">End Date</label>
                <input id="fr-to" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
              </div>}
              {canViewFinancialReports && <div className="fr-field">
                <label htmlFor="fr-standard">Standard</label>
                <select id="fr-standard" value={standard} onChange={(e) => setStandard(e.target.value)}>
                  <option value="all">All Standards</option>
                  {[1, 2, 3, 4, 5, 6, 7, 8].map((s) =>
                    <option key={s} value={s}>Standard {s}</option>
                  )}
                </select>
              </div>}
              <button className="fr-primary" type="button" disabled={loading || refreshing}
                onClick={refresh}>
                {refreshing ? 'Refreshing…' : '⟳ Refresh Report'}
              </button>
            </section>

            {loading ? (
              <div className="fr-panel fr-empty">Loading report information…</div>
            ) : (
              <>
                {activeTab === 'financial' && (
                  <div className="fr-report-print">
                    <section className="fr-print-document">
                      <header className="fr-print-header">
                        <div>
                          <h1>Progress Primary School</h1>
                          <p>Financial Report</p>
                        </div>
                        <div className="fr-print-period">
                          <div><strong>Academic year:</strong> {year}</div>
                          <div><strong>Term:</strong> {term}</div>
                          <div><strong>Period:</strong> {displayDate(asDate(from))} – {displayDate(asDate(to))}</div>
                        </div>
                      </header>

                      <h2>Financial Summary</h2>
                      <table className="fr-print-summary">
                        <thead><tr><th>Item</th><th>Amount</th></tr></thead>
                        <tbody>
                          <tr><td>Fees billed</td><td>{billedExists ? money(billed) : 'Unavailable'}</td></tr>
                          <tr><td>Fees collected</td><td>{money(collected)}</td></tr>
                          <tr><td>Outstanding fees</td><td>{money(outstanding)}</td></tr>
                          <tr><td>Expenses</td><td>{totalExpenses == null ? 'Unavailable' : money(totalExpenses)}</td></tr>
                          <tr><td>Net cash movement</td><td>{netCashFlow == null ? 'Unavailable' : money(netCashFlow)}</td></tr>
                        </tbody>
                      </table>

                      <h2>Income Transactions</h2>
                      {incomeRecords.length
                        ? paymentTable(incomeRecords)
                        : <p className="fr-print-empty">No income transactions for this period.</p>}

                      <h2>Expense Transactions</h2>
                      {expenseReportRecords.length
                        ? expenseTable(expenseReportRecords)
                        : <p className="fr-print-empty">{expenseError || 'No expense transactions for this period.'}</p>}

                      <footer className="fr-print-footer">
                        Generated {new Date().toLocaleString()}
                      </footer>
                    </section>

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

                    <section className="fr-kpis">
                      <div className="fr-kpi blue"><div className="fr-kpi-icon">▤</div><div><div className="fr-kpi-label">Total Fees Billed</div><div className="fr-kpi-value">{billedExists ? money(billed) : 'Not available'}</div></div></div>
                      <div className="fr-kpi green"><div className="fr-kpi-icon">✓</div><div><div className="fr-kpi-label">Fees Collected</div><div className="fr-kpi-value">{money(collected)}</div></div></div>
                      <div className="fr-kpi amber"><div className="fr-kpi-icon">⌛</div><div><div className="fr-kpi-label">Outstanding Fees</div><div className="fr-kpi-value">{money(outstanding)}</div></div></div>
                      <div className="fr-kpi sky"><div className="fr-kpi-icon">％</div><div><div className="fr-kpi-label">Collection Rate</div><div className="fr-kpi-value">{collectionRate == null ? 'Not available' : `${collectionRate.toFixed(1)}%`}</div></div></div>
                    </section>

                    <section className="fr-grid-two">
                      <div className="fr-panel">
                        <h2>↑ Income (Receipts)</h2>
                        {incomeRecords.length ? paymentTable(incomeRecords) :
                          <div className="fr-empty">No income transactions recorded for this term and date range.</div>}
                      </div>
                      <div className="fr-panel">
                        <h2>↓ Expenses (Payments)</h2>
                        {expenseReportRecords.length ? expenseTable(expenseReportRecords) :
                          <div className={`fr-empty ${expenseError ? 'fr-expense-error' : ''}`}>
                            {expenseError || 'No expense records found for this report period.'}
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
                              <tr><td>Opening Cash Balance</td><td>{openingCash == null ? 'Not configured' : money(openingCash)}</td></tr>
                              <tr><td>Add: Total Income</td><td>{money(totalIncome)}</td></tr>
                              <tr><td>Less: Total Expenses</td><td>{totalExpenses == null ? 'Unavailable' : `(${money(totalExpenses)})`}</td></tr>
                              <tr className="fr-total"><td>Net Cash Movement</td><td>{netCashFlow == null ? 'Unavailable' : money(netCashFlow)}</td></tr>
                              <tr className="fr-total"><td>Closing Cash Balance</td><td>{closingCash == null ? 'Unavailable' : money(closingCash)}</td></tr>
                            </tbody>
                          </table>
                        </div>
                      </div>
                      <div className="fr-panel">
                        <h2>▥ Financial Summary — {term}</h2>
                        <div className="fr-summary">
                          <div className="fr-summary-line blue"><span>Total Income</span><strong>{money(totalIncome)}</strong></div>
                          <div className="fr-summary-line red"><span>Total Expenses</span><strong>{totalExpenses == null ? 'Unavailable' : money(totalExpenses)}</strong></div>
                          <div className="fr-summary-line green"><span>Net Surplus / (Deficit)</span><strong>{netCashFlow == null ? 'Unavailable' : money(netCashFlow)}</strong></div>
                          <div className="fr-summary-line"><span>Opening Cash Balance</span><strong>{openingCash == null ? 'Not configured' : money(openingCash)}</strong></div>
                          <div className="fr-summary-line blue"><span>Closing Cash Balance</span><strong>{closingCash == null ? 'Unavailable' : money(closingCash)}</strong></div>
                        </div>
                      </div>
                    </section>

                    <section className="fr-panel fr-standard-panel">
                      <h2>Fee Collection by Standard</h2>
                      {standards.length ? (
                        <div className="fr-table-scroll">
                          <table className="fr-table">
                            <thead>
                              <tr>
                                <th>Standard</th>
                                <th>Students</th>
                                <th>Fees Billed</th>
                                <th>Outstanding</th>
                                <th>Collection Rate</th>
                              </tr>
                            </thead>
                            <tbody>
                              {standards.map((row) => (
                                <tr key={row.standard}>
                                  <td>Standard {row.standard}</td>
                                  <td>{row.count}</td>
                                  <td>{money(row.billed)}</td>
                                  <td>{money(row.outstanding)}</td>
                                  <td>{row.rate == null ? 'N/A' : `${row.rate.toFixed(1)}%`}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      ) : <div className="fr-empty">No student fee data is available for this filter.</div>}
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
                            <h3>Cumulative Net Cash Movement</h3>
                            <div className="fr-line-chart">
                              {monthlyCashFlow.map((m, i) => {
                                const cumulative = cumulativeMonthlyNet[i];
                                return (
                                  <div className="fr-line-point" key={`cash-${m.label}`}>
                                    <i
                                      className={cumulative < 0 ? 'is-negative' : ''}
                                      style={{ marginBottom: `${Math.abs(cumulative) / maxCumulativeNet * 65}px` }}
                                    />
                                    <span>{m.label}</span>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        </div>
                      ) : <div className="fr-empty">
                        {expenseDataUnavailable
                          ? 'Expense data is unavailable, so cash-flow graphs cannot be calculated.'
                          : 'Choose a valid date range to display monthly graphs.'}
                      </div>}
                    </div>

                    <div className="fr-report-footer">
                      <span>Generated: {new Date().toLocaleString()}</span>
                      <span>Prepared by: {user?.first_name || 'Accountant'}</span>
                      <span>Progress Primary School · {term}</span>
                    </div>
                    <div className="fr-actions fr-hide-print">
                      <button className="fr-action primary" onClick={handleViewReport}>▤ View &amp; Download Report</button>
                      <button className="fr-action" onClick={() => exportCSV('financial')}>⇩ Export Income CSV</button>
                      <button className="fr-action" onClick={() => exportCSV('expenses')}>⇩ Export Expenses CSV</button>
                    </div>
                  </div>
                )}

                {activeTab === 'payments' && (
                  <section className="fr-panel">
                    <h2>Income Report — {term}</h2>
                    {incomeRecords.length ? paymentTable(incomeRecords) : <div className="fr-empty">No income records found.</div>}
                    <div className="fr-actions"><button className="fr-action" onClick={handleViewReport}>&#9660; View &amp; Download</button></div>
                  </section>
                )}

                {activeTab === 'expenses' && (
                  <section className="fr-panel">
                    <h2>Expense Report — {term}</h2>
                    <div className="fr-summary-line red" style={{ marginBottom: 12 }}>
                      <span>Total Expenses</span><strong>{totalExpenses == null ? 'Unavailable' : money(totalExpenses)}</strong>
                    </div>
                    {expenseReportRecords.length ? expenseTable(expenseReportRecords) :
                      <div className={`fr-empty ${expenseError ? 'fr-expense-error' : ''}`}>
                        {expenseError || 'No expense records found for this report period.'}
                      </div>}
                    <div className="fr-actions"><button className="fr-action" onClick={handleViewReport}>&#9660; View &amp; Download</button></div>
                  </section>
                )}

                {activeTab === 'outstanding' && (
                  <>
                    <section className="fr-balance-print">
                      <h1>Progress Primary School</h1>
                      <div className="fr-balance-meta">
                        <strong>Outstanding Balance Sheet</strong>
                        <span>As of {new Date().toLocaleDateString()} · {standard === 'all' ? 'All standards' : `Standard ${standard}`}</span>
                      </div>
                      <div className="fr-balance-summary">
                        <div><span>Students with balance</span><strong>{studentsOwing.length}</strong></div>
                        <div><span>Fees billed</span><strong>{money(balanceSheetFees)}</strong></div>
                        <div><span>Amount paid</span><strong>{money(balanceSheetPaid)}</strong></div>
                        <div><span>Remaining balance</span><strong>{money(outstanding)}</strong></div>
                      </div>
                      <table className="fr-table">
                        <thead><tr><th>#</th><th>Student</th><th>Student Code</th><th>Standard</th><th>Fees Billed</th><th>Amount Paid</th><th>Remaining Balance</th></tr></thead>
                        <tbody>
                          {studentsOwing.map((student, index) => (
                            <tr key={student.id}>
                              <td>{index + 1}</td>
                              <td>{studentName(student)}</td>
                              <td>{student.student_code || student.student_id || 'N/A'}</td>
                              <td>Standard {student.current_standard || student.standard || '—'}</td>
                              <td>{money(studentFees(student))}</td>
                              <td>{money(studentPaid(student))}</td>
                              <td>{money(studentOutstanding(student))}</td>
                            </tr>
                          ))}
                          <tr className="fr-total">
                            <td colSpan="4">Total for students with outstanding balances</td>
                            <td>{money(balanceSheetFees)}</td>
                            <td>{money(balanceSheetPaid)}</td>
                            <td>{money(outstanding)}</td>
                          </tr>
                        </tbody>
                      </table>
                      <footer className="fr-balance-footer">Generated {new Date().toLocaleString()}</footer>
                    </section>

                    <section className="fr-panel">
                    <h2>Outstanding Balance Sheet</h2>
                    <div className="fr-kpis" style={{ marginBottom: 14 }}>
                      <div className="fr-kpi blue"><div className="fr-kpi-icon">♙</div><div><div className="fr-kpi-label">Students with Balance</div><div className="fr-kpi-value">{studentsOwing.length}</div></div></div>
                      <div className="fr-kpi amber"><div className="fr-kpi-icon">⌛</div><div><div className="fr-kpi-label">Remaining Balance</div><div className="fr-kpi-value">{money(outstanding)}</div></div></div>
                    </div>
                    <div className="fr-summary-line red" style={{ marginBottom: 12 }}>
                      <span>{standard === 'all' ? 'All standards' : `Standard ${standard}`} · As of {new Date().toLocaleDateString()}</span>
                      <strong>{studentsOwing.length} students owing</strong>
                    </div>
                    <div className="fr-table-scroll">
                      <table className="fr-table">
                        <thead><tr><th>#</th><th>Student</th><th>Student Code</th><th>Standard</th><th>Fees Billed</th><th>Amount Paid</th><th>Remaining Balance</th></tr></thead>
                        <tbody>
                          {studentsOwing.map((student, index) => (
                            <tr key={student.id}>
                              <td>{index + 1}</td>
                              <td>{studentName(student)}</td>
                              <td>{student.student_code || student.student_id || 'N/A'}</td>
                              <td>Standard {student.current_standard || student.standard || '—'}</td>
                              <td className="fr-money">{money(studentFees(student))}</td>
                              <td className="fr-money">{money(studentPaid(student))}</td>
                              <td className="fr-money">{money(studentOutstanding(student))}</td>
                            </tr>
                          ))}
                          {studentsOwing.length > 0 && <tr className="fr-total">
                            <td colSpan="4">Total for students with outstanding balances</td>
                            <td>{money(balanceSheetFees)}</td>
                            <td>{money(balanceSheetPaid)}</td>
                            <td>{money(outstanding)}</td>
                          </tr>}
                        </tbody>
                      </table>
                    </div>
                    {!studentsOwing.length && <div className="fr-empty">No outstanding balances found for this standard.</div>}
                    <div className="fr-actions"><button className="fr-action" onClick={handleViewReport}>&#9660; View &amp; Download</button></div>
                  </section>
                  </>
                )}

                {activeTab === 'statement' && (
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
                        <div className="fr-actions"><button className="fr-action" onClick={handleViewReport}>&#9660; View &amp; Download Statement</button></div>
                      </>
                    ) : <div className="fr-empty">Select a student to view their payment statement.</div>}
                  </section>
                )}

                {activeTab === 'attendance' && (
                  <section className="fr-panel">
                    <h2>Attendance Report</h2>
                    <section className="fr-kpis">
                      <div className="fr-kpi blue"><div className="fr-kpi-icon">▤</div><div><div className="fr-kpi-label">Attendance Records</div><div className="fr-kpi-value">{attendanceRecords.length}</div></div></div>
                      <div className="fr-kpi green"><div className="fr-kpi-icon">✓</div><div><div className="fr-kpi-label">Present / Late</div><div className="fr-kpi-value">{presentAttendance}</div></div></div>
                      <div className="fr-kpi amber"><div className="fr-kpi-icon">!</div><div><div className="fr-kpi-label">Absent</div><div className="fr-kpi-value">{absentAttendance}</div></div></div>
                      <div className="fr-kpi sky"><div className="fr-kpi-icon">％</div><div><div className="fr-kpi-label">Attendance Rate</div><div className="fr-kpi-value">{attendanceRecords.length ? `${(presentAttendance / attendanceRecords.length * 100).toFixed(1)}%` : 'N/A'}</div></div></div>
                    </section>
                    {attendanceRecords.length ? (
                      <div className="fr-table-scroll">
                        <table className="fr-table">
                          <thead><tr><th>Date</th><th>Student</th><th>Student Code</th><th>Status</th></tr></thead>
                          <tbody>{attendanceRecords.map((record, index) => (
                            <tr key={record.id || `${record.student_id}-${record.date}-${index}`}>
                              <td>{displayDate(asDate(record.date))}</td>
                              <td>{`${record.first_name || ''} ${record.last_name || ''}`.trim() || 'N/A'}</td>
                              <td>{record.student_code || 'N/A'}</td>
                              <td>{record.status || 'N/A'}</td>
                            </tr>
                          ))}</tbody>
                        </table>
                      </div>
                    ) : <div className="fr-empty">No attendance records found for this period.</div>}
                    <div className="fr-actions">
                      <button className="fr-action" onClick={() => exportCSV('attendance')}>Export Attendance CSV</button>
                      <button className="fr-action" onClick={handleViewReport}>&#9660; View &amp; Download</button>
                    </div>
                  </section>
                )}

                {activeTab === 'academic' && (
                  <section className="fr-panel">
                    <h2>Academic Report — {term}</h2>
                    <section className="fr-kpis">
                      <div className="fr-kpi blue"><div className="fr-kpi-icon">▤</div><div><div className="fr-kpi-label">Assessment Records</div><div className="fr-kpi-value">{academicRecords.length}</div></div></div>
                      <div className="fr-kpi green"><div className="fr-kpi-icon">％</div><div><div className="fr-kpi-label">Average Score</div><div className="fr-kpi-value">{averageScore == null ? 'N/A' : `${averageScore.toFixed(1)}%`}</div></div></div>
                      <div className="fr-kpi amber"><div className="fr-kpi-icon">▣</div><div><div className="fr-kpi-label">Subjects Assessed</div><div className="fr-kpi-value">{new Set(academicRecords.map((record) => record.subject).filter(Boolean)).size}</div></div></div>
                    </section>
                    {academicRecords.length ? (
                      <div className="fr-table-scroll">
                        <table className="fr-table">
                          <thead><tr><th>Student</th><th>Student Code</th><th>Subject</th><th>Score</th><th>Grade</th><th>Term</th><th>Academic Year</th></tr></thead>
                          <tbody>{academicRecords.map((record, index) => (
                            <tr key={record.id || `${record.student_id}-${record.subject}-${index}`}>
                              <td>{`${record.first_name || ''} ${record.last_name || ''}`.trim() || 'N/A'}</td>
                              <td>{record.student_code || 'N/A'}</td>
                              <td>{record.subject || 'N/A'}</td>
                              <td>{record.score == null || !Number.isFinite(Number(record.score)) ? 'N/A' : `${Number(record.score)}%`}</td>
                              <td>{record.grade || 'N/A'}</td>
                              <td>{record.term ? `Term ${String(record.term).replace(/\D/g, '') || record.term}` : 'N/A'}</td>
                              <td>{record.academic_year || 'N/A'}</td>
                            </tr>
                          ))}</tbody>
                        </table>
                      </div>
                    ) : <div className="fr-empty">No academic results found for this year and term.</div>}
                    <div className="fr-actions">
                      <button className="fr-action" onClick={() => exportCSV('academic')}>Export Academic CSV</button>
                      <button className="fr-action" onClick={handleViewReport}>&#9660; View &amp; Download</button>
                    </div>
                  </section>
                )}
              </>
            )}

            {canViewFinancialReports && <div className="fr-hide-print" style={{ fontSize: 10, color: '#7b8ca3', marginTop: 12 }}>
              Income includes successful payments in the selected period. Opening cash balance is not configured, so closing cash is unavailable.
            </div>}
          </div>
        </main>
      </div>

      {/* ── PDF Viewer Modal ─────────────────────────────────────────── */}
      {reportBlob && (
        <PdfViewerModal
          blob={reportBlob}
          title={`Report — ${[...TABS, ...SCHOOL_TABS].find(([id]) => id === activeTab)?.[1] || 'Report'}`}
          onClose={() => setReportBlob(null)}
        />
      )}
    </div>
  );
}
