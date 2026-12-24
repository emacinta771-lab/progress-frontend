import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getSelectedTerm, studentAPI } from '../services/api';
import TeacherNav from './TeacherNav';
import { useAuth } from '../context/AuthContext';

// ── Export helpers ────────────────────────────────────────────────────────────
const buildTableRows = (students) =>
  students.map((s, i) => {
    const name  = [s.first_name, s.middle_name, s.last_name].filter(Boolean).join(' ');
    const dob   = s.date_of_birth ? new Date(s.date_of_birth).toLocaleDateString('en-GB') : 'N/A';
    const cls   = s.current_standard ? `Std ${s.current_standard}${s.current_class ? ` ${s.current_class}` : ''}` : 'N/A';
    return `
      <tr>
        <td>${i + 1}</td>
        <td>${s.lin_code || s.student_code || s.student_id || 'N/A'}</td>
        <td>${name || 'N/A'}</td>
        <td>${dob}</td>
        <td>${s.age || 'N/A'}</td>
        <td>${s.gender || 'N/A'}</td>
        <td>${s.village || 'N/A'}</td>
        <td>${s.district || 'N/A'}</td>
        <td>${cls}</td>
        <td>${s.academic_year || 'N/A'}</td>
        <td>${s.parent_name || 'N/A'}</td>
        <td>${s.parent_phone || 'N/A'}</td>
        <td>${s.enrollment_status || 'Active'}</td>
      </tr>`;
  }).join('');

const buildExportDoc = (students) => `
  <html><head><meta charset="utf-8"/><title>Learner List</title>
  <style>
    @page { size: A4 landscape; margin: 12mm; }
    body { font-family: Arial, sans-serif; color: #111; background: #fff;
           -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .doc-header { background: linear-gradient(135deg,#071e55 0%,#075ccb 100%);
                  color:#fff; padding:12px 16px; border-radius:6px; margin-bottom:14px; }
    .doc-header h1 { font-size:20px; font-weight:900; margin:0 0 2px; }
    .doc-header p  { font-size:10px; color:#b8d4f8; margin:0; }
    table { width:100%; border-collapse:collapse; font-size:10px; table-layout:fixed; }
    th,td { border:1px solid #c8d8f0; padding:6px 5px; text-align:left;
            word-wrap:break-word; vertical-align:top; }
    th { background:#f0f6ff; color:#071e55; font-weight:900;
         text-transform:uppercase; font-size:8px; letter-spacing:.06em; }
    tr:nth-child(even) td { background:#f8fbff; }
  </style></head>
  <body>
    <div class="doc-header">
      <h1>Progress Primary School — Learner List</h1>
      <p>Generated on ${new Date().toLocaleString('en-GB')} · Total learners: ${students.length}</p>
    </div>
    <table>
      <thead><tr>
        <th>#</th><th>LIN Code</th><th>Name</th><th>DOB</th><th>Age</th>
        <th>Gender</th><th>Village</th><th>District</th><th>Class</th>
        <th>Acad. Year</th><th>Parent/Guardian</th><th>Parent Phone</th><th>Status</th>
      </tr></thead>
      <tbody>${buildTableRows(students)}</tbody>
    </table>
  </body></html>`;

