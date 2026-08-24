import React, { useState, useEffect, useRef, useMemo } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  Compass,
  PhoneCall,
  Plus,
  Minus,
  MapPin,
  Shield,
  Cross,
  UserCheck,
  Building2,
  Navigation,
} from 'lucide-react';
import { Guardian, SafePlace, LocationData, Language } from '../types';
import { translations } from '../i18n/translations';
import { projectNearbyPlaces, projectNearbyGuardians, formatDistance, formatWalkingTime } from '../utils/geo';
import { TELANGANA_BOUNDS, TELANGANA_STATEWIDE_SAFE_NODES } from '../utils/telanganaData';

interface InteractiveMapProps {
  location: LocationData | null;
  guardians: Guardian[];
  safePlaces: SafePlace[];
  language: Language;
  onSelectGuardian?: (guardian: Guardian) => void;
  onSelectSafePlace?: (place: SafePlace) => void;
}

export const InteractiveMap: React.FC<InteractiveMapProps> = ({
  location,
  guardians: rawGuardians,
  safePlaces: rawSafePlaces,
  language,
  onSelectGuardian,
  onSelectSafePlace,
}) => {
  const t = translations[language];
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const leafletMapRef = useRef<L.Map | null>(null);
  const resourceMarkersLayerRef = useRef<L.LayerGroup | null>(null);
  const userMarkerRef = useRef<L.Marker | null>(null);
  const accuracyCircleRef = useRef<L.Circle | null>(null);

  const [activeFilter, setActiveFilter] = useState<'all' | 'safe_places' | 'guardians' | 'police' | 'hospital'>('all');
  const [selectedEntity, setSelectedEntity] = useState<{
    type: 'guardian' | 'police' | 'hospital' | 'safe_place';
    data: Guardian | SafePlace;
  } | null>(null);

  // Project markers around the user's location + include statewide Telangana hubs
  const displayedSafePlaces = useMemo(() => {
    const userLat = location?.lat || TELANGANA_BOUNDS.center.lat;
    const userLng = location?.lng || TELANGANA_BOUNDS.center.lng;

    const safeBasePlaces = Array.isArray(rawSafePlaces) ? rawSafePlaces : [];
    const localMicro = projectNearbyPlaces(userLat, userLng, safeBasePlaces);
    const statewide = TELANGANA_STATEWIDE_SAFE_NODES.map((sp) => {
      const distanceMeters = Math.round(
        Math.hypot((userLat - sp.lat) * 111000, (userLng - sp.lng) * 111000 * Math.cos((userLat * Math.PI) / 180))
      );
      return {
        ...sp,
        distanceMeters,
        travelMinutes: Math.max(2, Math.round(distanceMeters / 80)),
      };
    });

    return [...localMicro, ...statewide].sort((a, b) => a.distanceMeters - b.distanceMeters);
  }, [location, rawSafePlaces]);

  const displayedGuardians = useMemo(() => {
    const safeBaseGuardians = Array.isArray(rawGuardians) ? rawGuardians : [];
    if (!location) return safeBaseGuardians;
    return projectNearbyGuardians(location.lat, location.lng, safeBaseGuardians);
  }, [location, rawGuardians]);

  // Leaflet Map Initialization
  useEffect(() => {
    if (!mapContainerRef.current) return;

    const lat = location?.lat || 17.4435;
    const lng = location?.lng || 78.3772;

    if (!leafletMapRef.current) {
      const map = L.map(mapContainerRef.current, {
        center: [lat, lng],
        zoom: 16,
        zoomControl: false,
        attributionControl: false,
      });

      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        subdomains: 'abc',
        attribution: '&copy; OpenStreetMap contributors',
      }).addTo(map);

      const markerGroup = L.layerGroup().addTo(map);
      resourceMarkersLayerRef.current = markerGroup;
      leafletMapRef.current = map;

      setTimeout(() => map.invalidateSize(), 150);
      setTimeout(() => map.invalidateSize(), 500);
    }

    const map = leafletMapRef.current;
    if (!map) return;
    map.invalidateSize();

    const resizeObserver = new ResizeObserver(() => {
      if (leafletMapRef.current) {
        leafletMapRef.current.invalidateSize({ animate: false });
      }
    });
    if (mapContainerRef.current) {
      resizeObserver.observe(mapContainerRef.current);
    }

    // Update User Marker
    if (location) {
      const userMarkerHtml = `
        <div class="relative flex flex-col items-center">
          <div class="relative flex items-center justify-center">
            <div class="w-8 h-8 rounded-full bg-rose-600 border-2 border-white shadow-xl flex items-center justify-center text-white">
              <svg class="w-4 h-4 fill-white" viewBox="0 0 24 24"><path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z"/></svg>
            </div>
            <div class="absolute -inset-2 rounded-full border-2 border-rose-500/80 animate-ping pointer-events-none"></div>
          </div>
          <span class="mt-1 px-1.5 py-0.5 rounded bg-rose-950 border border-rose-500 text-[9px] font-black text-rose-200 uppercase font-mono shadow-md whitespace-nowrap">
            🔴 YOU ARE HERE
          </span>
        </div>
      `;
      const userIcon = L.divIcon({
        className: 'user-marker-pin',
        html: userMarkerHtml,
        iconSize: [36, 48],
        iconAnchor: [18, 18],
      });

      if (!userMarkerRef.current) {
        userMarkerRef.current = L.marker([location.lat, location.lng], { icon: userIcon }).addTo(map);
      } else {
        userMarkerRef.current.setLatLng([location.lat, location.lng]);
      }

      if (!accuracyCircleRef.current) {
        accuracyCircleRef.current = L.circle([location.lat, location.lng], {
          radius: location.accuracy || 15,
          color: '#f43f5e',
          weight: 1.5,
          fillColor: '#f43f5e',
          fillOpacity: 0.12,
        }).addTo(map);
      } else {
        accuracyCircleRef.current.setLatLng([location.lat, location.lng]);
        accuracyCircleRef.current.setRadius(location.accuracy || 15);
      }
    }

    // Populate Marker Layer
    if (resourceMarkersLayerRef.current) {
      resourceMarkersLayerRef.current.clearLayers();

      // 🟢 GUARDIANS
      if (activeFilter === 'all' || activeFilter === 'guardians') {
        displayedGuardians.forEach((g) => {
          const guardianHtml = `
            <div class="relative flex flex-col items-center cursor-pointer group">
              <div class="w-7 h-7 rounded-full bg-emerald-600 border-2 border-white shadow-md flex items-center justify-center text-white transition-transform hover:scale-110">
                <svg class="w-3.5 h-3.5 fill-white" viewBox="0 0 24 24"><path d="M12 1L3 5v6c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V5l-9-4zm-2 16l-4-4 1.41-1.41L10 14.17l6.59-6.59L18 9l-8 8z"/></svg>
              </div>
              <span class="mt-0.5 px-1 py-0.2 rounded bg-emerald-950 border border-emerald-500 text-[8px] font-bold text-emerald-200 font-mono shadow whitespace-nowrap">
                🟢 ${g.distanceMeters}m
              </span>
            </div>
          `;
          const guardianIcon = L.divIcon({
            className: 'g-pin',
            html: guardianHtml,
            iconSize: [32, 42],
            iconAnchor: [16, 16],
          });
          const marker = L.marker([g.lat, g.lng], { icon: guardianIcon });
          marker.on('click', () => {
            setSelectedEntity({ type: 'guardian', data: g });
            if (onSelectGuardian) onSelectGuardian(g);
          });
          resourceMarkersLayerRef.current?.addLayer(marker);
        });
      }

      // 🔵 POLICE, 🟡 HOSPITAL, 🟣 SAFE PLACE
      displayedSafePlaces.forEach((sp) => {
        const isPolice = sp.type === 'police';
        const isHospital = sp.type === 'hospital';

        if (activeFilter === 'police' && !isPolice) return;
        if (activeFilter === 'hospital' && !isHospital) return;
        if (activeFilter === 'safe_places' && (isPolice || isHospital)) return;

        let bgColor = 'bg-purple-600';
        let borderColor = 'border-purple-500';
        let badgeText = '🟣';
        let badgeBg = 'bg-purple-950';
        let textColor = 'text-purple-200';

        if (isPolice) {
          bgColor = 'bg-blue-600';
          borderColor = 'border-blue-500';
          badgeText = '🔵';
          badgeBg = 'bg-blue-950';
          textColor = 'text-blue-200';
        } else if (isHospital) {
          bgColor = 'bg-amber-500';
          borderColor = 'border-amber-400';
          badgeText = '🟡';
          badgeBg = 'bg-amber-950';
          textColor = 'text-amber-200';
        }

        const placeHtml = `
          <div class="relative flex flex-col items-center cursor-pointer group">
            <div class="w-7 h-7 rounded-full ${bgColor} border-2 border-white shadow-md flex items-center justify-center text-white transition-transform hover:scale-110">
              <svg class="w-3.5 h-3.5 fill-white" viewBox="0 0 24 24"><path d="M12 2L4 5v6.09c0 5.05 3.41 9.76 8 10.91 4.59-1.15 8-5.86 8-10.91V5l-8-3z"/></svg>
            </div>
            <span class="mt-0.5 px-1 py-0.2 rounded ${badgeBg} border ${borderColor} text-[8px] font-bold ${textColor} font-mono shadow whitespace-nowrap">
              ${badgeText} ${sp.distanceMeters}m
            </span>
          </div>
        `;

        const placeIcon = L.divIcon({
          className: 'sp-pin',
          html: placeHtml,
          iconSize: [32, 42],
          iconAnchor: [16, 16],
        });

        const marker = L.marker([sp.lat, sp.lng], { icon: placeIcon });
        marker.on('click', () => {
          setSelectedEntity({
            type: isPolice ? 'police' : isHospital ? 'hospital' : 'safe_place',
            data: sp,
          });
          if (onSelectSafePlace) onSelectSafePlace(sp);
        });
        resourceMarkersLayerRef.current?.addLayer(marker);
      });
    }
  }, [location, activeFilter, displayedGuardians, displayedSafePlaces, onSelectGuardian, onSelectSafePlace]);

  // Zoom Handlers
  const handleZoomIn = () => {
    if (leafletMapRef.current) leafletMapRef.current.zoomIn();
  };

  const handleZoomOut = () => {
    if (leafletMapRef.current) leafletMapRef.current.zoomOut();
  };

  return (
    <div className="max-w-5xl mx-auto px-4 py-4 space-y-4">
      {/* Header & Filter Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="font-extrabold text-lg text-white">SafeAI Live Navigation & Safety Markers</h1>
            <span className="px-2 py-0.5 rounded-full bg-cyan-950/80 border border-cyan-500/40 text-[10px] font-mono text-cyan-300 font-bold">
              OpenStreetMap
            </span>
          </div>
          <p className="text-xs text-slate-400">
            Real GPS tracking, safe havens, and verified civilian responders.
          </p>
        </div>

        {/* Filter Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
          {[
            { id: 'all', label: 'All Items' },
            { id: 'police', label: '🔵 Police 112' },
            { id: 'hospital', label: '🟡 Hospital' },
            { id: 'guardians', label: '🟢 Guardians' },
            { id: 'safe_places', label: '🟣 Safe Havens' },
          ].map((f) => (
            <button
              key={f.id}
              onClick={() => setActiveFilter(f.id as any)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors ${
                activeFilter === f.id
                  ? 'bg-cyan-500 text-slate-950 shadow-md'
                  : 'bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-800'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Real Interactive Map */}
      <div className="relative w-full h-80 sm:h-96 rounded-3xl bg-[#0a1020] border-2 border-cyan-500/30 overflow-hidden shadow-2xl">
        <div ref={mapContainerRef} className="w-full h-full z-0 min-h-[320px]" />

        {/* Floating Map Controls (Top Right) */}
        <div className="absolute top-3 right-3 z-10 flex flex-col gap-2 items-end">
          {/* Center on My Location Button */}
          {location && (
            <button
              id="btn-interactive-center"
              onClick={() => {
                if (leafletMapRef.current) {
                  leafletMapRef.current.flyTo([location.lat, location.lng], 16, { animate: true, duration: 1 });
                  leafletMapRef.current.invalidateSize();
                }
              }}
              className="p-2.5 sm:px-3 sm:py-2 rounded-2xl glass-panel-elevated hover:bg-slate-800 text-white font-bold text-xs shadow-xl border border-cyan-500/50 flex items-center gap-1.5 active:scale-95 transition-all cursor-pointer"
              title="Center on My Location"
            >
              <Compass className="w-4 h-4 text-cyan-400" />
              <span className="hidden sm:inline font-mono">📍 My Location</span>
            </button>
          )}

          {/* Custom Zoom Controls (Consistent Dark-Theme UI) */}
          <div className="flex flex-col rounded-2xl glass-panel-elevated border border-cyan-500/40 shadow-xl overflow-hidden">
            <button
              id="btn-interactive-zoom-in"
              onClick={handleZoomIn}
              className="p-2.5 hover:bg-slate-800 text-white hover:text-cyan-300 font-bold border-b border-slate-800/80 transition-colors flex items-center justify-center cursor-pointer active:bg-slate-700"
              title="Zoom In"
              aria-label="Zoom In"
            >
              <Plus className="w-4 h-4" />
            </button>
            <button
              id="btn-interactive-zoom-out"
              onClick={handleZoomOut}
              className="p-2.5 hover:bg-slate-800 text-white hover:text-cyan-300 font-bold transition-colors flex items-center justify-center cursor-pointer active:bg-slate-700"
              title="Zoom Out"
              aria-label="Zoom Out"
            >
              <Minus className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Legend Overlay */}
        <div className="absolute bottom-3 left-3 z-10 glass-panel rounded-xl p-2 text-[10px] space-y-1 border border-slate-800 hidden sm:block">
          <div className="flex items-center gap-1.5 text-slate-300">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-ping" />
            <span>🔴 You (Real GPS)</span>
          </div>
          <div className="flex items-center gap-1.5 text-slate-300">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
            <span>🟢 Verified Guardian</span>
          </div>
          <div className="flex items-center gap-1.5 text-slate-300">
            <span className="w-2.5 h-2.5 rounded-full bg-blue-500" />
            <span>🔵 Police 112</span>
          </div>
          <div className="flex items-center gap-1.5 text-slate-300">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
            <span>🟡 Hospital ER</span>
          </div>
          <div className="flex items-center gap-1.5 text-slate-300">
            <span className="w-2.5 h-2.5 rounded-full bg-purple-400" />
            <span>🟣 Safe Place</span>
          </div>
        </div>
      </div>

      {/* Selected Entity Card */}
      {selectedEntity && (
        <div className="p-4 rounded-2xl glass-panel-elevated border border-cyan-500/40 flex items-center justify-between gap-3 text-xs">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <h4 className="font-extrabold text-white text-sm">{selectedEntity.data.name}</h4>
              <span className="px-2 py-0.5 rounded-full bg-cyan-950 text-cyan-300 font-mono text-[10px]">
                {formatDistance(selectedEntity.data.distanceMeters)} away
              </span>
            </div>
            <p className="text-slate-400">
              {'address' in selectedEntity.data ? selectedEntity.data.address : (selectedEntity.data as Guardian).bio}
            </p>
          </div>

          <a
            href={`tel:${selectedEntity.data.phone.split('/')[0].trim()}`}
            className="px-3.5 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-black text-xs shrink-0 flex items-center gap-1.5"
          >
            <PhoneCall className="w-3.5 h-3.5" />
            <span>Call</span>
          </a>
        </div>
      )}
    </div>
  );
};
