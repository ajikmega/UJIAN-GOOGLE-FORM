import React, { useState, useEffect } from 'react';
import { GraduationCap } from 'lucide-react';

interface SchoolLogoProps {
  className?: string;
  size?: number | string;
  logoUrl?: string;
}

export default function SchoolLogo({ className = '', size = '100%', logoUrl }: SchoolLogoProps) {
  const [imageError, setImageError] = useState(false);

  useEffect(() => {
    setImageError(false);
  }, [logoUrl]);

  const sizeStyle = typeof size === 'number' ? `${size}px` : size;

  if (logoUrl && !imageError) {
    return (
      <div 
        className={`relative flex items-center justify-center rounded-full overflow-hidden bg-white shadow-md border border-gray-200 shrink-0 select-none aspect-square ${className}`}
        style={{
          width: sizeStyle,
          height: sizeStyle,
        }}
        id="school-logo-custom-container"
      >
        <img 
          src={logoUrl} 
          alt="Logo Sekolah" 
          className="w-full h-full object-contain p-1 sm:p-1.5 rounded-full"
          onError={() => setImageError(true)}
        />
      </div>
    );
  }

  return (
    <div 
      className={`relative flex items-center justify-center rounded-full bg-gradient-to-br from-emerald-600 via-emerald-700 to-teal-800 text-white shadow-md shadow-emerald-950/15 border border-emerald-500/20 shrink-0 select-none aspect-square ${className}`}
      style={{
        width: sizeStyle,
        height: sizeStyle,
      }}
      id="school-logo-icon-container"
    >
      {/* Concentric high-fidelity academic rings */}
      <div className="absolute inset-[6%] rounded-full border border-amber-400/30 opacity-80 pointer-events-none" />
      <div className="absolute inset-[13%] rounded-full border border-white/10 pointer-events-none" />

      {/* Decorative center spotlight */}
      <div className="absolute inset-0 rounded-full bg-[radial-gradient(circle_at_center,rgba(255,255,255,0.15)_0%,transparent_70%)] pointer-events-none" />

      {/* Center Main Icon */}
      <GraduationCap 
        className="w-[54%] h-[54%] text-white filter drop-shadow-[0_2px_4px_rgba(0,0,0,0.3)] transform transition-transform duration-300 group-hover:scale-110"
        id="school-logo-main-icon"
      />
    </div>
  );
}