// ── Status badge ──────────────────────────────────────────────────────────────
const StatusBadge = ({ status }) => {
  const map = {
    Active:      'bg-emerald-50 text-emerald-700 border-emerald-200',
    Graduated:   'bg-blue-50 text-blue-700 border-blue-200',
    Transferred: 'bg-amber-50 text-amber-700 border-amber-200',
  };
  return (
    <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-black border
      ${map[status] ?? 'bg-red-50 text-red-600 border-red-200'}`}>
      {status || 'Active'}
    </span>
  );
};

// ── Main component ────────────────────────────────────────────────────────────
const StudentList = ({ embedded = false, role = null }) => {
  const { user } = useAuth();
  const accountantView = role === 'accountant' || user?.role === 'accountant';
  const [students,     setStudents]     = useState([]);
  const [loading,      setLoading]      = useState(true);
  const [error,        setError]        = useState('');
  const [searchTerm,   setSearchTerm]   = useState('');
  const [pendingDelete,setPendingDelete]= useState(null);
  const [deleting,     setDeleting]     = useState(false);
  const [selectedStudent, setSelectedStudent] = useState(null);
  const [detailsLoading, setDetailsLoading] = useState(false);

  const openStudentDetails = async (student) => {
    setSelectedStudent(student);
    setDetailsLoading(true);
    try {
      const response = await studentAPI.getById(student.student_id || student.id);
      setSelectedStudent({
        ...(response.data?.student || student),
        total_fees: student.total_fees ?? response.data?.student?.total_fees,
        amount_paid: student.amount_paid ?? response.data?.student?.amount_paid,
        outstanding_balance: student.outstanding_balance ?? response.data?.student?.outstanding_balance
      });
    } catch {
      setSelectedStudent(student);
    } finally {
      setDetailsLoading(false);
    }
  };

  const formatDate = (value) => {
    if (!value) return '—';
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? '—' : date.toLocaleDateString('en-GB');
  };

  const detailValue = (value) => value === null || value === undefined || value === '' ? '—' : value;
  const getBalance = (student) => {
    const outstanding = Number.parseFloat(student?.outstanding_balance);
    if (Number.isFinite(outstanding)) return Math.max(outstanding, 0);
    const total = Number.parseFloat(student?.total_fees) || 0;
    const paid = Number.parseFloat(student?.amount_paid) || 0;
    return Math.max(total - paid, 0);
  };

  /* ── data ── */
  const fetchAll = async () => {
    setLoading(true);
    try {
      const r = accountantView
        ? await studentAPI.getTermFinances(getSelectedTerm())
        : await studentAPI.getAll();
      setStudents(r.data.students || []);
      setError('');
    } catch { setError('Failed to load students.'); }
    finally   { setLoading(false); }
  };

  useEffect(() => {
    let alive = true;
    const request = accountantView
      ? studentAPI.getTermFinances(getSelectedTerm())
      : studentAPI.getAll();
    request
      .then(r  => { if (alive) { setStudents(r.data.students || []); setError(''); } })
      .catch(() => { if (alive) setError('Failed to load students.'); })
      .finally(()=> { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, []);

  const handleSearch = async (e) => {
    e.preventDefault();
    if (!searchTerm.trim()) { fetchAll(); return; }
    try {
      if (accountantView) {
        const response = await studentAPI.getTermFinances(getSelectedTerm());
        const term = searchTerm.trim().toLowerCase();
        setStudents((response.data.students || []).filter((student) =>
          [
            student.first_name,
            student.last_name,
            student.student_code,
            student.student_id,
            student.parent_name,
            student.parent_phone
          ].some((value) => String(value || '').toLowerCase().includes(term))
        ));
      } else {
        const r = await studentAPI.search(searchTerm);
        setStudents(r.data.students || []);
      }
    } catch { setError('Search failed.'); }
  };

  const handleDelete = async (studentId) => {
    setDeleting(true);
    try {
      await studentAPI.delete(studentId);
      setPendingDelete(null);
      fetchAll();
    } catch { setError('Failed to delete student.'); }
    finally { setDeleting(false); }
  };

  /* ── export ── */
  const triggerDownload = (content, mime, name) => {
    const a = Object.assign(document.createElement('a'), {
      href: URL.createObjectURL(new Blob([content], { type: mime })),
      download: name,
    });
    document.body.appendChild(a); a.click(); a.remove();
  };

  const exportPdf = () => {
    if (!students.length) { setError('No students to export.'); return; }
    setError('');
    const w = window.open('', '_blank', 'width=1000,height=700');
    if (!w) { setError('Allow pop-ups to export as PDF.'); return; }
    w.document.write(buildExportDoc(students));
    w.document.close(); w.focus(); w.print();
  };

  const exportDoc = () => {
    if (!students.length) { setError('No students to export.'); return; }
    setError('');
    triggerDownload(buildExportDoc(students), 'application/msword', 'learner-list.doc');
  };

  /* ── loading ── */
  if (loading) return (
    <div className={embedded ? '' : 'min-h-screen bg-[#f0f6ff]'}>
      {!embedded && <TeacherNav />}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 animate-pulse">
        <div className="h-8 bg-[#c8d8f0] rounded-xl w-48 mb-5" />
        <div className="bg-white rounded-2xl border border-[#c8d8f0] overflow-hidden">
          <div className="h-10 bg-[#c8d8f0]" />
          {[...Array(8)].map((_, i) => (
            <div key={i} className="flex gap-4 px-4 py-3 border-b border-[#e8f0fc]">
              <div className="h-4 bg-[#e8f0fc] rounded w-28" />
              <div className="h-4 bg-[#e8f0fc] rounded w-36" />
              <div className="h-4 bg-[#e8f0fc] rounded w-16" />
              <div className="h-4 bg-[#e8f0fc] rounded w-24 ml-auto" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );

  /* ── render ── */
  return (
    <div className={embedded ? '' : 'min-h-screen bg-[#f0f6ff]'}>
      {!embedded && <TeacherNav />}

      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6">

        {/* Page header */}
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-[9px] font-black uppercase tracking-widest text-[#075ccb]">Student Management</p>
            <h1 className="mt-0.5 text-xl font-black text-[#071e55]">All Students</h1>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={exportPdf}
              className="px-4 py-2 text-xs font-black border border-[#075ccb] text-[#075ccb] rounded-xl hover:bg-[#075ccb] hover:text-white transition">
              Export PDF
            </button>
            <button type="button" onClick={exportDoc}
              className="px-4 py-2 text-xs font-black border border-[#c8d8f0] text-[#071e55] rounded-xl hover:bg-white transition">
              Export Document
            </button>
            <Link to="/add-student"
              className="px-4 py-2 text-xs font-black bg-[#075ccb] text-white rounded-xl hover:bg-[#071e55] transition shadow-sm">
              + Add Student
            </Link>
          </div>
        </div>

        {/* Search bar */}
        <form onSubmit={handleSearch}
          className="flex gap-2 mb-5 bg-white rounded-2xl border border-[#c8d8f0] px-3 py-2 shadow-sm">
          <input type="text" placeholder="Search by name, LIN code, district…"
            value={searchTerm} onChange={e => setSearchTerm(e.target.value)}
            className="flex-1 text-sm text-[#071e55] placeholder-slate-400 bg-transparent outline-none font-semibold" />
          <button type="submit"
            className="px-4 py-1.5 text-xs font-black bg-[#075ccb] text-white rounded-xl hover:bg-[#071e55] transition shrink-0">
            Search
          </button>
          <button type="button" onClick={() => { setSearchTerm(''); fetchAll(); }}
            className="px-3 py-1.5 text-xs font-bold border border-[#c8d8f0] text-[#071e55] rounded-xl hover:bg-[#f0f6ff] transition shrink-0">
            Reset
          </button>
        </form>

        {/* Error */}
        {error && (
          <div className="mb-4 flex items-center justify-between rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-bold text-red-600">
            <span>{error}</span>
            <button onClick={() => setError('')} className="text-lg leading-none ml-3">×</button>
          </div>
        )}

        {/* Count strip */}
        <div className="mb-3 flex items-center gap-2">
          <span className="text-[10px] font-black uppercase tracking-widest text-[#075ccb]">
            {students.length} learner{students.length !== 1 ? 's' : ''}
          </span>
        </div>

        {/* Table card */}
        <div className="bg-white rounded-2xl border border-[#c8d8f0] shadow-sm overflow-hidden">

          {/* Table header */}
          <div className="bg-gradient-to-r from-[#071e55] to-[#075ccb] px-5 py-3 hidden sm:block">
            <p className="text-[10px] font-black uppercase tracking-widest text-blue-200">Registered learners</p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-[#f0f6ff] border-b border-[#c8d8f0] text-[10px] font-black uppercase tracking-wide text-[#075ccb]">
                  <th className="px-4 py-3 text-left">Name</th>
                  <th className="px-4 py-3 text-left">Standard</th>
                  {accountantView ? (
                    <>
                      <th className="px-4 py-3 text-left">Total Fee</th>
                      <th className="px-4 py-3 text-left">Amount Paid</th>
                      <th className="px-4 py-3 text-left">Balance</th>
                    </>
                  ) : (
                    <th className="px-4 py-3 text-left">Code Number</th>
                  )}
                  {!accountantView && <th className="px-4 py-3 text-left">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e8f0fc]">
                {students.length === 0 ? (
                  <tr>
                    <td colSpan={accountantView ? 5 : 4} className="text-center py-14 text-slate-400 font-semibold text-sm">
                      No students found.
                    </td>
                  </tr>
                ) : students.map(s => (
                  <tr
                    key={s.id}
                    onClick={() => openStudentDetails(s)}
                    className="hover:bg-[#f8fbff] transition group cursor-pointer"
                  >
                    <td className="px-4 py-3 font-bold text-[#071e55]">
                      {s.first_name} {s.last_name}
                    </td>
                    <td className="px-4 py-3 text-slate-500 font-semibold text-xs">
                      {s.current_standard ? `Standard ${s.current_standard}` : '—'}
                    </td>
                    {accountantView ? (
                      <>
                        <td className="px-4 py-3 font-semibold text-[#071e55]">
                          MK {Number(s.total_fees || 0).toLocaleString()}
                        </td>
                        <td className="px-4 py-3 font-semibold text-emerald-700">
                          MK {Number(s.amount_paid || 0).toLocaleString()}
                        </td>
                        <td className="px-4 py-3 font-black text-red-600">
                          MK {getBalance(s).toLocaleString()}
                        </td>
                      </>
                    ) : (
                      <td className="px-4 py-3">
                        <span className="font-mono text-[11px] bg-[#f0f6ff] text-[#075ccb] border border-[#c8d8f0] px-2 py-0.5 rounded-lg font-black">
                          {s.lin_code || s.student_code || s.student_id || '—'}
                        </span>
                      </td>
                    )}
                    {!accountantView && (
                      <td className="px-4 py-3" onClick={(event) => event.stopPropagation()}>
                        <div className="flex gap-1.5">
                          <button type="button" onClick={() => openStudentDetails(s)}
                            className="px-2.5 py-1 text-[11px] font-black bg-[#f0f6ff] text-[#075ccb] border border-[#c8d8f0] rounded-lg hover:bg-[#075ccb] hover:text-white transition">
                            View
                          </button>
                          <Link to={`/students/${s.student_id || s.id}/edit`}
                            className="px-2.5 py-1 text-[11px] font-black bg-[#f0f6ff] text-[#071e55] border border-[#c8d8f0] rounded-lg hover:bg-[#071e55] hover:text-white transition">
                            Edit
                          </Link>
                          <button onClick={() => setPendingDelete(s)}
                            className="px-2.5 py-1 text-[11px] font-black bg-red-50 text-red-500 border border-red-200 rounded-lg hover:bg-red-500 hover:text-white transition">
                            Delete
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Footer */}
          {students.length > 0 && (
            <div className="bg-[#f0f6ff] border-t border-[#e8f0fc] px-5 py-2.5 text-[10px] font-bold text-[#075ccb] uppercase tracking-widest">
              {students.length} learner{students.length !== 1 ? 's' : ''} listed
            </div>
          )}
        </div>
      </div>

      {/* Learner details dialog */}
      {selectedStudent && (
        <div
          className="fixed inset-0 z-50 bg-[#071e55]/55 backdrop-blur-sm flex items-center justify-center p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setSelectedStudent(null);
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-label="Student details"
            className="w-full max-w-3xl max-h-[88vh] overflow-hidden rounded-2xl bg-white border border-[#c8d8f0] shadow-2xl"
          >
            <div className="bg-gradient-to-r from-[#071e55] to-[#075ccb] px-5 py-4 text-white">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-[9px] font-black uppercase tracking-widest text-blue-200">Learner profile</p>
                  <h2 className="mt-1 text-lg font-black">
                    {selectedStudent.first_name} {selectedStudent.middle_name || ''} {selectedStudent.last_name}
                  </h2>
                  <p className="mt-1 text-xs text-blue-100">
                    Code: {detailValue(selectedStudent.lin_code || selectedStudent.student_code || selectedStudent.student_id)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedStudent(null)}
                  className="w-8 h-8 grid place-items-center rounded-lg bg-white/10 hover:bg-white/20 text-xl"
                  aria-label="Close student details"
                >
                  ×
                </button>
              </div>
            </div>

            <div className="max-h-[calc(88vh-84px)] overflow-y-auto p-5">
              {detailsLoading ? (
                <p className="py-10 text-center text-sm font-semibold text-slate-500">Loading learner details…</p>
              ) : accountantView ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {[
                    ['Fee Account', [
                      ['Standard', detailValue(selectedStudent.current_standard ? `Standard ${selectedStudent.current_standard}` : '—')],
                      ['Total Fee', `MK ${Number(selectedStudent.total_fees || 0).toLocaleString()}`],
                      ['Amount Paid', `MK ${Number(selectedStudent.amount_paid || 0).toLocaleString()}`],
                      ['Balance', `MK ${getBalance(selectedStudent).toLocaleString()}`]
                    ]],
                    ['Guardian & Contact', [
                      ['Parent / Guardian', detailValue(selectedStudent.parent_name)],
                      ['Phone', detailValue(selectedStudent.parent_phone)],
                      ['Relationship', detailValue(selectedStudent.parent_relationship)],
                      ['Village / Location', detailValue(selectedStudent.village || selectedStudent.location)],
                      ['District', detailValue(selectedStudent.district)]
                    ]]
                  ].map(([title, fields]) => (
                    <div key={title} className="rounded-xl border border-[#d6e5f6] overflow-hidden">
                      <div className="bg-[#eef6ff] px-3 py-2 text-[10px] font-black uppercase tracking-widest text-[#075ccb]">{title}</div>
                      <dl className="px-3 py-1">
                        {fields.map(([label, value]) => (
                          <div key={label} className="flex justify-between gap-4 border-b border-[#edf3fa] py-2 last:border-0">
                            <dt className="text-xs font-bold text-slate-500">{label}</dt>
                            <dd className="text-right text-xs font-black text-[#071e55]">{value}</dd>
                          </div>
                        ))}
                      </dl>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {[
                    ['Personal Information', [
                      ['Date of Birth', formatDate(selectedStudent.date_of_birth)],
                      ['Age', detailValue(selectedStudent.age)],
                      ['Gender', detailValue(selectedStudent.gender)],
                      ['Academic Year', detailValue(selectedStudent.academic_year)],
                      ['Enrollment Status', detailValue(selectedStudent.enrollment_status)]
                    ]],
                    ['Academic Information', [
                      ['Standard', selectedStudent.current_standard ? `Standard ${selectedStudent.current_standard}` : '—'],
                      ['Class', detailValue(selectedStudent.current_class)],
                      ['Enrollment Date', formatDate(selectedStudent.enrollment_date)],
                      ['LIN Code', detailValue(selectedStudent.lin_code)],
                      ['Student ID', detailValue(selectedStudent.student_id)]
                    ]],
                    ['Guardian Information', [
                      ['Parent / Guardian', detailValue(selectedStudent.parent_name)],
                      ['Phone', detailValue(selectedStudent.parent_phone)],
                      ['Relationship', detailValue(selectedStudent.parent_relationship)],
                      ['Occupation', detailValue(selectedStudent.parent_occupation)],
                      ['Email', detailValue(selectedStudent.parent_email)]
                    ]],
                    ['Location', [
                      ['Village / Location', detailValue(selectedStudent.village || selectedStudent.location)],
                      ['District', detailValue(selectedStudent.district)],
                      ['Division', detailValue(selectedStudent.division)],
                      ['Traditional Authority', detailValue(selectedStudent.traditional_authority)]
                    ]],
                    ['Emergency Contact', [
                      ['Name', detailValue(selectedStudent.emergency_contact_name)],
                      ['Phone', detailValue(selectedStudent.emergency_contact_phone)],
                      ['Relationship', detailValue(selectedStudent.emergency_contact_relationship)]
                    ]],
                    ['Health & Background', [
                      ['Special Needs', detailValue(selectedStudent.special_needs_description)],
                      ['Orphan Status', detailValue(selectedStudent.orphan_status)],
                      ['Allergies', detailValue(selectedStudent.allergies)],
                      ['Medical Conditions', detailValue(selectedStudent.medical_conditions)]
                    ]]
                  ].map(([title, fields]) => (
                    <div key={title} className="rounded-xl border border-[#d6e5f6] overflow-hidden">
                      <div className="bg-[#eef6ff] px-3 py-2 text-[10px] font-black uppercase tracking-widest text-[#075ccb]">
                        {title}
                      </div>
                      <dl className="px-3 py-1">
                        {fields.map(([label, value]) => (
                          <div key={label} className="flex justify-between gap-4 border-b border-[#edf3fa] py-2 last:border-0">
                            <dt className="text-xs font-bold text-slate-500">{label}</dt>
                            <dd className="text-right text-xs font-black text-[#071e55]">{value}</dd>
                          </div>
                        ))}
                      </dl>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="border-t border-[#d6e5f6] px-5 py-3 flex justify-end gap-2">
              {!accountantView && (
                <Link
                  to={`/students/${selectedStudent.student_id || selectedStudent.id}/edit`}
                  className="px-4 py-2 text-xs font-black rounded-lg border border-[#c8d8f0] text-[#071e55] hover:bg-[#f0f6ff]"
                >
                  Edit Learner
                </Link>
              )}
              <button
                type="button"
                onClick={() => setSelectedStudent(null)}
                className="px-4 py-2 text-xs font-black rounded-lg bg-[#075ccb] text-white"
              >
                Close
              </button>
            </div>
          </section>
        </div>
      )}

      {/* Delete confirm modal */}
      {pendingDelete && (
        <div className="fixed inset-0 z-50 bg-[#071e55]/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white border border-[#c8d8f0] shadow-2xl overflow-hidden">
            {/* Modal header */}
            <div className="bg-gradient-to-r from-[#071e55] to-[#075ccb] px-5 py-4">
              <h2 className="text-sm font-black text-white">Delete Student</h2>
              <p className="mt-0.5 text-xs text-blue-200">This action cannot be undone.</p>
            </div>
            <div className="px-5 py-4">
              <p className="text-sm text-[#071e55] font-semibold">
                Are you sure you want to delete{' '}
                <strong className="font-black">
                  {pendingDelete.first_name} {pendingDelete.last_name}
                </strong>?
              </p>
            </div>
            <div className="px-5 pb-5 flex items-center justify-end gap-2">
              <button type="button" onClick={() => setPendingDelete(null)} disabled={deleting}
                className="px-4 py-2 text-sm font-bold border border-[#c8d8f0] text-[#071e55] rounded-xl hover:bg-[#f0f6ff] disabled:opacity-50 transition">
                Cancel
              </button>
              <button type="button" disabled={deleting}
                onClick={() => handleDelete(pendingDelete.student_id || String(pendingDelete.id))}
                className="px-4 py-2 text-sm font-black bg-red-500 hover:bg-red-600 text-white rounded-xl disabled:opacity-50 transition flex items-center gap-2">
                {deleting && <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />}
                {deleting ? 'Deleting…' : 'Delete Student'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default StudentList;
