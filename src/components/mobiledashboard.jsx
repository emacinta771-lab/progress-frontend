import { useEffect, useMemo, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { attendanceAPI, studentAPI } from '../services/api';

const SvgIcon = ({ children, size = 18, className = '' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    width={size}
    height={size}
    className={className}
    aria-hidden="true"
  >
    {children}
  </svg>
);

const Users = (props) => (
  <SvgIcon {...props}>
    <path d="M16 19v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
    <circle cx="10" cy="7" r="4" />
    <path d="M22 19v-2a4 4 0 0 0-3-3.87" />
    <path d="M16 3.13a4 4 0 0 1 0 7.75" />
  </SvgIcon>
);

const UserCheck = (props) => (
  <SvgIcon {...props}>
    <path d="M16 21v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2" />
    <circle cx="9.5" cy="7" r="4" />
    <path d="M16 11l2 2 4-4" />
  </SvgIcon>
);

const UserX = (props) => (
  <SvgIcon {...props}>
    <path d="M16 21v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2" />
    <circle cx="9.5" cy="7" r="4" />
    <path d="M17 8l5 5" />
    <path d="M22 8l-5 5" />
  </SvgIcon>
);

const GraduationCap = (props) => (
  <SvgIcon {...props}>
    <path d="M12 3l9 4-9 4-9-4 9-4Z" />
    <path d="M3 10l9 4 9-4" />
    <path d="M7 12v4a3 3 0 0 0 3 3h4a3 3 0 0 0 3-3v-4" />
  </SvgIcon>
);

const DollarSign = (props) => (
  <SvgIcon {...props}>
    <path d="M12 1v22" />
    <path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
  </SvgIcon>
);

const AlertCircle = (props) => (
  <SvgIcon {...props}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 8v5" />
    <path d="M12 16h.01" />
  </SvgIcon>
);

const CreditCard = (props) => (
  <SvgIcon {...props}>
    <rect x="1.5" y="5" width="21" height="14" rx="2" />
    <path d="M1.5 10.5h21" />
  </SvgIcon>
);

const FileText = (props) => (
  <SvgIcon {...props}>
    <path d="M14 2H7a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7z" />
    <path d="M14 2v5h5" />
    <path d="M9 12h6" />
    <path d="M9 16h6" />
  </SvgIcon>
);

const PlusCircle = (props) => (
  <SvgIcon {...props}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 8v8" />
    <path d="M8 12h8" />
  </SvgIcon>
);

const BarChart3 = (props) => (
  <SvgIcon {...props}>
    <path d="M3 20V8" />
    <path d="M9 20V4" />
    <path d="M15 20v-8" />
    <path d="M21 20V12" />
  </SvgIcon>
);

const Receipt = (props) => (
  <SvgIcon {...props}>
    <path d="M6 2h12a2 2 0 0 1 2 2v18l-4-2-4 2-4-2-4 2V4a2 2 0 0 1 2-2Z" />
    <path d="M8 8h8" />
    <path d="M8 12h8" />
  </SvgIcon>
);

const BookOpen = (props) => (
  <SvgIcon {...props}>
    <path d="M2 5.5A2.5 2.5 0 0 1 4.5 3H20v16H4.5A2.5 2.5 0 0 0 2 21.5Z" />
    <path d="M2 5.5v16" />
    <path d="M20 19V3" />
  </SvgIcon>
);

// Custom hook for phone detection with SSR support
const useIsPhone = () => {
  const getMatch = () => {
    if (typeof window === 'undefined') return false;
    if (window.matchMedia) return window.matchMedia('(max-width: 768px)').matches;
    return window.innerWidth <= 768;
  };

  const [isPhone, setIsPhone] = useState(getMatch);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;

    const updateMatch = () => setIsPhone(getMatch());

    if (window.matchMedia) {
      const mediaQuery = window.matchMedia('(max-width: 768px)');

      if (mediaQuery.addEventListener) {
        mediaQuery.addEventListener('change', updateMatch);
        return () => mediaQuery.removeEventListener('change', updateMatch);
      }

      mediaQuery.addListener(updateMatch);
      return () => mediaQuery.removeListener(updateMatch);
    }

    window.addEventListener('resize', updateMatch);
    return () => window.removeEventListener('resize', updateMatch);
  }, []);

  return isPhone;
};

