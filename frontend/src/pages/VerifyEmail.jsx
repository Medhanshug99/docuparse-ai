import { useEffect, useState, useRef } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { FileText, Loader2, CheckCircle2, XCircle } from 'lucide-react';
import api from '../services/api';

const VerifyEmail = () => {
  const [searchParams] = useSearchParams();
  const [status, setStatus] = useState('verifying');
  const [errorMsg, setErrorMsg] = useState('');
  const [email, setEmail] = useState('');
  const hasFetched = useRef(false);

  useEffect(() => {
    if (hasFetched.current) return;
    hasFetched.current = true;
    const verify = async () => {
      const token = searchParams.get('token');
      if (!token) {
        setStatus('error');
        setErrorMsg('No verification token was found in the link. Please use the link from your email.');
        return;
      }
      try {
        const res = await api.get(`/auth/verify-email?token=${token}`);
        setEmail(res.data?.data?.email || '');
        setStatus('success');
      } catch (err) {
        setStatus('error');
        setErrorMsg(err.response?.data?.error?.message || 'Verification failed. The link may be invalid or expired.');
      }
    };
    verify();
  }, [searchParams]);

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-8 relative overflow-hidden font-sans">
      <div className="absolute inset-0 bg-mesh-gradient opacity-20"></div>
      <div className="absolute inset-0 bg-grid-pattern opacity-30"></div>
      
      <div className="w-full max-w-md animate-fade-up relative z-10">
        {}
        <div className="flex items-center justify-center gap-3 mb-10">
          <div className="w-10 h-10 rounded-xl bg-brand-600 flex items-center justify-center shadow-lg shadow-brand-500/20">
            <FileText size={20} className="text-white" strokeWidth={2.5} />
          </div>
          <span className="font-display font-black text-2xl tracking-tight text-slate-900">DocuParse AI</span>
        </div>

        {}
        <div className="bg-white rounded-3xl shadow-[0_8px_30px_rgb(0,0,0,0.04)] border border-slate-100 p-10 text-center">
          
          {}
          {status === 'verifying' && (
            <div className="animate-fade-up">
              <div className="w-16 h-16 rounded-2xl bg-brand-50 flex items-center justify-center mx-auto mb-6">
                <Loader2 size={32} className="text-brand-600 animate-spin" />
              </div>
              <h2 className="font-display font-bold text-2xl text-slate-900 mb-2">Verifying your email</h2>
              <p className="text-slate-500">Just a moment, we're confirming your account…</p>
            </div>
          )}

          {/* Success state */}
          {status === 'success' && (
            <div className="animate-fade-up">
              <div className="w-16 h-16 rounded-2xl bg-green-50 border border-green-200 flex items-center justify-center mx-auto mb-6">
                <CheckCircle2 size={32} className="text-green-500" strokeWidth={2.5} />
              </div>
              <h2 className="font-display font-bold text-2xl text-slate-900 mb-3">Email verified!</h2>
              <p className="text-slate-500 mb-8 leading-relaxed">
                {email ? <>Your account for <strong className="text-slate-900 font-semibold">{email}</strong> is now active.</> : 'Your account is now active.'}
                {' '}You can sign in and start using DocuParse AI.
              </p>
              <Link
                to="/login"
                className="inline-flex w-full justify-center bg-slate-900 hover:bg-slate-800 text-white font-semibold py-3.5 px-6 rounded-xl shadow-lg shadow-slate-900/20 transition-all active:scale-[0.98]"
              >
                Continue to sign in
              </Link>
            </div>
          )}

          {/* Error state */}
          {status === 'error' && (
            <div className="animate-fade-up">
              <div className="w-16 h-16 rounded-2xl bg-red-50 border border-red-200 flex items-center justify-center mx-auto mb-6">
                <XCircle size={32} className="text-red-500" strokeWidth={2.5} />
              </div>
              <h2 className="font-display font-bold text-2xl text-slate-900 mb-3">Verification failed</h2>
              <p className="text-slate-500 mb-8 leading-relaxed">
                {errorMsg}
              </p>
              <div className="flex flex-col gap-3">
                <Link
                  to="/signup"
                  className="inline-flex w-full justify-center bg-slate-900 hover:bg-slate-800 text-white font-semibold py-3.5 px-6 rounded-xl shadow-lg shadow-slate-900/20 transition-all active:scale-[0.98]"
                >
                  Create a new account
                </Link>
                <Link to="/login" className="font-semibold text-brand-600 hover:text-brand-700 transition-colors mt-2">
                  Back to sign in
                </Link>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default VerifyEmail;
