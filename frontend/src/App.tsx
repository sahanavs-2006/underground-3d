import React, { useState, useEffect } from 'react';
import { Header } from './components/common/Header';
import { Sidebar } from './components/common/Sidebar';
import { Page1Dashboard } from './components/pages/Page1Dashboard';
import { Page2BengaluruRouteMap, RouteMapState, DEFAULT_ROUTE_MAP_STATE } from './components/pages/Page2BengaluruRouteMap';
import { Page3DatasetManagement } from './components/pages/Page3DatasetManagement';
import { Page4DigitalTwin3D } from './components/pages/Page4DigitalTwin3D';
import { Page5UncertaintyAnalysis } from './components/pages/Page5UncertaintyAnalysis';
import { Page6ExcavationSimulator } from './components/pages/Page6ExcavationSimulator';
import { Page7AIRiskPrediction } from './components/pages/Page7AIRiskPrediction';
import { Page8DecisionSupport } from './components/pages/Page8DecisionSupport';
import { Page9ResearchValidation } from './components/pages/Page9ResearchValidation';

import {
  CorridorItem,
  DatasetItem,
  UtilityRecord,
  DashboardStats,
  SimulationResponse
} from './types/infrastructure';
import {
  fetchCorridors,
  fetchDatasets,
  fetchUtilities,
  fetchDashboardStats
} from './services/api';

