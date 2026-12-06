import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { FileText, AlertCircle, Eye, EyeOff, Loader2, Check } from 'lucide-react';

const Signup = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const { register } = useAuth();

  const pwStrength = (() => {
    if (password.length === 0) return 0;
    let s = 0;
    if (password.length >= 8) s++;
    if (/[A-Z]/.test(password)) s++;
    if (/[0-9]/.test(password)) s++;
    if (/[^A-Za-z0-9]/.test(password)) s++;
    return s;
  })();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (password !== confirmPw) { setError('Passwords do not match.'); return; }
    if (password.length < 6) { setError('Password must be at least 6 characters.'); return; }
    setLoading(true);
    try {
      const data = await register(email, password);
      if (data.success) {
        setResult({ email, previewUrl: data.data?.previewUrl });
      }
    } catch (err) {
      setError(err.response?.data?.error?.message || 'Registration failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  
  if (result) {
    return (
      <div className="min-h-screen flex w-full bg-slate-50 font-sans">
        <LeftPanel />
        <div className="flex-1 flex items-center justify-center p-8 relative overflow-hidden">
          <div className="absolute inset-0 bg-dots-pattern opacity-60"></div>
          <div className="w-full max-w-md animate-fade-up relative z-10 bg-white p-10 rounded-3xl shadow-[0_8px_30px_rgb(0,0,0,0.04)] border border-slate-100 text-center">
            
            <div className="w-16 h-16 rounded-2xl bg-green-50 border border-green-200 flex items-center justify-center mx-auto mb-6 shadow-sm">
              <Check size={32} className="text-green-500" strokeWidth={3} />
            </div>
            
            <h2 className="font-display font-bold text-3xl text-slate-900 tracking-tight mb-3">
              Check your inbox
            </h2>
            <p className="text-slate-500 leading-relaxed mb-8">
              We sent a verification link to <strong className="text-slate-900 font-semibold">{result.email}</strong>. Click the link to activate your account.
            </p>

            {result.previewUrl && (
              <div className="bg-amber-50 border border-amber-200 rounded-xl p-5 mb-8 text-left relative overflow-hidden">
                <div className="absolute top-0 right-0 w-16 h-16 bg-amber-100/50 rounded-bl-[100px] -mr-4 -mt-4"></div>
                <p className="text-xs font-bold text-amber-700 mb-3 uppercase tracking-wider">
                  Dev Mode — Email Preview
                </p>
                <a
                  href={result.previewUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-2 bg-amber-500 hover:bg-amber-600 text-white font-semibold py-2 px-4 rounded-lg shadow-sm transition-colors text-sm"
                >
                  View email in browser
                </a>
              </div>
            )}

            <Link to="/login" className="font-semibold text-brand-600 hover:text-brand-700 transition-colors">
              &larr; Back to sign in
            </Link>
          </div>
        </div>
      </div>
    );
  }

  
  return (
    <div className="min-h-screen flex w-full bg-slate-50 font-sans">
      <LeftPanel />

      <div className="flex-1 flex items-center justify-center p-8 relative overflow-hidden">
        <div className="absolute inset-0 bg-dots-pattern opacity-60"></div>
        
        <div className="w-full max-w-md animate-fade-up relative z-10 bg-white p-10 rounded-3xl shadow-[0_8px_30px_rgb(0,0,0,0.04)] border border-slate-100">
          <div className="mb-8">
            <h2 className="font-display font-bold text-3xl text-slate-900 tracking-tight mb-2">
              Create your account
            </h2>
            <p className="text-slate-500">
              Start extracting data from documents in minutes.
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
                id="signup-email"
                type="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="you@company.com"
                required
                className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-brand-500 focus:ring-4 focus:ring-brand-500/10 transition-all outline-none text-slate-900 placeholder:text-slate-400"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-sm font-semibold text-slate-700">Password</label>
              <div className="relative">
                <input
                  id="signup-password"
                  type={showPw ? 'text' : 'password'}
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  placeholder="Min. 6 characters"
                  required
                  className="w-full pl-4 pr-12 py-3 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-brand-500 focus:ring-4 focus:ring-brand-500/10 transition-all outline-none text-slate-900 placeholder:text-slate-400"
                />
                <button type="button" onClick={() => setShowPw(v => !v)} className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors">
                  {showPw ? <EyeOff size={20} /> : <Eye size={20} />}
                </button>
              </div>
              
              {password.length > 0 && (
                <div className="mt-2">
                  <div className="flex gap-1.5 mb-1.5">
                    {[1,2,3,4].map(i => (
                      <div 
                        key={i} 
                        className={`flex-1 h-1 rounded-full transition-colors ${
                          i <= pwStrength ? strengthColorClass(pwStrength) : 'bg-slate-200'
                        }`}
                      />
                    ))}
                  </div>
                  <span className={`text-xs font-semibold ${strengthTextColorClass(pwStrength)}`}>
                    {['', 'Weak', 'Fair', 'Good', 'Strong'][pwStrength]} password
                  </span>
                </div>
              )}
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-sm font-semibold text-slate-700">Confirm password</label>
              <div className="relative">
                <input
                  id="signup-confirm-password"
                  type={showConfirm ? 'text' : 'password'}
                  value={confirmPw}
                  onChange={e => setConfirmPw(e.target.value)}
                  placeholder="Re-enter password"
                  required
                  className={`w-full pl-4 pr-12 py-3 rounded-xl border bg-slate-50 focus:bg-white focus:ring-4 transition-all outline-none text-slate-900 placeholder:text-slate-400 ${
                    confirmPw && confirmPw !== password 
                      ? 'border-red-400 focus:border-red-500 focus:ring-red-500/10' 
                      : 'border-slate-200 focus:border-brand-500 focus:ring-brand-500/10'
                  }`}
                />
                <button type="button" onClick={() => setShowConfirm(v => !v)} className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors">
                  {showConfirm ? <EyeOff size={20} /> : <Eye size={20} />}
                </button>
              </div>
            </div>

            <button
              id="signup-submit"
              type="submit"
              disabled={loading}
              className="w-full mt-2 bg-slate-900 hover:bg-slate-800 text-white py-3.5 px-4 rounded-xl font-semibold shadow-lg shadow-slate-900/20 transition-all flex items-center justify-center gap-2 disabled:opacity-70 disabled:cursor-not-allowed active:scale-[0.98]"
            >
              {loading ? <Loader2 size={20} className="animate-spin" /> : null}
              {loading ? 'Creating account…' : 'Create account'}
            </button>
          </form>

          <div className="mt-8 text-center text-sm text-slate-500 pt-8 border-t border-slate-100">
            Already have an account?{' '}
            <Link to="/login" className="font-semibold text-brand-600 hover:text-brand-700 transition-colors">
              Sign in
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};

function strengthColorClass(s) {
  return ['', 'bg-red-500', 'bg-orange-500', 'bg-amber-500', 'bg-green-500'][s] || 'bg-slate-200';
}
function strengthTextColorClass(s) {
  return ['', 'text-red-600', 'text-orange-600', 'text-amber-600', 'text-green-600'][s] || 'text-slate-500';
}

const LeftPanel = () => (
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
        Extract data from any document — instantly.
      </h1>
      <p className="text-brand-200 text-lg leading-relaxed mb-12">
        Our AI-powered pipeline extracts receipt totals, taxes, and line items with per-field confidence scoring and human-in-the-loop review.
      </p>

      <div className="flex flex-col gap-6">
        {[
          { n: 'LayoutLMv3', label: 'Fine-tuned on CORD receipts' },
          { n: 'EasyOCR',    label: 'Word & bounding-box detection' },
          { n: 'JSON / XLSX', label: 'Structured data export' },
        ].map(stat => (
          <div key={stat.n} className="flex items-center gap-4">
            <div className="w-24 font-display font-black text-2xl text-brand-400">{stat.n}</div>
            <div className="text-brand-100 font-medium text-sm leading-tight">{stat.label}</div>
          </div>
        ))}
      </div>
    </div>
  </div>
);

export default Signup;
