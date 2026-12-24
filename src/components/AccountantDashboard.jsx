import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { getSelectedTerm, studentAPI, receiptAPI, expenseAPI, TERM_OPTIONS } from '../services/api';
import FeeStructure from './FeeStructure';
import PaymentManagement from './PaymentManagement';
import ReceiptRepository from './ReceiptRepository';
import Reports from './Reports';
import StudentList from './StudentList';
import ExpenseManagement from './ExpenseManagement';
import { useNavigate } from 'react-router-dom';

const AccountantDashboard = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [recentPayments, setRecentPayments] = useState([]);
  const [receiptStats, setReceiptStats] = useState(null);
  const [expenseTotal, setExpenseTotal] = useState(null);
  const [expenseSummaryError, setExpenseSummaryError] = useState(false);
  const [students, setStudents] = useState([]);
  const [filteredStudents, setFilteredStudents] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedTerm, setSelectedTerm] = useState(() => getSelectedTerm());
  const [termInitialized, setTermInitialized] = useState(false);
  const [initializingTerm, setInitializingTerm] = useState(false);
  const [termError, setTermError] = useState('');
  const [activeView, setActiveView] = useState('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [viewingStudent, setViewingStudent] = useState(null);

  const [selectedStudent, setSelectedStudent] = useState(null);
  const [showFeeModal, setShowFeeModal] = useState(false);
  const [feeData, setFeeData] = useState({
    student_id: '',
    total_fees: '',
    amount_paid: '',
    outstanding_balance: '',
    fee_payment_plan: 'Full',
    scholarship_type: 'None',
    notes: ''
  });

  const [updateLoading, setUpdateLoading] = useState(false);
  const [updateSuccess, setUpdateSuccess] = useState('');
  const [updateError, setUpdateError] = useState('');

  const getStudentOutstandingBalance = (student) => {
    const outstandingBalance = Number.parseFloat(student.outstanding_balance);
    if (Number.isFinite(outstandingBalance)) {
      return Math.max(outstandingBalance, 0);
    }

    const totalFees = Number.parseFloat(student.total_fees) || 0;
    const amountPaid = Number.parseFloat(student.amount_paid) || 0;
    return Math.max(totalFees - amountPaid, 0);
  };

  const refreshExpenseSummary = async () => {
    setExpenseSummaryError(false);
    try {
      const response = await expenseAPI.getSummary();
      setExpenseTotal(Number(response.data?.summary?.total_amount) || 0);
    } catch (err) {
      console.error('Error fetching accountant expense summary:', err);
      setExpenseTotal(null);
      setExpenseSummaryError(true);
    }
  };

  useEffect(() => {
    fetchDashboardData();
    Promise.resolve().then(refreshExpenseSummary);
  }, []);

  const fetchDashboardData = async (term = selectedTerm) => {
    try {
      setLoading(true);
      setError('');

      const [statsRes, termRes] = await Promise.all([
        studentAPI.getStats(),
        studentAPI.getTermFinances(term)
      ]);
      const studentList = termRes.data?.students || [];
      const termTotals = studentList.reduce((totals, student) => ({
        total_amount_paid: totals.total_amount_paid + Number(student.amount_paid || 0),
        total_outstanding_balance: totals.total_outstanding_balance + getStudentOutstandingBalance(student),
        total_fees_collected: totals.total_fees_collected + Number(student.total_fees || 0)
      }), {
        total_amount_paid: 0,
        total_outstanding_balance: 0,
        total_fees_collected: 0
      });

      setStats({ ...statsRes.data?.stats, ...termTotals });
      setStudents(studentList);
      setFilteredStudents(studentList);
      setTermInitialized(Boolean(termRes.data?.is_initialized));

      try {
        const paymentsRes = await studentAPI.getRecentPayments?.();
        setRecentPayments(paymentsRes?.data?.payments || []);
      } catch {
        setRecentPayments([]);
      }

      try {
        const receiptRes = await receiptAPI.getReceiptStats();
        setReceiptStats(receiptRes.data?.stats || null);
      } catch {
        setReceiptStats(null);
      }
    } catch (err) {
      console.error('Error fetching accountant dashboard data:', err);
      setError(err.response?.data?.error || 'Failed to load dashboard data. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleTermChange = (term) => {
    setSelectedTerm(term);
    setTermError('');
    window.localStorage.setItem('accountantSelectedTerm', term);
    fetchDashboardData(term);
  };

  const handleInitializeTerm = async () => {
    if (!window.confirm(`Start ${selectedTerm} with each student's full term fee as their balance? Existing term records will be preserved.`)) {
      return;
    }

    setInitializingTerm(true);
    setTermError('');
    try {
      await studentAPI.initializeTermFinances(selectedTerm);
      await fetchDashboardData(selectedTerm);
    } catch (err) {
      setTermError(err.response?.data?.error || `Failed to start ${selectedTerm}.`);
    } finally {
      setInitializingTerm(false);
    }
  };

  const handleSearch = (event) => {
    const term = event.target.value.toLowerCase();
    setSearchTerm(term);

    setFilteredStudents(
      term.trim() === ''
        ? students
        : students.filter((student) =>
            [
              student.first_name,
              student.last_name,
              student.student_code,
              student.student_id
            ].some((value) => value?.toLowerCase().includes(term))
          )
    );
  };

  const handleOpenFeeModal = (student) => {
    setSelectedStudent(student);
    setFeeData({
      student_id: student.student_id || student.id,
      total_fees: Number(student.total_fees || 0),
      amount_paid: student.amount_paid ?? '',
      outstanding_balance: getStudentOutstandingBalance(student),
      fee_payment_plan: student.fee_payment_plan || 'Full',
      scholarship_type: student.scholarship_type || 'None',
      notes: student.notes || ''
    });
    setShowFeeModal(true);
    setUpdateSuccess('');
    setUpdateError('');
  };

  const openStudentSummary = async (student) => {
    setViewingStudent(student);
    try {
      const response = await studentAPI.getById(student.student_id || student.id);
      if (response.data?.student) {
        setViewingStudent((current) => ({
          ...current,
          ...response.data.student,
          total_fees: current?.total_fees ?? response.data.student.total_fees,
          amount_paid: current?.amount_paid ?? response.data.student.amount_paid,
          outstanding_balance: current?.outstanding_balance ?? response.data.student.outstanding_balance
        }));
      }
    } catch (err) {
      console.error('Failed to load complete student details:', err);
    }
  };

  const closeFeeModal = () => {
    if (updateLoading) return;
    setShowFeeModal(false);
    setSelectedStudent(null);
    setUpdateSuccess('');
    setUpdateError('');
  };

  const handleFeeUpdate = async (event) => {
    event.preventDefault();
    setUpdateLoading(true);
    setUpdateError('');
    setUpdateSuccess('');

    try {
      await studentAPI.updateTermFees(feeData.student_id, selectedTerm, {
        total_fees: Number.parseFloat(feeData.total_fees) || 0,
        fee_payment_plan: feeData.fee_payment_plan,
        scholarship_type: feeData.scholarship_type,
        notes: feeData.notes
      });

      setUpdateSuccess('Fees updated successfully.');
      await fetchDashboardData();

      window.setTimeout(() => {
        setShowFeeModal(false);
        setSelectedStudent(null);
        setUpdateSuccess('');
      }, 1200);
    } catch (err) {
      setUpdateError(err.response?.data?.error || 'Failed to update fees.');
    } finally {
      setUpdateLoading(false);
    }
  };

  const formatMoney = (amount) =>
    `MK ${Number(amount || 0).toLocaleString()}`;

  const totalRevenue = Number(stats?.total_amount_paid) || 0;
  const totalStudents = Number(stats?.total_students) || 0;
  const activeStudents = Number(stats?.active_students) || 0;
  const outstandingBalance = Number(stats?.total_outstanding_balance) || 0;
  const paidStudents = students.filter((student) => getStudentOutstandingBalance(student) <= 0).length;
  const collectionRate =
    totalStudents > 0 ? Math.round((paidStudents / totalStudents) * 1000) / 10 : 0;
  const navItems = [
    { title: 'Dashboard', view: 'dashboard', icon: '⌂' },
    { title: 'Receipts', view: 'receipts', icon: '▤', badge: receiptStats?.pending },
    { title: 'Payments', view: 'payments', icon: '▣' },
    { title: 'Expenses', view: 'expenses', icon: '−' },
    { title: 'Students', view: 'students', icon: '♟' },
    { title: 'Reports', view: 'reports', icon: '▥' },
    { title: 'Fees', view: 'fees', icon: '▤' }
  ];

  const quickActions = [
    { title: 'Record Payment', description: 'Capture a student payment', icon: '＋', view: 'payments', tone: 'azure' },
    { title: 'Record Expense', description: 'Track school spending', icon: '−', view: 'expenses', tone: 'ice' },
    { title: 'Receipt Repository', description: 'Find and manage receipts', icon: '▤', view: 'receipts', tone: 'ice' },
    { title: 'View Reports', description: 'Review financial reports', icon: '▥', view: 'reports', tone: 'ice' },
    { title: 'Fee Structure', description: 'Manage school fees', icon: '▱', view: 'fees', tone: 'ice' }
  ];

  const summaryCards = [
    { title: 'Total Students', value: totalStudents, note: 'Registered in the system', icon: '♟', tone: 'blue' },
    { title: 'Active Students', value: activeStudents, note: 'Currently enrolled', icon: '✓', tone: 'azure' },
    { title: 'Collection Rate', value: `${collectionRate}%`, note: 'Students with full payment', icon: '%', tone: 'azure' }
  ];

  const paymentStatusClass = (status) => {
    if (status === 'Completed' || status === 'Verified') return 'status status-paid';
    if (status === 'Pending' || status === 'Analyzed') return 'status status-pending';
    return 'status status-rejected';
  };

  const feeStatus = (student, balance) => {
    if (balance <= 0) return { label: 'Paid', className: 'status status-paid' };
    if ((Number.parseFloat(student.amount_paid) || 0) <= 0) {
      return { label: 'Not Paid', className: 'status status-unpaid' };
    }
    return { label: 'Partially Paid', className: 'status status-pending' };
  };

  if (loading) {
    return (
      <div className="accountant-shell">
        <aside className="accountant-sidebar">
          <div className="skeleton skeleton-nav" />
          <div className="skeleton skeleton-nav" />
          <div className="skeleton skeleton-nav" />
        </aside>
        <main className="accountant-main">
          <div className="skeleton skeleton-header" />
          <div className="skeleton-grid">
            {[1, 2, 3, 4].map((item) => <div className="skeleton skeleton-card" key={item} />)}
          </div>
          <div className="skeleton skeleton-table" />
        </main>
      </div>
    );
  }

  if (error) {
    return (
      <div className="accountant-error-page">
        <div className="accountant-error-card">
          <div className="error-symbol">!</div>
          <h2>Unable to load dashboard</h2>
          <p>{error}</p>
          <button className="btn-primary" onClick={fetchDashboardData}>Try again</button>
        </div>
      </div>
    );
  }

  return (
    <div className={`accountant-shell ${mobileMenuOpen ? 'mobile-menu-open' : ''}`}>
      <aside className="accountant-sidebar">
        <div className="school-brand">
          <img
            src="/image.png"
            alt="Progress Primary School crest"
            className="school-crest"
            onError={(event) => { event.currentTarget.style.display = 'none'; }}
          />
        </div>

        <div className="sidebar-role">
          <span>Accountant</span>
        </div>

        <nav className="sidebar-nav" aria-label="Accountant navigation">
          {navItems.map((item) => (
            <button
              type="button"
              key={item.view}
              className={`sidebar-link sidebar-link-button ${activeView === item.view ? 'active' : ''}`}
              aria-pressed={activeView === item.view}
              onClick={() => { setActiveView(item.view); setMobileMenuOpen(false); }}
            >
              <span className="sidebar-link-icon">{item.icon}</span>
              <span>{item.title}</span>
              {item.badge > 0 && <span className="nav-badge">{item.badge}</span>}
            </button>
          ))}
        </nav>

        <div className="sidebar-footer">
          <span className="sidebar-footer-line" />
          <span>Scholarship · Excellence · Discipline</span>
          <button type="button" className="mobile-drawer-logout" onClick={() => { logout(); navigate('/login'); }}>⇥ Logout</button>
        </div>
      </aside>
      <button
        type="button"
        className="mobile-menu-backdrop"
        aria-label="Close navigation menu"
        onClick={() => setMobileMenuOpen(false)}
      />

      <main className="accountant-main">
        <header className="accountant-topbar">
          <button
            type="button"
            className="mobile-menu-toggle"
            aria-label="Open navigation menu"
            aria-expanded={mobileMenuOpen}
            onClick={() => setMobileMenuOpen(true)}
          >☰</button>
          <img src="/image.png" alt="Progress Primary School crest" className="topbar-mobile-crest" onError={(event) => { event.currentTarget.style.display = 'none'; }} />
          <div className="topbar-school-name">Progress Primary School</div>
          <div className="topbar-user-area">
            <div className="welcome-user">
              <span className="user-avatar">♟</span>
              <span>Welcome back, {user?.first_name || 'Accountant'}!</span>
            </div>
            <div className="academic-year">▣ <span>Academic Year: 2026</span></div>
            <button
              type="button"
              className="refresh-button"
              onClick={fetchDashboardData}
              aria-label="Refresh dashboard data"
              title="Refresh dashboard data"
            >
              ↻
            </button>
            <div className="notification-bell" title="Pending receipts">
              🔔
              {receiptStats?.pending > 0 && <span className="notification-count">{receiptStats.pending}</span>}
            </div>
            <div className="mobile-profile-avatar" aria-hidden="true">♟</div>
            <button
              className="logout-button"
              onClick={() => { logout(); navigate('/login'); }}
            >
              ⇥ <span>Logout</span>
            </button>
          </div>
        </header>

        <div className="dashboard-content">
          {activeView === 'dashboard' ? (
            <>
          <section className="mobile-dashboard-intro">
            <div className="mobile-dashboard-title">
              <span className="mobile-dashboard-title-icon">▦</span>
              <div>
                <h1>Accountant Dashboard</h1>
                <p>Welcome back, {user?.first_name || 'Accountant'}!</p>
              </div>
            </div>
            <div className="mobile-term-controls">
              <label className="mobile-term-select">
                <span className="mobile-calendar-icon">▦</span>
                <select value={selectedTerm} onChange={(event) => handleTermChange(event.target.value)} aria-label="Select term">
                  {TERM_OPTIONS.map((term) => <option key={term} value={term}>{term}</option>)}
                </select>
                <span className="mobile-chevron">⌄</span>
              </label>
              <button type="button" className="mobile-start-term" onClick={handleInitializeTerm} disabled={termInitialized || initializingTerm}>
                <span>▷</span> {initializingTerm ? 'Starting…' : termInitialized ? 'Term Started' : 'Start Term'}
              </button>
            </div>
            {termError && <p className="mobile-term-error">{termError}</p>}
          </section>
          <section className="kpi-grid" aria-label="Financial overview">
            <article className="kpi-card kpi-revenue">
              <div className="kpi-icon">▤</div>
              <div><p>Total Revenue</p><strong>{formatMoney(totalRevenue)}</strong></div>
            </article>
            <article className="kpi-card kpi-outstanding">
              <div className="kpi-icon">◷</div>
              <div><p>Outstanding Balance</p><strong>{formatMoney(outstandingBalance)}</strong></div>
            </article>
            <article className="kpi-card kpi-paid">
              <div className="kpi-icon">✓</div>
              <div><p>Paid Students</p><strong>{paidStudents.toLocaleString()}</strong></div>
            </article>
            <article className="kpi-card kpi-expenses">
              <div className="kpi-icon">−</div>
              <div>
                <p>Total Expenses</p>
                <strong>
                  {expenseSummaryError ? 'Unavailable' : expenseTotal === null ? 'Loading…' : formatMoney(expenseTotal)}
                </strong>
              </div>
            </article>
          </section>

          <div className="dashboard-columns">
            <div className="dashboard-primary-column">
              <section className="panel fee-management-panel">
                <div className="panel-heading fee-panel-heading">
                  <div className="panel-title">
                    <span className="panel-icon">♟</span>
                    <div><h2>Student Fee Management</h2><p>Search learners and manage individual fee records.</p></div>
                  </div>
                  <div className="fee-panel-controls">
                    <label className="term-select">
                      <span>Term</span>
                      <select value={selectedTerm} onChange={(event) => handleTermChange(event.target.value)}>
                        {TERM_OPTIONS.map((term) => <option key={term} value={term}>{term}</option>)}
                      </select>
                    </label>
                    <button
                      type="button"
                      className="term-start-button"
                      onClick={handleInitializeTerm}
                      disabled={termInitialized || initializingTerm}
                    >
                      {initializingTerm ? 'Starting…' : termInitialized ? 'Term started' : `Start ${selectedTerm}`}
                    </button>
                  </div>
                  <label className="student-search">
                    <span>⌕</span>
                    <input
                      type="search"
                      placeholder="Search by name, code or ID..."
                      value={searchTerm}
                      onChange={handleSearch}
                    />
                  </label>
                </div>

                {filteredStudents.length === 0 ? (
                  <div className="empty-state">
                    {searchTerm ? 'No students match your search.' : 'No student records found.'}
                  </div>
                ) : (
                  <div className="table-scroll student-list-scroll">
                    <table className="accountant-table fee-table">
                      <thead>
                        <tr>
                          <th>Name</th><th>Class</th><th>Total Fee</th><th>Amount Paid</th><th>Balance</th><th>Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredStudents.map((student) => {
                          const balance = getStudentOutstandingBalance(student);
                          return (
                            <tr key={student.id}>
                              <td className="student-name">
                                <button
                                  type="button"
                                  className="student-name-button"
                                  aria-label={`View details for ${student.first_name} ${student.last_name}`}
                                  onClick={() => openStudentSummary(student)}
                                >
                                  {student.first_name} {student.last_name}
                                </button>
                              </td>
                              <td>{student.current_class || (student.current_standard ? `Standard ${student.current_standard}` : '—')}</td>
                              <td>{formatMoney(student.total_fees)}</td>
                              <td className="amount-paid">{formatMoney(student.amount_paid)}</td>
                              <td className={balance > 0 ? 'amount-due' : 'amount-paid'}>
                                {balance > 0 ? formatMoney(balance) : 'Paid'}
                              </td>
                              <td>
                                <button className="edit-fees-button" onClick={() => handleOpenFeeModal(student)}>
                                  ✎ Edit
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
                {filteredStudents.length > 0 && (
                  <div className="mobile-student-list">
                    {filteredStudents.slice(0, 3).map((student) => {
                      const balance = getStudentOutstandingBalance(student);
                      const initials = `${student.first_name?.[0] || ''}${student.last_name?.[0] || ''}`;
                      return (
                        <article className="mobile-student-card" key={student.id}>
                          <div className="mobile-student-avatar">{initials || 'ST'}</div>
                          <div className="mobile-student-identity">
                            <button type="button" className="mobile-student-name" onClick={() => openStudentSummary(student)}>{student.first_name} {student.last_name}</button>
                            <span>Code: {student.student_code || student.id}</span>
                            <span>Standard: {student.current_standard || '—'}</span>
                          </div>
                          <div className="mobile-student-finances">
                            <span>Class: <strong>{student.current_class || `Standard ${student.current_standard || '—'}`}</strong></span>
                            <span>Total Fee: <strong>{formatMoney(student.total_fees)}</strong></span>
                            <span>Paid: <strong className="amount-paid">{formatMoney(student.amount_paid)}</strong></span>
                            <span>Balance: <strong className={balance > 0 ? 'amount-due' : 'amount-paid'}>{balance > 0 ? formatMoney(balance) : 'Paid'}</strong></span>
                          </div>
                          <div className="mobile-student-actions">
                            <button type="button" className="mobile-edit-fees" onClick={() => handleOpenFeeModal(student)}>✎ Edit Fees</button>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
                <div className="panel-footer">
                  <span className="desktop-panel-footer">Showing up to 3 at a time · {filteredStudents.length} students</span>
                  <span className="mobile-panel-footer">Showing {Math.min(3, filteredStudents.length)} at a time</span>
                  {filteredStudents.length > 3 && <button type="button" className="mobile-view-students" onClick={() => setActiveView('students')}>View Students ›</button>}
                  {termError && <span className="term-error">{termError}</span>}
                  {searchTerm && filteredStudents.length > 0 && (
                    <span className="search-hint">Select a learner's name to view their term balance.</span>
                  )}
                </div>
              </section>

              <section className="summary-grid" aria-label="Student summary">
                {summaryCards.map((card) => (
                  <article className={`summary-card summary-${card.tone}`} key={card.title}>
                    <div className="summary-icon">{card.icon}</div>
                    <div><p>{card.title}</p><strong>{card.value}</strong><span>{card.note}</span></div>
                  </article>
                ))}
              </section>
            </div>

            <div className="dashboard-secondary-column">
              <section className="panel quick-actions-panel">
                <div className="panel-heading">
                  <div className="panel-title">
                    <span className="quick-lightning">ϟ</span>
                    <div><h2>Quick Actions</h2><p>Common accounting tasks.</p></div>
                  </div>
                </div>
                <div className="quick-actions-grid">
                  {quickActions.map((action) => {
                    const content = (
                      <>
                        <span className="quick-action-icon">{action.icon}</span>
                        <strong>{action.title}</strong>
                        <small>{action.description}</small>
                      </>
                    );

                    return (
                      <button
                        type="button"
                        className={`quick-action quick-action-button quick-${action.tone}`}
                        key={action.title}
                        onClick={() => setActiveView(action.view)}
                      >
                        {content}
                      </button>
                    );
                  })}
                </div>
              </section>

              <section className="panel recent-payments-panel">
                <div className="panel-heading">
                  <div className="panel-title">
                    <span className="panel-icon">▤</span>
                    <div><h2>Recent Payments</h2><p>Latest payments recorded in the system.</p></div>
                  </div>
                  <button type="button" className="view-all-link" onClick={() => setActiveView('payments')}>View All →</button>
                </div>

                {recentPayments.length === 0 ? (
                  <div className="empty-state">No recent payments recorded.</div>
                ) : (
                  <div className="table-scroll">
                    <table className="accountant-table payments-table">
                      <thead>
                        <tr><th>Student</th><th>Amount</th><th>Method</th><th>Receipt</th><th>Status</th></tr>
                      </thead>
                      <tbody>
                        {recentPayments.map((payment) => (
                          <tr key={payment.id}>
                            <td className="student-name">{payment.student_name}</td>
                            <td className="amount-paid">{formatMoney(payment.amount)}</td>
                            <td>{payment.method || '—'}</td>
                            <td><span className="receipt-code">{payment.receipt || 'N/A'}</span></td>
                            <td><span className={paymentStatusClass(payment.status)}>{payment.status || 'Unknown'}</span></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                {recentPayments.length > 0 && (
                  <div className="mobile-payment-list">
                    {recentPayments.slice(0, 3).map((payment) => (
                      <article className="mobile-payment-card" key={payment.id}>
                        <div className="mobile-payment-avatar">{(payment.student_name || 'ST').split(' ').map((part) => part[0]).join('').slice(0, 2)}</div>
                        <div className="mobile-payment-person">
                          <strong>{payment.student_name || 'Student'}</strong>
                          <span>Receipt: {payment.receipt || 'N/A'}</span>
                        </div>
                        <div className="mobile-payment-amount">
                          <strong>{formatMoney(payment.amount)}</strong>
                          <span>{payment.method || '—'}</span>
                        </div>
                        <span className={paymentStatusClass(payment.status)}>{payment.status || 'Unknown'}</span>
                      </article>
                    ))}
                  </div>
                )}
              </section>
            </div>
          </div>
            </>
          ) : activeView === 'receipts' ? (
            <ReceiptRepository embedded />
          ) : activeView === 'payments' ? (
            <PaymentManagement
              embedded
              onPaymentRecorded={(term) => fetchDashboardData(term || selectedTerm)}
            />
          ) : activeView === 'expenses' ? (
            <ExpenseManagement onExpensesChanged={refreshExpenseSummary} />
          ) : activeView === 'students' ? (
            <StudentList embedded role="accountant" />
          ) : activeView === 'reports' ? (
            <Reports embedded />
          ) : (
            <FeeStructure />
          )}
        </div>
      </main>

      {showFeeModal && selectedStudent && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget) closeFeeModal();
        }}>
          <section className="fee-modal" role="dialog" aria-modal="true" aria-labelledby="fee-modal-title">
            <div className="fee-modal-header">
              <div>
                <span className="modal-eyebrow">Student account</span>
                <h2 id="fee-modal-title">Manage Fees</h2>
                <p>{selectedStudent.first_name} {selectedStudent.last_name}</p>
              </div>
              <button className="modal-close" onClick={closeFeeModal} aria-label="Close">×</button>
            </div>

            <form onSubmit={handleFeeUpdate} className="fee-modal-form">
              {updateError && <div className="form-alert form-alert-error">{updateError}</div>}
              {updateSuccess && <div className="form-alert form-alert-success">{updateSuccess}</div>}

              <div className="form-grid">
                <label>Student Code
                  <input value={selectedStudent.student_code || selectedStudent.id} disabled />
                </label>
                <label>Student Name
                  <input value={`${selectedStudent.first_name} ${selectedStudent.last_name}`} disabled />
                </label>
                <label>{selectedTerm} Fees (MK)
                  <input type="number" min="0" step="0.01" value={feeData.total_fees}
                    onChange={(event) => setFeeData({ ...feeData, total_fees: event.target.value })} required />
                </label>
                <label>Amount Paid This Term (MK)
                  <input value={formatMoney(feeData.amount_paid)} disabled />
                </label>
                <label>Balance Remaining (MK)
                  <input value={formatMoney(feeData.outstanding_balance)} disabled />
                </label>
                <label>Payment Plan
                  <select value={feeData.fee_payment_plan}
                    onChange={(event) => setFeeData({ ...feeData, fee_payment_plan: event.target.value })}>
                    <option value="Full">Full</option><option value="Termly">Termly</option>
                    <option value="Monthly">Monthly</option><option value="Installment">Installment</option>
                  </select>
                </label>
                <label>Scholarship Type
                  <select value={feeData.scholarship_type}
                    onChange={(event) => setFeeData({ ...feeData, scholarship_type: event.target.value })}>
                    <option value="None">None</option><option value="Government">Government</option>
                    <option value="NGO">NGO</option><option value="Church">Church</option>
                    <option value="Corporate">Corporate</option><option value="Merit">Merit</option>
                  </select>
                </label>
                <label className="notes-field">Notes
                  <textarea rows="3" value={feeData.notes}
                    onChange={(event) => setFeeData({ ...feeData, notes: event.target.value })}
                    placeholder="Add any relevant notes..." />
                </label>
              </div>

              <div className="fee-modal-actions">
                <button type="button" className="btn-secondary" onClick={closeFeeModal} disabled={updateLoading}>Cancel</button>
                <button type="submit" className="btn-primary" disabled={updateLoading}>
                  {updateLoading ? 'Updating...' : 'Save Fee Changes'}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      {viewingStudent && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setViewingStudent(null);
        }}>
          <section className="fee-modal student-summary-modal" role="dialog" aria-modal="true" aria-labelledby="student-summary-title">
            <div className="fee-modal-header">
              <div>
                <span className="modal-eyebrow">{selectedTerm} account summary</span>
                <h2 id="student-summary-title">{viewingStudent.first_name} {viewingStudent.last_name}</h2>
                <p>{viewingStudent.student_code || viewingStudent.student_id || viewingStudent.id}</p>
              </div>
              <button type="button" className="modal-close" onClick={() => setViewingStudent(null)} aria-label="Close">×</button>
            </div>
            <div className="student-summary-content">
              <p className="student-summary-class">
                Standard {viewingStudent.current_standard || '—'}{viewingStudent.current_class ? ` · ${viewingStudent.current_class}` : ''}
              </p>
              <div className="student-summary-grid">
                <div><span>Total Fees</span><strong>{formatMoney(viewingStudent.total_fees)}</strong></div>
                <div><span>Paid This Term</span><strong className="amount-paid">{formatMoney(viewingStudent.amount_paid)}</strong></div>
                <div><span>Remaining Balance</span><strong className={getStudentOutstandingBalance(viewingStudent) > 0 ? 'amount-due' : 'amount-paid'}>
                  {getStudentOutstandingBalance(viewingStudent) > 0
                    ? formatMoney(getStudentOutstandingBalance(viewingStudent))
                    : 'Paid'}
                </strong></div>
              </div>
              <div className="student-summary-details">
                <div><span>LIN Code</span><strong>{viewingStudent.lin_code || viewingStudent.student_code || viewingStudent.student_id || '—'}</strong></div>
                <div><span>Gender</span><strong>{viewingStudent.gender || '—'}</strong></div>
                <div><span>Academic Year</span><strong>{viewingStudent.academic_year || '—'}</strong></div>
                <div><span>Enrollment Status</span><strong>{viewingStudent.enrollment_status || 'Active'}</strong></div>
                <div><span>Parent / Guardian</span><strong>{viewingStudent.parent_name || '—'}</strong></div>
                <div><span>Phone</span><strong>{viewingStudent.parent_phone || '—'}</strong></div>
                <div><span>Village / Location</span><strong>{viewingStudent.village || viewingStudent.location || '—'}</strong></div>
                <div><span>District</span><strong>{viewingStudent.district || '—'}</strong></div>
              </div>
              <div className="fee-modal-actions">
                <button type="button" className="btn-secondary" onClick={() => setViewingStudent(null)}>Close</button>
              </div>
            </div>
          </section>
        </div>
      )}

      <style>{`
        :root {
          --navy: #061d59;
          --navy-deep: #031544;
          --azure: #078cf0;
          --azure-bright: #12aaf2;
          --ice: #f3f9ff;
          --ice-blue: #e6f3ff;
          --line: #c8def5;
          --ink: #10275d;
          --muted: #64748b;
        }
        * { box-sizing: border-box; }
        .accountant-shell { min-height: 100vh; display: flex; background: var(--ice); color: var(--ink); font-family: Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; }
        .accountant-sidebar { width: 258px; min-width: 258px; min-height: 100vh; display: flex; flex-direction: column; color: white; padding: 22px 14px 18px; background: var(--navy-deep); position: relative; overflow: hidden; }
        .accountant-sidebar:after { content: ""; position: absolute; bottom: 25px; left: -45px; width: 350px; height: 58px; border-top: 9px solid #12aaf2; border-bottom: 5px solid white; border-radius: 50%; transform: rotate(-9deg); opacity: .95; pointer-events: none; }
        .school-brand { min-height: 174px; display: flex; align-items: center; flex-direction: column; justify-content: center; gap: 8px; padding-bottom: 18px; border-bottom: 1px solid rgba(255,255,255,.15); text-align: center; }
        .school-crest { width: 140px; height: 140px; object-fit: contain; }
        .sidebar-role { display: flex; align-items: center; padding: 18px 13px; margin: 14px 0 12px; font-size: 16px; font-weight: 800; border-radius: 12px; background: rgba(255,255,255,.08); }
        .sidebar-nav { display: grid; gap: 7px; position: relative; z-index: 1; }
        .sidebar-link { min-height: 48px; display: flex; align-items: center; gap: 13px; padding: 10px 13px; color: rgba(255,255,255,.88); text-decoration: none; border-radius: 10px; font-size: 14px; font-weight: 650; transition: .18s ease; }
        .sidebar-link-button { width: 100%; border: 0; background: transparent; font-family: inherit; text-align: left; cursor: pointer; }
        .sidebar-link:hover { background: rgba(255,255,255,.12); color: white; }
        .sidebar-link.active { color: var(--navy); background: var(--ice-blue); box-shadow: 0 7px 18px rgba(0,0,0,.15); }
        .sidebar-link-icon { width: 25px; text-align: center; font-size: 21px; line-height: 1; }
        .nav-badge { margin-left: auto; border-radius: 20px; padding: 2px 7px; color: white; background: #e84c55; font-size: 11px; }
        .sidebar-footer { margin-top: auto; padding: 20px 8px 72px; color: rgba(255,255,255,.7); font-size: 10px; text-align: center; position: relative; z-index: 1; }
        .sidebar-footer-line { display: block; width: 45px; height: 3px; border-radius: 3px; background: #20b8ff; margin: 0 auto 10px; }
        .accountant-main { flex: 1; min-width: 0; }
        .accountant-topbar { min-height: 82px; display: flex; align-items: center; justify-content: space-between; gap: 18px; padding: 15px 30px; background: rgba(255,255,255,.96); border-bottom: 1px solid var(--line); box-shadow: 0 3px 14px rgba(20,74,130,.05); }
        .topbar-school-name { color: var(--navy); font-size: clamp(20px, 2vw, 29px); font-weight: 850; letter-spacing: -.7px; white-space: nowrap; }
        .topbar-user-area { display: flex; align-items: center; gap: 16px; color: var(--navy); font-size: 12px; font-weight: 650; }
        .welcome-user { display: flex; align-items: center; gap: 8px; white-space: nowrap; }
        .user-avatar { width: 30px; height: 30px; display: grid; place-items: center; border-radius: 50%; color: white; background: var(--azure); font-size: 16px; }
        .academic-year { white-space: nowrap; padding: 9px 12px; border: 1px solid #a8c9ed; border-radius: 9px; background: #fbfdff; }
        .notification-bell { position: relative; font-size: 23px; color: var(--navy); padding: 0 5px; }
        .notification-count { position: absolute; top: -7px; right: -5px; display: grid; place-items: center; min-width: 17px; height: 17px; padding: 0 4px; border-radius: 20px; background: #e84c55; color: white; font-size: 10px; font-weight: 800; }
        .logout-button { border: 0; border-radius: 8px; padding: 9px 13px; color: white; background: var(--navy); font-weight: 700; cursor: pointer; }
        .logout-button:hover { background: var(--azure); }
        .dashboard-content { max-width: 1800px; margin: 0 auto; padding: 25px 26px 36px; }
        .refresh-button { width: 36px; height: 36px; display: grid; place-items: center; padding: 0; color: var(--navy); border: 1px solid #b7d3f1; background: var(--ice); border-radius: 8px; font-size: 22px; line-height: 1; cursor: pointer; }
        .refresh-button:hover { border-color: var(--azure); color: var(--azure); }
        .kpi-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 13px; margin-bottom: 20px; }
        .kpi-card { min-height: 105px; display: flex; align-items: center; gap: 14px; padding: 16px; border: 1px solid var(--line); border-radius: 16px; background: white; box-shadow: 0 4px 14px rgba(24,73,125,.035); }
        .kpi-icon { width: 56px; height: 56px; min-width: 56px; display: grid; place-items: center; color: white; background: var(--azure); border-radius: 13px; font-size: 27px; font-weight: 800; }
        .kpi-card p { margin: 0 0 7px; color: #334968; font-size: 12px; font-weight: 650; }
        .kpi-card strong { color: var(--navy); font-size: clamp(16px, 1.45vw, 22px); font-weight: 850; letter-spacing: -.4px; white-space: nowrap; }
        .kpi-outstanding { background: var(--ice-blue); border-color: var(--line); }
        .kpi-outstanding .kpi-icon { background: var(--navy); }
        .kpi-outstanding strong { color: var(--navy); }
        .kpi-paid { background: var(--ice); border-color: var(--line); }
        .kpi-paid .kpi-icon { background: var(--azure); }
        .kpi-expenses { background: #f0ebff; border-color: #ddd2ff; }
        .kpi-expenses .kpi-icon { background: #7048c8; }
        .dashboard-columns { display: grid; grid-template-columns: minmax(0, 1.35fr) minmax(370px, .9fr); gap: 15px; align-items: start; }
        .dashboard-primary-column, .dashboard-secondary-column { display: grid; gap: 15px; min-width: 0; }
        .panel { min-width: 0; background: white; border: 1px solid #bcd7f5; border-radius: 16px; box-shadow: 0 4px 16px rgba(24,73,125,.035); overflow: hidden; }
        .panel-heading { min-height: 70px; display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 14px 17px; border-bottom: 1px solid #e4effa; }
        .fee-panel-heading { flex-wrap: wrap; }
        .fee-panel-controls { display: flex; align-items: center; gap: 8px; }
        .term-select { display: flex; align-items: center; gap: 6px; color: var(--navy); font-size: 11px; font-weight: 750; }
        .term-select select { padding: 8px; border: 1px solid #b7d3f1; border-radius: 8px; color: var(--navy); background: white; }
        .term-start-button { padding: 8px 10px; border: 1px solid var(--azure); border-radius: 8px; color: white; background: var(--azure); font-size: 10px; font-weight: 750; cursor: pointer; white-space: nowrap; }
        .term-start-button:disabled { border-color: var(--line); color: var(--muted); background: var(--ice-blue); cursor: default; }
        .panel-title { display: flex; align-items: center; gap: 11px; min-width: 0; }
        .panel-icon { color: var(--azure); font-size: 25px; font-weight: 800; }
        .panel-title h2 { margin: 0; color: var(--navy); font-size: 17px; font-weight: 800; letter-spacing: -.3px; }
        .panel-title p { margin: 3px 0 0; color: var(--muted); font-size: 11px; }
        .student-search { display: flex; align-items: center; gap: 7px; width: min(270px, 43%); padding: 9px 11px; border: 1px solid #b7d3f1; border-radius: 9px; color: var(--azure); background: #fbfdff; }
        .student-search span { font-size: 20px; line-height: 1; }
        .student-search input { width: 100%; min-width: 0; border: 0; outline: 0; background: transparent; color: var(--ink); font-size: 11px; }
        .table-scroll { width: 100%; overflow-x: auto; padding: 0 9px; }
        .student-list-scroll { max-height: 150px; overflow-x: hidden; overflow-y: auto; }
        .student-list-scroll .accountant-table th { position: sticky; top: 0; z-index: 1; }
        .student-list-scroll .fee-table { table-layout: fixed; }
        .student-list-scroll .fee-table th,
        .student-list-scroll .fee-table td { overflow: hidden; text-overflow: ellipsis; }
        .student-list-scroll .fee-table th:nth-child(1),
        .student-list-scroll .fee-table td:nth-child(1) { width: 22%; }
        .student-list-scroll .fee-table th:nth-child(2),
        .student-list-scroll .fee-table td:nth-child(2) { width: 12%; }
        .student-list-scroll .fee-table th:nth-child(3),
        .student-list-scroll .fee-table td:nth-child(3),
        .student-list-scroll .fee-table th:nth-child(4),
        .student-list-scroll .fee-table td:nth-child(4),
        .student-list-scroll .fee-table th:nth-child(5),
        .student-list-scroll .fee-table td:nth-child(5) { width: 14%; }
        .student-list-scroll .fee-table th:nth-child(6),
        .student-list-scroll .fee-table td:nth-child(6) { width: 10%; }
        .student-list-scroll .fee-table .student-name { max-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        .accountant-table { width: 100%; border-collapse: collapse; text-align: left; font-size: 11px; white-space: nowrap; }
        .accountant-table th { padding: 12px 9px; color: #183765; background: #e8f4ff; font-size: 10px; font-weight: 800; }
        .accountant-table td { padding: 12px 9px; border-bottom: 1px solid #e8eff7; color: #334155; }
        .accountant-table tbody tr:hover { background: #f7fbff; }
        .student-name { color: var(--navy) !important; font-weight: 750; }
        .student-name-button { max-width: 100%; padding: 0; overflow: hidden; color: inherit; border: 0; background: transparent; font: inherit; text-align: left; text-overflow: ellipsis; white-space: nowrap; cursor: pointer; }
        .student-name-button:hover { color: var(--azure); text-decoration: underline; }
        .student-code, .receipt-code { padding: 3px 6px; color: #52647b; background: #f0f5fa; border-radius: 5px; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 10px; }
        .amount-paid { color: #168354 !important; font-weight: 750; }
        .amount-due { color: #c24136 !important; font-weight: 750; }
        .status { display: inline-flex; align-items: center; justify-content: center; padding: 4px 8px; border-radius: 20px; font-size: 10px; font-weight: 750; }
        .status-paid { color: #137449; background: #dcfce9; }
        .status-pending { color: #98620b; background: #fff1c7; }
        .status-unpaid { color: #b42318; background: #ffe2e2; }
        .status-rejected { color: #b42318; background: #ffe2e2; }
        .edit-fees-button { padding: 6px 8px; border: 1px solid #8fc5fb; border-radius: 7px; color: #0874d1; background: white; font-size: 10px; font-weight: 750; cursor: pointer; }
        .edit-fees-button:hover { color: white; background: var(--azure); border-color: var(--azure); }
        .panel-footer { padding: 9px 16px; color: #8492a6; border-top: 1px solid #edf2f8; font-size: 10px; }
        .term-error { display: block; margin-top: 5px; color: #a32323; }
        .search-hint { display: block; margin-top: 5px; color: var(--navy); }
        .empty-state { padding: 32px 15px; color: #8190a5; text-align: center; font-size: 12px; }
        .quick-lightning { color: var(--azure); font-size: 30px; font-weight: 900; }
        .quick-actions-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; padding: 12px; }
        .quick-action { min-height: 112px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; padding: 13px 8px; text-align: center; text-decoration: none; border: 1px solid #d3e7fa; border-radius: 13px; transition: .18s ease; }
        .quick-action-button { width: 100%; color: inherit; font-family: inherit; cursor: pointer; }
        .quick-action:hover { transform: translateY(-2px); box-shadow: 0 8px 18px rgba(9,76,145,.1); border-color: var(--azure); }
        .quick-azure { color: white; background: var(--azure); border-color: transparent; }
        .quick-ice { color: var(--navy); background: var(--ice-blue); }
        .quick-action-icon { font-size: 27px; font-weight: 850; line-height: 1; }
        .quick-action strong { font-size: 12px; font-weight: 800; }
        .quick-action small { font-size: 10px; opacity: .75; }
        .view-all-link { padding: 0; color: #0874d1; border: 0; background: transparent; font-family: inherit; font-size: 11px; font-weight: 750; white-space: nowrap; text-decoration: none; cursor: pointer; }
        .view-all-link:hover { text-decoration: underline; }
        .summary-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; }
        .summary-card { min-height: 105px; display: flex; align-items: center; gap: 11px; padding: 14px; border: 1px solid #c9e2f8; border-radius: 14px; background: var(--ice); }
        .summary-icon { width: 48px; height: 48px; min-width: 48px; display: grid; place-items: center; border-radius: 50%; color: white; background: var(--azure); font-size: 24px; font-weight: 850; }
        .summary-card p { margin: 0 0 3px; color: #334968; font-size: 11px; font-weight: 700; }
        .summary-card strong { display: block; color: var(--navy); font-size: 23px; font-weight: 850; line-height: 1.15; }
        .summary-card span { display: block; margin-top: 3px; color: #7a8ba1; font-size: 9px; }
        .summary-azure { background: var(--ice-blue); border-color: var(--line); }
        .summary-azure .summary-icon { background: var(--azure); }
        .modal-backdrop { position: fixed; inset: 0; z-index: 100; display: flex; align-items: center; justify-content: center; padding: 18px; overflow-y: auto; background: rgba(2,15,48,.62); backdrop-filter: blur(3px); }
        .fee-modal { width: min(720px, 100%); max-height: 92vh; overflow-y: auto; border-radius: 18px; background: white; box-shadow: 0 25px 80px rgba(0,0,0,.25); }
        .student-summary-modal { width: min(520px, 100%); }
        .student-summary-content { padding: 22px 25px 25px; }
        .student-summary-class { margin: 0 0 18px; color: var(--muted); font-size: 13px; font-weight: 650; }
        .student-summary-grid { display: grid; gap: 10px; }
        .student-summary-grid > div { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 12px; border: 1px solid #dceaf8; border-radius: 10px; background: var(--ice); }
        .student-summary-grid span { color: #53647d; font-size: 12px; font-weight: 650; }
        .student-summary-grid strong { font-size: 14px; font-weight: 800; text-align: right; }
        .student-summary-details { display: grid; grid-template-columns: 1fr 1fr; gap: 8px 12px; margin-top: 14px; }
        .student-summary-details > div { display: flex; flex-direction: column; gap: 3px; min-width: 0; padding: 9px 10px; border: 1px solid #dceaf8; border-radius: 9px; background: #fff; }
        .student-summary-details span { color: #6b7f99; font-size: 10px; font-weight: 700; }
        .student-summary-details strong { color: var(--navy); font-size: 12px; overflow-wrap: anywhere; }
        .fee-modal-header { display: flex; align-items: flex-start; justify-content: space-between; padding: 22px 25px; color: white; background: var(--navy); }
        .modal-eyebrow { color: #bde6ff; font-size: 10px; font-weight: 750; text-transform: uppercase; letter-spacing: 1px; }
        .fee-modal-header h2 { margin: 4px 0; font-size: 22px; font-weight: 850; }
        .fee-modal-header p { margin: 0; color: rgba(255,255,255,.8); font-size: 12px; }
        .modal-close { border: 0; color: white; background: transparent; font-size: 28px; cursor: pointer; line-height: 1; }
        .fee-modal-form { padding: 22px 25px 25px; }
        .form-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 15px; }
        .form-grid label { display: flex; flex-direction: column; gap: 6px; color: #334968; font-size: 11px; font-weight: 750; }
        .form-grid input:not([type="checkbox"]), .form-grid select, .form-grid textarea { width: 100%; padding: 10px 11px; border: 1px solid #cbdced; border-radius: 8px; outline: none; color: #172b4d; background: #fbfdff; font: inherit; font-weight: 500; }
        .form-grid input:focus, .form-grid select:focus, .form-grid textarea:focus { border-color: var(--azure); box-shadow: 0 0 0 3px rgba(7,140,240,.1); }
        .form-grid input:disabled { color: #718096; background: #f1f5f9; }
        .notes-field { grid-column: 1 / -1; }
        .form-alert { margin-bottom: 14px; padding: 10px 12px; border-radius: 8px; font-size: 12px; }
        .form-alert-error { color: #a32323; background: #fff0f0; border: 1px solid #ffd0d0; }
        .form-alert-success { color: #126b45; background: #eafaf1; border: 1px solid #bfead2; }
        .fee-modal-actions { display: flex; justify-content: flex-end; gap: 9px; margin-top: 22px; padding-top: 17px; border-top: 1px solid #e8eef5; }
        .btn-primary, .btn-secondary { padding: 10px 16px; border-radius: 8px; font-size: 12px; font-weight: 750; cursor: pointer; }
        .btn-primary { border: 1px solid var(--azure); color: white; background: var(--azure); }
        .btn-primary:hover { background: #0874d1; }
        .btn-secondary { border: 1px solid #cbd5e1; color: #475569; background: white; }
        .btn-primary:disabled, .btn-secondary:disabled { opacity: .55; cursor: not-allowed; }
        .accountant-error-page { min-height: 100vh; display: grid; place-items: center; padding: 20px; background: var(--ice); }
        .accountant-error-card { width: min(420px, 100%); padding: 30px; text-align: center; border: 1px solid var(--line); border-radius: 16px; background: white; box-shadow: 0 12px 35px rgba(0,0,0,.08); }
        .error-symbol { width: 42px; height: 42px; display: grid; place-items: center; margin: 0 auto 12px; border-radius: 50%; color: white; background: #dc454c; font-size: 24px; font-weight: 800; }
        .accountant-error-card h2 { margin: 0 0 7px; color: var(--navy); }
        .accountant-error-card p { color: var(--muted); font-size: 13px; }
        .skeleton { border-radius: 12px; background: var(--ice-blue); }
        .skeleton-nav { height: 45px; margin: 12px 0; }
        .skeleton-header { height: 75px; margin-bottom: 22px; }
        .skeleton-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 14px; margin-bottom: 20px; }
        .skeleton-card { height: 105px; }
        .skeleton-table { height: 420px; }
        @media (max-width: 1180px) {
          .accountant-sidebar { width: 220px; min-width: 220px; }
          .dashboard-columns { grid-template-columns: minmax(0, 1fr); }
          .dashboard-secondary-column { grid-template-columns: repeat(2, minmax(0, 1fr)); align-items: start; }
          .topbar-user-area { gap: 9px; }
          .kpi-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
        }
        @media (max-width: 850px) {
          .accountant-sidebar { width: 78px; min-width: 78px; padding: 15px 9px; }
          .accountant-sidebar { padding-left: 6px; padding-right: 6px; }
          .school-brand { min-height: 90px; }
          .school-crest { width: 64px; height: 64px; }
          .sidebar-role, .sidebar-link:not(.active) span:not(.sidebar-link-icon), .sidebar-link.active span:not(.sidebar-link-icon), .sidebar-footer { display: none; }
          .sidebar-link { justify-content: center; padding: 12px 5px; }
          .sidebar-link-icon { font-size: 22px; }
          .nav-badge { position: absolute; margin: -26px 0 0 27px; }
          .accountant-topbar { align-items: flex-start; flex-direction: column; padding: 13px 18px; }
          .topbar-user-area { width: 100%; flex-wrap: wrap; justify-content: space-between; }
          .kpi-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
          .dashboard-content { padding: 20px 15px; }
        }
        @media (max-width: 600px) {
          .accountant-sidebar { width: 62px; min-width: 62px; }
          .accountant-sidebar { padding-left: 5px; padding-right: 5px; }
          .school-crest { width: 50px; height: 50px; }
          .sidebar-link { min-height: 44px; }
          .topbar-school-name { font-size: 20px; }
          .welcome-user { font-size: 11px; }
          .academic-year { padding: 7px 8px; font-size: 10px; }
          .logout-button { padding: 8px; font-size: 11px; }
          .kpi-grid { gap: 8px; }
          .kpi-card { min-height: 90px; gap: 8px; padding: 10px; }
          .kpi-icon { width: 40px; height: 40px; min-width: 40px; font-size: 20px; }
          .kpi-card p { font-size: 10px; }
          .kpi-card strong { font-size: 13px; white-space: normal; overflow-wrap: anywhere; }
          .dashboard-secondary-column { grid-template-columns: 1fr; }
          .panel-heading { align-items: flex-start; flex-direction: column; }
          .student-search { width: 100%; }
          .student-list-scroll .fee-table th:nth-child(1),
          .student-list-scroll .fee-table td:nth-child(1) { width: 26%; }
          .student-list-scroll .fee-table th:nth-child(2),
          .student-list-scroll .fee-table td:nth-child(2) { width: 12%; }
          .student-list-scroll .fee-table th:nth-child(3),
          .student-list-scroll .fee-table td:nth-child(3),
          .student-list-scroll .fee-table th:nth-child(4),
          .student-list-scroll .fee-table td:nth-child(4),
          .student-list-scroll .fee-table th:nth-child(5),
          .student-list-scroll .fee-table td:nth-child(5) { width: 16%; }
          .student-list-scroll .fee-table th:nth-child(6),
          .student-list-scroll .fee-table td:nth-child(6) { width: 14%; }
          .student-list-scroll .edit-fees-button { padding: 5px 3px; font-size: 9px; }
          .summary-grid { grid-template-columns: 1fr; }
          .summary-card { min-height: 85px; }
          .form-grid { grid-template-columns: 1fr; }
          .notes-field { grid-column: auto; }
          .fee-modal-form { padding: 17px; }
          .fee-modal-header { padding: 18px; }
        }

        /* Reference-matched mobile Accountant Dashboard */
        .mobile-menu-toggle, .mobile-menu-backdrop, .topbar-mobile-crest, .mobile-profile-avatar, .mobile-drawer-logout,
        .mobile-dashboard-intro, .mobile-student-list, .mobile-payment-list,
        .mobile-panel-footer, .mobile-view-students { display: none; }

        @media (max-width: 680px) {
          .accountant-shell { display: block; min-height: 100vh; }
          .accountant-main { width: 100%; min-width: 0; }
          .accountant-sidebar {
            position: fixed; inset: 0 auto 0 0; z-index: 120;
            width: min(82vw, 300px); min-width: 0; min-height: 100vh;
            padding: 18px 13px; transform: translateX(-105%);
            transition: transform .25s ease; box-shadow: 12px 0 35px rgba(0,0,0,.22);
          }
          .mobile-menu-open .accountant-sidebar { transform: translateX(0); }
          .mobile-menu-backdrop {
            position: fixed; inset: 0; z-index: 110; width: 100%; height: 100%;
            padding: 0; border: 0; background: rgba(3,18,55,.55);
          }
          .mobile-menu-open .mobile-menu-backdrop { display: block; }
          .accountant-sidebar .school-brand { min-height: 125px; }
          .accountant-sidebar .school-crest { width: 100px; height: 100px; }
          .accountant-sidebar .sidebar-role { display: flex; }
          .accountant-sidebar .sidebar-link { justify-content: flex-start; min-height: 46px; padding: 10px 12px; }
          .accountant-sidebar .sidebar-link span:not(.sidebar-link-icon) { display: inline; }
          .accountant-sidebar .sidebar-footer { display: block; }

          .accountant-topbar {
            position: sticky; top: 0; z-index: 60; min-height: 76px;
            display: grid; grid-template-columns: 38px 48px minmax(0,1fr) auto auto;
            align-items: center; gap: 9px; padding: 9px 12px;
            color: white; background: linear-gradient(110deg, #031544, #092d75);
            border: 0; box-shadow: 0 4px 14px rgba(3,21,68,.18);
          }
          .mobile-menu-toggle {
            display: grid; place-items: center; width: 36px; height: 38px;
            color: white; border: 0; background: transparent; font-size: 27px; cursor: pointer;
          }
          .topbar-mobile-crest { display: block; width: 45px; height: 52px; object-fit: contain; }
          .topbar-school-name {
            min-width: 0; color: white; font-size: clamp(12px, 3.8vw, 17px);
            line-height: 1.15; white-space: normal; letter-spacing: -.3px;
          }
          .topbar-user-area { display: contents; }
          .welcome-user, .academic-year, .refresh-button, .logout-button { display: none !important; }
          .notification-bell { display: grid; place-items: center; padding: 0 3px; color: white; font-size: 23px; }
          .notification-count { top: -5px; right: -5px; }
          .mobile-profile-avatar { display: grid; place-items: center; width: 34px; height: 34px; color: #09245f; background: #f5faff; border-radius: 50%; font-size: 21px; box-shadow: inset 0 0 0 2px #d7eaff; }
          .mobile-drawer-logout { display: block; width: 100%; margin-top: 15px; padding: 10px 12px; border: 1px solid rgba(255,255,255,.25); border-radius: 9px; color: white; background: rgba(255,255,255,.1); font: inherit; font-size: 12px; font-weight: 750; text-align: left; cursor: pointer; }

          .dashboard-content { padding: 15px 12px 26px; }
          .mobile-dashboard-intro { display: block; margin: 0 0 13px; }
          .mobile-dashboard-title { display: flex; align-items: center; gap: 12px; margin: 2px 4px 15px; }
          .mobile-dashboard-title-icon {
            display: grid; place-items: center; flex: 0 0 48px; height: 48px;
            color: white; background: linear-gradient(145deg,#13aaf5,#0874d5);
            border-radius: 13px; font-size: 27px;
          }
          .mobile-dashboard-title h1 { margin: 0; color: var(--navy); font-size: clamp(19px,5.3vw,25px); line-height: 1.12; font-weight: 850; letter-spacing: -.6px; }
          .mobile-dashboard-title p { margin: 4px 0 0; color: #344b70; font-size: 14px; }
          .mobile-term-controls { display: grid; grid-template-columns: minmax(0,1.35fr) minmax(0,1fr); gap: 10px; }
          .mobile-term-select {
            min-height: 49px; display: flex; align-items: center; gap: 9px; padding: 0 12px;
            border: 1px solid #a9bfda; border-radius: 12px; background: white;
          }
          .mobile-calendar-icon { color: var(--navy); font-size: 22px; }
          .mobile-term-select select { flex: 1; min-width: 0; border: 0; outline: 0; color: var(--navy); background: transparent; font-size: 15px; font-weight: 800; appearance: none; }
          .mobile-chevron { color: var(--navy); font-size: 22px; }
          .mobile-start-term {
            min-height: 49px; padding: 8px 10px; border: 0; border-radius: 12px;
            color: white; background: linear-gradient(100deg,#078cf0,#0873d5);
            font-size: 13px; font-weight: 800; cursor: pointer;
          }
          .mobile-start-term span { margin-right: 4px; font-size: 17px; }
          .mobile-start-term:disabled { opacity: .65; }
          .mobile-term-error { margin: 7px 3px 0; color: #b42318; font-size: 11px; }

          .kpi-grid { grid-template-columns: repeat(2,minmax(0,1fr)); gap: 9px; margin-bottom: 13px; }
          .kpi-card { min-height: 94px; gap: 9px; padding: 10px; border-radius: 14px; }
          .kpi-icon { width: 43px; height: 43px; min-width: 43px; border-radius: 12px; font-size: 21px; }
          .kpi-card p { margin-bottom: 5px; font-size: 11px; line-height: 1.2; }
          .kpi-card strong { font-size: clamp(14px,3.7vw,18px); white-space: normal; overflow-wrap: anywhere; }
          .kpi-revenue { background: #e1f1ff; }
          .kpi-outstanding { background: #fff5df; border-color: #f4e6c5; }
          .kpi-outstanding .kpi-icon { background: #f3a900; }
          .kpi-paid { background: #e3f8ef; border-color: #cdeedc; }
          .kpi-paid .kpi-icon { background: #16a34a; }
          .kpi-expenses { background: #f0ebff; border-color: #ddd2ff; }
          .kpi-expenses .kpi-icon { background: #7048c8; }

          .dashboard-columns, .dashboard-primary-column, .dashboard-secondary-column { display: grid; grid-template-columns: minmax(0,1fr); gap: 13px; }
          .dashboard-columns { gap: 13px; }
          .panel { border-radius: 15px; }
          .panel-heading { min-height: 0; align-items: flex-start; flex-direction: column; gap: 11px; padding: 13px 14px; }
          .fee-panel-heading { display: flex; }
          .panel-title { gap: 9px; }
          .panel-title h2 { font-size: 16px; }
          .panel-title p { display: none; }
          .panel-icon { font-size: 24px; }
          .fee-panel-controls { display: none; }
          .student-search { width: 100%; min-height: 43px; padding: 8px 12px; border-radius: 11px; }
          .student-search input { font-size: 13px; }
          .table-scroll { padding: 0 8px; }
          .student-list-scroll { display: none; }
          .mobile-student-list { display: grid; gap: 9px; padding: 0 10px 10px; }
          .mobile-student-card {
            display: grid; grid-template-columns: 47px minmax(0,1fr) auto;
            align-items: center; gap: 8px; padding: 10px; border: 1px solid #d2e1f1;
            border-radius: 13px; background: #fff;
          }
          .mobile-student-avatar {
            width: 43px; height: 43px; display: grid; place-items: center; grid-row: 1;
            color: #0874d1; background: #e2f1ff; border-radius: 50%; font-size: 14px; font-weight: 850;
          }
          .mobile-student-identity { min-width: 0; display: flex; flex-direction: column; gap: 4px; }
          .mobile-student-name { padding: 0; border: 0; color: var(--navy); background: transparent; font: inherit; font-size: 12px; font-weight: 850; text-align: left; cursor: pointer; }
          .mobile-student-identity span { color: #425875; font-size: 10px; }
          .mobile-student-finances { display: flex; flex-direction: column; gap: 3px; padding-left: 8px; border-left: 1px solid #b9cce0; }
          .mobile-student-finances span { color: #243a5b; font-size: 10px; white-space: nowrap; }
          .mobile-student-finances strong { font-size: 10px; }
          .mobile-student-actions { grid-column: 2 / 4; display: flex; align-items: center; justify-content: flex-end; gap: 8px; }
          .mobile-student-actions .status { min-width: 88px; padding: 5px 8px; font-size: 10px; }
          .mobile-edit-fees { min-height: 32px; padding: 5px 10px; border: 1px solid #1684e5; border-radius: 9px; color: #0874d1; background: white; font-size: 11px; font-weight: 800; }
          .panel-footer { display: flex; align-items: center; justify-content: space-between; gap: 8px; min-height: 37px; padding: 8px 12px; background: #edf6ff; color: #405779; }
          .desktop-panel-footer { display: none; }
          .mobile-panel-footer { display: inline; }
          .mobile-view-students { display: inline; padding: 0; border: 0; color: #0874d1; background: transparent; font-size: 11px; font-weight: 850; white-space: nowrap; }

          .quick-actions-panel .panel-heading { padding-bottom: 7px; }
          .quick-actions-grid { grid-template-columns: repeat(2,minmax(0,1fr)); gap: 8px; padding: 8px 10px 12px; }
          .quick-action { min-height: 65px; flex-direction: row; justify-content: center; gap: 8px; padding: 9px 6px; border-radius: 11px; }
          .quick-action-icon { font-size: 22px; }
          .quick-action strong { font-size: 11px; line-height: 1.2; }
          .quick-action small { display: none; }

          .recent-payments-panel .panel-heading { flex-direction: row; align-items: center; }
          .view-all-link { margin-left: auto; }
          .recent-payments-panel .table-scroll { display: none; }
          .mobile-payment-list { display: grid; gap: 0; padding: 0 10px 8px; }
          .mobile-payment-card {
            display: grid; grid-template-columns: 43px minmax(0,1fr) minmax(0,.8fr) auto;
            align-items: center; gap: 8px; padding: 10px 5px; border-bottom: 1px solid #e4edf7;
          }
          .mobile-payment-card:last-child { border-bottom: 0; }
          .mobile-payment-avatar { width: 39px; height: 39px; display: grid; place-items: center; border-radius: 50%; color: var(--navy); background: #dff0ff; font-size: 13px; font-weight: 850; }
          .mobile-payment-person, .mobile-payment-amount { min-width: 0; display: flex; flex-direction: column; gap: 4px; }
          .mobile-payment-person strong, .mobile-payment-amount strong { color: var(--navy); font-size: 11px; }
          .mobile-payment-person span, .mobile-payment-amount span { color: #425875; font-size: 10px; overflow-wrap: anywhere; }
          .mobile-payment-card .status { font-size: 9px; padding: 5px 7px; }
          .summary-grid { grid-template-columns: repeat(3,minmax(0,1fr)); gap: 7px; }
          .summary-card { min-height: 83px; flex-direction: column; align-items: flex-start; justify-content: center; gap: 5px; padding: 9px; border-radius: 13px; }
          .summary-icon { width: 34px; height: 34px; min-width: 34px; font-size: 18px; }
          .summary-card p { margin: 0; font-size: 9px; line-height: 1.2; }
          .summary-card strong { font-size: 17px; }
          .summary-card span { display: none; }

          .fee-modal { max-height: 92dvh; border-radius: 16px; }
          .fee-modal-header { padding: 17px; }
          .fee-modal-form { padding: 15px; }
          .form-grid { grid-template-columns: 1fr; gap: 12px; }
          .notes-field { grid-column: auto; }
          .fee-modal-actions { position: sticky; bottom: 0; padding: 12px 0 0; background: white; }
          .fee-modal-actions button { flex: 1; }
        }

        @media (max-width: 390px) {
          .accountant-topbar { grid-template-columns: 32px 40px minmax(0,1fr) 25px 32px; gap: 6px; padding-inline: 8px; }
          .topbar-mobile-crest { width: 39px; height: 46px; }
          .topbar-school-name { font-size: 12px; }
          .mobile-term-controls { grid-template-columns: minmax(0,1.2fr) minmax(0,1fr); gap: 7px; }
          .mobile-start-term { font-size: 11px; }
          .mobile-student-card { grid-template-columns: 38px minmax(0,1fr) minmax(0,1fr); gap: 6px; padding: 8px; }
          .mobile-student-avatar { width: 36px; height: 36px; font-size: 11px; }
          .mobile-student-finances { padding-left: 6px; }
          .mobile-student-finances span { font-size: 9px; }
          .mobile-student-finances strong { font-size: 9px; }
          .mobile-student-actions .status { min-width: 78px; }
          .mobile-edit-fees { padding-inline: 7px; font-size: 10px; }
          .mobile-payment-card { grid-template-columns: 35px minmax(0,1fr) minmax(0,.75fr); }
          .mobile-payment-avatar { width: 33px; height: 33px; }
          .mobile-payment-card > .status { grid-column: 2 / 4; justify-self: end; }
          .summary-card { padding: 7px; }
          .summary-card p { font-size: 8px; }
          .summary-card strong { font-size: 15px; }
        }
      `}</style>
    </div>
  );
};

export default AccountantDashboard;
