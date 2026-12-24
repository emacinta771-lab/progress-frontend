import React, { useState, useEffect, useRef, useMemo } from 'react';
import { getSelectedTerm, paymentAPI, studentAPI, TERM_OPTIONS } from '../services/api';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import ProgressSchoolsReceipt from './ProgressSchoolsReceipt';

const getOutstandingBalance = (student) => {
  const totalFees = parseFloat(student?.total_fees || 0);
  const amountPaid = parseFloat(student?.amount_paid || 0);
  return totalFees > 0
    ? Math.max(totalFees - amountPaid, 0)
    : Math.max(0, parseFloat(student?.outstanding_balance || 0));
};

// ── Student Search Widget ─────────────────────────────────────────────────────
const StudentSearch = ({ students, value, onChange }) => {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState(null);
  const containerRef = useRef(null);

  useEffect(() => {
    if (!value) {
      setSelected(null);
      setQuery('');
    }
  }, [value]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return students.slice(0, 40);
    return students
      .filter(
        (s) =>
          `${s.first_name} ${s.last_name}`.toLowerCase().includes(q) ||
          (s.lin_code || s.student_code || '').toLowerCase().includes(q) ||
          String(s.current_standard || '').includes(q)
      )
      .slice(0, 40);
  }, [students, query]);

  const pick = (student) => {
    setSelected(student);
    setQuery(`${student.first_name} ${student.last_name} · ${student.lin_code || student.student_code}`);
    setOpen(false);
    onChange(student.student_id);
  };

  const clear = () => {
    setSelected(null);
    setQuery('');
    setOpen(false);
    onChange('');
  };

  useEffect(() => {
    const handler = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  return (
    <div ref={containerRef} className="relative space-y-2">
      <div
        className={`flex items-center gap-2.5 w-full px-3.5 py-2.5 border rounded-xl bg-white transition ${
          open ? 'border-[#0a66c2] ring-2 ring-[#0a66c2]/20' : 'border-[#b8d4f0]'
        }`}
      >
        <svg className="w-4 h-4 text-[#0a66c2] shrink-0" fill="none" stroke="currentColor" strokeWidth={2.2} viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-4.35-4.35m0 0A7 7 0 1116.65 16.65z" />
        </svg>
        <input
          type="text"
          value={query}
          readOnly={!!selected}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onFocus={() => {
            if (!selected) setOpen(true);
          }}
          placeholder="Search by name, LIN code or standard..."
          className="flex-1 text-sm font-semibold text-[#0b2559] bg-transparent outline-none placeholder-[#8ca3c2]"
        />
        {selected ? (
          <button
            type="button"
            onClick={clear}
            className="shrink-0 w-6 h-6 grid place-items-center rounded-lg text-[#0b2559] hover:bg-[#eef6ff] text-sm font-bold transition"
            title="Clear student"
          >
            ✕
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            className="text-[#0b2559] text-xs font-bold px-1"
            aria-label="Toggle student list"
          >
            ▾
          </button>
        )}
      </div>

      {/* Selected student summary strip (matches mockup card) */}
      {selected && (
        <div className="flex items-center gap-3 rounded-xl bg-[#f4f9ff] border border-[#b8d4f0] px-3.5 py-2.5">
          <div className="w-10 h-10 rounded-xl bg-[#0e5fd8] text-white grid place-items-center text-sm font-black shrink-0">
            {selected.first_name?.[0]}
            {selected.last_name?.[0]}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-extrabold text-[#0b2559] truncate">
              {selected.first_name} {selected.last_name}
            </p>
            <p className="text-xs font-semibold text-[#4c678c]">
              {selected.lin_code || selected.student_code} | Std {selected.current_standard}
            </p>
          </div>
          {getOutstandingBalance(selected) > 0 && (
            <span className="px-2.5 py-1 rounded-lg bg-[#fde8ec] text-[#d6335c] text-xs font-extrabold shrink-0">
              MK {getOutstandingBalance(selected).toLocaleString()} owing
            </span>
          )}
          <button
            type="button"
            onClick={clear}
            className="text-[#0b2559] hover:text-[#d6335c] font-bold px-1.5 transition"
          >
            ✕
          </button>
        </div>
      )}

      {/* Dropdown */}
      {open && !selected && (
        <div className="absolute z-50 mt-1 w-full bg-white rounded-xl border border-[#b8d4f0] shadow-xl overflow-hidden">
          <div className="max-h-64 overflow-y-auto divide-y divide-[#e6f1fc]">
            {filtered.length === 0 ? (
              <p className="px-4 py-4 text-sm text-[#6b84a6] text-center">No students match.</p>
            ) : (
              filtered.map((s) => (
                <button
                  key={s.id || s.student_id}
                  type="button"
                  onClick={() => pick(s)}
                  className="w-full flex items-center gap-3 px-3.5 py-2.5 hover:bg-[#eef6ff] transition text-left"
                >
                  <div className="w-9 h-9 rounded-xl bg-[#dceeff] text-[#0e5fd8] grid place-items-center text-xs font-black shrink-0">
                    {s.first_name?.[0]}
                    {s.last_name?.[0]}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-[#0b2559] truncate">
                      {s.first_name} {s.last_name}
                    </p>
                    <p className="text-[11px] text-[#4c678c] font-semibold">
                      {s.lin_code || s.student_code} | Std {s.current_standard}
                    </p>
                  </div>
                  {getOutstandingBalance(s) > 0 && (
                    <span className="text-[11px] font-extrabold text-[#d6335c] shrink-0">
                      MK {getOutstandingBalance(s).toLocaleString()}
                    </span>
                  )}
                </button>
              ))
            )}
          </div>
          <div className="bg-[#f4f9ff] border-t border-[#e2eefb] px-3.5 py-1.5">
            <p className="text-[10px] font-bold text-[#6b84a6] uppercase tracking-wider">
              {filtered.length} of {students.length} students
            </p>
          </div>
        </div>
      )}
    </div>
  );
};

const PaymentManagement = ({ embedded = false, onPaymentRecorded }) => {
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const [payments, setPayments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [total, setTotal] = useState(0);
  const [limit] = useState(50);
  const [offset] = useState(0);
  const [showPaymentForm, setShowPaymentForm] = useState(true);
  const [students, setStudents] = useState([]);
  const [paymentData, setPaymentData] = useState({
    student_id: '',
    amount: '',
    payment_type: 'School Fees',
    payment_method: 'Cash',
    payment_date: new Date().toISOString().split('T')[0],
    receipt_number: '',
    payment_period: getSelectedTerm(),
    status: 'Completed',
    notes: ''
  });
  const [submitting, setSubmitting] = useState(false);
  const [receiptPreview, setReceiptPreview] = useState(null);

  useEffect(() => {
    fetchPayments();
    fetchStudents();
  }, []);

  const fetchPayments = async () => {
    try {
      setLoading(true);
      const response = await paymentAPI.getAllPayments(limit, offset);
      setPayments(response.data.payments || []);
      setTotal(response.data.total || 0);
      setError('');
    } catch (err) {
      setError('Failed to fetch payments');
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const fetchStudents = async () => {
    try {
      const response = await studentAPI.getTermFinances(paymentData.payment_period);
      setStudents(response.data.students || []);
    } catch (err) {
      console.error('Failed to fetch students:', err);
    }
  };

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setPaymentData((prev) => ({ ...prev, [name]: value }));
    if (name === 'payment_period') {
      studentAPI.getTermFinances(value)
        .then((response) => setStudents(response.data?.students || []))
        .catch(() => setStudents([]));
    }
  };

  const resetForm = () => {
    setPaymentData({
      student_id: '',
      amount: '',
      payment_type: 'School Fees',
      payment_method: 'Cash',
      payment_date: new Date().toISOString().split('T')[0],
      receipt_number: '',
      payment_period: getSelectedTerm(),
      status: 'Completed',
      notes: ''
    });
  };

  const handleSubmitPayment = async (e, shouldPrint = false) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    setSuccess('');

    try {
      if (!paymentData.student_id || !paymentData.amount) {
        setError('Student and amount are required');
        setSubmitting(false);
        return;
      }

      const receiptNo = paymentData.receipt_number || `RCP-${Date.now()}`;
      const selectedStudent = students.find((student) =>
        String(student.student_id || student.id) === String(paymentData.student_id)
      );
      const receiptPayment = {
        ...paymentData,
        student_id: paymentData.student_id,
        amount: parseFloat(paymentData.amount),
        receipt_number: receiptNo,
        student_name: selectedStudent
          ? `${selectedStudent.first_name} ${selectedStudent.last_name}`
          : ''
      };
      const response = await paymentAPI.recordPayment(paymentData.student_id, {
        amount: parseFloat(paymentData.amount),
        payment_type: paymentData.payment_type,
        payment_method: paymentData.payment_method,
        payment_date: paymentData.payment_date,
        receipt_number: receiptNo,
        payment_period: paymentData.payment_period,
        status: paymentData.status,
        notes: paymentData.notes
      });

      if (response.data.success) {
        const recordedReceiptNo = response.data.receipt || receiptNo;
        receiptPayment.receipt_number = recordedReceiptNo;
        setSuccess(shouldPrint ? 'Payment recorded — preparing receipt...' : 'Payment recorded successfully!');
        resetForm();
        fetchPayments();
        fetchStudents();
        if (typeof onPaymentRecorded === 'function') {
          await onPaymentRecorded(paymentData.payment_period);
        }
        if (shouldPrint) {
          setReceiptPreview({ payment: receiptPayment, student: selectedStudent || null });
        }
        setTimeout(() => setSuccess(''), 3500);
      }
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to record payment');
    } finally {
      setSubmitting(false);
    }
  };

  const totalCollected = useMemo(
    () => payments.reduce((sum, p) => sum + parseFloat(p.amount || 0), 0),
    [payments]
  );
  const completedCount = useMemo(
    () => payments.filter((p) => p.status === 'Completed').length,
    [payments]
  );
  const outstandingTotal = useMemo(
    () => students.reduce((sum, s) => {
      const totalFees = parseFloat(s.total_fees || 0);
      const amountPaid = parseFloat(s.amount_paid || 0);
      const balance = totalFees > 0
        ? Math.max(totalFees - amountPaid, 0)
        : Math.max(0, parseFloat(s.outstanding_balance || 0));
      return sum + balance;
    }, 0),
    [students]
  );

  const navItems = [
    { title: 'Dashboard', path: '/accountant-dashboard' },
    { title: 'Students', path: '/students' },
    { title: 'Payments', path: '/payments' },
    { title: 'Reports', path: '/reports' },
    { title: 'Settings', path: '/fee-structure' }
  ];

  const getInitials = (name = '') => {
    const parts = String(name).trim().split(/\s+/);
    if (parts.length >= 2) return `${parts[0][0] || ''}${parts[1][0] || ''}`.toUpperCase();
    return (parts[0]?.slice(0, 2) || 'ST').toUpperCase();
  };

  if (loading) return (
    <div className={embedded ? 'text-[#10275d]' : 'min-h-screen bg-[#f3f9ff] text-[#10275d] pb-12'}>
      {!embedded && (
        <div className="bg-[#061d59] text-white px-6 py-6 shadow-lg">
          <div className="max-w-7xl mx-auto">
            <div className="h-7 bg-white/20 rounded-xl w-56 animate-pulse" />
            <div className="h-4 bg-white/10 rounded-xl w-72 mt-2 animate-pulse" />
          </div>
        </div>
      )}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 animate-pulse">
        <div className="bg-white rounded-2xl border border-blue-100 p-6">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
            {[...Array(4)].map((_, i) => <div key={i} className="h-20 bg-[#e8f0fc] rounded-xl" />)}
          </div>
          <div className="h-10 bg-[#e8f0fc] rounded-xl mb-3" />
          {[...Array(6)].map((_, i) => (
            <div key={i} className="flex gap-4 py-3 border-b border-[#e8f0fc]">
              <div className="h-4 bg-[#e8f0fc] rounded w-32" />
              <div className="h-4 bg-[#e8f0fc] rounded w-24" />
              <div className="h-4 bg-[#e8f0fc] rounded w-20" />
              <div className="h-4 bg-[#e8f0fc] rounded w-16 ml-auto" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );

  return (
    <div
      className={
        embedded
          ? 'text-[#0b2559]'
          : 'min-h-screen bg-gradient-to-b from-[#cde7ff] via-[#e9f4ff] to-[#f6faff] text-[#0b2559] pb-24'
      }
    >
      {!embedded && (
        <header className="sticky top-0 z-40 bg-gradient-to-r from-[#0e5fd8] via-[#1c7ff2] to-[#3298ff] text-white shadow-md">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-white/15 border border-white/25 grid place-items-center font-black text-sm">
                PS
              </div>
              <div className="leading-tight">
                <div className="text-base sm:text-lg font-extrabold tracking-tight">Progress SMS</div>
                <div className="text-[11px] text-white/85 font-medium">School Management System</div>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => navigate('/notifications')}
                className="w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 grid place-items-center transition"
                title="Notifications"
              >
                🔔
              </button>
              <button
                type="button"
                onClick={() => {
                  logout();
                  navigate('/login');
                }}
                className="h-9 px-3 rounded-full bg-white/15 hover:bg-white/25 text-xs font-bold flex items-center gap-2 transition"
                title={`Signed in as ${user?.first_name || 'Accountant'} — Logout`}
              >
                <span className="w-6 h-6 rounded-full bg-white text-[#0e5fd8] grid place-items-center font-black text-[10px]">
                  {getInitials(user?.first_name || 'AC')}
                </span>
                <span className="hidden sm:inline">Logout</span>
              </button>
            </div>
          </div>
        </header>
      )}

      <main className="max-w-6xl mx-auto px-4 sm:px-6 pt-6 space-y-5">
        {/* Title Banner */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#f8c63c] to-[#e49b17] border-2 border-[#fff3c4] shadow-sm grid place-items-center text-2xl">
              🪙
            </div>
            <div>
              <h1 className="text-2xl sm:text-[28px] font-black text-[#091f4d] tracking-tight leading-tight">
                Payment Management
              </h1>
              <p className="text-xs sm:text-sm text-[#4a6488] font-medium">
                Record student payments, view transactions and balances
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowPaymentForm((v) => !v)}
            className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#0c56c8] to-[#1a7df0] text-white text-xs sm:text-sm font-bold shadow-sm hover:opacity-95 transition"
          >
            {showPaymentForm ? 'Hide Form' : '+ Record Payment'}
          </button>
        </div>

        {/* KPI Cards — 2×2 on mobile, 4-across on desktop */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            {
              label: 'Total Collected',
              value: `MK ${totalCollected.toLocaleString()}`,
              bg: 'bg-gradient-to-br from-[#071e55] to-[#075ccb]',
              textLabel: 'text-blue-200',
              textValue: 'text-white',
              iconBg: 'bg-white/15',
              icon: (
                <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              ),
            },
            {
              label: 'Payments This Term',
              value: total,
              bg: 'bg-white border border-[#c8d8f0]',
              textLabel: 'text-[#075ccb]',
              textValue: 'text-[#071e55]',
              iconBg: 'bg-[#f0f6ff]',
              icon: (
                <svg className="w-5 h-5 text-[#075ccb]" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0" />
                </svg>
              ),
            },
            {
              label: 'Outstanding Balance',
              value: `MK ${outstandingTotal.toLocaleString()}`,
              bg: 'bg-white border border-[#c8d8f0]',
              textLabel: 'text-[#075ccb]',
              textValue: 'text-[#071e55]',
              iconBg: 'bg-[#f0f6ff]',
              icon: (
                <svg className="w-5 h-5 text-[#075ccb]" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 14l6-6m-5.5.5h.01m4.99 5h.01M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16l3.5-2 3.5 2 3.5-2 3.5 2z" />
                </svg>
              ),
            },
            {
              label: 'Completed',
              value: completedCount,
              bg: 'bg-white border border-[#c8d8f0]',
              textLabel: 'text-[#075ccb]',
              textValue: 'text-[#071e55]',
              iconBg: 'bg-[#f0f6ff]',
              icon: (
                <svg className="w-5 h-5 text-emerald-600" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              ),
            },
          ].map(({ label, value, bg, textLabel, textValue, iconBg, icon }) => (
            <div key={label} className={`rounded-2xl p-3 shadow-sm flex items-center gap-2.5 ${bg}`}>
              <div className={`w-9 h-9 rounded-xl grid place-items-center shrink-0 ${iconBg}`}>
                {icon}
              </div>
              <div className="min-w-0">
                <p className={`text-[9px] font-black uppercase tracking-widest leading-none ${textLabel}`}>{label}</p>
                <p className={`mt-1 text-[13px] font-black leading-tight truncate ${textValue}`}>{value}</p>
              </div>
            </div>
          ))}
        </section>

        {/* Alerts */}
        {error && (
          <div className="rounded-xl bg-[#fdecef] border border-[#f5b7c5] px-4 py-3 text-sm font-semibold text-[#b91c3c]">
            {error}
          </div>
        )}
        {success && (
          <div className="rounded-xl bg-[#e6f7ee] border border-[#a7e3c2] px-4 py-3 text-sm font-semibold text-[#156d42]">
            {success}
          </div>
        )}

        {/* Record Payment Card */}
        {showPaymentForm && (
          <section className="rounded-2xl bg-white/95 border border-[#c3dcf5] shadow-sm p-5 sm:p-6">
            <div className="flex items-center gap-2.5 pb-3 mb-4 border-b border-[#e3eef9]">
              <span className="w-7 h-7 rounded-lg bg-[#e6f2ff] text-[#0e5fd8] grid place-items-center text-sm font-bold">
                📄
              </span>
              <h2 className="text-lg font-extrabold text-[#091f4d]">Record Payment</h2>
            </div>

            <form onSubmit={(e) => handleSubmitPayment(e, false)} className="space-y-4">
              <div>
                <label className="block text-xs font-extrabold text-[#0b2559] mb-1.5">
                  Select Student <span className="text-[#d6335c]">*</span>
                </label>
                <StudentSearch
                  students={students}
                  value={paymentData.student_id}
                  onChange={(studentId) => setPaymentData((prev) => ({ ...prev, student_id: studentId }))}
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-extrabold text-[#0b2559] mb-1.5">
                    Term <span className="text-[#d6335c]">*</span>
                  </label>
                  <select
                    name="payment_period"
                    value={paymentData.payment_period}
                    onChange={handleInputChange}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#b8d4f0] bg-white text-sm font-semibold text-[#0b2559] focus:outline-none focus:ring-2 focus:ring-[#0e5fd8]/25 focus:border-[#0e5fd8]"
                  >
                    {TERM_OPTIONS.map((term) => (
                      <option key={term} value={term}>
                        {term}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-extrabold text-[#0b2559] mb-1.5">
                    Payment Type <span className="text-[#d6335c]">*</span>
                  </label>
                  <select
                    name="payment_type"
                    value={paymentData.payment_type}
                    onChange={handleInputChange}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#b8d4f0] bg-white text-sm font-semibold text-[#0b2559] focus:outline-none focus:ring-2 focus:ring-[#0e5fd8]/25 focus:border-[#0e5fd8]"
                  >
                    <option value="School Fees">School Fees</option>
                    <option value="Uniform">Uniform</option>
                    <option value="Exam Fee">Exam Fee</option>
                    <option value="Transport">Transport</option>
                    <option value="Other">Other</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-extrabold text-[#0b2559] mb-1.5">
                    Amount (MK) <span className="text-[#d6335c]">*</span>
                  </label>
                  <input
                    type="number"
                    name="amount"
                    value={paymentData.amount}
                    onChange={handleInputChange}
                    placeholder="45,000"
                    required
                    min="0"
                    step="0.01"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#b8d4f0] bg-white text-sm font-bold text-[#0b2559] placeholder-[#94abc7] focus:outline-none focus:ring-2 focus:ring-[#0e5fd8]/25 focus:border-[#0e5fd8]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-extrabold text-[#0b2559] mb-1.5">
                    Payment Method <span className="text-[#d6335c]">*</span>
                  </label>
                  <select
                    name="payment_method"
                    value={paymentData.payment_method}
                    onChange={handleInputChange}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#b8d4f0] bg-white text-sm font-semibold text-[#0b2559] focus:outline-none focus:ring-2 focus:ring-[#0e5fd8]/25 focus:border-[#0e5fd8]"
                  >
                    <option value="Cash">Cash</option>
                    <option value="Mobile Money">Mobile Money</option>
                    <option value="Bank Transfer">Bank Transfer</option>
                    <option value="Cheque">Cheque</option>
                    <option value="Online">Online</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-extrabold text-[#0b2559] mb-1.5">
                    Date <span className="text-[#d6335c]">*</span>
                  </label>
                  <input
                    type="date"
                    name="payment_date"
                    value={paymentData.payment_date}
                    onChange={handleInputChange}
                    required
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#b8d4f0] bg-white text-sm font-semibold text-[#0b2559] focus:outline-none focus:ring-2 focus:ring-[#0e5fd8]/25 focus:border-[#0e5fd8]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-extrabold text-[#0b2559] mb-1.5">
                    Receipt No.
                  </label>
                  <input
                    type="text"
                    name="receipt_number"
                    value={paymentData.receipt_number}
                    onChange={handleInputChange}
                    placeholder="Auto (e.g. RCP0001)"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#b8d4f0] bg-white text-sm font-medium text-[#0b2559] placeholder-[#94abc7] focus:outline-none focus:ring-2 focus:ring-[#0e5fd8]/25 focus:border-[#0e5fd8]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-extrabold text-[#0b2559] mb-1.5">
                  Description (Optional)
                </label>
                <input
                  type="text"
                  name="notes"
                  value={paymentData.notes}
                  onChange={handleInputChange}
                  placeholder="e.g. Term 2 school fees payment"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#b8d4f0] bg-white text-sm font-medium text-[#0b2559] placeholder-[#94abc7] focus:outline-none focus:ring-2 focus:ring-[#0e5fd8]/25 focus:border-[#0e5fd8]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-[180px_1fr] gap-3 pt-1">
                <button
                  type="button"
                  onClick={resetForm}
                  className="py-3 px-4 rounded-xl bg-[#eef6ff] hover:bg-[#dfeffe] border border-[#b8d4f0] text-[#091f4d] font-extrabold text-sm flex items-center justify-center gap-2 transition"
                >
                  <span>↻</span> Clear
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={(e) => handleSubmitPayment(e, true)}
                  className="py-3 px-5 rounded-xl bg-gradient-to-r from-[#0c56c8] to-[#1a7df0] hover:opacity-95 text-white font-extrabold text-sm shadow-sm flex items-center justify-center gap-2 transition disabled:opacity-50"
                >
                  <span>🖨️</span>
                  {submitting ? 'Processing...' : 'Record Payment & Print Receipt'}
                </button>
              </div>
            </form>
          </section>
        )}

        {/* Recent Payments List Card */}
        <section className="rounded-2xl bg-white/95 border border-[#c3dcf5] shadow-sm p-5 sm:p-6">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <span className="text-[#0e5fd8] text-lg">🕒</span>
              <h2 className="text-lg font-extrabold text-[#091f4d]">Recent Payments</h2>
            </div>
            <Link
              to="/reports"
              className="text-xs sm:text-sm font-bold text-[#0e5fd8] hover:underline"
            >
              View All &gt;
            </Link>
          </div>

          {payments.length === 0 ? (
            <div className="text-center py-8 text-sm text-[#6b84a6]">No payments found.</div>
          ) : (
            <div className="divide-y divide-[#e6f1fc]">
              {payments.map((payment) => {
                const isPaid = payment.status === 'Completed';
                return (
                  <div
                    key={payment.id}
                    className="py-3.5 flex items-center justify-between gap-3 hover:bg-[#f4f9ff] px-2 rounded-xl transition"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-11 h-11 rounded-xl bg-[#1262d9] text-white font-black text-sm grid place-items-center shrink-0">
                        {getInitials(payment.student_name)}
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm sm:text-base font-extrabold text-[#091f4d] truncate">
                          {payment.student_name || 'N/A'}
                        </div>
                        <div className="text-xs font-medium text-[#5c7699] truncate">
                          {payment.student_code || payment.receipt_number || 'LIN'}
                          {payment.standard ? ` | Std ${payment.standard}` : ''}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <div className="text-right">
                        <div className="text-sm sm:text-base font-black text-[#091f4d]">
                          MK {Number(payment.amount || 0).toLocaleString()}
                        </div>
                        <div className="text-[11px] font-medium text-[#6b84a6]">
                          {payment.payment_date
                            ? new Date(payment.payment_date).toLocaleDateString('en-GB', {
                                day: '2-digit',
                                month: 'short',
                                year: 'numeric'
                              })
                            : '—'}
                        </div>
                      </div>

                      <span
                        className={`px-2.5 py-1 rounded-lg text-xs font-extrabold whitespace-nowrap ${
                          isPaid
                            ? 'bg-[#e3f5ec] text-[#177a4b]'
                            : payment.status === 'Pending'
                            ? 'bg-[#fff4d6] text-[#9a6700]'
                            : 'bg-[#fde8ec] text-[#c92a4b]'
                        }`}
                      >
                        {isPaid ? '✓ Paid' : payment.status || 'Pending'}
                      </span>

                      <button
                        type="button"
                        title="Print receipt"
                        onClick={() => setReceiptPreview({
                          payment: {
                            ...payment,
                            payment_type: payment.notes || 'School Fees'
                          },
                          student: {
                            first_name: payment.first_name,
                            last_name: payment.last_name,
                            student_code: payment.student_code,
                            current_standard: payment.standard || payment.current_standard
                          }
                        })}
                        className="w-8 h-8 grid place-items-center rounded-lg border border-[#b8d4f0] bg-white text-[#0e5fd8] hover:bg-[#eef6ff] font-black"
                      >
                        🖨
                      </button>

                      <span className="text-[#8da4c2] font-bold text-sm">&gt;</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </main>

      {receiptPreview && (
        <ProgressSchoolsReceipt
          payment={receiptPreview.payment}
          student={receiptPreview.student}
          onClose={() => setReceiptPreview(null)}
        />
      )}

      {/* Bottom Navigation Bar matching the pic theme */}
      {!embedded && (
        <nav className="fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur border-t border-[#cde1f5] shadow-[0_-4px_16px_rgba(14,95,216,0.08)]">
          <div className="max-w-3xl mx-auto grid grid-cols-5 px-2 py-1.5">
            {navItems.map((item) => {
              const active = window.location.pathname === item.path;
              return (
                <Link
                  key={item.path}
                  to={item.path}
                  className={`flex flex-col items-center justify-center py-1.5 rounded-xl text-[11px] font-bold transition ${
                    active
                      ? 'bg-[#0e5fd8] text-white shadow-sm'
                      : 'text-[#4c678c] hover:bg-[#eef6ff]'
                  }`}
                >
                  <span className="text-base leading-none mb-0.5">
                    {item.title === 'Dashboard' && '⌂'}
                    {item.title === 'Students' && '👥'}
                    {item.title === 'Payments' && '🪙'}
                    {item.title === 'Reports' && '📊'}
                    {item.title === 'Settings' && '⚙'}
                  </span>
                  <span>{item.title}</span>
                </Link>
              );
            })}
          </div>
        </nav>
      )}
    </div>
  );
};

export default PaymentManagement;