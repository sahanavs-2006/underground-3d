import React, { useState } from 'react';
import {
  FileCheck2,
  AlertTriangle,
  Download,
  ShieldAlert,
  CheckCircle2,
  MapPin,
  Clock,
  Printer,
  Sparkles,
  ArrowRight,
  HelpCircle,
  Building
} from 'lucide-react';
import { UtilityRecord, CorridorItem, SimulationResponse } from '../../types/infrastructure';

interface Page8DecisionSupportProps {
  corridor: CorridorItem | null;
  utilities: UtilityRecord[];
  simulationResult: SimulationResponse | null;
  trenchPurpose: string;
  activeRouteLabel: string;
  onNavigateToTwin: () => void;
  onNavigateToValidation: () => void;
}

export const Page8DecisionSupport: React.FC<Page8DecisionSupportProps> = ({
  corridor,
  utilities,
  simulationResult,
  trenchPurpose,
  activeRouteLabel,
  onNavigateToTwin,
  onNavigateToValidation,
}) => {
  const [downloadSuccess, setDownloadSuccess] = useState(false);

  // Dynamically generate actionable directives from Page 6 Excavation Simulator + Page 7 AI Risk + live route utilities
  const buildLiveDirectives = () => {
    const list: Array<{
      id: string;
      code: string;
      priority: string;
      title: string;
      targetUtility: string;
      location: string;
      description: string;
      standardRef: string;
    }> = [];

    if (simulationResult && simulationResult.conflicts.length > 0) {
      simulationResult.conflicts.slice(0, 4).forEach((c, idx) => {
        const score = c.ai_risk_assessment?.risk_score ?? Math.round(c.conflict_probability * 100);
        const priority =
          c.severity_level === 'CRITICAL'
            ? 'IMMEDIATE'
            : c.severity_level === 'HIGH'
            ? 'HIGH'
            : c.severity_level === 'MEDIUM'
            ? 'MEDIUM'
            : 'RECOMMENDED';
        const stdRef =
          c.category === 'electrical'
            ? 'ASCE 38-22 Clause 4.5 & CEA Safety Regulations'
            : c.category === 'gas'
            ? 'PNGRB T4S Regulations & OISD-GDN-178'
            : c.category === 'water'
            ? 'CPHEEO Water Supply Manual & IRC:98-2011'
            : 'BBMP SWD / BWSSB Sewerage Clearance Code';

        list.push({
          id: `DIR-SIM-${idx + 1}`,
          code: `DIRECTIVE-${c.category.toUpperCase()}-0${idx + 1}`,
          priority,
          title:
            priority === 'IMMEDIATE' || priority === 'HIGH'
              ? `Mandatory QL-A Vacuum Potholing & Protection (${c.category_name})`
              : `Clearance Verification & Trench Shoring (${c.category_name})`,
          targetUtility: `${c.utility_code} (Depth: ${c.nominal_depth_m}m • ${c.asce_quality_level} • AI Risk: ${score}/100)`,
          location: `${activeRouteLabel} — ${c.nominal_distance_m}m from "${trenchPurpose}" trench`,
          description: `${c.justification} ${c.recommended_action}`,
          standardRef: stdRef
        });
      });
    }

    // Supplement up to 4 directives from the highest-hazard / lowest-confidence live route utilities
    if (list.length < 4) {
      const existingCodes = new Set(list.map((d) => d.targetUtility.split(' ')[0]));
      const ranked = [...utilities]
        .filter((u) => !existingCodes.has(u.utility_code))
        .sort((a, b) => b.hazard_weight * (1.2 - b.confidence_score) - a.hazard_weight * (1.2 - a.confidence_score));

      ranked.slice(0, 4 - list.length).forEach((u, idx) => {
        const num = list.length + idx + 1;
        const priority =
          u.category === 'gas' || u.category === 'electrical'
            ? num === 1
              ? 'IMMEDIATE'
              : 'HIGH'
            : num <= 3
            ? 'MEDIUM'
            : 'RECOMMENDED';
        const stdRef =
          u.category === 'electrical'
            ? 'ASCE 38-22 Clause 4.5 & CEA Safety Regulations'
            : u.category === 'gas'
            ? 'PNGRB T4S Regulations & OISD-GDN-178'
            : 'CPHEEO / BWSSB Utility Protection Standard';

        list.push({
          id: `DIR-LIVE-${num}`,
          code: `DIRECTIVE-${u.category.toUpperCase()}-0${num}`,
          priority,
          title:
            u.asce_quality_level === 'QL-D' || u.asce_quality_level === 'QL-C'
              ? `Pre-Excavation ${u.asce_quality_level} Verification & GPR Locating`
              : `Safe Clearance & Shoring Protocol (${u.category})`,
          targetUtility: `${u.utility_code} (${u.material}, Ø${u.diameter_mm}mm, Depth: ${u.nominal_depth_m}m, Conf: ${Math.round(u.confidence_score * 100)}%)`,
          location: `${activeRouteLabel} (${u.nearest_road || 'Bengaluru Corridor'})`,
          description: `Confidence is ${Math.round(u.confidence_score * 100)}% (${u.asce_quality_level}, ±${u.uncertainty_envelope?.horizontal_uncertainty_m ?? 1.0}m horizontal). Perform surface geophysical tracing / hand trial pit before mechanical excavation within 2.0m.`,
          standardRef: stdRef
        });
      });
    }

    return list;
  };

  const directives = buildLiveDirectives();

  const handleDownloadReport = () => {
    const reportData = {
      project: 'Uncertainty-Aware 3D Urban Underground Infrastructure Digital Twin',
      institution: 'RV College of Engineering, Bengaluru',
      active_route: activeRouteLabel,
      corridor: corridor?.name || activeRouteLabel,
      generated_at: new Date().toISOString(),
      asce_compliance: 'ASCE 38-22 Standard Guideline for Subsurface Utility Engineering',
      irc_guidelines: 'IRC:98-2011 Accommodation of Utilities on Urban Roads',
      evaluated_utilities_count: utilities.length,
      excavation_simulation: simulationResult
        ? {
            trench_purpose: trenchPurpose,
            parameters: simulationResult.excavation_parameters,
            overall_risk_score: simulationResult.overall_risk_score,
            overall_risk_class: simulationResult.overall_risk_class,
            critical_conflicts_count: simulationResult.critical_conflicts_count
          }
        : null,
      engineering_directives: directives,
      disclaimer:
        'This document is a research decision-support report generated by RV College of Engineering. It does not supersede statutory municipal permits, BWSSB/BESCOM physical utility locators, or certified field surveys.'
    };

    const blob = new Blob([JSON.stringify(reportData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `RVCE_Underground_Excavation_Risk_Report_${corridor?.id || 'pilot'}.json`;
    a.click();
    URL.revokeObjectURL(url);

    setDownloadSuccess(true);
    setTimeout(() => setDownloadSuccess(false), 4000);
  };

  return (
    <div className="p-8 max-w-[1720px] mx-auto space-y-8 bg-[#f8fafc] text-slate-800 min-h-[calc(100vh-96px)]">
      {/* Title Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
              8. Engineering Decision Support & Excavation Directives
            </h1>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 border border-emerald-200">
              Site Safety Protocol
            </span>
          </div>
          <p className="text-sm text-slate-500 mt-1">
            Actionable engineering instructions, mandatory potholing locations, and downloadable validation reports.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={handleDownloadReport}
            className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs flex items-center gap-2 shadow-sm transition-all"
          >
            <Download className="w-4 h-4 text-emerald-400" />
            <span>Download Engineering Report (JSON)</span>
          </button>
          <button
            onClick={() => window.print()}
            className="px-4 py-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 font-semibold text-xs flex items-center gap-2 shadow-sm transition-all"
          >
            <Printer className="w-4 h-4" />
            <span>Print Report</span>
          </button>
        </div>
      </div>

      {downloadSuccess && (
        <div className="p-4 bg-emerald-50 border border-emerald-300 rounded-2xl text-xs text-emerald-900 font-medium flex items-center gap-2">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          <span>Research Engineering Report downloaded successfully. Compatible with civil excavation work method statements.</span>
        </div>
      )}

      {/* Mandatory Disclaimer Box (Section 13 Requirement) */}
      <div className="p-5 rounded-2xl bg-amber-50 border-2 border-amber-300/80 text-amber-950 space-y-2">
        <div className="flex items-center gap-2 font-bold text-xs uppercase tracking-wider text-amber-900">
          <AlertTriangle className="w-4 h-4 text-amber-600" />
          <span>Engineering Prototype Disclaimer</span>
        </div>
        <p className="text-xs leading-relaxed text-amber-900/90 font-medium">
          <strong>Notice to Municipal & Project Engineers:</strong> This software is an advanced academic research decision-support prototype developed at RV College of Engineering, Bengaluru. It provides probabilistic spatial guidance based on integrated records and geophysical models. It does not replace or eliminate mandatory statutory one-call utility notifications, BBMP right-of-way permissions, on-site electromagnetic line tracing, or non-destructive trial pits before mechanical excavation.
        </p>
      </div>

      {/* Connected Workflow Status Banner */}
      <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="text-xs font-bold uppercase tracking-wider text-blue-700">
            Integrated Pipeline: 2D Route ({utilities.length} pipes) → Excavation Simulator → AI Risk → Directives
          </div>
          <p className="text-xs text-slate-600">
            {simulationResult
              ? `Showing directives for "${trenchPurpose}" along ${activeRouteLabel} — Overall AI Risk: ${simulationResult.overall_risk_score}/100 (${simulationResult.overall_risk_class}), ${simulationResult.critical_conflicts_count} critical/high conflicts.`
              : `Showing live route directives for ${activeRouteLabel}. Run the 3D Excavation Simulator (Page 6) to tailor directives to a specific trench footprint.`}
          </p>
        </div>
        <button
          onClick={onNavigateToTwin}
          className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs flex items-center gap-1.5 shrink-0 transition-colors"
        >
          <span>Inspect in 3D Twin</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Engineering Directives Cards */}
      <div className="space-y-4">
        <h3 className="font-bold text-slate-900 text-base">
          Corridor-Specific Actionable Engineering Directives
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {directives.map((dir) => (
            <div
              key={dir.id}
              className="bg-white rounded-2xl p-6 border border-slate-200/90 shadow-sm space-y-3 flex flex-col justify-between hover:border-blue-400 transition-all"
            >
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-3">
                  <span
                    className={`text-[10px] font-extrabold uppercase px-2.5 py-0.5 rounded-full border ${
                      dir.priority === 'IMMEDIATE'
                        ? 'bg-rose-50 text-rose-700 border-rose-300'
                        : dir.priority === 'HIGH'
                        ? 'bg-amber-50 text-amber-700 border-amber-300'
                        : dir.priority === 'MEDIUM'
                        ? 'bg-blue-50 text-blue-700 border-blue-300'
                        : 'bg-emerald-50 text-emerald-700 border-emerald-300'
                    }`}
                  >
                    Priority: {dir.priority}
                  </span>
                  <span className="font-mono text-[11px] font-bold text-slate-400">{dir.code}</span>
                </div>

                <h4 className="font-bold text-slate-900 text-sm leading-snug">
                  {dir.title}
                </h4>

                <div className="text-xs text-slate-500 space-y-0.5">
                  <div>
                    Target: <span className="font-semibold text-slate-800">{dir.targetUtility}</span>
                  </div>
                  <div>
                    Location: <span className="font-medium text-slate-700">{dir.location}</span>
                  </div>
                </div>

                <p className="text-xs text-slate-600 leading-relaxed pt-1 border-t border-slate-100">
                  {dir.description}
                </p>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500 font-mono">
                <span>Code Ref: {dir.standardRef}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

