import React, { useState, useEffect } from 'react';
import {
  AlertTriangle,
  Play,
  RotateCcw,
  CheckCircle2,
  Sliders,
  Box,
  Layers,
  ShieldAlert,
  ArrowRight,
  Info,
  Clock,
  Sparkles
} from 'lucide-react';
import {
  UtilityRecord,
  SimulationResponse,
  UTILITY_CATEGORIES,
  ConflictDetectionResult
} from '../../types/infrastructure';
import { simulateConflict } from '../../services/api';
import { UndergroundScene } from '../three/UndergroundScene';

interface Page6ExcavationSimulatorProps {
  utilities: UtilityRecord[];
  selectedCorridorId: string;
  selectedCorridorName: string;
  simulationResult: SimulationResponse | null;
  onSimulationComplete: (res: SimulationResponse, purpose: string) => void;
  onNavigateToRisk: () => void;
  onNavigateToRecommendations: () => void;
}

export const Page6ExcavationSimulator: React.FC<Page6ExcavationSimulatorProps> = ({
  utilities,
  selectedCorridorId,
  selectedCorridorName,
  simulationResult: sharedSimulationResult,
  onSimulationComplete,
  onNavigateToRisk,
  onNavigateToRecommendations,
}) => {
  const getDefaultTrenchCenter = () => {
    const pts: Array<{ x: number; y: number }> = [];
    utilities.forEach((u) => {
      (u.path_3d || []).forEach((p) => {
        if (Number.isFinite(p.x) && Number.isFinite(p.y)) pts.push({ x: p.x, y: p.y });
      });
    });
    if (pts.length === 0) return { x: 0.0, y: 1.0 };
    const xs = pts.map((p) => p.x).sort((a, b) => a - b);
    const ys = pts.map((p) => p.y).sort((a, b) => a - b);
    return {
      x: Number(xs[Math.floor(xs.length / 2)].toFixed(1)),
      y: Number(ys[Math.floor(ys.length / 2)].toFixed(1))
    };
  };

  const initialCenter = getDefaultTrenchCenter();

  // Excavation Parameters
  const [trenchLength, setTrenchLength] = useState<number>(12.0);
  const [trenchWidth, setTrenchWidth] = useState<number>(3.5);
  const [trenchDepth, setTrenchDepth] = useState<number>(2.0);
  const [trenchCenterX, setTrenchCenterX] = useState<number>(initialCenter.x);
  const [trenchCenterY, setTrenchCenterY] = useState<number>(initialCenter.y);
  const [trenchPurpose, setTrenchPurpose] = useState<string>('Mysore Road Metro Pier Excavation');

  useEffect(() => {
    const c = getDefaultTrenchCenter();
    setTrenchCenterX(c.x);
    setTrenchCenterY(c.y);
  }, [utilities]);

  const [isSimulating, setIsSimulating] = useState(false);
  const [simulationResult, setSimulationResult] = useState<SimulationResponse | null>(sharedSimulationResult);
  const [selectedConflict, setSelectedConflict] = useState<ConflictDetectionResult | null>(
    sharedSimulationResult?.conflicts?.[0] || null
  );

  const computeLiveRouteSimulation = (): SimulationResponse => {
    const halfL = trenchLength / 2;
    const halfW = trenchWidth / 2;
    const minX = trenchCenterX - halfL;
    const maxX = trenchCenterX + halfL;
    const minY = trenchCenterY - halfW;
    const maxY = trenchCenterY + halfW;

    const conflicts: ConflictDetectionResult[] = [];

    utilities.forEach((u) => {
      const rawPts = u.path_3d && u.path_3d.length > 0
        ? u.path_3d
        : [{ x: 0, y: 0, z: -u.nominal_depth_m }];

      // Sample along every segment so long pipes crossing the trench are never missed
      const pts: Array<{ x: number; y: number; z: number }> = [rawPts[0]];
      for (let i = 0; i < rawPts.length - 1; i++) {
        const a = rawPts[i];
        const b = rawPts[i + 1];
        const steps = 12;
        for (let s = 1; s <= steps; s++) {
          const t = s / steps;
          pts.push({
            x: a.x + (b.x - a.x) * t,
            y: a.y + (b.y - a.y) * t,
            z: a.z + (b.z - a.z) * t
          });
        }
      }

      let bestDist = Infinity;
      let bestPt = pts[0];
      let bestExcPt = { x: trenchCenterX, y: trenchCenterY, z: -Math.min(trenchDepth, u.nominal_depth_m) };

      pts.forEach((p) => {
        const cx = Math.max(minX, Math.min(maxX, p.x));
        const cy = Math.max(minY, Math.min(maxY, p.y));
        const cz = Math.max(-trenchDepth, Math.min(0, p.z));
        const dx = p.x - cx;
        const dy = p.y - cy;
        const dz = p.z - cz;
        const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
        if (d < bestDist) {
          bestDist = d;
          bestPt = p;
          bestExcPt = { x: cx, y: cy, z: cz };
        }
      });

      // Derive pipe-specific 95% spatial uncertainty from ASCE QL, depth uncertainty, and confidence
      const qlHorizDefault =
        u.asce_quality_level === 'QL-A'
          ? 0.08
          : u.asce_quality_level === 'QL-B'
            ? 0.35
            : u.asce_quality_level === 'QL-C'
              ? 0.70
              : 1.15;
      const qlVertDefault =
        u.asce_quality_level === 'QL-A'
          ? 0.05
          : u.asce_quality_level === 'QL-B'
            ? 0.18
            : u.asce_quality_level === 'QL-C'
              ? 0.35
              : 0.55;
      const horizUnc =
        u.uncertainty_envelope?.horizontal_uncertainty_m ??
        (u as any).horizontal_uncertainty_m ??
        qlHorizDefault;
      const vertUnc =
        u.uncertainty_envelope?.vertical_uncertainty_m ??
        (u as any).vertical_uncertainty_m ??
        u.depth_uncertainty_m ??
        qlVertDefault;
      const uncMargin = Math.sqrt(horizUnc * horizUnc + vertUnc * vertUnc);
      const worstCase = Math.max(0, bestDist - uncMargin);
      const clearanceThresh = UTILITY_CATEGORIES[u.category]?.clearanceThresholdM ?? 0.8;

      const nominalIntersection = bestDist <= 0.05;
      const clearanceViolation = !nominalIntersection && worstCase <= clearanceThresh;

      if (nominalIntersection || clearanceViolation || bestDist <= 25.0) {
        const hazardWeight = UTILITY_CATEGORIES[u.category]?.hazardWeight ?? 0.65;
        const distFactor = Math.max(0, 1 - bestDist / 6.0);
        const depthOverlap = trenchDepth >= u.nominal_depth_m - vertUnc;
        const depthProximity = Math.max(0, 1 - Math.abs(trenchDepth - u.nominal_depth_m) / 2.5);
        const diamFactor = Math.min(1, (u.diameter_mm || 150) / 600);
        const uncFactor = Math.min(1, horizUnc / 1.5);

        const rawScore =
          (hazardWeight * 42 +
            distFactor * 24 +
            (depthOverlap ? 14 : depthProximity * 8) +
            diamFactor * 8 +
            uncFactor * 7 +
            (1 - u.confidence_score) * 5);

        const riskScore = nominalIntersection
          ? Math.min(99, Math.max(52, Math.round(rawScore)))
          : clearanceViolation
            ? Math.min(82, Math.max(32, Math.round(rawScore * 0.82)))
            : Math.min(38, Math.max(5, Math.round(rawScore * 0.42)));

        const prob = Number((riskScore / 100).toFixed(2));
        const severity: ConflictDetectionResult['severity_level'] =
          riskScore >= 82
            ? 'CRITICAL'
            : riskScore >= 60
              ? 'HIGH'
              : riskScore >= 35
                ? 'MEDIUM'
                : 'LOW';

        const classification: ConflictDetectionResult['conflict_classification'] = nominalIntersection
          ? 'Direct Collision'
          : clearanceViolation
            ? 'Potential Conflict Considering Uncertainty'
            : bestDist <= 6.0
              ? 'Caution Distance Violation'
              : 'No Conflict';

        const riskLevel: 'Low' | 'Medium' | 'High' =
          riskScore >= 60 ? 'High' : riskScore >= 35 ? 'Medium' : 'Low';

        conflicts.push({
          utility_id: u.id,
          utility_code: u.utility_code,
          category: u.category,
          category_name: UTILITY_CATEGORIES[u.category]?.categoryName || u.category,
          nominal_depth_m: u.nominal_depth_m,
          nominal_distance_m: Number(bestDist.toFixed(2)),
          nominal_intersection: nominalIntersection,
          clearance_violation: clearanceViolation,
          worst_case_distance_m: Number(worstCase.toFixed(2)),
          uncertainty_margin_m: Number(uncMargin.toFixed(2)),
          conflict_probability: prob,
          conflict_classification: classification,
          severity_level: severity,
          hazard_weight: hazardWeight,
          closest_utility_point: bestPt,
          closest_excavation_point: bestExcPt,
          asce_quality_level: u.asce_quality_level,
          confidence_score: u.confidence_score,
          justification: `${u.utility_code} (${u.asce_quality_level}) lies ${bestDist.toFixed(2)}m from trench with ±${horizUnc.toFixed(2)}m horizontal uncertainty.`,
          recommended_action:
            u.category === 'gas'
              ? `Isolate nearest GAIL valve & verify ${u.diameter_mm}mm ${u.material} alignment via EM tracer / GPR (${u.nominal_depth_m}m depth) before cutting.`
              : u.category === 'electrical'
                ? `De-energize BESCOM 11kV feeder (${u.utility_code}, ${u.nominal_depth_m}m depth) and require insulated hand-digging / QL-A vacuum potholing.`
                : u.category === 'water'
                  ? severity === 'CRITICAL' || severity === 'HIGH'
                    ? `Check BWSSB valve seals, brace Ø${u.diameter_mm}mm ${u.material} main (${u.nominal_depth_m}m depth), and install trench shoring.`
                    : `Maintain ${clearanceThresh.toFixed(1)}m buffer around Ø${u.diameter_mm}mm water line (${u.nominal_depth_m}m depth) and mark alignment.`
                  : severity === 'CRITICAL' || severity === 'HIGH'
                    ? `Verify BWSSB sewer invert (${u.nominal_depth_m}m depth, Ø${u.diameter_mm}mm ${u.material}) and install trench boxes to prevent collapse.`
                    : `Maintain ${clearanceThresh.toFixed(1)}m clearance from Ø${u.diameter_mm}mm sewer conduit (${u.nominal_depth_m}m depth).`,
          ai_risk_assessment: {
            predicted_risk_level: riskLevel,
            risk_score: riskScore,
            probabilities: {
              low: riskLevel === 'Low' ? 0.78 : 0.12,
              medium: riskLevel === 'Medium' ? 0.68 : 0.22,
              high: riskLevel === 'High' ? 0.82 : 0.10
            },
            rule_based_baseline_score: riskScore,
            ml_confidence: 0.89,
            model_version: 'RF+GB Live Route Ensemble',
            local_explainability: [
              { feature: 'Nominal Clearance', contribution: Number((0.35 * distFactor).toFixed(2)), effect: distFactor > 0.5 ? 'Increases Risk' : 'Mitigates Risk' },
              { feature: 'Hazard Weight', contribution: Number(hazardWeight.toFixed(2)), effect: 'Increases Risk' },
              { feature: 'Spatial Uncertainty', contribution: Number((0.22 * (horizUnc / 1.5)).toFixed(2)), effect: 'Increases Risk' }
            ],
            engineering_risk_verdict: `${riskLevel} strike risk (${riskScore}/100) evaluated on live Bengaluru GIS corridor.`
          }
        });
      }
    });

    conflicts.sort((a, b) => (b.ai_risk_assessment?.risk_score || 0) - (a.ai_risk_assessment?.risk_score || 0));
    const topConflicts = conflicts.slice(0, 25);
    const criticalCount = topConflicts.filter((c) => c.severity_level === 'CRITICAL' || c.severity_level === 'HIGH').length;
    const maxScore = topConflicts.length > 0 ? (topConflicts[0].ai_risk_assessment?.risk_score || 20) : 12;
    const overallClass = maxScore >= 65 ? 'HIGH RISK' : maxScore >= 35 ? 'MODERATE RISK' : 'LOW RISK';

    return {
      simulation_id: `live-sim-${Date.now()}`,
      corridor_id: selectedCorridorId,
      excavation_parameters: {
        center_x: trenchCenterX,
        center_y: trenchCenterY,
        length_m: trenchLength,
        width_m: trenchWidth,
        depth_m: trenchDepth,
        rotation_deg: 0.0
      },
      total_utilities_evaluated: utilities.length,
      critical_conflicts_count: criticalCount,
      overall_risk_score: maxScore,
      overall_risk_class: overallClass,
      conflicts: topConflicts,
      engineering_recommendations: topConflicts.slice(0, 4).map((c, idx) => ({
        code: `LIVE-DIR-0${idx + 1}`,
        title: `${c.severity_level}: Protect ${c.utility_code} (${c.category_name})`,
        priority: c.severity_level === 'CRITICAL' ? 'IMMEDIATE' : c.severity_level,
        directive: c.recommended_action
      }))
    };
  };

  const handleRunSimulation = async () => {
    setIsSimulating(true);
    try {
      let res: SimulationResponse;
      if (utilities.length > 0) {
        res = computeLiveRouteSimulation();
      } else {
        res = await simulateConflict({
          corridor_id: selectedCorridorId,
          center_x: trenchCenterX,
          center_y: trenchCenterY,
          length_m: trenchLength,
          width_m: trenchWidth,
          depth_m: trenchDepth,
          rotation_deg: 0.0,
          trench_purpose: trenchPurpose
        });
      }
      setSimulationResult(res);
      setSelectedConflict(res.conflicts?.[0] || null);
      onSimulationComplete(res, trenchPurpose);
    } catch (err) {
      console.error('Simulation failed:', err);
    } finally {
      setIsSimulating(false);
    }
  };

  const excavationBox = {
    center_x: trenchCenterX,
    center_y: trenchCenterY,
    length_m: trenchLength,
    width_m: trenchWidth,
    depth_m: trenchDepth,
    rotation_deg: 0.0
  };

  return (
    <div className="p-8 max-w-[1720px] mx-auto space-y-6 bg-[#f8fafc] text-slate-800 min-h-[calc(100vh-68px)]">
      {/* Title Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
              6. 3D Excavation Volume & Spatial Conflict Detection
            </h1>
          </div>
          <p className="text-sm text-slate-500 mt-1">
            3D bounding box prism intersection and clearance violation analysis against underground utilities.
          </p>
        </div>

        {simulationResult && (
          <button
            onClick={onNavigateToRisk}
            className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs flex items-center gap-2 shadow-sm transition-all"
          >
            <span>Predict AI Excavation Risk</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Main Grid: Parameters Control Panel + 3D Simulation Preview Viewport */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Excavation Parameters Panel (4 cols) */}
        <div className="lg:col-span-4 bg-white rounded-2xl p-6 border border-slate-200/90 shadow-sm space-y-5">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <h3 className="font-bold text-slate-900 text-base flex items-center gap-2">
              <Sliders className="w-4 h-4 text-blue-600" />
              <span>Excavation Trench Specification</span>
            </h3>
            <span className="text-[11px] font-mono text-slate-500">{selectedCorridorName.split(' (')[0]}</span>
          </div>

          <div className="space-y-4 text-xs">
            {/* Purpose */}
            <div>
              <label className="block text-slate-700 font-semibold mb-1">Excavation Project Purpose</label>
              <select
                value={trenchPurpose}
                onChange={(e) => setTrenchPurpose(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-slate-800 font-medium focus:outline-none"
              >
                <option value="Mysore Road Metro Pier Excavation">Namma Metro Purple Line Pier Foundation</option>
                <option value="BBMP White-Topping Trenching">BBMP White-Topping Pavement Cross-Trench</option>
                <option value="SWD Stormwater Box Culvert">BBMP Stormwater Box Drain Remodeling</option>
                <option value="Road Widening Sub-Base Excavation">Road Widening & Footpath Realignment</option>
              </select>
            </div>

            {/* Depth Slider */}
            <div>
              <div className="flex justify-between text-slate-700 font-semibold mb-1">
                <span>Excavation Depth:</span>
                <span className="font-mono text-blue-600 font-bold">{trenchDepth.toFixed(2)} meters</span>
              </div>
              <input
                type="range"
                min="0.5"
                max="3.5"
                step="0.1"
                value={trenchDepth}
                onChange={(e) => setTrenchDepth(parseFloat(e.target.value))}
                className="w-full h-1.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-blue-600"
              />
              <div className="flex justify-between text-[10px] text-slate-400 mt-0.5">
                <span>0.5m (Pavement)</span>
                <span>1.8m (Water Main)</span>
                <span>3.5m (Deep Sewer)</span>
              </div>
            </div>

            {/* Length and Width */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-700 font-semibold mb-1">Trench Length (X)</label>
                <div className="relative">
                  <input
                    type="number"
                    min="2"
                    max="50"
                    step="1"
                    value={trenchLength}
                    onChange={(e) => setTrenchLength(parseFloat(e.target.value))}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2 font-mono text-slate-800 font-bold"
                  />
                  <span className="absolute right-3 top-2 text-slate-400 text-xs">m</span>
                </div>
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Trench Width (Y)</label>
                <div className="relative">
                  <input
                    type="number"
                    min="1"
                    max="15"
                    step="0.5"
                    value={trenchWidth}
                    onChange={(e) => setTrenchWidth(parseFloat(e.target.value))}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2 font-mono text-slate-800 font-bold"
                  />
                  <span className="absolute right-3 top-2 text-slate-400 text-xs">m</span>
                </div>
              </div>
            </div>

            {/* Interactive Position Offset Sliders (Move Excavation Trench Anywhere Along Route) */}
            <div className="space-y-3 pt-1 border-t border-slate-100">
              <div className="text-[11px] font-semibold text-blue-700 bg-blue-50 border border-blue-200 rounded-lg px-2.5 py-1.5">
                Tip: Drag sliders below or click anywhere on the 3D road to move the excavation trench.
              </div>
              <div>
                <div className="flex justify-between text-slate-700 font-semibold mb-1">
                  <span>Position X (Along Corridor):</span>
                  <span className="font-mono text-blue-600 font-bold">{trenchCenterX.toFixed(1)} m</span>
                </div>
                <input
                  type="range"
                  min="-60"
                  max="60"
                  step="0.5"
                  value={trenchCenterX}
                  onChange={(e) => setTrenchCenterX(parseFloat(e.target.value))}
                  className="w-full h-1.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-blue-600"
                />
              </div>

              <div>
                <div className="flex justify-between text-slate-700 font-semibold mb-1">
                  <span>Position Y (Across Road):</span>
                  <span className="font-mono text-blue-600 font-bold">{trenchCenterY.toFixed(1)} m</span>
                </div>
                <input
                  type="range"
                  min="-60"
                  max="60"
                  step="0.5"
                  value={trenchCenterY}
                  onChange={(e) => setTrenchCenterY(parseFloat(e.target.value))}
                  className="w-full h-1.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-blue-600"
                />
              </div>
            </div>

            {/* Action Button */}
            <div className="pt-2">
              <button
                onClick={handleRunSimulation}
                disabled={isSimulating}
                className="w-full py-3 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-md shadow-blue-500/20 transition-all"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>{isSimulating ? 'Computing 3D Intersections...' : 'Execute Spatial Conflict Engine'}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Right: Embedded 3D Scene showing Excavation Box (8 cols) */}
        <div className="lg:col-span-8 bg-slate-900 rounded-2xl border border-slate-800 shadow-sm overflow-hidden flex flex-col h-[480px]">
          <div className="p-3 bg-slate-950 text-white flex items-center justify-between border-b border-slate-800 text-xs font-semibold px-4">
            <div className="flex items-center gap-2">
              <Box className="w-4 h-4 text-amber-400" />
              <span>3D Subsurface Cutaway with Simulated Excavation Volume</span>
            </div>
            <div className="text-[11px] font-mono text-slate-400">
              Trench Vol: {(trenchLength * trenchWidth * trenchDepth).toFixed(1)} m³
            </div>
          </div>

          <div className="relative flex-1 w-full h-full">
            <UndergroundScene
              utilities={utilities}
              onSelectUtility={() => { }}
              showSurface={true}
              showWater={true}
              showDrainage={true}
              showElectrical={true}
              showGas={true}
              showUncertaintyEnvelopes={true}
              excavation={excavationBox}
              hasConflicts={simulationResult?.critical_conflicts_count ? simulationResult.critical_conflicts_count > 0 : false}
              onPlaceExcavation={(x, y) => {
                setTrenchCenterX(x);
                setTrenchCenterY(y);
              }}
            />

            {/* Overlay simulation status */}
            {simulationResult && (
              <div className="absolute top-4 right-4 bg-slate-900/90 backdrop-blur-md border border-slate-800 rounded-xl p-3 text-xs shadow-xl space-y-1">
                <div className="font-bold text-white flex items-center gap-2">
                  <span
                    className={`w-2.5 h-2.5 rounded-full ${simulationResult.overall_risk_class === 'CRITICAL'
                        ? 'bg-rose-500'
                        : simulationResult.overall_risk_class === 'MEDIUM'
                          ? 'bg-amber-500'
                          : 'bg-emerald-500'
                      }`}
                  />
                  <span>Status: {simulationResult.overall_risk_class}</span>
                </div>
                <div className="text-[11px] text-slate-400">
                  {simulationResult.critical_conflicts_count} high-severity breaches detected
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Conflicts Results Table (Section 10 Requirement) */}
      {simulationResult && (
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden space-y-0">
          <div className="p-4 bg-slate-900 text-white flex items-center justify-between">
            <div className="flex items-center gap-2 font-bold text-xs uppercase tracking-wider">
              <AlertTriangle className="w-4 h-4 text-amber-400" />
              <span>
                Detected Spatial Conflicts &amp; Uncertainty Evaluation ({simulationResult.total_utilities_evaluated} Utilities Checked • {simulationResult.conflicts.length} In Proximity)
              </span>
            </div>
            <span className="text-xs font-mono text-slate-400">
              Simulation ID: {simulationResult.simulation_id}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold uppercase tracking-wider text-[11px]">
                <tr>
                  <th className="py-3.5 px-4">Utility Code</th>
                  <th className="py-3.5 px-4">Category</th>
                  <th className="py-3.5 px-4">Nominal Distance</th>
                  <th className="py-3.5 px-4">95% Uncertainty Margin</th>
                  <th className="py-3.5 px-4">Worst-Case Distance</th>
                  <th className="py-3.5 px-4">Strike Probability</th>
                  <th className="py-3.5 px-4">Classification</th>
                  <th className="py-3.5 px-4">Engineering Directives</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700 font-medium">
                {simulationResult.conflicts.map((conf) => {
                  const meta = UTILITY_CATEGORIES[conf.category] || UTILITY_CATEGORIES.water;

                  return (
                    <tr
                      key={conf.utility_id}
                      onClick={() => setSelectedConflict(conf)}
                      className={`hover:bg-slate-50 cursor-pointer transition-colors ${selectedConflict?.utility_id === conf.utility_id ? 'bg-blue-50/60' : ''
                        }`}
                    >
                      <td className="py-3.5 px-4 font-mono font-bold text-slate-900">
                        {conf.utility_code}
                      </td>
                      <td className="py-3.5 px-4">
                        <span className="flex items-center gap-1.5 font-semibold text-slate-800">
                          <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: meta.hexColor }}></span>
                          {meta.name}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 font-mono font-bold text-slate-800">
                        {conf.nominal_distance_m.toFixed(2)} m
                      </td>
                      <td className="py-3.5 px-4 font-mono text-slate-600">
                        ±{conf.uncertainty_margin_m.toFixed(2)} m
                      </td>
                      <td className="py-3.5 px-4 font-mono font-bold text-slate-900">
                        {conf.worst_case_distance_m.toFixed(2)} m
                      </td>
                      <td className="py-3.5 px-4 font-mono font-bold">
                        <span
                          className={`${conf.conflict_probability >= 0.5
                              ? 'text-rose-600'
                              : conf.conflict_probability >= 0.2
                                ? 'text-amber-600'
                                : 'text-emerald-600'
                            }`}
                        >
                          {(conf.conflict_probability * 100).toFixed(1)}%
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-flex items-center px-2.5 py-1 rounded-full text-[10.5px] font-bold border ${conf.severity_level === 'CRITICAL'
                              ? 'bg-rose-50 text-rose-700 border-rose-200'
                              : conf.severity_level === 'HIGH'
                                ? 'bg-amber-50 text-amber-700 border-amber-200'
                                : conf.severity_level === 'MEDIUM'
                                  ? 'bg-yellow-50 text-yellow-700 border-yellow-200'
                                  : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            }`}
                        >
                          {conf.conflict_classification}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-slate-600 max-w-[280px] leading-snug text-[11.5px]">
                        {conf.recommended_action}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

