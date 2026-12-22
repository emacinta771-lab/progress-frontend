import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import { attendanceAPI, studentAPI, teacherAPI } from '../services/api';
import {
  UserPlusIcon,
  AcademicCapIcon,
  ClipboardDocumentCheckIcon,
  BookOpenIcon,
} from '@heroicons/react/24/outline';
import { Link, useNavigate } from 'react-router-dom';
import '../utils/TeacherDashboard.css';

// ── helpers ──────────────────────────────────────────────────────────────────
const initials = (s) => {
  if (!s) return '?';
  const p = s.trim().split(' ');
  return p.length >= 2 ? (p[0][0] + p[p.length - 1][0]).toUpperCase() : p[0][0].toUpperCase();
};
const avatarColor = (name = '') => {
  const palette = ['bg-blue-500','bg-indigo-500','bg-violet-500','bg-sky-500','bg-rose-500','bg-amber-500','bg-emerald-500','bg-orange-500'];
  let h = 0;
  for (let i = 0; i < name.length; i++) h = name.charCodeAt(i) + ((h << 5) - h);
  return palette[Math.abs(h) % palette.length];
};
const statusStyle = (s) => {
  switch (s) {
    case 'Active':      return 'bg-green-50 text-green-700 border-green-200';
    case 'Graduated':   return 'bg-blue-50 text-blue-700 border-blue-200';
    case 'Transferred': return 'bg-yellow-50 text-yellow-700 border-yellow-200';
    default:            return 'bg-red-50 text-red-700 border-red-200';
  }
};
const fmt = (d) => {
  if (!d) return 'N/A';
  return new Date(d).toLocaleDateString('en-GB', { year: 'numeric', month: 'short', day: 'numeric' });
};
const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (character) => ({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
}[character]));
// ── Field component ───────────────────────────────────────────────────────────
const Field = ({ label, value, highlight }) => (
  <div className="bg-gray-50 rounded-lg p-3">
    <p className="text-[10px] text-gray-400 uppercase tracking-wider mb-0.5">{label}</p>
    <p className={`text-sm font-medium ${highlight ? 'text-red-600' : 'text-gray-800'}`}>{value || 'N/A'}</p>
  </div>
);

