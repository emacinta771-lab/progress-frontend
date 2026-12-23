import { Link } from 'react-router-dom';
import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { gradeAPI, studentAPI, teacherAPI } from '../services/api';
import TeacherNav from './TeacherNav';
import { useAuth } from '../context/AuthContext';

// ── constants ─────────────────────────────────────────────────────────────────
const SUBJECT_OPTIONS = ['', 'English', 'Mathematics', 'Science', 'Social Studies', 'Agriculture', 'Chichewa', 'Bible Knowledge'];
const TERM_OPTIONS = ['Term 1', 'Term 2', 'Term 3'];
const ASSESSMENT_OPTIONS = ['Test 1', 'Test 2', 'End of Term Exam'];
const EMPTY_LIST = [];
const defaultAcademicYear = `${new Date().getFullYear()}/${new Date().getFullYear() + 1}`;

// ── helpers ───────────────────────────────────────────────────────────────────
const termLabelToInt = (label) => {
  const n = parseInt(String(label).replace(/\D/g, ''), 10);
  return isNaN(n) ? 1 : n;
};
const termIntToLabel = (n) => {
  const num = parseInt(n, 10);
  return Number.isNaN(num) ? 'Term 1' : `Term ${num}`;
};
const normalizeAssessmentType = (grade) => {
  if (grade?.assessment_type && ASSESSMENT_OPTIONS.includes(grade.assessment_type)) return grade.assessment_type;
  const m = String(grade?.notes || '').match(/^\[(Test 1|Test 2|End of Term Exam)\]\s*/i);
  if (m?.[1]) return m[1].replace(/test\s*1/i,'Test 1').replace(/test\s*2/i,'Test 2').replace(/end of term exam/i,'End of Term Exam');
  return 'End of Term Exam';
};
const normalizeTermLabel = (v) => {
  if (typeof v === 'number') return `Term ${v}`;
  const raw = String(v || '').trim();
  if (/^term\s*\d+/i.test(raw)) { const n = parseInt(raw.replace(/\D/g,''),10); return Number.isNaN(n)?'Term 1':`Term ${n}`; }
  const n = parseInt(raw,10);
  return Number.isNaN(n)?'Term 1':`Term ${n}`;
};
const scoreToGrade = (score) => {
  const n = Number(score);
  if (Number.isNaN(n)) return '';
  if (n >= 80) return 'A';
  if (n >= 70) return 'B';
  if (n >= 60) return 'C';
  if (n >= 50) return 'D';
  return 'F';
};
const gradeBadgeCls = (g) => ({
  A: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  B: 'bg-sky-50 text-sky-700 border-sky-200',
  C: 'bg-amber-50 text-amber-700 border-amber-200',
  D: 'bg-orange-50 text-orange-700 border-orange-200',
  F: 'bg-red-50 text-red-600 border-red-200',
}[g] ?? 'bg-slate-100 text-slate-500 border-slate-200');

const sortStudents = (students) => [...students].sort((a, b) => {
  if (a.current_standard !== b.current_standard) return Number(a.current_standard) - Number(b.current_standard);
  if ((a.current_class||'') !== (b.current_class||'')) return (a.current_class||'').localeCompare(b.current_class||'');
  return `${a.first_name} ${a.last_name}`.localeCompare(`${b.first_name} ${b.last_name}`);
});

const buildDrafts = (students, grades, classAssignment) => {
  const latest = new Map();
  grades.forEach(g => { if (!latest.has(g.student_id)) latest.set(g.student_id, g); });
  return students.reduce((acc, s) => {
    const ex = latest.get(s.id);
    acc[s.student_id] = {
      subject: ex?.subject || '',
      score: ex?.score ?? '',
      term: ex?.term ? termIntToLabel(ex.term) : 'Term 1',
      assessment_type: normalizeAssessmentType(ex),
      academic_year: ex?.academic_year || classAssignment?.assigned_academic_year || defaultAcademicYear,
      notes: ex?.notes || '',
    };
    return acc;
  }, {});
};

