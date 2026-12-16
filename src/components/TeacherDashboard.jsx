import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import { attendanceAPI, studentAPI, teacherAPI } from '../services/api';
import { Link, useNavigate } from 'react-router-dom';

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
        user?.id ? teacherAPI.getClasses(user.id) : Promise.resolve({ data: { class_assignment: null } }),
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
      const classAssignment = classData?.class_assignment || null;
      const assignedStandard = String(classAssignment?.assigned_standard ?? '');
      const assignedClass = String(classAssignment?.assigned_class ?? '').trim().toUpperCase();
      const teacherStudents = assignedStandard && assignedClass
        ? (studentsResult.status === 'fulfilled'
          ? (studentsResult.value.data?.students || []).filter((student) =>
              String(student.current_standard ?? '') === assignedStandard &&
              String(student.current_class ?? '').trim().toUpperCase() === assignedClass &&
              student.enrollment_status === 'Active')
          : [])
        : [];
      if (classResult.status === 'rejected') {
        const status = classResult.reason?.response?.status;
        errors.push(status === 404
          ? 'Teacher class assignment was not found. Ask an administrator to link your teacher profile.'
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
    @page { size: A4; margin: 15mm; }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: Arial, sans-serif; font-size: 11px; color: #111; }
    h1 { font-size: 18px; text-align: center; color: #078CF0; margin-bottom: 2px; }
    .subtitle { text-align: center; font-size: 10px; color: #555; margin-bottom: 14px; letter-spacing: 0.05em; text-transform: uppercase; }
    .section-title { font-size: 10px; font-weight: 900; color: #078CF0; background: #e7f3f4; border-left: 3px solid #078CF0; padding: 3px 8px; margin: 12px 0 5px; text-transform: uppercase; letter-spacing: 0.08em; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 4px; }
    td { border: 1px solid #ccc; padding: 6px 8px; vertical-align: bottom; }
    .label { font-size: 8.5px; color: #555; display: block; margin-bottom: 10px; }
    .line { border-bottom: 1px solid #333; width: 100%; display: block; margin-top: 2px; }
    .half { width: 50%; }
    .third { width: 33.3%; }
    .signature-row { display: flex; justify-content: space-between; margin-top: 20px; gap: 20px; }
    .sig { flex: 1; border-top: 1px solid #333; padding-top: 4px; font-size: 9px; color: #555; text-align: center; }
    .footer { margin-top: 16px; font-size: 8px; color: #999; text-align: center; border-top: 1px solid #ddd; padding-top: 6px; }
  </style>
</head>
<body>
  <h1>Student Admission Form</h1>
  <p class="subtitle">Official Learner Registration &nbsp;|&nbsp; Academic Year: ___________</p>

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

  <div class="section-title">Background & ECD</div>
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

  <p class="footer">This form is an official admission document. Please fill in clearly using block letters.</p>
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
    <div className="min-h-screen bg-[#f3f9ff] flex items-center justify-center">
      <div className="text-center">
        <div className="w-10 h-10 border-4 border-[#078CF0] border-t-transparent rounded-full animate-spin mx-auto mb-3" />
        <p className="text-sm text-gray-500">Loading dashboard…</p>
      </div>
    </div>
  );

  return (
    <div className="teacher-dashboard">

      {/* Toast */}
      {toast && (
        <div className={`fixed top-4 left-1/2 -translate-x-1/2 sm:left-auto sm:right-4 sm:translate-x-0 w-[calc(100%-2rem)] sm:w-auto z-[100] px-4 py-3 rounded-xl shadow-lg text-sm font-medium flex items-center gap-2
          ${toast.type === 'success' ? 'bg-green-600 text-white' : 'bg-red-600 text-white'}`}>
          <span>{toast.type === 'success' ? '✓' : '✕'}</span>{toast.msg}
        </div>
      )}

      <div className={`teacher-shell ${mobileMenuOpen ? 'mobile-menu-open' : ''}`}>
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
            <div className="teacher-topbar-school">Progress Primary School</div>
            <div className="teacher-topbar-user">
              <span className="teacher-user-avatar">{initials(`${user?.first_name || 'T'} ${user?.last_name || ''}`)}</span>
              <span>Welcome back, {user?.first_name || 'Teacher'}!</span>
            </div>
            <div className="teacher-academic-year">▣ <span>Academic Year: 2026</span></div>
            <button type="button" className="teacher-refresh" onClick={load} aria-label="Refresh dashboard data">↻</button>
            <button type="button" className="teacher-logout" onClick={() => { logout(); navigate('/login'); }}>⇥ <span>Logout</span></button>
          </header>

      <div className="teacher-content">

        <section className="teacher-intro">
          <div>
            <span className="teacher-eyebrow">Teaching workspace</span>
            <h1>Teacher Dashboard</h1>
            <p>Welcome back, {user?.first_name || 'Teacher'} · Academic Year 2026</p>
          </div>
          <span className="teacher-live"><i /> Live</span>
        </section>

        <section className="teacher-kpi-grid" aria-label="Teaching overview">
          {[
            { label: 'Total Students', value: allStudents.length, icon: '♟', tone: 'blue' },
            { label: 'Present Today', value: teacherSnapshot.presentToday, icon: '✓', tone: 'green' },
            { label: 'Absent Today', value: teacherSnapshot.absentToday, icon: '×', tone: 'red' },
            { label: 'My Classes', value: teacherSnapshot.classCount, icon: '▤', tone: 'azure' },
          ].map((card) => (
            <article key={card.label} className={`teacher-kpi-card ${card.tone}`}>
              <span className="teacher-kpi-icon">{card.icon}</span>
              <div><p>{card.label}</p><strong>{card.value ?? '—'}</strong></div>
            </article>
          ))}
        </section>

        <div className="teacher-mobile-actions sm:hidden">

          {/* Quick action cards — large, icon + label */}
          <div>
            <p className="teacher-section-eyebrow">Teaching & Class Tools</p>
            <div className="grid grid-cols-2 xs:grid-cols-3 sm:grid-cols-3 gap-3">
              {[
                { label: 'Add Student', path: '/add-student', bg: 'bg-[#078CF0]',
                  icon: <svg className="w-7 h-7" fill="none" stroke="currentColor" strokeWidth={1.6} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M18 9v3m0 0v3m0-3h3m-3 0h-3m-2-5a4 4 0 11-8 0 4 4 0 018 0zM3 20a6 6 0 0112 0v1H3v-1z"/></svg> },
                { label: 'Students',   path: '/my-students', bg: 'bg-[#078CF0]',
                  icon: <svg className="w-7 h-7" fill="none" stroke="currentColor" strokeWidth={1.6} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M17 20H5a2 2 0 01-2-2v-1a5 5 0 015-5h6a5 5 0 015 5v1a2 2 0 01-2 2zm-6-9a4 4 0 100-8 4 4 0 000 8z"/></svg> },
                { label: 'Attendance', path: '/attendance',  bg: 'bg-[#078CF0]',
                  icon: <svg className="w-7 h-7" fill="none" stroke="currentColor" strokeWidth={1.6} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4"/></svg> },
                { label: 'Question Bank', path: '/question-bank', bg: 'bg-[#0B2A66]',
                  icon: <svg className="w-7 h-7" fill="none" stroke="currentColor" strokeWidth={1.6} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/></svg> },
                { label: 'Create Exam', path: '/create-exam', bg: 'bg-[#078CF0]',
                  icon: <svg className="w-7 h-7" fill="none" stroke="currentColor" strokeWidth={1.6} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M8 4h8l4 4v12a2 2 0 01-2 2H6a2 2 0 01-2-2V6a2 2 0 012-2h2zm7 0v5h5M8 13h8M8 17h8"/></svg> },
                { label: 'Grades',    path: '/grades',      bg: 'bg-[#078CF0]',
                  icon: <svg className="w-7 h-7" fill="none" stroke="currentColor" strokeWidth={1.6} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/></svg> },
                { label: 'My Class',  path: '/my-class',    bg: 'bg-[#078CF0]',
                  icon: <svg className="w-7 h-7" fill="none" stroke="currentColor" strokeWidth={1.6} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4"/></svg> },
                { label: 'Admission Slip', path: null, bg: 'bg-[#078CF0]', isSlip: true,
                  icon: <svg className="w-7 h-7" fill="none" stroke="currentColor" strokeWidth={1.6} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/></svg> },
              ].map((item, i) => {
                const cardCls = 'teacher-mobile-action';
                const cardContent = <>{item.icon}<span>{item.label}</span></>;
                if (item.isSlip) return (
                  <button key={i} type="button" onClick={downloadAdmissionSlip} className={cardCls}>
                    {cardContent}
                  </button>
                );
                return <Link key={i} to={item.path} className={cardCls} onClick={() => setMobileMenuOpen(false)}>{cardContent}</Link>;
              })}
            </div>
          </div>
        </div>

        {/* Teaching tools — visible on desktop; mobile has compact quick-action tiles above */}
        <section className="hidden sm:block bg-white rounded-2xl border border-blue-100 shadow-sm p-5">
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

      <style>{`
        .teacher-dashboard{--teacher-navy:#061d59;--teacher-deep:#031544;--teacher-blue:#078cf0;--teacher-ice:#f3f9ff;--teacher-line:#c8def5;min-height:100vh;background:var(--teacher-ice);color:#10275d;font-family:Inter,ui-sans-serif,system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}
        .teacher-shell{min-height:100vh;display:flex}
        .teacher-sidebar{position:fixed;inset:0 auto 0 0;z-index:120;width:258px;min-width:258px;min-height:100vh;display:flex;flex-direction:column;overflow:hidden;padding:22px 14px 18px;color:white;background:var(--teacher-deep);box-shadow:8px 0 28px #061d5914}
        .teacher-school-brand{min-height:174px;display:flex;align-items:center;justify-content:center;padding-bottom:18px;border-bottom:1px solid #ffffff26}
        .teacher-school-crest{width:140px;height:140px;object-fit:contain}
        .teacher-sidebar-role{display:flex;align-items:center;margin:14px 0 12px;padding:16px 13px;border-radius:12px;background:#ffffff14;font-size:15px;font-weight:800}
        .teacher-sidebar-nav{display:grid;gap:7px;position:relative;z-index:1}
        .teacher-sidebar-link{min-height:47px;display:flex;align-items:center;gap:13px;padding:10px 13px;border-radius:10px;color:#ffffffdf;font-size:13px;font-weight:650;text-decoration:none;transition:background .18s ease,color .18s ease}
        .teacher-sidebar-link:hover{background:#ffffff1f;color:white}
        .teacher-sidebar-link.active{color:var(--teacher-navy);background:#e6f3ff;box-shadow:0 7px 18px #00000026}
        .teacher-sidebar-icon{width:25px;text-align:center;font-size:20px;line-height:1}
        .teacher-sidebar-footer{position:relative;z-index:1;display:grid;gap:7px;margin-top:auto;padding:16px 8px 5px;color:#ffffffb3;font-size:10px;text-align:center}
        .teacher-sidebar-footer-line{width:45px;height:3px;margin:0 auto 3px;border-radius:3px;background:#20b8ff}
        .teacher-sidebar-footer button{display:flex;align-items:center;gap:12px;width:100%;padding:10px 12px;border:0;border-radius:9px;color:#ffffffdf;background:transparent;font:inherit;font-size:12px;text-align:left;cursor:pointer}
        .teacher-sidebar-footer button:hover{background:#ffffff1f;color:white}
        .teacher-sidebar-footer button span{width:20px;text-align:center;font-size:16px}
        .teacher-main{flex:1;min-width:0;margin-left:258px}
        .teacher-topbar{min-height:82px;display:flex;align-items:center;justify-content:space-between;gap:16px;padding:15px 30px;background:#fffffff5;border-bottom:1px solid var(--teacher-line);box-shadow:0 3px 14px #144a820d}
        .teacher-topbar-school{color:var(--teacher-navy);font-size:clamp(20px,2vw,29px);font-weight:850;letter-spacing:-.7px;white-space:nowrap}
        .teacher-topbar-user{display:flex;align-items:center;gap:8px;color:var(--teacher-navy);font-size:12px;font-weight:650;white-space:nowrap}
        .teacher-user-avatar{width:32px;height:32px;display:grid;place-items:center;border-radius:50%;color:white;background:var(--teacher-blue);font-size:12px;font-weight:800}
        .teacher-academic-year{padding:9px 12px;border:1px solid #a8c9ed;border-radius:9px;background:#fbfdff;color:var(--teacher-navy);font-size:11px;white-space:nowrap}
        .teacher-refresh{width:36px;height:36px;display:grid;place-items:center;padding:0;border:1px solid #b7d3f1;border-radius:8px;color:var(--teacher-navy);background:var(--teacher-ice);font-size:22px;line-height:1;cursor:pointer}
        .teacher-refresh:hover{border-color:var(--teacher-blue);color:var(--teacher-blue)}
        .teacher-logout{padding:9px 13px;border:0;border-radius:8px;color:white;background:var(--teacher-navy);font-size:12px;font-weight:700;cursor:pointer}
        .teacher-logout:hover{background:var(--teacher-blue)}
        .teacher-menu-toggle,.teacher-topbar-crest,.teacher-menu-backdrop{display:none}
        .teacher-content{display:grid;gap:16px;max-width:1800px;margin:0 auto;padding:25px 26px 36px}
        .teacher-intro{display:flex;align-items:center;justify-content:space-between;gap:18px;padding:21px 24px;border:1px solid #d5e6f8;border-radius:16px;background:linear-gradient(112deg,#fff,#edf7ff);box-shadow:0 7px 22px #143b6808}
        .teacher-eyebrow,.teacher-section-eyebrow{display:block;margin-bottom:6px;color:var(--teacher-blue);font-size:10px;font-weight:900;letter-spacing:1.3px;text-transform:uppercase}
        .teacher-intro h1{margin:0;color:var(--teacher-navy);font-size:clamp(21px,2vw,28px);font-weight:900;letter-spacing:-.6px}
        .teacher-intro p{margin:6px 0 0;color:#657792;font-size:13px}
        .teacher-live{display:inline-flex;align-items:center;gap:8px;padding:8px 12px;border:1px solid #c8def5;border-radius:20px;color:#176b49;background:white;font-size:11px;font-weight:800}
        .teacher-live i{width:8px;height:8px;border-radius:50%;background:#21a66a}
        .teacher-kpi-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:13px}
        .teacher-kpi-card{min-height:100px;display:flex;align-items:center;gap:14px;padding:16px;border:1px solid var(--teacher-line);border-radius:16px;background:white;box-shadow:0 4px 14px #18497d09}
        .teacher-kpi-icon{width:53px;height:53px;min-width:53px;display:grid;place-items:center;border-radius:13px;color:white;background:var(--teacher-blue);font-size:24px;font-weight:850}
        .teacher-kpi-card p{margin:0 0 7px;color:#334968;font-size:11px;font-weight:650}
        .teacher-kpi-card strong{color:var(--teacher-navy);font-size:clamp(17px,1.5vw,23px);font-weight:850;letter-spacing:-.4px}
        .teacher-kpi-card.green{background:#e3f8ef;border-color:#cdeedc}.teacher-kpi-card.green .teacher-kpi-icon{background:#16a34a}
        .teacher-kpi-card.red{background:#fff0f0;border-color:#f5d6d6}.teacher-kpi-card.red .teacher-kpi-icon{background:#dc454c}
        .teacher-kpi-card.azure{background:#e6f3ff}.teacher-kpi-card.azure .teacher-kpi-icon{background:var(--teacher-navy)}
        .teacher-mobile-actions{display:none}
        .teacher-mobile-action{min-height:65px;display:flex;align-items:center;justify-content:flex-start;gap:12px;padding:10px 12px;border:1px solid #d3e7fa;border-radius:12px;color:var(--teacher-navy);background:#e6f3ff;font:inherit;font-size:12px;font-weight:800;text-align:left;text-decoration:none;cursor:pointer;transition:transform .18s ease,box-shadow .18s ease,border-color .18s ease}
        .teacher-mobile-action:hover{transform:translateY(-1px);border-color:var(--teacher-blue);box-shadow:0 6px 15px #094c911a}
        .teacher-mobile-action svg{width:22px;height:22px;color:var(--teacher-blue)}
        .teacher-mobile-action span{font-size:12px;text-align:left}
        @media(max-width:1180px){.teacher-content{padding:20px 18px}.teacher-kpi-grid{gap:10px}.teacher-kpi-card{gap:10px;padding:13px}}
        @media(max-width:850px){.teacher-sidebar{width:78px;min-width:78px;padding:15px 6px}.teacher-school-brand{min-height:90px}.teacher-school-crest{width:64px;height:64px}.teacher-sidebar-role,.teacher-sidebar-link>span:last-child,.teacher-sidebar-footer{display:none}.teacher-sidebar-link{justify-content:center;padding:12px 5px}.teacher-sidebar-icon{font-size:22px}.teacher-main{margin-left:78px}.teacher-topbar{flex-wrap:wrap;padding:13px 18px}.teacher-topbar-user{margin-left:auto}.teacher-academic-year{display:none}.teacher-kpi-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
        @media(max-width:680px){
          .teacher-shell{display:block}.teacher-main{margin-left:0}
          .teacher-sidebar{position:fixed;inset:0 auto 0 0;z-index:120;width:min(82vw,300px);min-width:0;min-height:100vh;overflow-y:auto;padding:18px 13px;transform:translateX(-105%);transition:transform .25s ease;box-shadow:12px 0 35px #00000038}
          .mobile-menu-open .teacher-sidebar{transform:translateX(0)}
          .teacher-school-brand{min-height:125px}.teacher-school-crest{width:100px;height:100px}.teacher-sidebar-role{display:flex}
          .teacher-sidebar-link{justify-content:flex-start;min-height:46px;padding:10px 12px}.teacher-sidebar-link>span:last-child{display:inline}
          .teacher-sidebar-footer{display:grid}.teacher-menu-backdrop{position:fixed;inset:0;z-index:110;width:100%;height:100%;padding:0;border:0;background:#0312378c}
          .mobile-menu-open .teacher-menu-backdrop{display:block}
          .teacher-topbar{position:sticky;top:0;z-index:60;min-height:76px;display:grid;grid-template-columns:38px 45px minmax(0,1fr) 36px;gap:8px;padding:9px 12px;color:white;background:linear-gradient(110deg,#031544,#092d75);border:0;box-shadow:0 4px 14px #0315442e}
          .teacher-menu-toggle{display:grid;place-items:center;width:36px;height:38px;padding:0;border:0;color:white;background:transparent;font-size:27px;cursor:pointer}
          .teacher-topbar-crest{display:block;width:45px;height:50px;object-fit:contain}
          .teacher-topbar-school{min-width:0;color:white;font-size:clamp(13px,3.8vw,17px);line-height:1.15;white-space:normal;letter-spacing:-.3px}
          .teacher-topbar-user{justify-content:center;width:34px;height:34px;margin:0;color:white}
          .teacher-topbar-user>span:last-child,.teacher-academic-year,.teacher-refresh,.teacher-logout{display:none}
          .teacher-user-avatar{width:34px;height:34px;color:#09245f;background:#f5faff;box-shadow:inset 0 0 0 2px #d7eaff}
          .teacher-content{gap:13px;padding:15px 12px 26px}
          .teacher-intro{align-items:flex-start;flex-direction:column;gap:11px;padding:17px;border-radius:14px}
          .teacher-intro h1{font-size:clamp(20px,5.3vw,25px)}.teacher-intro p{font-size:12px}.teacher-live{padding:6px 10px}
          .teacher-kpi-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:9px}
          .teacher-kpi-card{min-height:86px;gap:9px;padding:11px;border-radius:14px}
          .teacher-kpi-icon{width:40px;height:40px;min-width:40px;border-radius:11px;font-size:19px}
          .teacher-kpi-card p{margin-bottom:5px;font-size:10px}.teacher-kpi-card strong{font-size:clamp(15px,4vw,19px);overflow-wrap:anywhere}
          .teacher-section-eyebrow{margin:0 0 2px}
          .teacher-mobile-actions>div>div{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
          .teacher-mobile-action{min-height:58px;gap:8px;padding:9px;border-radius:11px}
          .teacher-mobile-action svg{width:20px;height:20px}
        }
        @media(max-width:639px){.teacher-mobile-actions{display:grid;gap:8px}}
        @media(max-width:390px){.teacher-topbar{grid-template-columns:32px 39px minmax(0,1fr) 32px;gap:6px;padding-inline:8px}.teacher-topbar-crest{width:39px;height:45px}.teacher-kpi-card{gap:7px;padding:9px}.teacher-kpi-icon{width:35px;height:35px;min-width:35px;font-size:17px}.teacher-kpi-card p{font-size:9px}}
      `}</style>
    </div>
  );
};

export default TeacherDashboard;