// ── Main component ────────────────────────────────────────────────────────────
const TeacherDashboard = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const [teacherSnapshot, setTeacherSnapshot] = useState({
    classCount: null,
    presentToday: null,
    absentToday: null,
  });
  const [loading, setLoading]               = useState(true);
  const [allStudents, setAllStudents]       = useState([]);
  const [search, setSearch]                 = useState('');
  const [selectedStudent, setSelectedStudent] = useState(null);
  const [showInfo, setShowInfo]             = useState(false);
  const [showEdit, setShowEdit]             = useState(false);
  const [editData, setEditData]             = useState({});
  const [saving, setSaving]                 = useState(false);
  const [toast, setToast]                   = useState(null);
  const [editError, setEditError]           = useState('');
  const [listOpen, setListOpen]             = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const showToast = (type, msg) => {
    setToast({ type, msg });
    setTimeout(() => setToast(null), 3500);
  };

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [studentsResult, classResult, attendanceResult] = await Promise.allSettled([
        studentAPI.getAll(),
        user?.id ? teacherAPI.getStudents(user.id) : Promise.resolve({ data: { students: [], class_assignment: null } }),
        attendanceAPI.getToday(),
      ]);

      const errors = [];
      if (studentsResult.status === 'fulfilled') {
        setAllStudents(studentsResult.value.data?.students || []);
      } else {
        setAllStudents([]);
        errors.push('Student list could not be loaded.');
      }

      const classData = classResult.status === 'fulfilled' ? classResult.value.data : null;
      const teacherStudents = classData?.students || [];
      const classAssignment = classData?.class_assignment || null;
      if (classResult.status === 'rejected') {
        const status = classResult.reason?.response?.status;
        errors.push(status === 404
          ? 'Teacher class assignment was not found. Ask an administrator to link your login to your teacher profile in Teacher Management.'
          : 'Teacher class assignment could not be loaded.');
      }

      const todaysAttendance = attendanceResult.status === 'fulfilled'
        ? attendanceResult.value.data?.attendance || []
        : [];
      if (attendanceResult.status === 'rejected') {
        errors.push('Today’s attendance could not be loaded.');
      }
      const teacherStudentInternalIds = new Set(teacherStudents.map((student) => student.id));

      const teacherAttendance = todaysAttendance.filter((record) => teacherStudentInternalIds.has(record.student_id));
      const presentToday = teacherAttendance.filter((record) => ['Present', 'Late'].includes(record.status)).length;
      const absentToday = teacherAttendance.filter((record) => record.status === 'Absent').length;

      setTeacherSnapshot({
        classCount: classResult.status === 'fulfilled'
          ? (classAssignment?.class_name ? 1 : 0)
          : null,
        presentToday: classResult.status === 'fulfilled' && attendanceResult.status === 'fulfilled'
          ? presentToday
          : null,
        absentToday: classResult.status === 'fulfilled' && attendanceResult.status === 'fulfilled'
          ? absentToday
          : null,
      });
      if (errors.length) {
        showToast('error', errors.join(' '));
      }
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  useEffect(() => {
    load();
  }, [load]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return allStudents;
    return allStudents.filter(s =>
      `${s.first_name} ${s.last_name}`.toLowerCase().includes(q) ||
      (s.lin_code || s.student_code || '').toLowerCase().includes(q) ||
      (s.parent_name || '').toLowerCase().includes(q) ||
      (s.district || '').toLowerCase().includes(q)
    );
  }, [allStudents, search]);

  const openInfo = (s) => { setSelectedStudent(s); setShowInfo(true); };

  const openEdit = (s) => {
    setSelectedStudent(s);
    setEditData({
      lin_code:          s.lin_code || s.student_code || '',
      first_name:        s.first_name || '',
      last_name:         s.last_name || '',
      middle_name:       s.middle_name || '',
      date_of_birth:     s.date_of_birth ? s.date_of_birth.split('T')[0] : '',
      gender:            s.gender || 'Male',
      phone:             s.phone || '',
      village:           s.village || '',
      location:          s.location || '',
      traditional_authority: s.traditional_authority || '',
      district:          s.district || '',
      division:          s.division || '',
      religious_denomination: s.religious_denomination || '',
      orphan_status:     s.orphan_status || 'None',
      special_needs:     s.special_needs || false,
      special_needs_description: s.special_needs_description || '',
      ecd_attendance:    s.ecd_attendance || 'No',
      submission_date:   s.submission_date ? s.submission_date.split('T')[0] : '',
      parent_name:       s.parent_name || '',
      parent_phone:      s.parent_phone || '',
      parent_email:      s.parent_email || '',
      parent_occupation: s.parent_occupation || '',
      parent_relationship: s.parent_relationship || 'Father',
      parent_village:    s.parent_village || '',
      current_standard:  s.current_standard || 1,
      current_class:     s.current_class || 'A',
      academic_year:     s.academic_year || '',
      enrollment_status: s.enrollment_status || 'Active',
      emergency_contact_name:         s.emergency_contact_name || '',
      emergency_contact_phone:        s.emergency_contact_phone || '',
      emergency_contact_relationship: s.emergency_contact_relationship || '',
      notes: s.notes || '',
    });
    setEditError('');
    setShowEdit(true);
  };

  const handleEditChange = (e) => {
    const { name, value, type, checked } = e.target;
    setEditData(prev => ({ ...prev, [name]: type === 'checkbox' ? checked : value }));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!editData.lin_code?.trim()) {
      setEditError('LIN Code is required. A student cannot be saved without a LIN Code.');
      return;
    }
    setSaving(true);
    setEditError('');
    try {
      await studentAPI.update(selectedStudent.student_id, {
        ...editData,
        student_code:     editData.lin_code.trim(),
        current_standard: parseInt(editData.current_standard),
        // Never overwrite fees from the edit modal — accountant manages these
      });
      showToast('success', 'Student updated successfully.');
      setShowEdit(false);
      await load();
    } catch (err) {
      setEditError(err.response?.data?.error || 'Failed to update student.');
    } finally { setSaving(false); }
  };
  // ── Blank admission slip ────────────────────────────────────────────────────
  const downloadAdmissionSlip = () => {
    const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8"/>
  <title>Student Admission Form</title>
  <style>
    @page { size: A4; margin: 14mm 15mm; }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: Arial, sans-serif; font-size: 11px; color: #111; background: #fff; }
    .header { background: linear-gradient(135deg, #071e55 0%, #075ccb 100%); color: #fff; padding: 14px 18px 12px; margin-bottom: 14px; border-radius: 6px; display: flex; align-items: center; gap: 14px; }
    .header-text h1 { font-size: 17px; font-weight: 900; letter-spacing: 0.04em; color: #fff; }
    .header-text p { font-size: 9px; color: #b8d4f8; letter-spacing: 0.1em; text-transform: uppercase; margin-top: 2px; }
    .header-badge { font-size: 9px; color: #b8d4f8; margin-left: auto; text-align: right; line-height: 1.6; }
    .section-title { font-size: 9px; font-weight: 900; color: #fff; background: #071e55; padding: 4px 10px; margin: 12px 0 5px; text-transform: uppercase; letter-spacing: 0.1em; border-radius: 3px; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 2px; }
    td { border: 1px solid #c8d8ee; padding: 5px 7px 4px; vertical-align: bottom; background: #f8fbff; }
    td:first-child { background: #f0f6ff; }
    .label { font-size: 8px; color: #4a6080; display: block; margin-bottom: 9px; font-weight: 700; letter-spacing: 0.04em; text-transform: uppercase; }
    .line { border-bottom: 1.5px solid #075ccb; width: 100%; display: block; margin-top: 1px; }
    .half { width: 50%; }
    .third { width: 33.3%; }
    .signature-row { display: flex; justify-content: space-between; margin-top: 18px; gap: 16px; }
    .sig { flex: 1; border-top: 2px solid #075ccb; padding-top: 5px; font-size: 9px; color: #4a6080; text-align: center; font-weight: 700; letter-spacing: 0.05em; }
    .footer { margin-top: 14px; font-size: 8px; color: #888; text-align: center; border-top: 1px solid #c8d8ee; padding-top: 6px; }
  </style>
</head>
<body>
  <div class="header">
    <div class="header-text">
      <h1>Progress Primary School</h1>
      <p>Student Admission Form &middot; Official Learner Registration</p>
    </div>
    <div class="header-badge">Academic Year: ___________<br/>Form Ref: ______________</div>
  </div>

  <div class="section-title">Identification</div>
  <table><tr>
    <td class="half"><span class="label">LIN Code (Learner ID Number)</span><span class="line"></span></td>
    <td class="half"><span class="label">Date of Submission</span><span class="line"></span></td>
  </tr></table>

  <div class="section-title">Personal Details</div>
  <table><tr>
    <td class="third"><span class="label">Surname</span><span class="line"></span></td>
    <td class="third"><span class="label">First Name</span><span class="line"></span></td>
    <td class="third"><span class="label">Middle Name</span><span class="line"></span></td>
  </tr><tr>
    <td class="third"><span class="label">Date of Birth (DD/MM/YYYY)</span><span class="line"></span></td>
    <td class="third"><span class="label">Age</span><span class="line"></span></td>
    <td class="third"><span class="label">Sex &nbsp; [ ] Male &nbsp; [ ] Female</span><span class="line"></span></td>
  </tr></table>

  <div class="section-title">Location</div>
  <table><tr>
    <td class="half"><span class="label">Village / Location</span><span class="line"></span></td>
    <td class="half"><span class="label">District of Origin</span><span class="line"></span></td>
  </tr><tr>
    <td class="half"><span class="label">Division</span><span class="line"></span></td>
    <td class="half"><span class="label">Traditional Authority</span><span class="line"></span></td>
  </tr></table>

  <div class="section-title">Background and ECD</div>
  <table><tr>
    <td class="half"><span class="label">Religious Denomination</span><span class="line"></span></td>
    <td class="half"><span class="label">Orphan Status &nbsp; [ ] None &nbsp; [ ] Single &nbsp; [ ] Double</span><span class="line"></span></td>
  </tr><tr>
    <td class="half"><span class="label">Special Needs &nbsp; [ ] Yes &nbsp; [ ] No &nbsp;&nbsp; If yes, describe:</span><span class="line"></span></td>
    <td class="half"><span class="label">ECD Attendance &nbsp; [ ] Yes &nbsp; [ ] No</span><span class="line"></span></td>
  </tr></table>

  <div class="section-title">Academic Information</div>
  <table><tr>
    <td class="third"><span class="label">Standard</span><span class="line"></span></td>
    <td class="third"><span class="label">Class</span><span class="line"></span></td>
    <td class="third"><span class="label">Academic Year</span><span class="line"></span></td>
  </tr></table>

  <div class="section-title">Parent / Guardian</div>
  <table><tr>
    <td class="third"><span class="label">Full Name</span><span class="line"></span></td>
    <td class="third"><span class="label">Phone Number</span><span class="line"></span></td>
    <td class="third"><span class="label">Relationship</span><span class="line"></span></td>
  </tr><tr>
    <td class="half"><span class="label">Email (optional)</span><span class="line"></span></td>
    <td class="half"><span class="label">Occupation</span><span class="line"></span></td>
  </tr></table>

  <div class="section-title">Emergency Contact</div>
  <table><tr>
    <td class="third"><span class="label">Full Name</span><span class="line"></span></td>
    <td class="third"><span class="label">Phone Number</span><span class="line"></span></td>
    <td class="third"><span class="label">Relationship to Student</span><span class="line"></span></td>
  </tr></table>

  <div class="signature-row">
    <div class="sig">Teacher's Signature</div>
    <div class="sig">Date</div>
    <div class="sig">Head Teacher / Stamp</div>
  </div>
  <p class="footer">This is an official admission document of Progress Primary School. Please complete clearly using block letters.</p>
</body>
</html>`;
    const win = window.open('', '_blank', 'width=900,height=700');
    if (!win) { alert('Allow pop-ups to download the slip.'); return; }
    win.document.write(html);
    win.document.close();
    win.focus();
    setTimeout(() => win.print(), 400);
  };
  if (loading) return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-gradient-to-b from-[#06285b] to-[#071E55]">
      <img src="/image.png" alt="Progress Primary School" className="w-16 h-16 object-contain mb-5 opacity-90"
        onError={(e) => { e.currentTarget.style.display = 'none'; }} />
      <p className="text-white text-sm font-black tracking-widest uppercase mb-4">Progress Primary School</p>
      <div className="w-48 h-1 bg-white/10 rounded-full overflow-hidden">
        <div className="h-full bg-[#075ccb] rounded-full animate-pulse" style={{ width: '60%' }} />
      </div>
      <p className="text-blue-200 text-[11px] font-semibold mt-3">Loading dashboard…</p>
    </div>
  );

  return (
    <div className={`teacher-dashboard ${mobileMenuOpen ? 'mobile-menu-open' : ''}`}>

      {/* Toast */}
      {toast && (
        <div className={`fixed top-4 left-1/2 -translate-x-1/2 sm:left-auto sm:right-4 sm:translate-x-0 w-[calc(100%-2rem)] sm:w-auto z-[100] px-4 py-3 rounded-xl shadow-lg text-sm font-medium flex items-center gap-2
          ${toast.type === 'success' ? 'bg-green-600 text-white' : 'bg-red-600 text-white'}`}>
          <span>{toast.type === 'success' ? '✓' : '✕'}</span>{toast.msg}
        </div>
      )}

      <div className="teacher-shell">
        <aside className="teacher-sidebar">
          <div className="teacher-school-brand">
            <img src="/image.png" alt="Progress Primary School crest" className="teacher-school-crest"
              onError={(event) => { event.currentTarget.style.display = 'none'; }} />
          </div>
          <div className="teacher-sidebar-role">Teacher</div>
          <nav className="teacher-sidebar-nav" aria-label="Teacher navigation">
            {[
              ['Dashboard','/teacher-dashboard','▦',true],['My Students','/my-students','♟'],['Add Student','/add-student','＋'],
              ['Attendance','/attendance','✓'],['My Class','/my-class','▤'],['Question Bank','/question-bank','☷'],
              ['Create Examination','/create-exam','▧'],['Assignments','/assignments','✎'],['Learner Grades','/grades','▥'],
            ].map(([label,path,icon,active]) => (
              <Link key={path} to={path} onClick={() => setMobileMenuOpen(false)}
                className={`teacher-sidebar-link ${active ? 'active' : ''}`}>
                <span className="teacher-sidebar-icon">{icon}</span><span>{label}</span>
              </Link>
            ))}
          </nav>
          <div className="teacher-sidebar-footer">
            <span className="teacher-sidebar-footer-line" />
            <span>Scholarship · Excellence · Discipline</span>
            <button onClick={downloadAdmissionSlip}><span>⇩</span> Admission Slip</button>
            <button onClick={() => { logout(); navigate('/login'); }}><span>↪</span> Logout</button>
          </div>
        </aside>
        <button type="button" className="teacher-menu-backdrop" aria-label="Close navigation menu"
          onClick={() => setMobileMenuOpen(false)} />

        <main className="teacher-main">
          <header className="teacher-topbar">
            <button type="button" className="teacher-menu-toggle" aria-label="Open navigation menu"
              aria-expanded={mobileMenuOpen} onClick={() => setMobileMenuOpen(true)}>☰</button>
            <img src="/image.png" alt="Progress Primary School crest" className="teacher-topbar-crest"
              onError={(event) => { event.currentTarget.style.display = 'none'; }} />
            <div className="teacher-topbar-school">
              <span className="teacher-desktop-school-name">Progress Primary School</span>
              <span className="teacher-mobile-school-name"><strong>PROGRESS</strong><span>Primary School</span></span>
            </div>
            <div className="teacher-topbar-user">
              <span className="teacher-user-avatar">{initials(`${user?.first_name || 'T'} ${user?.last_name || ''}`)}</span>
              <span>Welcome back, {user?.first_name || 'Teacher'}!</span>
            </div>
            <div className="teacher-academic-year">▣ <span>Academic Year: 2026</span></div>
            <button type="button" className="teacher-refresh" onClick={load} aria-label="Refresh dashboard data">↻</button>
            <button type="button" className="teacher-logout" aria-label="Log out" onClick={() => { logout(); navigate('/login'); }}>⇥ <span>Logout</span></button>
          </header>

      <div className="teacher-content">

        <section className="teacher-intro">
          <div>
            <span className="teacher-eyebrow">Teaching workspace</span>
            <h1><span className="teacher-desktop-intro-title">Teacher Dashboard</span><span className="teacher-mobile-intro-title">Good morning,<br />{user?.first_name || 'Teacher'}!</span></h1>
            <p><span className="teacher-desktop-intro-copy">Welcome back, {user?.first_name || 'Teacher'} · Academic Year 2026</span><span className="teacher-mobile-intro-copy">Teacher · Academic Year 2026</span></p>
          </div>
          <span className="teacher-live"><i /> Live</span>
        </section>

        {/* ── MOBILE OVERVIEW (hidden on desktop) ── */}
        <section className="teacher-mobile-overview">

          {/* Stats — single horizontal row of 4 */}
          <div className="grid grid-cols-4 gap-1.5">
            {[
              { label: 'Students', value: allStudents.length,           color: 'text-[#075ccb]' },
              { label: 'Present',  value: teacherSnapshot.presentToday, color: 'text-emerald-600' },
              { label: 'Absent',   value: teacherSnapshot.absentToday,  color: 'text-red-500' },
              { label: 'Classes',  value: teacherSnapshot.classCount,   color: 'text-sky-600' },
            ].map((s) => (
              <div key={s.label} className="bg-white rounded-xl border border-slate-100 px-2 py-2.5 text-center shadow-sm">
                <strong className={`block text-xl font-black leading-none ${s.color}`}>{s.value ?? '—'}</strong>
                <p className="mt-1 text-[9px] font-semibold text-slate-400 uppercase tracking-wide leading-none">{s.label}</p>
              </div>
            ))}
          </div>

          {/* Quick Actions — 2×2 grid */}
          <div className="bg-white rounded-xl border border-slate-100 shadow-sm overflow-hidden">
            <p className="px-3 pt-2.5 pb-2 text-[9px] font-black uppercase tracking-widest text-[#075ccb]">Quick Actions</p>
            <div className="grid grid-cols-2 gap-2 px-3 pb-3">
              {[
                {
                  label: 'Add Student',
                  sub: 'Register a new learner',
                  path: '/add-student',
                  Icon: UserPlusIcon,
                  iconBg: 'bg-blue-50',
                  iconColor: 'text-[#075ccb]',
                },
                {
                  label: 'Add Grades',
                  sub: 'Enter and update results',
                  path: '/grades',
                  Icon: AcademicCapIcon,
                  iconBg: 'bg-emerald-50',
                  iconColor: 'text-emerald-600',
                },
                {
                  label: 'Attendance',
                  sub: "Mark today's register",
                  path: '/attendance',
                  Icon: ClipboardDocumentCheckIcon,
                  iconBg: 'bg-sky-50',
                  iconColor: 'text-sky-600',
                },
                {
                  label: 'Question Bank',
                  sub: 'Browse and manage questions',
                  path: '/question-bank',
                  Icon: BookOpenIcon,
                  iconBg: 'bg-indigo-50',
                  iconColor: 'text-indigo-600',
                },
              ].map(({ label, sub, path, Icon, iconBg, iconColor }) => (
                <Link key={label} to={path}
                  className="flex flex-col gap-3 rounded-xl border border-slate-100 bg-slate-50 px-3 py-3 active:bg-blue-50 hover:border-[#075ccb]/30 hover:bg-[#f0f6ff] transition">
                  {/* Icon */}
                  <span className={`w-9 h-9 rounded-xl grid place-items-center ${iconBg}`}>
                    <Icon className={`w-5 h-5 ${iconColor}`} />
                  </span>
                  {/* Text */}
                  <div>
                    <p className="text-[13px] font-black text-[#071E55] leading-tight">{label}</p>
                    <p className="text-[10px] text-slate-400 leading-tight mt-0.5">{sub}</p>
                  </div>
                </Link>
              ))}
            </div>
          </div>

          {/* Attendance */}
          <div className="bg-white rounded-xl border border-slate-100 shadow-sm overflow-hidden">
            <div className="flex items-center justify-between px-3 py-2.5">
              <p className="text-[9px] font-black uppercase tracking-widest text-[#075ccb]">Attendance Today</p>
              <div className="flex gap-3">
                <span className="text-[11px] font-black text-emerald-600">{teacherSnapshot.presentToday ?? '—'} present</span>
                <span className="text-[11px] font-black text-red-500">{teacherSnapshot.absentToday ?? '—'} absent</span>
              </div>
            </div>
            <div className="px-3 pb-3">
              <Link to="/attendance"
                className="flex items-center justify-center w-full h-9 rounded-lg bg-[#075ccb] text-white text-[12px] font-black">
                Take Attendance →
              </Link>
            </div>
          </div>

        </section>

        {/* ══════════════════════════════════════════════════════════
            DESKTOP ONLY — standard stat cards
            (hidden on mobile)
        ══════════════════════════════════════════════════════════ */}
        <div className="teacher-kpi-grid teacher-desktop-kpis">
          {[
            { label: 'Total Students', value: allStudents.length, icon: '♟', tone: 'blue' },
            { label: 'Present Today', value: teacherSnapshot.presentToday, icon: '✓', tone: 'green' },
            { label: 'Absent Today', value: teacherSnapshot.absentToday, icon: '!', tone: 'red' },
            { label: 'My Classes', value: teacherSnapshot.classCount, icon: '▤', tone: 'azure' },
          ].map((card) => (
            <article key={card.label} className={`teacher-kpi-card ${card.tone}`}>
              <span className="teacher-kpi-icon">{card.icon}</span>
              <div><p>{card.label}</p><strong>{card.value ?? '—'}</strong></div>
            </article>
          ))}
        </div>

        {/* Teaching tools — visible on desktop; mobile has compact quick-action tiles above */}
        <section className="teacher-desktop-tools bg-white rounded-2xl border border-blue-100 shadow-sm p-5">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 mb-4">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#078CF0]">Teaching workspace</p>
              <h2 className="text-base font-extrabold text-[#071E55] mt-1">Plan, assess and support learning</h2>
              <p className="text-xs text-gray-500 mt-1">Quick access to the tools you use most.</p>
            </div>
            <Link to="/question-bank" className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#0B2A66] hover:bg-[#078CF0] text-white px-4 py-2.5 text-xs font-bold transition">
              Open Question Bank <span aria-hidden="true">→</span>
            </Link>
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              { title: 'Question Bank', desc: 'Create, organise and reuse questions.', path: '/question-bank', icon: '☷', color: 'bg-blue-50 text-[#0B2A66]' },
              { title: 'Create Examination', desc: 'Build assessments from saved questions.', path: '/create-exam', icon: '▤', color: 'bg-sky-50 text-sky-700' },
              { title: 'Assignments', desc: 'Set and manage learner tasks.', path: '/assignments', icon: '✎', color: 'bg-indigo-50 text-indigo-700' },
              { title: 'Learner Grades', desc: 'Enter and review learner results.', path: '/grades', icon: '▥', color: 'bg-emerald-50 text-emerald-700' },
            ].map((item) => (
              <Link key={item.title} to={item.path} className="group flex items-start gap-3 rounded-xl border border-gray-100 p-3 hover:border-blue-200 hover:shadow-sm transition">
                <span className={`w-10 h-10 shrink-0 rounded-xl grid place-items-center text-xl font-bold ${item.color}`}>{item.icon}</span>
                <span className="min-w-0">
                  <span className="block text-xs font-bold text-gray-800 group-hover:text-[#078CF0]">{item.title}</span>
                  <span className="block text-[11px] leading-relaxed text-gray-500 mt-1">{item.desc}</span>
                </span>
              </Link>
            ))}
          </div>
        </section>


        {/* Students — collapsible */}
        <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
          {/* Clickable header — always visible */}
          <button
            type="button"
            onClick={() => setListOpen(o => !o)}
            className="w-full flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 sm:px-5 py-4 hover:bg-gray-50/60 transition text-left"
          >
            <div className="flex items-center gap-3">
              <h2 className="text-sm font-semibold text-gray-800">My Students</h2>
              <span className="text-xs bg-[#0B2A66]/10 text-[#0B2A66] border border-[#0B2A66]/20 px-2 py-0.5 rounded-full font-medium">
                {allStudents.length} total
              </span>
            </div>
            <div className="flex items-center gap-2 sm:gap-3 w-full sm:w-auto justify-between sm:justify-start">
              <Link to="/add-student"
                onClick={e => e.stopPropagation()}
                className="flex items-center gap-1 px-3 py-1.5 bg-[#0B2A66] hover:bg-[#078CF0] text-white text-xs font-semibold rounded-lg transition whitespace-nowrap">
                + Add Student
              </Link>
              <span className={`text-gray-400 transition-transform duration-300 ${listOpen ? 'rotate-180' : ''}`}>
                ▼
              </span>
            </div>
          </button>

          {/* Collapsible body */}
          <div className={`transition-all duration-300 ease-in-out overflow-hidden ${listOpen ? 'max-h-[2000px] opacity-100' : 'max-h-0 opacity-0'}`}>
            {/* Search + view-all row */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-4 sm:px-5 py-3 border-t border-gray-100 bg-gray-50/40">
              <div className="relative w-full sm:w-60">
                <input type="text" placeholder="Search students…" value={search}
                  onChange={e => setSearch(e.target.value)}
                  className="w-full pl-3 pr-8 py-1.5 text-xs border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0B2A66] bg-white" />
                {search && (
                  <button onClick={() => setSearch('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 text-xs">✕</button>
                )}
              </div>
              <Link to="/my-students" className="text-xs text-[#0B2A66] hover:underline font-medium whitespace-nowrap">
                View all →
              </Link>
            </div>

            {visible.length === 0 ? (
              <div className="py-12 text-center text-sm text-gray-400">
                {search ? 'No students match your search.' : 'No students found.'}
              </div>
            ) : (
              <>
                <div className="md:hidden px-4 py-3 space-y-3">
                  {visible.map((s, i) => (
                    <div key={i} className="border border-gray-100 rounded-xl p-3 bg-white shadow-sm">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className={`w-9 h-9 rounded-full shrink-0 flex items-center justify-center text-white text-xs font-bold ${avatarColor(`${s.first_name} ${s.last_name}`)}`}>
                            {initials(`${s.first_name} ${s.last_name}`)}
                          </div>
                          <div className="min-w-0">
                            <p className="font-semibold text-sm text-gray-900 truncate">{s.first_name} {s.last_name}</p>
                            <p className="text-xs text-gray-500">Std {s.current_standard}</p>
                          </div>
                        </div>
                        <span className={`px-2 py-0.5 rounded-full text-[11px] font-medium border ${statusStyle(s.enrollment_status)}`}>
                          {s.enrollment_status}
                        </span>
                      </div>

                      <div className="mt-2 space-y-1.5 text-xs">
                        <p className="text-gray-600">
                          LIN:{' '}
                          {(s.lin_code || s.student_code)
                            ? <span className="font-mono text-gray-700">{s.lin_code || s.student_code}</span>
                            : <span className="text-red-400 italic">No LIN</span>}
                        </p>
                        <p className="text-gray-500">Parent: {s.parent_name || '—'}</p>
                      </div>

                      <div className="mt-3 grid grid-cols-2 gap-2">
                        <button onClick={() => openInfo(s)}
                          className="w-full px-2.5 py-2 text-[11px] font-medium text-indigo-600 hover:text-indigo-800 bg-indigo-50 hover:bg-indigo-100 rounded-lg transition">
                          Info
                        </button>
                        <button onClick={() => openEdit(s)}
                          className="w-full px-2.5 py-2 text-[11px] font-medium text-blue-700 hover:text-blue-900 bg-blue-50 hover:bg-blue-100 rounded-lg transition">
                          Edit
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="bg-gray-50 text-gray-500 text-xs font-semibold uppercase tracking-wide border-y border-gray-100">
                        <th className="px-5 py-2.5">Student</th>
                        <th className="px-4 py-2.5">LIN Code</th>
                        <th className="px-4 py-2.5">Standard</th>
                        <th className="px-4 py-2.5">Parent</th>
                        <th className="px-4 py-2.5">Status</th>
                        <th className="px-4 py-2.5 text-center">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-50">
                      {visible.map((s, i) => (
                        <tr key={i} className="hover:bg-gray-50/70 transition group">
                          <td className="px-5 py-3">
                            <div className="flex items-center gap-3">
                              <div className={`w-8 h-8 rounded-full shrink-0 flex items-center justify-center text-white text-xs font-bold ${avatarColor(`${s.first_name} ${s.last_name}`)}`}>
                                {initials(`${s.first_name} ${s.last_name}`)}
                              </div>
                              <span className="font-medium text-gray-800">{s.first_name} {s.last_name}</span>
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            {(s.lin_code || s.student_code)
                              ? <span className="font-mono text-xs bg-gray-100 text-gray-600 border border-gray-200 px-2 py-0.5 rounded">{s.lin_code || s.student_code}</span>
                              : <span className="text-xs text-red-400 italic">— no LIN</span>}
                          </td>
                          <td className="px-4 py-3 text-gray-600 text-xs">Std {s.current_standard}</td>
                          <td className="px-4 py-3 text-gray-500 text-xs">{s.parent_name || '—'}</td>
                          <td className="px-4 py-3">
                            <span className={`px-2 py-0.5 rounded-full text-[11px] font-medium border ${statusStyle(s.enrollment_status)}`}>
                              {s.enrollment_status}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex items-center justify-center gap-2">
                              <button onClick={() => openInfo(s)}
                                className="px-2.5 py-1 text-[11px] font-medium text-indigo-600 hover:text-indigo-800 bg-indigo-50 hover:bg-indigo-100 rounded-lg transition">
                                Info
                              </button>
                              <button onClick={() => openEdit(s)}
                                className="px-2.5 py-1 text-[11px] font-medium text-blue-700 hover:text-blue-900 bg-blue-50 hover:bg-blue-100 rounded-lg transition">
                                Edit
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

              {search && (
                <p className="px-4 sm:px-5 py-2 text-xs text-gray-400 border-t border-gray-100">
                  {visible.length} result{visible.length !== 1 ? 's' : ''} for "{search}"
                </p>
              )}
              </>
          )}
          </div> {/* end collapsible body */}
        </div>

      </div>
        </main>
      <nav className="teacher-mobile-bottom-nav" aria-label="Mobile teacher navigation">
        <Link to="/teacher-dashboard" className="teacher-mobile-nav-link active">
          <span aria-hidden="true">⌂</span><span>Home</span>
        </Link>
        <Link to="/my-students" className="teacher-mobile-nav-link">
          <span aria-hidden="true">♟</span><span>Students</span>
        </Link>
        <Link to="/attendance" className="teacher-mobile-nav-link">
          <span aria-hidden="true">✓</span><span>Attendance</span>
        </Link>
        <Link to="/my-class" className="teacher-mobile-nav-link">
          <span aria-hidden="true">▤</span><span>My Class</span>
        </Link>
        <button type="button" className="teacher-mobile-nav-link" aria-expanded={mobileMenuOpen}
          onClick={() => setMobileMenuOpen((open) => !open)}>
          <span aria-hidden="true">{mobileMenuOpen ? '×' : '•••'}</span><span>More</span>
        </button>
      </nav>
      </div>

      {/* ── INFO MODAL ──────────────────────────────────────────────────────── */}
      {showInfo && selectedStudent && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-0 sm:p-4 overflow-y-auto">
          <div className="bg-white rounded-none sm:rounded-2xl shadow-2xl w-full max-w-3xl h-[100dvh] sm:h-auto max-h-[100dvh] sm:max-h-[90vh] overflow-y-auto">
            {/* Modal header */}
            <div className="sticky top-0 bg-[#0B2A66] text-white px-4 sm:px-6 py-4 sm:rounded-t-2xl flex items-center justify-between">
              <h2 className="text-sm sm:text-base font-bold flex items-center gap-2">👤 Student Profile</h2>
              <button onClick={() => setShowInfo(false)} className="text-white/70 hover:text-white text-xl leading-none">×</button>
            </div>

            <div className="p-4 sm:p-6 space-y-5 sm:space-y-6">
              {/* Profile strip */}
              <div className="flex flex-col sm:flex-row sm:items-center gap-4 p-4 bg-gray-50 rounded-xl border border-gray-100">
                <div className={`w-14 h-14 rounded-full flex items-center justify-center text-white text-lg font-bold shrink-0 ${avatarColor(`${selectedStudent.first_name} ${selectedStudent.last_name}`)}`}>
                  {initials(`${selectedStudent.first_name} ${selectedStudent.last_name}`)}
                </div>
                <div>
                  <h3 className="font-bold text-gray-900">{selectedStudent.first_name} {selectedStudent.middle_name || ''} {selectedStudent.last_name}</h3>
                  <div className="flex flex-wrap gap-2 mt-1">
                    <span className="text-xs bg-white border border-gray-200 text-gray-600 px-2 py-0.5 rounded-full font-mono">
                      {selectedStudent.student_code || <span className="text-red-400 italic">No code</span>}
                    </span>
                    <span className={`text-xs px-2 py-0.5 rounded-full border font-medium ${statusStyle(selectedStudent.enrollment_status)}`}>
                      {selectedStudent.enrollment_status}
                    </span>
                  </div>
                </div>
              </div>

              {/* Sections */}
              {[
                { title: 'Personal', fields: [
                  { label: 'Date of Birth', value: fmt(selectedStudent.date_of_birth) },
                  { label: 'Gender', value: selectedStudent.gender },
                  { label: 'Phone', value: selectedStudent.phone },
                  { label: 'Village', value: selectedStudent.village },
                  { label: 'District', value: selectedStudent.district },
                  { label: 'Division', value: selectedStudent.division },
                ]},
                { title: 'Parent / Guardian', fields: [
                  { label: 'Name', value: selectedStudent.parent_name },
                  { label: 'Relationship', value: selectedStudent.parent_relationship },
                  { label: 'Phone', value: selectedStudent.parent_phone },
                  { label: 'Email', value: selectedStudent.parent_email },
                  { label: 'Occupation', value: selectedStudent.parent_occupation },
                  { label: 'Village', value: selectedStudent.parent_village },
                ]},
                { title: 'Academic', fields: [
                  { label: 'Standard', value: `Standard ${selectedStudent.current_standard}` },
                  { label: 'Class', value: selectedStudent.current_class },
                  { label: 'Academic Year', value: selectedStudent.academic_year },
                  { label: 'Enrolled', value: fmt(selectedStudent.enrollment_date) },
                ]},
                { title: 'Emergency Contact', fields: [
                  { label: 'Name', value: selectedStudent.emergency_contact_name },
                  { label: 'Phone', value: selectedStudent.emergency_contact_phone },
                  { label: 'Relationship', value: selectedStudent.emergency_contact_relationship },
                ]},
                { title: 'Financials', fields: [
                  { label: 'Total Fees', value: `MK ${(selectedStudent.total_fees || 0).toLocaleString()}` },
                  { label: 'Paid', value: `MK ${(selectedStudent.amount_paid || 0).toLocaleString()}` },
                  { label: 'Outstanding', value: `MK ${(selectedStudent.outstanding_balance || 0).toLocaleString()}`, highlight: selectedStudent.outstanding_balance > 0 },
                  { label: 'Scholarship', value: selectedStudent.scholarship_type },
                ]},
              ].map(section => (
                <div key={section.title}>
                  <h4 className="text-xs font-semibold text-[#0B2A66] uppercase tracking-wider mb-2 border-b border-[#0B2A66]/15 pb-1">{section.title}</h4>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {section.fields.map(f => <Field key={f.label} label={f.label} value={f.value} highlight={f.highlight} />)}
                  </div>
                </div>
              ))}

              <div className="pt-2 flex justify-end">
                <button onClick={() => setShowInfo(false)}
                  className="px-5 py-2 bg-[#0B2A66] hover:bg-[#078CF0] text-white text-sm font-medium rounded-lg transition">
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── EDIT MODAL ──────────────────────────────────────────────────────── */}
      {showEdit && selectedStudent && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-0 sm:p-4 overflow-y-auto">
          <div className="bg-white rounded-none sm:rounded-2xl shadow-2xl w-full max-w-3xl h-[100dvh] sm:h-auto max-h-[100dvh] sm:max-h-[90vh] overflow-y-auto">
            <div className="sticky top-0 bg-[#0B2A66] text-white px-4 sm:px-6 py-4 sm:rounded-t-2xl flex items-center justify-between">
              <h2 className="text-sm sm:text-base font-bold">✏️ Edit Student</h2>
              <button onClick={() => setShowEdit(false)} className="text-white/70 hover:text-white text-xl leading-none">×</button>
            </div>

            <form onSubmit={handleSave} className="p-4 sm:p-6 space-y-6">

              {editError && (
                <div className="flex items-start gap-2 bg-red-50 border border-red-200 text-red-700 text-sm rounded-xl px-4 py-3">
                  <span className="mt-0.5 shrink-0">⚠️</span>
                  <span>{editError}</span>
                </div>
              )}

              {/* LIN Code — highlighted as required */}
              <div className="bg-amber-50 border border-amber-200 rounded-xl p-4">
                <label className="block text-xs font-bold text-amber-800 mb-1">
                  LIN Code <span className="text-red-500">*</span>
                  <span className="ml-2 font-normal text-amber-600">(Learner ID Number — required)</span>
                </label>
                <input type="text" name="lin_code" value={editData.lin_code} onChange={handleEditChange}
                  placeholder="e.g. LIN-2024-00123"
                  className={`w-full px-3 py-2 text-sm border rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0B2A66] transition
                    ${!editData.lin_code?.trim() ? 'border-red-400 bg-red-50' : 'border-gray-300 bg-white'}`} />
              </div>

              {/* Personal */}
              <div>
                <h3 className="text-xs font-semibold text-[#0B2A66] uppercase tracking-wider border-b border-[#0B2A66]/15 pb-1 mb-3">Personal Information</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {[
                    { label: 'First Name *', name: 'first_name', required: true },
                    { label: 'Last Name *',  name: 'last_name',  required: true },
                    { label: 'Middle Name',  name: 'middle_name' },
                    { label: 'Phone',        name: 'phone' },
                    { label: 'Village',      name: 'village' },
                    { label: 'District *',   name: 'district', required: true },
                    { label: 'Division',     name: 'division' },
                    { label: 'T/A',          name: 'traditional_authority' },
                  ].map(f => (
                    <div key={f.name}>
                      <label className="block text-xs font-medium text-gray-600 mb-1">{f.label}</label>
                      <input type="text" name={f.name} value={editData[f.name]} onChange={handleEditChange} required={f.required}
                        className="w-full px-3 py-1.5 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0B2A66] transition" />
                    </div>
                  ))}
                  <div>
                    <label className="block text-xs font-medium text-gray-600 mb-1">Date of Birth *</label>
                    <input type="date" name="date_of_birth" value={editData.date_of_birth} onChange={handleEditChange} required
                      className="w-full px-3 py-1.5 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0B2A66] transition" />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-600 mb-1">Gender *</label>
                    <select name="gender" value={editData.gender} onChange={handleEditChange}
                      className="w-full px-3 py-1.5 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0B2A66] transition">
                      <option>Male</option><option>Female</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Background & ECD */}
              <div>
                <h3 className="text-xs font-semibold text-[#0B2A66] uppercase tracking-wider border-b border-[#0B2A66]/15 pb-1 mb-3">Background & ECD</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-gray-600 mb-1">Religious Denomination</label>
                    <select name="religious_denomination" value={editData.religious_denomination || ''} onChange={handleEditChange}
                      className="w-full px-3 py-1.5 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0B2A66] transition">
                      <option value="">-- Select --</option>
                      {['Catholic','CCAP','Anglican','Seventh Day Adventist','Baptist','Pentecostal','Islam','Other Christian','Traditional','None','Other'].map(r => <option key={r}>{r}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-600 mb-1">Orphan Status</label>
                    <select name="orphan_status" value={editData.orphan_status || 'None'} onChange={handleEditChange}
                      className="w-full px-3 py-1.5 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0B2A66] transition">
                      <option value="None">Not an orphan</option>
                      <option value="Single">Single orphan</option>
                      <option value="Double">Double orphan</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-600 mb-1">Special Needs</label>
                    <div className="flex gap-4 pt-1">
                      {[{ val: true, label: 'Yes' }, { val: false, label: 'No' }].map(opt => (
                        <label key={opt.label} className="flex items-center gap-2 cursor-pointer">
                          <input type="radio" name="special_needs_radio"
                            checked={editData.special_needs === opt.val}
                            onChange={() => setEditData(p => ({ ...p, special_needs: opt.val }))}
                            className="w-4 h-4 accent-[#078CF0]" />
                          <span className="text-sm text-gray-700">{opt.label}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                  {editData.special_needs && (
                    <div>
                      <label className="block text-xs font-medium text-gray-600 mb-1">Special Needs Description</label>
                      <input type="text" name="special_needs_description" value={editData.special_needs_description || ''} onChange={handleEditChange}
                        className="w-full px-3 py-1.5 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0B2A66] transition" />
                    </div>
                  )}
                  <div>
                    <label className="block text-xs font-medium text-gray-600 mb-1">ECD Attendance</label>
                    <div className="flex gap-4 pt-1">
                      {['Yes', 'No'].map(opt => (
                        <label key={opt} className="flex items-center gap-2 cursor-pointer">
                          <input type="radio" name="ecd_attendance" value={opt}
                            checked={editData.ecd_attendance === opt} onChange={handleEditChange}
                            className="w-4 h-4 accent-[#078CF0]" />
                          <span className="text-sm text-gray-700">{opt}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* Parent */}
              <div>
                <h3 className="text-xs font-semibold text-[#0B2A66] uppercase tracking-wider border-b border-[#0B2A66]/15 pb-1 mb-3">Parent / Guardian</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {[
                    { label: 'Parent Name *',  name: 'parent_name',  required: true },
                    { label: 'Parent Phone *', name: 'parent_phone', required: true },
                    { label: 'Parent Email',   name: 'parent_email', type: 'email' },
                    { label: 'Occupation',     name: 'parent_occupation' },
                    { label: 'Parent Village', name: 'parent_village' },
                  ].map(f => (
                    <div key={f.name}>
                      <label className="block text-xs font-medium text-gray-600 mb-1">{f.label}</label>
                      <input type={f.type || 'text'} name={f.name} value={editData[f.name]} onChange={handleEditChange} required={f.required}
                        className="w-full px-3 py-1.5 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0B2A66] transition" />
                    </div>
                  ))}
                  <div>
                    <label className="block text-xs font-medium text-gray-600 mb-1">Relationship *</label>
                    <select name="parent_relationship" value={editData.parent_relationship} onChange={handleEditChange}
                      className="w-full px-3 py-1.5 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0B2A66] transition">
                      {['Father','Mother','Guardian','Grandparent','Other'].map(o => <option key={o}>{o}</option>)}
                    </select>
                  </div>
                </div>
              </div>

              {/* Academic */}
              <div>
                <h3 className="text-xs font-semibold text-[#0B2A66] uppercase tracking-wider border-b border-[#0B2A66]/15 pb-1 mb-3">Academic</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-gray-600 mb-1">Standard *</label>
                    <select name="current_standard" value={editData.current_standard} onChange={handleEditChange}
                      className="w-full px-3 py-1.5 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0B2A66] transition">
                      {[1,2,3,4,5,6,7,8].map(n => <option key={n} value={n}>Standard {n}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-600 mb-1">Class</label>
                    <select name="current_class" value={editData.current_class} onChange={handleEditChange}
                      className="w-full px-3 py-1.5 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0B2A66] transition">
                      {['A','B','C','D'].map(c => <option key={c}>{c}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-600 mb-1">Academic Year *</label>
                    <input type="text" name="academic_year" value={editData.academic_year} onChange={handleEditChange} required
                      className="w-full px-3 py-1.5 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0B2A66] transition" />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-600 mb-1">Enrollment Status</label>
                    <select name="enrollment_status" value={editData.enrollment_status} onChange={handleEditChange}
                      className="w-full px-3 py-1.5 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0B2A66] transition">
                      {['Active','Inactive','Graduated','Transferred','Suspended'].map(s => <option key={s}>{s}</option>)}
                    </select>
                  </div>
                </div>
              </div>

              {/* Emergency */}
              <div>
                <h3 className="text-xs font-semibold text-[#0B2A66] uppercase tracking-wider border-b border-[#0B2A66]/15 pb-1 mb-3">Emergency Contact</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {[
                    { label: 'Name *',         name: 'emergency_contact_name',  required: true },
                    { label: 'Phone *',        name: 'emergency_contact_phone', required: true },
                    { label: 'Relationship',   name: 'emergency_contact_relationship' },
                  ].map(f => (
                    <div key={f.name}>
                      <label className="block text-xs font-medium text-gray-600 mb-1">{f.label}</label>
                      <input type="text" name={f.name} value={editData[f.name]} onChange={handleEditChange} required={f.required}
                        className="w-full px-3 py-1.5 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0B2A66] transition" />
                    </div>
                  ))}
                </div>
              </div>

              {/* Notes */}
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Notes</label>
                <textarea name="notes" value={editData.notes} onChange={handleEditChange} rows={3}
                  className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0B2A66] transition resize-none"
                  placeholder="Additional notes…" />
              </div>

              {/* Actions */}
              <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-3 pt-2 border-t border-gray-100">
                <button type="button" onClick={() => setShowEdit(false)}
                  className="w-full sm:w-auto px-5 py-2 border border-gray-200 text-gray-600 text-sm font-medium rounded-lg hover:bg-gray-50 transition">
                  Cancel
                </button>
                <button type="submit" disabled={saving}
                  className="w-full sm:w-auto px-5 py-2 bg-[#0B2A66] hover:bg-[#078CF0] disabled:opacity-50 text-white text-sm font-semibold rounded-lg transition flex items-center justify-center gap-2">
                  {saving && <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />}
                  {saving ? 'Saving…' : 'Save Changes'}
                </button>
              </div>

            </form>
          </div>
        </div>
      )}

    </div>
  );
};

export default TeacherDashboard;