// SVG progress chart — themed colours
const renderProgressSvg = (points) => {
  const W=760, H=280, pL=56, pR=28, pT=24, pB=52;
  const cW=W-pL-pR, cH=H-pT-pB;
  const labels = ASSESSMENT_OPTIONS;
  const coords = labels.map((label, i) => {
    const x = pL + (i*cW)/(labels.length-1);
    const raw = points[label];
    if (raw===null||raw===undefined) return { x, y:null, label, value:null };
    return { x, y: pT+cH-(Number(raw)/100)*cH, label, value:Number(raw) };
  });
  const line = coords.filter(p=>p.y!==null).map((p,i)=>`${i===0?'M':'L'} ${p.x} ${p.y}`).join(' ');
  return `
    <svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg">
      <rect x="0" y="0" width="${W}" height="${H}" fill="#f8fbff"/>
      <text x="${W/2}" y="18" text-anchor="middle" font-size="13" font-family="Arial,sans-serif" fill="#071e55" font-weight="900">Learner Progress</text>
      <line x1="${pL}" y1="${pT}" x2="${pL}" y2="${pT+cH}" stroke="#c8d8f0" stroke-width="1"/>
      <line x1="${pL}" y1="${pT+cH}" x2="${pL+cW}" y2="${pT+cH}" stroke="#c8d8f0" stroke-width="1"/>
      ${[0,25,50,75,100].map(tick=>{
        const y=pT+cH-(tick/100)*cH;
        return `<line x1="${pL}" y1="${y}" x2="${pL+cW}" y2="${y}" stroke="#e8f0fc" stroke-width="1"/>
                <text x="${pL-8}" y="${y+4}" text-anchor="end" font-size="10" fill="#075ccb" font-family="Arial,sans-serif" font-weight="700">${tick}</text>`;
      }).join('')}
      ${line?`<path d="${line}" fill="none" stroke="#075ccb" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`:''}
      ${coords.map(p=>{
        if(p.y===null) return `
          <text x="${p.x}" y="${pT+cH+18}" text-anchor="middle" font-size="10" fill="#94a3b8" font-family="Arial,sans-serif">${p.label}</text>
          <text x="${p.x}" y="${pT+cH-8}" text-anchor="middle" font-size="10" fill="#c8d8f0" font-family="Arial,sans-serif">N/A</text>`;
        return `
          <circle cx="${p.x}" cy="${p.y}" r="5" fill="#075ccb" stroke="#fff" stroke-width="2"/>
          <text x="${p.x}" y="${p.y-10}" text-anchor="middle" font-size="10" fill="#071e55" font-family="Arial,sans-serif" font-weight="900">${p.value}</text>
          <text x="${p.x}" y="${pT+cH+18}" text-anchor="middle" font-size="10" fill="#075ccb" font-family="Arial,sans-serif">${p.label}</text>`;
      }).join('')}
    </svg>`;
};

