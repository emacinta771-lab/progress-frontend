import React, { useEffect, useMemo, useState } from 'react';
import { feeAPI } from '../services/api';

const initialForm = {
  standard: '', term: '', academic_year: '', tuition_fee: '',
  development_fee: '', activity_fee: '', uniform_fee: '',
  textbook_fee: '', other_fees: '', total_fees: '0'
};

const feeFields = [
  { name: 'tuition_fee', label: 'Tuition fee', required: true },
  { name: 'development_fee', label: 'Development fee' },
  { name: 'activity_fee', label: 'Activity fee' },
  { name: 'uniform_fee', label: 'Uniform fee' },
  { name: 'textbook_fee', label: 'Textbook fee' },
  { name: 'other_fees', label: 'Other fees' }
];

const money = (value) => `MK ${Number(value || 0).toLocaleString('en-US', {
  minimumFractionDigits: 2, maximumFractionDigits: 2
})}`;

const FeeStructure = () => {
  const [feeStructure, setFeeStructure] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [editing, setEditing] = useState(null);
  const [applyToAll, setApplyToAll] = useState(false);
  const [formData, setFormData] = useState(initialForm);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const calculatedTotal = useMemo(
    () => feeFields.reduce((sum, field) => sum + (Number.parseFloat(formData[field.name]) || 0), 0),
    [formData]
  );

  const filteredStructures = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    return feeStructure.filter((item) => {
      const matchesSearch = !query ||
        `standard ${item.standard}`.toLowerCase().includes(query) ||
        String(item.term || '').toLowerCase().includes(query) ||
        String(item.academic_year || '').toLowerCase().includes(query);
      const matchesStatus = statusFilter === 'all' ||
        (statusFilter === 'active' ? Boolean(item.is_active) : !item.is_active);
      return matchesSearch && matchesStatus;
    });
  }, [feeStructure, searchTerm, statusFilter]);

  useEffect(() => { fetchFeeStructure(); }, []);

  const fetchFeeStructure = async () => {
    try {
      setLoading(true);
      setError('');
      const response = await feeAPI.getFeeStructure();
      setFeeStructure(response.data?.fee_structure || []);
    } catch (err) {
      console.error('Failed to fetch fee structure:', err);
      setError('We could not load fee structures. Check your connection and try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleChange = (event) => {
    const { name, value } = event.target;
    setFormData((previous) => ({ ...previous, [name]: value }));
    setError('');
    setSuccess('');
  };

  const resetForm = () => {
    setEditing(null);
    setApplyToAll(false);
    setFormData(initialForm);
    setError('');
    setSuccess('');
  };

  const handleEdit = (item) => {
    setEditing(item.id);
    setApplyToAll(false);
    setFormData({
      standard: String(item.standard ?? ''),
      term: item.term || '',
      academic_year: item.academic_year || '',
      tuition_fee: item.tuition_fee ?? '',
      development_fee: item.development_fee ?? '',
      activity_fee: item.activity_fee ?? '',
      uniform_fee: item.uniform_fee ?? '',
      textbook_fee: item.textbook_fee ?? '',
      other_fees: item.other_fees ?? '',
      total_fees: String(item.total_fees ?? '0')
    });
    setError('');
    setSuccess('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');
    setSuccess('');

    if (applyToAll && !window.confirm(
      `Apply these fees to all 8 standards for ${formData.term}, ${formData.academic_year}? Existing matching fee structures will be overwritten.`
    )) {
      return;
    }

    const submitData = {
      ...formData,
      standard: applyToAll ? null : Number.parseInt(formData.standard, 10),
      tuition_fee: Number.parseFloat(formData.tuition_fee) || 0,
      development_fee: Number.parseFloat(formData.development_fee) || 0,
      activity_fee: Number.parseFloat(formData.activity_fee) || 0,
      uniform_fee: Number.parseFloat(formData.uniform_fee) || 0,
      textbook_fee: Number.parseFloat(formData.textbook_fee) || 0,
      other_fees: Number.parseFloat(formData.other_fees) || 0,
      total_fees: calculatedTotal
    };

    try {
      setSaving(true);
      const wasEditing = Boolean(editing);
      if (applyToAll) {
        const standards = [1, 2, 3, 4, 5, 6, 7, 8];
        const existingResponse = await feeAPI.getFeeStructure();
        const existingStructures = existingResponse.data?.fee_structure || [];
        setFeeStructure(existingStructures);
        const results = await Promise.allSettled(standards.map(async (standard) => {
          const matchingStructures = existingStructures.filter((item) =>
            Number(item.standard) === standard &&
            item.term === submitData.term &&
            String(item.academic_year || '').trim() === String(submitData.academic_year).trim()
          );
          const standardData = { ...submitData, standard };

          if (matchingStructures.length > 0) {
            return Promise.all(matchingStructures.map((item) =>
              feeAPI.updateFeeStructure(item.id, standardData)
            ));
          }
          return feeAPI.create(standardData);
        }));
        const failedStandards = results.flatMap((result, index) => {
          if (result.status === 'fulfilled') return [];
          console.error(`Failed to apply fee structure to Standard ${standards[index]}:`, result.reason);
          return [standards[index]];
        });

        await fetchFeeStructure();
        if (failedStandards.length > 0) {
          const successfulCount = standards.length - failedStandards.length;
          setError(
            `Applied to ${successfulCount} of 8 standards. Could not apply to Standards ${failedStandards.join(', ')}. Review the list and retry.`
          );
          return;
        }
        setSuccess('Fee structure applied to all 8 standards successfully.');
      } else if (wasEditing) {
        await feeAPI.updateFeeStructure(editing, submitData);
        setSuccess('Fee structure updated successfully.');
      } else {
        await feeAPI.create(submitData);
        setSuccess('Fee structure added successfully.');
      }
      setEditing(null);
      setApplyToAll(false);
      setFormData(initialForm);
      if (!applyToAll) {
        await fetchFeeStructure();
      }
    } catch (err) {
      console.error('Failed to save fee structure:', err);
      setError(err.response?.data?.error || 'Unable to save this fee structure. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this fee structure? This action cannot be undone.')) return;
    try {
      setDeletingId(id);
      setError('');
      await feeAPI.delete(id);
      setFeeStructure((previous) => previous.filter((item) => item.id !== id));
      setSuccess('Fee structure deleted successfully.');
    } catch (err) {
      console.error('Failed to delete fee structure:', err);
      setError(err.response?.data?.error || 'Unable to delete this fee structure.');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="fee-page">
      <style>{`
        .fee-page{--navy:#09245f;--azure:#0789e8;--muted:#687b95;--line:#d8e6f5;color:var(--navy);width:100%}
        .fee-page *{box-sizing:border-box}
        .fee-page .page-heading{display:flex;align-items:center;justify-content:space-between;gap:16px;margin:0 0 20px}
        .fee-page .heading-main{display:flex;align-items:center;gap:13px}
        .fee-page .heading-icon{width:46px;height:46px;display:grid;place-items:center;border-radius:13px;color:white;background:linear-gradient(145deg,#0aa5f5,#0753b8);font-size:23px;font-weight:800}
        .fee-page h1{margin:0;color:var(--navy);font-size:25px;font-weight:800;letter-spacing:-.5px}
        .fee-page .page-subtitle{margin:4px 0 0;color:var(--muted);font-size:12px}
        .fee-page .refresh-btn{border:1px solid #c6d9ee;border-radius:9px;padding:9px 13px;background:white;color:var(--navy);font-size:12px;font-weight:700;cursor:pointer}
        .fee-page .refresh-btn:hover{border-color:var(--azure);color:var(--azure)}
        .fee-page .alert{margin:0 0 14px;padding:11px 14px;border-radius:9px;font-size:12px;display:flex;gap:9px}
        .fee-page .alert-error{color:#a42c35;background:#fff1f1;border:1px solid #f5caca}
        .fee-page .alert-success{color:#14734a;background:#edfbf3;border:1px solid #c5ebd5}
        .fee-page .form-card,.fee-page .list-card{background:white;border:1px solid var(--line);border-radius:15px;box-shadow:0 4px 16px rgba(18,64,112,.045);overflow:hidden}
        .fee-page .card-heading{display:flex;align-items:center;gap:10px;padding:15px 18px;background:linear-gradient(100deg,#eaf5ff,#dceeff);border-bottom:1px solid #d4e6f8}
        .fee-page .card-heading-icon{width:29px;height:29px;display:grid;place-items:center;border-radius:9px;color:white;background:var(--azure);font-size:20px;font-weight:700}
        .fee-page .card-heading h2{margin:0;color:var(--navy);font-size:15px;font-weight:800}
        .fee-page .card-heading p{margin:3px 0 0;color:var(--muted);font-size:11px}
        .fee-page .form-body{padding:19px}
        .fee-page .form-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:15px 20px}
        .fee-page .field{min-width:0;display:flex;flex-direction:column;gap:6px}
        .fee-page .field label{color:#304766;font-size:11px;font-weight:750}
        .fee-page .required{color:#dc454c}
        .fee-page .field input,.fee-page .field select{width:100%;min-height:40px;padding:9px 11px;border:1px solid #cbd9e8;border-radius:8px;background:#fff;color:#152d54;outline:none;font-size:12px}
        .fee-page .field input:focus,.fee-page .field select:focus{border-color:var(--azure);box-shadow:0 0 0 3px rgba(7,137,232,.11)}
        .fee-page .field input::placeholder{color:#a0adbd}
        .fee-page .apply-all-option{grid-column:1/-1;display:flex;align-items:flex-start;gap:10px;padding:12px;border:1px solid #c6def5;border-radius:9px;background:#f3f9ff}
        .fee-page .apply-all-option input{width:16px;height:16px;margin:1px 0 0;accent-color:var(--azure)}
        .fee-page .apply-all-option span{display:flex;flex-direction:column;gap:4px}
        .fee-page .apply-all-option strong{color:var(--navy);font-size:11px;font-weight:750}
        .fee-page .apply-all-option small{color:var(--muted);font-size:10px;line-height:1.4}
        .fee-page .total-box{min-height:65px;display:flex;flex-direction:column;justify-content:center;padding:9px 12px;border:1px solid #b8dafa;border-radius:9px;background:linear-gradient(100deg,#eff8ff,#dceeff)}
        .fee-page .total-label{color:#27558c;font-size:11px;font-weight:750}
        .fee-page .total-value{margin-top:3px;color:var(--navy);font-size:20px;font-weight:850}
        .fee-page .form-actions{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-top:19px;padding-top:15px;border-top:1px solid #edf2f8}
        .fee-page .form-hint{color:#8190a4;font-size:10px}
        .fee-page .action-buttons{display:flex;gap:9px}
        .fee-page .btn{min-height:38px;padding:9px 14px;border-radius:8px;font-size:11px;font-weight:750;cursor:pointer}
        .fee-page .btn:disabled{opacity:.55;cursor:not-allowed}
        .fee-page .btn-primary{color:white;background:var(--azure);border:1px solid var(--azure)}
        .fee-page .btn-primary:hover:not(:disabled){background:#066fc5}
        .fee-page .btn-secondary{color:#425875;background:white;border:1px solid #cbd9e8}
        .fee-page .btn-secondary:hover:not(:disabled){background:#f4f8fc}
        .fee-page .list-card{margin-top:18px}
        .fee-page .list-toolbar{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:13px 17px;border-bottom:1px solid #e8eff7}
        .fee-page .list-toolbar h2{margin:0;color:var(--navy);font-size:14px;font-weight:800}
        .fee-page .list-toolbar p{margin:3px 0 0;color:var(--muted);font-size:10px}
        .fee-page .filters{display:flex;gap:8px}
        .fee-page .search-input,.fee-page .status-select{min-height:35px;border:1px solid #d2dfed;border-radius:8px;padding:7px 10px;color:#314765;background:#fff;outline:none;font-size:11px}
        .fee-page .search-input{width:205px}
        .fee-page .search-input:focus,.fee-page .status-select:focus{border-color:var(--azure)}
        .fee-page .table-wrap{width:100%;overflow-x:auto}
        .fee-page table{width:100%;border-collapse:collapse;min-width:760px;text-align:left}
        .fee-page th{padding:11px 13px;color:#315077;background:#eff6fd;border-bottom:1px solid #e0ebf6;font-size:10px;font-weight:800;white-space:nowrap}
        .fee-page td{padding:12px 13px;color:#455a74;border-bottom:1px solid #edf2f7;font-size:11px}
        .fee-page tbody tr:hover{background:#f8fbff}
        .fee-page tbody tr:last-child td{border-bottom:0}
        .fee-page .standard-name{color:var(--navy);font-weight:750}
        .fee-page .total-cell{color:#0875c9;font-weight:800}
        .fee-page .status-pill{display:inline-flex;padding:4px 9px;border-radius:20px;font-size:10px;font-weight:750}
        .fee-page .active-pill{color:#14734a;background:#dcf8e8}
        .fee-page .inactive-pill{color:#ad343c;background:#ffe6e7}
        .fee-page .row-actions{display:flex;gap:6px}
        .fee-page .row-btn{border:1px solid transparent;border-radius:6px;padding:5px 8px;font-size:10px;font-weight:750;cursor:pointer}
        .fee-page .edit-btn{color:#096fc3;background:#e8f4ff;border-color:#cbe5fb}
        .fee-page .delete-btn{color:#b3313a;background:#fff0f0;border-color:#f8d6d6}
        .fee-page .row-btn:disabled{opacity:.55;cursor:not-allowed}
        .fee-page .empty-state{padding:35px 15px;text-align:center;color:#8492a5}
        .fee-page .empty-icon{width:42px;height:42px;display:grid;place-items:center;margin:0 auto 9px;border-radius:12px;color:#438acb;background:#edf6ff;font-size:22px}
        .fee-page .empty-state strong{display:block;color:#3b506c;font-size:12px}
        .fee-page .empty-state span{display:block;margin-top:4px;font-size:10px}
        .fee-page .table-footer{padding:10px 15px;border-top:1px solid #edf2f7;color:#8391a4;font-size:10px;display:flex;justify-content:space-between;gap:10px}
        .fee-page .loading-state{padding:45px 15px;text-align:center;color:var(--muted);font-size:12px}
        @media(max-width:760px){.fee-page .page-heading{align-items:flex-start}.fee-page h1{font-size:21px}.fee-page .form-grid{grid-template-columns:1fr;gap:12px}.fee-page .form-body{padding:14px}.fee-page .form-actions,.fee-page .list-toolbar{align-items:stretch;flex-direction:column}.fee-page .action-buttons{justify-content:flex-end}.fee-page .filters{width:100%}.fee-page .search-input{flex:1;width:auto;min-width:0}.fee-page .status-select{max-width:125px}}
        @media(max-width:420px){.fee-page .heading-icon{width:39px;height:39px}.fee-page .page-subtitle{max-width:210px;line-height:1.4}.fee-page .refresh-btn{padding:8px;font-size:10px}.fee-page .action-buttons{width:100%}.fee-page .action-buttons .btn{flex:1}}
      `}</style>

      <div className="page-heading">
        <div className="heading-main">
          <div className="heading-icon" aria-hidden="true">▱</div>
          <div>
            <h1>Fee Structure</h1>
            <p className="page-subtitle">Set and manage school fees by standard, term and academic year.</p>
          </div>
        </div>
        <button type="button" className="refresh-btn" onClick={fetchFeeStructure} disabled={loading}>↻ Refresh</button>
      </div>

      {error && <div className="alert alert-error" role="alert"><span>!</span><span>{error}</span></div>}
      {success && <div className="alert alert-success" role="status"><span>✓</span><span>{success}</span></div>}

      <section className="form-card">
        <div className="card-heading">
          <span className="card-heading-icon">{editing ? '✎' : '+'}</span>
          <div>
            <h2>{applyToAll ? 'Apply Fees to All Standards' : editing ? 'Edit Fee Structure' : 'Add New Fee Structure'}</h2>
            <p>{applyToAll
              ? 'Set this fee schedule for Standards 1–8 in the selected term and academic year.'
              : editing ? 'Update the selected fee schedule.' : 'Enter the fees learners are expected to pay.'}</p>
          </div>
        </div>
        <form className="form-body" onSubmit={handleSubmit}>
          <div className="form-grid">
            <div className="field">
              <label htmlFor="fee-standard">Standard <span className="required">*</span></label>
              <select id="fee-standard" name="standard" value={applyToAll ? 'all' : formData.standard}
                onChange={handleChange} required={!applyToAll} disabled={applyToAll}>
                <option value="all" disabled>All standards (1–8)</option>
                <option value="">Select standard</option>
                {[1,2,3,4,5,6,7,8].map((standard) => <option key={standard} value={standard}>Standard {standard}</option>)}
              </select>
            </div>
            <label className="apply-all-option">
              <input type="checkbox" checked={applyToAll}
                onChange={(event) => setApplyToAll(event.target.checked)} />
              <span>
                <strong>Apply to all standards (1–8)</strong>
                <small>For the selected term and academic year. Existing matching fees will be overwritten.</small>
              </span>
            </label>
            <div className="field">
              <label htmlFor="fee-term">Term <span className="required">*</span></label>
              <select id="fee-term" name="term" value={formData.term} onChange={handleChange} required>
                <option value="">Select term</option>
                {['Term 1','Term 2','Term 3'].map((term) => <option key={term} value={term}>{term}</option>)}
              </select>
            </div>
            <div className="field">
              <label htmlFor="fee-year">Academic year <span className="required">*</span></label>
              <input id="fee-year" type="text" name="academic_year" value={formData.academic_year}
                onChange={handleChange} placeholder="e.g. 2026 or 2026/2027" required />
            </div>
            {feeFields.map((field) => (
              <div className="field" key={field.name}>
                <label htmlFor={field.name}>{field.label} (MK) {field.required && <span className="required">*</span>}</label>
                <input id={field.name} type="number" name={field.name} value={formData[field.name]}
                  onChange={handleChange} min="0" step="0.01" placeholder="0.00" required={Boolean(field.required)} />
              </div>
            ))}
            <div className="total-box" aria-live="polite">
              <span className="total-label">Total fees</span>
              <strong className="total-value">{money(calculatedTotal)}</strong>
            </div>
          </div>
          <div className="form-actions">
            <span className="form-hint"><span className="required">*</span> Required fields. Total updates automatically.</span>
            <div className="action-buttons">
              <button type="button" className="btn btn-secondary" onClick={resetForm} disabled={saving}>
                {editing ? 'Cancel edit' : 'Clear form'}
              </button>
              <button type="submit" className="btn btn-primary" disabled={saving}>
                {saving ? 'Saving...' : applyToAll ? 'Apply to all standards' : editing ? 'Save changes' : '+ Add fee structure'}
              </button>
            </div>
          </div>
        </form>
      </section>

      <section className="list-card">
        <div className="list-toolbar">
          <div>
            <h2>Existing Fee Structures</h2>
            <p>View, edit or remove fee schedules already created.</p>
          </div>
          <div className="filters">
            <input className="search-input" type="search" placeholder="Search standard, term or year..."
              value={searchTerm} onChange={(event) => setSearchTerm(event.target.value)} aria-label="Search fee structures" />
            <select className="status-select" value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)} aria-label="Filter by status">
              <option value="all">All statuses</option><option value="active">Active</option><option value="inactive">Inactive</option>
            </select>
          </div>
        </div>

        {loading ? <div className="loading-state">Loading fee structures...</div> :
          filteredStructures.length === 0 ? (
            <div className="empty-state">
              <div className="empty-icon">▱</div>
              <strong>{feeStructure.length === 0 ? 'No fee structures yet' : 'No matching fee structures'}</strong>
              <span>{feeStructure.length === 0 ? 'Add a fee structure using the form above.' : 'Try changing your search or status filter.'}</span>
            </div>
          ) : (
            <>
              <div className="table-wrap">
                <table>
                  <thead><tr><th>Standard</th><th>Term</th><th>Academic year</th><th>Tuition fee</th><th>Total fees</th><th>Status</th><th>Actions</th></tr></thead>
                  <tbody>
                    {filteredStructures.map((item) => (
                      <tr key={item.id}>
                        <td className="standard-name">Standard {item.standard}</td>
                        <td>{item.term}</td><td>{item.academic_year}</td>
                        <td>{money(item.tuition_fee)}</td><td className="total-cell">{money(item.total_fees)}</td>
                        <td><span className={`status-pill ${item.is_active ? 'active-pill' : 'inactive-pill'}`}>{item.is_active ? 'Active' : 'Inactive'}</span></td>
                        <td><div className="row-actions">
                          <button type="button" className="row-btn edit-btn" onClick={() => handleEdit(item)}>Edit</button>
                          <button type="button" className="row-btn delete-btn" onClick={() => handleDelete(item.id)} disabled={deletingId === item.id}>
                            {deletingId === item.id ? 'Deleting...' : 'Delete'}
                          </button>
                        </div></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="table-footer">
                <span>Showing {filteredStructures.length} of {feeStructure.length} fee structures</span>
                <span>Amounts in Malawi Kwacha (MK)</span>
              </div>
            </>
          )}
      </section>
    </div>
  );
};

export default FeeStructure;
