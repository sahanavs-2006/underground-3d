import React from 'react';
import { MapPin, Layers } from 'lucide-react';
import { CorridorItem } from '../../types/infrastructure';

interface HeaderProps {
  corridors: CorridorItem[];
  selectedCorridorId: string;
  onSelectCorridor: (id: string) => void;
  includeDemoData: boolean;
  onToggleDemoData: (val: boolean) => void;
  currentPage: number;
  onSelectPage: (page: number) => void;
}

export const Header: React.FC<HeaderProps> = ({
  corridors,
  selectedCorridorId,
  onSelectCorridor,
  includeDemoData,
  onToggleDemoData,
  currentPage,
  onSelectPage
}) => {
  const defaultCorridor: CorridorItem = {
    id: 'blr-corridor-rvce',
    name: 'RV College - Mysore Road Corridor (Primary Pilot)',
    ward_name: 'Nayandahalli / Kengeri',
    ward_no: 131,
    zone: 'Rajarajeshwari Nagar (RR Nagar)',
    center_lat: 12.9238,
    center_lon: 77.4988,
    description: 'Primary academic & field research corridor surrounding RV College of Engineering campus, Mysore Road arterial highway, Metro Purple Line corridor.',
    pilot_study: true
  };
  const currentCorridor = corridors.find(c => c.id === selectedCorridorId) || corridors[0] || defaultCorridor;

  return (
    <header className="h-16 bg-white border-b border-slate-200 px-6 flex items-center justify-between shrink-0 z-30">
      {/* Left: Brand */}
      <div className="flex items-center gap-3">
        <div className="w-9 h-9 rounded-lg bg-blue-600 flex items-center justify-center text-white">
          <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <rect x="2" y="2" width="20" height="8" rx="2" />
            <rect x="2" y="14" width="20" height="8" rx="2" />
            <line x1="6" y1="6" x2="6.01" y2="6" />
            <line x1="6" y1="18" x2="6.01" y2="18" />
          </svg>
        </div>
        <div>
          <h1 className="font-semibold text-slate-900 text-sm leading-tight">
            Underground Infrastructure Digital Twin
          </h1>
          <p className="text-xs text-slate-500">
            RV College of Engineering, Bengaluru
          </p>
        </div>
      </div>

      {/* Center: Corridor Selector */}
      <div className="hidden lg:flex items-center gap-2.5 bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5">
        <MapPin className="w-3.5 h-3.5 text-slate-500 shrink-0" />
        <span className="text-xs font-medium text-slate-500">Corridor:</span>
        <select
          value={selectedCorridorId}
          onChange={(e) => onSelectCorridor(e.target.value)}
          aria-label="Select Bengaluru Corridor"
          className="bg-transparent text-slate-800 text-xs font-medium focus:outline-none cursor-pointer border-none pr-2"
        >
          {corridors.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name} {c.pilot_study ? '(Primary Pilot)' : ''}
            </option>
          ))}
        </select>
        {currentCorridor && (
          <span className="text-[11px] text-slate-500 font-mono pl-2 border-l border-slate-200">
            {currentCorridor.center_lat.toFixed(4)}°N, {currentCorridor.center_lon.toFixed(4)}°E
          </span>
        )}
      </div>

      {/* Right: Controls */}
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 px-2.5 py-1.5 rounded-lg">
          <span className="text-xs text-slate-600 font-medium">Demo Data:</span>
          <button
            onClick={() => onToggleDemoData(!includeDemoData)}
            className={`w-8 h-4.5 rounded-full transition-colors relative p-0.5 focus:outline-none ${
              includeDemoData ? 'bg-blue-600' : 'bg-slate-300'
            }`}
            title="Toggle demonstration benchmark records"
          >
            <div
              className={`w-3.5 h-3.5 rounded-full bg-white shadow-xs transition-transform ${
                includeDemoData ? 'translate-x-3.5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        <button
          onClick={() => onSelectPage(4)}
          className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors ${
            currentPage === 4
              ? 'bg-blue-600 text-white'
              : 'bg-white hover:bg-slate-100 text-slate-700 border border-slate-300'
          }`}
        >
          <Layers className="w-3.5 h-3.5" />
          <span>3D Twin</span>
        </button>
      </div>
    </header>
  );
};
