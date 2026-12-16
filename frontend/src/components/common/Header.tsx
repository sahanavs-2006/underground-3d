import React from 'react';

interface HeaderProps {
  activeRouteLabel?: string;
  utilityCount?: number;
  currentPage?: number;
  onSelectPage?: (page: number) => void;
}

export const Header: React.FC<HeaderProps> = () => {
  return (
    <header className="h-24 bg-white border-b border-slate-200 px-4 py-1.5 flex items-center justify-between shrink-0 z-30">
      {/* Left: RV College of Engineering Logo */}
      <div className="flex items-center">
        <img
          src="/rvce-logo.png"
          alt="RV College of Engineering"
          className="h-20 w-auto object-contain"
        />
      </div>
    </header>
  );
};
