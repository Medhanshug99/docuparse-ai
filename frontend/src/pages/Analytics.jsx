import { useQuery } from '@tanstack/react-query';
import { metricsApi } from '../services/api';
import { 
  Activity, ShieldCheck, AlertCircle, 
  XCircle, Zap, Loader2, Database 
} from 'lucide-react';
import { format } from 'date-fns';

const StatCard = ({ title, value, icon: Icon, colorClass, gradient }) => (
  <div className={`relative overflow-hidden rounded-3xl p-6 border bg-white/60 backdrop-blur-xl shadow-lg transition-all hover:scale-[1.02] group ${colorClass}`}>
    <div className={`absolute top-0 right-0 -mr-6 -mt-6 w-32 h-32 rounded-full blur-2xl opacity-40 pointer-events-none transition-opacity group-hover:opacity-60 ${gradient}`}></div>
    <div className="flex items-center justify-between mb-4 relative z-10">
      <div className="text-sm font-bold text-slate-500 uppercase tracking-widest">{title}</div>
      <div className={`w-10 h-10 rounded-xl flex items-center justify-center bg-white shadow-sm border ${colorClass.split(' ')[0]}`}>
        <Icon size={18} />
      </div>
    </div>
    <div className="font-display font-black text-4xl text-slate-800 relative z-10">{value}</div>
  </div>
);

