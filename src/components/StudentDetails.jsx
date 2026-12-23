import React, { useState, useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { studentAPI } from '../services/api';
import TeacherNav from './TeacherNav';
import PdfViewerModal from './PdfViewerModal';

// ── helpers ───────────────────────────────────────────────────────────────────
const val = (v, fallback = 'N/A') =>
  v === null || v === undefined || v === '' ? fallback : String(v);

const fmtDate = (d) => {
  if (!d) return 'N/A';
  return new Date(d).toLocaleDateString('en-GB', {
    year: 'numeric', month: 'long', day: 'numeric',
  });
};

const fmtMoney = (n) =>
  `MK ${parseFloat(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}`;

const initials = (name = '') => {
  const parts = name.trim().split(' ').filter(Boolean);
  return parts.length >= 2
    ? (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
    : (parts[0]?.[0] ?? '?').toUpperCase();
};

// ── print document ────────────────────────────────────────────────────────────
const buildPrintDocument = (student) => {
  const fullName = [student.first_name, student.middle_name, student.last_name]
    .filter(Boolean).join(' ');

  const section = (title, rows) => `
    <div class="section">
      <div class="section-title">${title}</div>
      <table><tbody>
        ${rows.map(([label, value]) => `
          <tr><th>${label}</th><td>${value}</td></tr>`).join('')}
      </tbody></table>
    </div>`;

  return `<!DOCTYPE html>
<html><head>
  <meta charset="utf-8"/>
  <title>Student Profile — ${fullName}</title>
  <style>
    @page { size: A4 landscape; margin: 12mm; }
    * { box-sizing:border-box; margin:0; padding:0; }
    body { font-family:Arial,sans-serif; font-size:10.5px; color:#111;
           background:#fff; -webkit-print-color-adjust:exact; print-color-adjust:exact; }
    .header { background:linear-gradient(135deg,#071e55 0%,#075ccb 100%);
              color:#fff; padding:12px 16px; border-radius:6px; margin-bottom:14px;
              display:flex; justify-content:space-between; align-items:flex-end; }
    .header h1 { font-size:19px; font-weight:900; margin-bottom:3px; }
    .header p  { font-size:9px; color:#b8d4f8; letter-spacing:.08em; text-transform:uppercase; }
    .header-meta { font-size:9px; color:#b8d4f8; text-align:right; line-height:1.7; }
    .lin-badge { display:inline-block; background:#f0f6ff; border:1px solid #c8d8f0;
                 color:#071e55; font-family:monospace; font-size:10px; font-weight:900;
                 padding:2px 8px; border-radius:4px; margin-bottom:10px; }
    .sections { display:grid; grid-template-columns:1fr 1fr 1fr; gap:10px; }
    .section { break-inside:avoid; }
    .section-title { font-size:9px; font-weight:900; color:#fff;
                     background:#071e55; padding:3px 8px; margin-bottom:3px;
                     text-transform:uppercase; letter-spacing:.1em; border-radius:3px; }
    table { width:100%; border-collapse:collapse; }
    th,td { border:1px solid #c8d8f0; padding:4px 7px; text-align:left; vertical-align:top; }
    th { width:44%; background:#f0f6ff; color:#075ccb; font-weight:900; font-size:9px; }
    td { font-size:10px; color:#111; }
    .full-width { grid-column:1/-1; }
    .footer { border-top:1px solid #c8d8f0; margin-top:10px; padding-top:6px;
              display:flex; justify-content:space-between; font-size:9px; color:#94a3b8; }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <h1>${fullName}</h1>
      <p>Official Learner Record · Progress Primary School</p>
    </div>
    <div class="header-meta">
      Generated: ${new Date().toLocaleDateString('en-GB')}<br/>
      Academic Year: ${val(student.academic_year)}
    </div>
  </div>
  <div class="lin-badge">LIN: ${val(student.lin_code || student.student_code)}</div>
  <div class="sections">
    ${section('Identification', [
      ['LIN Code',          val(student.lin_code || student.student_code)],
      ['Student ID',        val(student.student_id)],
      ['Submission Date',   fmtDate(student.submission_date)],
      ['Enrollment Status', val(student.enrollment_status)],
    ])}
    ${section('Personal Details', [
      ['Full Name',     fullName || 'N/A'],
      ['Date of Birth', fmtDate(student.date_of_birth)],
      ['Age',           val(student.age)],
      ['Sex',           val(student.gender)],
    ])}
    ${section('Location', [
      ['Village / Location', val(student.village || student.location)],
      ['District',           val(student.district)],
      ['Division',           val(student.division)],
      ['T/A',                val(student.traditional_authority)],
    ])}
    ${section('Background & ECD', [
      ['Religious Denomination', val(student.religious_denomination)],
      ['Orphan Status',          val(student.orphan_status)],
      ['Special Needs',          student.special_needs ? val(student.special_needs_description, 'Yes') : 'No'],
      ['ECD Attendance',         val(student.ecd_attendance)],
    ])}
    ${section('Academic', [
      ['Standard',      student.current_standard ? `Standard ${student.current_standard}` : 'N/A'],
      ['Class',         val(student.current_class)],
      ['Academic Year', val(student.academic_year)],
      ['Enrolled Date', fmtDate(student.enrollment_date)],
    ])}
    ${section('Parent / Guardian', [
      ['Name',         val(student.parent_name)],
      ['Phone',        val(student.parent_phone)],
      ['Relationship', val(student.parent_relationship)],
      ['Email',        val(student.parent_email)],
      ['Occupation',   val(student.parent_occupation)],
      ['Village',      val(student.parent_village)],
    ])}
    ${section('Emergency Contact', [
      ['Name',         val(student.emergency_contact_name)],
      ['Phone',        val(student.emergency_contact_phone)],
      ['Relationship', val(student.emergency_contact_relationship)],
    ])}
    ${section('Finance', [
      ['Total Fees',   fmtMoney(student.total_fees)],
      ['Amount Paid',  fmtMoney(student.amount_paid)],
      ['Outstanding',  fmtMoney(student.outstanding_balance)],
      ['Payment Plan', val(student.fee_payment_plan)],
      ['Scholarship',  val(student.scholarship_type)],
    ])}
    <div class="section full-width">
      <div class="section-title">Notes</div>
      <table><tbody>
        <tr><td style="min-height:40px">${val(student.notes, '—')}</td></tr>
      </tbody></table>
    </div>
  </div>
  <div class="footer">
    <span>Auto-generated · School Management System</span>
    <span>Printed: ${new Date().toLocaleString('en-GB')}</span>
  </div>
</body></html>`;
};

// ── Sub-components ────────────────────────────────────────────────────────────
const StatusBadge = ({ status }) => {
  const map = {
    Active:      'bg-emerald-50 text-emerald-700 border-emerald-200',
    Graduated:   'bg-blue-50 text-blue-700 border-blue-200',
    Transferred: 'bg-amber-50 text-amber-700 border-amber-200',
    Inactive:    'bg-red-50 text-red-600 border-red-200',
    Suspended:   'bg-red-50 text-red-600 border-red-200',
  };
  return (
    <span className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-black border
      ${map[status] ?? 'bg-slate-100 text-slate-600 border-slate-200'}`}>
      {status || 'Active'}
    </span>
  );
};

// Field inside a section — label left, value right
const Field = ({ label, value, mono, accent, full }) => {
  const empty = value === null || value === undefined || value === '';
  return (
    <div className={`flex items-start justify-between gap-3 py-2 border-b border-[#e8f0fc] last:border-0 ${full ? 'col-span-2' : ''}`}>
      <span className="text-[10px] font-black uppercase tracking-widest text-[#075ccb] shrink-0 w-[42%]">{label}</span>
      <span className={`text-right text-[13px] font-semibold min-w-0 break-words
        ${empty ? 'text-slate-300 italic' : accent ? 'text-[#071e55] font-black' : 'text-slate-700'}
        ${mono ? 'font-mono text-[11px]' : ''}`}>
        {empty ? '—' : value}
      </span>
    </div>
  );
};

// Section card
const Section = ({ title, children, cols = 1 }) => (
  <div className="bg-white rounded-2xl border border-[#c8d8f0] shadow-sm overflow-hidden">
    <div className="bg-gradient-to-r from-[#071e55] to-[#075ccb] px-4 py-2.5">
      <h2 className="text-[9px] font-black uppercase tracking-widest text-blue-200">{title}</h2>
    </div>
    <div className={`px-4 py-1 ${cols === 2 ? 'grid grid-cols-2 gap-x-6' : ''}`}>
      {children}
    </div>
  </div>
);

// ── Main component ────────────────────────────────────────────────────────────
const StudentDetails = () => {
  const { studentId } = useParams();
  const navigate = useNavigate();
  const [student, setStudent] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error,   setError]   = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [pdfBlob, setPdfBlob]   = useState(null);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    studentAPI.getById(studentId)
      .then(r  => { if (alive) { setStudent(r.data.student); setError(''); } })
      .catch(() => { if (alive) setError('Failed to load student details.'); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [studentId]);

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await studentAPI.delete(studentId);
      navigate('/students');
    } catch { setError('Failed to delete student.'); setDeleting(false); }
  };

  const handlePrint = () => {
    const html = buildPrintDocument(student);
    const blob = new Blob([html], { type: 'text/html' });
    // Open the themed in-browser print dialog (PDF viewer modal shows HTML docs via print)
    const win = window.open('', '_blank', 'width=900,height=700');
    if (!win) { setError('Allow pop-ups to view the document.'); return; }
    win.document.write(html);
    win.document.close();
    win.focus();
    setTimeout(() => win.print(), 400);
  };

  const handleDownload = () => {
    const html = buildPrintDocument(student);
    const blob = new Blob([html], { type: 'text/html' });
    setPdfBlob(blob);
  };

  // ── Loading ───────────────────────────────────────────────────────────────
  if (loading) return (
    <div className="min-h-screen bg-[#f0f6ff]">
      <TeacherNav />
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 animate-pulse">
        {/* Hero skeleton */}
        <div className="rounded-2xl overflow-hidden border border-[#c8d8f0]">
          <div className="bg-[#c8d8f0] h-28" />
          <div className="bg-white grid grid-cols-4 divide-x divide-[#e8f0fc]">
            {[...Array(4)].map((_, i) => (
              <div key={i} className="px-4 py-3">
                <div className="h-2 bg-[#e8f0fc] rounded w-16 mb-2" />
                <div className="h-4 bg-[#e8f0fc] rounded w-24" />
              </div>
            ))}
          </div>
        </div>
        {/* Sections skeleton */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-5">
          {[...Array(6)].map((_, i) => (
            <div key={i} className="rounded-2xl border border-[#c8d8f0] overflow-hidden">
              <div className="h-9 bg-[#c8d8f0]" />
              <div className="p-4 space-y-3">
                {[...Array(4)].map((_, j) => (
                  <div key={j} className="flex justify-between">
                    <div className="h-3 bg-[#e8f0fc] rounded w-24" />
                    <div className="h-3 bg-[#e8f0fc] rounded w-32" />
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );

  // ── Error ─────────────────────────────────────────────────────────────────
  if (error && !student) return (
    <div className="min-h-screen bg-[#f0f6ff]">
      <TeacherNav />
      <div className="max-w-2xl mx-auto px-4 py-10">
        <div className="rounded-2xl border border-red-200 bg-red-50 px-5 py-5">
          <p className="text-red-600 font-bold text-sm">{error}</p>
          <Link to="/students" className="mt-3 inline-block text-xs font-black text-[#075ccb]">
            ← Back to Students
          </Link>
        </div>
      </div>
    </div>
  );

  const fullName = [student.first_name, student.middle_name, student.last_name]
    .filter(Boolean).join(' ');
  const outstanding = Number(student.outstanding_balance || 0);

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <div className="min-h-screen bg-[#f0f6ff]">
      <TeacherNav />

      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 space-y-5">

        {/* ── Hero banner ───────────────────────────────────────────────── */}
        <div className="rounded-2xl overflow-hidden border border-[#c8d8f0] shadow-sm">
          {/* gradient top */}
          <div className="bg-gradient-to-r from-[#071e55] to-[#075ccb] px-5 py-5 flex flex-col sm:flex-row sm:items-center gap-4">
            {/* avatar */}
            <div className="w-16 h-16 shrink-0 rounded-2xl bg-white/15 border-2 border-white/30 grid place-items-center text-2xl font-black text-white">
              {initials(fullName)}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[9px] font-black uppercase tracking-widest text-blue-200">Student Profile</p>
              <h1 className="mt-0.5 text-xl font-black text-white truncate">{fullName}</h1>
              <div className="mt-1.5 flex flex-wrap items-center gap-2">
                <span className="font-mono text-[11px] font-black bg-white/15 border border-white/20 text-white px-2.5 py-0.5 rounded-lg">
                  {student.lin_code || student.student_code || student.student_id}
                </span>
                <StatusBadge status={student.enrollment_status} />
                {student.current_standard && (
                  <span className="text-[11px] font-black bg-white/15 border border-white/20 text-white px-2.5 py-0.5 rounded-lg">
                    Standard {student.current_standard}{student.current_class ? ` · ${student.current_class}` : ''}
                  </span>
                )}
              </div>
            </div>
            {/* action buttons */}
            <div className="flex flex-wrap gap-2 shrink-0">
              <button onClick={handlePrint}
                className="px-3 py-2 text-[11px] font-black bg-white/15 hover:bg-white/25 border border-white/20 text-white rounded-xl transition">
                Print / PDF
              </button>
              <button onClick={handleDownload}
                className="px-3 py-2 text-[11px] font-black bg-sky-400/20 hover:bg-sky-400/30 border border-sky-300/30 text-white rounded-xl transition">
                View Document
              </button>
              <Link to={`/students/${studentId}/edit`}
                className="px-3 py-2 text-[11px] font-black bg-white/15 hover:bg-white/25 border border-white/20 text-white rounded-xl transition">
                Edit
              </Link>
              <button onClick={() => setConfirmDelete(true)}
                className="px-3 py-2 text-[11px] font-black bg-red-500/80 hover:bg-red-500 border border-red-400/50 text-white rounded-xl transition">
                Delete
              </button>
            </div>
          </div>

          {/* stats strip */}
          <div className="bg-white grid grid-cols-2 sm:grid-cols-4 divide-x divide-[#e8f0fc] border-t border-[#c8d8f0]">
            {[
              { label: 'Academic Year', value: val(student.academic_year) },
              { label: 'District',      value: val(student.district) },
              { label: 'Parent',        value: val(student.parent_name) },
              { label: 'Parent Phone',  value: val(student.parent_phone) },
            ].map(({ label, value }) => (
              <div key={label} className="px-4 py-3">
                <p className="text-[9px] font-black uppercase tracking-widest text-[#075ccb]">{label}</p>
                <p className="mt-0.5 text-[13px] font-bold text-[#071e55] truncate">{value}</p>
              </div>
            ))}
          </div>
        </div>

        {/* error banner */}
        {error && (
          <div className="flex items-center justify-between rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-bold text-red-600">
            <span>{error}</span>
            <button onClick={() => setError('')} className="text-lg ml-3">×</button>
          </div>
        )}

        {/* ── Back link ─────────────────────────────────────────────────── */}
        <div>
          <Link to="/students"
            className="text-[11px] font-black text-[#075ccb] hover:text-[#071e55] transition">
            ← Back to All Students
          </Link>
        </div>

        {/* ── Detail sections grid ──────────────────────────────────────── */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">

          <Section title="Identification">
            <Field label="LIN Code"        value={val(student.lin_code || student.student_code)} mono accent />
            <Field label="Student ID"      value={val(student.student_id)} mono />
            <Field label="Submission Date" value={fmtDate(student.submission_date)} />
            <Field label="Status"          value={<StatusBadge status={student.enrollment_status} />} />
          </Section>

          <Section title="Personal Details">
            <Field label="Full Name"     value={fullName} accent />
            <Field label="Date of Birth" value={fmtDate(student.date_of_birth)} />
            <Field label="Age"           value={val(student.age)} />
            <Field label="Sex"           value={val(student.gender)} />
          </Section>

          <Section title="Location">
            <Field label="Village / Location"  value={val(student.village || student.location)} />
            <Field label="District of Origin"  value={val(student.district)} />
            <Field label="Division"            value={val(student.division)} />
            <Field label="Traditional Auth."   value={val(student.traditional_authority)} />
          </Section>

          <Section title="Background & ECD">
            <Field label="Religious Denomination" value={val(student.religious_denomination)} />
            <Field label="Orphan Status"           value={val(student.orphan_status)} />
            <Field label="Special Needs"
              value={student.special_needs
                ? val(student.special_needs_description, 'Yes')
                : 'No'} />
            <Field label="ECD Attendance" value={val(student.ecd_attendance)} />
          </Section>

          <Section title="Academic">
            <Field label="Standard"
              value={student.current_standard ? `Standard ${student.current_standard}` : 'N/A'} accent />
            <Field label="Class"           value={val(student.current_class)} />
            <Field label="Academic Year"   value={val(student.academic_year)} />
            <Field label="Enrollment Date" value={fmtDate(student.enrollment_date)} />
          </Section>

          <Section title="Parent / Guardian">
            <Field label="Full Name"    value={val(student.parent_name)} accent />
            <Field label="Phone"        value={val(student.parent_phone)} />
            <Field label="Relationship" value={val(student.parent_relationship)} />
            <Field label="Email"        value={val(student.parent_email)} />
            <Field label="Occupation"   value={val(student.parent_occupation)} />
            <Field label="Village"      value={val(student.parent_village)} />
          </Section>

          <Section title="Emergency Contact">
            <Field label="Name"         value={val(student.emergency_contact_name)} accent />
            <Field label="Phone"        value={val(student.emergency_contact_phone)} />
            <Field label="Relationship" value={val(student.emergency_contact_relationship)} />
          </Section>

          {/* Finance — coloured amounts */}
          <Section title="Finance (Read Only)">
            <Field label="Total Fees"   value={fmtMoney(student.total_fees)} />
            <Field label="Amount Paid"  value={fmtMoney(student.amount_paid)} />
            <Field label="Outstanding"
              value={
                <span className={outstanding > 0 ? 'text-red-500 font-black' : 'text-emerald-600 font-black'}>
                  {fmtMoney(outstanding)}
                </span>
              } />
            <Field label="Payment Plan" value={val(student.fee_payment_plan)} />
            <Field label="Scholarship"  value={val(student.scholarship_type)} />
          </Section>

        </div>

        {/* Notes */}
        {student.notes && (
          <Section title="Notes">
            <p className="py-2 text-sm text-slate-600 leading-relaxed">{student.notes}</p>
          </Section>
        )}

      </div>

      {/* ── Delete confirm modal ───────────────────────────────────────── */}
      {confirmDelete && (
        <div className="fixed inset-0 z-50 bg-[#071e55]/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white border border-[#c8d8f0] shadow-2xl overflow-hidden">
            <div className="bg-gradient-to-r from-[#071e55] to-[#075ccb] px-5 py-4">
              <h2 className="text-sm font-black text-white">Delete Student</h2>
              <p className="text-xs text-blue-200 mt-0.5">This action cannot be undone.</p>
            </div>
            <div className="px-5 py-4">
              <p className="text-sm text-[#071e55] font-semibold">
                Are you sure you want to permanently delete{' '}
                <strong className="font-black">{fullName}</strong>?
              </p>
            </div>
            <div className="px-5 pb-5 flex justify-end gap-2">
              <button onClick={() => setConfirmDelete(false)} disabled={deleting}
                className="px-4 py-2 text-sm font-bold border border-[#c8d8f0] text-[#071e55] rounded-xl hover:bg-[#f0f6ff] disabled:opacity-50 transition">
                Cancel
              </button>
              <button onClick={handleDelete} disabled={deleting}
                className="px-4 py-2 text-sm font-black bg-red-500 hover:bg-red-600 text-white rounded-xl disabled:opacity-50 transition flex items-center gap-2">
                {deleting && <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />}
                {deleting ? 'Deleting…' : 'Delete Student'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── PDF Viewer Modal ──────────────────────────────────────────── */}
      {pdfBlob && (
        <PdfViewerModal
          blob={pdfBlob}
          title={`Student Profile — ${fullName}`}
          onClose={() => setPdfBlob(null)}
        />
      )}
    </div>
  );
};

export default StudentDetails;
