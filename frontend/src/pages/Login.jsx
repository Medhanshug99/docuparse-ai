import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { FileText, AlertCircle, Eye, EyeOff, Loader2 } from 'lucide-react';

const Login = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await login(email, password);
      navigate('/');
    } catch (err) {
      setError(err.response?.data?.error?.message || 'Invalid email or password.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex w-full bg-slate-50 font-sans">
      { }
      <div className="hidden lg:flex w-[500px] shrink-0 bg-brand-900 flex-col justify-between p-12 relative overflow-hidden text-brand-50 shadow-2xl z-10">
        <div className="absolute inset-0 bg-mesh-gradient opacity-40 mix-blend-overlay"></div>
        <div className="absolute inset-0 bg-grid-pattern opacity-10"></div>

        <div className="relative z-10">
          <div className="flex items-center gap-3 mb-16">
            <div className="w-12 h-12 rounded-xl bg-white/10 flex items-center justify-center backdrop-blur-sm border border-white/20 shadow-xl">
              <FileText size={24} className="text-white" strokeWidth={2.5} />
            </div>
            <div>
              <div className="font-display font-black text-2xl tracking-tight text-white leading-none">DocuParse AI</div>
              <div className="text-xs font-semibold text-brand-200 tracking-wider uppercase mt-1">Enterprise Edition</div>
            </div>
          </div>

          <h1 className="font-display font-bold text-4xl leading-[1.1] mb-6 text-white">
            Transform unstructured documents into structured data.
          </h1>
          <p className="text-brand-200 text-lg leading-relaxed mb-12">
            Our AI-powered pipeline extracts structured totals and line items from receipts with token-level confidence scoring and human review.
          </p>

          <div className="flex flex-col gap-6">
            {[
              { n: 'LayoutLMv3', label: 'Fine-tuned on CORD receipt dataset' },
              { n: 'Async Queue', label: 'BullMQ + Redis background processing' },
              { n: 'JSON / XLSX', label: 'Validated structured export' },
            ].map(stat => (
              <div key={stat.n} className="flex items-center gap-4">
                <div className="w-24 font-display font-black text-2xl text-brand-400">{stat.n}</div>
                <div className="text-brand-100 font-medium text-sm leading-tight">{stat.label}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {}
      <div className="flex-1 flex items-center justify-center p-8 bg-slate-50 relative overflow-hidden">
        <div className="absolute inset-0 bg-dots-pattern opacity-60"></div>

        <div className="w-full max-w-md animate-fade-up relative z-10 bg-white p-10 rounded-3xl shadow-[0_8px_30px_rgb(0,0,0,0.04)] border border-slate-100">
          <div className="mb-8">
            <h2 className="font-display font-bold text-3xl text-slate-900 tracking-tight mb-2">
              Welcome back
            </h2>
            <p className="text-slate-500">
              Sign in to your DocuParse account
            </p>
          </div>

          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl mb-6 flex items-start gap-3 text-sm font-medium">
              <AlertCircle size={18} className="shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="flex flex-col gap-5">
            <div className="flex flex-col gap-1.5">
              <label className="text-sm font-semibold text-slate-700">Email address</label>
              <input
                id="login-email"
                type="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="you@company.com"
                required
                className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-brand-500 focus:ring-4 focus:ring-brand-500/10 transition-all outline-none text-slate-900 placeholder:text-slate-400"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between">
                <label className="text-sm font-semibold text-slate-700">Password</label>
                <a href="#" className="text-xs font-semibold text-brand-600 hover:text-brand-700">Forgot?</a>
              </div>
              <div className="relative">
                <input
                  id="login-password"
                  type={showPw ? 'text' : 'password'}
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  placeholder="••••••••"
                  required
                  className="w-full pl-4 pr-12 py-3 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-brand-500 focus:ring-4 focus:ring-brand-500/10 transition-all outline-none text-slate-900 placeholder:text-slate-400"
                />
                <button
                  type="button"
                  onClick={() => setShowPw(v => !v)}
                  className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors"
                >
                  {showPw ? <EyeOff size={20} /> : <Eye size={20} />}
                </button>
              </div>
            </div>

            <button
              id="login-submit"
              type="submit"
              disabled={loading}
              className="w-full mt-2 bg-slate-900 hover:bg-slate-800 text-white py-3.5 px-4 rounded-xl font-semibold shadow-lg shadow-slate-900/20 transition-all flex items-center justify-center gap-2 disabled:opacity-70 disabled:cursor-not-allowed active:scale-[0.98]"
            >
              {loading ? <Loader2 size={20} className="animate-spin" /> : null}
              {loading ? 'Signing in…' : 'Sign in to account'}
            </button>
          </form>

          <div className="mt-8 text-center text-sm text-slate-500 pt-8 border-t border-slate-100">
            Don't have an account?{' '}
            <Link to="/signup" className="font-semibold text-brand-600 hover:text-brand-700 transition-colors">
              Create one for free
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Login;
