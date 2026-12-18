import { useEffect, useMemo, useState } from 'react';
import TeacherNav from './TeacherNav';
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

export default function QuestionBank() {
  const [questions, setQuestions] = useState([]);
  const [search, setSearch] = useState('');
  const [subject, setSubject] = useState('All Subjects');
  const [questionType, setQuestionType] = useState('All Types');
  const [standard, setStandard] = useState('All Standards');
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
    setLoading(true);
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

  const standards = useMemo(() => [
    ...new Set(questions.map((question) => Number(question.standard)).filter((value) => value >= 1)),
  ].sort((a, b) => a - b), [questions]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return questions.filter((question) => (
      (subject === 'All Subjects' || question.subject === subject) &&
      (standard === 'All Standards' || Number(question.standard) === Number(standard)) &&
      (questionType === 'All Types' ||
        (questionType === 'MCQ' && question.question_type === 'multiple_choice') ||
        (questionType === 'Short Answer' && question.question_type === 'short_answer')) &&
      (!term || `${question.subject} ${question.question_text} ${question.correct_answer || ''}`.toLowerCase().includes(term))
    ));
  }, [questions, search, subject, standard, questionType]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / perPage));
  const shown = filtered.slice((page - 1) * perPage, page * perPage);
  const mcqCount = questions.filter((question) => question.question_type === 'multiple_choice').length;
  const shortCount = questions.filter((question) => question.question_type === 'short_answer').length;

  useEffect(() => {
    if (page > pageCount) setPage(pageCount);
  }, [page, pageCount]);

  const clearFilters = () => {
    setSearch('');
    setSubject('All Subjects');
    setQuestionType('All Types');
    setStandard('All Standards');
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

  const visibleStart = filtered.length ? (page - 1) * perPage + 1 : 0;
  const visibleEnd = Math.min(page * perPage, filtered.length);

  return (
    <div className="min-h-screen bg-[#f3f7fc] text-[#071e55]">
      <TeacherNav />

      <main className="mx-auto max-w-[1500px] px-4 py-6 sm:px-6 lg:px-8">
        <section className="overflow-hidden rounded-2xl bg-gradient-to-r from-[#06285b] via-[#07529a] to-[#078cf0] text-white shadow-lg">
          <div className="relative px-5 py-6 sm:px-8 sm:py-7">
            <div className="absolute -right-10 -top-24 h-64 w-64 rounded-full border-[28px] border-[#f5c400]/80" />
            <div className="relative">
              <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-blue-100">Teaching workspace</p>
              <h1 className="mt-2 text-3xl font-black sm:text-4xl">Question Bank</h1>
              <p className="mt-2 text-sm text-blue-50 sm:text-base">Manage and organize your examination questions.</p>
            </div>
          </div>
        </section>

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

        <section className="mt-5 grid grid-cols-2 gap-3 xl:grid-cols-5">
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
          <button type="button" onClick={openAdd}
            className="col-span-2 flex min-h-[116px] items-center justify-center gap-3 rounded-2xl bg-[#075ccb] px-5 py-4 text-lg font-black text-white shadow-md transition hover:bg-[#078cf0] xl:col-span-1">
            <span className="grid h-10 w-10 place-items-center rounded-full bg-white/15 text-3xl">＋</span>
            Add Question
          </button>
        </section>

        <section className="mt-5 overflow-hidden rounded-2xl border border-blue-100 bg-white shadow-sm">
          <div className="grid gap-3 border-b border-slate-200 bg-[#f8fbff] p-4 lg:grid-cols-[minmax(260px,1fr)_150px_150px_150px_auto] lg:items-end">
            <label className="text-xs font-bold text-slate-600">
              Search questions
              <div className="mt-1 flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5">
                <span className="text-slate-400">⌕</span>
                <input value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }}
                  placeholder="Search question text or subject..."
                  className="min-w-0 flex-1 text-sm font-normal text-slate-800 outline-none" />
              </div>
            </label>
            <label className="text-xs font-bold text-slate-600">
              Subject
              <select value={subject} onChange={(event) => { setSubject(event.target.value); setPage(1); }}
                className="mt-1 block w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-normal">
                <option>All Subjects</option>
                {subjects.map((item) => <option key={item}>{item}</option>)}
              </select>
            </label>
            <label className="text-xs font-bold text-slate-600">
              Question type
              <select value={questionType} onChange={(event) => { setQuestionType(event.target.value); setPage(1); }}
                className="mt-1 block w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-normal">
                <option>All Types</option>
                <option>MCQ</option>
                <option>Short Answer</option>
              </select>
            </label>
            <label className="text-xs font-bold text-slate-600">
              Standard
              <select value={standard} onChange={(event) => { setStandard(event.target.value); setPage(1); }}
                className="mt-1 block w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-normal">
                <option>All Standards</option>
                {standards.map((item) => <option key={item} value={item}>Standard {item}</option>)}
              </select>
            </label>
            <button type="button" onClick={clearFilters}
              className="min-h-[42px] rounded-xl border border-[#075ccb] px-4 py-2.5 text-sm font-black text-[#075ccb] hover:bg-blue-50">
              Clear
            </button>
          </div>

          <div className="flex flex-col gap-3 bg-gradient-to-r from-[#06285b] to-[#075ccb] px-4 py-4 text-white sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-blue-200">Question collection</p>
              <h2 className="mt-1 text-xl font-black">All Questions <span className="text-blue-200">({filtered.length})</span></h2>
            </div>
            <button type="button" onClick={() => questionBankAPI.getAll().then((response) => setQuestions(response.data.questions || []))}
              className="rounded-lg border border-white/30 bg-white/10 px-3 py-2 text-xs font-bold hover:bg-white/20">
              ↻ Refresh
            </button>
          </div>

          <div className="hidden overflow-x-auto md:block">
            <table className="w-full min-w-[820px] border-collapse text-left">
              <thead className="bg-[#eef5ff] text-[11px] font-black uppercase tracking-wide text-slate-600">
                <tr>
                  <th className="px-5 py-3.5">ID</th>
                  <th className="px-4 py-3.5">Subject</th>
                  <th className="px-4 py-3.5">Question</th>
                  <th className="px-4 py-3.5">Type</th>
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
              <button type="button" disabled={page === 1} onClick={() => setPage((current) => Math.max(1, current - 1))}
                className="rounded-lg border border-slate-200 px-3 py-2 font-bold disabled:opacity-40">Previous</button>
              <span className="rounded-lg bg-[#075ccb] px-4 py-2 font-black text-white">{page}/{pageCount}</span>
              <button type="button" disabled={page >= pageCount} onClick={() => setPage((current) => Math.min(pageCount, current + 1))}
                className="rounded-lg border border-slate-200 px-3 py-2 font-bold disabled:opacity-40">Next</button>
            </div>
          </div>
        </section>
      </main>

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
