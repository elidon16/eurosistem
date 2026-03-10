import React from 'react';

const EuroSistemLogo = ({ size = 'md', showText = true, className = '' }) => {
  const sizes = {
    sm: { icon: 24, text: 'text-sm' },
    md: { icon: 32, text: 'text-lg' },
    lg: { icon: 48, text: 'text-2xl' },
    xl: { icon: 64, text: 'text-3xl' }
  };

  const { icon, text } = sizes[size] || sizes.md;

  return (
    <div className={`flex items-center gap-2 ${className}`}>
      {/* Lightning bolt icon in circle */}
      <svg width={icon} height={icon} viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg">
        <circle cx="24" cy="24" r="22" fill="#F57B00"/>
        <path d="M26 10L16 26H22L20 38L32 22H26L28 10H26Z" fill="white" stroke="white" strokeWidth="1" strokeLinejoin="round"/>
      </svg>
      
      {showText && (
        <span className={`font-barlow font-bold uppercase tracking-tight ${text}`}>
          <span className="text-brand-orange">EURO</span>
          <span className="text-brand-black dark:text-white">SISTEM</span>
        </span>
      )}
    </div>
  );
};

export default EuroSistemLogo;
