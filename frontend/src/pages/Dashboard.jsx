import { useState, useRef } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { documentsApi, metricsApi } from '../services/api';
import {
  UploadCloud, File, AlertCircle, CheckCircle, Clock,
  XCircle, BarChart2, FileCheck, AlertTriangle, Loader2
} from 'lucide-react';
import { format } from 'date-fns';

const StatusBadge = ({ status }) => {
  const styles = {
    completed:    { icon: CheckCircle,  cls: 'bg-green-50 text-green-700 border-green-200', label: 'Completed' },
    needs_review: { icon: AlertCircle,  cls: 'bg-amber-50 text-amber-700 border-amber-200', label: 'Needs Review' },
    failed:       { icon: XCircle,      cls: 'bg-red-50 text-red-700 border-red-200',  label: 'Failed' },
    queued:       { icon: Clock,        cls: 'bg-slate-100 text-slate-700 border-slate-200',    label: 'Queued' },
    processing:   { icon: Loader2,      cls: 'bg-blue-50 text-blue-700 border-blue-200',    label: 'Processing' },
  };
  const s = styles[status] || styles.queued;
  const Icon = s.icon;
  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-bold uppercase tracking-wider border ${s.cls}`}>
      <Icon size={14} className={status === 'processing' ? 'animate-spin' : ''} /> {s.label}
    </span>
  );
};

const MetricCard = ({ icon: Icon, label, value }) => (
  <div className="relative overflow-hidden bg-white/60 backdrop-blur-xl border border-white/60 rounded-3xl shadow-lg shadow-brand-900/5 p-6 flex flex-col justify-between transition-all duration-500 hover:-translate-y-1 hover:shadow-2xl hover:shadow-brand-500/20 hover:bg-white/90 group cursor-default">
    <div className="absolute top-0 right-0 -mr-8 -mt-8 w-40 h-40 bg-gradient-to-bl from-brand-400/30 via-brand-200/10 to-transparent rounded-full blur-2xl opacity-50 group-hover:opacity-100 transition-opacity duration-700 pointer-events-none"></div>
    <div className="flex items-center gap-4 mb-4 relative z-10">
      <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-white to-brand-50/50 flex items-center justify-center shrink-0 border border-brand-100/80 shadow-sm group-hover:scale-110 group-hover:rotate-3 transition-all duration-500">
        <Icon size={22} className="text-brand-600 transition-colors group-hover:text-brand-700" />
      </div>
      <div className="text-[0.7rem] font-bold text-slate-500 uppercase tracking-widest group-hover:text-brand-700 transition-colors duration-300">{label}</div>
    </div>
    <div className="font-display font-black text-4xl text-slate-800 relative z-10 group-hover:text-brand-900 transition-colors duration-300">{value ?? '—'}</div>
  </div>
);

const Dashboard = () => {
  const [dragActive, setDragActive] = useState(false);
  const fileInputRef = useRef(null);
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const { data: documents, isLoading } = useQuery({
    queryKey: ['documents'],
    queryFn: async () => { const { data } = await documentsApi.list(); return data.data; },
    refetchInterval: (query) => {
      const data = query.state.data;
      const hasPending = data?.some(d => d.status === 'queued' || d.status === 'processing');
      return hasPending ? 3000 : false;
    }
  });

  const { data: metrics } = useQuery({
    queryKey: ['metrics'],
    queryFn: async () => { const { data } = await metricsApi.get(); return data; },
    refetchInterval: 10000,
  });

  const uploadMutation = useMutation({
    mutationFn: (file) => documentsApi.upload(file),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['documents'] });
      queryClient.invalidateQueries({ queryKey: ['metrics'] });
    },
    onSettled: () => {
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    },
  });

  const getUploadErrorMessage = (error) => {
    if (!error) return 'Upload failed. Please try again.';
    if (error.code === 'ECONNABORTED' || error.message?.toLowerCase().includes('timeout')) {
      return 'Analysis is taking longer than expected. Check the document list shortly; the job may still be running.';
    }
    return error.response?.data?.error?.message || 'Upload failed. Please try again.';
  };

  const handleDrag = (e) => {
    e.preventDefault(); e.stopPropagation();
    setDragActive(e.type === 'dragenter' || e.type === 'dragover');
  };

  const handleDrop = (e) => {
    e.preventDefault(); e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files?.[0]) uploadMutation.mutate(e.dataTransfer.files[0]);
  };

  const handleChange = (e) => {
    if (e.target.files?.[0]) uploadMutation.mutate(e.target.files[0]);
  };

  return (
    <div className="max-w-[1400px] mx-auto p-10 animate-fade-up">
      <div className="mb-10">
        <h1 className="font-display font-bold text-4xl text-slate-900 mb-2 tracking-tight">Dashboard</h1>
        <p className="text-slate-500 text-lg">Upload and manage your intelligent document extractions.</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-10">
        <MetricCard icon={BarChart2}   label="Total Documents"   value={metrics?.summary?.total} />
        <MetricCard icon={FileCheck}   label="Completed"         value={metrics?.summary?.completed} />
        <MetricCard icon={AlertTriangle} label="Needs Review"    value={metrics?.summary?.needs_review} />
        <MetricCard icon={XCircle}     label="Failed"            value={metrics?.summary?.failed} />
      </div>

      <div
        className={`relative w-full border-2 border-dashed rounded-[2.5rem] p-20 flex flex-col items-center justify-center text-center cursor-pointer transition-all duration-500 mb-12 group overflow-hidden
          ${dragActive ? 'border-brand-500 bg-brand-50/90 scale-[1.01] shadow-2xl shadow-brand-500/20' : 'border-slate-300/60 bg-white/40 backdrop-blur-md hover:border-brand-400 hover:bg-white/80 hover:shadow-xl'}
        `}
        onDragEnter={handleDrag} onDragLeave={handleDrag}
        onDragOver={handleDrag} onDrop={handleDrop}
        onClick={() => fileInputRef.current?.click()}
      >
        <div className="absolute inset-0 bg-gradient-to-b from-white/40 to-transparent pointer-events-none" />
        <div className="absolute -top-24 -left-24 w-64 h-64 bg-brand-300/20 rounded-full blur-3xl pointer-events-none group-hover:bg-brand-400/30 transition-colors duration-700"></div>
        <div className="absolute -bottom-24 -right-24 w-64 h-64 bg-purple-300/20 rounded-full blur-3xl pointer-events-none group-hover:bg-purple-400/30 transition-colors duration-700"></div>
        
        <input ref={fileInputRef} type="file" className="hidden" accept="application/pdf,image/png,image/jpeg" onChange={handleChange} />
        
        <div className={`relative z-10 w-24 h-24 rounded-full flex items-center justify-center mb-6 shadow-sm transition-all duration-500 ${dragActive ? 'bg-gradient-to-tr from-brand-500 to-brand-400 scale-110 text-white shadow-brand-500/30 animate-pulse' : 'bg-white group-hover:scale-110 group-hover:-translate-y-2 group-hover:shadow-xl'}`}>
          <UploadCloud size={40} className={`transition-colors duration-300 ${dragActive ? 'text-white' : 'text-slate-400 group-hover:text-brand-500'}`} strokeWidth={1.5} />
        </div>
        <h3 className="relative z-10 font-display font-bold text-3xl text-slate-900 mb-3 transition-colors group-hover:text-brand-700 tracking-tight">Drop your document here</h3>
        <p className="relative z-10 text-slate-500 font-medium mb-6 text-lg">or <span className="text-brand-600 font-semibold underline underline-offset-4 decoration-2 decoration-brand-200 hover:decoration-brand-500 transition-colors cursor-pointer">browse files</span></p>
        <div className="relative z-10 flex gap-4 text-[0.7rem] font-bold text-slate-400 uppercase tracking-[0.2em] bg-white/50 px-4 py-2 rounded-full border border-slate-200/50 backdrop-blur-sm shadow-inner">
          <span>PDF</span> &bull; <span>JPG</span> &bull; <span>PNG</span>
        </div>
        
        {uploadMutation.isPending && (
          <div className="absolute inset-0 bg-white/90 backdrop-blur-md rounded-3xl flex items-center justify-center z-10 transition-all">
            <div className="flex flex-col items-center gap-4 text-brand-600 font-bold text-lg bg-white px-10 py-8 rounded-2xl shadow-xl border border-brand-100 animate-fade-up">
              <Loader2 size={36} className="animate-spin text-brand-500" />
              <p className="tracking-wide">Uploading document...</p>
            </div>
          </div>
        )}
        {uploadMutation.isError && (
          <div className="absolute bottom-6 flex items-center gap-2 text-red-600 font-bold bg-red-50 px-5 py-3 rounded-xl border border-red-200 animate-fade-up shadow-sm max-w-[90%] text-sm">
            <XCircle size={20} className="shrink-0" /> {getUploadErrorMessage(uploadMutation.error)}
          </div>
        )}
      </div>

      <div className="bg-white/80 backdrop-blur-xl rounded-[2rem] border border-white/60 shadow-xl shadow-slate-200/40 overflow-hidden mb-10 relative">
        <div className="absolute inset-0 bg-gradient-to-b from-white/50 to-transparent pointer-events-none" />
        <div className="overflow-x-auto relative z-10">
          <table className="w-full text-left text-sm whitespace-nowrap">
            <thead className="bg-slate-50/80 backdrop-blur-sm border-b border-slate-200/80">
              <tr>
                <th className="px-6 py-4 font-bold text-slate-500 uppercase tracking-wider text-xs">File Name</th>
                <th className="px-6 py-4 font-bold text-slate-500 uppercase tracking-wider text-xs">Status</th>
                <th className="px-6 py-4 font-bold text-slate-500 uppercase tracking-wider text-xs">Flags</th>
                <th className="px-6 py-4 font-bold text-slate-500 uppercase tracking-wider text-xs">Uploaded</th>
                <th className="px-6 py-4 font-bold text-slate-500 uppercase tracking-wider text-xs text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoading ? (
                <tr>
                  <td colSpan="5" className="px-6 py-12 text-center">
                    <Loader2 className="animate-spin text-slate-400 mx-auto" size={28} />
                  </td>
                </tr>
              ) : documents?.length === 0 ? (
                <tr>
                  <td colSpan="5" className="px-6 py-16 text-center text-slate-500 font-medium text-base">
                    No documents yet. Drop one above to begin.
                  </td>
                </tr>
              ) : documents?.map(doc => {
                const flags = doc.flags ? JSON.parse(doc.flags) : [];
                return (
                  <tr key={doc.id} className="hover:bg-slate-50 transition-colors group">
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3 font-semibold text-slate-900">
                        <File size={20} className="text-brand-500" strokeWidth={2.5} />
                        {doc.filename}
                      </div>
                    </td>
                    <td className="px-6 py-4"><StatusBadge status={doc.status} /></td>
                    <td className="px-6 py-4">
                      {flags.length > 0 ? (
                        <div className="flex flex-wrap gap-2">
                          {flags.slice(0, 2).map(f => (
                            <span key={f} className="inline-flex px-2 py-0.5 rounded text-[0.65rem] font-bold uppercase tracking-wider bg-amber-50 text-amber-700 border border-amber-200">
                              {f.replace(/_/g, ' ')}
                            </span>
                          ))}
                          {flags.length > 2 && (
                            <span className="text-xs font-bold text-slate-400">+{flags.length - 2}</span>
                          )}
                        </div>
                      ) : <span className="text-slate-300 font-bold">—</span>}
                    </td>
                    <td className="px-6 py-4 text-slate-500 font-medium">
                      {format(new Date(doc.created_at), 'MMM d, yyyy HH:mm')}
                    </td>
                    <td className="px-6 py-4 text-right">
                      <button
                        onClick={() => navigate(`/documents/${doc.id}`)}
                        className="inline-flex items-center justify-center bg-white text-slate-700 border border-slate-300 font-semibold px-4 py-2 rounded-lg text-sm hover:bg-slate-50 hover:text-slate-900 transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-sm group-hover:border-slate-400"
                        disabled={doc.status === 'queued' || doc.status === 'processing'}
                      >
                        {doc.status === 'processing' ? 'Processing...' : 'Review Document'}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default Dashboard;
