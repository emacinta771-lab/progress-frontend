import { useCallback, useEffect, useMemo, useState } from 'react';
import { expenseAPI } from '../services/api';

const getLocalDate = () => {
  const date = new Date();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
};

const createEmptyExpense = () => ({
  expense_date: getLocalDate(),
  category: '',
  description: '',
  amount: '',
  payment_method: 'Cash',
  reference: ''
});

const formatMoney = (amount) =>
  `MK ${Number(amount || 0).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })}`;

const inputClassName = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition focus:border-sky-500 focus:ring-2 focus:ring-sky-100';

const ExpenseManagement = ({ onExpensesChanged = () => {} }) => {
  const [expenses, setExpenses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [editingId, setEditingId] = useState(null);
  const [formData, setFormData] = useState(createEmptyExpense);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const fetchExpenses = useCallback(async (showLoading = false) => {
    if (showLoading) setLoading(true);
    setError('');

    try {
      const response = await expenseAPI.getAll();
      setExpenses(response.data?.expenses || []);
    } catch (requestError) {
      console.error('Failed to load expenses:', requestError);
      setError(requestError.response?.data?.error || 'Unable to load expenses. Please try again.');
    } finally {
      if (showLoading) setLoading(false);
    }
  }, []);

  useEffect(() => {
    Promise.resolve().then(() => fetchExpenses(true));
  }, [fetchExpenses]);

  const totalExpenses = useMemo(
    () => expenses.reduce((total, expense) => total + Number(expense.amount || 0), 0),
    [expenses]
  );

  const resetForm = () => {
    setFormData(createEmptyExpense());
    setEditingId(null);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    setSuccess('');

    try {
      if (editingId) {
        await expenseAPI.update(editingId, formData);
        setSuccess('Expense updated successfully.');
      } else {
        await expenseAPI.create(formData);
        setSuccess('Expense recorded successfully.');
      }

      resetForm();
      await fetchExpenses();
      await onExpensesChanged();
    } catch (requestError) {
      setError(requestError.response?.data?.error || 'Unable to save expense. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = (expense) => {
    setEditingId(expense.id);
    setFormData({
      expense_date: String(expense.expense_date).slice(0, 10),
      category: expense.category || '',
      description: expense.description || '',
      amount: String(expense.amount ?? ''),
      payment_method: expense.payment_method || 'Cash',
      reference: expense.reference || ''
    });
    setError('');
    setSuccess('');
  };

  const handleDelete = async (expense) => {
    if (!window.confirm(`Delete the ${formatMoney(expense.amount)} expense for "${expense.description}"?`)) {
      return;
    }

    setDeletingId(expense.id);
    setError('');
    setSuccess('');

    try {
      await expenseAPI.delete(expense.id);
      setSuccess('Expense deleted successfully.');
      if (editingId === expense.id) resetForm();
      await fetchExpenses();
      await onExpensesChanged();
    } catch (requestError) {
      setError(requestError.response?.data?.error || 'Unable to delete expense. Please try again.');
    } finally {
      setDeletingId(null);
    }
  };

  const updateField = (event) => {
    const { name, value } = event.target;
    setFormData((current) => ({ ...current, [name]: value }));
  };

  return (
    <div className="space-y-5">
      <header className="flex flex-col gap-3 rounded-2xl border border-[#c8def5] bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-sky-700">Financial records</p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-[#061d59]">Expenses</h1>
          <p className="mt-1 text-sm text-slate-500">Record and review school spending.</p>
        </div>
        <div className="rounded-xl border border-sky-100 bg-sky-50 px-4 py-3 sm:min-w-48">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Total recorded</p>
          <p className="mt-1 text-xl font-extrabold text-[#061d59]">{formatMoney(totalExpenses)}</p>
          <p className="text-xs text-slate-500">{expenses.length} expense{expenses.length === 1 ? '' : 's'}</p>
        </div>
      </header>

      {error && (
        <div role="alert" className="flex flex-col gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 sm:flex-row sm:items-center sm:justify-between">
          <span>{error}</span>
          <button type="button" onClick={() => fetchExpenses(true)} className="font-bold underline">
            Retry loading
          </button>
        </div>
      )}
      {success && (
        <div role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
          {success}
        </div>
      )}

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(260px,340px)_minmax(0,1fr)]">
        <form onSubmit={handleSubmit} className="space-y-4 rounded-2xl border border-[#c8def5] bg-white p-4 shadow-sm sm:p-5">
          <div>
            <h2 className="text-lg font-extrabold text-[#061d59]">{editingId ? 'Edit expense' : 'Record an expense'}</h2>
            <p className="mt-1 text-xs text-slate-500">Enter the payment details for the school expense.</p>
          </div>

          <label className="block space-y-1.5 text-xs font-bold text-slate-700">
            Date
            <input
              className={inputClassName}
              type="date"
              name="expense_date"
              value={formData.expense_date}
              onChange={updateField}
              required
            />
          </label>

          <label className="block space-y-1.5 text-xs font-bold text-slate-700">
            Category
            <input
              className={inputClassName}
              type="text"
              name="category"
              value={formData.category}
              onChange={updateField}
              maxLength={100}
              placeholder="e.g. Utilities, Supplies"
              required
            />
          </label>

          <label className="block space-y-1.5 text-xs font-bold text-slate-700">
            Description
            <textarea
              className={inputClassName}
              name="description"
              value={formData.description}
              onChange={updateField}
              maxLength={1000}
              rows={3}
              placeholder="What was the expense for?"
              required
            />
          </label>

          <div className="grid grid-cols-2 gap-3">
            <label className="block space-y-1.5 text-xs font-bold text-slate-700">
              Amount (MK)
              <input
                className={inputClassName}
                type="number"
                name="amount"
                value={formData.amount}
                onChange={updateField}
                min="0.01"
                max="9999999999.99"
                step="0.01"
                placeholder="0.00"
                required
              />
            </label>

            <label className="block space-y-1.5 text-xs font-bold text-slate-700">
              Payment method
              <select
                className={inputClassName}
                name="payment_method"
                value={formData.payment_method}
                onChange={updateField}
                required
              >
                <option>Cash</option>
                <option>Bank transfer</option>
                <option>Mobile money</option>
                <option>Cheque</option>
                <option>Other</option>
              </select>
            </label>
          </div>

          <label className="block space-y-1.5 text-xs font-bold text-slate-700">
            Reference (optional)
            <input
              className={inputClassName}
              type="text"
              name="reference"
              value={formData.reference}
              onChange={updateField}
              maxLength={100}
              placeholder="Receipt or invoice number"
            />
          </label>

          <div className="flex gap-2 pt-1">
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                disabled={saving}
                className="flex-1 rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
              >
                Cancel
              </button>
            )}
            <button
              type="submit"
              disabled={saving}
              className="flex-1 rounded-lg bg-sky-600 px-3 py-2.5 text-sm font-bold text-white transition hover:bg-sky-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {saving ? 'Saving…' : editingId ? 'Save changes' : 'Record expense'}
            </button>
          </div>
        </form>

        <section className="min-w-0 overflow-hidden rounded-2xl border border-[#c8def5] bg-white shadow-sm">
          <div className="flex items-center justify-between gap-3 border-b border-sky-100 px-4 py-4 sm:px-5">
            <div>
              <h2 className="text-lg font-extrabold text-[#061d59]">Expense history</h2>
              <p className="mt-1 text-xs text-slate-500">Most recent expenses appear first.</p>
            </div>
            <button
              type="button"
              onClick={() => fetchExpenses(true)}
              disabled={loading}
              className="rounded-lg border border-sky-200 px-3 py-2 text-xs font-bold text-sky-800 hover:bg-sky-50 disabled:opacity-60"
            >
              Refresh
            </button>
          </div>

          {loading ? (
            <div className="p-8 text-center text-sm text-slate-500">Loading expenses…</div>
          ) : expenses.length === 0 ? (
            <div className="p-8 text-center">
              <p className="font-bold text-slate-700">No expenses recorded yet</p>
              <p className="mt-1 text-sm text-slate-500">Use the form to add the first expense.</p>
            </div>
          ) : (
            <>
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full text-left text-sm">
                  <thead className="bg-[#e8f4ff] text-xs uppercase text-[#183765]">
                    <tr>
                      <th className="px-4 py-3">Date</th>
                      <th className="px-4 py-3">Expense</th>
                      <th className="px-4 py-3">Method</th>
                      <th className="px-4 py-3 text-right">Amount</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {expenses.map((expense) => (
                      <tr key={expense.id} className="hover:bg-sky-50/50">
                        <td className="whitespace-nowrap px-4 py-3 text-slate-600">{String(expense.expense_date).slice(0, 10)}</td>
                        <td className="min-w-48 px-4 py-3">
                          <p className="font-bold text-slate-800">{expense.category}</p>
                          <p className="mt-0.5 text-xs text-slate-500">{expense.description}</p>
                          {expense.reference && <p className="mt-0.5 text-xs text-slate-400">Ref: {expense.reference}</p>}
                          {expense.recorded_by_name && <p className="mt-0.5 text-xs text-slate-400">By {expense.recorded_by_name}</p>}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-slate-600">{expense.payment_method}</td>
                        <td className="whitespace-nowrap px-4 py-3 text-right font-extrabold text-[#061d59]">{formatMoney(expense.amount)}</td>
                        <td className="whitespace-nowrap px-4 py-3 text-right">
                          <button type="button" onClick={() => handleEdit(expense)} className="mr-3 font-bold text-sky-700 hover:underline">
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(expense)}
                            disabled={deletingId === expense.id}
                            className="font-bold text-red-700 hover:underline disabled:opacity-60"
                          >
                            {deletingId === expense.id ? 'Deleting…' : 'Delete'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="divide-y divide-slate-100 md:hidden">
                {expenses.map((expense) => (
                  <article key={expense.id} className="space-y-3 p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-bold text-[#061d59]">{expense.category}</p>
                        <p className="mt-1 break-words text-sm text-slate-600">{expense.description}</p>
                      </div>
                      <p className="shrink-0 text-right font-extrabold text-[#061d59]">{formatMoney(expense.amount)}</p>
                    </div>
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
                      <span>{String(expense.expense_date).slice(0, 10)}</span>
                      <span>{expense.payment_method}</span>
                      {expense.reference && <span>Ref: {expense.reference}</span>}
                    </div>
                    <div className="flex justify-end gap-4 text-sm">
                      <button type="button" onClick={() => handleEdit(expense)} className="font-bold text-sky-700">
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(expense)}
                        disabled={deletingId === expense.id}
                        className="font-bold text-red-700 disabled:opacity-60"
                      >
                        {deletingId === expense.id ? 'Deleting…' : 'Delete'}
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
};

export default ExpenseManagement;
