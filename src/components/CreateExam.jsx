import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import TeacherNav from './TeacherNav';
import { examAPI, questionBankAPI } from '../services/api';
import { TEACHER_SUBJECTS } from '../constants/teacherSubjects';

const currentYear = new Date().getFullYear();
const defaultAcademicYear = `${currentYear}/${currentYear + 1}`;

const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (character) => ({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
}[character]));

const CreateExam = () => {
  const [form, setForm] = useState({
    title: '',
    subject: '',
    standard: '',
    term: 'Term 1',
    academic_year: defaultAcademicYear,
    exam_date: '',
  });
  const [bankQuestions, setBankQuestions] = useState([]);
  const [selectedIds, setSelectedIds] = useState([]);
  const [exams, setExams] = useState([]);
  const [loading, setLoading] = useState(true);
  const [questionsError, setQuestionsError] = useState('');
  const [examsError, setExamsError] = useState('');
  const [formError, setFormError] = useState('');
  const [notice, setNotice] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.allSettled([questionBankAPI.getAll(), examAPI.getAll()])
      .then(([questionResult, examResult]) => {
        if (!active) return;
        if (questionResult.status === 'fulfilled') {
          setBankQuestions(questionResult.value.data.questions || []);
        } else {
          setQuestionsError(questionResult.reason?.response?.data?.error || 'Could not load questions.');
        }
        if (examResult.status === 'fulfilled') {
          setExams(examResult.value.data.exams || []);
        } else {
          setExamsError(examResult.reason?.response?.data?.error || 'Could not load saved exams.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const availableQuestions = useMemo(() => bankQuestions.filter((question) => (
    question.subject === form.subject && Number(question.standard) === Number(form.standard)
  )), [bankQuestions, form.subject, form.standard]);

  const selectedQuestions = useMemo(() => {
    const selected = new Set(selectedIds);
    return availableQuestions.filter((question) => selected.has(String(question.id)));
  }, [availableQuestions, selectedIds]);

  const totalPoints = selectedQuestions.reduce((total, question) => total + Number(question.points || 0), 0);

  const updateExamDetails = (event) => {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
    if (name === 'subject' || name === 'standard') setSelectedIds([]);
  };

  const toggleQuestion = (questionId) => {
    const id = String(questionId);
    setSelectedIds((current) => current.includes(id)
      ? current.filter((selectedId) => selectedId !== id)
      : [...current, id]);
  };

  const saveExam = async (event) => {
    event.preventDefault();
    setFormError('');
    setNotice('');
    if (selectedQuestions.length === 0) {
      setFormError('Select at least one question before saving the exam.');
      return;
    }

    try {
      setSaving(true);
      const response = await examAPI.create({
        ...form,
        standard: Number(form.standard),
        exam_date: form.exam_date || null,
        question_ids: selectedQuestions.map((question) => question.id),
      });
      setExams((current) => [response.data.exam, ...current]);
      setForm((current) => ({ ...current, title: '' }));
      setSelectedIds([]);
      setNotice('Exam saved successfully.');
    } catch (error) {
      setFormError(error.response?.data?.error || 'Could not save this exam.');
    } finally {
      setSaving(false);
    }
  };

  const deleteExam = async (exam) => {
    if (!window.confirm(`Delete "${exam.title}"? This cannot be undone.`)) return;
    setExamsError('');
    try {
      await examAPI.delete(exam.id);
      setExams((current) => current.filter((item) => item.id !== exam.id));
      setNotice('Exam deleted.');
    } catch (error) {
      setExamsError(error.response?.data?.error || 'Could not delete this exam.');
    }
  };

  const printExam = (exam) => {
    const printWindow = window.open('', '_blank', 'width=900,height=700');
    if (!printWindow) {
      setExamsError('Allow pop-ups for this site to print an exam.');
      return;
    }

    const questionMarkup = exam.questions.map((question, index) => {
      const options = question.question_type === 'multiple_choice'
        ? `<ol class="options">${question.options.map((option) => `<li>${escapeHtml(option)}</li>`).join('')}</ol>`
        : '<div class="answer-lines"><span></span><span></span><span></span></div>';

      return `
        <article class="question">
          <div class="question-title">
            <strong>${index + 1}. ${escapeHtml(question.question_text)}</strong>
            <span>${escapeHtml(question.points)} ${Number(question.points) === 1 ? 'mark' : 'marks'}</span>
          </div>
          ${options}
        </article>
      `;
    }).join('');

    printWindow.document.write(`<!doctype html>
      <html lang="en">
        <head>
          <meta charset="utf-8">
          <meta name="viewport" content="width=device-width, initial-scale=1">
          <title>${escapeHtml(exam.title)}</title>
          <style>
            @page { size: A4; margin: 18mm; }
            * { box-sizing: border-box; }
            body { margin: 0; color: #172b4d; font: 12px Arial, sans-serif; }
            header { padding-bottom: 14px; border-bottom: 2px solid #071e55; text-align: center; }
            header h1 { margin: 0 0 5px; color: #071e55; font-size: 19px; }
            header h2 { margin: 0; font-size: 16px; }
            .metadata { display: grid; grid-template-columns: 1fr 1fr; gap: 8px 20px; margin: 14px 0 18px; }
            .metadata p { margin: 0; }
            .candidate { display: grid; grid-template-columns: 1fr 1fr; gap: 24px; margin-top: 16px; }
            .candidate span { display: inline-block; min-width: 75%; border-bottom: 1px solid #64748b; }
            .instructions { margin: 0 0 16px; color: #475569; }
            .question { margin: 0 0 18px; break-inside: avoid; }
            .question-title { display: flex; justify-content: space-between; gap: 12px; }
            .question-title strong { white-space: pre-wrap; line-height: 1.55; }
            .question-title span { flex: 0 0 auto; color: #475569; white-space: nowrap; }
            .options { display: grid; grid-template-columns: 1fr 1fr; gap: 7px 25px; margin: 9px 0 0 22px; padding-left: 18px; }
            .options li { padding-left: 4px; }
            .answer-lines { display: grid; gap: 18px; margin: 12px 0 0; }
            .answer-lines span { height: 1px; border-bottom: 1px solid #cbd5e1; }
            .totals { margin-top: 20px; border-top: 1px solid #cbd5e1; padding-top: 10px; text-align: right; font-weight: bold; }
          </style>
        </head>
        <body>
          <header>
            <h1>Progress Primary School</h1>
            <h2>${escapeHtml(exam.title)}</h2>
          </header>
          <section class="metadata">
            <p><strong>Subject:</strong> ${escapeHtml(exam.subject)}</p>
            <p><strong>Class:</strong> Standard ${escapeHtml(exam.standard)}</p>
            <p><strong>Term:</strong> ${escapeHtml(exam.term)}</p>
            <p><strong>Academic year:</strong> ${escapeHtml(exam.academic_year)}</p>
            ${exam.exam_date ? `<p><strong>Date:</strong> ${escapeHtml(String(exam.exam_date).slice(0, 10))}</p>` : ''}
          </section>
          <div class="candidate">
            <p><strong>Name:</strong> <span></span></p>
            <p><strong>Admission number:</strong> <span></span></p>
          </div>
          <p class="instructions">Answer all questions. Read each question carefully.</p>
          ${questionMarkup}
          <p class="totals">Total: ${escapeHtml(exam.total_points)} marks</p>
        </body>
      </html>`);
    printWindow.document.close();
    printWindow.focus();
    setTimeout(() => printWindow.print(), 250);
  };

  return (
    <div className="min-h-screen bg-[#f3f8fd]">
      <TeacherNav />
      <main className="mx-auto max-w-7xl space-y-5 px-4 py-6 sm:px-6 sm:py-8">
        <section className="flex flex-col gap-4 rounded-2xl border border-blue-100 bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:p-6">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[.18em] text-[#078CF0]">Teaching workspace</p>
            <h1 className="mt-1 text-xl font-extrabold text-[#071E55]">Create Examination</h1>
            <p className="mt-1 text-sm text-slate-500">Build an exam from questions in your question bank.</p>
          </div>
          <Link to="/question-bank" className="inline-flex min-h-11 items-center justify-center rounded-xl border border-blue-100 px-4 py-2.5 text-sm font-bold text-[#0B2A66] transition hover:bg-blue-50">
            Manage Question Bank
          </Link>
        </section>

        {notice && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">{notice}</p>}

        <form onSubmit={saveExam} className="grid gap-5 lg:grid-cols-[minmax(0,1.35fr)_minmax(300px,.8fr)]">
          <section className="space-y-5 rounded-2xl border border-slate-100 bg-white p-4 shadow-sm sm:p-6">
            <div>
              <h2 className="text-base font-extrabold text-[#071E55]">Exam details</h2>
              <p className="mt-1 text-xs text-slate-500">Questions are filtered to match the subject and standard you choose.</p>
            </div>

            {formError && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{formError}</p>}

            <label className="block">
              <span className="mb-1.5 block text-xs font-bold text-slate-700">Exam title</span>
              <input name="title" value={form.title} onChange={updateExamDetails} required maxLength={200} placeholder="e.g. Mathematics Term 1 Assessment" className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-[#078CF0] focus:ring-2 focus:ring-blue-100" />
            </label>

            <div className="grid gap-3 sm:grid-cols-2">
              <label>
                <span className="mb-1.5 block text-xs font-bold text-slate-700">Subject</span>
                <select name="subject" value={form.subject} onChange={updateExamDetails} required className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm">
                  <option value="">Select subject</option>
                  {TEACHER_SUBJECTS.map((subject) => <option key={subject} value={subject}>{subject}</option>)}
                </select>
              </label>
              <label>
                <span className="mb-1.5 block text-xs font-bold text-slate-700">Standard</span>
                <select name="standard" value={form.standard} onChange={updateExamDetails} required className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm">
                  <option value="">Select standard</option>
                  {[1, 2, 3, 4, 5, 6, 7, 8].map((standard) => <option key={standard} value={standard}>Standard {standard}</option>)}
                </select>
              </label>
              <label>
                <span className="mb-1.5 block text-xs font-bold text-slate-700">Term</span>
                <select name="term" value={form.term} onChange={updateExamDetails} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm">
                  {['Term 1', 'Term 2', 'Term 3'].map((term) => <option key={term} value={term}>{term}</option>)}
                </select>
              </label>
              <label>
                <span className="mb-1.5 block text-xs font-bold text-slate-700">Academic year</span>
                <input name="academic_year" value={form.academic_year} onChange={updateExamDetails} required maxLength={20} className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-[#078CF0]" />
              </label>
              <label className="sm:col-span-2">
                <span className="mb-1.5 block text-xs font-bold text-slate-700">Exam date <span className="font-normal text-slate-400">(optional)</span></span>
                <input type="date" name="exam_date" value={form.exam_date} onChange={updateExamDetails} className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-[#078CF0] sm:max-w-xs" />
              </label>
            </div>

            <div className="border-t border-slate-100 pt-4">
              <div className="mb-3 flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-[#071E55]">Choose questions</h3>
                  <p className="mt-1 text-xs text-slate-500">{selectedQuestions.length} selected · {totalPoints} {totalPoints === 1 ? 'point' : 'points'}</p>
                </div>
                {form.subject && form.standard && (
                  <span className="rounded-full bg-blue-50 px-3 py-1 text-[10px] font-bold text-[#0B2A66]">{form.subject} · Standard {form.standard}</span>
                )}
              </div>

              <div className="mb-4 rounded-xl border border-blue-100 bg-blue-50/50 p-3 text-xs text-slate-600 sm:p-4">
                Past papers are uploaded and reviewed by an administrator. Shared questions will appear here when published.
              </div>

              {questionsError ? (
                <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{questionsError}</p>
              ) : !form.subject || !form.standard ? (
                <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500">Select a subject and standard to see matching questions.</p>
              ) : loading ? (
                <p className="py-8 text-center text-sm text-slate-500">Loading questions…</p>
              ) : availableQuestions.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center">
                  <p className="text-sm font-semibold text-slate-700">No matching questions in your bank.</p>
                  <Link to="/question-bank" className="mt-2 inline-block text-xs font-bold text-[#078CF0] hover:underline">Add questions to your bank →</Link>
                </div>
              ) : (
                <div className="max-h-[440px] space-y-2 overflow-y-auto pr-1">
                  {availableQuestions.map((question) => {
                    const checked = selectedIds.includes(String(question.id));
                    return (
                      <label key={question.id} className={`flex cursor-pointer gap-3 rounded-xl border p-3 transition ${checked ? 'border-blue-300 bg-blue-50/60' : 'border-slate-100 hover:border-blue-200'}`}>
                        <input type="checkbox" checked={checked} onChange={() => toggleQuestion(question.id)} className="mt-1 h-4 w-4 accent-[#078CF0]" />
                        <span className="min-w-0 flex-1">
                          <span className="block whitespace-pre-wrap text-xs font-semibold leading-relaxed text-slate-800">{question.question_text}</span>
                          <span className="mt-2 flex flex-wrap gap-2 text-[10px] text-slate-500">
                            <span>{question.question_type === 'multiple_choice' ? 'Multiple choice' : 'Short answer'}</span>
                            <span>·</span><span>{question.points} {question.points === 1 ? 'point' : 'points'}</span>
                          </span>
                        </span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>

            <button type="submit" disabled={saving || loading || selectedQuestions.length === 0} className="w-full rounded-xl bg-[#071E55] px-5 py-3 text-sm font-bold text-white transition hover:bg-[#078CF0] disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto">
              {saving ? 'Saving exam…' : 'Save exam'}
            </button>
          </section>

          <aside className="space-y-4">
            <section className="rounded-2xl border border-blue-100 bg-gradient-to-br from-white to-blue-50 p-5 shadow-sm">
              <p className="text-[10px] font-bold uppercase tracking-[.16em] text-[#078CF0]">Exam summary</p>
              <h2 className="mt-2 break-words text-base font-extrabold text-[#071E55]">{form.title || 'Untitled exam'}</h2>
              <p className="mt-1 text-xs text-slate-500">{form.subject || 'Subject'}{form.standard ? ` · Standard ${form.standard}` : ''}</p>
              <div className="mt-4 grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-blue-100 bg-white p-3"><span className="block text-[10px] text-slate-500">Questions</span><strong className="mt-1 block text-xl text-[#071E55]">{selectedQuestions.length}</strong></div>
                <div className="rounded-xl border border-blue-100 bg-white p-3"><span className="block text-[10px] text-slate-500">Total points</span><strong className="mt-1 block text-xl text-[#071E55]">{totalPoints}</strong></div>
              </div>
              <p className="mt-3 text-[10px] text-slate-500">{form.term} · {form.academic_year || 'Academic year'}{form.exam_date ? ` · ${form.exam_date}` : ''}</p>
            </section>

            <section className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-extrabold text-[#071E55]">Saved exams</h2>
                  <p className="mt-1 text-[10px] text-slate-500">Exams you have created.</p>
                </div>
                <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-bold text-slate-600">{exams.length}</span>
              </div>

              {examsError && <p role="alert" className="mt-3 rounded-lg bg-red-50 p-2 text-xs text-red-700">{examsError}</p>}
              {loading ? (
                <p className="py-6 text-center text-xs text-slate-500">Loading exams…</p>
              ) : exams.length === 0 ? (
                <p className="py-6 text-center text-xs text-slate-500">No saved exams yet.</p>
              ) : (
                <div className="mt-3 space-y-2">
                  {exams.map((exam) => (
                    <details key={exam.id} className="group rounded-xl border border-slate-100 p-3">
                      <summary className="flex cursor-pointer list-none items-start justify-between gap-2">
                        <span className="min-w-0">
                          <strong className="block truncate text-xs text-slate-800">{exam.title}</strong>
                          <span className="mt-1 block text-[10px] text-slate-500">{exam.subject} · Standard {exam.standard} · {exam.term}</span>
                          <span className="mt-1 block text-[10px] text-slate-500">{exam.questions.length} questions · {exam.total_points} points</span>
                        </span>
                        <span className="text-slate-400 transition group-open:rotate-180" aria-hidden="true">⌄</span>
                      </summary>
                      <div className="mt-3 space-y-2 border-t border-slate-100 pt-3">
                        {exam.questions.map((question, index) => (
                          <div key={`${exam.id}-${question.id}`} className="text-[10px] leading-relaxed text-slate-600">
                            <span className="font-bold text-slate-700">{index + 1}.</span> {question.question_text}
                          </div>
                        ))}
                        <div className="flex flex-wrap gap-3 pt-1">
                          <button type="button" onClick={() => printExam(exam)} className="text-[10px] font-bold text-[#0B2A66] hover:underline">Print exam paper</button>
                          <button type="button" onClick={() => deleteExam(exam)} className="text-[10px] font-bold text-red-600 hover:underline">Delete exam</button>
                        </div>
                      </div>
                    </details>
                  ))}
                </div>
              )}
            </section>
          </aside>
        </form>
      </main>
    </div>
  );
};

export default CreateExam;
