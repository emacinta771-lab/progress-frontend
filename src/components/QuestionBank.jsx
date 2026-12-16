import { useEffect, useMemo, useState } from 'react';
import TeacherNav from './TeacherNav';
import { questionBankAPI } from '../services/api';
import { TEACHER_SUBJECTS } from '../constants/teacherSubjects';

const emptyDraft = () => ({
  question_text: '',
  subject: '',
  standard: '',
  question_type: 'multiple_choice',
  options: ['', '', '', ''],
  correct_answer: '',
  points: '1',
});

const QuestionBank = () => {
  const [questions, setQuestions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [formError, setFormError] = useState('');
  const [notice, setNotice] = useState('');
  const [search, setSearch] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('');
  const [standardFilter, setStandardFilter] = useState('');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [draft, setDraft] = useState(emptyDraft);

  const loadQuestions = async () => {
    setLoading(true);
    setLoadError('');
    try {
      const response = await questionBankAPI.getAll();
      setQuestions(response.data.questions || []);
    } catch (error) {
      setLoadError(error.response?.data?.error || 'Could not load your questions.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    questionBankAPI.getAll()
      .then((response) => {
        if (active) setQuestions(response.data.questions || []);
      })
      .catch((error) => {
        if (active) setLoadError(error.response?.data?.error || 'Could not load your questions.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const filteredQuestions = useMemo(() => {
    const query = search.trim().toLowerCase();
    return questions.filter((question) => {
      const matchesSearch = !query
        || question.question_text.toLowerCase().includes(query)
        || question.subject.toLowerCase().includes(query);
      const matchesSubject = !subjectFilter || question.subject === subjectFilter;
      const matchesStandard = !standardFilter || String(question.standard) === standardFilter;
      return matchesSearch && matchesSubject && matchesStandard;
    });
  }, [questions, search, subjectFilter, standardFilter]);

  const openNewQuestion = () => {
    setEditingId(null);
    setDraft(emptyDraft());
    setFormError('');
    setDialogOpen(true);
  };

  const openEditQuestion = (question) => {
    setEditingId(question.id);
    setDraft({
      question_text: question.question_text,
      subject: question.subject,
      standard: String(question.standard),
      question_type: question.question_type,
      options: question.question_type === 'multiple_choice'
        ? [...question.options, ''].slice(0, Math.max(4, question.options.length))
        : ['', '', '', ''],
      correct_answer: question.correct_answer,
      points: String(question.points),
    });
    setFormError('');
    setDialogOpen(true);
  };

  const updateDraft = (event) => {
    const { name, value } = event.target;
    setDraft((current) => ({ ...current, [name]: value }));
  };

  const updateOption = (index, value) => {
    setDraft((current) => ({
      ...current,
      options: current.options.map((option, optionIndex) => optionIndex === index ? value : option),
    }));
  };

  const saveQuestion = async (event) => {
    event.preventDefault();
    setFormError('');

    const payload = {
      ...draft,
      standard: Number(draft.standard),
      points: Number(draft.points),
      options: draft.question_type === 'multiple_choice'
        ? draft.options.map((option) => option.trim()).filter(Boolean)
        : [],
    };

    if (payload.question_type === 'multiple_choice' && payload.correct_answer && !payload.options.includes(payload.correct_answer)) {
      setFormError('Choose a correct answer from the options above.');
      return;
    }

    try {
      setSaving(true);
      if (editingId) {
        await questionBankAPI.update(editingId, payload);
        setNotice('Question updated.');
      } else {
        await questionBankAPI.create(payload);
        setNotice('Question added to your bank.');
      }
      setDialogOpen(false);
      await loadQuestions();
    } catch (error) {
      setFormError(error.response?.data?.error || 'Could not save this question.');
    } finally {
      setSaving(false);
    }
  };

  const deleteQuestion = async (question) => {
    if (!window.confirm('Delete this question? This cannot be undone.')) return;
    setNotice('');
    try {
      await questionBankAPI.delete(question.id);
      setQuestions((current) => current.filter((item) => item.id !== question.id));
      setNotice('Question deleted.');
    } catch (error) {
      setLoadError(error.response?.data?.error || 'Could not delete this question.');
    }
  };

  return (
    <div className="min-h-screen bg-[#f3f8fd]">
      <TeacherNav />
      <main className="mx-auto max-w-7xl space-y-5 px-4 py-6 sm:px-6 sm:py-8">
        <section className="flex flex-col gap-4 rounded-2xl border border-blue-100 bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:p-6">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[.18em] text-[#078CF0]">Teaching workspace</p>
            <h1 className="mt-1 text-xl font-extrabold text-[#071E55]">Question Bank</h1>
            <p className="mt-1 text-sm text-slate-500">Use shared school questions or create your own for lessons and assessments.</p>
          </div>
          <button
            type="button"
            onClick={openNewQuestion}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#071E55] px-4 py-2.5 text-sm font-bold text-white transition hover:bg-[#078CF0]"
          >
            <span aria-hidden="true">＋</span> Add question
          </button>
        </section>

        {notice && (
          <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
            {notice}
          </div>
        )}
        {loadError && (
          <div role="alert" className="flex items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            <span>{loadError}</span>
            <button type="button" onClick={loadQuestions} className="shrink-0 font-bold underline">Retry</button>
          </div>
        )}

        <section className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm sm:p-5">
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="sm:col-span-1">
              <span className="sr-only">Search questions</span>
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search questions or subjects"
                className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none transition focus:border-[#078CF0] focus:ring-2 focus:ring-blue-100"
              />
            </label>
            <label>
              <span className="sr-only">Filter by subject</span>
              <select value={subjectFilter} onChange={(event) => setSubjectFilter(event.target.value)} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 outline-none focus:border-[#078CF0]">
                <option value="">All subjects</option>
                {TEACHER_SUBJECTS.map((subject) => <option key={subject} value={subject}>{subject}</option>)}
              </select>
            </label>
            <label>
              <span className="sr-only">Filter by standard</span>
              <select value={standardFilter} onChange={(event) => setStandardFilter(event.target.value)} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 outline-none focus:border-[#078CF0]">
                <option value="">All standards</option>
                {[1, 2, 3, 4, 5, 6, 7, 8].map((standard) => <option key={standard} value={standard}>Standard {standard}</option>)}
              </select>
            </label>
          </div>

          <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-4">
            <h2 className="text-sm font-bold text-[#071E55]">Available questions</h2>
            <span className="text-xs text-slate-500">{filteredQuestions.length} shown</span>
          </div>

          {loading ? (
            <p className="py-12 text-center text-sm text-slate-500">Loading question bank…</p>
          ) : filteredQuestions.length === 0 ? (
            <div className="py-12 text-center">
              <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-blue-50 text-2xl text-[#078CF0]" aria-hidden="true">☷</div>
              <p className="mt-3 text-sm font-bold text-[#071E55]">{questions.length ? 'No matching questions' : 'Your question bank is empty'}</p>
              <p className="mt-1 text-xs text-slate-500">{questions.length ? 'Try another search or filter.' : 'Add your first question to get started.'}</p>
            </div>
          ) : (
            <div className="mt-3 space-y-3">
              {filteredQuestions.map((question) => (
                <article key={question.id} className="rounded-xl border border-slate-100 p-4 transition hover:border-blue-200 hover:shadow-sm">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      <div className="mb-2 flex flex-wrap gap-2">
                        <span className="rounded-full bg-blue-50 px-2.5 py-1 text-[10px] font-bold text-[#0B2A66]">{question.subject}</span>
                        <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-semibold text-slate-600">Standard {question.standard}</span>
                        <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-semibold text-slate-600">{question.question_type === 'multiple_choice' ? 'Multiple choice' : 'Short answer'}</span>
                        <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[10px] font-semibold text-emerald-700">{question.points} {question.points === 1 ? 'point' : 'points'}</span>
                        {question.is_shared && <span className="rounded-full bg-violet-50 px-2.5 py-1 text-[10px] font-semibold text-violet-700">School-wide</span>}
                      </div>
                      <h3 className="whitespace-pre-wrap text-sm font-semibold leading-relaxed text-slate-800">{question.question_text}</h3>
                      {question.question_type === 'multiple_choice' && (
                        <>
                          <ul className="mt-3 grid gap-1.5 sm:grid-cols-2">
                            {question.options.map((option, index) => (
                              <li key={`${question.id}-${index}`} className={`rounded-lg px-3 py-2 text-xs ${question.correct_answer && option === question.correct_answer ? 'border border-emerald-200 bg-emerald-50 font-semibold text-emerald-800' : 'bg-slate-50 text-slate-600'}`}>
                                <span className="mr-2 font-bold">{String.fromCharCode(65 + index)}.</span>{option}
                              </li>
                            ))}
                          </ul>
                          {!question.correct_answer && <p className="mt-2 text-[10px] italic text-slate-400">No answer key provided.</p>}
                        </>
                      )}
                      {question.question_type === 'short_answer' && (
                        <p className="mt-2 text-xs text-slate-500"><span className="font-semibold text-slate-700">Answer key:</span> {question.correct_answer || 'Not provided'}</p>
                      )}
                    </div>
                    {!question.is_shared && (
                      <div className="flex shrink-0 gap-2 sm:justify-end">
                        <button type="button" onClick={() => openEditQuestion(question)} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">Edit</button>
                        <button type="button" onClick={() => deleteQuestion(question)} className="rounded-lg border border-red-100 px-3 py-2 text-xs font-semibold text-red-600 hover:bg-red-50">Delete</button>
                      </div>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </main>

      {dialogOpen && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/50 p-3 sm:p-6">
          <section role="dialog" aria-modal="true" aria-labelledby="question-form-title" className="max-h-[95vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white shadow-2xl">
            <form onSubmit={saveQuestion}>
              <header className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-slate-100 bg-white p-5 sm:p-6">
                <div>
                  <h2 id="question-form-title" className="text-lg font-extrabold text-[#071E55]">{editingId ? 'Edit question' : 'Add a question'}</h2>
                  <p className="mt-1 text-xs text-slate-500">Questions are saved to your teacher account.</p>
                </div>
                <button type="button" onClick={() => setDialogOpen(false)} aria-label="Close dialog" className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50">×</button>
              </header>

              <div className="space-y-4 p-5 sm:p-6">
                {formError && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{formError}</p>}
                <label className="block">
                  <span className="mb-1.5 block text-xs font-bold text-slate-700">Question</span>
                  <textarea name="question_text" value={draft.question_text} onChange={updateDraft} required rows={3} maxLength={5000} className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-[#078CF0] focus:ring-2 focus:ring-blue-100" placeholder="Write the question…" />
                </label>

                <div className="grid gap-3 sm:grid-cols-3">
                  <label>
                    <span className="mb-1.5 block text-xs font-bold text-slate-700">Subject</span>
                    <select name="subject" value={draft.subject} onChange={updateDraft} required className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm">
                      <option value="">Select subject</option>
                      {TEACHER_SUBJECTS.map((subject) => <option key={subject} value={subject}>{subject}</option>)}
                    </select>
                  </label>
                  <label>
                    <span className="mb-1.5 block text-xs font-bold text-slate-700">Standard</span>
                    <select name="standard" value={draft.standard} onChange={updateDraft} required className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm">
                      <option value="">Select standard</option>
                      {[1, 2, 3, 4, 5, 6, 7, 8].map((standard) => <option key={standard} value={standard}>Standard {standard}</option>)}
                    </select>
                  </label>
                  <label>
                    <span className="mb-1.5 block text-xs font-bold text-slate-700">Question type</span>
                    <select name="question_type" value={draft.question_type} onChange={updateDraft} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm">
                      <option value="multiple_choice">Multiple choice</option>
                      <option value="short_answer">Short answer</option>
                    </select>
                  </label>
                </div>

                {draft.question_type === 'multiple_choice' ? (
                  <fieldset>
                    <legend className="mb-1.5 text-xs font-bold text-slate-700">Answer options</legend>
                    <div className="space-y-2">
                      {draft.options.map((option, index) => (
                        <div key={index} className="flex items-center gap-2">
                          <span className="w-6 text-center text-xs font-bold text-slate-400">{String.fromCharCode(65 + index)}</span>
                          <input value={option} onChange={(event) => updateOption(index, event.target.value)} maxLength={500} className="min-w-0 flex-1 rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-[#078CF0]" placeholder={`Option ${String.fromCharCode(65 + index)}`} />
                          {draft.options.length > 2 && <button type="button" onClick={() => setDraft((current) => ({ ...current, options: current.options.filter((_, optionIndex) => optionIndex !== index) }))} aria-label={`Remove option ${String.fromCharCode(65 + index)}`} className="grid h-9 w-9 place-items-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600">×</button>}
                        </div>
                      ))}
                    </div>
                    {draft.options.length < 6 && (
                      <button type="button" onClick={() => setDraft((current) => ({ ...current, options: [...current.options, ''] }))} className="mt-2 text-xs font-bold text-[#078CF0] hover:underline">＋ Add option</button>
                    )}
                    <label className="mt-3 block">
                      <span className="mb-1.5 block text-xs font-bold text-slate-700">Correct answer <span className="font-normal text-slate-400">(optional)</span></span>
                      <select name="correct_answer" value={draft.correct_answer} onChange={updateDraft} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm">
                        <option value="">No answer key</option>
                        {draft.options.filter((option) => option.trim()).map((option, index) => <option key={`${index}-${option}`} value={option}>{String.fromCharCode(65 + index)}. {option}</option>)}
                      </select>
                    </label>
                  </fieldset>
                ) : (
                  <label className="block">
                    <span className="mb-1.5 block text-xs font-bold text-slate-700">Answer key <span className="font-normal text-slate-400">(optional)</span></span>
                    <textarea name="correct_answer" value={draft.correct_answer} onChange={updateDraft} rows={2} maxLength={2000} className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-[#078CF0]" placeholder="Expected answer…" />
                  </label>
                )}

                <label className="block max-w-[180px]">
                  <span className="mb-1.5 block text-xs font-bold text-slate-700">Points</span>
                  <input type="number" name="points" value={draft.points} onChange={updateDraft} required min="1" max="100" step="1" className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-[#078CF0]" />
                </label>
              </div>

              <footer className="flex flex-col-reverse gap-2 border-t border-slate-100 bg-slate-50/70 p-5 sm:flex-row sm:justify-end sm:p-6">
                <button type="button" onClick={() => setDialogOpen(false)} className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50">Cancel</button>
                <button type="submit" disabled={saving} className="rounded-xl bg-[#071E55] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#078CF0] disabled:cursor-not-allowed disabled:opacity-60">
                  {saving ? 'Saving…' : editingId ? 'Save changes' : 'Add question'}
                </button>
              </footer>
            </form>
          </section>
        </div>
      )}
    </div>
  );
};

export default QuestionBank;
