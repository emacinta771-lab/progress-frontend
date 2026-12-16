import { useState, useEffect, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { studentAPI, paymentAPI, attendanceAPI } from '../services/api';

const REPORT_OPTIONS = [
  { id: 'students', label: 'Student Reports', icon: '👨‍🎓', description: 'View all students and their details' },
  { id: 'financial', label: 'Financial Reports', icon: '💰', description: 'Payment and fee summaries' },
  { id: 'attendance', label: 'Attendance Reports', icon: '📋', description: 'Student attendance records' },
  { id: 'academic', label: 'Academic Reports', icon: '📊', description: 'Student performance and grades' }
];

const REPORTS_BY_ROLE = {
  admin: ['students', 'financial', 'attendance', 'academic'],
  accountant: ['financial'],
  teacher: ['attendance', 'academic']
};
const NO_REPORT_TYPES = [];
const NAV_ITEMS_BY_ROLE = {
  admin: [
    { title: 'Dashboard', path: '/admin-dashboard', icon: '📊' },
    { title: 'Students', path: '/students', icon: '👨‍🎓' },
    { title: 'Teachers', path: '/teachers', icon: '👩‍🏫' },
    { title: 'Reports', path: '/reports', icon: '📈' }
  ],
  accountant: [
    { title: 'Dashboard', path: '/accountant-dashboard', icon: '📊' },
    { title: 'Payments', path: '/payments', icon: '💰' },
    { title: 'Students', path: '/students', icon: '👨‍🎓' },
    { title: 'Reports', path: '/reports', icon: '📈' },
    { title: 'Fee Structure', path: '/fee-structure', icon: '📋' }
  ],
  teacher: [
    { title: 'Dashboard', path: '/teacher-dashboard', icon: '📊' },
    { title: 'My Students', path: '/my-students', icon: '👨‍🎓' },
    { title: 'Attendance', path: '/attendance', icon: '📋' },
    { title: 'Reports', path: '/reports', icon: '📈' }
  ]
};

const formatCurrency = (value) => {
  const amount = Number(value ?? 0);
  if (!Number.isFinite(amount)) {
    throw new TypeError('Report amount must be numeric.');
  }
  return `MK ${amount.toFixed(2)}`;
};

const getReportErrorMessage = (error) => {
  const serverMessage = error?.response?.data?.error;
  if (typeof serverMessage === 'string' && serverMessage.trim()) return serverMessage;
  if (error instanceof Error && error.message) return error.message;
  return 'Failed to generate report. Please try again.';
};

const Reports = ({ embedded = false }) => {
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const allowedReportTypes = REPORTS_BY_ROLE[user?.role] || NO_REPORT_TYPES;
  const reportOptions = REPORT_OPTIONS.filter((option) => allowedReportTypes.includes(option.id));
  const accountantTheme = embedded || user?.role === 'accountant';
  const navItems = NAV_ITEMS_BY_ROLE[user?.role] || [];
  const [reportType, setReportType] = useState(() => allowedReportTypes[0] || '');
  const activeReportType = allowedReportTypes.includes(reportType) ? reportType : (allowedReportTypes[0] || '');
  const [loading, setLoading] = useState(false);
  const [reportData, setReportData] = useState(null);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [dateRange, setDateRange] = useState({
    startDate: new Date(new Date().setMonth(new Date().getMonth() - 1)).toISOString().split('T')[0],
    endDate: new Date().toISOString().split('T')[0]
  });
  const [selectedStandard, setSelectedStandard] = useState('');
  const reportLoading = loading || Boolean(
    activeReportType && !error && reportData?.reportType !== activeReportType
  );

  const loadReportData = useCallback(async (requestedType) => {
      let data;
      
      switch(requestedType) {
        case 'students': {
          const studentsRes = await studentAPI.getAll();
          data = {
            title: 'Student Report',
            headers: ['Code', 'Name', 'Class', 'Parent', 'Status', 'Balance'],
            rows: studentsRes.data.students?.map(s => ({
              code: s.student_code || s.student_id,
              name: `${s.first_name} ${s.last_name}`,
              class: `Standard ${s.current_standard}`,
              parent: s.parent_name || 'N/A',
              status: s.enrollment_status || 'Active',
              balance: `MK ${parseFloat(s.outstanding_balance || 0).toFixed(2)}`
            })) || [],
            summary: {
              total: studentsRes.data.students?.length || 0,
              active: studentsRes.data.students?.filter(s => s.enrollment_status === 'Active').length || 0
            }
          };
          break;
        }

        case 'financial': {
          const paymentsRes = await paymentAPI.getAllPayments(100);
          const summaryRes = await paymentAPI.getPaymentSummary('month');
          data = {
            title: 'Financial Report',
            headers: ['Student', 'Amount', 'Method', 'Receipt', 'Date', 'Status'],
            rows: paymentsRes.data.payments?.slice(0, 50).map(p => ({
              student: p.student_name || 'N/A',
              amount: `MK ${parseFloat(p.amount || 0).toFixed(2)}`,
              method: p.payment_method || 'Cash',
              receipt: p.receipt_number || 'N/A',
              date: new Date(p.payment_date).toLocaleDateString(),
              status: p.status || 'Pending'
            })) || [],
            summary: {
              totalAmount: formatCurrency(summaryRes.data.summary?.total_amount),
              totalPayments: summaryRes.data.summary?.total_payments || 0,
              completed: summaryRes.data.summary?.completed || 0,
              pending: summaryRes.data.summary?.pending || 0
            }
          };
          break;
        }

        case 'attendance': {
          const attendanceRes = await attendanceAPI.getAll();
          data = {
            title: 'Attendance Report',
            headers: ['Student', 'Date', 'Status', 'Check In', 'Check Out'],
            rows: attendanceRes.data.attendance?.slice(0, 50).map(a => ({
              student: `${a.first_name || ''} ${a.last_name || ''}`.trim() || 'N/A',
              date: new Date(a.date).toLocaleDateString(),
              status: a.status || 'N/A',
              checkIn: a.check_in_time || '--:--',
              checkOut: a.check_out_time || '--:--'
            })) || [],
            summary: {
              present: attendanceRes.data.attendance?.filter(a => a.status === 'Present').length || 0,
              absent: attendanceRes.data.attendance?.filter(a => a.status === 'Absent').length || 0,
              late: attendanceRes.data.attendance?.filter(a => a.status === 'Late').length || 0
            }
          };
          break;
        }

        case 'academic': {
          data = {
            title: 'Academic Report',
            headers: ['Student', 'Subject', 'Score', 'Grade', 'Term', 'Year'],
            rows: [
              { student: 'John Doe', subject: 'Mathematics', score: 85, grade: 'A', term: 'Term 1', year: '2024/2025' },
              { student: 'Jane Smith', subject: 'English', score: 78, grade: 'B', term: 'Term 1', year: '2024/2025' },
              { student: 'Mike Johnson', subject: 'Science', score: 92, grade: 'A', term: 'Term 1', year: '2024/2025' }
            ],
            summary: {
              totalStudents: 3,
              averageScore: 85,
              topPerformer: 'Mike Johnson'
            }
          };
          break;
        }

        default:
          data = {
            title: 'Report',
            headers: [],
            rows: [],
            summary: {}
          };
      }
      return { ...data, reportType: requestedType };
  }, []);

  useEffect(() => {
    if (!activeReportType) return undefined;

    let isCurrent = true;
    loadReportData(activeReportType)
      .then((data) => {
        if (!isCurrent) return;
        setReportData(data);
        setSuccess(`✅ ${data.title} generated successfully!`);
        setError('');
      })
      .catch((err) => {
        if (!isCurrent) return;
        console.error('Error generating report:', err);
        setError(getReportErrorMessage(err));
      });

    return () => {
      isCurrent = false;
    };
  }, [activeReportType, loadReportData]);

  const generateReport = async (requestedType = activeReportType) => {
    if (!allowedReportTypes.includes(requestedType)) {
      setReportData(null);
      setError('You are not permitted to generate this report.');
      return;
    }

    setLoading(true);
    setError('');
    setSuccess('');
    try {
      const data = await loadReportData(requestedType);
      setReportData(data);
      setSuccess(`✅ ${data.title} generated successfully!`);
    } catch (err) {
      console.error('Error generating report:', err);
      setError(getReportErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const exportToCSV = () => {
    if (!reportData || !reportData.rows.length) {
      setError('No data to export');
      return;
    }

    // Create CSV content
    const headers = reportData.headers.join(',');
    const rows = reportData.rows.map(row => 
      Object.values(row).map(val => `"${val}"`).join(',')
    );
    const csvContent = [headers, ...rows].join('\n');
    
    // Download CSV
    const blob = new Blob([csvContent], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${reportData.title.toLowerCase().replace(/ /g, '_')}_${new Date().toISOString().split('T')[0]}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.URL.revokeObjectURL(url);
    setSuccess('✅ Report exported successfully!');
    setTimeout(() => setSuccess(''), 3000);
  };

  const exportToPDF = () => {
    // For PDF export, you can use libraries like jsPDF or html2pdf
    // For now, we'll just show a message
    setSuccess('📄 PDF export feature coming soon!');
    setTimeout(() => setSuccess(''), 3000);
  };

  const printReport = () => {
    window.print();
  };

  if (reportLoading) {
    const accent = accountantTheme ? '#078cf0' : '#135D66';
    const strong = accountantTheme ? '#061d59' : '#003C43';
    const pageBackground = accountantTheme ? '#f3f9ff' : '#f0f7f7';
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px]" style={{ background: pageBackground }}>
        <div
          className="w-10 h-10 border-4 border-t-transparent rounded-full animate-spin mb-3"
          style={{ borderColor: accent, borderTopColor: 'transparent' }}
        />
        <div className="font-medium text-sm" style={{ color: strong }}>Generating report...</div>
      </div>
    );
  }

  return (
    <div className={`reports-page ${accountantTheme ? 'reports-page-accountant' : ''} ${embedded ? 'reports-page-embedded' : ''}`}>
      
      {!embedded && (
        <>
      {/* Welcome Banner */}
      <div className="reports-header text-white px-6 py-6 shadow-lg">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
              👋 Welcome back, {user?.first_name || 'there'}!
            </h1>
            <p className="text-white/70 text-sm mt-0.5">
              Reports Dashboard — Generate and export comprehensive reports.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <div className="inline-flex items-center space-x-2 bg-white/15 backdrop-blur-md px-3.5 py-1.5 rounded-full text-xs font-medium border border-white/20 text-white/90">
              <span className="w-2 h-2 rounded-full bg-white/70 animate-pulse"></span>
              <span>Academic Year 2026</span>
            </div>
            <button
              onClick={() => {
                logout();
                navigate('/login');
              }}
              className="text-xs font-semibold bg-white/15 hover:bg-white/25 text-white px-4 py-1.5 rounded-full transition-colors border border-white/20"
            >
              🚪 Logout
            </button>
          </div>
        </div>
      </div>

      {/* Navigation Bar */}
      <nav className="reports-nav text-white border-b shadow-md sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="flex items-center justify-between h-14">
            <div className="flex items-center space-x-1 overflow-x-auto">
              {navItems.map((item, index) => (
                <Link
                  key={index}
                  to={item.path}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all duration-200 whitespace-nowrap
                    ${window.location.pathname === item.path 
                      ? 'bg-white/20 text-white' 
                      : 'text-white/70 hover:bg-white/10 hover:text-white'
                    }`}
                >
                  <span>{item.icon}</span>
                  <span>{item.title}</span>
                </Link>
              ))}
            </div>
            <div className="flex items-center space-x-3">
              <span className="text-xs text-white/70 hidden md:inline">
                {user?.first_name || 'there'}
              </span>
            </div>
          </div>
        </div>
      </nav>
        </>
      )}

      {/* Main Content */}
      <div className="reports-content max-w-7xl mx-auto px-4 sm:px-6 py-8">
        
        {/* Reports Content */}
        <div className="reports-card">
          <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
            <div>
              <h1 className="report-title">📊 Reports</h1>
              <p className="report-subtitle">Generate and export comprehensive reports</p>
            </div>
            <button
              onClick={generateReport}
              className="report-primary-button"
            >
              🔄 Refresh Report
            </button>
          </div>

          {/* Error & Success Messages */}
          {error && (
            <div className="bg-red-50 border-l-4 border-red-500 p-3 mb-4 rounded">
              <p className="text-red-700 text-sm flex items-center gap-2">
                <span>❌</span> {error}
              </p>
            </div>
          )}
          
          {success && (
            <div className="bg-green-50 border-l-4 border-green-500 p-3 mb-4 rounded">
              <p className="text-green-700 text-sm flex items-center gap-2">
                <span>✅</span> {success}
              </p>
            </div>
          )}

          {/* Report Options */}
          <div className="report-options-grid">
            {reportOptions.map((option) => (
              <button
                key={option.id}
                onClick={() => setReportType(option.id)}
                className={`report-option ${
                  activeReportType === option.id
                    ? 'report-option-active'
                    : ''
                }`}
              >
                <div className="report-option-icon">{option.icon}</div>
                <div className="report-option-label">{option.label}</div>
                <div className="report-option-description">{option.description}</div>
              </button>
            ))}
          </div>

          {/* Date Range Filter */}
          <div className="report-filter">
            <div className="report-field">
              <label htmlFor="report-start-date">Start Date</label>
              <input
                id="report-start-date"
                type="date"
                value={dateRange.startDate}
                onChange={(e) => setDateRange({...dateRange, startDate: e.target.value})}
                className="report-input"
              />
            </div>
            <div className="report-field">
              <label htmlFor="report-end-date">End Date</label>
              <input
                id="report-end-date"
                type="date"
                value={dateRange.endDate}
                onChange={(e) => setDateRange({...dateRange, endDate: e.target.value})}
                className="report-input"
              />
            </div>
            <div className="report-field">
              <label htmlFor="report-standard">Standard (Optional)</label>
              <select
                id="report-standard"
                value={selectedStandard}
                onChange={(e) => setSelectedStandard(e.target.value)}
                className="report-input"
              >
                <option value="">All Standards</option>
                {[1,2,3,4,5,6,7,8].map(std => (
                  <option key={std} value={std}>Standard {std}</option>
                ))}
              </select>
            </div>
            <button
              onClick={generateReport}
              className="report-primary-button"
            >
              Apply Filters
            </button>
          </div>

          {/* Report Data */}
          {reportData?.reportType === activeReportType && (
            <div className="space-y-4">
              {/* Summary Cards */}
              {reportData.summary && Object.keys(reportData.summary).length > 0 && (
                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
                  {Object.entries(reportData.summary).map(([key, value]) => (
                    <div key={key} className="report-summary-card">
                      <p className="report-summary-label">{key.replace(/([A-Z])/g, ' $1').trim()}</p>
                      <p className="report-summary-value">{value}</p>
                    </div>
                  ))}
                </div>
              )}

              {/* Report Table */}
              {reportData.rows && reportData.rows.length > 0 ? (
                <div className="overflow-x-auto">
                  <h3 className="report-table-title">{reportData.title}</h3>
                  <table className="report-table">
                    <thead>
                      <tr className="bg-gray-50 border-b border-gray-200">
                        {reportData.headers.map((header, index) => (
                          <th key={index}>
                            {header}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {reportData.rows.map((row, rowIndex) => (
                        <tr key={rowIndex}>
                          {Object.values(row).map((value, colIndex) => (
                            <td key={colIndex}>
                              {value}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <div className="report-count">
                    Total: {reportData.rows.length} records
                  </div>
                </div>
              ) : (
                <div className="report-empty-state">
                  No data available for this report
                </div>
              )}

              {/* Export Buttons */}
              {reportData.rows && reportData.rows.length > 0 && (
                <div className="flex flex-wrap gap-3 pt-4 border-t border-gray-200">
                  <button
                    onClick={exportToCSV}
                    className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition font-medium text-sm flex items-center gap-2"
                  >
                    📊 Export CSV
                  </button>
                  <button
                    onClick={exportToPDF}
                    className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition font-medium text-sm flex items-center gap-2"
                  >
                    📄 Export PDF
                  </button>
                  <button
                    onClick={printReport}
                    className="px-4 py-2 bg-gray-600 text-white rounded-lg hover:bg-gray-700 transition font-medium text-sm flex items-center gap-2"
                  >
                    🖨️ Print
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
      <style>{`
        .reports-page {
          --report-accent: #135D66;
          --report-strong: #003C43;
          --report-page-bg: #f0f7f7;
          --report-border: #d7e5e5;
          min-height: 100vh;
          padding-bottom: 32px;
          color: #1a2a3a;
          background: var(--report-page-bg);
          font-family: Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
        }
        .reports-page-accountant {
          --report-accent: var(--azure, #078cf0);
          --report-strong: var(--navy, #061d59);
          --report-page-bg: var(--ice, #f3f9ff);
          --report-border: var(--line, #c8def5);
        }
        .reports-page-embedded { min-height: 0; padding: 0; background: transparent; }
        .reports-header { background: var(--report-strong); }
        .reports-nav { background: var(--report-accent); border-color: var(--report-strong); }
        .reports-card {
          padding: 22px;
          border: 1px solid var(--report-border);
          border-radius: 16px;
          background: white;
          box-shadow: 0 5px 18px rgba(13, 49, 85, .06);
        }
        .report-title { margin: 0; color: var(--report-strong); font-size: 24px; font-weight: 800; }
        .report-subtitle { margin: 5px 0 0; color: #64748b; font-size: 13px; }
        .report-primary-button {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          min-height: 40px;
          padding: 9px 15px;
          border: 1px solid var(--report-accent);
          border-radius: 9px;
          color: white;
          background: var(--report-accent);
          font-size: 13px;
          font-weight: 700;
          cursor: pointer;
          transition: filter .15s ease, transform .15s ease;
        }
        .report-primary-button:hover { filter: brightness(.92); transform: translateY(-1px); }
        .report-options-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(min(100%, 220px), 1fr));
          gap: 12px;
          margin-bottom: 22px;
        }
        .report-option {
          min-height: 130px;
          padding: 16px;
          border: 1px solid var(--report-border);
          border-radius: 12px;
          color: #304158;
          background: white;
          text-align: left;
          cursor: pointer;
          transition: border-color .15s ease, background .15s ease, transform .15s ease;
        }
        .report-option:hover { border-color: var(--report-accent); transform: translateY(-1px); }
        .report-option-active {
          border-color: var(--report-accent);
          color: var(--report-strong);
          background: color-mix(in srgb, var(--report-accent) 8%, white);
          box-shadow: 0 3px 12px rgba(13, 49, 85, .08);
        }
        .report-option-icon { margin-bottom: 9px; font-size: 27px; }
        .report-option-label { font-size: 14px; font-weight: 750; }
        .report-option-description { margin-top: 5px; color: #64748b; font-size: 12px; line-height: 1.45; }
        .report-filter {
          display: flex;
          flex-wrap: wrap;
          align-items: end;
          gap: 14px;
          margin-bottom: 22px;
          padding: 16px;
          border: 1px solid var(--report-border);
          border-radius: 12px;
          background: var(--report-page-bg);
        }
        .report-field { display: grid; flex: 1 1 170px; gap: 6px; }
        .report-field label { color: #40516a; font-size: 12px; font-weight: 700; }
        .report-input {
          width: 100%;
          min-height: 40px;
          padding: 8px 10px;
          border: 1px solid #cbd5e1;
          border-radius: 8px;
          outline: none;
          color: #1e293b;
          background: white;
          font: inherit;
          font-size: 13px;
        }
        .report-input:focus { border-color: var(--report-accent); box-shadow: 0 0 0 3px color-mix(in srgb, var(--report-accent) 18%, transparent); }
        .report-summary-card {
          min-width: 0;
          padding: 13px;
          border: 1px solid var(--report-border);
          border-radius: 11px;
          background: var(--report-page-bg);
        }
        .report-summary-label { margin: 0 0 5px; color: #64748b; font-size: 11px; text-transform: capitalize; }
        .report-summary-value { margin: 0; overflow-wrap: anywhere; color: var(--report-strong); font-size: 18px; font-weight: 800; }
        .report-table-title { margin: 0 0 11px; color: var(--report-strong); font-size: 18px; font-weight: 800; }
        .report-table { width: 100%; border-collapse: collapse; text-align: left; }
        .report-table th { padding: 11px 12px; border-bottom: 1px solid var(--report-border); color: var(--report-strong); background: var(--report-page-bg); font-size: 12px; font-weight: 750; }
        .report-table td { padding: 11px 12px; border-bottom: 1px solid #edf1f5; color: #334155; font-size: 12px; }
        .report-table tbody tr:hover { background: #f8fafc; }
        .report-count { margin-top: 10px; color: #64748b; font-size: 12px; }
        .report-empty-state { padding: 32px 16px; color: #64748b; text-align: center; }
        .report-spinner { width: 40px; height: 40px; margin-bottom: 12px; border: 4px solid var(--report-accent); border-top-color: transparent; border-radius: 50%; animation: report-spin .8s linear infinite; }
        .report-loading-text { color: var(--report-strong); font-size: 13px; font-weight: 650; }
        @keyframes report-spin { to { transform: rotate(360deg); } }
        @media (max-width: 640px) {
          .reports-card { padding: 16px; }
          .reports-content { padding-top: 18px; }
          .report-filter { align-items: stretch; }
          .report-filter > button { width: 100%; }
          .report-table { min-width: 650px; }
        }
        @media print {
          .reports-header, .reports-nav, .report-primary-button, .report-options-grid, .report-filter, .flex.flex-wrap.gap-3.pt-4 { display: none !important; }
          .reports-page { min-height: 0; padding: 0; background: white; }
          .reports-content { max-width: none; padding: 0; }
          .reports-card { padding: 0; border: 0; box-shadow: none; }
        }
      `}</style>
    </div>
  );
};

export default Reports;