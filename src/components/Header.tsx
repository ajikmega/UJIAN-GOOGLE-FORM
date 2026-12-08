import { Settings as SettingsType } from '../types';
import { Shield } from 'lucide-react';
import SchoolLogo from './SchoolLogo';

interface HeaderProps {
  settings: SettingsType;
  onAdminClick: () => void;
  isAdminMode: boolean;
  onLogoClick: () => void;
}

export default function Header({ settings, onAdminClick, isAdminMode, onLogoClick }: HeaderProps) {
  return (
    <header className="bg-white border-b border-gray-100 shadow-sm transition-all duration-300 animate-fade-in">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 min-h-[68px] sm:h-20 py-2.5 sm:py-0 flex items-center justify-between gap-2.5">
        {/* Left Section: Logo & Titles */}
        <div 
          onClick={onLogoClick} 
          className="flex items-center space-x-2.5 sm:space-x-4 cursor-pointer hover:opacity-90 transition group select-none min-w-0 flex-1"
        >
          <div className="w-10 h-10 sm:w-[52px] sm:h-[52px] flex items-center justify-center flex-shrink-0 transition-transform duration-300 group-hover:scale-105">
            <SchoolLogo size="100%" logoUrl={settings.logoUrl} />
          </div>
          <div className="min-w-0 flex-1">
            <h1 className="text-base sm:text-2xl font-bold tracking-tight text-gray-900 font-sans leading-none flex items-center gap-1 sm:gap-1.5 truncate">
              {(() => {
                const title = (settings.examNameShort || 'CBT ASAT').trim();
                const parts = title.split(' ');
                if (parts.length > 1) {
                  const mainPart = parts.slice(0, -1).join(' ');
                  const lastPart = parts[parts.length - 1];
                  return (
                    <>
                      <span className="truncate">{mainPart}</span>
                      <span className="text-emerald-700 font-black flex-shrink-0">{lastPart}</span>
                    </>
                  );
                }
                return <span className="text-emerald-700 font-black truncate">{title}</span>;
              })()}
            </h1>
            <p className="text-[10px] sm:text-[11px] font-bold text-gray-500 mt-1 uppercase tracking-wider truncate">
              {settings.schoolName || 'SMK MUHAMMADIYAH KALIBAWANG'}
            </p>
          </div>
        </div>

        {/* Right Section: Status & Admin Panel Button */}
        <div className="flex items-center space-x-1.5 sm:space-x-3 flex-shrink-0">
          {/* Status Badge */}
          <div className={`flex items-center space-x-1.5 px-2 sm:px-3 py-1.5 rounded-full text-[11px] sm:text-xs font-medium border transition-colors ${
            settings.isSystemOnline 
              ? 'bg-emerald-50 border-emerald-200 text-emerald-700' 
              : 'bg-rose-50 border-rose-200 text-rose-700'
          }`}>
            <span className={`w-2 h-2 rounded-full flex-shrink-0 ${settings.isSystemOnline ? 'bg-emerald-500 animate-pulse' : 'bg-rose-500'}`} />
            <span className="hidden sm:inline">{settings.isSystemOnline ? 'System Online' : 'System Offline'}</span>
            <span className="sm:hidden">{settings.isSystemOnline ? 'Online' : 'Offline'}</span>
          </div>

          {/* Admin Panel Selector */}
          <button
            id="admin-panel-btn"
            onClick={onAdminClick}
            className={`flex items-center space-x-1.5 sm:space-x-2 px-2.5 sm:px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-all shadow-sm cursor-pointer ${
              isAdminMode 
                ? 'bg-gray-800 hover:bg-gray-900 text-white' 
                : 'bg-gray-100 hover:bg-gray-200 text-gray-700 border border-gray-200'
            }`}
          >
            <Shield className="w-4 h-4 flex-shrink-0" />
            <span className="hidden sm:inline">{isAdminMode ? 'Portal Siswa' : 'Admin Panel'}</span>
            <span className="sm:hidden">{isAdminMode ? 'Siswa' : 'Admin'}</span>
          </button>
        </div>
      </div>
    </header>
  );
}
