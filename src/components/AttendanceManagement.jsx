import { Link } from 'react-router-dom';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { attendanceAPI, studentAPI, teacherAPI } from '../services/api';
import TeacherNav from './TeacherNav';
import { useAuth } from '../context/AuthContext';

// ── constants ─────────────────────────────────────────────────────────────────
const STATUS_OPTIONS = ['', 'Present', 'Absent', 'Late'];

const todayIso = () => new Date().toISOString().split('T')[0];

const normalizeTime = (value) => {
  if (!value) return '';
  return String(value).slice(0, 5);
};

// ── helpers ───────────────────────────────────────────────────────────────────
const sortStudents = (students) => [...students].sort((a, b) => {
  if (a.current_standard !== b.current_standard)
    return Number(a.current_standard) - Number(b.current_standard);
  if ((a.current_class || '') !== (b.current_class || ''))
    return (a.current_class || '').localeCompare(b.current_class || '');
  return `${a.first_name} ${a.last_name}`.localeCompare(`${b.first_name} ${b.last_name}`);
});

const buildDrafts = (students, records) => {
  const byId = new Map(records.map((r) => [r.student_id, r]));
  return students.reduce((acc, s) => {
    const ex = byId.get(s.id);
    acc[s.student_id] = {
      status: ex?.status || '',
      check_in_time: normalizeTime(ex?.check_in_time),
      check_out_time: normalizeTime(ex?.check_out_time),
      notes: ex?.notes || '',
    };
    return acc;
  }, {});
};