// Enhanced Stat Card with gradient border and icon
const StatCard = ({ title, value, icon: Icon, color = 'blue', loading = false }) => {
  const colorClasses = {
    blue: 'from-blue-500 to-blue-600',
    green: 'from-green-500 to-green-600',
    red: 'from-red-500 to-red-600',
    purple: 'from-purple-500 to-purple-600',
    yellow: 'from-yellow-500 to-yellow-600',
    teal: 'from-teal-500 to-teal-600',
  };

  const lightColors = {
    blue: 'bg-blue-50 text-blue-600',
    green: 'bg-green-50 text-green-600',
    red: 'bg-red-50 text-red-600',
    purple: 'bg-purple-50 text-purple-600',
    yellow: 'bg-yellow-50 text-yellow-600',
    teal: 'bg-teal-50 text-teal-600',
  };

  return (
    <div className="bg-white rounded-xl border border-gray-100 p-3 shadow-sm hover:shadow-md transition-shadow duration-200 relative overflow-hidden">
      <div className={`absolute top-0 left-0 h-0.5 w-full bg-gradient-to-r ${colorClasses[color]}`} />
      
      <div className="flex items-start justify-between">
        <div>
          <p className="text-[10px] uppercase tracking-wide text-gray-500 font-medium">
            {title}
          </p>
          <p className="text-lg font-bold text-gray-900 mt-0.5">
            {loading ? (
              <span className="inline-block w-14 h-5 bg-gray-200 rounded animate-pulse" />
            ) : (
              value
            )}
          </p>
        </div>
        {Icon && (
          <div className={`p-1.5 rounded-lg ${lightColors[color]}`}>
            <Icon size={15} />
          </div>
        )}
      </div>
    </div>
  );
};

// Modern Mobile Header with gradient and avatar
const MobileHeader = ({ title, name, fallbackName }) => (
  <div className="sticky top-0 z-20 bg-gradient-to-r from-[#003C43] to-[#135D66] text-white px-5 py-5 shadow-lg">
    <div className="flex items-center justify-between">
      <div>
        <h1 className="text-lg font-bold tracking-tight">{title}</h1>
        <p className="text-xs text-white/80 mt-0.5 font-light">
          Welcome back, {name || fallbackName} 👋
        </p>
      </div>
      <div className="h-10 w-10 rounded-full bg-white/20 backdrop-blur-sm flex items-center justify-center text-white font-semibold text-sm">
        {(name || fallbackName).charAt(0).toUpperCase()}
      </div>
    </div>
  </div>
);

