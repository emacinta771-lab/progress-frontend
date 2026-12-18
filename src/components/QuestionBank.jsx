import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { questionBankAPI } from '../services/api';
import { TEACHER_SUBJECTS } from '../constants/teacherSubjects';

const EMPTY_FORM = {
  subject: 'Mathematics',
  standard: 1,
  question_text: '',
  question_type: 'short_answer',
  options: ['', ''],
  correct_answer: '',
  points: 1,
};

const typeLabel = (type) => type === 'multiple_choice' ? 'MCQ' : 'Short Answer';
const difficultyLabel = (points) => Number(points) <= 2 ? 'Easy' : Number(points) <= 5 ? 'Medium' : 'Hard';

const NAV_ITEMS = [
  ['Dashboard', '/teacher-dashboard', '⌂'],
  ['Question Bank', '/question-bank', '?'],
  ['Subjects', '/my-class', '▤'],
  ['Examinations', '/create-exam', '▣'],
  ['Students', '/my-students', '♟'],
  ['Reports', '/grades', '▥'],
  ['Settings', '/settings', '⚙'],
];

export default function QuestionBank() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [questions, setQuestions] = useState([]);
  const [search, setSearch] = useState('');
  const [subject, setSubject] = useState('All Subjects');
  const [questionType, setQuestionType] = useState('All Types');
  const [difficulty, setDifficulty] = useState('All Difficulty');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [dialog, setDialog] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const perPage = 10;

  useEffect(() => {
    let active = true;
    questionBankAPI.getAll()
      .then((response) => {
        if (active) setQuestions(response.data.questions || []);
      })
      .catch((requestError) => {
        if (active) setError(requestError.response?.data?.error || 'Could not load the question bank.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, []);

  const subjects = useMemo(() => [
    ...new Set([...TEACHER_SUBJECTS, ...questions.map((question) => question.subject).filter(Boolean)]),
  ].sort(), [questions]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return questions.filter((question) => (
      (subject === 'All Subjects' || question.subject === subject) &&
      (difficulty === 'All Difficulty' || difficultyLabel(question.points) === difficulty) &&
      (questionType === 'All Types' ||
        (questionType === 'MCQ' && question.question_type === 'multiple_choice') ||
        (questionType === 'Short Answer' && question.question_type === 'short_answer')) &&
      (!term || `${question.subject} ${question.question_text} ${question.correct_answer || ''}`.toLowerCase().includes(term))
    ));
  }, [questions, search, subject, difficulty, questionType]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / perPage));
  const effectivePage = Math.min(page, pageCount);
  const shown = filtered.slice((effectivePage - 1) * perPage, effectivePage * perPage);
  const mcqCount = questions.filter((question) => question.question_type === 'multiple_choice').length;
  const shortCount = questions.filter((question) => question.question_type === 'short_answer').length;

  const clearFilters = () => {
    setSearch('');
    setSubject('All Subjects');
    setQuestionType('All Types');
    setDifficulty('All Difficulty');
    setPage(1);
  };

  const openAdd = () => {
    setForm({ ...EMPTY_FORM, options: ['', ''] });
    setDialog({ mode: 'add' });
  };

  const openEdit = (question) => {
    setForm({
      subject: question.subject,
      standard: Number(question.standard),
      question_text: question.question_text,
      question_type: question.question_type,
      options: question.question_type === 'multiple_choice'
        ? [...(question.options || []), '', ''].slice(0, Math.max(2, (question.options || []).length))
        : ['', ''],
      correct_answer: question.correct_answer || '',
      points: Number(question.points),
    });
    setDialog({ mode: 'edit', question });
  };

  const saveQuestion = async (event) => {
    event.preventDefault();
    setError('');
    setNotice('');

    const payload = {
      subject: form.subject.trim(),
      standard: Number(form.standard),
      question_text: form.question_text.trim(),
      question_type: form.question_type,
      options: form.question_type === 'multiple_choice'
        ? form.options.map((option) => option.trim()).filter(Boolean)
        : [],
      correct_answer: form.correct_answer.trim(),
      points: Number(form.points),
    };

    try {
      setSaving(true);
      if (dialog.mode === 'edit') {
        const response = await questionBankAPI.update(dialog.question.id, payload);
        setQuestions((current) => current.map((question) =>
          question.id === dialog.question.id ? response.data.question : question));
        setNotice('Question updated successfully.');
      } else {
        const response = await questionBankAPI.create(payload);
        setQuestions((current) => [response.data.question, ...current]);
        setPage(1);
        setNotice('Question added successfully.');
      }
      setDialog(null);
    } catch (requestError) {
      setError(requestError.response?.data?.error || 'Could not save the question.');
    } finally {
      setSaving(false);
    }
  };

  const remove = async (question) => {
    if (!window.confirm('Delete this question?')) return;
    setError('');
    try {
      await questionBankAPI.delete(question.id);
      setQuestions((current) => current.filter((item) => item.id !== question.id));
      setNotice('Question deleted successfully.');
    } catch (requestError) {
      setError(requestError.response?.data?.error || 'Could not delete the question.');
    }
  };

  const visibleStart = filtered.length ? (effectivePage - 1) * perPage + 1 : 0;
  const visibleEnd = Math.min(effectivePage * perPage, filtered.length);
  const displayName = [user?.first_name, user?.last_name].filter(Boolean).join(' ') || 'Admin';
  const initials = displayName.split(/\s+/).map((part) => part[0]).slice(0, 2).join('').toUpperCase();

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <div className="min-h-screen bg-[#edf4fc] text-[#0d2a63]">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[236px] flex-col bg-gradient-to-b from-[#0754b7] to-[#08246a] text-white lg:flex">
        <div className="flex h-[128px] flex-col items-center justify-center border-b border-white/15 text-center">
          <div className="mb-1 grid h-12 w-12 place-items-center rounded-xl border-2 border-sky-200 bg-sky-50 text-2xl text-[#0879dc]">▤</div>
          <h2 className="text-xl font-black leading-tight">EduManage</h2>
          <p className="mt-0.5 text-[9px] font-medium text-blue-100">Learn · Assess · Excel</p>
        </div>
        <nav className="flex-1 space-y-1 px-3 py-4">
          {NAV_ITEMS.map(([label, path, icon]) => (
            <Link key={path} to={path}
              className={`flex h-[46px] items-center gap-3 rounded-lg px-4 text-[13px] font-bold ${
                label === 'Question Bank'
                  ? 'bg-[#168af2] text-white shadow-[0_7px_18px_rgba(0,31,95,.35)]'
                  : 'text-blue-50 hover:bg-white/10'
              }`}>
              <span className="grid w-6 place-items-center text-lg">{icon}</span>
              {label}
            </Link>
          ))}
        </nav>
        <button type="button" onClick={handleLogout}
          className="mx-3 mb-5 flex h-12 items-center gap-3 border-t border-white/15 px-4 pt-3 text-left text-[13px] font-bold text-blue-50">
          <span className="grid w-6 place-items-center text-xl">↪</span>
          Logout
        </button>
      </aside>

      <div className="lg:ml-[236px]">
        <header className="sticky top-0 z-30 flex h-[76px] items-center border-b border-blue-900/20 bg-gradient-to-r from-[#073a96] to-[#0878de] px-4 text-white shadow-sm sm:px-7">
          <div className="flex min-w-0 items-center gap-4">
            <div className="h-10 w-px bg-white/70" />
            <h1 className="whitespace-nowrap text-[25px] font-black sm:text-[32px]">Question Bank</h1>
            <p className="hidden text-sm italic text-blue-100 sm:block">Manage and organize your examination questions.</p>
          </div>
          <div className="ml-auto flex items-center gap-4">
            <button type="button" className="relative grid h-9 w-9 place-items-center" aria-label="Notifications">
              <span className="text-2xl">♢</span>
              <span className="absolute right-0 top-0 grid h-4 w-4 place-items-center rounded-full bg-red-500 text-[9px] font-black text-white">3</span>
            </button>
            <div className="flex items-center gap-2 text-sm font-bold">
              <span className="grid h-9 w-9 place-items-center rounded-full bg-sky-100 text-xs font-black text-[#0754b7]">{initials}</span>
              <span className="hidden sm:inline">{displayName}</span>
              <span className="text-xs">⌄</span>
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-[1500px] px-4 py-5 sm:px-6 lg:px-7">

        {notice && (
          <div role="status" className="mt-4 flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-bold text-emerald-800">
            <span>{notice}</span>
            <button type="button" onClick={() => setNotice('')} className="ml-4 text-lg leading-none" aria-label="Dismiss">×</button>
          </div>
        )}
        {error && (
          <div role="alert" className="mt-4 flex items-center justify-between rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-bold text-red-700">
            <span>{error}</span>
            <button type="button" onClick={() => setError('')} className="ml-4 text-lg leading-none" aria-label="Dismiss">×</button>
          </div>
        )}

        <section className="mt-5 grid grid-cols-2 gap-3 xl:grid-cols-4">
          {[
            ['Total Questions', questions.length, '▤', 'bg-sky-100 text-[#075cc8]'],
            ['Subjects', subjects.length, '▥', 'bg-blue-100 text-[#075ca8]'],
            ['MCQ Questions', mcqCount, '✓', 'bg-emerald-100 text-emerald-700'],
            ['Short Answer', shortCount, '✎', 'bg-amber-100 text-amber-700'],
          ].map(([label, value, icon, iconClass]) => (
            <article key={label} className="flex min-h-[116px] items-center gap-3 rounded-2xl border border-blue-100 bg-white p-4 shadow-sm">
              <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-full text-xl font-black ${iconClass}`}>{icon}</span>
              <div>
                <p className="text-xs font-bold text-slate-500">{label}</p>
                <strong className="mt-1 block text-3xl leading-none">{value}</strong>
              </div>
            </article>
          ))}
        </section>

        <section className="mt-5 overflow-hidden rounded-2xl border border-blue-100 bg-white shadow-sm">
          <div className="flex flex-wrap items-center gap-3 border-b border-slate-200 bg-[#f8fbff] p-4">
            <span className="grid h-9 w-9 place-items-center text-xl font-black text-[#075ccb]">▽</span>
            <select value={subject} onChange={(event) => { setSubject(event.target.value); setPage(1); }}
              className="h-10 min-w-[150px] rounded-lg border border-slate-200 bg-white px-3 text-sm font-bold text-slate-700">
              <option>All Subjects</option>
              {subjects.map((item) => <option key={item}>{item}</option>)}
            </select>
            <select value={questionType} onChange={(event) => { setQuestionType(event.target.value); setPage(1); }}
              className="h-10 min-w-[130px] rounded-lg border border-slate-200 bg-white px-3 text-sm font-bold text-slate-700">
              <option>All Types</option>
              <option>MCQ</option>
              <option>Short Answer</option>
            </select>
            <select value={difficulty} onChange={(event) => { setDifficulty(event.target.value); setPage(1); }}
              className="h-10 min-w-[150px] rounded-lg border border-slate-200 bg-white px-3 text-sm font-bold text-slate-700">
              <option>All Difficulty</option>
              <option>Easy</option>
              <option>Medium</option>
              <option>Hard</option>
            </select>
            <button type="button" onClick={clearFilters}
              className="ml-auto h-10 rounded-lg border border-[#075ccb] px-4 text-sm font-black text-[#075ccb] hover:bg-blue-50">
              Clear Filters
            </button>
          </div>

          <div className="flex flex-col gap-3 bg-gradient-to-r from-[#06285b] to-[#075ccb] px-4 py-4 text-white sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-blue-200">Question collection</p>
              <h2 className="mt-1 text-xl font-black">All Questions <span className="text-blue-200">({filtered.length})</span></h2>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex h-10 w-full items-center gap-2 rounded-lg bg-white px-3 text-slate-500 sm:w-[280px]">
                <span className="text-lg">⌕</span>
                <input value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }}
                  placeholder="Search questions..."
                  className="min-w-0 flex-1 text-sm font-normal text-slate-800 outline-none" />
              </div>
              <button type="button" onClick={() => questionBankAPI.getAll().then((response) => setQuestions(response.data.questions || []))}
                className="rounded-lg border border-white/30 bg-white/10 px-3 py-2 text-xs font-bold hover:bg-white/20">
                ↻ Refresh
              </button>
              <button type="button" onClick={openAdd}
                className="inline-flex items-center gap-2 rounded-lg bg-[#168af2] px-4 py-2 text-xs font-black shadow-lg hover:bg-[#2698fa]">
                <span className="text-xl leading-none">＋</span>
                Add Question
              </button>
            </div>
          </div>

          <div className="hidden overflow-x-auto md:block">
            <table className="w-full min-w-[820px] border-collapse text-left">
              <thead className="bg-[#eef5ff] text-[11px] font-black uppercase tracking-wide text-slate-600">
                <tr>
                  <th className="px-5 py-3.5">ID</th>
                  <th className="px-4 py-3.5">Subject</th>
                  <th className="px-4 py-3.5">Topic</th>
                  <th className="px-4 py-3.5">Type</th>
                  <th className="px-4 py-3.5">Difficulty</th>
                  <th className="px-4 py-3.5">Marks</th>
                  <th className="px-4 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {shown.map((question) => (
                  <tr key={question.id} className="hover:bg-blue-50/40">
                    <td className="px-5 py-4 text-sm font-black text-[#075ccb]">Q{String(question.id).padStart(3, '0')}</td>
                    <td className="px-4 py-4">
                      <strong className="block text-sm">{question.subject}</strong>
                      <span className="mt-1 block text-xs text-slate-500">Standard {question.standard}</span>
                    </td>
                    <td className="max-w-[430px] px-4 py-4 text-sm font-semibold leading-relaxed">
                      {question.question_text}
                    </td>
                    <td className="px-4 py-4">
                      <span className={`whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-black ${
                        question.question_type === 'multiple_choice'
                          ? 'bg-sky-100 text-blue-800'
                          : 'bg-amber-100 text-amber-800'
                      }`}>{typeLabel(question.question_type)}</span>
                    </td>
                    <td className="px-4 py-4">
                      <span className={`whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-black ${
                        difficultyLabel(question.points) === 'Easy'
                          ? 'bg-emerald-100 text-emerald-700'
                          : difficultyLabel(question.points) === 'Medium'
                            ? 'bg-amber-100 text-amber-700'
                            : 'bg-red-100 text-red-700'
                      }`}>{difficultyLabel(question.points)}</span>
                    </td>
                    <td className="px-4 py-4 text-sm font-black">{question.points}</td>
                    <td className="px-4 py-4">
                      <div className="flex justify-end gap-2">
                        <button type="button" onClick={() => setDialog({ mode: 'view', question })}
                          className="rounded-lg border border-sky-300 px-3 py-2 text-xs font-bold text-sky-700 hover:bg-sky-50">View</button>
                        {!question.is_shared && (
                          <>
                            <button type="button" onClick={() => openEdit(question)}
                              className="rounded-lg border border-blue-300 px-3 py-2 text-xs font-bold text-blue-700 hover:bg-blue-50">Edit</button>
                            <button type="button" onClick={() => remove(question)}
                              className="rounded-lg border border-red-300 px-3 py-2 text-xs font-bold text-red-700 hover:bg-red-50">Delete</button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="space-y-3 p-3 md:hidden">
            {shown.map((question) => (
              <article key={question.id} className="rounded-xl border border-slate-200 p-4">
                <div className="flex justify-between gap-3">
                  <b className="text-xs text-[#075ccb]">Q{String(question.id).padStart(3, '0')}</b>
                  <span className="rounded-full bg-sky-100 px-2.5 py-1 text-[10px] font-black text-blue-800">{typeLabel(question.question_type)}</span>
                </div>
                <p className="mt-3 font-bold leading-relaxed">{question.question_text}</p>
                <p className="mt-2 text-xs text-slate-500">{question.subject} · Standard {question.standard} · {question.points} mark(s)</p>
                <div className="mt-3 flex gap-2 border-t border-slate-200 pt-3">
                  <button type="button" onClick={() => setDialog({ mode: 'view', question })} className="flex-1 rounded-lg border border-sky-300 py-2 text-xs font-bold text-sky-800">View</button>
                  {!question.is_shared && (
                    <>
                      <button type="button" onClick={() => openEdit(question)} className="flex-1 rounded-lg border border-blue-300 py-2 text-xs font-bold text-blue-800">Edit</button>
                      <button type="button" onClick={() => remove(question)} className="flex-1 rounded-lg border border-red-300 py-2 text-xs font-bold text-red-700">Delete</button>
                    </>
                  )}
                </div>
              </article>
            ))}
          </div>

          {!loading && !shown.length && (
            <div className="px-4 py-14 text-center text-slate-500">
              <p className="text-lg font-black">No questions found</p>
              <p className="mt-1 text-sm">Try changing your filters or add a new question.</p>
            </div>
          )}
          {loading && <div className="px-4 py-14 text-center text-sm font-bold text-slate-500">Loading questions…</div>}

          <div className="flex flex-col gap-3 border-t border-slate-200 px-4 py-4 text-sm text-slate-600 sm:flex-row sm:items-center sm:justify-between">
            <p>Showing {visibleStart}–{visibleEnd} of {filtered.length} questions</p>
            <div className="flex items-center gap-2">
              <button type="button" disabled={effectivePage === 1} onClick={() => setPage((current) => Math.max(1, current - 1))}
                className="rounded-lg border border-slate-200 px-3 py-2 font-bold disabled:opacity-40">Previous</button>
              <span className="rounded-lg bg-[#075ccb] px-4 py-2 font-black text-white">{effectivePage}/{pageCount}</span>
              <button type="button" disabled={effectivePage >= pageCount} onClick={() => setPage((current) => Math.min(pageCount, current + 1))}
                className="rounded-lg border border-slate-200 px-3 py-2 font-bold disabled:opacity-40">Next</button>
            </div>
          </div>
        </section>
        </main>
      </div>

      {dialog && (
        <div className="fixed inset-0 z-[100] flex items-end justify-center bg-[#041a3d]/60 p-0 backdrop-blur-sm sm:items-center sm:p-4"
          onMouseDown={(event) => event.target === event.currentTarget && setDialog(null)}>
          <div role="dialog" aria-modal="true" className="max-h-[94vh] w-full overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl sm:max-w-2xl sm:rounded-2xl sm:p-7">
            <div className="mb-5 flex items-start justify-between">
              <div>
                <p className="text-[10px] font-black uppercase tracking-[0.16em] text-sky-600">Question Bank</p>
                <h2 className="mt-1 text-2xl font-black">{dialog.mode === 'view' ? 'Question Details' : dialog.mode === 'edit' ? 'Edit Question' : 'Add New Question'}</h2>
              </div>
              <button type="button" onClick={() => setDialog(null)} className="grid h-10 w-10 place-items-center rounded-full bg-slate-100 text-2xl text-slate-500" aria-label="Close">×</button>
            </div>

            {dialog.mode === 'view' ? (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-3 text-sm">
                  {[['Subject', dialog.question.subject], ['Standard', `Standard ${dialog.question.standard}`], ['Type', typeLabel(dialog.question.question_type)], ['Marks', dialog.question.points]].map(([label, value]) => (
                    <div key={label} className="rounded-xl bg-slate-50 p-3">
                      <p className="text-xs text-slate-500">{label}</p>
                      <b>{value}</b>
                    </div>
                  ))}
                </div>
                <div>
                  <p className="text-xs font-black text-slate-500">Question</p>
                  <p className="mt-1 text-lg font-bold">{dialog.question.question_text}</p>
                </div>
                {dialog.question.question_type === 'multiple_choice' && (
                  <div>
                    <p className="mb-2 text-xs font-black text-slate-500">Options</p>
                    <ol className="list-inside list-[upper-alpha] space-y-1">
                      {(dialog.question.options || []).map((option) => <li key={option}>{option}</li>)}
                    </ol>
                  </div>
                )}
                <div className="rounded-xl bg-emerald-50 p-4">
                  <p className="text-xs font-black uppercase text-emerald-700">Correct answer / marking guide</p>
                  <p className="mt-1 font-bold text-emerald-950">{dialog.question.correct_answer || 'Not supplied'}</p>
                </div>
              </div>
            ) : (
              <form onSubmit={saveQuestion} className="space-y-4">
                {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm font-bold text-red-700">{error}</p>}
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="text-sm font-bold">Subject
                    <select required value={form.subject} onChange={(event) => setForm({ ...form, subject: event.target.value })}
                      className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-3 font-normal">
                      {subjects.map((item) => <option key={item}>{item}</option>)}
                    </select>
                  </label>
                  <label className="text-sm font-bold">Standard
                    <select required value={form.standard} onChange={(event) => setForm({ ...form, standard: event.target.value })}
                      className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-3 font-normal">
                      {Array.from({ length: 8 }, (_, index) => <option key={index + 1} value={index + 1}>Standard {index + 1}</option>)}
                    </select>
                  </label>
                  <label className="text-sm font-bold sm:col-span-2">Question type
                    <select value={form.question_type} onChange={(event) => setForm({ ...form, question_type: event.target.value })}
                      className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-3 font-normal">
                      <option value="short_answer">Short Answer</option>
                      <option value="multiple_choice">MCQ</option>
                    </select>
                  </label>
                  <label className="text-sm font-bold sm:col-span-2">Question
                    <textarea required rows={3} maxLength={5000} value={form.question_text}
                      onChange={(event) => setForm({ ...form, question_text: event.target.value })}
                      className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-3 font-normal" />
                  </label>
                  {form.question_type === 'multiple_choice' && (
                    <div className="sm:col-span-2">
                      <p className="mb-2 text-sm font-bold">Answer options</p>
                      <div className="grid gap-2 sm:grid-cols-2">
                        {form.options.map((option, index) => (
                          <div key={index} className="flex gap-2">
                            <input required value={option} aria-label={`Option ${index + 1}`}
                              onChange={(event) => setForm({ ...form, options: form.options.map((item, optionIndex) => optionIndex === index ? event.target.value : item) })}
                              placeholder={`Option ${String.fromCharCode(65 + index)}`}
                              className="w-full rounded-xl border border-slate-300 px-3 py-3" />
                            {form.options.length > 2 && (
                              <button type="button" onClick={() => setForm({ ...form, options: form.options.filter((_, optionIndex) => optionIndex !== index) })}
                                className="px-2 text-lg text-red-600" aria-label="Remove option">×</button>
                            )}
                          </div>
                        ))}
                      </div>
                      {form.options.length < 6 && (
                        <button type="button" onClick={() => setForm({ ...form, options: [...form.options, ''] })}
                          className="mt-2 text-sm font-bold text-[#075ccb]">＋ Add option</button>
                      )}
                    </div>
                  )}
                  <label className="text-sm font-bold">Marks
                    <input type="number" required min="1" max="100" value={form.points}
                      onChange={(event) => setForm({ ...form, points: event.target.value })}
                      className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-3 font-normal" />
                  </label>
                  <label className="text-sm font-bold">Correct answer / marking guide
                    <input value={form.correct_answer} onChange={(event) => setForm({ ...form, correct_answer: event.target.value })}
                      className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-3 font-normal" />
                  </label>
                </div>
                <div className="flex flex-col-reverse gap-3 border-t border-slate-200 pt-4 sm:flex-row sm:justify-end">
                  <button type="button" onClick={() => setDialog(null)} className="rounded-xl border border-slate-300 px-5 py-3 font-bold">Cancel</button>
                  <button type="submit" disabled={saving} className="rounded-xl bg-[#075ccb] px-6 py-3 font-black text-white hover:bg-sky-600 disabled:opacity-50">
                    {saving ? 'Saving…' : dialog.mode === 'edit' ? 'Save Changes' : 'Add Question'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
