import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { studentAPI } from '../services/api';
import { useAuth } from '../context/AuthContext';
import TeacherNav from './TeacherNav';

const calcAge = (dob) => {
  if (!dob) return '';
  return Math.floor((Date.now() - new Date(dob).getTime()) / (365.25 * 24 * 60 * 60 * 1000));
};

const STEPS = [
  'Identification',
  'Personal Details',
  'Location',
  'Background & ECD',
  'Academic',
  'Parent / Guardian',
  'Emergency Contact',
];

const EMPTY = {
  lin_code: '',
  submission_date: new Date().toISOString().split('T')[0],
  first_name: '',
  last_name: '',
  middle_name: '',
  date_of_birth: '',
  age: '',
  gender: 'Male',
  village: '',
  location: '',
  district: '',
  division: '',
  traditional_authority: '',
  religious_denomination: '',
  orphan_status: 'None',
  special_needs: false,
  special_needs_description: '',
  ecd_attendance: 'No',
  current_standard: 1,
  current_class: 'A',
  academic_year: `${new Date().getFullYear()}/${new Date().getFullYear() + 1}`,
  enrollment_status: 'Active',
  parent_name: '',
  parent_phone: '',
  parent_email: '',
  parent_occupation: '',
  parent_relationship: 'Father',
  parent_village: '',
  emergency_contact_name: '',
  emergency_contact_phone: '',
  emergency_contact_relationship: '',
  notes: '',
};

// ── Design tokens ────────────────────────────────────────────────────────────
// dark-blue : #071e55
// azure     : #075ccb
// ice-white : #f0f6ff  (lighter tint for backgrounds)
// ice-white2: #e8f0fc  (slightly deeper tint for active/hover)

const F = ({ label, required, error, full, children }) => (
  <div className={full ? 'col-span-2' : 'col-span-2 sm:col-span-1'}>
    <label className="block text-[10px] font-black uppercase tracking-widest text-[#075ccb] mb-1.5">
      {label}{required && <span className="text-red-400 ml-0.5">*</span>}
    </label>
    {children}
    {error && <p className="text-red-400 text-xs mt-1">{error}</p>}
  </div>
);

const fieldCls = (err) =>
  `w-full px-3 py-2.5 text-sm border rounded-xl focus:outline-none focus:ring-2 focus:ring-[#075ccb] focus:border-[#075ccb] transition bg-white ${
    err ? 'border-red-400 bg-red-50' : 'border-[#c8d8f0]'
  }`;

const Inp = ({ name, form, onChange, err, ...rest }) => (
  <input name={name} value={form[name]} onChange={onChange}
    className={fieldCls(err)} {...rest} />
);

const Sel = ({ name, form, onChange, options }) => (
  <select name={name} value={form[name]} onChange={onChange} className={fieldCls(false)}>
    {options.map(o => {
      const val = typeof o === 'object' ? o.value : o;
      const lbl = typeof o === 'object' ? o.label : o;
      return <option key={val} value={val}>{lbl}</option>;
    })}
  </select>
);

const printStyles = `
  @media print {
    body { background: #ffffff !important; }
    .registration-page *:not(.parent-slip):not(.parent-slip *) {
      display: none !important; visibility: hidden !important;
    }
    .registration-page { background: #ffffff !important; padding: 0 !important; margin: 0 !important; }
    .parent-slip {
      display: block !important; visibility: visible !important;
      position: static !important; box-shadow: none !important;
      border: 1px solid #c8d8f0 !important; margin: 0 auto !important;
      max-width: 360px !important; width: 100% !important; page-break-inside: avoid;
    }
  }
`;