// Quick Actions with icons and better spacing
const QuickActionsCard = ({ actions }) => {
  const iconMap = {
    'Students': Users,
    'Attendance': UserCheck,
    'Grades': GraduationCap,
    'Add Student': PlusCircle,
    'Payments': DollarSign,
    'Receipts': Receipt,
    'Reports': BarChart3,
  };

  return (
    <div className="bg-white rounded-2xl border border-gray-100 p-4 shadow-sm">
      <div className="flex items-center gap-2 mb-3">
        <div className="h-1 w-1 rounded-full bg-[#135D66]" />
        <p className="text-xs font-semibold text-gray-700 uppercase tracking-wider">
          Quick Actions
        </p>
      </div>
      
      <div className="grid grid-cols-2 gap-3">
        {actions.map((action) => {
          const Icon = iconMap[action.label] || FileText;
          return (
            <Link
              key={action.path}
              to={action.path}
              className="group bg-gradient-to-br from-[#135D66] to-[#0e4a52] hover:from-[#0e4a52] hover:to-[#0a3a40] text-white rounded-xl px-4 py-5 text-center transition-all duration-200 transform hover:scale-[1.02] active:scale-[0.98] shadow-md hover:shadow-lg min-h-[96px] flex items-center justify-center"
            >
              <div className="flex flex-col items-center gap-1.5">
                <Icon size={22} className="text-white/90 group-hover:text-white" />
                <span className="text-[13px] font-semibold tracking-wide">
                  {action.label}
                </span>
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
};

// Enhanced Mobile Shell with bottom navigation hint
const MobileShell = ({ bgClass, title, name, fallbackName, children }) => (
  <div className={`min-h-screen ${bgClass} text-gray-900 pb-28 relative`}>
    <MobileHeader title={title} name={name} fallbackName={fallbackName} />
    <div className="px-4 py-5 space-y-5 max-w-md mx-auto">
      {children}
    </div>
    {/* Subtle bottom indicator */}
    <div className="fixed bottom-0 left-0 right-0 flex justify-center pb-3 pointer-events-none">
      <div className="h-1 w-12 bg-gray-300/50 rounded-full" />
    </div>
  </div>
);

// Teacher Mobile View with improved layout
const TeacherMobileView = () => {
  const { user } = useAuth();
  const [stats, setStats] = useState({ total: 0, present: 0, absent: 0 });
  const [loading, setLoading] = useState(true);

  const quickActions = [
    { label: 'Students', path: '/my-students' },
    { label: 'Attendance', path: '/attendance' },
    { label: 'Grades', path: '/grades' },
    { label: 'Add Student', path: '/add-student' },
  ];

  useEffect(() => {
    const loadData = async () => {
      try {
        const [studentRes, attendanceRes] = await Promise.all([
          studentAPI.getStats(),
          attendanceAPI.getToday(),
        ]);

        const attendance = attendanceRes.data?.attendance || [];
        const present = attendance.filter((item) => ['Present', 'Late'].includes(item.status)).length;
        const absent = attendance.filter((item) => item.status === 'Absent').length;

        setStats({
          total: studentRes.data?.stats?.total_students || 0,
          present,
          absent,
        });
      } catch {
        setStats({ total: 0, present: 0, absent: 0 });
      } finally {
        setLoading(false);
      }
    };

    loadData();
  }, []);

  return (
    <MobileShell
      bgClass="bg-gradient-to-b from-[#f5fbfb] to-white"
      title="📚 Teacher Dashboard"
      name={user?.first_name}
      fallbackName="Teacher"
    >
      <div className="grid grid-cols-2 gap-2">
        <StatCard 
          title="Total Students" 
          value={stats.total} 
          icon={Users}
          color="blue"
          loading={loading}
        />
        <StatCard 
          title="Present Today" 
          value={stats.present} 
          icon={UserCheck}
          color="green"
          loading={loading}
        />
        <StatCard 
          title="Absent Today" 
          value={stats.absent} 
          icon={UserX}
          color="red"
          loading={loading}
        />
        <StatCard 
          title="My Class" 
          value="Active" 
          icon={BookOpen}
          color="purple"
          loading={false}
        />
      </div>
      <QuickActionsCard actions={quickActions} />
    </MobileShell>
  );
};

// Accountant Mobile View with financial stats
const AccountantMobileView = () => {
  const { user } = useAuth();
  const [stats, setStats] = useState({ revenue: 0, outstanding: 0, holds: 0, students: 0 });
  const [loading, setLoading] = useState(true);

  const quickActions = [
    { label: 'Payments', path: '/payments' },
    { label: 'Receipts', path: '/receipt-repository' },
    { label: 'Students', path: '/students' },
    { label: 'Reports', path: '/reports' },
  ];

  useEffect(() => {
    const loadData = async () => {
      try {
        const response = await studentAPI.getStats();
        const data = response.data?.stats || {};

        setStats({
          revenue: data.total_amount_paid || 0,
          outstanding: data.total_outstanding_balance || 0,
          holds: data.financial_holds || 0,
          students: data.total_students || 0,
        });
      } catch {
        setStats({ revenue: 0, outstanding: 0, holds: 0, students: 0 });
      } finally {
        setLoading(false);
      }
    };

    loadData();
  }, []);

  const formatCurrency = (value) => {
    return value > 0 ? `MK ${value.toLocaleString()}` : 'MK 0';
  };

  return (
    <MobileShell
      bgClass="bg-gradient-to-b from-[#f7fbff] to-white"
      title="💰 Accountant Dashboard"
      name={user?.first_name}
      fallbackName="Accountant"
    >
      <div className="grid grid-cols-2 gap-2">
        <StatCard 
          title="Revenue" 
          value={formatCurrency(stats.revenue)} 
          icon={DollarSign}
          color="green"
          loading={loading}
        />
        <StatCard 
          title="Outstanding" 
          value={formatCurrency(stats.outstanding)} 
          icon={AlertCircle}
          color="yellow"
          loading={loading}
        />
        <StatCard 
          title="Financial Holds" 
          value={stats.holds} 
          icon={CreditCard}
          color="red"
          loading={loading}
        />
        <StatCard 
          title="Total Students" 
          value={stats.students} 
          icon={Users}
          color="blue"
          loading={loading}
        />
      </div>
      <QuickActionsCard actions={quickActions} />
    </MobileShell>
  );
};

// Main Mobile Dashboard component
const MobileDashboard = ({ role, desktopComponent }) => {
  const { user } = useAuth();
  const isPhone = useIsPhone();

  const currentRole = useMemo(() => role || user?.role, [role, user?.role]);

  const forceMobile = useMemo(() => {
    if (typeof window === 'undefined') return false;

    const params = new URLSearchParams(window.location.search);
    const urlOverride = params.get('mobile');

    if (urlOverride === '1') return true;
    if (urlOverride === '0') return false;

    try {
      const savedOverride = window.localStorage.getItem('mobile-dashboard-force');
      return savedOverride === '1';
    } catch {
      return false;
    }
  }, [typeof window !== 'undefined' ? window.location.search : '']);

  const shouldRenderMobile = isPhone || forceMobile;

  // If not on phone, render desktop version unless a dev override is enabled
  if (!shouldRenderMobile) {
    return desktopComponent;
  }

  // Render mobile views based on role
  if (currentRole === 'teacher') {
    return <TeacherMobileView />;
  }

  if (currentRole === 'accountant') {
    return <AccountantMobileView />;
  }

  // Fallback: redirect to dashboard
  return <Navigate to="/dashboard" replace />;
};

export default MobileDashboard;