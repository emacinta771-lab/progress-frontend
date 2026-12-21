import { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const NAV_ITEMS = [
  { title: 'Dashboard',    path: '/teacher-dashboard' },
  { title: 'Students',     path: '/my-students' },
  { title: 'Attendance',   path: '/attendance' },
  { title: 'Grades',       path: '/grades' },
  { title: 'Add Student',  path: '/add-student' },
  { title: 'My Class',     path: '/my-class' },
  { title: 'Question Bank',path: '/question-bank' },
  { title: 'Create Exam',  path: '/create-exam' },
];

const TeacherNav = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navLink = (item, variant) => {
    const active = pathname === item.path;

    if (variant === 'desktop') return (
      <Link key={item.path + variant} to={item.path}
        className={`shrink-0 flex items-center px-4 py-1.5 rounded-lg text-xs font-black whitespace-nowrap transition-all
          ${active
            ? 'bg-white text-[#071e55] shadow-sm'
            : 'text-white/75 hover:bg-white/15 hover:text-white border border-transparent hover:border-white/20'
          }`}>
        {item.title}
      </Link>
    );

    if (variant === 'mobile-expanded') return (
      <Link key={item.path + variant} to={item.path}
        onClick={() => setMobileMenuOpen(false)}
        className={`flex items-center justify-center px-3 py-2 rounded-xl text-xs font-black text-center transition-all
          ${active
            ? 'bg-white text-[#071e55] shadow-sm'
            : 'text-white/85 border border-white/20 hover:bg-white/15'
          }`}>
        {item.title}
      </Link>
    );

    return (
      <Link key={item.path + variant} to={item.path}
        className={`shrink-0 px-3 py-1.5 rounded-lg text-[11px] font-bold whitespace-nowrap
          ${active ? 'bg-white text-[#071e55]' : 'text-white/80 bg-white/5 border border-white/15'}`}>
        {item.title}
      </Link>
    );
  };

  return (
    <>
      {/* Top header */}
      <div className="bg-gradient-to-r from-[#071e55] to-[#075ccb] text-white px-4 sm:px-6 py-3.5 shadow-lg">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[9px] font-black uppercase tracking-widest text-blue-200">Progress Primary School</p>
            <h1 className="text-sm sm:text-base font-black tracking-tight truncate leading-tight mt-0.5">
              Teacher Portal
            </h1>
          </div>
          <div className="flex items-center gap-2">
            <button type="button"
              onClick={() => setMobileMenuOpen(o => !o)}
              className="sm:hidden shrink-0 flex items-center justify-center w-9 h-9 rounded-xl border border-white/25 bg-white/10"
              aria-label="Toggle navigation" aria-expanded={mobileMenuOpen}>
              {mobileMenuOpen
                ? <span className="text-lg leading-none">×</span>
                : <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
                  </svg>}
            </button>
            <button onClick={() => { logout(); navigate('/login'); }}
              className="shrink-0 flex items-center gap-1.5 text-xs font-black bg-white/10 hover:bg-white/20 border border-white/20 text-white px-3 py-1.5 rounded-xl transition">
              Logout
            </button>
          </div>
        </div>
      </div>

      {/* Nav bar */}
      <nav className="bg-[#075ccb] sticky top-0 z-50 shadow-md border-b border-[#0648a8]">
        <div className="max-w-7xl mx-auto px-3 sm:px-6">
          <div className="hidden sm:flex items-center gap-1 h-12 overflow-x-auto scrollbar-none">
            {NAV_ITEMS.map(item => navLink(item, 'desktop'))}
          </div>

          {mobileMenuOpen && (
            <div className="sm:hidden py-3 grid grid-cols-2 gap-2">
              {NAV_ITEMS.map(item => navLink(item, 'mobile-expanded'))}
            </div>
          )}

          {!mobileMenuOpen && (
            <div className="sm:hidden h-11 flex items-center overflow-x-auto gap-1 scrollbar-none">
              {NAV_ITEMS.map(item => navLink(item, 'mobile-collapsed'))}
            </div>
          )}
          <div className="sm:hidden pb-2 text-[10px] text-white/60 font-semibold">
            {user?.first_name ? `${user.first_name} · Academic Year 2026` : 'Teacher account'}
          </div>
        </div>
      </nav>
    </>
  );
};

export default TeacherNav;
