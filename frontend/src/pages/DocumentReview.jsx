import { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { documentsApi } from '../services/api';
import {
  ArrowLeft, Save, AlertTriangle, CheckCircle,
  Download, RotateCcw, Info, FileText, Loader2
} from 'lucide-react';
import { format } from 'date-fns';
import * as XLSX from 'xlsx';

const ORDERED_FIELDS = [
  'subtotal', 'tax', 'discount', 'total_amount'
];

const FIELD_LABELS = {
  subtotal:         'Subtotal',
  tax:              'Tax',
  discount:         'Discount',
  total_amount:     'Total Amount',
  service_charge:   'Service Charge',
  cash_paid:        'Cash Paid',
  change_due:       'Change Due',
  credit_card_paid: 'Credit Card Paid',
};

const VSTATUS_STYLES = {
  passed:              { card: 'bg-white border-slate-200',        badge: null },
  low_confidence:      { card: 'bg-amber-50 border-amber-200',     badge: 'bg-amber-100 text-amber-800 border-amber-300' },
  missing:             { card: 'bg-red-50 border-red-200',         badge: 'bg-red-100 text-red-800 border-red-300' },
  invalid_format:      { card: 'bg-red-50 border-red-200',         badge: 'bg-red-100 text-red-800 border-red-300' },
  arithmetic_mismatch: { card: 'bg-orange-50 border-orange-200',   badge: 'bg-orange-100 text-orange-800 border-orange-300' },
};

const VSTATUS_LABELS = {
  low_confidence: 'Low Confidence',
  missing: 'Missing',
  invalid_format: 'Invalid Format',
  arithmetic_mismatch: 'Arithmetic Mismatch',
};

const ConfidenceBar = ({ value }) => {
  const pct = Math.round((value || 0) * 100);
  const colorClass = pct >= 80 ? 'bg-green-500' : pct >= 60 ? 'bg-amber-500' : 'bg-red-500';
  return (
    <div className="flex items-center gap-2 mt-2">
      <div className="flex-1 h-1 bg-slate-200 rounded-full overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-500 ${colorClass}`}
          style={{ width: `${pct}%` }}
        />
      </div>
      <span className="text-[0.65rem] font-bold text-slate-400 min-w-[28px] text-right">{pct}%</span>
    </div>
  );
};

const DocumentReview = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [edits, setEdits] = useState({});

  const { data: document, isLoading } = useQuery({
    queryKey: ['document', id],
    queryFn: async () => { const { data } = await documentsApi.getResult(id); return data.data; }
  });

  const saveMutation = useMutation({
    mutationFn: ({ updates }) => documentsApi.updateFields(id, updates),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['document', id] });
      queryClient.invalidateQueries({ queryKey: ['documents'] });
      queryClient.invalidateQueries({ queryKey: ['metrics'] });
      navigate('/');
    }
  });

  if (isLoading) return (
    <div className="flex items-center justify-center min-h-[60vh]">
      <div className="flex flex-col items-center gap-4 text-slate-500">
        <Loader2 size={36} className="animate-spin text-brand-500" />
        <p className="font-semibold">Loading document…</p>
      </div>
    </div>
  );

  if (!document) return (
    <div className="p-10">
      <p className="text-slate-600">Document not found.</p>
    </div>
  );

  const fields = document.fields || {};
  const flags = document.flags ? JSON.parse(document.flags) : [];
  const allKeys = [...new Set([...ORDERED_FIELDS, ...Object.keys(fields)])];

  const handleChange = (key, value) => setEdits(prev => ({ ...prev, [key]: value }));
  const resetField = (key) => setEdits(prev => { const n = { ...prev }; delete n[key]; return n; });

  const handleSave = () => {
    const updates = Object.keys(edits).map(key => ({ field_name: key, new_value: edits[key] }));
    saveMutation.mutate({ updates });
  };

  const handleExportJSON = () => {
    const output = {
      document_id: document.id,
      filename: document.filename,
      exported_at: new Date().toISOString(),
      fields: Object.keys(fields).reduce((acc, key) => {
        acc[key] = edits[key] !== undefined ? edits[key] : fields[key]?.value;
        return acc;
      }, {})
    };
    const blob = new Blob([JSON.stringify(output, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = window.document.createElement('a');
    a.href = url; a.download = `extracted_${id}.json`; a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportXLS = () => {
    const dataToExport = {
      document_id: document.id,
      filename: document.filename,
      exported_at: new Date().toISOString(),
      ...Object.keys(fields).reduce((acc, key) => {
        acc[key] = edits[key] !== undefined ? edits[key] : fields[key]?.value;
        return acc;
      }, {})
    };

    const worksheet = XLSX.utils.json_to_sheet([dataToExport]);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Document Data");
    XLSX.writeFile(workbook, `extracted_${id}.xlsx`);
  };

  const hasEdits = Object.keys(edits).length > 0;

  return (
    <div className="max-w-[1400px] mx-auto p-8 animate-fade-up">
      {}
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-4">
          <button
            onClick={() => navigate('/')}
            className="w-9 h-9 flex items-center justify-center rounded-lg bg-white border border-slate-200 hover:bg-slate-50 hover:border-slate-300 shadow-sm transition-all"
          >
            <ArrowLeft size={18} className="text-slate-600" />
          </button>
          <div>
            <h1 className="font-display font-bold text-2xl text-slate-900 tracking-tight leading-tight">
              {document.filename}
            </h1>
            <p className="text-sm text-slate-500 font-medium mt-0.5">
              Uploaded {format(new Date(document.created_at), 'MMM d, yyyy HH:mm')}
            </p>
          </div>
          {document.status === 'needs_review' && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider bg-amber-50 text-amber-700 border border-amber-200">
              <AlertTriangle size={13} /> Review Required
            </span>
          )}
          {document.status === 'completed' && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider bg-green-50 text-green-700 border border-green-200">
              <CheckCircle size={13} /> Approved
            </span>
          )}
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={handleExportXLS}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white text-slate-700 border border-slate-300 font-semibold text-sm hover:bg-slate-50 hover:border-slate-400 shadow-sm transition-all"
          >
            <Download size={16} /> Download XLS
          </button>
          <button
            onClick={handleExportJSON}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white text-slate-700 border border-slate-300 font-semibold text-sm hover:bg-slate-50 hover:border-slate-400 shadow-sm transition-all"
          >
            <Download size={16} /> Download JSON
          </button>
          <button
            onClick={handleSave}
            disabled={saveMutation.isPending}
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-slate-900 text-white font-semibold text-sm hover:bg-slate-800 shadow-lg shadow-slate-900/20 transition-all disabled:opacity-60 disabled:cursor-not-allowed active:scale-[0.98]"
          >
            {saveMutation.isPending ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
            {saveMutation.isPending ? 'Saving…' : 'Save & Approve'}
          </button>
        </div>
      </div>

      {}
      {flags.length > 0 && (
        <div className="flex items-start gap-3 bg-amber-50 border border-amber-200 rounded-xl p-4 mb-6">
          <Info size={18} className="text-amber-600 shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-bold text-amber-800 mb-1">Validation issues detected</p>
            <p className="text-sm text-amber-700 font-medium">Some fields need manual review to ensure accuracy.</p>
          </div>
        </div>
      )}

      {}
      <div className="flex gap-6" style={{ height: 'calc(100vh - 280px)' }}>
        {}
        <div className="flex-1 bg-slate-100 rounded-2xl border border-slate-200 flex items-center justify-center overflow-hidden shadow-sm">
          <div className="text-center text-slate-400">
            <div className="w-20 h-20 rounded-2xl bg-slate-200 flex items-center justify-center mx-auto mb-4">
              <FileText size={40} className="text-slate-400" strokeWidth={1.5} />
            </div>
            <p className="font-semibold text-slate-600">{document.filename}</p>
            <p className="text-sm text-slate-400 mt-1">Document preview</p>
          </div>
        </div>

        {}
        <div className="w-[420px] bg-white rounded-2xl border border-slate-200 shadow-sm flex flex-col overflow-hidden">
          <div className="px-6 py-5 border-b border-slate-100">
            <h3 className="font-display font-bold text-lg text-slate-900">Extracted Fields</h3>
            <p className="text-xs font-medium text-slate-500 mt-1">
              {hasEdits ? `${Object.keys(edits).length} unsaved change(s)` : 'Review and correct any highlighted fields'}
            </p>
          </div>

          <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-3">
            {allKeys.map(key => {
              const field = fields[key] || { value: '', confidence: 0, validation_status: 'missing' };
              const currentValue = edits[key] !== undefined ? edits[key] : (field.value ?? '');
              const vstatus = field.validation_status || 'passed';
              const vstyle = VSTATUS_STYLES[vstatus] || VSTATUS_STYLES.passed;
              const isEdited = edits[key] !== undefined;

              return (
                <div key={key} className={`border rounded-xl p-4 transition-all duration-300 hover:shadow-md hover:-translate-y-0.5 ${vstyle.card} ${isEdited ? 'ring-2 ring-brand-400 ring-offset-1 shadow-sm' : ''}`}>
                  <div className="flex items-center justify-between mb-2">
                    <label className="text-xs font-bold text-slate-600 uppercase tracking-wider group-hover:text-slate-800 transition-colors">
                      {FIELD_LABELS[key] || key.replace(/_/g, ' ')}
                    </label>
                    <div className="flex items-center gap-2">
                      {vstyle.badge && VSTATUS_LABELS[vstatus] && (
                        <span className={`text-[0.65rem] px-2 py-0.5 rounded font-bold border ${vstyle.badge} shadow-sm`}>
                          {VSTATUS_LABELS[vstatus]}
                        </span>
                      )}
                      {isEdited && (
                        <button
                          onClick={() => resetField(key)}
                          title="Reset to original"
                          className="text-slate-400 hover:text-slate-700 transition-colors p-1 bg-white hover:bg-slate-100 rounded-md shadow-sm border border-slate-200"
                        >
                          <RotateCcw size={12} />
                        </button>
                      )}
                    </div>
                  </div>
                  <input
                    type="text"
                    value={currentValue}
                    onChange={e => handleChange(key, e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-200 bg-white/80 backdrop-blur-sm text-sm font-semibold text-slate-900 focus:outline-none focus:border-brand-500 focus:ring-4 focus:ring-brand-500/20 transition-all placeholder:text-slate-300 shadow-inner"
                    placeholder="—"
                  />
                  <ConfidenceBar value={field.confidence} />
                  {field.source && (
                    <p className="text-[0.65rem] text-slate-400 text-right mt-2 font-medium uppercase tracking-wider">source: {field.source}</p>
                  )}
                </div>
              );
            })}

            {Array.isArray(document.line_items) && document.line_items.length > 0 && (
              <div className="border rounded-xl p-4 bg-white border-slate-200">
                <h4 className="text-xs font-bold text-slate-600 uppercase tracking-wider mb-3">Line Items</h4>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 text-slate-500 uppercase">
                      <tr>
                        <th className="py-2 pr-2 font-bold">Description</th>
                        <th className="py-2 px-2 font-bold text-right">Qty</th>
                        <th className="py-2 pl-2 font-bold text-right">Price</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-slate-800">
                      {document.line_items.map((item, idx) => (
                        <tr key={item.id || idx}>
                          <td className="py-2 pr-2 font-medium">{item.description || '—'}</td>
                          <td className="py-2 px-2 text-right">{item.quantity ?? '—'}</td>
                          <td className="py-2 pl-2 text-right font-semibold">{item.line_total ?? item.unit_price ?? '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>

          {hasEdits && (
            <div className="px-4 pb-4">
              <div className="bg-brand-50 border border-brand-200 rounded-xl p-3 text-xs text-brand-800 font-semibold flex items-center gap-2">
                <Info size={14} className="text-brand-600 shrink-0" />
                You have unsaved changes. Click <strong>Save & Approve</strong> to commit them.
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default DocumentReview;
