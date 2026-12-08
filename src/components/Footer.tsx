import { Settings } from '../types';

interface FooterProps {
  settings: Settings;
  onPortalGuruClick: () => void;
}

export default function Footer({ settings, onPortalGuruClick }: FooterProps) {
  const currentYear = new Date().getFullYear();
  
  return (
    <footer className="bg-slate-900 text-slate-400 py-6 border-t border-slate-800 transition-all duration-300">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col md:flex-row items-center justify-between gap-4 text-xs font-medium">
        {/* Left copyright and academic year */}
        <div className="text-center md:text-left">
          <span>
            © {currentYear} <strong className="text-slate-300 font-semibold">{settings.schoolName || 'SMK Muhammadiyah Kalibawang'}</strong>, {settings.academicYear || 'TP 2025/2026'}.
          </span>
        </div>

        {/* Right tags & links */}
        <div className="flex items-center space-x-4">
          <button 
            onClick={onPortalGuruClick}
            className="hover:text-emerald-400 transition cursor-pointer"
          >
            Portal Guru
          </button>
          <span className="text-slate-700">|</span>
          <div className="flex items-center space-x-1.5 text-emerald-400">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.5)]" />
            <span className="font-semibold tracking-wide uppercase">UNGGUL & ISLAMI</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