const Analytics = () => {
  const { data: metrics, isLoading, isError } = useQuery({
    queryKey: ['metrics'],
    queryFn: async () => { const { data } = await metricsApi.get(); return data; },
    refetchInterval: 10000,
  });

  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-4">
        <Loader2 size={40} className="animate-spin text-brand-500" />
        <p className="text-slate-500 font-semibold tracking-wide animate-pulse">Loading Analytics...</p>
      </div>
    );
  }

  if (isError) {
    return (
      <div className="p-10 flex flex-col items-center justify-center min-h-[60vh] text-center">
        <XCircle size={48} className="text-red-400 mb-4" />
        <h2 className="text-2xl font-bold text-slate-800 mb-2">Failed to load metrics</h2>
        <p className="text-slate-500">Please try refreshing the page.</p>
      </div>
    );
  }

  const { summary, avg_field_confidence, recent_jobs } = metrics;
  const avgConfidencePct = Math.round((parseFloat(avg_field_confidence) || 0) * 100);

  return (
    <div className="max-w-[1400px] mx-auto p-10 animate-fade-up">
      <div className="mb-10">
        <h1 className="font-display font-bold text-4xl text-slate-900 mb-2 tracking-tight flex items-center gap-3">
          <Activity size={36} className="text-brand-500" /> System Analytics
        </h1>
        <p className="text-slate-500 text-lg">Detailed overview of your document extraction performance.</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4 mb-8">
        <div className="xl:col-span-2">
          <StatCard 
            title="Total Processed" 
            value={summary?.total || 0} 
            icon={Database} 
            colorClass="border-slate-200 text-slate-600" 
            gradient="bg-slate-200"
          />
        </div>
        <StatCard title="Completed" value={summary?.completed || 0} icon={ShieldCheck} colorClass="border-green-200 text-green-600" gradient="bg-green-300" />
        <StatCard title="Needs Review" value={summary?.needs_review || 0} icon={AlertCircle} colorClass="border-amber-200 text-amber-600" gradient="bg-amber-300" />
        <StatCard title="Processing" value={summary?.processing || 0} icon={Loader2} colorClass="border-blue-200 text-blue-600" gradient="bg-blue-300" />
        <StatCard title="Failed" value={summary?.failed || 0} icon={XCircle} colorClass="border-red-200 text-red-600" gradient="bg-red-300" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {}
        <div className="bg-white/80 backdrop-blur-xl rounded-[2rem] border border-white/60 shadow-xl shadow-slate-200/40 p-8 flex flex-col justify-center items-center relative overflow-hidden group">
          <div className="absolute inset-0 bg-gradient-to-br from-brand-50/50 to-transparent pointer-events-none"></div>
          <div className="absolute -bottom-10 -right-10 w-48 h-48 bg-brand-200/30 rounded-full blur-3xl pointer-events-none group-hover:bg-brand-300/40 transition-colors"></div>
          
          <div className="w-16 h-16 rounded-2xl bg-brand-50 flex items-center justify-center mb-6 shadow-sm border border-brand-100 relative z-10">
            <Zap size={28} className="text-brand-600" />
          </div>
          <h3 className="font-bold text-slate-500 uppercase tracking-widest text-sm mb-2 relative z-10">Avg AI Confidence</h3>
          <div className="font-display font-black text-6xl text-slate-800 mb-6 relative z-10">{avgConfidencePct}%</div>
          
          <div className="w-full h-3 bg-slate-100 rounded-full overflow-hidden relative z-10 shadow-inner">
            <div 
              className={`h-full rounded-full transition-all duration-1000 ease-out ${
                avgConfidencePct > 80 ? 'bg-gradient-to-r from-green-400 to-green-500' : 
                avgConfidencePct > 50 ? 'bg-gradient-to-r from-amber-400 to-amber-500' : 
                'bg-gradient-to-r from-red-400 to-red-500'
              }`}
              style={{ width: `${avgConfidencePct}%` }}
            />
          </div>
        </div>

        {}
        <div className="lg:col-span-2 bg-white/80 backdrop-blur-xl rounded-[2rem] border border-white/60 shadow-xl shadow-slate-200/40 overflow-hidden relative">
          <div className="absolute inset-0 bg-gradient-to-b from-white/50 to-transparent pointer-events-none"></div>
          <div className="px-8 py-6 border-b border-slate-200/50 flex items-center justify-between relative z-10">
            <h3 className="font-display font-bold text-xl text-slate-900 tracking-tight">Recent Extraction Jobs</h3>
            <span className="px-3 py-1 bg-slate-100 text-slate-600 text-xs font-bold uppercase tracking-wider rounded-lg">Last 10</span>
          </div>
          <div className="overflow-x-auto relative z-10">
            <table className="w-full text-left text-sm whitespace-nowrap">
              <thead className="bg-slate-50/50">
                <tr>
                  <th className="px-8 py-4 font-bold text-slate-400 uppercase tracking-wider text-xs">Job ID</th>
                  <th className="px-8 py-4 font-bold text-slate-400 uppercase tracking-wider text-xs">Status</th>
                  <th className="px-8 py-4 font-bold text-slate-400 uppercase tracking-wider text-xs">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100/60">
                {recent_jobs?.length === 0 ? (
                  <tr>
                    <td colSpan="3" className="px-8 py-12 text-center text-slate-400 font-medium">No recent jobs found.</td>
                  </tr>
                ) : recent_jobs?.map(job => (
                  <tr key={job.id} className="hover:bg-white/60 transition-colors">
                    <td className="px-8 py-4 font-mono text-xs text-slate-500">{job.id.split('-')[0]}...</td>
                    <td className="px-8 py-4">
                      <span className={`inline-flex px-2.5 py-1 rounded-md text-[0.65rem] font-bold uppercase tracking-wider border
                        ${job.status === 'completed' ? 'bg-green-50 text-green-700 border-green-200' : 
                          job.status === 'failed' ? 'bg-red-50 text-red-700 border-red-200' : 
                          job.status === 'processing' ? 'bg-blue-50 text-blue-700 border-blue-200' :
                          'bg-slate-100 text-slate-700 border-slate-200'}
                      `}>
                        {job.status}
                      </span>
                    </td>
                    <td className="px-8 py-4 text-slate-500 font-medium">
                      {job.finished_at ? format(new Date(job.finished_at), 'HH:mm:ss, MMM d') : 'Pending'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Analytics;
