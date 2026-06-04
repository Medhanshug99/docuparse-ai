import { Outlet, Link, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { FileText, LogOut, BarChart2 } from 'lucide-react';
import logoUrl from '../assets/logo.png';

const NavLink = ({ to, icon: Icon, label, exact }) => {
  const { pathname } = useLocation();
  const active = exact ? pathname === to : pathname.startsWith(to);
  return (
    <Link 
      to={to} 
      className={`flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm font-semibold transition-all mb-1 ${
        active 
          ? 'bg-brand-50 text-brand-700 shadow-sm border border-brand-100' 
          : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 border border-transparent'
      }`}
    >
      <Icon size={18} className={active ? 'text-brand-600' : 'text-slate-400'} /> {label}
    </Link>
  );
};

const Layout = () => {
  const { user, logout } = useAuth();

  return (
    <div className="flex h-screen bg-slate-50 font-sans">
      <aside className="w-64 bg-white border-r border-slate-200 flex flex-col z-20 shadow-sm relative">
        
        {}
        <div className="flex items-center gap-3 p-6 border-b border-slate-100">
          <div className="w-10 h-10 rounded-xl bg-white flex items-center justify-center shadow-sm overflow-hidden shrink-0">
            <img src={logoUrl} alt="DocuParse AI Logo" className="w-full h-full object-cover" />
          </div>
          <div>
            <div className="font-display font-black text-lg tracking-tight text-slate-900 leading-tight">DocuParse AI</div>
            <div className="text-[0.65rem] font-bold text-slate-500 tracking-wider uppercase">Workspace</div>
          </div>
        </div>

        {}
        <nav className="flex-1 p-4 overflow-y-auto">
          <div className="text-xs font-bold text-slate-400 uppercase tracking-wider px-4 mb-3 mt-2">Main Menu</div>
          <NavLink to="/" exact icon={FileText} label="Documents" />
          <NavLink to="/metrics" icon={BarChart2} label="Analytics" />
        </nav>

        {}
        <div className="p-4 border-t border-slate-100 bg-slate-50/50">
          <div className="flex items-center gap-3 p-3 bg-white rounded-xl border border-slate-200 mb-3 shadow-sm">
            <div className="w-10 h-10 rounded-lg bg-brand-100 text-brand-700 font-display font-bold text-lg flex items-center justify-center">
              {user?.email?.[0]?.toUpperCase()}
            </div>
            <div className="overflow-hidden flex-1">
              <div className="text-sm font-bold text-slate-900 truncate">{user?.email}</div>
              <div className="text-xs font-semibold text-slate-500 uppercase tracking-wide">{user?.role || 'User'}</div>
            </div>
          </div>
          <button 
            onClick={logout} 
            className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-sm font-semibold text-slate-600 hover:text-red-600 hover:bg-red-50 border border-transparent hover:border-red-100 transition-all"
          >
            <LogOut size={16} /> Sign Out
          </button>
        </div>
      </aside>

      <main className="flex-1 overflow-y-auto relative bg-slate-50">
        <div className="absolute inset-0 bg-dots-pattern opacity-40 pointer-events-none"></div>
        <div className="relative z-10 min-h-full">
          <Outlet />
        </div>
      </main>
    </div>
  );
};

export default Layout;
