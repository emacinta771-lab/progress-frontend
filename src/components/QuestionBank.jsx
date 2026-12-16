import React, { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

const NAV = [
  ["Dashboard", "/teacher-dashboard", "⌂"], ["My Students", "/my-students", "♟"],
  ["Attendance", "/attendance", "▦"], ["My Class", "/my-class", "▱"],
  ["Question Bank", "/question-bank", "▤"], ["Create Examination", "/create-exam", "✎"],
  ["Assignments", "/assignments", "▣"], ["Learner Grades", "/grades", "▥"],
  ["Reports", "/reports", "▧"], ["Settings", "/settings", "⚙"],
];

const SEED = [
  { id: 1, subject: "Mathematics", standard: "Standard 4", topic: "Fractions", type: "MCQ", marks: 1, text: "What fraction of the figure is shaded?", options: ["1/4", "2/4", "3/4", "4/4"], answer: "2/4" },
  { id: 2, subject: "Mathematics", standard: "Standard 4", topic: "Fractions", type: "Short Answer", marks: 3, text: "Add the fractions: 3/8 + 1/8", options: [], answer: "1/2" },
  { id: 3, subject: "Mathematics", standard: "Standard 4", topic: "Fractions", type: "Essay", marks: 5, text: "A farmer planted 2/5 of his field with maize and 1/5 with beans. What fraction of the field is planted?", options: [], answer: "3/5" },
  { id: 4, subject: "Mathematics", standard: "Standard 4", topic: "Fractions", type: "MCQ", marks: 1, text: "Which of the following is equivalent to 1/2?", options: ["2/4", "3/6", "4/8", "All of the above"], answer: "All of the above" },
  { id: 5, subject: "English", standard: "Standard 4", topic: "Grammar", type: "Short Answer", marks: 2, text: "Write the plural form of child.", options: [], answer: "Children" },
  { id: 6, subject: "Science", standard: "Standard 4", topic: "Plants", type: "Essay", marks: 5, text: "Explain three things plants need in order to grow well.", options: [], answer: "Water, sunlight and nutrients." },
];
const EMPTY = { subject: "Mathematics", standard: "Standard 4", topic: "", type: "MCQ", marks: 1, text: "", options: ["", "", "", ""], answer: "" };
const badge = t => t === "MCQ" ? "bg-sky-100 text-blue-900" : t === "Short Answer" ? "bg-emerald-100 text-emerald-900" : "bg-violet-100 text-violet-900";

export default function QuestionBank() {
  const { user, logout } = useAuth();
  const [questions, setQuestions] = useState(SEED);
  const [subject, setSubject] = useState("All Subjects");
  const [standard, setStandard] = useState("All Standards");
  const [topic, setTopic] = useState("All Topics");
  const [type, setType] = useState("All Types");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [dialog, setDialog] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [toast, setToast] = useState("");
  const perPage = 10;
  const filtered = useMemo(() => questions.filter(q =>
    (subject === "All Subjects" || q.subject === subject) &&
    (standard === "All Standards" || q.standard === standard) &&
    (topic === "All Topics" || q.topic === topic) &&
    (type === "All Types" || q.type === type) &&
    (!search.trim() || `${q.text} ${q.subject} ${q.topic}`.toLowerCase().includes(search.toLowerCase()))
  ), [questions, subject, standard, topic, type, search]);
  const pages = Math.max(1, Math.ceil(filtered.length / perPage));
  const shown = filtered.slice((page - 1) * perPage, page * perPage);
  const name = [user?.first_name, user?.last_name].filter(Boolean).join(" ") || "Teacher";
  const initials = name.split(/\s+/).map(x => x[0]).slice(0, 2).join("").toUpperCase();
  const count = t => questions.filter(q => q.type === t).length;
  const choices = (key, all) => ["All " + all, ...new Set(questions.map(q => q[key]))];
  const clear = () => { setSubject("All Subjects"); setStandard("All Standards"); setTopic("All Topics"); setType("All Types"); setSearch(""); setPage(1); };
  const openAdd = () => { setForm({ ...EMPTY, options: [...EMPTY.options] }); setDialog({ mode: "add" }); };
  const openEdit = q => { setForm({ ...q, options: q.options?.length ? [...q.options, "", "", "", ""].slice(0, 4) : ["", "", "", ""] }); setDialog({ mode: "edit", question: q }); };
  const save = e => {
    e.preventDefault();
    const data = { ...form, marks: Number(form.marks) || 1, options: form.type === "MCQ" ? form.options.filter(Boolean) : [] };
    if (dialog.mode === "edit") setQuestions(old => old.map(q => q.id === dialog.question.id ? { ...data, id: q.id } : q));
    else setQuestions(old => [{ ...data, id: Date.now() }, ...old]);
    setDialog(null); setPage(1); setToast(dialog.mode === "edit" ? "Question updated." : "Question added.");
    setTimeout(() => setToast(""), 2500);
  };
  const remove = q => {
    if (window.confirm("Delete this question?")) {
      setQuestions(old => old.filter(x => x.id !== q.id)); setToast("Question deleted.");
      setTimeout(() => setToast(""), 2500);
    }
  };
  const field = (label, value, setter, options) => <label className="block" key={label}>
    <span className="mb-1.5 block text-sm font-extrabold">{label}</span>
    <select value={value} onChange={e => { setter(e.target.value); setPage(1); }} className="w-full rounded-xl border border-slate-300 bg-white px-3 py-3 text-base focus:border-sky-500 focus:outline-none">
      {options.map(o => <option key={o}>{o}</option>)}
    </select>
  };

  return <div className="min-h-screen bg-[#F3F7FC] text-[#071E55]">
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-[250px] flex-col bg-gradient-to-b from-[#06285B] to-[#041A3D] text-white lg:flex">
      <div className="border-b border-white/20 px-5 py-6 text-center">
        <div className="mx-auto mb-2 grid h-16 w-16 place-items-center rounded-2xl border-2 border-sky-300 bg-white text-4xl text-sky-600">☀</div>
        <h2 className="text-2xl font-black leading-tight">Progress<br/>Primary School</h2>
        <div className="mx-auto my-4 h-1 w-32 rounded-full bg-[#F5C400]"/>
        <p className="text-xs font-bold tracking-[.2em] text-blue-100">TEACHER PORTAL</p>
      </div>
      <nav className="flex-1 space-y-1 px-3 py-4">{NAV.map(([label, path, icon]) =>
        <Link key={label} to={path} className={`flex items-center gap-4 rounded-xl px-4 py-3 text-[15px] font-semibold ${label === "Question Bank" ? "bg-[#078CF0] text-white shadow-lg" : "text-blue-50 hover:bg-white/10"}`}>
          <span className="w-7 text-2xl">{icon}</span>{label}
        </Link>)}</nav>
      <button onClick={() => logout?.()} className="m-4 border-t border-white/20 px-4 py-5 text-left font-semibold">⏻　Logout</button>
    </aside>

    <main className="min-h-screen lg:ml-[250px]">
      <header className="sticky top-0 z-20 flex h-[72px] items-center justify-between border-b border-slate-200 bg-white/95 px-4 shadow-sm backdrop-blur sm:px-7">
        <div className="flex items-center gap-3"><span className="text-3xl text-sky-600">▤</span><h1 className="text-xl font-black sm:text-2xl">Question Bank</h1></div>
        <div className="flex items-center gap-3 sm:gap-5"><span className="relative text-2xl">♧<b className="absolute -right-2 -top-1 grid h-4 w-4 place-items-center rounded-full bg-red-500 text-[10px] text-white">3</b></span><div className="grid h-10 w-10 place-items-center rounded-full bg-sky-600 text-sm font-black text-white">{initials}</div><div className="hidden sm:block"><p className="text-sm font-extrabold">{name}</p><p className="text-xs text-slate-500">Teacher</p></div></div>
      </header>

      <div className="mx-auto max-w-[1600px] space-y-5 p-4 sm:p-6">
        <section className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#06285B] via-[#07529A] to-[#078CF0] px-5 py-6 text-white shadow-md sm:px-9 sm:py-7">
          <div className="absolute -right-8 -top-20 h-64 w-64 rounded-full border-[32px] border-[#F5C400] opacity-90"/>
          <div className="relative z-10"><p className="text-xs font-bold uppercase tracking-[.18em] text-blue-100">Teaching workspace</p><h2 className="mt-1 text-3xl font-black sm:text-4xl">Question Bank</h2><p className="mt-2 text-sm text-blue-50 sm:text-lg">Create, organise and manage questions by subject and topic.</p></div>
        </section>
        {toast && <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-bold text-emerald-800">{toast}</div>}

        <section className="grid grid-cols-2 gap-3 xl:grid-cols-5">
          {[["Total Questions", questions.length, "▤", "bg-sky-100 text-blue-800"], ["MCQs", count("MCQ"), "☷", "bg-emerald-100 text-emerald-800"], ["Short Answer", count("Short Answer"), "✎", "bg-amber-100 text-amber-800"], ["Essay", count("Essay"), "▧", "bg-violet-100 text-violet-800"]].map(([label, value, icon, color]) =>
            <div key={label} className="flex min-h-[104px] items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"><div className={`grid h-12 w-12 shrink-0 place-items-center rounded-xl text-2xl font-black ${color}`}>{icon}</div><div><p className="text-xs font-bold text-slate-500 sm:text-sm">{label}</p><p className="text-3xl font-black">{value}</p></div></div>)}
          <button onClick={openAdd} className="col-span-2 flex min-h-[72px] items-center justify-center gap-3 rounded-2xl bg-[#075CCB] px-5 py-4 text-lg font-extrabold text-white shadow-md hover:bg-[#078CF0] xl:col-span-1"><span className="text-3xl">＋</span>Add Question</button>
        </section>

        <section className="grid items-start gap-4 xl:grid-cols-[280px_minmax(0,1fr)]">
          <aside className="rounded-2xl border border-blue-100 bg-white p-4 shadow-sm">
            <h3 className="mb-4 flex items-center gap-2 text-lg font-black"><span className="text-2xl text-sky-600">▽</span>Filter Questions</h3>
            <div className="space-y-4">
              {field("Subject", subject, setSubject, choices("subject", "Subjects"))}
              {field("Standard", standard, setStandard, choices("standard", "Standards"))}
              {field("Topic", topic, setTopic, choices("topic", "Topics"))}
              {field("Question Type", type, setType, ["All Types", "MCQ", "Short Answer", "Essay"])}
              <button onClick={() => setPage(1)} className="w-full rounded-xl bg-[#075CCB] px-4 py-3 font-extrabold text-white hover:bg-sky-600">Apply Filter</button>
              <button onClick={clear} className="w-full rounded-xl border-2 border-[#075CCB] px-4 py-3 font-extrabold hover:bg-blue-50">↻ Clear Filters</button>
            </div>
          </aside>

          <div className="min-w-0 overflow-hidden rounded-2xl border border-blue-100 bg-white shadow-sm">
            <div className="flex flex-col gap-3 bg-gradient-to-r from-[#06285B] to-[#075CCB] px-4 py-4 text-white sm:flex-row sm:items-center sm:justify-between sm:px-6">
              <h3 className="text-xl font-black sm:text-2xl">Questions ({filtered.length})</h3>
              <label className="flex w-full items-center gap-2 rounded-xl bg-white px-3 py-2.5 text-slate-500 sm:max-w-xs"><span className="text-xl">⌕</span><input value={search} onChange={e => { setSearch(e.target.value); setPage(1); }} placeholder="Search questions..." className="w-full min-w-0 text-sm text-slate-900 outline-none"/></label>
            </div>
            <div className="hidden overflow-x-auto md:block"><table className="w-full min-w-[760px] text-left">
              <thead className="bg-blue-100/80 text-sm font-black"><tr><th className="px-5 py-4">#</th><th className="px-4 py-4">Question</th><th className="px-4 py-4">Type</th><th className="px-4 py-4">Marks</th><th className="px-4 py-4 text-right">Actions</th></tr></thead>
              <tbody className="divide-y divide-slate-200">{shown.map((q, i) => <tr key={q.id} className="hover:bg-blue-50/40">
                <td className="px-5 py-5 font-black">{(page - 1) * perPage + i + 1}</td>
                <td className="max-w-[440px] px-4 py-4"><p className="font-semibold leading-relaxed">{q.text}</p><p className="mt-1 text-xs text-slate-500">{q.subject} · {q.standard} · {q.topic}</p></td>
                <td className="px-4 py-4"><span className={`whitespace-nowrap rounded-full px-3 py-2 text-xs font-extrabold ${badge(q.type)}`}>{q.type}</span></td><td className="px-4 py-4 font-black">{q.marks}</td>
                <td className="px-4 py-4"><div className="flex justify-end gap-2"><button title="View" onClick={() => setDialog({ mode: "view", question: q })} className="h-10 w-10 rounded-xl border border-sky-400 text-sky-700">◉</button><button title="Edit" onClick={() => openEdit(q)} className="h-10 w-10 rounded-xl border border-amber-400 text-amber-700">✎</button><button title="Delete" onClick={() => remove(q)} className="h-10 w-10 rounded-xl border border-red-400 text-red-600">⌫</button></div></td>
              </tr>)}</tbody>
            </table></div>
            <div className="space-y-3 p-3 md:hidden">{shown.map((q, i) => <article key={q.id} className="rounded-xl border border-slate-200 p-4">
              <div className="flex justify-between gap-3"><b className="text-sm text-slate-500">Question {(page - 1) * perPage + i + 1}</b><span className={`rounded-full px-3 py-1 text-xs font-extrabold ${badge(q.type)}`}>{q.type}</span></div>
              <p className="mt-3 text-base font-bold leading-relaxed">{q.text}</p><p className="mt-2 text-sm text-slate-500">{q.subject} · {q.standard} · {q.topic} · {q.marks} mark(s)</p>
              <div className="mt-3 flex gap-2 border-t pt-3"><button onClick={() => setDialog({ mode: "view", question: q })} className="flex-1 rounded-lg border border-sky-300 py-2 font-bold text-sky-800">View</button><button onClick={() => openEdit(q)} className="flex-1 rounded-lg border border-amber-300 py-2 font-bold text-amber-800">Edit</button><button onClick={() => remove(q)} className="flex-1 rounded-lg border border-red-300 py-2 font-bold text-red-700">Delete</button></div>
            </article>)}</div>
            {!shown.length && <div className="p-12 text-center text-slate-500"><p className="text-lg font-bold">No questions found</p><p className="mt-1 text-sm">Try changing your filters or search term.</p></div>}
            <div className="flex flex-col gap-3 border-t border-slate-200 px-4 py-4 sm:flex-row sm:items-center sm:justify-between"><p className="text-sm text-slate-600">Showing {filtered.length ? (page - 1) * perPage + 1 : 0}–{Math.min(page * perPage, filtered.length)} of {filtered.length} questions</p><div className="flex items-center gap-2"><button disabled={page === 1} onClick={() => setPage(p => Math.max(1, p - 1))} className="rounded-lg border px-3 py-2 text-sm font-bold disabled:opacity-40">Previous</button><span className="rounded-lg bg-sky-600 px-4 py-2 text-sm font-black text-white">{page}/{pages}</span><button disabled={page >= pages} onClick={() => setPage(p => Math.min(pages, p + 1))} className="rounded-lg border px-3 py-2 text-sm font-bold disabled:opacity-40">Next</button></div></div>
          </div>
        </section>
      </div>
    </main>

    {dialog && <div className="fixed inset-0 z-50 flex items-end justify-center bg-[#041A3D]/60 p-0 backdrop-blur-sm sm:items-center sm:p-4" onMouseDown={e => { if (e.target === e.currentTarget) setDialog(null); }}>
      <div role="dialog" aria-modal="true" className="max-h-[92vh] w-full overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl sm:max-w-2xl sm:rounded-2xl sm:p-7">
        <div className="mb-5 flex items-center justify-between"><div><p className="text-xs font-bold uppercase tracking-widest text-sky-600">Question Bank</p><h3 className="mt-1 text-2xl font-black">{dialog.mode === "view" ? "Question Details" : dialog.mode === "edit" ? "Edit Question" : "Add New Question"}</h3></div><button onClick={() => setDialog(null)} className="h-10 w-10 rounded-full bg-slate-100 text-2xl">×</button></div>
        {dialog.mode === "view" ? <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 text-sm">{[["Subject", dialog.question.subject], ["Standard", dialog.question.standard], ["Topic", dialog.question.topic], ["Marks", dialog.question.marks]].map(([k, v]) => <div key={k} className="rounded-xl bg-slate-50 p-3"><p className="text-slate-500">{k}</p><b>{v}</b></div>)}</div>
          <div><p className="text-sm font-bold text-slate-500">Question</p><p className="mt-1 text-lg font-semibold">{dialog.question.text}</p></div>
          {!!dialog.question.options?.length && <div><p className="mb-2 text-sm font-bold text-slate-500">Options</p><ol className="list-inside list-[upper-alpha] space-y-1">{dialog.question.options.map((o, i) => <li key={i}>{o}</li>)}</ol></div>}
          <div className="rounded-xl bg-emerald-50 p-4"><p className="text-xs font-bold uppercase text-emerald-700">Correct answer / marking guide</p><p className="mt-1 font-semibold text-emerald-950">{dialog.question.answer || "Not supplied"}</p></div>
        </div> : <form onSubmit={save} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm font-bold">Subject<input required value={form.subject} onChange={e => setForm({ ...form, subject: e.target.value })} className="mt-1 w-full rounded-xl border px-3 py-3 font-normal"/></label>
            <label className="text-sm font-bold">Standard<select value={form.standard} onChange={e => setForm({ ...form, standard: e.target.value })} className="mt-1 w-full rounded-xl border px-3 py-3 font-normal">{Array.from({ length: 8 }, (_, i) => `Standard ${i + 1}`).map(s => <option key={s}>{s}</option>)}</select></label>
            <label className="text-sm font-bold">Topic<input required value={form.topic} onChange={e => setForm({ ...form, topic: e.target.value })} placeholder="e.g. Fractions" className="mt-1 w-full rounded-xl border px-3 py-3 font-normal"/></label>
            <label className="text-sm font-bold">Question type<select value={form.type} onChange={e => setForm({ ...form, type: e.target.value })} className="mt-1 w-full rounded-xl border px-3 py-3 font-normal"><option>MCQ</option><option>Short Answer</option><option>Essay</option></select></label>
            <label className="text-sm font-bold sm:col-span-2">Question<textarea required rows={3} value={form.text} onChange={e => setForm({ ...form, text: e.target.value })} className="mt-1 w-full rounded-xl border px-3 py-3 font-normal"/></label>
            {form.type === "MCQ" && <div className="sm:col-span-2"><p className="mb-2 text-sm font-bold">Answer options</p><div className="grid gap-2 sm:grid-cols-2">{form.options.map((o, i) => <input key={i} value={o} onChange={e => setForm({ ...form, options: form.options.map((x, n) => n === i ? e.target.value : x) })} placeholder={`Option ${String.fromCharCode(65 + i)}`} className="w-full rounded-xl border px-3 py-3"/>)}</div></div>}
            <label className="text-sm font-bold">Marks<input type="number" min="1" value={form.marks} onChange={e => setForm({ ...form, marks: e.target.value })} className="mt-1 w-full rounded-xl border px-3 py-3 font-normal"/></label>
            <label className="text-sm font-bold">Correct answer / guide<input value={form.answer} onChange={e => setForm({ ...form, answer: e.target.value })} className="mt-1 w-full rounded-xl border px-3 py-3 font-normal"/></label>
          </div>
          <div className="flex flex-col-reverse gap-3 border-t pt-4 sm:flex-row sm:justify-end"><button type="button" onClick={() => setDialog(null)} className="rounded-xl border px-5 py-3 font-bold">Cancel</button><button type="submit" className="rounded-xl bg-[#075CCB] px-6 py-3 font-extrabold text-white hover:bg-sky-600">{dialog.mode === "edit" ? "Save Changes" : "Add Question"}</button></div>
        </form>}
      </div>
    </div>}

    <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-white/10 bg-[#06285B] px-1 pb-[max(.5rem,env(safe-area-inset-bottom))] pt-2 text-white lg:hidden">{[["Home", "/teacher-dashboard", "⌂"], ["Students", "/my-students", "♟"], ["Attendance", "/attendance", "▦"], ["My Class", "/my-class", "▱"], ["More", "/teacher-dashboard", "•••"]].map(([label, path, icon]) => <Link key={label} to={path} className="flex flex-col items-center gap-1 rounded-lg py-2 text-[11px] font-bold"><span className="text-2xl leading-6">{icon}</span>{label}</Link>)}</nav>
  </div>;
}