export const App: React.FC = () => {
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [corridors, setCorridors] = useState<CorridorItem[]>([]);
  const [selectedCorridorId, setSelectedCorridorId] = useState<string>('blr-corridor-rvce');

  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [datasets, setDatasets] = useState<DatasetItem[]>([]);
  const [utilities, setUtilities] = useState<UtilityRecord[]>([]);
  const [selectedUtility, setSelectedUtility] = useState<UtilityRecord | null>(null);
  const [customRouteLabel, setCustomRouteLabel] = useState<string>('RV College of Engineering (RVCE) → RR Nagar Gate (Rajarajeshwari Nagar Arch)');
  const [routeMapState, setRouteMapState] = useState<RouteMapState>(DEFAULT_ROUTE_MAP_STATE);
  const [latestSimulation, setLatestSimulation] = useState<SimulationResponse | null>(null);
  const [latestTrenchPurpose, setLatestTrenchPurpose] = useState<string>('Mysore Road Metro Pier Excavation');

  const [loading, setLoading] = useState<boolean>(true);

  // Initial Data Fetch (present live Bengaluru GIS route + metadata)
  useEffect(() => {
    const loadPresentRoute = async () => {
      const from = DEFAULT_ROUTE_MAP_STATE.fromPlace!;
      const to = DEFAULT_ROUTE_MAP_STATE.toPlace!;
      let routeCoords: Array<[number, number]> = [
        [from.lon, from.lat],
        [to.lon, to.lat]
      ];
      try {
        const osrmRes = await fetch(
          `https://router.project-osrm.org/route/v1/driving/${from.lon},${from.lat};${to.lon},${to.lat}?overview=full&geometries=geojson`
        );
        if (osrmRes.ok) {
          const osrmData = await osrmRes.json();
          const coords = osrmData?.routes?.[0]?.geometry?.coordinates;
          if (Array.isArray(coords) && coords.length >= 2) {
            routeCoords = coords;
          }
        }
      } catch {
        // Fallback to direct coordinates when offline
      }

      try {
        const res = await fetch('/api/blr/route-utilities', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            route: routeCoords,
            corridor_half_width_m: 45,
            from_label: from.name,
            to_label: to.name
          })
        });
        if (res.ok) {
          const data = await res.json();
          const winKm = data.window_center ? ` • Median Asset @ ${(data.window_center.s_m / 1000).toFixed(2)} km` : '';
          const label = `${from.name} → ${to.name}${winKm}`;
          const utils: UtilityRecord[] = data.utilities_3d || [];
          setUtilities(utils);
          setSelectedUtility(utils.length > 0 ? utils[0] : null);
          setCustomRouteLabel(label);
          setRouteMapState((prev) => ({
            ...prev,
            routeResult: {
              route_length_m: data.route_length_m,
              total_pipes_found: data.total_pipes_found,
              counts: data.counts,
              utilities_3d: utils,
              label,
              routeCoords,
              geojson: data.geojson,
              window_center: data.window_center
            }
          }));
          return;
        }
      } catch {
        // Fall through to non-demo DB fallback
      }

      const fallbackUtils = await fetchUtilities('blr-corridor-rvce', false).catch(() => []);
      setUtilities(fallbackUtils);
      setSelectedUtility(fallbackUtils.length > 0 ? fallbackUtils[0] : null);
    };

    Promise.all([fetchCorridors(), fetchDatasets(), fetchDashboardStats(), loadPresentRoute()])
      .then(([corrs, dsets, st]) => {
        setCorridors(corrs);
        setDatasets(dsets);
        setStats(st);
        if (corrs.length > 0) {
          const pilot = corrs.find((c) => c.pilot_study) || corrs[0];
          setSelectedCorridorId(pilot.id);
        }
      })
      .catch((err) => console.error('Initial load failed:', err))
      .finally(() => setLoading(false));
  }, []);

  const handleRefreshDatasets = () => {
    fetchDatasets().then(setDatasets).catch(console.error);
    fetchDashboardStats().then(setStats).catch(console.error);
  };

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

  const activeCorridor = corridors.find((c) => c.id === selectedCorridorId) || corridors[0] || defaultCorridor;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col font-sans antialiased">
      {/* Top Application Header */}
      <Header
        activeRouteLabel={customRouteLabel}
        utilityCount={utilities.length}
        currentPage={currentPage}
        onSelectPage={setCurrentPage}
      />

      {/* Main Body: Left Sidebar + Active Page */}
      <div className="flex-1 flex overflow-hidden">
        {/* Navigation Sidebar */}
        <Sidebar
          currentPage={currentPage}
          onSelectPage={(page) => {
            setCurrentPage(page);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
        />

        {/* Dynamic Page Content Area */}
        <main className="flex-1 overflow-y-auto bg-[#f8fafc]">
          {currentPage === 1 && (
            <Page1Dashboard
              stats={stats}
              corridors={corridors}
              selectedCorridorId={selectedCorridorId}
              utilities={utilities}
              activeRouteLabel={customRouteLabel}
              onNavigate={setCurrentPage}
            />
          )}

          {currentPage === 2 && (
            <Page2BengaluruRouteMap
              routeState={routeMapState}
              onUpdateRouteState={setRouteMapState}
              onLoadRouteIn3D={(routeUtils, routeLabel) => {
                setUtilities(routeUtils);
                setSelectedUtility(routeUtils.length > 0 ? routeUtils[0] : null);
                setCustomRouteLabel(routeLabel);
                setLatestSimulation(null);
                setCurrentPage(4);
              }}
            />
          )}

          {currentPage === 3 && (
            <Page3DatasetManagement
              datasets={datasets}
              selectedCorridorId={selectedCorridorId}
              onRefreshDatasets={handleRefreshDatasets}
              onNavigateToTwin={() => setCurrentPage(4)}
            />
          )}

          {currentPage === 4 && (
            <Page4DigitalTwin3D
              utilities={utilities}
              selectedUtility={selectedUtility}
              onSelectUtility={setSelectedUtility}
              selectedCorridorName={customRouteLabel || activeCorridor?.name || 'RVCE Mysore Road Corridor'}
              onNavigateToConflict={() => setCurrentPage(6)}
              onNavigateToUncertainty={() => setCurrentPage(5)}
            />
          )}

          {currentPage === 5 && (
            <Page5UncertaintyAnalysis
              utilities={utilities}
              onNavigateToTwin={() => setCurrentPage(4)}
              onNavigateToConflict={() => setCurrentPage(6)}
            />
          )}

          {currentPage === 6 && (
            <Page6ExcavationSimulator
              utilities={utilities}
              selectedCorridorId={selectedCorridorId}
              selectedCorridorName={customRouteLabel || activeCorridor?.name || 'RVCE Mysore Road Corridor'}
              simulationResult={latestSimulation}
              onSimulationComplete={(res, purpose) => {
                setLatestSimulation(res);
                setLatestTrenchPurpose(purpose);
              }}
              onNavigateToRisk={() => setCurrentPage(7)}
              onNavigateToRecommendations={() => setCurrentPage(8)}
            />
          )}

          {currentPage === 7 && (
            <Page7AIRiskPrediction
              simulationResult={latestSimulation}
              trenchPurpose={latestTrenchPurpose}
              utilities={utilities}
              activeRouteLabel={customRouteLabel}
              onNavigateToRecommendations={() => setCurrentPage(8)}
              onNavigateToExperiments={() => setCurrentPage(9)}
            />
          )}

          {currentPage === 8 && (
            <Page8DecisionSupport
              corridor={activeCorridor}
              utilities={utilities}
              simulationResult={latestSimulation}
              trenchPurpose={latestTrenchPurpose}
              activeRouteLabel={customRouteLabel}
              onNavigateToTwin={() => setCurrentPage(4)}
              onNavigateToValidation={() => setCurrentPage(9)}
            />
          )}

          {currentPage === 9 && (
            <Page9ResearchValidation />
          )}
        </main>
      </div>
    </div>
  );
};
export default App;