const ParentSlip = ({ student }) => {
  if (!student) return null;
  const fullName = [student.first_name, student.middle_name, student.last_name].filter(Boolean).join(' ');
  const linCode  = student.lin_code || student.student_code || student.student_id || 'N/A';
  const dob      = student.date_of_birth ? new Date(student.date_of_birth).toLocaleDateString('en-GB') : 'N/A';

  return (
    <div className="parent-slip mt-6 rounded-2xl border border-[#075ccb]/20 bg-white overflow-hidden shadow-sm mx-auto max-w-sm w-full">
      <style>{printStyles}</style>
      {/* Slip header */}
      <div className="bg-gradient-to-r from-[#071e55] to-[#075ccb] px-4 py-3">
        <p className="text-[9px] font-black uppercase tracking-widest text-blue-200">Progress Primary School</p>
        <h3 className="mt-0.5 text-base font-black text-white">Parent Admission Slip</h3>
      </div>

      <div className="p-4 space-y-2">
        {/* LIN highlight */}
        <div className="flex items-center justify-between rounded-xl bg-[#f0f6ff] border border-[#075ccb]/20 px-3 py-2">
          <span className="text-[10px] font-black uppercase tracking-widest text-[#075ccb]">LIN Code</span>
          <span className="font-mono text-sm font-black text-[#071e55]">{linCode}</span>
        </div>

        <div className="grid grid-cols-2 gap-2 text-xs">
          {[
            ['Child', fullName],
            ['Date of Birth', dob],
            ['Standard', student.current_standard ? `Standard ${student.current_standard}` : 'N/A'],
            ['Section', student.current_class || 'N/A'],
          ].map(([lbl, val]) => (
            <div key={lbl} className="rounded-xl bg-[#f0f6ff] border border-[#e8f0fc] p-2.5">
              <p className="text-[9px] font-black uppercase tracking-widest text-[#075ccb]">{lbl}</p>
              <p className="mt-1 font-bold text-[#071e55]">{val}</p>
            </div>
          ))}
        </div>

        <div className="rounded-xl bg-[#f0f6ff] border border-[#e8f0fc] px-3 py-2.5 text-xs">
          <p className="text-[9px] font-black uppercase tracking-widest text-[#075ccb]">Parent / Guardian</p>
          <p className="mt-1 font-bold text-[#071e55]">{student.parent_name || 'N/A'}</p>
          <p className="mt-0.5 text-slate-500">{student.parent_phone || 'N/A'}</p>
        </div>
      </div>

      <div className="border-t border-[#e8f0fc] px-4 py-3 text-[10px] text-slate-400 flex items-center justify-between">
        <span>Issued: {new Date().toLocaleDateString('en-GB')}</span>
        <span>Keep as proof of admission.</span>
      </div>

      <div className="px-4 pb-4">
        <button type="button" onClick={() => window.print()}
          className="w-full rounded-xl bg-[#071e55] hover:bg-[#075ccb] text-white py-2.5 text-xs font-black tracking-wide transition">
          Print Parent Slip
        </button>
      </div>
    </div>
  );
};