// Status pill for saved records
const StatusPill = ({ status }) => {
  const map = {
    Present: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    Absent:  'bg-red-50 text-red-600 border-red-200',
    Late:    'bg-amber-50 text-amber-700 border-amber-200',
  };
  if (!status) return <span className="text-slate-300 text-xs">—</span>;
  return (
    <span className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-black border ${map[status] ?? 'bg-slate-100 text-slate-500 border-slate-200'}`}>
      {status}
    </span>
  );
};

// ── Component ─────────────────────────────────────────────────────────────────
const AttendanceManagement = () => {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [draftOverrides, setDraftOverrides] = useState({});
  const [savingStudentId, setSavingStudentId] = useState('');
  const [message, setMessage] = useState(null);
  const [error, setError] = useState('');

  const attendanceQuery = useQuery({
    queryKey: ['attendance-register', user?.id, user?.role],
    enabled: Boolean(user?.id),
    queryFn: async () => {
      const [attRes, stuRes] = await Promise.all([
        attendanceAPI.getToday(),
        user.role === 'teacher' ? teacherAPI.getStudents(user.id) : studentAPI.getAll(),
      ]);
      const today = attRes.data.attendance || [];
      const all   = user.role === 'teacher'
        ? sortStudents(stuRes.data.students || [])
        : sortStudents((stuRes.data.students || []).filter(s => s.enrollment_status === 'Active'));
      const ids = new Set(all.map(s => s.id));
      return {
        class_assignment: stuRes.data.class_assignment || null,
        students: all,
        attendance: today.filter(r => ids.has(r.student_id)),
      };
    },
  });

  const saveMutation = useMutation({
    mutationFn: (payload) => attendanceAPI.record(payload),
    onSuccess: async (_, payload) => {
      setDraftOverrides(prev => { const n = { ...prev }; delete n[payload.student_id]; return n; });
      await queryClient.invalidateQueries({ queryKey: ['attendance-register', user?.id, user?.role] });
    },
  });

  const classAssignment = attendanceQuery.data?.class_assignment || null;
  const students        = attendanceQuery.data?.students || [];
  const attendance      = attendanceQuery.data?.attendance || [];
  const drafts          = buildDrafts(students, attendance);

  const presentCount = attendance.filter(r => r.status === 'Present' || r.status === 'Late').length;
  const absentCount  = attendance.filter(r => r.status === 'Absent').length;

  const handleDraftChange = (studentId, field, value) => {
    setDraftOverrides(prev => ({ ...prev, [studentId]: { ...prev[studentId], [field]: value } }));
  };

  const handleSave = async (student) => {
    const draft = { ...drafts[student.student_id], ...draftOverrides[student.student_id] };
    if (!draft?.status) {
      setMessage({ type: 'error', text: 'Select a status before saving.' });
      return;
    }
    try {
      setSavingStudentId(student.student_id);
      setError(''); setMessage(null);
      await saveMutation.mutateAsync({
        student_id: student.student_id,
        date: todayIso(),
        status: draft.status,
        check_in_time:  draft.check_in_time  || null,
        check_out_time: draft.check_out_time || null,
        notes: draft.notes?.trim() || null,
      });
      setMessage({ type: 'success', text: `Saved for ${student.first_name} ${student.last_name}.` });
    } catch (err) {
      setMessage({ type: 'error', text: err.response?.data?.error || `Failed to save.` });
    } finally { setSavingStudentId(''); }
  };

  const noClass    = user?.role === 'teacher' && !classAssignment?.class_name;
  const queryError = attendanceQuery.error?.response?.data?.error || attendanceQuery.error?.message || '';

  // ── Loading ───────────────────────────────────────────────────────────────
  if (attendanceQuery.isPending) return (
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
              <div className="h-4 bg-[#e8f0fc] rounded w-20" />
              <div className="h-8 bg-[#e8f0fc] rounded w-32 ml-auto" />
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
              <p className="text-[9px] font-black uppercase tracking-widest text-blue-200">Daily Register</p>
              <h1 className="mt-0.5 text-xl font-black text-white">Attendance Management</h1>
              {classAssignment?.class_name && (
                <p className="text-xs text-blue-200 mt-1">{classAssignment.class_name}</p>
              )}
            </div>
            <div className="flex gap-3">
              <div className="rounded-xl bg-white/10 border border-white/20 px-4 py-2 text-center">
                <p className="text-[9px] font-black uppercase tracking-widest text-blue-200">Present</p>
                <p className="text-2xl font-black text-white">{presentCount}</p>
              </div>
              <div className="rounded-xl bg-white/10 border border-white/20 px-4 py-2 text-center">
                <p className="text-[9px] font-black uppercase tracking-widest text-blue-200">Absent</p>
                <p className="text-2xl font-black text-white">{absentCount}</p>
              </div>
              <div className="rounded-xl bg-white/10 border border-white/20 px-4 py-2 text-center">
                <p className="text-[9px] font-black uppercase tracking-widest text-blue-200">Students</p>
                <p className="text-2xl font-black text-white">{students.length}</p>
              </div>
            </div>
          </div>

          {/* date strip */}
          <div className="bg-white border-t border-[#c8d8f0] px-5 py-2.5 flex items-center justify-between">
            <p className="text-[10px] font-black uppercase tracking-widest text-[#075ccb]">Today's Register</p>
            <p className="text-[11px] font-semibold text-slate-500">
              {new Date().toLocaleDateString('en-GB', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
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
            ${message.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
              : 'bg-red-50 border-red-200 text-red-600'}`}>
            <span>{message.text}</span>
            <button onClick={() => setMessage(null)} className="ml-3 text-lg">×</button>
          </div>
        )}

        {/* ── No class ────────────────────────────────────────────────── */}
        {noClass ? (
          <div className="rounded-2xl border border-dashed border-[#c8d8f0] bg-white px-6 py-12 text-center">
            <p className="text-sm font-semibold text-slate-500 mb-4">Set up your class first before taking attendance.</p>
            <Link to="/my-class"
              className="inline-flex rounded-xl bg-[#075ccb] hover:bg-[#071e55] px-5 py-2.5 text-sm font-black text-white transition">
              Create My Class
            </Link>
          </div>
        ) : (

          /* ── Register table ─────────────────────────────────────────── */
          <div className="bg-white rounded-2xl border border-[#c8d8f0] shadow-sm overflow-hidden">
            <div className="bg-gradient-to-r from-[#071e55] to-[#075ccb] px-5 py-3">
              <p className="text-[9px] font-black uppercase tracking-widest text-blue-200">
                {students.length} learner{students.length !== 1 ? 's' : ''} · {attendance.length} saved today
              </p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-[#f0f6ff] border-b border-[#c8d8f0] text-[10px] font-black uppercase tracking-wide text-[#075ccb]">
                    <th className="px-4 py-3 text-left">Student</th>
                    <th className="px-4 py-3 text-left">LIN Code</th>
                    <th className="px-4 py-3 text-left">Class</th>
                    <th className="px-4 py-3 text-left">Status</th>
                    <th className="px-4 py-3 text-left">Check In</th>
                    <th className="px-4 py-3 text-left">Check Out</th>
                    <th className="px-4 py-3 text-left">Notes</th>
                    <th className="px-4 py-3 text-left">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e8f0fc]">
                  {students.length === 0 ? (
                    <tr>
                      <td colSpan="8" className="text-center py-14 text-slate-400 font-semibold text-sm">
                        No active students available.
                      </td>
                    </tr>
                  ) : students.map((student) => {
                    const draft = {
                      status: '', check_in_time: '', check_out_time: '', notes: '',
                      ...(drafts[student.student_id] || {}),
                      ...(draftOverrides[student.student_id] || {}),
                    };
                    const isSaving = savingStudentId === student.student_id;

                    return (
                      <tr key={student.student_id} className="hover:bg-[#f8fbff] transition">
                        <td className="px-4 py-3 font-bold text-[#071e55] whitespace-nowrap">
                          {student.first_name} {student.last_name}
                        </td>
                        <td className="px-4 py-3">
                          <span className="font-mono text-[11px] font-black bg-[#f0f6ff] text-[#075ccb] border border-[#c8d8f0] px-2 py-0.5 rounded-lg">
                            {student.lin_code || student.student_code}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-xs font-semibold text-slate-500">
                          Std {student.current_standard}{student.current_class ? ` · ${student.current_class}` : ''}
                        </td>
                        <td className="px-4 py-3">
                          <select
                            value={draft.status}
                            onChange={e => handleDraftChange(student.student_id, 'status', e.target.value)}
                            className="min-w-[130px] rounded-xl border border-[#c8d8f0] bg-[#f8fbff] px-3 py-2 text-sm font-semibold text-[#071e55] focus:outline-none focus:ring-2 focus:ring-[#075ccb] focus:border-[#075ccb]"
                          >
                            {STATUS_OPTIONS.map(s => (
                              <option key={s || 'blank'} value={s}>{s || 'Select status'}</option>
                            ))}
                          </select>
                        </td>
                        <td className="px-4 py-3">
                          <input type="time" value={draft.check_in_time}
                            onChange={e => handleDraftChange(student.student_id, 'check_in_time', e.target.value)}
                            className="min-w-[110px] rounded-xl border border-[#c8d8f0] bg-[#f8fbff] px-3 py-2 text-sm text-[#071e55] focus:outline-none focus:ring-2 focus:ring-[#075ccb]" />
                        </td>
                        <td className="px-4 py-3">
                          <input type="time" value={draft.check_out_time}
                            onChange={e => handleDraftChange(student.student_id, 'check_out_time', e.target.value)}
                            className="min-w-[110px] rounded-xl border border-[#c8d8f0] bg-[#f8fbff] px-3 py-2 text-sm text-[#071e55] focus:outline-none focus:ring-2 focus:ring-[#075ccb]" />
                        </td>
                        <td className="px-4 py-3">
                          <input type="text" value={draft.notes} placeholder="Optional"
                            onChange={e => handleDraftChange(student.student_id, 'notes', e.target.value)}
                            className="min-w-[160px] rounded-xl border border-[#c8d8f0] bg-[#f8fbff] px-3 py-2 text-sm text-[#071e55] placeholder-slate-300 focus:outline-none focus:ring-2 focus:ring-[#075ccb]" />
                        </td>
                        <td className="px-4 py-3">
                          <button type="button" onClick={() => handleSave(student)} disabled={isSaving}
                            className="rounded-xl bg-[#075ccb] hover:bg-[#071e55] disabled:opacity-50 disabled:cursor-not-allowed px-4 py-2 text-xs font-black text-white transition flex items-center gap-1.5 whitespace-nowrap">
                            {isSaving && <span className="w-3 h-3 border-2 border-white/30 border-t-white rounded-full animate-spin" />}
                            {isSaving ? 'Saving…' : 'Save'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {attendance.length > 0 && (
              <div className="bg-[#f0f6ff] border-t border-[#e8f0fc] px-5 py-2.5 flex flex-wrap gap-4 items-center">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
                  <span className="text-[10px] font-black text-slate-500 uppercase tracking-wide">{presentCount} Present</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-red-400" />
                  <span className="text-[10px] font-black text-slate-500 uppercase tracking-wide">{absentCount} Absent</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
                  <span className="text-[10px] font-black text-slate-500 uppercase tracking-wide">
                    {attendance.filter(r => r.status === 'Late').length} Late
                  </span>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default AttendanceManagement;
