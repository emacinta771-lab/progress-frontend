import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { studentAPI, authAPI, credentialAPI } from '../services/api';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import './AdminDashboard.css';
import {
  UserPlusIcon,
  UserGroupIcon,
  AcademicCapIcon,
  DocumentTextIcon,
  ChartBarIcon,
  KeyIcon,
} from '@heroicons/react/24/outline';

// ── Inline SVG icons (no emoji, no external library) ──────────────────────────
const Icon = {
  users: (
    <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M23 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75" />
    </svg>
  ),
  check: (
    <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
    </svg>
  ),
  money: (
    <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
    </svg>
  ),
  clipboard: (
    <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
    </svg>
  ),
  male: (
    <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24">
      <circle cx="10" cy="14" r="5" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M19 5l-5.2 5.2M19 5h-4m4 0v4" />
    </svg>
  ),
  chevronDown: (
    <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
    </svg>
  ),
  lock: (
    <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24">
      <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M7 11V7a5 5 0 0110 0v4" />
    </svg>
  ),
  logout: (
    <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
    </svg>
  ),
  plus: (
    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
    </svg>
  ),
};

// ── Stat card ─────────────────────────────────────────────────────────────────
const StatCard = ({ label, value, icon, accent }) => (
  <div className="admin-stat-card">
    <div className="flex items-center justify-between">
      <span className="text-xs font-semibold text-gray-400 uppercase tracking-wider">{label}</span>
      <span className={`admin-stat-icon ${accent || 'bg-gray-100 text-gray-500'}`}>
        {icon}
      </span>
    </div>
    <p className="text-2xl font-bold text-gray-800 leading-none">{value}</p>
  </div>
);

// ── Status badge ──────────────────────────────────────────────────────────────
const Badge = ({ status }) => {
  const map = {
    Active:      'bg-green-50 text-green-700 border-green-200',
    Graduated:   'bg-blue-50 text-blue-700 border-blue-200',
    Transferred: 'bg-yellow-50 text-yellow-700 border-yellow-200',
    Inactive:    'bg-red-50 text-red-700 border-red-200',
    Suspended:   'bg-red-50 text-red-700 border-red-200',
  };
  return (
    <span className={`px-2 py-0.5 rounded-full text-[11px] font-medium border ${map[status] || 'bg-gray-100 text-gray-600 border-gray-200'}`}>
      {status || 'Active'}
    </span>
  );
};