const StudentForm = ({ onSuccess }) => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const isTeacher = user?.role === 'teacher';
  const [step, setStep]       = useState(0);
  const [form, setForm]       = useState(EMPTY);
  const [errors, setErrors]   = useState({});
  const [loading, setLoading] = useState(false);
  const [toast, setToast]     = useState(null);
  const [registeredStudent, setRegisteredStudent] = useState(null);

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    const nextValue = type === 'checkbox' ? checked : value;
    setForm(prev => {
      const updated = { ...prev, [name]: nextValue };
      if (name === 'date_of_birth') updated.age = nextValue ? calcAge(nextValue) : '';
      return updated;
    });
    if (errors[name]) setErrors(prev => ({ ...prev, [name]: '' }));
  };

  const showToast = (type, msg) => {
    setToast({ type, msg });
    setTimeout(() => setToast(null), 4000);
  };

  const validateStep = (s) => {
    const e = {};
    if (s === 0 && !form.lin_code.trim()) e.lin_code = 'LIN Code is required';
    if (s === 1) {
      if (!form.first_name.trim())  e.first_name  = 'First name is required';
      if (!form.last_name.trim())   e.last_name   = 'Surname is required';
      if (!form.date_of_birth)      e.date_of_birth = 'Date of birth is required';
    }
    if (s === 2 && !form.district.trim()) e.district = 'District is required';
    if (s === 4 && !form.academic_year.trim()) e.academic_year = 'Academic year is required';
    if (s === 5) {
      if (!form.parent_name.trim())  e.parent_name  = 'Parent name is required';
      if (!form.parent_phone.trim()) e.parent_phone = 'Parent phone is required';
    }
    if (s === 6) {
      if (!form.emergency_contact_name.trim())  e.emergency_contact_name  = 'Emergency contact is required';
      if (!form.emergency_contact_phone.trim()) e.emergency_contact_phone = 'Emergency phone is required';
    }
    return e;
  };

  const next = () => {
    const e = validateStep(step);
    if (Object.keys(e).length) { setErrors(e); return; }
    setErrors({});
    setStep(s => s + 1);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const back = () => {
    setErrors({});
    setStep(s => s - 1);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const errs = validateStep(6);
    if (Object.keys(errs).length) { setErrors(errs); return; }
    setLoading(true);
    try {
      const studentId = `STD-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
      const payload = {
        ...form,
        student_id:              studentId,
        student_code:            form.lin_code.trim(),
        lin_code:                form.lin_code.trim(),
        age:                     form.age ? parseInt(form.age) : calcAge(form.date_of_birth),
        current_standard:        parseInt(form.current_standard),
        total_fees:              0,
        amount_paid:             0,
        outstanding_balance:     0,
        fee_payment_plan:        'Full',
        scholarship_type:        'None',
        has_uniform:             false,
        has_textbooks:           false,
        meals_program:           'None',
        enrollment_date:         new Date().toISOString().split('T')[0],
        previous_grade_promoted: true,
        performance_level:       'Satisfactory',
        blood_type:              null,
        allergies:               null,
        medical_conditions:      null,
      };
      const response = await studentAPI.create(payload);
      setRegisteredStudent(response.data.student);
      showToast('success', 'Student registered successfully. Parent slip is ready to print.');
      setForm(EMPTY);
      setErrors({});
      setStep(0);
      if (onSuccess) onSuccess();
      setTimeout(() => { if (typeof window !== 'undefined') window.print(); }, 300);
    } catch (err) {
      showToast('error', err.response?.data?.error || 'Registration failed.');
    } finally {
      setLoading(false);
    }
  };

  const panels = [
    // 0 — Identification
    <div key="id" className="grid grid-cols-2 gap-4">
      <F label="LIN Code" required error={errors.lin_code}>
        <Inp name="lin_code" form={form} onChange={handleChange} err={errors.lin_code}
          placeholder="e.g. LIN-2024-00123" />
      </F>
      <F label="Date of Submission">
        <Inp name="submission_date" form={form} onChange={handleChange} err={false} type="date" />
      </F>
    </div>,

    // 1 — Personal Details
    <div key="personal" className="grid grid-cols-2 gap-4">
      <F label="Surname" required error={errors.last_name}>
        <Inp name="last_name" form={form} onChange={handleChange} err={errors.last_name} placeholder="Family name" />
      </F>
      <F label="First Name" required error={errors.first_name}>
        <Inp name="first_name" form={form} onChange={handleChange} err={errors.first_name} placeholder="Given name" />
      </F>
      <F label="Middle Name">
        <Inp name="middle_name" form={form} onChange={handleChange} err={false} placeholder="Optional" />
      </F>
      <F label="Date of Birth" required error={errors.date_of_birth}>
        <Inp name="date_of_birth" form={form} onChange={handleChange} err={errors.date_of_birth} type="date" />
      </F>
      <F label="Age">
        <input value={form.age} readOnly placeholder="Auto-calculated"
          className="w-full px-3 py-2.5 text-sm border border-[#c8d8f0] rounded-xl bg-[#f0f6ff] text-slate-400 cursor-not-allowed" />
      </F>
      <F label="Sex" required>
        <Sel name="gender" form={form} onChange={handleChange} options={['Male','Female']} />
      </F>
    </div>,

    // 2 — Location
    <div key="location" className="grid grid-cols-2 gap-4">
      <F label="Village / Location">
        <Inp name="village" form={form} onChange={handleChange} err={false} placeholder="Village or area" />
      </F>
      <F label="Additional Location">
        <Inp name="location" form={form} onChange={handleChange} err={false} placeholder="Zone, neighbourhood" />
      </F>
      <F label="District of Origin" required error={errors.district}>
        <Inp name="district" form={form} onChange={handleChange} err={errors.district} placeholder="e.g. Lilongwe" />
      </F>
      <F label="Division">
        <Inp name="division" form={form} onChange={handleChange} err={false} placeholder="e.g. Central" />
      </F>
      <F label="Traditional Authority" full>
        <Inp name="traditional_authority" form={form} onChange={handleChange} err={false} placeholder="T/A name" />
      </F>
    </div>,

    // 3 — Background & ECD
    <div key="background" className="grid grid-cols-2 gap-4">
      <F label="Religious Denomination">
        <Sel name="religious_denomination" form={form} onChange={handleChange} options={[
          { value: '', label: '-- Select --' },
          'Catholic','CCAP','Anglican','Seventh Day Adventist',
          'Baptist','Pentecostal','Islam','Other Christian','Traditional','None','Other',
        ]} />
      </F>
      <F label="Orphan Status">
        <Sel name="orphan_status" form={form} onChange={handleChange} options={[
          { value: 'None',   label: 'Not an orphan' },
          { value: 'Single', label: 'Single orphan' },
          { value: 'Double', label: 'Double orphan' },
        ]} />
      </F>
      <F label="Special Needs">
        <div className="flex gap-6 pt-1">
          {[{ val: true, label: 'Yes' }, { val: false, label: 'No' }].map(opt => (
            <label key={String(opt.val)} className="flex items-center gap-2 cursor-pointer">
              <input type="radio" name="special_needs_radio"
                checked={form.special_needs === opt.val}
                onChange={() => setForm(p => ({ ...p, special_needs: opt.val }))}
                className="w-4 h-4 accent-[#075ccb]" />
              <span className="text-sm text-[#071e55] font-semibold">{opt.label}</span>
            </label>
          ))}
        </div>
      </F>
      {form.special_needs && (
        <F label="Special Needs Description">
          <Inp name="special_needs_description" form={form} onChange={handleChange} err={false}
            placeholder="Describe the special need" />
        </F>
      )}
      <F label="ECD Attendance">
        <div className="flex gap-6 pt-1">
          {['Yes', 'No'].map(opt => (
            <label key={opt} className="flex items-center gap-2 cursor-pointer">
              <input type="radio" name="ecd_attendance" value={opt}
                checked={form.ecd_attendance === opt} onChange={handleChange}
                className="w-4 h-4 accent-[#075ccb]" />
              <span className="text-sm text-[#071e55] font-semibold">{opt}</span>
            </label>
          ))}
        </div>
      </F>
    </div>,

    // 4 — Academic
    <div key="academic" className="grid grid-cols-2 gap-4">
      <F label="Standard" required>
        <Sel name="current_standard" form={form} onChange={handleChange}
          options={[1,2,3,4,5,6,7,8].map(n => ({ value: n, label: `Standard ${n}` }))} />
      </F>
      <F label="Class">
        <Sel name="current_class" form={form} onChange={handleChange} options={['A','B','C','D']} />
      </F>
      <F label="Academic Year" required>
        <Inp name="academic_year" form={form} onChange={handleChange}
          err={errors.academic_year} placeholder="e.g. 2025/2026" />
      </F>
      <F label="Enrollment Status">
        <Sel name="enrollment_status" form={form} onChange={handleChange}
          options={['Active','Inactive','Suspended']} />
      </F>
    </div>,

    // 5 — Parent / Guardian
    <div key="parent" className="grid grid-cols-2 gap-4">
      <F label="Full Name" required error={errors.parent_name}>
        <Inp name="parent_name" form={form} onChange={handleChange} err={errors.parent_name}
          placeholder="Parent or guardian name" />
      </F>
      <F label="Phone" required error={errors.parent_phone}>
        <Inp name="parent_phone" form={form} onChange={handleChange} err={errors.parent_phone}
          placeholder="+265 888 000 000" />
      </F>
      <F label="Relationship" required>
        <Sel name="parent_relationship" form={form} onChange={handleChange}
          options={['Father','Mother','Guardian','Grandparent','Uncle','Aunt','Other']} />
      </F>
      <F label="Email">
        <Inp name="parent_email" form={form} onChange={handleChange} err={false}
          type="email" placeholder="Optional" />
      </F>
      <F label="Occupation">
        <Inp name="parent_occupation" form={form} onChange={handleChange} err={false}
          placeholder="e.g. Farmer, Teacher" />
      </F>
      <F label="Parent Village">
        <Inp name="parent_village" form={form} onChange={handleChange} err={false} />
      </F>
    </div>,

    // 6 — Emergency Contact
    <div key="emergency" className="grid grid-cols-2 gap-4">
      <F label="Contact Name" required error={errors.emergency_contact_name}>
        <Inp name="emergency_contact_name" form={form} onChange={handleChange}
          err={errors.emergency_contact_name} />
      </F>
      <F label="Contact Phone" required error={errors.emergency_contact_phone}>
        <Inp name="emergency_contact_phone" form={form} onChange={handleChange}
          err={errors.emergency_contact_phone} placeholder="+265 888 000 000" />
      </F>
      <F label="Relationship to Student" full>
        <Inp name="emergency_contact_relationship" form={form} onChange={handleChange}
          err={false} placeholder="e.g. Uncle, Aunt" />
      </F>
      <F label="Notes" full>
        <textarea name="notes" value={form.notes} onChange={handleChange} rows={3}
          placeholder="Any additional remarks about this student..."
          className="w-full px-3 py-2.5 text-sm border border-[#c8d8f0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#075ccb] focus:border-[#075ccb] transition resize-none bg-white" />
      </F>
    </div>,
  ];

  return (
    <div className="min-h-screen bg-[#edf4fc]">

      {/* Toast */}
      {toast && (
        <div className={`fixed top-4 left-4 right-4 sm:left-auto sm:right-4 sm:w-80 z-50 px-4 py-3 rounded-xl shadow-lg text-sm font-bold text-white
          ${toast.type === 'success' ? 'bg-emerald-600' : 'bg-red-500'}`}>
          {toast.msg}
        </div>
      )}

      {isTeacher ? <TeacherNav /> : (
        <div className="bg-gradient-to-r from-[#071e55] to-[#075ccb] px-4 py-4 text-white shadow-lg sm:px-6">
          <div className="mx-auto flex max-w-7xl items-center justify-between">
            <div>
              <p className="text-[9px] font-black uppercase tracking-widest text-blue-200">Progress Primary School</p>
              <h1 className="mt-0.5 text-base font-black sm:text-lg">Student Management</h1>
            </div>
            <button type="button" onClick={() => navigate(-1)}
              className="rounded-lg border border-white/30 px-3 py-1.5 text-xs font-bold text-white/90 transition hover:border-white hover:text-white">
              ← Back
            </button>
          </div>
        </div>
      )}

      <div className="registration-page mx-auto max-w-7xl px-3 py-5 sm:px-6 sm:py-7">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-[9px] font-black uppercase tracking-widest text-[#075ccb]">Student Management</p>
            <h1 className="mt-0.5 text-xl font-black text-[#071e55] sm:text-2xl">Student Admission Form</h1>
          </div>
          <button type="button" onClick={() => navigate(-1)}
            className="rounded-xl border border-[#c8d8f0] bg-white px-4 py-2 text-xs font-black text-[#071e55] transition hover:border-[#075ccb]">
            ← Back
          </button>
        </div>

        {/* Step progress */}
        <div className="mb-6 overflow-x-auto">
          <div className="flex items-start min-w-max sm:min-w-0 px-1">
            {STEPS.map((label, i) => (
              <React.Fragment key={i}>
                <div className="flex flex-col items-center shrink-0">
                  <div className={`w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center text-xs font-black border-2 transition-all
                    ${i < step   ? 'bg-[#075ccb] border-[#075ccb] text-white'
                    : i === step ? 'bg-white border-[#075ccb] text-[#075ccb] shadow-md'
                    : 'bg-white border-[#c8d8f0] text-slate-400'}`}>
                    {i < step ? '✓' : i + 1}
                  </div>
                  <span className={`text-[9px] mt-1 text-center w-14 sm:w-16 leading-tight hidden sm:block font-bold
                    ${i === step ? 'text-[#075ccb]' : i < step ? 'text-[#071e55]' : 'text-slate-400'}`}>
                    {label}
                  </span>
                </div>
                {i < STEPS.length - 1 && (
                  <div className={`flex-1 h-0.5 mx-1 mt-3 sm:mb-5 transition-colors
                    ${i < step ? 'bg-[#075ccb]' : 'bg-[#c8d8f0]'}`} />
                )}
              </React.Fragment>
            ))}
          </div>
        </div>

        {/* Mobile step label */}
        <p className="sm:hidden text-[10px] font-black text-[#075ccb] uppercase tracking-widest mb-3 text-center">
          Step {step + 1} of {STEPS.length} — {STEPS[step]}
        </p>

        {/* Card */}
        <div className="bg-white rounded-2xl border border-[#c8d8f0] shadow-sm overflow-hidden">

          {/* Card header */}
          <div className="hidden sm:block px-6 py-4 bg-gradient-to-r from-[#071e55] to-[#075ccb]">
            <p className="text-[9px] font-black uppercase tracking-widest text-blue-200">
              Step {step + 1} of {STEPS.length}
            </p>
            <h2 className="text-base font-black text-white mt-0.5">{STEPS[step]}</h2>
          </div>

          <form onSubmit={handleSubmit} noValidate>
            {/* Fields */}
            <div className="px-4 sm:px-6 py-5 sm:py-6 bg-white">
              {panels[step]}
            </div>

            {/* Nav bar */}
            <div className="px-4 sm:px-6 py-4 border-t border-[#e8f0fc] bg-[#f0f6ff] rounded-b-2xl flex items-center justify-between gap-3">
              <button type="button" onClick={back} disabled={step === 0}
                className="px-4 sm:px-5 py-2 border border-[#c8d8f0] text-[#071e55] text-sm font-bold rounded-xl
                  hover:bg-white hover:border-[#075ccb] disabled:opacity-30 disabled:cursor-not-allowed transition min-w-[72px]">
                Back
              </button>

              <span className="text-xs text-slate-400 font-bold tabular-nums shrink-0">
                {step + 1} / {STEPS.length}
              </span>

              {step < STEPS.length - 1 ? (
                <button type="button" onClick={next}
                  className="px-4 sm:px-6 py-2 bg-[#075ccb] hover:bg-[#071e55] text-white text-sm
                    font-black rounded-xl transition min-w-[72px] shadow-sm">
                  Next →
                </button>
              ) : (
                <button type="submit" disabled={loading}
                  className="px-4 sm:px-6 py-2 bg-[#071e55] hover:bg-[#075ccb] disabled:opacity-50
                    text-white text-sm font-black rounded-xl transition flex items-center gap-2 min-w-[110px] justify-center shadow-sm">
                  {loading && (
                    <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  )}
                  {loading ? 'Saving…' : 'Register Student'}
                </button>
              )}
            </div>
          </form>
        </div>

        <p className="text-xs text-slate-400 mt-3 text-center font-semibold">
          Fields marked <span className="text-red-400 font-black">*</span> are required
        </p>

        {registeredStudent && <ParentSlip student={registeredStudent} />}
      </div>
    </div>
  );
};

export default StudentForm;
