import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import { attendanceAPI, questionBankAPI, studentAPI, teacherAPI } from '../services/api';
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
const emptyBankQuestion = {
  subject: 'Mathematics',
  standard: '1',
  question_type: 'short_answer',
  options: ['', ''],
  question_text: '',
  correct_answer: '',
  points: 1,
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
  const [bankQuestions, setBankQuestions]   = useState([]);
  const [bankSearch, setBankSearch]         = useState('');
  const [bankSubject, setBankSubject]       = useState('All');
  const [bankType, setBankType]             = useState('All');
  const [selectedBankIds, setSelectedBankIds] = useState([]);
  const [bankLoading, setBankLoading]       = useState(true);
  const [bankError, setBankError]           = useState('');
  const [bankDialog, setBankDialog]         = useState(null);
  const [bankForm, setBankForm]             = useState(emptyBankQuestion);
  const [bankSaving, setBankSaving]         = useState(false);
  const [paperOpen, setPaperOpen]           = useState(false);
  const [paperTitle, setPaperTitle]         = useState('End of Term Examination');
  const [paperDuration, setPaperDuration]   = useState('2 hours');
  const [cardQbSubject, setCardQbSubject]   = useState('');
  const [cardQbViewed, setCardQbViewed]     = useState(false);

  const showToast = (type, msg) => {
    setToast({ type, msg });
    setTimeout(() => setToast(null), 3500);
  };

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [studentsResult, classResult, attendanceResult, questionBankResult] = await Promise.allSettled([
        studentAPI.getAll(),
        user?.id ? teacherAPI.getStudents(user.id) : Promise.resolve({ data: { students: [], class_assignment: null } }),
        attendanceAPI.getToday(),
        questionBankAPI.getAll(),
      ]);

      const errors = [];
      if (questionBankResult.status === 'fulfilled') {
        const questions = questionBankResult.value.data?.questions || [];
        setBankQuestions(questions);
        setSelectedBankIds((current) => current.filter((id) => questions.some((question) => String(question.id) === id)));
        setBankError('');
      } else {
        setBankQuestions([]);
        setBankError(questionBankResult.reason?.response?.data?.error || 'Question bank could not be loaded.');
        errors.push('Question bank could not be loaded.');
      }
      setBankLoading(false);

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

  const bankSubjects = useMemo(() => [...new Set(bankQuestions.map((question) => question.subject))].sort(), [bankQuestions]);
  const filteredBankQuestions = useMemo(() => {
    const term = bankSearch.trim().toLowerCase();
    return bankQuestions.filter((question) => (
      (!term || `${question.subject} ${question.question_text}`.toLowerCase().includes(term)) &&
      (bankSubject === 'All' || question.subject === bankSubject) &&
      (bankType === 'All' || question.question_type === bankType)
    ));
  }, [bankQuestions, bankSearch, bankSubject, bankType]);
  const selectedBankQuestions = bankQuestions.filter((question) => selectedBankIds.includes(String(question.id)));
  const selectedBankMarks = selectedBankQuestions.reduce((total, question) => total + Number(question.points || 0), 0);
  const allBankResultsSelected = filteredBankQuestions.length > 0 &&
    filteredBankQuestions.every((question) => selectedBankIds.includes(String(question.id)));

  const cardQbQuestions = useMemo(() => {
    if (!cardQbSubject) return [];
    return bankQuestions.filter((q) => q.subject === cardQbSubject);
  }, [bankQuestions, cardQbSubject]);

  const toggleBankQuestion = (id) => {
    const questionId = String(id);
    setSelectedBankIds((current) => current.includes(questionId)
      ? current.filter((selectedId) => selectedId !== questionId)
      : [...current, questionId]);
  };
  const toggleAllBankResults = () => {
    setSelectedBankIds((current) => allBankResultsSelected
      ? current.filter((id) => !filteredBankQuestions.some((question) => String(question.id) === id))
      : [...new Set([...current, ...filteredBankQuestions.map((question) => String(question.id))])]);
  };
  const openAddBankQuestion = () => {
    setBankForm({ ...emptyBankQuestion, options: [...emptyBankQuestion.options] });
    setBankDialog({ mode: 'add' });
  };
  const openEditBankQuestion = (question) => {
    setBankForm({
      subject: question.subject,
      standard: String(question.standard),
      question_type: question.question_type,
      options: Array.isArray(question.options) && question.options.length
        ? [...question.options, '', ''].slice(0, Math.max(2, question.options.length))
        : ['', ''],
      question_text: question.question_text,
      correct_answer: question.correct_answer || '',
      points: question.points,
    });
    setBankDialog({ mode: 'edit', question });
  };
  const saveBankQuestion = async (event) => {
    event.preventDefault();
    setBankError('');
    const payload = {
      ...bankForm,
      subject: bankForm.subject.trim(),
      standard: Number(bankForm.standard),
      question_type: bankForm.question_type,
      options: bankForm.question_type === 'multiple_choice'
        ? bankForm.options.map((option) => option.trim()).filter(Boolean)
        : [],
      question_text: bankForm.question_text.trim(),
      correct_answer: bankForm.correct_answer.trim(),
      points: Number(bankForm.points),
    };

    try {
      setBankSaving(true);
      if (bankDialog.mode === 'edit') {
        const response = await questionBankAPI.update(bankDialog.question.id, payload);
        setBankQuestions((current) => current.map((question) => (
          question.id === bankDialog.question.id ? response.data.question : question
        )));
        showToast('success', 'Question updated.');
      } else {
        const response = await questionBankAPI.create(payload);
        setBankQuestions((current) => [response.data.question, ...current]);
        showToast('success', 'Question added to the bank.');
      }
      setBankDialog(null);
    } catch (error) {
      setBankError(error.response?.data?.error || 'Could not save this question.');
    } finally {
      setBankSaving(false);
    }
  };
  const removeBankQuestion = async (question) => {
    if (!window.confirm('Delete this question?')) return;
    setBankError('');
    try {
      await questionBankAPI.delete(question.id);
      setBankQuestions((current) => current.filter((item) => item.id !== question.id));
      setSelectedBankIds((current) => current.filter((id) => id !== String(question.id)));
      showToast('success', 'Question deleted.');
    } catch (error) {
      setBankError(error.response?.data?.error || 'Could not delete this question.');
    }
  };
  const printSelectedQuestions = () => {
    const printWindow = window.open('', '_blank', 'width=900,height=700');
    if (!printWindow) {
      setBankError('Allow pop-ups for this site to print the question paper.');
      return;
    }
    const subjectNames = [...new Set(selectedBankQuestions.map((question) => question.subject))].join(', ');
    const questionMarkup = selectedBankQuestions.map((question, index) => {
      const options = question.question_type === 'multiple_choice'
        ? `<ol class="options">${(question.options || []).map((option) => `<li>${escapeHtml(option)}</li>`).join('')}</ol>`
        : '<div class="answer-lines"><span></span><span></span><span></span></div>';
      return `<article class="question"><div class="question-title"><strong>${index + 1}. ${escapeHtml(question.question_text)}</strong><span>[${escapeHtml(question.points)}]</span></div>${options}</article>`;
    }).join('');

    printWindow.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(paperTitle)}</title>
      <style>@page{size:A4;margin:18mm}*{box-sizing:border-box}body{font:12px Arial,sans-serif;color:#111}
      h1,h2,p{text-align:center}.meta{border-bottom:1px solid #222;padding:12px 0;line-height:1.8}
      .question{margin:18px 0;break-inside:avoid}.question-title{display:flex;justify-content:space-between;gap:16px;line-height:1.5}
      .options{display:grid;grid-template-columns:1fr 1fr;gap:8px 24px;margin-top:10px}
      .answer-lines{display:grid;gap:18px;margin:12px 0}.answer-lines span{border-bottom:1px solid #bbb}
      </style></head><body><h1>${escapeHtml(paperTitle)}</h1><h2>${escapeHtml(subjectNames)}</h2>
      <div class="meta">Class: __________________ &nbsp; Date: ______________<br>Duration: ${escapeHtml(paperDuration)} &nbsp; Total Marks: ${selectedBankMarks}</div>
      <p>Answer all questions.</p><ol>${questionMarkup}</ol><p>END OF PAPER</p></body></html>`);
    printWindow.document.close();
    printWindow.focus();
    setTimeout(() => printWindow.print(), 250);
  };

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
    <div className="min-h-screen bg-gray-50 flex items-center justify-center">
      <div className="text-center">
        <div className="w-10 h-10 border-4 border-[#0B2A66] border-t-transparent rounded-full animate-spin mx-auto mb-3" />
        <p className="text-sm text-gray-500">Loading dashboard…</p>
      </div>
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

          {/* Stat row — 4 inline pills */}
          <div className="grid grid-cols-2 gap-2">
            {[
              { label: 'Total students', value: allStudents.length,           accent: 'border-l-blue-400' },
              { label: 'Present today',  value: teacherSnapshot.presentToday, accent: 'border-l-emerald-400' },
              { label: 'Absent today',   value: teacherSnapshot.absentToday,  accent: 'border-l-red-400' },
              { label: 'My classes',     value: teacherSnapshot.classCount,   accent: 'border-l-sky-400' },
            ].map((s) => (
              <div key={s.label} className={`bg-white rounded-2xl border border-blue-100 border-l-4 ${s.accent} px-4 py-3 shadow-sm`}>
                <p className="text-[10px] font-semibold text-slate-400 uppercase tracking-wide">{s.label}</p>
                <strong className="mt-1 block text-2xl font-black text-[#071E55]">{s.value ?? '—'}</strong>
              </div>
            ))}
          </div>

          {/* Quick Actions */}
          <div className="bg-white rounded-2xl border border-blue-100 shadow-sm overflow-hidden">
            <div className="bg-gradient-to-r from-[#06285b] to-[#075ccb] px-4 py-3">
              <p className="text-[9px] font-bold uppercase tracking-[0.16em] text-blue-200">Teaching workspace</p>
              <h2 className="mt-0.5 text-sm font-black text-white">Quick Actions</h2>
            </div>
            <div className="divide-y divide-slate-100">
              {[
                { label: 'Add Student',   sub: 'Register a new learner',           path: '/add-student'  },
                { label: 'Add Grades',    sub: 'Enter and update results',          path: '/grades'       },
                { label: 'Attendance',    sub: 'Mark today\'s register',            path: '/attendance'   },
                { label: 'Question Bank', sub: 'Browse and manage questions',       path: '/question-bank'},
              ].map((item) => (
                <Link key={item.label} to={item.path}
                  className="flex items-center justify-between px-4 py-3.5 hover:bg-blue-50 transition">
                  <div>
                    <p className="text-[13px] font-bold text-[#071E55]">{item.label}</p>
                    <p className="text-[11px] text-slate-400 mt-0.5">{item.sub}</p>
                  </div>
                  <span className="text-slate-300 text-lg ml-3">›</span>
                </Link>
              ))}
            </div>
          </div>

          {/* Question Bank */}
          <div className="bg-white rounded-2xl border border-blue-100 shadow-sm overflow-hidden">
            <div className="bg-gradient-to-r from-[#06285b] to-[#075ccb] px-4 py-3">
              <p className="text-[9px] font-bold uppercase tracking-[0.16em] text-blue-200">Assessment resources</p>
              <h2 className="mt-0.5 text-sm font-black text-white">Question Bank</h2>
            </div>

            <div className="grid grid-cols-2 divide-x divide-slate-100 border-b border-slate-100">
              <div className="px-4 py-3">
                <p className="text-[10px] font-semibold text-slate-400 uppercase tracking-wide">Questions</p>
                <strong className="mt-1 block text-2xl font-black text-[#071E55]">{bankQuestions.length}</strong>
              </div>
              <div className="px-4 py-3">
                <p className="text-[10px] font-semibold text-slate-400 uppercase tracking-wide">Subjects</p>
                <strong className="mt-1 block text-2xl font-black text-[#071E55]">{bankSubjects.length}</strong>
              </div>
            </div>

            <div className="p-3 space-y-2">
              <div className="flex gap-2">
                <select
                  value={cardQbSubject}
                  onChange={(e) => { setCardQbSubject(e.target.value); setCardQbViewed(false); }}
                  className="flex-1 h-10 rounded-xl border border-slate-200 bg-[#f8fbff] px-3 text-[12px] font-semibold text-slate-700 focus:outline-none focus:border-[#075ccb]"
                >
                  <option value="">Select a subject…</option>
                  {bankSubjects.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
                <button
                  type="button"
                  disabled={!cardQbSubject}
                  onClick={() => setCardQbViewed(true)}
                  className="h-10 rounded-xl bg-[#075ccb] disabled:opacity-40 text-white px-5 text-[12px] font-black"
                >
                  View
                </button>
              </div>

              {cardQbViewed && cardQbSubject && (
                <div className="rounded-xl border border-slate-200 overflow-hidden">
                  <div className="flex items-center justify-between bg-slate-50 px-3 py-2 border-b border-slate-200">
                    <span className="text-[12px] font-black text-[#071E55]">{cardQbSubject}</span>
                    <span className="text-[10px] font-bold text-[#075ccb]">
                      {cardQbQuestions.length} question{cardQbQuestions.length !== 1 ? 's' : ''}
                    </span>
                  </div>
                  {bankLoading && <p className="text-[11px] text-slate-400 text-center py-4">Loading…</p>}
                  {!bankLoading && cardQbQuestions.length === 0 && (
                    <p className="text-[11px] text-slate-400 text-center py-4">No questions for this subject.</p>
                  )}
                  {!bankLoading && cardQbQuestions.length > 0 && (
                    <ol className="bg-white divide-y divide-slate-100 px-3 py-1">
                      {cardQbQuestions.map((q, i) => (
                        <li key={q.id} className="flex items-start gap-2 py-2.5">
                          <span className="shrink-0 w-5 text-[10px] font-black text-slate-400 pt-0.5">{i + 1}.</span>
                          <span className={`shrink-0 mt-0.5 rounded-full px-1.5 py-0.5 text-[9px] font-black leading-none ${
                            q.question_type === 'multiple_choice' ? 'bg-sky-100 text-sky-700' : 'bg-amber-100 text-amber-700'
                          }`}>{q.question_type === 'multiple_choice' ? 'MCQ' : 'SA'}</span>
                          <span className="text-[12px] text-slate-800 leading-relaxed">{q.question_text}</span>
                        </li>
                      ))}
                    </ol>
                  )}
                  <div className="bg-slate-50 border-t border-slate-100 px-3 py-2 text-center">
                    <Link to="/question-bank" className="text-[11px] font-black text-[#075ccb]">
                      Open full question bank →
                    </Link>
                  </div>
                </div>
              )}

              {!cardQbViewed && (
                <Link to="/question-bank"
                  className="flex items-center justify-center w-full h-10 rounded-xl bg-[#075ccb] text-white text-[12px] font-black">
                  Open Question Bank →
                </Link>
              )}
            </div>
          </div>

          {/* Attendance */}
          <div className="bg-white rounded-2xl border border-blue-100 shadow-sm overflow-hidden">
            <div className="bg-gradient-to-r from-[#06285b] to-[#075ccb] px-4 py-3">
              <p className="text-[9px] font-bold uppercase tracking-[0.16em] text-blue-200">Daily register</p>
              <h2 className="mt-0.5 text-sm font-black text-white">Attendance</h2>
            </div>
            <div className="grid grid-cols-2 divide-x divide-slate-100 border-b border-slate-100">
              <div className="px-4 py-3">
                <p className="text-[10px] font-semibold text-emerald-500 uppercase tracking-wide">Present</p>
                <strong className="mt-1 block text-2xl font-black text-emerald-600">{teacherSnapshot.presentToday ?? '—'}</strong>
              </div>
              <div className="px-4 py-3">
                <p className="text-[10px] font-semibold text-red-400 uppercase tracking-wide">Absent</p>
                <strong className="mt-1 block text-2xl font-black text-red-500">{teacherSnapshot.absentToday ?? '—'}</strong>
              </div>
            </div>
            <div className="p-3">
              <Link to="/attendance"
                className="flex items-center justify-center w-full h-10 rounded-xl bg-[#075ccb] text-white text-[12px] font-black">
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

        <section id="teacher-question-bank" className="teacher-question-bank space-y-4 rounded-2xl border border-blue-100 bg-white p-4 shadow-sm sm:p-5">
          <div className="teacher-qb-header flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="teacher-qb-eyebrow text-[10px] font-bold uppercase tracking-[.18em] text-[#078CF0]">Assessment resources</p>
              <h2 className="teacher-qb-title mt-1 text-lg font-extrabold text-[#071E55]">Question Bank</h2>
              <p className="teacher-qb-description mt-1 text-xs text-gray-500">Search, maintain and select questions for a printable paper.</p>
            </div>
            <div className="teacher-qb-header-actions flex flex-wrap gap-2">
              <Link to="/question-bank" className="teacher-qb-link inline-flex items-center justify-center rounded-xl border border-blue-200 px-3 py-2 text-xs font-bold text-[#0B2A66] hover:bg-blue-50">
                Open full question bank
              </Link>
              <button type="button" onClick={openAddBankQuestion} className="teacher-qb-add inline-flex items-center justify-center gap-2 rounded-xl bg-[#0B2A66] px-3 py-2 text-xs font-bold text-white transition hover:bg-[#078CF0]">
                <span aria-hidden="true">＋</span> Add Question
              </button>
            </div>
          </div>

          <div className="teacher-qb-stats grid grid-cols-2 gap-3 xl:grid-cols-4">
            {[
              ['Total Questions', bankQuestions.length],
              ['Subjects', bankSubjects.length],
              ['Selected Questions', selectedBankQuestions.length],
              ['Selected Marks', selectedBankMarks],
            ].map(([label, value]) => (
              <div key={label} className="teacher-qb-stat rounded-xl border border-slate-100 bg-slate-50/70 p-3">
                <p className="teacher-qb-stat-label text-[10px] font-semibold text-slate-500">{label}</p>
                <strong className="teacher-qb-stat-value mt-1 block text-xl font-extrabold text-[#0B2A66]">{value}</strong>
              </div>
            ))}
          </div>

          {bankError && (
            <div role="alert" className="teacher-qb-error flex flex-col gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 sm:flex-row sm:items-center sm:justify-between">
              <span>{bankError}</span>
              <button type="button" onClick={load} className="self-start font-bold underline sm:self-auto">Retry loading</button>
            </div>
          )}

          <div className="teacher-qb-filter-row grid gap-3 rounded-xl bg-slate-50 p-3 sm:grid-cols-[minmax(0,1fr)_180px_180px_auto] sm:items-end">
            <label className="teacher-qb-control text-[11px] font-bold text-slate-600">
              Search
              <input value={bankSearch} onChange={(event) => setBankSearch(event.target.value)} placeholder="Search subject or question..."
                className="teacher-qb-field mt-1 block w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-normal text-slate-800 outline-none focus:border-[#078CF0]" />
            </label>
            <label className="teacher-qb-control text-[11px] font-bold text-slate-600">
              Subject
              <select value={bankSubject} onChange={(event) => setBankSubject(event.target.value)}
                className="teacher-qb-field mt-1 block w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-normal text-slate-800">
                <option value="All">All subjects</option>
                {bankSubjects.map((item) => <option key={item}>{item}</option>)}
              </select>
            </label>
            <label className="teacher-qb-control text-[11px] font-bold text-slate-600">
              Question type
              <select value={bankType} onChange={(event) => setBankType(event.target.value)}
                className="teacher-qb-field mt-1 block w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-normal text-slate-800">
                <option value="All">All types</option>
                <option value="multiple_choice">Multiple choice</option>
                <option value="short_answer">Short answer</option>
              </select>
            </label>
            <button type="button" onClick={() => { setBankSearch(''); setBankSubject('All'); setBankType('All'); }}
              className="teacher-qb-reset rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100">
              Reset filters
            </button>
          </div>

          <div className="teacher-qb-table overflow-hidden rounded-xl border border-slate-200">
            <div className="teacher-qb-table-heading flex flex-col gap-2 border-b border-slate-200 bg-white px-3 py-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-xs text-slate-600"><strong className="text-[#0B2A66]">{filteredBankQuestions.length}</strong> questions match</p>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={toggleAllBankResults} disabled={!filteredBankQuestions.length}
                  className="teacher-qb-select rounded-lg border border-slate-200 px-3 py-2 text-[11px] font-bold text-slate-700 disabled:opacity-50">
                  {allBankResultsSelected ? 'Deselect results' : 'Select all results'}
                </button>
                <button type="button" onClick={() => setPaperOpen(true)} disabled={!selectedBankQuestions.length}
                  className="teacher-qb-create-paper rounded-lg bg-[#0B2A66] px-3 py-2 text-[11px] font-bold text-white disabled:cursor-not-allowed disabled:opacity-50">
                  Create question paper
                </button>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="teacher-qb-grid w-full min-w-[760px] text-left text-xs">
                <thead className="bg-blue-50 text-[10px] uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="w-10 px-3 py-3"><input type="checkbox" checked={allBankResultsSelected} onChange={toggleAllBankResults} aria-label="Select all matching questions" /></th>
                    <th className="px-3 py-3">Subject / Class</th>
                    <th className="px-3 py-3">Question</th>
                    <th className="px-3 py-3">Type</th>
                    <th className="px-3 py-3">Marks</th>
                    <th className="px-3 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredBankQuestions.map((question) => (
                    <tr key={question.id} className="align-top hover:bg-blue-50/40">
                      <td className="px-3 py-3">
                        <input type="checkbox" checked={selectedBankIds.includes(String(question.id))}
                          onChange={() => toggleBankQuestion(question.id)} aria-label={`Select question ${question.id}`} />
                      </td>
                      <td className="px-3 py-3">
                        <strong className="block text-slate-800">{question.subject}</strong>
                        <span className="mt-1 block text-[10px] text-slate-500">Standard {question.standard}</span>
                        {question.is_shared && <span className="mt-1 inline-block rounded-full bg-blue-50 px-2 py-0.5 text-[9px] font-bold text-blue-700">Shared</span>}
                      </td>
                      <td className="max-w-[420px] whitespace-pre-wrap px-3 py-3 leading-relaxed text-slate-700">{question.question_text}</td>
                      <td className="px-3 py-3">
                        <span className="teacher-qb-tag rounded-full bg-sky-50 px-2.5 py-1 font-bold text-sky-800">
                          {question.question_type === 'multiple_choice' ? 'Multiple choice' : 'Short answer'}
                        </span>
                      </td>
                      <td className="px-3 py-3 font-bold text-slate-700">{question.points}</td>
                      <td className="px-3 py-3">
                        <div className="flex justify-end gap-2">
                          {!question.is_shared && <>
                            <button type="button" onClick={() => openEditBankQuestion(question)} title="Edit question"
                              className="teacher-qb-edit rounded-lg border border-amber-200 px-2.5 py-1.5 font-bold text-amber-800 hover:bg-amber-50">Edit</button>
                            <button type="button" onClick={() => removeBankQuestion(question)} title="Delete question"
                              className="teacher-qb-delete rounded-lg border border-red-200 px-2.5 py-1.5 font-bold text-red-700 hover:bg-red-50">Delete</button>
                          </>}
                        </div>
                      </td>
                    </tr>
                  ))}
                  {!filteredBankQuestions.length && (
                    <tr><td colSpan="6" className="teacher-qb-empty px-4 py-10 text-center text-slate-500">
                      <strong className="block text-sm">{bankLoading ? 'Loading questions…' : 'No questions found'}</strong>
                      {!bankLoading && <span className="mt-1 block text-xs">Try changing the search or filters, or add a question.</span>}
                    </td></tr>
                  )}
                </tbody>
              </table>
            </div>
            <div className="teacher-qb-footer border-t border-slate-100 px-3 py-2 text-[10px] text-slate-500">
              Showing {filteredBankQuestions.length} of {bankQuestions.length} questions · Selected: <strong>{selectedBankQuestions.length}</strong>
            </div>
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

      {bankDialog && (
        <div className="teacher-qb-modal-backdrop fixed inset-0 z-[110] flex items-end justify-center bg-slate-950/60 p-0 sm:items-center sm:p-4"
          onMouseDown={(event) => event.target === event.currentTarget && setBankDialog(null)}>
          <form role="dialog" aria-modal="true" aria-labelledby="bank-dialog-title" onSubmit={saveBankQuestion}
            className="teacher-qb-modal max-h-[94dvh] w-full max-w-2xl overflow-y-auto rounded-t-2xl bg-white p-4 shadow-2xl sm:rounded-2xl sm:p-6">
            <div className="mb-5 flex items-start justify-between gap-4">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[.16em] text-[#078CF0]">Question Bank</p>
                <h2 id="bank-dialog-title" className="mt-1 text-lg font-extrabold text-[#071E55]">
                  {bankDialog.mode === 'edit' ? 'Edit Question' : 'Add New Question'}
                </h2>
                <p className="mt-1 text-xs text-slate-500">Choose a subject, class and supported question type.</p>
              </div>
              <button type="button" onClick={() => setBankDialog(null)} aria-label="Close question form"
                className="rounded-lg px-2 py-1 text-xl leading-none text-slate-500 hover:bg-slate-100">×</button>
            </div>

            {bankError && <p role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{bankError}</p>}

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-xs font-bold text-slate-700">
                Subject
                <input required maxLength="120" value={bankForm.subject}
                  onChange={(event) => setBankForm({ ...bankForm, subject: event.target.value })}
                  className="mt-1 block w-full rounded-lg border border-slate-200 px-3 py-2.5 font-normal outline-none focus:border-[#078CF0]" />
              </label>
              <label className="text-xs font-bold text-slate-700">
                Standard
                <select required value={bankForm.standard}
                  onChange={(event) => setBankForm({ ...bankForm, standard: event.target.value })}
                  className="mt-1 block w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 font-normal">
                  {Array.from({ length: 8 }, (_, index) => String(index + 1)).map((standard) => (
                    <option key={standard} value={standard}>Standard {standard}</option>
                  ))}
                </select>
              </label>
              <label className="text-xs font-bold text-slate-700">
                Question type
                <select required value={bankForm.question_type}
                  onChange={(event) => setBankForm({ ...bankForm, question_type: event.target.value })}
                  className="mt-1 block w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 font-normal">
                  <option value="short_answer">Short answer</option>
                  <option value="multiple_choice">Multiple choice</option>
                </select>
              </label>
              <label className="text-xs font-bold text-slate-700">
                Marks
                <input type="number" min="1" max="100" step="1" required value={bankForm.points}
                  onChange={(event) => setBankForm({ ...bankForm, points: event.target.value })}
                  className="mt-1 block w-full rounded-lg border border-slate-200 px-3 py-2.5 font-normal" />
              </label>
              <label className="text-xs font-bold text-slate-700 sm:col-span-2">
                Question
                <textarea required maxLength="5000" rows="3" value={bankForm.question_text}
                  onChange={(event) => setBankForm({ ...bankForm, question_text: event.target.value })}
                  className="mt-1 block w-full resize-y rounded-lg border border-slate-200 px-3 py-2.5 font-normal outline-none focus:border-[#078CF0]" />
              </label>
              {bankForm.question_type === 'multiple_choice' && (
                <div className="sm:col-span-2">
                  <p className="mb-2 text-xs font-bold text-slate-700">Answer options</p>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {bankForm.options.map((option, index) => (
                      <div key={index} className="flex items-center gap-2">
                        <input required maxLength="500" value={option} aria-label={`Answer option ${index + 1}`}
                          onChange={(event) => setBankForm({
                            ...bankForm,
                            options: bankForm.options.map((current, optionIndex) => optionIndex === index ? event.target.value : current),
                          })}
                          className="min-w-0 flex-1 rounded-lg border border-slate-200 px-3 py-2.5 text-xs outline-none focus:border-[#078CF0]" />
                        <button type="button" disabled={bankForm.options.length <= 2}
                          onClick={() => setBankForm({ ...bankForm, options: bankForm.options.filter((_, optionIndex) => optionIndex !== index) })}
                          aria-label={`Remove answer option ${index + 1}`}
                          className="rounded-md px-2 py-1 text-sm text-red-600 disabled:opacity-30">×</button>
                      </div>
                    ))}
                  </div>
                  <button type="button" disabled={bankForm.options.length >= 6}
                    onClick={() => setBankForm({ ...bankForm, options: [...bankForm.options, ''] })}
                    className="mt-2 text-xs font-bold text-[#0B2A66] disabled:opacity-40">＋ Add option</button>
                </div>
              )}
              <label className="text-xs font-bold text-slate-700 sm:col-span-2">
                Correct answer / marking guide
                <textarea rows="2" maxLength="5000" value={bankForm.correct_answer}
                  onChange={(event) => setBankForm({ ...bankForm, correct_answer: event.target.value })}
                  className="mt-1 block w-full resize-y rounded-lg border border-slate-200 px-3 py-2.5 font-normal outline-none focus:border-[#078CF0]" />
              </label>
            </div>

            <div className="mt-5 flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
              <button type="button" onClick={() => setBankDialog(null)}
                className="rounded-lg border border-slate-200 px-4 py-2.5 text-xs font-bold text-slate-600">Cancel</button>
              <button type="submit" disabled={bankSaving}
                className="rounded-lg bg-[#0B2A66] px-4 py-2.5 text-xs font-bold text-white disabled:opacity-50">
                {bankSaving ? 'Saving…' : bankDialog.mode === 'edit' ? 'Save Changes' : 'Add Question'}
              </button>
            </div>
          </form>
        </div>
      )}

      {paperOpen && (
        <div className="teacher-qb-modal-backdrop fixed inset-0 z-[110] flex items-end justify-center bg-slate-950/60 p-0 sm:items-center sm:p-4"
          onMouseDown={(event) => event.target === event.currentTarget && setPaperOpen(false)}>
          <div role="dialog" aria-modal="true" aria-labelledby="paper-dialog-title"
            className="teacher-qb-modal max-h-[94dvh] w-full max-w-2xl overflow-y-auto rounded-t-2xl bg-white p-4 shadow-2xl sm:rounded-2xl sm:p-6">
            <div className="mb-4 flex items-start justify-between gap-4">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[.16em] text-[#078CF0]">Paper builder</p>
                <h2 id="paper-dialog-title" className="mt-1 text-lg font-extrabold text-[#071E55]">Question Paper Preview</h2>
                <p className="mt-1 text-xs text-slate-500">Review the selected questions before printing.</p>
              </div>
              <button type="button" onClick={() => setPaperOpen(false)} aria-label="Close paper preview"
                className="rounded-lg px-2 py-1 text-xl leading-none text-slate-500 hover:bg-slate-100">×</button>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-xs font-bold text-slate-700">Examination title
                <input value={paperTitle} onChange={(event) => setPaperTitle(event.target.value)}
                  className="mt-1 block w-full rounded-lg border border-slate-200 px-3 py-2.5 font-normal" />
              </label>
              <label className="text-xs font-bold text-slate-700">Duration
                <input value={paperDuration} onChange={(event) => setPaperDuration(event.target.value)}
                  className="mt-1 block w-full rounded-lg border border-slate-200 px-3 py-2.5 font-normal" />
              </label>
            </div>

            <div className="teacher-qb-paper-preview my-4 max-h-[42vh] overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-4">
              <h3 className="text-center text-base font-extrabold text-[#071E55]">{paperTitle || 'Untitled examination'}</h3>
              <p className="mt-1 text-center text-xs text-slate-500">
                {[...new Set(selectedBankQuestions.map((question) => question.subject))].join(' / ')}
              </p>
              <div className="mt-3 flex justify-between border-y border-slate-300 py-2 text-[10px] text-slate-600">
                <span>Duration: {paperDuration}</span><strong>Total: {selectedBankMarks} marks</strong>
              </div>
              <ol className="mt-3 space-y-4 pl-5 text-xs leading-relaxed text-slate-800">
                {selectedBankQuestions.map((question) => (
                  <li key={question.id} className="pl-1">
                    <div className="flex justify-between gap-3"><span>{question.question_text}</span><strong className="shrink-0">[{question.points}]</strong></div>
                    {question.question_type === 'multiple_choice' && (
                      <ul className="mt-2 grid gap-1 pl-4 sm:grid-cols-2">
                        {(question.options || []).map((option, index) => <li key={index}>{option}</li>)}
                      </ul>
                    )}
                  </li>
                ))}
              </ol>
              <p className="mt-5 text-center text-[10px] font-bold tracking-widest text-slate-500">END OF PAPER</p>
            </div>

            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button type="button" onClick={() => setPaperOpen(false)}
                className="rounded-lg border border-slate-200 px-4 py-2.5 text-xs font-bold text-slate-600">Close</button>
              <button type="button" onClick={printSelectedQuestions}
                className="rounded-lg bg-[#0B2A66] px-4 py-2.5 text-xs font-bold text-white">Print / Save as PDF</button>
            </div>
          </div>
        </div>
      )}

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
