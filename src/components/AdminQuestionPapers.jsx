import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { questionBankAPI } from '../services/api';
import { TEACHER_SUBJECTS } from '../constants/teacherSubjects';

const AdminQuestionPapers = () => {
  const [subject, setSubject] = useState('');
  const [standard, setStandard] = useState('');
  const [drafts, setDrafts] = useState([]);
  const [sharedQuestions, setSharedQuestions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [extracting, setExtracting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [publishing, setPublishing] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const fileInputRef = useRef(null);

  useEffect(() => {
    let active = true;
    questionBankAPI.getAll()
      .then((response) => {
        if (active) setSharedQuestions(response.data.questions || []);
      })
      .catch((requestError) => {
        if (active) setError(requestError.response?.data?.error || 'Could not load shared questions.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const extractPaper = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    setError('');
    setNotice('');
    if (!file) return;
    if (!subject || !standard) {
      setError('Select the subject and standard before uploading a paper.');
      return;
    }

    try {
      setExtracting(true);
      setProgress(0);
      const { extractPastPaperText, parsePastPaperQuestions } = await import('../utils/pastPaperImport');
      const text = await extractPastPaperText(file, setProgress);
      const questions = parsePastPaperQuestions(text);
      setDrafts(questions.map((question, index) => ({
        ...question,
        import_id: `${Date.now()}-${index}`,
        subject,
        standard: Number(standard),
      })));
      setNotice(`Split the paper into ${questions.length} question${questions.length === 1 ? '' : 's'}. Review before publishing.`);
    } catch (requestError) {
      setError(requestError.message || 'Could not extract questions from this paper.');
    } finally {
      setExtracting(false);
      setProgress(0);
    }
  };

  const updateDraft = (importId, key, value) => {
    setDrafts((current) => current.map((question) => (
      question.import_id === importId ? { ...question, [key]: value } : question
    )));
  };

  const updateOption = (importId, optionIndex, value) => {
    setDrafts((current) => current.map((question) => {
      if (question.import_id !== importId) return question;
      const options = question.options.map((option, index) => index === optionIndex ? value : option);
      return {
        ...question,
        options,
        correct_answer: options.includes(question.correct_answer) ? question.correct_answer : '',
      };
    }));
  };

  const publishQuestions = async () => {
    if (drafts.length === 0) return;
    setError('');
    setNotice('');
    try {
      setPublishing(true);
      const response = await questionBankAPI.importMany(drafts.map((question) => ({
        question_text: question.question_text,
        subject: question.subject,
        standard: question.standard,
        question_type: question.question_type,
        options: question.options,
        correct_answer: question.correct_answer,
        points: question.points,
      })));
      const published = response.data.questions || [];
      setSharedQuestions((current) => [...published, ...current]);
      setDrafts([]);
      setNotice(`${published.length} shared questions published. Teachers can now use them in the question bank and exams.`);
    } catch (requestError) {
      setError(requestError.response?.data?.error || 'Could not publish these questions.');
    } finally {
      setPublishing(false);
    }
  };

  const deleteQuestion = async (question) => {
    if (!window.confirm('Remove this shared question from the school question bank?')) return;
    setError('');
    setNotice('');
    try {
      await questionBankAPI.delete(question.id);
      setSharedQuestions((current) => current.filter((item) => item.id !== question.id));
      setNotice('Shared question removed.');
    } catch (requestError) {
      setError(requestError.response?.data?.error || 'Could not remove this question.');
    }
  };

  return (
    <div className="min-h-screen bg-[#f3f8fd]">
      <main className="mx-auto max-w-6xl space-y-5 px-4 py-6 sm:px-6 sm:py-8">
        <header className="flex flex-col gap-4 rounded-2xl border border-blue-100 bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:p-6">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[.18em] text-[#078CF0]">Administrator workspace</p>
            <h1 className="mt-1 text-xl font-extrabold text-[#071E55]">Question Paper Upload</h1>
            <p className="mt-1 text-sm text-slate-500">Split uploaded papers into editable questions and publish them to the shared school bank.</p>
          </div>
          <Link to="/admin-dashboard" className="inline-flex min-h-10 items-center justify-center rounded-xl border border-blue-100 px-4 py-2 text-sm font-bold text-[#0B2A66] hover:bg-blue-50">
            Admin dashboard
          </Link>
        </header>

        {notice && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">{notice}</p>}
        {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}

        <section className="space-y-4 rounded-2xl border border-slate-100 bg-white p-4 shadow-sm sm:p-6">
          <div>
            <h2 className="text-base font-extrabold text-[#071E55]">Upload a past paper</h2>
            <p className="mt-1 text-xs text-slate-500">Supported: PDF, DOCX, TXT, PNG, JPG, WEBP · maximum 20 MB. Scanned PDFs and images use OCR.</p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label>
              <span className="mb-1.5 block text-xs font-bold text-slate-700">Subject</span>
              <select value={subject} onChange={(event) => setSubject(event.target.value)} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm">
                <option value="">Select subject</option>
                {TEACHER_SUBJECTS.map((item) => <option key={item} value={item}>{item}</option>)}
              </select>
            </label>
            <label>
              <span className="mb-1.5 block text-xs font-bold text-slate-700">Standard</span>
              <select value={standard} onChange={(event) => setStandard(event.target.value)} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm">
                <option value="">Select standard</option>
                {[1, 2, 3, 4, 5, 6, 7, 8].map((item) => <option key={item} value={item}>Standard {item}</option>)}
              </select>
            </label>
          </div>

          <input ref={fileInputRef} type="file" accept=".pdf,.docx,.txt,.png,.jpg,.jpeg,.webp" onChange={extractPaper} className="hidden" />
          <div className="flex flex-col gap-3 rounded-xl border border-blue-100 bg-blue-50/60 p-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs leading-relaxed text-slate-600">Choose a paper to extract its numbered questions. You can edit or remove questions before publishing.</p>
            <button type="button" onClick={() => fileInputRef.current?.click()} disabled={extracting || !subject || !standard} className="min-h-10 shrink-0 rounded-lg bg-[#071E55] px-4 py-2 text-xs font-bold text-white hover:bg-[#078CF0] disabled:cursor-not-allowed disabled:opacity-50">
              {extracting ? 'Extracting…' : 'Choose paper'}
            </button>
          </div>

          {extracting && (
            <div aria-live="polite">
              <div className="h-1.5 overflow-hidden rounded-full bg-blue-100">
                <div className="h-full rounded-full bg-[#078CF0] transition-all" style={{ width: `${progress}%` }} />
              </div>
              <p className="mt-1 text-right text-[10px] text-slate-500">{progress}%</p>
            </div>
          )}

          {drafts.length > 0 && (
            <div className="space-y-3 border-t border-slate-100 pt-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-extrabold text-[#071E55]">Review extracted questions</h3>
                  <p className="mt-1 text-xs text-slate-500">{drafts.length} draft{drafts.length === 1 ? '' : 's'} · answer keys are optional</p>
                </div>
                <button type="button" onClick={publishQuestions} disabled={publishing || drafts.length === 0} className="rounded-lg bg-emerald-700 px-4 py-2.5 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-50">
                  {publishing ? 'Publishing…' : 'Publish to shared bank'}
                </button>
              </div>

              <div className="max-h-[650px] space-y-3 overflow-y-auto pr-1">
                {drafts.map((question, index) => (
                  <article key={question.import_id} className="rounded-xl border border-slate-200 p-3 sm:p-4">
                    <div className="mb-2 flex items-center justify-between">
                      <span className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Question {index + 1}</span>
                      <button type="button" onClick={() => setDrafts((current) => current.filter((item) => item.import_id !== question.import_id))} className="text-xs font-semibold text-red-600 hover:underline">Remove</button>
                    </div>
                    <textarea value={question.question_text} onChange={(event) => updateDraft(question.import_id, 'question_text', event.target.value)} rows={3} maxLength={5000} aria-label={`Question ${index + 1} text`} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm leading-relaxed outline-none focus:border-[#078CF0]" />

                    {question.question_type === 'multiple_choice' && (
                      <div className="mt-3 space-y-2">
                        {question.options.map((option, optionIndex) => (
                          <div key={`${question.import_id}-${optionIndex}`} className="flex items-center gap-2">
                            <span className="w-6 shrink-0 text-center text-xs font-bold text-slate-500">{String.fromCharCode(65 + optionIndex)}.</span>
                            <input value={option} onChange={(event) => updateOption(question.import_id, optionIndex, event.target.value)} maxLength={1000} aria-label={`Question ${index + 1} option ${optionIndex + 1}`} className="min-w-0 flex-1 rounded-lg border border-slate-200 px-3 py-2 text-sm" />
                            {question.options.length > 2 && <button type="button" aria-label={`Remove option ${optionIndex + 1}`} onClick={() => setDrafts((current) => current.map((item) => {
                              if (item.import_id !== question.import_id) return item;
                              const options = item.options.filter((_, itemIndex) => itemIndex !== optionIndex);
                              return { ...item, options, correct_answer: options.includes(item.correct_answer) ? item.correct_answer : '' };
                            }))} className="px-1 text-lg text-slate-400 hover:text-red-600">×</button>}
                          </div>
                        ))}
                        {question.options.length < 6 && <button type="button" onClick={() => setDrafts((current) => current.map((item) => item.import_id === question.import_id ? { ...item, options: [...item.options, ''] } : item))} className="ml-8 text-xs font-bold text-[#078CF0] hover:underline">+ Add option</button>}
                        <label className="block">
                          <span className="mb-1 block text-xs font-semibold text-slate-600">Correct answer (optional)</span>
                          <select value={question.correct_answer} onChange={(event) => updateDraft(question.import_id, 'correct_answer', event.target.value)} className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm">
                            <option value="">No answer key</option>
                            {question.options.filter(Boolean).map((option, optionIndex) => <option key={`${question.import_id}-answer-${optionIndex}`} value={option}>{String.fromCharCode(65 + optionIndex)}. {option}</option>)}
                          </select>
                        </label>
                      </div>
                    )}

                    {question.question_type === 'short_answer' && (
                      <label className="mt-3 block">
                        <span className="mb-1 block text-xs font-semibold text-slate-600">Answer key (optional)</span>
                        <textarea value={question.correct_answer} onChange={(event) => updateDraft(question.import_id, 'correct_answer', event.target.value)} rows={2} maxLength={2000} aria-label={`Question ${index + 1} answer key`} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" />
                      </label>
                    )}
                    <label className="mt-3 block max-w-32">
                      <span className="mb-1 block text-xs font-semibold text-slate-600">Points</span>
                      <input type="number" min="1" max="100" value={question.points} onChange={(event) => updateDraft(question.import_id, 'points', Number(event.target.value))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" />
                    </label>
                  </article>
                ))}
              </div>
            </div>
          )}
        </section>

        <section className="space-y-3 rounded-2xl border border-slate-100 bg-white p-4 shadow-sm sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-extrabold text-[#071E55]">Published shared questions</h2>
              <p className="mt-1 text-xs text-slate-500">Available to teachers in the question bank and exam builder.</p>
            </div>
            <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-[#0B2A66]">{sharedQuestions.length}</span>
          </div>
          {loading ? (
            <p className="py-8 text-center text-sm text-slate-500">Loading shared questions…</p>
          ) : sharedQuestions.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">No papers have been published yet.</p>
          ) : (
            <div className="space-y-2">
              {sharedQuestions.map((question) => (
                <article key={question.id} className="flex flex-col gap-3 rounded-xl border border-slate-100 p-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="whitespace-pre-wrap text-sm font-semibold text-slate-800">{question.question_text}</p>
                    <p className="mt-1 text-xs text-slate-500">{question.subject} · Standard {question.standard} · {question.question_type === 'multiple_choice' ? 'Multiple choice' : 'Short answer'} · {question.points} point{Number(question.points) === 1 ? '' : 's'}</p>
                  </div>
                  <button type="button" onClick={() => deleteQuestion(question)} className="self-start rounded-lg border border-red-100 px-3 py-2 text-xs font-semibold text-red-600 hover:bg-red-50 sm:self-auto">Remove</button>
                </article>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
};

export default AdminQuestionPapers;