// ── Component ─────────────────────────────────────────────────────────────────
const GradeManagement = () => {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [draftOverrides, setDraftOverrides] = useState({});
  const [savingStudentId, setSavingStudentId] = useState('');
  const [message, setMessage] = useState(null);
  const [error, setError] = useState('');
  const [progressStudentId, setProgressStudentId] = useState('');
  const [progressSubject, setProgressSubject] = useState('');
  const [progressTerm, setProgressTerm] = useState('Term 1');

  const gradesQuery = useQuery({
    queryKey: ['grade-register', user?.id, user?.role],
    enabled: Boolean(user?.id),
    queryFn: async () => {
      const [gRes, sRes] = await Promise.all([
        gradeAPI.getAll(),
        user.role === 'teacher' ? teacherAPI.getStudents(user.id) : studentAPI.getAll(),
      ]);
      const all = user.role === 'teacher'
        ? sortStudents(sRes.data.students || [])
        : sortStudents((sRes.data.students || []).filter(s => s.enrollment_status === 'Active'));
      const ids = new Set(all.map(s => s.id));
      return {
        class_assignment: sRes.data.class_assignment || null,
        students: all,
        grades: (gRes.data.grades || []).filter(g => ids.has(g.student_id)),
      };
    },
  });

  const saveMutation = useMutation({
    mutationFn: (payload) => gradeAPI.enterGrades(payload),
    onSuccess: async (_, payload) => {
      setDraftOverrides(prev => { const n={...prev}; delete n[payload.student_id]; return n; });
      await queryClient.invalidateQueries({ queryKey: ['grade-register', user?.id, user?.role] });
    },
  });

  const classAssignment = gradesQuery.data?.class_assignment ?? null;
  const students        = gradesQuery.data?.students ?? EMPTY_LIST;
  const grades          = gradesQuery.data?.grades   ?? EMPTY_LIST;
  const drafts          = buildDrafts(students, grades, classAssignment);

  const progressStudent = useMemo(() =>
    progressStudentId ? students.find(s => s.student_id === progressStudentId) || null : null,
    [students, progressStudentId]);

  const progressSeries = useMemo(() => {
    if (!progressStudent || !progressSubject) return null;
    const sg = grades
      .filter(g => g.student_id===progressStudent.id && g.subject===progressSubject && normalizeTermLabel(g.term)===progressTerm)
      .map(g => ({ ...g, assessment_type: normalizeAssessmentType(g) }));
    const buckets = { 'Test 1':[], 'Test 2':[], 'End of Term Exam':[] };
    sg.forEach(g => { const n=Number(g.score); if(!Number.isNaN(n) && buckets[g.assessment_type]) buckets[g.assessment_type].push(n); });
    const mean = arr => arr.length ? Number((arr.reduce((s,v)=>s+v,0)/arr.length).toFixed(1)) : null;
    const pts = { 'Test 1':mean(buckets['Test 1']), 'Test 2':mean(buckets['Test 2']), 'End of Term Exam':mean(buckets['End of Term Exam']) };
    const def = Object.values(pts).filter(v=>v!==null);
    return { points:pts, average: def.length ? Number((def.reduce((s,v)=>s+v,0)/def.length).toFixed(1)) : null, count:def.length };
  }, [grades, progressStudent, progressSubject, progressTerm]);

  const handleDraftChange = (studentId, field, value) =>
    setDraftOverrides(prev => ({ ...prev, [studentId]: { ...prev[studentId], [field]: value } }));

  const handleSaveGrade = async (student) => {
    const draft = { ...drafts[student.student_id], ...draftOverrides[student.student_id] };
    if (!draft?.subject || draft.score==='') { setMessage({ type:'error', text:'Select a subject and enter a score.' }); return; }
    if (!draft?.assessment_type)             { setMessage({ type:'error', text:'Select an assessment type.' }); return; }
    const n = Number(draft.score);
    if (Number.isNaN(n)||n<0||n>100)         { setMessage({ type:'error', text:'Score must be 0–100.' }); return; }
    try {
      setSavingStudentId(student.student_id); setError(''); setMessage(null);
      await saveMutation.mutateAsync({
        student_id: student.student_id, subject: draft.subject, score: n,
        grade: scoreToGrade(n), term: termLabelToInt(draft.term),
        assessment_type: draft.assessment_type, academic_year: draft.academic_year,
        notes: draft.notes?.trim() || null,
      });
      setMessage({ type:'success', text:`Saved grade for ${student.first_name} ${student.last_name}.` });
    } catch (err) {
      setMessage({ type:'error', text: err.response?.data?.error || 'Failed to save grade.' });
    } finally { setSavingStudentId(''); }
  };

  const noClass    = user?.role === 'teacher' && !classAssignment?.class_name;
  const queryError = gradesQuery.error?.response?.data?.error || gradesQuery.error?.message || '';

  // shared input / select class
  const inputCls = 'rounded-xl border border-[#c8d8f0] bg-[#f8fbff] px-3 py-2 text-sm font-semibold text-[#071e55] focus:outline-none focus:ring-2 focus:ring-[#075ccb] focus:border-[#075ccb]';

  // ── Loading ───────────────────────────────────────────────────────────────
  if (gradesQuery.isPending) return (
    <div className="min-h-screen bg-[#f0f6ff]">
      <TeacherNav />
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-5 animate-pulse">
        <div className="rounded-2xl bg-[#c8d8f0] h-28" />
        <div className="bg-white rounded-2xl border border-[#c8d8f0] overflow-hidden">
          <div className="h-10 bg-[#c8d8f0]" />
          {[...Array(6)].map((_, i) => (
            <div key={i} className="flex gap-4 px-4 py-3 border-b border-[#e8f0fc]">
              <div className="h-4 bg-[#e8f0fc] rounded w-32" />
              <div className="h-4 bg-[#e8f0fc] rounded w-24" />
              <div className="h-8 bg-[#e8f0fc] rounded w-28" />
              <div className="h-8 bg-[#e8f0fc] rounded w-16" />
              <div className="h-8 bg-[#e8f0fc] rounded w-24 ml-auto" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <div className="min-h-screen bg-[#f0f6ff]">
      <TeacherNav />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-5">

        {/* ── Page header ─────────────────────────────────────────────── */}
        <div className="rounded-2xl overflow-hidden border border-[#c8d8f0] shadow-sm">
          <div className="bg-gradient-to-r from-[#071e55] to-[#075ccb] px-5 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <p className="text-[9px] font-black uppercase tracking-widest text-blue-200">Academic Assessment</p>
              <h1 className="mt-0.5 text-xl font-black text-white">Grade Management</h1>
              {classAssignment?.class_name && (
                <p className="text-xs text-blue-200 mt-1">{classAssignment.class_name}</p>
              )}
            </div>
            <div className="flex gap-3">
              <div className="rounded-xl bg-white/10 border border-white/20 px-4 py-2 text-center">
                <p className="text-[9px] font-black uppercase tracking-widest text-blue-200">Entries</p>
                <p className="text-2xl font-black text-white">{grades.length}</p>
              </div>
              <div className="rounded-xl bg-white/10 border border-white/20 px-4 py-2 text-center">
                <p className="text-[9px] font-black uppercase tracking-widest text-blue-200">Students</p>
                <p className="text-2xl font-black text-white">{students.length}</p>
              </div>
            </div>
          </div>
          <div className="bg-white border-t border-[#c8d8f0] px-5 py-2.5">
            <p className="text-[10px] font-black uppercase tracking-widest text-[#075ccb]">
              Enter marks per student, subject and assessment
            </p>
          </div>
        </div>

        {/* ── Alerts ──────────────────────────────────────────────────── */}
        {(error || queryError) && (
          <div className="flex items-center justify-between rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-bold text-red-600">
            <span>{error || queryError}</span>
            <button onClick={() => setError('')} className="ml-3 text-lg">×</button>
          </div>
        )}
        {message && (
          <div className={`flex items-center justify-between rounded-xl border px-4 py-3 text-sm font-bold
            ${message.type==='success' ? 'bg-emerald-50 border-emerald-200 text-emerald-700' : 'bg-red-50 border-red-200 text-red-600'}`}>
            <span>{message.text}</span>
            <button onClick={() => setMessage(null)} className="ml-3 text-lg">×</button>
          </div>
        )}

        {/* ── No class ────────────────────────────────────────────────── */}
        {noClass ? (
          <div className="rounded-2xl border border-dashed border-[#c8d8f0] bg-white px-6 py-12 text-center">
            <p className="text-sm font-semibold text-slate-500 mb-4">Set up your class before entering grades.</p>
            <Link to="/my-class"
              className="inline-flex rounded-xl bg-[#075ccb] hover:bg-[#071e55] px-5 py-2.5 text-sm font-black text-white transition">
              Create My Class
            </Link>
          </div>
        ) : (<>

          {/* ── Entry table ─────────────────────────────────────────── */}
          <div className="bg-white rounded-2xl border border-[#c8d8f0] shadow-sm overflow-hidden">
            <div className="bg-gradient-to-r from-[#071e55] to-[#075ccb] px-5 py-3">
              <p className="text-[9px] font-black uppercase tracking-widest text-blue-200">
                Grade entry · {students.length} learner{students.length!==1?'s':''}
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-[#f0f6ff] border-b border-[#c8d8f0] text-[10px] font-black uppercase tracking-wide text-[#075ccb]">
                    <th className="px-4 py-3 text-left">Student</th>
                    <th className="px-4 py-3 text-left">Class</th>
                    <th className="px-4 py-3 text-left">Subject</th>
                    <th className="px-4 py-3 text-left">Score</th>
                    <th className="px-4 py-3 text-left">Grade</th>
                    <th className="px-4 py-3 text-left">Assessment</th>
                    <th className="px-4 py-3 text-left">Term</th>
                    <th className="px-4 py-3 text-left">Acad. Year</th>
                    <th className="px-4 py-3 text-left">Notes</th>
                    <th className="px-4 py-3 text-left">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e8f0fc]">
                  {students.length === 0 ? (
                    <tr><td colSpan="10" className="text-center py-14 text-slate-400 font-semibold text-sm">No active students available.</td></tr>
                  ) : students.map((student) => {
                    const draft = {
                      subject:'', score:'', assessment_type:'End of Term Exam',
                      term:'Term 1', academic_year: classAssignment?.assigned_academic_year || defaultAcademicYear, notes:'',
                      ...(drafts[student.student_id]||{}),
                      ...(draftOverrides[student.student_id]||{}),
                    };
                    const g = scoreToGrade(draft.score);
                    const isSaving = savingStudentId === student.student_id;

                    return (
                      <tr key={student.student_id} className="hover:bg-[#f8fbff] transition">
                        <td className="px-4 py-3 font-bold text-[#071e55] whitespace-nowrap">
                          {student.first_name} {student.last_name}
                        </td>
                        <td className="px-4 py-3 text-xs font-semibold text-slate-500">
                          Std {student.current_standard}{student.current_class?` · ${student.current_class}`:''}
                        </td>
                        <td className="px-4 py-3">
                          <select value={draft.subject}
                            onChange={e => handleDraftChange(student.student_id,'subject',e.target.value)}
                            className={`${inputCls} min-w-[140px]`}>
                            {SUBJECT_OPTIONS.map(s => <option key={s||'blank'} value={s}>{s||'Select subject'}</option>)}
                          </select>
                        </td>
                        <td className="px-4 py-3">
                          <input type="number" min="0" max="100" value={draft.score}
                            onChange={e => handleDraftChange(student.student_id,'score',e.target.value)}
                            className={`${inputCls} min-w-[90px]`} />
                        </td>
                        <td className="px-4 py-3">
                          <span className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-black border ${g ? gradeBadgeCls(g) : 'bg-slate-100 text-slate-400 border-slate-200'}`}>
                            {g || '—'}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <select value={draft.assessment_type}
                            onChange={e => handleDraftChange(student.student_id,'assessment_type',e.target.value)}
                            className={`${inputCls} min-w-[160px]`}>
                            {ASSESSMENT_OPTIONS.map(a => <option key={a} value={a}>{a}</option>)}
                          </select>
                        </td>
                        <td className="px-4 py-3">
                          <select value={draft.term}
                            onChange={e => handleDraftChange(student.student_id,'term',e.target.value)}
                            className={`${inputCls} min-w-[110px]`}>
                            {TERM_OPTIONS.map(t => <option key={t} value={t}>{t}</option>)}
                          </select>
                        </td>
                        <td className="px-4 py-3">
                          <input type="text" value={draft.academic_year}
                            onChange={e => handleDraftChange(student.student_id,'academic_year',e.target.value)}
                            className={`${inputCls} min-w-[120px]`} />
                        </td>
                        <td className="px-4 py-3">
                          <input type="text" value={draft.notes} placeholder="Optional"
                            onChange={e => handleDraftChange(student.student_id,'notes',e.target.value)}
                            className={`${inputCls} min-w-[150px] placeholder-slate-300`} />
                        </td>
                        <td className="px-4 py-3">
                          <button type="button" onClick={() => handleSaveGrade(student)} disabled={isSaving}
                            className="rounded-xl bg-[#075ccb] hover:bg-[#071e55] disabled:opacity-50 disabled:cursor-not-allowed px-4 py-2 text-xs font-black text-white transition flex items-center gap-1.5 whitespace-nowrap">
                            {isSaving && <span className="w-3 h-3 border-2 border-white/30 border-t-white rounded-full animate-spin"/>}
                            {isSaving ? 'Saving…' : 'Save'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {grades.length > 0 && (
              <div className="bg-[#f0f6ff] border-t border-[#e8f0fc] px-5 py-2.5">
                <p className="text-[10px] font-black uppercase tracking-widest text-[#075ccb]">
                  {grades.length} grade record{grades.length!==1?'s':''} saved
                </p>
              </div>
            )}
          </div>

          {/* ── Recent grades ───────────────────────────────────────── */}
          {grades.length > 0 && (
            <div className="bg-white rounded-2xl border border-[#c8d8f0] shadow-sm overflow-hidden">
              <div className="bg-gradient-to-r from-[#071e55] to-[#075ccb] px-5 py-3">
                <p className="text-[9px] font-black uppercase tracking-widest text-blue-200">Recent Saved Grades</p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-[#f0f6ff] border-b border-[#c8d8f0] text-[10px] font-black uppercase tracking-wide text-[#075ccb]">
                      <th className="px-4 py-3 text-left">Student</th>
                      <th className="px-4 py-3 text-left">Subject</th>
                      <th className="px-4 py-3 text-left">Score</th>
                      <th className="px-4 py-3 text-left">Grade</th>
                      <th className="px-4 py-3 text-left">Assessment</th>
                      <th className="px-4 py-3 text-left">Term</th>
                      <th className="px-4 py-3 text-left">Acad. Year</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e8f0fc]">
                    {grades.slice(0,10).map(grade => (
                      <tr key={grade.id} className="hover:bg-[#f8fbff] transition">
                        <td className="px-4 py-3 font-bold text-[#071e55]">{grade.first_name} {grade.last_name}</td>
                        <td className="px-4 py-3 text-xs font-semibold text-slate-500">{grade.subject}</td>
                        <td className="px-4 py-3 font-black text-[#071e55]">{grade.score}</td>
                        <td className="px-4 py-3">
                          <span className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-black border ${gradeBadgeCls(grade.grade)}`}>
                            {grade.grade}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-500 font-semibold">{normalizeAssessmentType(grade)}</td>
                        <td className="px-4 py-3 text-xs text-slate-500 font-semibold">{normalizeTermLabel(grade.term)}</td>
                        <td className="px-4 py-3 text-xs text-slate-400">{grade.academic_year}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ── Progress chart ──────────────────────────────────────── */}
          <div className="bg-white rounded-2xl border border-[#c8d8f0] shadow-sm overflow-hidden">
            <div className="bg-gradient-to-r from-[#071e55] to-[#075ccb] px-5 py-3">
              <p className="text-[9px] font-black uppercase tracking-widest text-blue-200">Learner Progress</p>
            </div>
            <div className="p-5 space-y-4">
              <p className="text-[10px] font-black uppercase tracking-widest text-[#075ccb]">
                Track Test 1, Test 2 and End of Term performance
              </p>

              {/* Filters */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <select value={progressStudentId} onChange={e => setProgressStudentId(e.target.value)}
                  className={inputCls}>
                  <option value="">Select learner</option>
                  {students.map(s => (
                    <option key={s.student_id} value={s.student_id}>
                      {s.first_name} {s.last_name}
                    </option>
                  ))}
                </select>
                <select value={progressSubject} onChange={e => setProgressSubject(e.target.value)}
                  className={inputCls}>
                  <option value="">Select subject</option>
                  {SUBJECT_OPTIONS.filter(Boolean).map(s => <option key={s} value={s}>{s}</option>)}
                </select>
                <select value={progressTerm} onChange={e => setProgressTerm(e.target.value)}
                  className={inputCls}>
                  {TERM_OPTIONS.map(t => <option key={t} value={t}>{t}</option>)}
                </select>
              </div>

              {!progressSeries || !progressStudent || !progressSubject ? (
                <div className="rounded-xl border border-dashed border-[#c8d8f0] bg-[#f8fbff] px-4 py-12 text-center">
                  <p className="text-sm font-semibold text-slate-400">Select a learner and subject to generate the progress chart.</p>
                </div>
              ) : (() => {
                const subtitle   = `${progressStudent.first_name} ${progressStudent.last_name} · ${progressSubject} · ${progressTerm}`;
                const generatedAt = new Date().toLocaleString('en-GB');
                const graphSvg   = renderProgressSvg(progressSeries.points);
                const htmlDoc = `<html><head><meta charset="utf-8"/><title>Learner Progress</title>
                  <style>body{font-family:Arial,sans-serif;color:#111;padding:20px;background:#fff}
                  .hdr{background:linear-gradient(135deg,#071e55 0%,#075ccb 100%);color:#fff;padding:12px 16px;border-radius:6px;margin-bottom:14px}
                  .hdr h1{font-size:18px;font-weight:900;margin-bottom:3px}.hdr p{font-size:9px;color:#b8d4f8;letter-spacing:.08em}
                  .meta{font-size:11px;color:#075ccb;margin-bottom:12px;font-weight:700}
                  .chart{border:1px solid #c8d8f0;border-radius:10px;padding:10px;background:#f8fbff}</style></head>
                  <body><div class="hdr"><h1>Learner Progress</h1><p>${subtitle}</p></div>
                  <div class="meta">Average Score: ${progressSeries.average ?? 'N/A'} · Generated: ${generatedAt}</div>
                  <div class="chart">${graphSvg}</div></body></html>`;

                const downloadDoc = () => {
                  const a = Object.assign(document.createElement('a'), {
                    href: URL.createObjectURL(new Blob([htmlDoc],{type:'application/msword'})),
                    download: `progress-${progressStudent.student_id}-${progressSubject.replace(/\s+/g,'-').toLowerCase()}.doc`,
                  });
                  document.body.appendChild(a); a.click(); a.remove();
                };
                const downloadPdf = () => {
                  const w = window.open('','_blank','width=1000,height=700');
                  if (!w) { setMessage({type:'error',text:'Allow pop-ups to export PDF.'}); return; }
                  w.document.write(htmlDoc); w.document.close(); w.focus(); w.print();
                };

                return (
                  <div className="space-y-3">
                    <div className="rounded-xl border border-[#c8d8f0] bg-[#f8fbff] p-3 overflow-x-auto"
                      dangerouslySetInnerHTML={{ __html: graphSvg }} />
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="text-xs font-bold text-[#075ccb]">
                        {subtitle} · Average:{' '}
                        <span className="text-[#071e55]">{progressSeries.average ?? 'N/A'}</span>
                      </div>
                      <div className="flex gap-2">
                        <button type="button" onClick={downloadDoc}
                          className="px-4 py-2 text-xs font-black border border-[#c8d8f0] text-[#071e55] rounded-xl hover:bg-[#f0f6ff] transition">
                          Download Document
                        </button>
                        <button type="button" onClick={downloadPdf}
                          className="px-4 py-2 text-xs font-black bg-[#075ccb] hover:bg-[#071e55] text-white rounded-xl transition">
                          Download PDF
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })()}
            </div>
          </div>
        </>)}
      </div>
    </div>
  );
};

export default GradeManagement;