// ── Main component ────────────────────────────────────────────────────────────
const AdminDashboard = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();

  const [stats, setStats]                             = useState(null);
  const [loading, setLoading]                         = useState(true);
  const [error, setError]                             = useState(null);
  const [recentStudents, setRecentStudents]           = useState([]);
  const [studentsWithoutAccounts, setStudentsWithout] = useState(0);
  const [studentAccounts, setStudentAccounts]         = useState([]);
  const [showStudents, setShowStudents]               = useState(false);
  const [showAccounts, setShowAccounts]               = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen]             = useState(false);

  useEffect(() => { fetchData(); }, []);

  const fetchData = async () => {
    try {
      setLoading(true);
      setError(null);

      const [statsRes, studentsRes, credentialsRes] = await Promise.all([
        studentAPI.getStats(),
        studentAPI.getAll(),
        credentialAPI.getAll(),
      ]);

      const students    = studentsRes.data?.students || [];
      const credentials = credentialsRes.data?.credentials || [];

      setStudentsWithout(students.filter(s => !s.user_id).length);
      setStudentAccounts(credentials);
      setRecentStudents(students.slice(0, 10));
      setStats({
        total_students:           statsRes.data?.stats?.total_students           || 0,
        active_students:          statsRes.data?.stats?.active_students          || 0,
        total_outstanding_balance:statsRes.data?.stats?.total_outstanding_balance|| 0,
        students_with_uniform:    statsRes.data?.stats?.students_with_uniform    || 0,
        students_with_textbooks:  statsRes.data?.stats?.students_with_textbooks  || 0,
        male_students:            statsRes.data?.stats?.male_students            || 0,
        female_students:          statsRes.data?.stats?.female_students          || 0,
        total_amount_paid:        statsRes.data?.stats?.total_amount_paid        || 0,
      });
    } catch {
      setError('Failed to load dashboard data.');
    } finally {
      setLoading(false);
    }
  };

  // ── Loading ────────────────────────────────────────────────────────────────
  if (loading) return (
    <div className={`admin-shell ${mobileMenuOpen ? 'mobile-menu-open' : ''}`}>
      <aside className="admin-sidebar">
        <div className="admin-school-brand">
          <img src="/image.png" alt="crest" className="admin-school-crest"
            onError={e => { e.currentTarget.style.display = 'none'; }} />
        </div>
        <div className="admin-sidebar-role">Administrator</div>
        <nav className="admin-sidebar-nav">
          {navItems.map(item => (
            <div key={item.path} className="h-10 bg-white/10 rounded-xl animate-pulse mb-1" />
          ))}
        </nav>
      </aside>
      <main className="admin-main">
        <header className="admin-topbar">
          <button type="button" className="admin-menu-toggle" onClick={() => setMobileMenuOpen(true)}>☰</button>
          <img src="/image.png" alt="crest" className="admin-topbar-crest" onError={e => { e.currentTarget.style.display = 'none'; }} />
          <div className="admin-topbar-school">Progress Primary School</div>
          <div className="admin-topbar-user">
            <span className="admin-user-avatar">{`${user?.first_name?.[0] || 'A'}${user?.last_name?.[0] || ''}`.toUpperCase()}</span>
          </div>
        </header>
        <div className="admin-content animate-pulse">
          <div className="h-24 bg-[#c8d8f0] rounded-2xl mb-5" />
          <div className="admin-stats-row mb-5">
            {[...Array(5)].map((_, i) => <div key={i} className="h-20 bg-[#c8d8f0] rounded-2xl" />)}
          </div>
          <div className="h-48 bg-[#c8d8f0] rounded-2xl mb-4" />
          <div className="h-48 bg-[#c8d8f0] rounded-2xl" />
        </div>
      </main>
    </div>
  );

  // ── Error ──────────────────────────────────────────────────────────────────
  if (error) return (
    <div className="min-h-screen bg-[#f3f9ff] flex items-center justify-center p-4">
      <div className="bg-white rounded-xl border border-red-200 p-6 max-w-sm w-full text-center">
        <p className="text-sm text-red-600 mb-4">{error}</p>
        <button onClick={fetchData}
          className="px-4 py-2 bg-[#061d59] text-white rounded-lg text-sm font-medium hover:bg-[#078cf0] transition">
          Retry
        </button>
      </div>
    </div>
  );

  const statCards = [
    { label: 'Total Students',    value: stats?.total_students ?? 0,                                         icon: Icon.users,     accent: 'bg-indigo-50 text-indigo-500' },
    { label: 'Active Students',   value: stats?.active_students ?? 0,                                        icon: Icon.check,     accent: 'bg-green-50 text-green-500' },
    { label: 'Total Revenue',     value: `MK ${(stats?.total_amount_paid || 0).toLocaleString()}`,           icon: Icon.money,     accent: 'bg-sky-50 text-sky-600' },
    { label: 'Outstanding Fees',  value: `MK ${(stats?.total_outstanding_balance || 0).toLocaleString()}`,   icon: Icon.clipboard, accent: 'bg-orange-50 text-orange-500' },
    { label: 'Male / Female',     value: `${stats?.male_students ?? 0} / ${stats?.female_students ?? 0}`,   icon: Icon.male,      accent: 'bg-pink-50 text-pink-500' },
  ];

  const navItems = [
    { title: 'Dashboard',        path: '/admin-dashboard', icon: '▦' },
    { title: 'Add Student',      path: '/add-student', icon: '＋' },
    { title: 'Create Account',   path: '/admin/create-student', icon: '♟' },
    { title: 'Manage Teachers',  path: '/teachers', icon: '♙' },
    { title: 'Manage Users',     path: '/users', icon: '♧' },
    { title: 'Question Papers',  path: '/admin/question-papers', icon: '▤' },
    { title: 'View Reports',     path: '/reports', icon: '▥' },
  ];

  return (
    <div className={`admin-shell ${mobileMenuOpen ? 'mobile-menu-open' : ''}`}>
      <aside className="admin-sidebar">
        <div className="admin-school-brand">
          <img src="/image.png" alt="Progress Primary School crest" className="admin-school-crest"
            onError={(event) => { event.currentTarget.style.display = 'none'; }} />
        </div>
        <div className="admin-sidebar-role">Administrator</div>
        <nav className="admin-sidebar-nav" aria-label="Administrator navigation">
          {navItems.map((item) => (
            <Link key={item.path} to={item.path} onClick={() => setMobileMenuOpen(false)}
              className={`admin-sidebar-link ${pathname === item.path ? 'active' : ''}`}>
              <span className="admin-sidebar-icon" aria-hidden="true">{item.icon}</span>
              <span>{item.title}</span>
              {item.title === 'Create Account' && studentsWithoutAccounts > 0 && (
                <span className="admin-nav-badge">{studentsWithoutAccounts}</span>
              )}
            </Link>
          ))}
        </nav>
        <div className="admin-sidebar-footer">
          <span className="admin-sidebar-footer-line" />
          <span>Scholarship · Excellence · Discipline</span>
          <button type="button" onClick={() => { logout(); navigate('/login'); }}>
            {Icon.logout}<span>Logout</span>
          </button>
        </div>
      </aside>
      <button type="button" className="admin-menu-backdrop" aria-label="Close navigation menu"
        onClick={() => setMobileMenuOpen(false)} />

      <main className="admin-main">
        <header className="admin-topbar">
          <button type="button" className="admin-menu-toggle" aria-label="Open navigation menu"
            aria-expanded={mobileMenuOpen} onClick={() => setMobileMenuOpen(true)}>☰</button>
          <img src="/image.png" alt="Progress Primary School crest" className="admin-topbar-crest"
            onError={(event) => { event.currentTarget.style.display = 'none'; }} />
          <div className="admin-topbar-school">Progress Primary School</div>
          <div className="admin-topbar-user">
            <span className="admin-user-avatar">{`${user?.first_name?.[0] || 'A'}${user?.last_name?.[0] || ''}`.toUpperCase()}</span>
            <span>Welcome back, {user?.first_name || 'Admin'}!</span>
          </div>
          <div className="admin-academic-year">▣ <span>Academic Year: 2026</span></div>
          <button type="button" className="admin-logout" onClick={() => { logout(); navigate('/login'); }}>
            {Icon.logout}<span>Logout</span>
          </button>
        </header>

        <div className="admin-content">

          {/* ── Desktop intro banner (hidden on mobile) ── */}
          <section className="admin-intro admin-desktop-only">
            <div>
              <span className="admin-eyebrow">School management</span>
              <h1>Administrator Dashboard</h1>
              <p>Welcome back, {user?.first_name || 'Admin'} · Academic Year 2026</p>
            </div>
            <span className="admin-live"><i /> Live</span>
          </section>

          {/* ── Mobile greeting (hidden on desktop) ── */}
          <section className="admin-mobile-greeting">
            <div>
              <p className="text-[9px] font-black uppercase tracking-widest text-[#075ccb]">Administrator</p>
              <h1 className="text-lg font-black text-[#071e55] mt-0.5">
                Good morning, {user?.first_name || 'Admin'}
              </h1>
              <p className="text-[11px] text-slate-400 mt-0.5">Academic Year 2026</p>
            </div>
            <div className="flex flex-col items-end gap-2 shrink-0">
              <span className="admin-live"><i /> Live</span>
              <button
                type="button"
                onClick={() => { logout(); navigate('/login'); }}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#071e55] hover:bg-[#075ccb] text-white text-[11px] font-black transition">
                {Icon.logout}
                <span>Logout</span>
              </button>
            </div>
          </section>

          {/* ── Stats — single horizontal row on mobile, grid on desktop ── */}
          <div className="admin-stats-row">
            {statCards.map((s, i) => (
              <StatCard key={i} label={s.label} value={s.value} icon={s.icon} accent={s.accent} />
            ))}
          </div>

          {/* ── Mobile Quick Actions (hidden on desktop) ── */}
          <div className="admin-mobile-actions">
            <p className="text-[9px] font-black uppercase tracking-widest text-[#075ccb] mb-2">Quick Actions</p>
            <div className="grid grid-cols-2 gap-2">
              {[
                { label: 'Add Student',     sub: 'Register a new learner',    path: '/add-student',              Icon: UserPlusIcon,      iconBg: 'bg-blue-50',    iconColor: 'text-[#075ccb]' },
                { label: 'Create Account',  sub: 'Set up student login',       path: '/admin/create-student',     Icon: KeyIcon,           iconBg: 'bg-amber-50',   iconColor: 'text-amber-600' },
                { label: 'Students',        sub: 'View all learners',          path: '/students',                 Icon: UserGroupIcon,     iconBg: 'bg-indigo-50',  iconColor: 'text-indigo-600' },
                { label: 'Teachers',        sub: 'Manage teaching staff',      path: '/teachers',                 Icon: AcademicCapIcon,   iconBg: 'bg-emerald-50', iconColor: 'text-emerald-600' },
                { label: 'Question Papers', sub: 'Admin exam bank',            path: '/admin/question-papers',    Icon: DocumentTextIcon,  iconBg: 'bg-sky-50',     iconColor: 'text-sky-600' },
                { label: 'Reports',         sub: 'View & download reports',    path: '/reports',                  Icon: ChartBarIcon,      iconBg: 'bg-violet-50',  iconColor: 'text-violet-600' },
              ].map(({ label, sub, path, Icon: HeroIcon, iconBg, iconColor }) => (
                <Link key={label} to={path}
                  className="flex flex-col gap-2.5 rounded-xl border border-slate-100 bg-slate-50 px-3 py-3 hover:border-[#075ccb]/30 hover:bg-[#f0f6ff] transition">
                  <span className={`w-9 h-9 rounded-xl grid place-items-center ${iconBg}`}>
                    <HeroIcon className={`w-5 h-5 ${iconColor}`} />
                  </span>
                  <div>
                    <p className="text-[13px] font-black text-[#071e55] leading-tight">{label}</p>
                    <p className="text-[10px] text-slate-400 leading-tight mt-0.5">{sub}</p>
                  </div>
                </Link>
              ))}
            </div>
          </div>

          {/* Student Accounts — collapsible */}
          <div className="admin-panel bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
            <button type="button" onClick={() => setShowAccounts(o => !o)}
              className="w-full flex items-center justify-between px-5 py-4 hover:bg-gray-50 transition text-left">
              <div className="flex items-center gap-3">
                <span className="w-7 h-7 rounded-lg bg-blue-50 text-[#078CF0] flex items-center justify-center shrink-0">
                  {Icon.lock}
                </span>
                <div>
                  <p className="text-sm font-semibold text-gray-800">Student Accounts</p>
                  <p className="text-xs text-gray-400 mt-0.5">{studentAccounts.length} account{studentAccounts.length !== 1 ? 's' : ''} created</p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <Link to="/admin/create-student" onClick={e => e.stopPropagation()}
                  className="flex items-center gap-1 px-3 py-1.5 bg-[#061d59] hover:bg-[#078cf0] text-white text-xs font-semibold rounded-lg transition">
                  {Icon.plus} New Account
                </Link>
                <span className={`text-gray-400 transition-transform duration-200 ${showAccounts ? 'rotate-180' : ''}`}>
                  {Icon.chevronDown}
                </span>
              </div>
            </button>

            <div className={`transition-all duration-300 overflow-hidden ${showAccounts ? 'max-h-[800px] opacity-100' : 'max-h-0 opacity-0'}`}>
              {studentAccounts.length === 0 ? (
                <div className="px-5 py-10 text-center text-sm text-gray-400 border-t border-gray-100">
                  No student accounts created yet.
                </div>
              ) : (
                <div className="overflow-x-auto border-t border-gray-100">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="bg-gray-50 text-xs font-semibold text-gray-500 uppercase tracking-wide border-b border-gray-100">
                        <th className="px-5 py-2.5 text-left">Student</th>
                        <th className="px-4 py-2.5 text-left">Username</th>
                        <th className="px-4 py-2.5 text-left">Email</th>
                        <th className="px-4 py-2.5 text-left">Password</th>
                        <th className="px-4 py-2.5 text-left">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-50">
                      {studentAccounts.map(account => (
                        <tr key={account.id} className="hover:bg-gray-50 transition">
                          <td className="px-5 py-3">
                            <p className="font-medium text-gray-800 text-sm">{account.student_name || 'Student'}</p>
                            <p className="text-xs text-gray-400 font-mono mt-0.5">{account.student_code || account.student_id}</p>
                          </td>
                          <td className="px-4 py-3 text-gray-700">{account.username}</td>
                          <td className="px-4 py-3 text-gray-500 text-xs">{account.email}</td>
                          <td className="px-4 py-3">
                            <code className="px-2 py-0.5 bg-blue-50 border border-blue-100 rounded text-xs font-mono text-[#061d59]">
                              {account.password}
                            </code>
                          </td>
                          <td className="px-4 py-3">
                            <Badge status={account.status || 'Active'} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          {/* Recent Students — collapsible */}
          <div className="admin-panel bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
            <button type="button" onClick={() => setShowStudents(o => !o)}
              className="w-full flex items-center justify-between px-5 py-4 hover:bg-gray-50 transition text-left">
              <div className="flex items-center gap-3">
                <span className="w-7 h-7 rounded-lg bg-indigo-50 text-indigo-500 flex items-center justify-center shrink-0">
                  {Icon.users}
                </span>
                <div>
                  <p className="text-sm font-semibold text-gray-800">Recent Students</p>
                  <p className="text-xs text-gray-400 mt-0.5">
                    {recentStudents.length} shown
                    {studentsWithoutAccounts > 0 && (
                      <span className="ml-2 text-yellow-600 font-medium">&bull; {studentsWithoutAccounts} need accounts</span>
                    )}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <Link to="/students" onClick={e => e.stopPropagation()}
                  className="text-xs text-[#078CF0] hover:underline font-medium whitespace-nowrap">
                  View all
                </Link>
                <span className={`text-gray-400 transition-transform duration-200 ${showStudents ? 'rotate-180' : ''}`}>
                  {Icon.chevronDown}
                </span>
              </div>
            </button>

            <div className={`transition-all duration-300 overflow-hidden ${showStudents ? 'max-h-[1000px] opacity-100' : 'max-h-0 opacity-0'}`}>
              {recentStudents.length === 0 ? (
                <div className="px-5 py-10 text-center text-sm text-gray-400 border-t border-gray-100">
                  No students registered yet.
                </div>
              ) : (
                <div className="overflow-x-auto border-t border-gray-100">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="bg-gray-50 text-xs font-semibold text-gray-500 uppercase tracking-wide border-b border-gray-100">
                        <th className="px-5 py-2.5 text-left">LIN Code</th>
                        <th className="px-4 py-2.5 text-left">Name</th>
                        <th className="px-4 py-2.5 text-left">Standard</th>
                        <th className="px-4 py-2.5 text-left hidden md:table-cell">Parent</th>
                        <th className="px-4 py-2.5 text-left hidden md:table-cell">Balance</th>
                        <th className="px-4 py-2.5 text-left">Status</th>
                        <th className="px-4 py-2.5 text-left">Account</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-50">
                      {recentStudents.map((student, i) => (
                        <tr key={i} className="hover:bg-gray-50 transition">
                          <td className="px-5 py-3">
                            <span className="font-mono text-xs bg-[#f0f6ff] border border-[#c8d8f0] text-[#075ccb] px-2 py-0.5 rounded-lg font-black">
                              {student.lin_code || student.student_code || student.id}
                            </span>
                          </td>
                          <td className="px-4 py-3 font-bold text-[#071e55]">
                            {student.first_name} {student.last_name}
                          </td>
                          <td className="px-4 py-3 text-slate-500 text-xs font-semibold">Std {student.current_standard}</td>
                          <td className="px-4 py-3 text-slate-500 text-xs hidden md:table-cell">{student.parent_name || '—'}</td>
                          <td className="px-4 py-3 text-xs font-semibold hidden md:table-cell">
                            {(() => {
                              const totalFees = Number(student.total_fees) || 0;
                              const amountPaid = Number(student.amount_paid) || 0;
                              const balance = totalFees > 0
                                ? Math.max(totalFees - amountPaid, 0)
                                : Math.max(Number(student.outstanding_balance) || 0, 0);
                              return balance > 0
                                ? <span className="text-red-500 font-black">MK {balance.toLocaleString()}</span>
                                : <span className="text-emerald-600 font-black">Paid</span>;
                            })()}
                          </td>
                          <td className="px-4 py-3">
                            <Badge status={student.enrollment_status || 'Active'} />
                          </td>
                          <td className="px-4 py-3">
                            {student.user_id
                              ? <span className="text-xs text-emerald-600 font-black">Active</span>
                              : <Link to="/admin/create-student"
                                  className="text-xs text-amber-600 hover:text-amber-800 font-black transition">
                                  Create
                                </Link>}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

        </div>
      </main>
    </div>
  );
};

export default AdminDashboard;
