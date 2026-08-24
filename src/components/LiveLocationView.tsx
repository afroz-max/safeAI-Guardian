import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  MapPin,
  Compass,
  Navigation,
  Radio,
  Wifi,
  WifiOff,
  Shield,
  ShieldAlert,
  Lock,
  RefreshCw,
  AlertTriangle,
  Square,
  CheckCircle2,
  Database,
  Sparkles,
  PhoneCall,
  Cross,
  Building2,
  UserCheck,
  Plus,
  Minus,
  Navigation2,
  Route,
  Activity,
  Layers,
  Search,
  Map as MapIcon,
  ChevronDown,
  X,
  ExternalLink,
  Footprints,
  Maximize2,
} from 'lucide-react';
import { LocationData, Guardian, SafePlace, TrustedContact, Language } from '../types';
import { translations } from '../i18n/translations';
import { LocationDB, LocationPoint } from '../utils/locationDB';
import {
  getRealBrowserPosition,
  watchRealBrowserLocation,
  calculateDistanceMeters,
  formatDistance,
  formatWalkingTime,
  projectNearbyPlaces,
  projectNearbyGuardians,
  getAccuracyLevel,
  fetchSafestRoute,
  RouteGeometry,
  fetchReverseGeocode,
  fetchNearbyPoliceAndHospitals,
  findNearestPoliceStation,
} from '../utils/geo';
import {
  TELANGANA_BOUNDS,
  TELANGANA_DISTRICTS,
  TELANGANA_STATEWIDE_SAFE_NODES,
  TelanganaDistrict,
  searchTelanganaPlaces,
} from '../utils/telanganaData';

// Simulated movement coordinates strictly used ONLY when user explicitly toggles Demo Mode
const DEMO_WAYPOINTS: LocationData[] = [
  {
    lat: 17.4435,
    lng: 78.3772,
    accuracy: 8.5,
    altitude: 540,
    speed: 1.2,
    heading: 45,
    address: 'Hitec City Cyber Towers Hub, Hyderabad, Telangana',
    timestamp: Date.now(),
    isSimulated: true,
  },
  {
    lat: 17.4448,
    lng: 78.3785,
    accuracy: 6.0,
    altitude: 542,
    speed: 1.4,
    heading: 90,
    address: 'Near Metro Safe Station Entrance, Madhapur, Telangana',
    timestamp: Date.now(),
    isSimulated: true,
  },
  {
    lat: 17.4462,
    lng: 78.3801,
    accuracy: 5.2,
    altitude: 544,
    speed: 1.1,
    heading: 120,
    address: 'Gachibowli Safe Commercial Corridor, Hyderabad, Telangana',
    timestamp: Date.now(),
    isSimulated: true,
  },
  {
    lat: 17.4475,
    lng: 78.3818,
    accuracy: 4.8,
    altitude: 545,
    speed: 0.9,
    heading: 135,
    address: 'Apollo 24/7 Pharmacy Safe Hub, Kondapur, Telangana',
    timestamp: Date.now(),
    isSimulated: true,
  },
  {
    lat: 17.4490,
    lng: 78.3832,
    accuracy: 5.5,
    altitude: 546,
    speed: 1.3,
    heading: 160,
    address: 'Madhapur Police Helpdesk Junction, Telangana',
    timestamp: Date.now(),
    isSimulated: true,
  },
];

interface LiveLocationViewProps {
  location: LocationData | null;
  onUpdateLocation: (newLocation: LocationData) => void;
  guardians: Guardian[];
  safePlaces: SafePlace[];
  contacts: TrustedContact[];
  language: Language;
  isOffline: boolean;
  onToggleOffline: () => void;
  onTriggerEmergency: () => void;
  hasActiveEmergency: boolean;
  onImSafe?: () => void;
}

export const LiveLocationView: React.FC<LiveLocationViewProps> = ({
  location,
  onUpdateLocation,
  guardians: rawGuardians,
  safePlaces: rawSafePlaces,
  contacts,
  language,
  isOffline,
  onToggleOffline,
  onTriggerEmergency,
  hasActiveEmergency,
  onImSafe,
}) => {
  const t = translations[language];

  // 1. Operating Mode: Real GPS vs Demo
  const [isDemoMode, setIsDemoMode] = useState<boolean>(false);
  const [demoIndex, setDemoIndex] = useState<number>(0);

  // 2. Follow Me Mode (Default: ON)
  const [followMe, setFollowMe] = useState<boolean>(true);

  // 3. GPS State Lifecycle: 'IDLE' | 'ACQUIRING' | 'ACTIVE' | 'STOPPED' | 'DENIED' | 'ERROR'
  const [gpsStatus, setGpsStatus] = useState<'IDLE' | 'ACQUIRING' | 'ACTIVE' | 'STOPPED' | 'DENIED' | 'ERROR'>('IDLE');
  const [gpsErrorMessage, setGpsErrorMessage] = useState<string | null>(null);
  const [isPermissionDenied, setIsPermissionDenied] = useState<boolean>(false);

  // 4. Movement Trail (Stores up to the last 100 real GPS points)
  const [movementTrail, setMovementTrail] = useState<Array<{ lat: number; lng: number; timestamp: number; accuracy: number }>>([]);
  const [showMovementTrail, setShowMovementTrail] = useState<boolean>(true);

  // 5. Telangana Search & District Navigation
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [isSearching, setIsSearching] = useState<boolean>(false);
  const [showDistrictModal, setShowDistrictModal] = useState<boolean>(false);
  const [selectedDistrict, setSelectedDistrict] = useState<TelanganaDistrict | null>(null);
  const [districtSearchTerm, setDistrictSearchTerm] = useState<string>('');

  // 6. Map Filter & Selection States
  const [activeFilter, setActiveFilter] = useState<'all' | 'guardians' | 'police' | 'hospital' | 'safe_places'>('all');
  const [selectedEntity, setSelectedEntity] = useState<{
    type: 'guardian' | 'police' | 'hospital' | 'safe_place';
    data: Guardian | SafePlace;
  } | null>(null);

  // Dynamic OpenStreetMap Overpass & Reverse Geocode States
  const [osmNearbyPlaces, setOsmNearbyPlaces] = useState<SafePlace[]>([]);
  const [currentPlaceName, setCurrentPlaceName] = useState<string>('Detecting Current Area...');

  // Fetch real reverse geocode and OSM police/hospitals when real location changes
  useEffect(() => {
    if (!location) return;

    // 1. Reverse Geocode
    fetchReverseGeocode(location.lat, location.lng).then((name) => {
      setCurrentPlaceName(name);
    });

    // 2. Dynamic OSM Police & Hospital query
    fetchNearbyPoliceAndHospitals(location.lat, location.lng).then((osmPlaces) => {
      if (osmPlaces.length > 0) {
        setOsmNearbyPlaces(osmPlaces);
      }
    });
  }, [location?.lat, location?.lng]);

  // 7. Real Safest Route Navigation Engine
  const [activeRouteTarget, setActiveRouteTarget] = useState<SafePlace | Guardian | null>(null);
  const [activeRouteGeometry, setActiveRouteGeometry] = useState<RouteGeometry | null>(null);
  const [isCalculatingRoute, setIsCalculatingRoute] = useState<boolean>(false);

  // 8. Map Tile Styles (Dark, Streets, Light, Satellite)
  const [mapTileStyle, setMapTileStyle] = useState<'dark' | 'streets' | 'light'>('dark');

  // 9. Sync & Storage State
  const [syncNotice, setSyncNotice] = useState<{ message: string; type: 'success' | 'info' | 'warning' } | null>(null);
  const [pendingSyncCount, setPendingSyncCount] = useState<number>(0);
  const [totalRecordedPoints, setTotalRecordedPoints] = useState<number>(0);
  const [lastUpdatedRelative, setLastUpdatedRelative] = useState<string>('Awaiting GPS fix...');
  const [showHistoryModal, setShowHistoryModal] = useState<boolean>(false);

  // 10. Refs for Leaflet Map Instance and Layers
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const leafletMapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const userMarkerRef = useRef<L.Marker | null>(null);
  const accuracyCircleRef = useRef<L.Circle | null>(null);
  const resourceMarkersLayerRef = useRef<L.LayerGroup | null>(null);
  const movementPolylineRef = useRef<L.Polyline | null>(null);
  const routePolylineRef = useRef<L.Polyline | null>(null);
  const destinationMarkerRef = useRef<L.Marker | null>(null);
  const searchPinMarkerRef = useRef<L.Marker | null>(null);
  const watchCleanupRef = useRef<(() => void) | null>(null);
  const demoIntervalRef = useRef<any>(null);
  const followMeRef = useRef<boolean>(true);

  // Sync ref with state
  useEffect(() => {
    followMeRef.current = followMe;
  }, [followMe]);

  // Merge dynamic nearby nodes with verified statewide Telangana nodes
  const allAvailableSafePlaces = useMemo(() => {
    const userLat = location?.lat || TELANGANA_BOUNDS.center.lat;
    const userLng = location?.lng || TELANGANA_BOUNDS.center.lng;

    // 1. Project local micro-nodes around current coordinates
    const safeBasePlaces = Array.isArray(rawSafePlaces) ? rawSafePlaces : [];
    const localMicro = projectNearbyPlaces(userLat, userLng, safeBasePlaces);

    // 2. Calculate dynamic distance for statewide nodes
    const statewide = TELANGANA_STATEWIDE_SAFE_NODES.map((sp) => {
      const distanceMeters = calculateDistanceMeters(userLat, userLng, sp.lat, sp.lng);
      const travelMinutes = Math.max(2, Math.round(distanceMeters / 80));
      return {
        ...sp,
        distanceMeters,
        travelMinutes,
      };
    });

    // Combine OSM live places, local projected places, and statewide nodes
    const combined = osmNearbyPlaces.length > 0 ? [...osmNearbyPlaces, ...localMicro, ...statewide] : [...localMicro, ...statewide];
    return combined.sort((a, b) => a.distanceMeters - b.distanceMeters);
  }, [location, rawSafePlaces, osmNearbyPlaces]);

  const displayedSafePlaces = allAvailableSafePlaces;

  const displayedGuardians = useMemo(() => {
    if (!location) return rawGuardians;
    const projected = projectNearbyGuardians(location.lat, location.lng, rawGuardians);
    return projected.sort((a, b) => a.distanceMeters - b.distanceMeters);
  }, [location, rawGuardians]);

  // Combined Ranked Help List (Nearest Police, Hospital, Safe Place, Guardian)
  const rankedNearbyHelp = useMemo(() => {
    const items: Array<{
      id: string;
      name: string;
      type: 'police' | 'hospital' | 'guardian' | 'safe_place';
      distanceMeters: number;
      travelMinutes: number;
      phone: string;
      data: Guardian | SafePlace;
    }> = [];

    displayedSafePlaces.forEach((sp) => {
      items.push({
        id: sp.id,
        name: sp.name,
        type: sp.type === 'police' ? 'police' : sp.type === 'hospital' ? 'hospital' : 'safe_place',
        distanceMeters: sp.distanceMeters,
        travelMinutes: sp.travelMinutes,
        phone: sp.phone,
        data: sp,
      });
    });

    displayedGuardians.forEach((g) => {
      items.push({
        id: g.id,
        name: `${g.name} (${g.badge})`,
        type: 'guardian',
        distanceMeters: g.distanceMeters,
        travelMinutes: Math.max(1, Math.round(g.responseTimeMinutes)),
        phone: g.phone,
        data: g,
      });
    });

    return items.sort((a, b) => a.distanceMeters - b.distanceMeters).slice(0, 6);
  }, [displayedSafePlaces, displayedGuardians]);

  // Relative Time Counter
  useEffect(() => {
    const interval = setInterval(() => {
      if (!location?.timestamp) {
        setLastUpdatedRelative('Awaiting GPS fix...');
        return;
      }
      const secAgo = Math.max(0, Math.floor((Date.now() - location.timestamp) / 1000));
      if (secAgo < 3) {
        setLastUpdatedRelative('Just now');
      } else if (secAgo < 60) {
        setLastUpdatedRelative(`${secAgo}s ago`);
      } else {
        const mins = Math.floor(secAgo / 60);
        setLastUpdatedRelative(`${mins}m ago`);
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [location?.timestamp]);

  // Refresh IndexedDB Stats
  const refreshDBStats = useCallback(async () => {
    const stats = await LocationDB.getStats();
    setPendingSyncCount(stats.pending);
    setTotalRecordedPoints(stats.total);
  }, []);

  useEffect(() => {
    refreshDBStats();
  }, [refreshDBStats, isOffline]);

  // Sync Queue with Backend when Network Returns
  useEffect(() => {
    if (!isOffline && pendingSyncCount > 0) {
      setSyncNotice({
        message: 'Connection restored — synchronizing location.',
        type: 'info',
      });
      LocationDB.getPendingLocations().then(async (pending) => {
        if (pending.length > 0) {
          try {
            const res = await fetch('/api/location/sync', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ points: pending, isEmergency: hasActiveEmergency }),
            });
            if (res.ok) {
              await LocationDB.markLocationsSynced(pending.map((p) => p.id!));
              refreshDBStats();
              setSyncNotice({
                message: 'Location synchronized successfully.',
                type: 'success',
              });
            }
          } catch {
            // Retain in local IndexedDB queue
          }
        }
      });
    }
  }, [isOffline, pendingSyncCount, hasActiveEmergency, refreshDBStats]);

  // =========================================================================
  // CORE HANDLER: Process New Real GPS Coordinate Point
  // =========================================================================
  const handleLocationUpdate = useCallback(
    async (loc: LocationData) => {
      onUpdateLocation(loc);
      setGpsStatus('ACTIVE');
      setGpsErrorMessage(null);
      setIsPermissionDenied(false);

      // Append to Movement Trail (capped at last 100 points)
      setMovementTrail((prev) => {
        const lastPoint = prev[prev.length - 1];
        if (lastPoint) {
          const dist = calculateDistanceMeters(lastPoint.lat, lastPoint.lng, loc.lat, loc.lng);
          if (dist < 0.5) return prev;
        }
        const updated = [...prev, { lat: loc.lat, lng: loc.lng, timestamp: loc.timestamp, accuracy: loc.accuracy }];
        return updated.slice(-100);
      });

      // Follow Me auto-pan
      if (followMeRef.current && leafletMapRef.current) {
        leafletMapRef.current.panTo([loc.lat, loc.lng], {
          animate: true,
          duration: 0.6,
        });
      }

      // Record point in IndexedDB
      const point: Omit<LocationPoint, 'id'> = {
        lat: loc.lat,
        lng: loc.lng,
        accuracy: loc.accuracy,
        altitude: loc.altitude || null,
        speed: loc.speed || null,
        heading: loc.heading || null,
        timestamp: loc.timestamp || Date.now(),
        isOffline,
        syncStatus: isOffline ? 'pending' : 'synced',
        address: loc.address,
        emergencyActive: hasActiveEmergency,
      };

      const pointId = await LocationDB.savePoint(point);

      if (isOffline) {
        setSyncNotice({
          message: 'Location saved locally — waiting for connection.',
          type: 'info',
        });
      } else {
        try {
          const res = await fetch('/api/location/sync', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              points: [{ ...point, id: pointId }],
              location: loc,
              isEmergency: hasActiveEmergency,
            }),
          });
          if (res.ok) {
            await LocationDB.markLocationsSynced([pointId]);
          }
        } catch {
          setSyncNotice({
            message: 'Location saved locally — waiting for connection.',
            type: 'warning',
          });
        }
      }
      refreshDBStats();
    },
    [isOffline, hasActiveEmergency, onUpdateLocation, refreshDBStats]
  );

  // Stop Running GPS Watchers
  const stopAllTracking = useCallback(() => {
    if (watchCleanupRef.current) {
      watchCleanupRef.current();
      watchCleanupRef.current = null;
    }
    if (demoIntervalRef.current) {
      clearInterval(demoIntervalRef.current);
      demoIntervalRef.current = null;
    }
    setGpsStatus('STOPPED');
  }, []);

  // =========================================================================
  // 1. REAL GPS TRACKING: navigator.geolocation.watchPosition()
  // =========================================================================
  const handleStartRealGPSTracking = useCallback(async () => {
    stopAllTracking();
    setIsDemoMode(false);
    setGpsStatus('ACQUIRING');
    setGpsErrorMessage(null);
    setIsPermissionDenied(false);

    try {
      // Step 1: Immediate real browser position
      const initialPos = await getRealBrowserPosition();
      handleLocationUpdate(initialPos);

      // Auto-center map on initial GPS lock
      if (leafletMapRef.current) {
        leafletMapRef.current.flyTo([initialPos.lat, initialPos.lng], 16, {
          animate: true,
          duration: 1.2,
        });
        leafletMapRef.current.invalidateSize();
      }

      // Step 2: Continuous Real Movement Tracking with watchPosition()
      const { stop } = watchRealBrowserLocation({
        onSuccess: (loc) => {
          handleLocationUpdate(loc);
        },
        onError: (errMsg, code) => {
          if (code === 1) {
            setIsPermissionDenied(true);
            setGpsStatus('DENIED');
          } else {
            setGpsStatus('ERROR');
          }
          setGpsErrorMessage(errMsg);
        },
      });

      watchCleanupRef.current = stop;
    } catch (err: any) {
      const errMsg = err?.message || 'Unable to determine your location. Check device location services.';
      if (errMsg.toLowerCase().includes('denied')) {
        setIsPermissionDenied(true);
        setGpsStatus('DENIED');
      } else {
        setGpsStatus('ERROR');
      }
      setGpsErrorMessage(errMsg);
    }
  }, [handleLocationUpdate, stopAllTracking]);

  // =========================================================================
  // 2. STOP LIVE LOCATION TRACKING
  // =========================================================================
  const handleStopLiveLocation = useCallback(() => {
    stopAllTracking();
    setSyncNotice({
      message: 'Live location tracking stopped.',
      type: 'info',
    });
  }, [stopAllTracking]);

  const handleRecenterMyLocation = useCallback(() => {
    if (location && leafletMapRef.current) {
      setFollowMe(true);
      leafletMapRef.current.flyTo([location.lat, location.lng], 16, { animate: true, duration: 1.0 });
    } else {
      handleStartRealGPSTracking();
    }
  }, [location, handleStartRealGPSTracking]);

  const handleFindNearestPolice = useCallback(() => {
    if (!location) return;
    const nearest = findNearestPoliceStation(location.lat, location.lng, displayedSafePlaces);
    if (nearest && leafletMapRef.current) {
      setSelectedEntity({ type: 'police', data: nearest });
      leafletMapRef.current.flyTo([nearest.lat, nearest.lng], 16, { animate: true, duration: 1.0 });
      setSyncNotice({
        message: `🚔 Nearest Police Station found: ${nearest.name} (${formatDistance(nearest.distanceMeters)})`,
        type: 'info',
      });
    }
  }, [location, displayedSafePlaces]);

  // =========================================================================
  // 3. DEMO MODE TOGGLE (Simulated coordinates strictly for demonstration)
  // =========================================================================
  const handleToggleDemoMode = useCallback(() => {
    stopAllTracking();

    if (!isDemoMode) {
      setIsDemoMode(true);
      setGpsStatus('ACTIVE');
      setGpsErrorMessage(null);
      setIsPermissionDenied(false);

      let curIdx = 0;
      handleLocationUpdate(DEMO_WAYPOINTS[0]);

      if (leafletMapRef.current) {
        leafletMapRef.current.flyTo([DEMO_WAYPOINTS[0].lat, DEMO_WAYPOINTS[0].lng], 16, {
          animate: true,
          duration: 1.0,
        });
        leafletMapRef.current.invalidateSize();
      }

      demoIntervalRef.current = setInterval(() => {
        curIdx = (curIdx + 1) % DEMO_WAYPOINTS.length;
        setDemoIndex(curIdx);
        handleLocationUpdate({
          ...DEMO_WAYPOINTS[curIdx],
          timestamp: Date.now(),
        });
      }, 3500);

      setSyncNotice({
        message: '🟡 DEMO LOCATION Active: Simulating movement waypoints for testing.',
        type: 'warning',
      });
    } else {
      setIsDemoMode(false);
      handleStartRealGPSTracking();
    }
  }, [isDemoMode, stopAllTracking, handleLocationUpdate, handleStartRealGPSTracking]);

  // Start continuous real GPS on initial mount
  useEffect(() => {
    handleStartRealGPSTracking();
    return () => {
      stopAllTracking();
    };
  }, []);

  // Tile layer URL resolution
  const getTileConfig = (style: string) => {
    if (style === 'streets') {
      return {
        url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
        subdomains: 'abc',
        attribution: '&copy; OpenStreetMap contributors',
      };
    }
    if (style === 'light') {
      return {
        url: 'https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png',
        subdomains: 'abcd',
        attribution: '&copy; OpenStreetMap contributors &copy; CARTO',
      };
    }
    return {
      url: 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png',
      subdomains: 'abcd',
      attribution: '&copy; OpenStreetMap contributors &copy; CARTO',
    };
  };

  // =========================================================================
  // LEAFLET MAP INITIALIZATION & REACTIVE UPDATES
  // =========================================================================
  useEffect(() => {
    if (!mapContainerRef.current) return;

    const initialLat = location?.lat || TELANGANA_BOUNDS.center.lat;
    const initialLng = location?.lng || TELANGANA_BOUNDS.center.lng;

    if (!leafletMapRef.current) {
      const map = L.map(mapContainerRef.current, {
        center: [initialLat, initialLng],
        zoom: 15,
        zoomControl: false,
        attributionControl: false,
        fadeAnimation: true,
        zoomAnimation: true,
        minZoom: 3,
      });

      const tileConfig = getTileConfig(mapTileStyle);
      const tileLayer = L.tileLayer(tileConfig.url, {
        maxZoom: 19,
        subdomains: tileConfig.subdomains,
      }).addTo(map);
      tileLayerRef.current = tileLayer;

      // Group Layer for resource markers
      const resourceGroup = L.layerGroup().addTo(map);
      resourceMarkersLayerRef.current = resourceGroup;

      map.on('dragstart', () => {
        setFollowMe(false);
      });

      leafletMapRef.current = map;

      setTimeout(() => map.invalidateSize(), 100);
      setTimeout(() => map.invalidateSize(), 300);
      setTimeout(() => map.invalidateSize(), 800);
    } else {
      if (tileLayerRef.current) {
        const tileConfig = getTileConfig(mapTileStyle);
        tileLayerRef.current.setUrl(tileConfig.url);
      }
    }

    const map = leafletMapRef.current;
    if (!map) return;

    const resizeObserver = new ResizeObserver(() => {
      if (leafletMapRef.current) {
        leafletMapRef.current.invalidateSize({ animate: false });
      }
    });
    if (mapContainerRef.current) {
      resizeObserver.observe(mapContainerRef.current);
    }

    // =======================================================================
    // 2. UPDATE 🔴 YOU ARE HERE USER MARKER
    // =======================================================================
    if (location) {
      const userMarkerHtml = `
        <div class="relative flex flex-col items-center select-none cursor-pointer">
          <div class="relative flex items-center justify-center">
            <div class="w-9 h-9 rounded-full ${
              isDemoMode ? 'bg-amber-500 shadow-amber-500/80' : 'bg-rose-600 shadow-rose-600/80'
            } border-2 border-white shadow-2xl flex items-center justify-center text-white transition-transform hover:scale-110">
              <svg class="w-4 h-4 fill-white" viewBox="0 0 24 24"><path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z"/></svg>
            </div>
            <div class="absolute -inset-3 rounded-full border-2 ${
              isDemoMode ? 'border-amber-400' : 'border-rose-500'
            } animate-ping pointer-events-none"></div>
          </div>
          <div class="mt-1 px-2 py-0.5 rounded ${
            isDemoMode
              ? 'bg-amber-950 border-amber-500 text-amber-200'
              : 'bg-rose-950/95 border-rose-500 text-rose-200'
          } border text-[10px] font-black uppercase font-mono tracking-wider shadow-2xl whitespace-nowrap">
            ${isDemoMode ? '🟡 DEMO LOCATION' : '🔴 YOU ARE HERE'}
          </div>
        </div>
      `;

      const userIcon = L.divIcon({
        className: 'user-live-marker',
        html: userMarkerHtml,
        iconSize: [44, 60],
        iconAnchor: [22, 22],
      });

      if (!userMarkerRef.current) {
        userMarkerRef.current = L.marker([location.lat, location.lng], { icon: userIcon, zIndexOffset: 1000 }).addTo(map);
      } else {
        userMarkerRef.current.setLatLng([location.lat, location.lng]);
        userMarkerRef.current.setIcon(userIcon);
      }

      // =====================================================================
      // 3. UPDATE GPS ACCURACY CIRCLE
      // =====================================================================
      const accuracyRadius = Math.max(5, location.accuracy || 10);
      if (!accuracyCircleRef.current) {
        accuracyCircleRef.current = L.circle([location.lat, location.lng], {
          radius: accuracyRadius,
          color: isDemoMode ? '#f59e0b' : '#f43f5e',
          weight: 2,
          fillColor: isDemoMode ? '#f59e0b' : '#f43f5e',
          fillOpacity: 0.15,
        }).addTo(map);
      } else {
        accuracyCircleRef.current.setLatLng([location.lat, location.lng]);
        accuracyCircleRef.current.setRadius(accuracyRadius);
        accuracyCircleRef.current.setStyle({
          color: isDemoMode ? '#f59e0b' : '#f43f5e',
          fillColor: isDemoMode ? '#f59e0b' : '#f43f5e',
        });
      }

      // =====================================================================
      // 4. UPDATE RECENT MOVEMENT TRAIL POLYLINE (Last 100 points)
      // =====================================================================
      if (showMovementTrail && movementTrail.length > 1) {
        const latLngs: L.LatLngTuple[] = movementTrail.map((p) => [p.lat, p.lng]);
        if (movementPolylineRef.current) {
          movementPolylineRef.current.setLatLngs(latLngs);
        } else {
          movementPolylineRef.current = L.polyline(latLngs, {
            color: isDemoMode ? '#f59e0b' : '#06b6d4',
            weight: 4,
            dashArray: '6, 8',
            opacity: 0.9,
          }).addTo(map);
        }
      } else if (!showMovementTrail && movementPolylineRef.current) {
        map.removeLayer(movementPolylineRef.current);
        movementPolylineRef.current = null;
      }
    }

    // =======================================================================
    // 5. POPULATE NEARBY SAFETY MARKERS (Guardians, Police, Hospital, Safe Havens)
    // =======================================================================
    if (resourceMarkersLayerRef.current) {
      resourceMarkersLayerRef.current.clearLayers();

      // 1. 🟢 VERIFIED GUARDIANS
      if (activeFilter === 'all' || activeFilter === 'guardians') {
        displayedGuardians.forEach((g) => {
          const guardianHtml = `
            <div class="relative flex flex-col items-center group cursor-pointer">
              <div class="w-8 h-8 rounded-full bg-emerald-600 border-2 border-white shadow-xl flex items-center justify-center text-white transition-transform hover:scale-110">
                <svg class="w-4 h-4 fill-white" viewBox="0 0 24 24"><path d="M12 1L3 5v6c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V5l-9-4zm-2 16l-4-4 1.41-1.41L10 14.17l6.59-6.59L18 9l-8 8z"/></svg>
              </div>
              <div class="mt-1 px-1.5 py-0.5 rounded bg-emerald-950/95 border border-emerald-500 text-[9px] font-bold text-emerald-200 font-mono shadow-lg whitespace-nowrap">
                🟢 GUARDIAN (${formatDistance(g.distanceMeters)})
              </div>
            </div>
          `;
          const guardianIcon = L.divIcon({
            className: 'guardian-marker',
            html: guardianHtml,
            iconSize: [36, 48],
            iconAnchor: [18, 18],
          });

          const marker = L.marker([g.lat, g.lng], { icon: guardianIcon });
          marker.on('click', () => {
            setSelectedEntity({ type: 'guardian', data: g });
            map.flyTo([g.lat, g.lng], 16, { animate: true, duration: 0.8 });
          });
          resourceMarkersLayerRef.current?.addLayer(marker);
        });
      }

      // 2. 🔵 POLICE 112, 🟡 HOSPITALS, 🟣 SAFE HAVENS
      displayedSafePlaces.forEach((sp) => {
        const isPolice = sp.type === 'police';
        const isHospital = sp.type === 'hospital';

        if (activeFilter === 'police' && !isPolice) return;
        if (activeFilter === 'hospital' && !isHospital) return;
        if (activeFilter === 'safe_places' && (isPolice || isHospital)) return;

        let bgColor = 'bg-purple-600';
        let borderColor = 'border-purple-500';
        let badgeText = '🟣 SAFE HAVEN';
        let badgeTextColor = 'text-purple-200';
        let badgeBgColor = 'bg-purple-950/95';
        let svgIcon = `<svg class="w-4 h-4 fill-white" viewBox="0 0 24 24"><path d="M12 3L2 12h3v8h6v-6h2v6h6v-8h3L12 3z"/></svg>`;

        if (isPolice) {
          bgColor = 'bg-blue-600';
          borderColor = 'border-blue-500';
          badgeText = '🔵 POLICE 112';
          badgeTextColor = 'text-blue-200';
          badgeBgColor = 'bg-blue-950/95';
          svgIcon = `<svg class="w-4 h-4 fill-white" viewBox="0 0 24 24"><path d="M12 2L4 5v6.09c0 5.05 3.41 9.76 8 10.91 4.59-1.15 8-5.86 8-10.91V5l-8-3zm1 14h-2v-2h2v2zm0-4h-2V7h2v5z"/></svg>`;
        } else if (isHospital) {
          bgColor = 'bg-amber-500';
          borderColor = 'border-amber-400';
          badgeText = '🟡 HOSPITAL ER';
          badgeTextColor = 'text-amber-200';
          badgeBgColor = 'bg-amber-950/95';
          svgIcon = `<svg class="w-4 h-4 fill-white" viewBox="0 0 24 24"><path d="M19 10.5h-5.5V5h-3v5.5H5v3h5.5V19h3v-5.5H19v-3z"/></svg>`;
        }

        const placeHtml = `
          <div class="relative flex flex-col items-center group cursor-pointer">
            <div class="w-8 h-8 rounded-full ${bgColor} border-2 border-white shadow-xl flex items-center justify-center text-white transition-transform hover:scale-110">
              ${svgIcon}
            </div>
            <div class="mt-1 px-1.5 py-0.5 rounded ${badgeBgColor} border ${borderColor} text-[9px] font-bold ${badgeTextColor} font-mono shadow-lg whitespace-nowrap">
              ${badgeText} (${formatDistance(sp.distanceMeters)})
            </div>
          </div>
        `;

        const placeIcon = L.divIcon({
          className: 'safe-place-marker',
          html: placeHtml,
          iconSize: [36, 48],
          iconAnchor: [18, 18],
        });

        const marker = L.marker([sp.lat, sp.lng], { icon: placeIcon });
        marker.on('click', () => {
          setSelectedEntity({
            type: isPolice ? 'police' : isHospital ? 'hospital' : 'safe_place',
            data: sp,
          });
          map.flyTo([sp.lat, sp.lng], 16, { animate: true, duration: 0.8 });
        });
        resourceMarkersLayerRef.current?.addLayer(marker);
      });
    }

    // 6. Draw active safe navigation route line if route geometry exists
    if (activeRouteGeometry && activeRouteGeometry.coordinates.length > 0) {
      const routePoints: L.LatLngTuple[] = activeRouteGeometry.coordinates;

      if (routePolylineRef.current) {
        routePolylineRef.current.setLatLngs(routePoints);
      } else {
        routePolylineRef.current = L.polyline(routePoints, {
          color: '#06b6d4',
          weight: 6,
          opacity: 0.95,
          lineJoin: 'round',
        }).addTo(map);
      }
    } else if (routePolylineRef.current) {
      map.removeLayer(routePolylineRef.current);
      routePolylineRef.current = null;
    }

    return () => {
      resizeObserver.disconnect();
    };
  }, [
    location,
    isDemoMode,
    activeFilter,
    displayedGuardians,
    displayedSafePlaces,
    mapTileStyle,
    activeRouteGeometry,
    movementTrail,
    showMovementTrail,
  ]);

  // Calculate Safest Route when activeRouteTarget changes
  useEffect(() => {
    if (!activeRouteTarget || !location) {
      setActiveRouteGeometry(null);
      return;
    }

    let isMounted = true;
    setIsCalculatingRoute(true);

    fetchSafestRoute(location.lat, location.lng, activeRouteTarget.lat, activeRouteTarget.lng)
      .then((geo) => {
        if (isMounted) {
          setActiveRouteGeometry(geo);
          setIsCalculatingRoute(false);
          // Fit map bounds to show full route
          if (leafletMapRef.current && geo.coordinates.length > 0) {
            const bounds = L.latLngBounds(geo.coordinates);
            leafletMapRef.current.fitBounds(bounds, { padding: [40, 40], animate: true });
          }
        }
      })
      .catch(() => {
        if (isMounted) setIsCalculatingRoute(false);
      });

    return () => {
      isMounted = false;
    };
  }, [activeRouteTarget, location]);

  // =========================================================================
  // ACTIONS: SEARCH, JUMP TO DISTRICT & OVERVIEW OF TELANGANA
  // =========================================================================
  const handleSearchSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!searchQuery.trim()) return;

    setIsSearching(true);
    const results = await searchTelanganaPlaces(searchQuery);
    setSearchResults(results);
    setIsSearching(false);
  };

  const handleSelectSearchResult = (result: any) => {
    setSearchResults([]);
    setSearchQuery(result.name);
    setFollowMe(false);

    if (leafletMapRef.current) {
      leafletMapRef.current.flyTo([result.lat, result.lng], 16, {
        animate: true,
        duration: 1.2,
      });

      // Remove previous search pin if any
      if (searchPinMarkerRef.current) {
        leafletMapRef.current.removeLayer(searchPinMarkerRef.current);
      }

      const searchPinHtml = `
        <div class="relative flex flex-col items-center select-none">
          <div class="w-8 h-8 rounded-full bg-cyan-500 border-2 border-white shadow-2xl flex items-center justify-center text-slate-950 font-black">
            <svg class="w-4 h-4 fill-slate-950" viewBox="0 0 24 24"><path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z"/></svg>
          </div>
          <div class="mt-1 px-2 py-0.5 rounded bg-slate-950 border border-cyan-400 text-[10px] font-bold text-cyan-200 font-mono shadow-xl whitespace-nowrap">
            📍 ${result.name}
          </div>
        </div>
      `;
      const pinIcon = L.divIcon({
        className: 'search-pin-marker',
        html: searchPinHtml,
        iconSize: [40, 50],
        iconAnchor: [20, 20],
      });

      searchPinMarkerRef.current = L.marker([result.lat, result.lng], { icon: pinIcon }).addTo(leafletMapRef.current);
    }
  };

  const handleSelectDistrict = (district: TelanganaDistrict) => {
    setSelectedDistrict(district);
    setShowDistrictModal(false);
    setFollowMe(false);

    if (leafletMapRef.current) {
      leafletMapRef.current.flyTo([district.lat, district.lng], 14, {
        animate: true,
        duration: 1.4,
      });
    }
  };

  const handleFitTelanganaBounds = () => {
    setFollowMe(false);
    if (leafletMapRef.current) {
      leafletMapRef.current.fitBounds(
        [
          [TELANGANA_BOUNDS.southWest.lat, TELANGANA_BOUNDS.southWest.lng],
          [TELANGANA_BOUNDS.northEast.lat, TELANGANA_BOUNDS.northEast.lng],
        ],
        { padding: [20, 20], animate: true }
      );
    }
  };

  // Center on real GPS location
  const handleCenterOnMyLocation = () => {
    setFollowMe(true);
    if (leafletMapRef.current && location) {
      leafletMapRef.current.flyTo([location.lat, location.lng], 16, {
        animate: true,
        duration: 1.0,
      });
      leafletMapRef.current.invalidateSize();
    } else {
      handleStartRealGPSTracking();
    }
  };

  const handleToggleFollowMe = () => {
    const next = !followMe;
    setFollowMe(next);
    if (next && leafletMapRef.current && location) {
      leafletMapRef.current.panTo([location.lat, location.lng], { animate: true });
    }
  };

  const handleZoomIn = () => {
    if (leafletMapRef.current) leafletMapRef.current.zoomIn();
  };
  const handleZoomOut = () => {
    if (leafletMapRef.current) leafletMapRef.current.zoomOut();
  };

  const accuracyInfo = location ? getAccuracyLevel(location.accuracy) : null;

  const filteredDistricts = useMemo(() => {
    if (!districtSearchTerm.trim()) return TELANGANA_DISTRICTS;
    const term = districtSearchTerm.toLowerCase();
    return TELANGANA_DISTRICTS.filter(
      (d) =>
        d.name.toLowerCase().includes(term) ||
        d.teluguName.includes(term) ||
        d.headquarters.toLowerCase().includes(term)
    );
  }, [districtSearchTerm]);

  return (
    <div className="max-w-6xl mx-auto px-4 py-4 space-y-4">
      {/* 1. Emergency Mode Active Banner */}
      {hasActiveEmergency && (
        <div className="p-4 rounded-3xl bg-rose-950/90 border-2 border-rose-500/80 flex flex-col sm:flex-row items-center justify-between gap-3 animate-pulse-intense shadow-2xl shadow-rose-950/80">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-rose-600 text-white flex items-center justify-center shrink-0 shadow-lg">
              <ShieldAlert className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-rose-400 animate-ping" />
                <h4 className="text-sm font-black text-rose-100 uppercase tracking-wider font-mono">
                  🔴 LIVE EMERGENCY BROADCAST ACTIVE (TELANGANA 112)
                </h4>
              </div>
              <p className="text-xs text-rose-200">
                Encrypted GPS broadcast active strictly for your Trusted Contacts, Verified Guardians & TS Police 112 Dispatch.
              </p>
            </div>
          </div>
          {onImSafe && (
            <button
              onClick={onImSafe}
              className="px-4 py-2 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs shadow-xl active:scale-95 transition-transform whitespace-nowrap cursor-pointer"
            >
              🛑 I'M SAFE (Stop Live Broadcast)
            </button>
          )}
        </div>
      )}

      {/* 2. Top Header & Primary Controls */}
      <div className="p-4 sm:p-5 rounded-3xl glass-panel-elevated border border-slate-800 space-y-4 shadow-xl">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="font-black text-xl text-white tracking-tight">SafeAI Telangana State Live GPS Map</h1>
              {isDemoMode ? (
                <span className="px-3 py-1 rounded-full text-xs font-mono font-black bg-amber-950 border border-amber-500 text-amber-300 flex items-center gap-1.5 shadow-md">
                  <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
                  <span>🟡 DEMO LOCATION</span>
                </span>
              ) : gpsStatus === 'ACTIVE' ? (
                <span className="px-3 py-1 rounded-full text-xs font-mono font-black bg-emerald-950 border border-emerald-500 text-emerald-300 flex items-center gap-1.5 shadow-md">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
                  <span>🟢 REAL GPS ACTIVE</span>
                </span>
              ) : gpsStatus === 'ACQUIRING' ? (
                <span className="px-3 py-1 rounded-full text-xs font-mono font-black bg-cyan-950 border border-cyan-500 text-cyan-300 animate-pulse">
                  🟡 ACQUIRING SATELLITE FIX...
                </span>
              ) : gpsStatus === 'DENIED' ? (
                <span className="px-3 py-1 rounded-full text-xs font-mono font-black bg-rose-950 border border-rose-500 text-rose-300">
                  🔴 LOCATION PERMISSION DENIED
                </span>
              ) : gpsStatus === 'ERROR' ? (
                <span className="px-3 py-1 rounded-full text-xs font-mono font-black bg-rose-950 border border-rose-500 text-rose-300">
                  🔴 GPS ERROR
                </span>
              ) : (
                <span className="px-3 py-1 rounded-full text-xs font-mono font-black bg-slate-800 border border-slate-700 text-slate-400">
                  ⚪ GPS STOPPED
                </span>
              )}

              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono font-bold bg-cyan-950 text-cyan-300 border border-cyan-700/60">
                33 Districts Covered
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-1">
              {isDemoMode
                ? 'Simulating movement waypoints across Telangana for testing and hackathon review.'
                : 'Continuous GPS tracking across all 33 Telangana districts via navigator.geolocation.watchPosition().'}
            </p>
          </div>

          {/* Primary Action Buttons */}
          <div className="flex items-center gap-2 flex-wrap">
            <button
              id="btn-get-my-location"
              onClick={handleStartRealGPSTracking}
              className={`px-4 py-2.5 rounded-2xl font-black text-xs flex items-center gap-2 shadow-lg active:scale-95 transition-all cursor-pointer ${
                gpsStatus === 'ACTIVE' && !isDemoMode
                  ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow-emerald-500/25'
                  : 'bg-cyan-500 hover:bg-cyan-400 text-slate-950 shadow-cyan-500/25'
              }`}
            >
              <Navigation className="w-4 h-4" />
              <span>📍 {gpsStatus === 'ACTIVE' && !isDemoMode ? 'LIVE LOCATION ACTIVE' : 'SHOW MY LIVE LOCATION'}</span>
            </button>

            <button
              id="btn-stop-live-location"
              onClick={handleStopLiveLocation}
              disabled={gpsStatus === 'STOPPED' || gpsStatus === 'IDLE'}
              className="px-3.5 py-2.5 rounded-2xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-rose-400 font-black text-xs flex items-center gap-1.5 active:scale-95 transition-all disabled:opacity-40 cursor-pointer"
            >
              <Square className="w-3.5 h-3.5 fill-rose-400" />
              <span>🛑 STOP LIVE LOCATION</span>
            </button>

            <button
              id="btn-toggle-demo-mode"
              onClick={handleToggleDemoMode}
              className={`px-3.5 py-2.5 rounded-2xl text-xs font-black flex items-center gap-1.5 border transition-all active:scale-95 cursor-pointer ${
                isDemoMode
                  ? 'bg-amber-500 text-slate-950 border-amber-400 shadow-lg shadow-amber-500/20'
                  : 'bg-slate-900 hover:bg-slate-800 text-amber-300 border-amber-500/40'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>🎬 {isDemoMode ? 'SWITCH TO REAL GPS' : 'DEMO MODE'}</span>
            </button>

            {!hasActiveEmergency && (
              <button
                id="btn-map-sos-trigger"
                onClick={onTriggerEmergency}
                className="px-3.5 py-2.5 rounded-2xl bg-rose-600 hover:bg-rose-500 text-white font-black text-xs flex items-center gap-1.5 shadow-lg shadow-rose-600/30 active:scale-95 transition-all cursor-pointer"
              >
                <AlertTriangle className="w-4 h-4" />
                <span>🚨 I FEEL UNSAFE</span>
              </button>
            )}
          </div>
        </div>

        {/* 3. Place Search & District Switcher Bar for Telangana */}
        <div className="flex flex-col md:flex-row items-stretch md:items-center gap-2 pt-2">
          {/* Search Form */}
          <form onSubmit={handleSearchSubmit} className="relative flex-1">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search any place in Telangana (e.g. Warangal, Hanamkonda, Karimnagar, Gachibowli)..."
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  if (e.target.value.length > 2) {
                    searchTelanganaPlaces(e.target.value).then(setSearchResults);
                  } else {
                    setSearchResults([]);
                  }
                }}
                className="w-full pl-10 pr-24 py-2.5 rounded-2xl bg-slate-900/90 border border-slate-700 text-white placeholder-slate-500 text-xs focus:outline-none focus:border-cyan-500 transition-colors"
              />
              <button
                type="submit"
                disabled={isSearching}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 px-3 py-1.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs cursor-pointer disabled:opacity-50"
              >
                {isSearching ? 'Searching...' : 'Search'}
              </button>
            </div>

            {/* Live Search Autocomplete Dropdown */}
            {searchResults.length > 0 && (
              <div className="absolute top-full left-0 right-0 mt-1.5 z-50 bg-slate-900/95 border border-cyan-500/50 rounded-2xl shadow-2xl overflow-hidden max-h-64 overflow-y-auto">
                <div className="p-2 border-b border-slate-800 text-[10px] uppercase font-bold text-slate-400 flex justify-between items-center">
                  <span>Telangana Locations Found</span>
                  <button
                    type="button"
                    onClick={() => setSearchResults([])}
                    className="text-slate-400 hover:text-white"
                  >
                    ✕
                  </button>
                </div>
                {searchResults.map((r, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => handleSelectSearchResult(r)}
                    className="w-full text-left p-3 hover:bg-slate-800/90 border-b border-slate-800/50 flex items-start gap-2.5 transition-colors cursor-pointer"
                  >
                    <MapPin className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
                    <div>
                      <strong className="text-white text-xs block">{r.name}</strong>
                      <span className="text-[11px] text-slate-400 line-clamp-1">{r.displayName}</span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </form>

          {/* Quick Telangana District Modal Trigger */}
          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowDistrictModal(true)}
              className="px-3.5 py-2.5 rounded-2xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-cyan-300 font-bold text-xs flex items-center gap-2 shrink-0 transition-colors cursor-pointer"
            >
              <Building2 className="w-4 h-4" />
              <span>{selectedDistrict ? `${selectedDistrict.name}` : '33 Districts'}</span>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
            </button>

            {/* Whole Telangana State View Button */}
            <button
              onClick={handleFitTelanganaBounds}
              className="px-3.5 py-2.5 rounded-2xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 font-bold text-xs flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer"
              title="Fit Entire Telangana State Boundary"
            >
              <MapIcon className="w-4 h-4 text-cyan-400" />
              <span className="hidden sm:inline">Telangana State View</span>
            </button>
          </div>
        </div>

        {/* 4. GPS Telemetry Grid: Latitude, Longitude, Accuracy, Last Updated */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 pt-1">
          <div className="p-3 rounded-2xl bg-slate-900/90 border border-slate-800">
            <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider block">Latitude</span>
            <p className="text-sm font-black font-mono text-white mt-0.5">
              {location ? `${location.lat.toFixed(6)}° N` : 'Awaiting GPS...'}
            </p>
            <span className="text-[10px] text-slate-500 font-mono">
              {isDemoMode ? 'Simulated Demo' : 'Real GPS hardware fix'}
            </span>
          </div>

          <div className="p-3 rounded-2xl bg-slate-900/90 border border-slate-800">
            <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider block">Longitude</span>
            <p className="text-sm font-black font-mono text-white mt-0.5">
              {location ? `${location.lng.toFixed(6)}° E` : 'Awaiting GPS...'}
            </p>
            <span className="text-[10px] text-slate-500 font-mono">
              {isDemoMode ? 'Simulated Demo' : 'Real GPS hardware fix'}
            </span>
          </div>

          <div className="p-3 rounded-2xl bg-slate-900/90 border border-slate-800">
            <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider block">GPS Accuracy</span>
            <p className="text-sm font-black font-mono text-white mt-0.5">
              {location ? `±${Math.round(location.accuracy)} meters` : '—'}
            </p>
            <span className={`text-[10px] font-bold ${accuracyInfo?.color || 'text-slate-500'}`}>
              {accuracyInfo?.label || 'coords.accuracy'}
            </span>
          </div>

          <div className="p-3 rounded-2xl bg-slate-900/90 border border-slate-800">
            <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider block">Last Updated</span>
            <p className="text-sm font-black font-mono text-cyan-300 mt-0.5">
              {location ? new Date(location.timestamp).toLocaleTimeString() : '—'}
            </p>
            <span className="text-[10px] font-mono text-slate-400">{lastUpdatedRelative}</span>
          </div>
        </div>
      </div>

      {/* 5. GPS Receiver vs Cloud Data Uplink Breakdown */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="p-3.5 rounded-2xl glass-panel border border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-cyan-500/20 text-cyan-300 flex items-center justify-center shrink-0">
              <Radio className="w-5 h-5" />
            </div>
            <div>
              <span className="text-[10px] text-slate-400 font-semibold uppercase tracking-wider">Device GPS Receiver</span>
              <p className="text-xs font-black text-white">
                {gpsStatus === 'ACTIVE'
                  ? 'GPS: 🟢 ACTIVE (Satellite Fix)'
                  : gpsStatus === 'ACQUIRING'
                  ? 'GPS: 🟡 ACQUIRING FIX'
                  : 'GPS: 🔴 STOPPED'}
              </p>
              <p className="text-[10px] text-slate-400 mt-0.5">Continuous position updates anywhere in Telangana.</p>
            </div>
          </div>
        </div>

        <div className="p-3.5 rounded-2xl glass-panel border border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div
              className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
                !isOffline ? 'bg-emerald-500/20 text-emerald-300' : 'bg-rose-500/20 text-rose-300'
              }`}
            >
              {!isOffline ? <Wifi className="w-5 h-5" /> : <WifiOff className="w-5 h-5" />}
            </div>
            <div>
              <span className="text-[10px] text-slate-400 font-semibold uppercase tracking-wider">Cloud Data Uplink</span>
              <p className="text-xs font-black text-white">
                {!isOffline ? 'Internet: 🟢 ONLINE' : 'Internet: 🔴 OFFLINE'}
              </p>
              <p className="text-[10px] text-slate-400 mt-0.5">
                {isOffline ? 'Location: "SAVED LOCALLY" in IndexedDB' : 'Uplink active to TS Police 112 & Guardians'}
              </p>
            </div>
          </div>
          <button
            onClick={onToggleOffline}
            className="px-2.5 py-1 rounded-xl bg-slate-800 hover:bg-slate-700 text-[10px] font-bold text-cyan-300 border border-slate-700 shrink-0 cursor-pointer"
          >
            {isOffline ? 'Go Online' : 'Simulate Offline'}
          </button>
        </div>
      </div>

      {/* 6. Permission Denied Recovery Notice */}
      {isPermissionDenied && (
        <div className="p-4 rounded-3xl bg-rose-950/90 border-2 border-rose-500/80 space-y-3 text-xs text-rose-200 shadow-2xl">
          <div className="flex items-center gap-2.5 font-black text-rose-100 text-sm">
            <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0" />
            <span>Location permission denied. Please enable location access for this website in your browser settings.</span>
          </div>
          <div className="p-3.5 rounded-2xl bg-slate-950/90 border border-rose-500/40 space-y-2">
            <p className="font-bold text-white">How to enable location access for Telangana Map:</p>
            <ul className="list-disc list-inside space-y-1.5 text-slate-300 text-[11px]">
              <li><strong>Chrome / Edge / Brave:</strong> Click the padlock / tune icon (🔒) on the left of the URL bar, toggle <strong>Location</strong> to <em>Allow</em>, and reload.</li>
              <li><strong>Safari (iOS / macOS):</strong> Open Settings &gt; Safari &gt; Location &gt; Choose <em>Allow</em>.</li>
              <li><strong>Android:</strong> Settings &gt; Site settings &gt; Location &gt; Set to Allowed.</li>
            </ul>
          </div>
          <div className="flex items-center gap-2 pt-1">
            <button
              onClick={handleStartRealGPSTracking}
              className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-black text-xs flex items-center gap-1.5 shadow-md cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Retry Permission Request</span>
            </button>
            <button
              onClick={handleToggleDemoMode}
              className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-amber-300 font-bold text-xs cursor-pointer"
            >
              Switch to Demo Mode
            </button>
          </div>
        </div>
      )}

      {/* 7. Local Storage Sync Status Banner */}
      {syncNotice && (
        <div
          className={`p-3.5 rounded-2xl border text-xs font-medium flex items-center justify-between gap-3 transition-all ${
            syncNotice.type === 'success'
              ? 'bg-emerald-950/70 border-emerald-500/50 text-emerald-200'
              : syncNotice.type === 'warning'
              ? 'bg-amber-950/70 border-amber-500/50 text-amber-200'
              : 'bg-cyan-950/70 border-cyan-500/50 text-cyan-200'
          }`}
        >
          <div className="flex items-center gap-2.5">
            {syncNotice.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : syncNotice.type === 'warning' ? (
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
            ) : (
              <Database className="w-4 h-4 text-cyan-400 shrink-0" />
            )}
            <span className="font-semibold">{syncNotice.message}</span>
          </div>
          <button
            onClick={() => setSyncNotice(null)}
            className="text-slate-400 hover:text-white text-xs px-2 py-0.5 font-bold cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* 8. Filter Pills & Map View Options */}
      <div className="flex items-center justify-between gap-2 overflow-x-auto pb-1 scrollbar-none">
        <div className="flex items-center gap-1.5">
          {[
            { id: 'all', label: 'All Telangana Markers' },
            { id: 'police', label: '🔵 Police 112' },
            { id: 'hospital', label: '🟡 Hospital ER' },
            { id: 'guardians', label: '🟢 Verified Guardians' },
            { id: 'safe_places', label: '🟣 Safe Havens & TSRTC' },
          ].map((f) => (
            <button
              key={f.id}
              onClick={() => {
                setActiveFilter(f.id as any);
                setSelectedEntity(null);
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all flex items-center gap-1.5 cursor-pointer ${
                activeFilter === f.id
                  ? 'bg-cyan-500 text-slate-950 shadow-md shadow-cyan-500/20'
                  : 'bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-800'
              }`}
            >
              <span>{f.label}</span>
            </button>
          ))}
        </div>

        {/* Map Tile Style Selector */}
        <div className="flex items-center gap-1 bg-slate-900 p-1 rounded-xl border border-slate-800 shrink-0">
          <button
            onClick={() => setMapTileStyle('dark')}
            className={`px-2.5 py-1 rounded-lg text-[10px] font-bold cursor-pointer transition-colors ${
              mapTileStyle === 'dark' ? 'bg-cyan-500 text-slate-950 font-black' : 'text-slate-400 hover:text-white'
            }`}
          >
            Dark
          </button>
          <button
            onClick={() => setMapTileStyle('streets')}
            className={`px-2.5 py-1 rounded-lg text-[10px] font-bold cursor-pointer transition-colors ${
              mapTileStyle === 'streets' ? 'bg-cyan-500 text-slate-950 font-black' : 'text-slate-400 hover:text-white'
            }`}
          >
            Streets (OSM)
          </button>
          <button
            onClick={() => setMapTileStyle('light')}
            className={`px-2.5 py-1 rounded-lg text-[10px] font-bold cursor-pointer transition-colors ${
              mapTileStyle === 'light' ? 'bg-cyan-500 text-slate-950 font-black' : 'text-slate-400 hover:text-white'
            }`}
          >
            Light
          </button>
        </div>
      </div>

      {/* 9. GOOGLE MAPS STYLE INTERACTIVE MAP STAGE FOR TELANGANA */}
      <div className="relative w-full h-[500px] sm:h-[560px] rounded-3xl bg-[#0b1120] border-2 border-cyan-500/40 overflow-hidden shadow-2xl">
        <div
          ref={mapContainerRef}
          className="w-full h-full z-0"
          style={{ width: '100%', height: '100%', minHeight: '500px' }}
        />

        {/* Floating Map Controls (Top Right) */}
        <div className="absolute top-3 right-3 z-10 flex flex-col gap-2 items-end">
          {/* 1. 📍 FOLLOW ME TOGGLE BUTTON */}
          <button
            id="btn-toggle-follow-me"
            onClick={handleToggleFollowMe}
            className={`px-3 py-2 rounded-2xl font-black text-xs shadow-2xl border flex items-center gap-1.5 active:scale-95 transition-all cursor-pointer ${
              followMe
                ? 'bg-cyan-500 text-slate-950 border-cyan-300 shadow-cyan-500/30'
                : 'glass-panel-elevated hover:bg-slate-800 text-slate-300 border-slate-700'
            }`}
            title="When active, keeps your location automatically centered as you move across Telangana"
          >
            <Compass className={`w-4 h-4 ${followMe ? 'text-slate-950 animate-spin' : 'text-cyan-400'}`} style={{ animationDuration: '6s' }} />
            <span className="font-mono text-[11px]">{followMe ? '📍 FOLLOW ME: ON' : '📍 FOLLOW ME: OFF'}</span>
          </button>

          {/* 2. 📍 MY LOCATION RECENTER BUTTON */}
          <button
            id="btn-center-on-my-location"
            onClick={handleCenterOnMyLocation}
            disabled={!location}
            className="p-2.5 sm:px-3 sm:py-2 rounded-2xl glass-panel-elevated hover:bg-slate-800 text-white font-bold text-xs shadow-2xl border border-cyan-500/60 flex items-center gap-1.5 active:scale-95 transition-all disabled:opacity-50 cursor-pointer"
            title="Immediately center map on my current real GPS position in Telangana"
          >
            <Navigation className="w-4 h-4 text-cyan-400" />
            <span className="hidden sm:inline font-black text-[11px]">📍 MY LOCATION</span>
          </button>

          {/* 3. ZOOM IN & ZOOM OUT CONTROLS */}
          <div className="flex flex-col rounded-2xl glass-panel-elevated border border-cyan-500/40 shadow-2xl overflow-hidden">
            <button
              onClick={handleZoomIn}
              className="p-2.5 hover:bg-slate-800 text-white hover:text-cyan-300 font-bold border-b border-slate-800 transition-colors flex items-center justify-center cursor-pointer active:bg-slate-700"
              title="Zoom In"
              aria-label="Zoom In"
            >
              <Plus className="w-4 h-4" />
            </button>
            <button
              onClick={handleZoomOut}
              className="p-2.5 hover:bg-slate-800 text-white hover:text-cyan-300 font-bold transition-colors flex items-center justify-center cursor-pointer active:bg-slate-700"
              title="Zoom Out"
              aria-label="Zoom Out"
            >
              <Minus className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Floating Real GPS Telemetry & Current Area Pill (Top Left) */}
        {location && (
          <div className="absolute top-3 left-3 z-10 glass-panel-elevated rounded-2xl p-3 text-xs space-y-2 max-w-sm border border-cyan-500/50 shadow-2xl">
            <div className="flex items-center justify-between gap-3">
              <span className="font-black text-white text-[11px] uppercase tracking-wider flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-rose-400 shrink-0 animate-pulse" />
                <span>{isDemoMode ? 'Telangana Demo Point' : 'Telangana Real GPS'}</span>
              </span>
              <span className="text-[10px] font-mono text-cyan-300 font-bold">±{Math.round(location.accuracy)}m</span>
            </div>

            <div className="p-2 rounded-xl bg-slate-900/90 border border-slate-800 space-y-1">
              <span className="text-[10px] font-mono font-bold text-slate-400 block uppercase">📍 CURRENT AREA / PLACE</span>
              <p className="text-xs font-black text-cyan-200 line-clamp-1">{currentPlaceName}</p>
            </div>

            <div className="font-mono text-[11px] text-slate-300 flex items-center justify-between gap-2">
              <div>
                <span className="text-slate-400">Lat:</span> <strong className="text-white">{location.lat.toFixed(6)}° N</strong>
              </div>
              <div>
                <span className="text-slate-400">Lng:</span> <strong className="text-white">{location.lng.toFixed(6)}° E</strong>
              </div>
            </div>

            <button
              id="btn-find-nearest-police"
              onClick={handleFindNearestPolice}
              className="w-full py-2 px-3 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white font-black text-xs flex items-center justify-center gap-2 shadow-lg shadow-blue-500/20 active:scale-95 transition-all cursor-pointer"
            >
              <Shield className="w-3.5 h-3.5" />
              <span>🚔 FIND NEAREST POLICE</span>
            </button>
          </div>
        )}

        {/* Active Safest Route Overlay Banner (When route calculation is active) */}
        {activeRouteGeometry && activeRouteTarget && (
          <div className="absolute top-16 left-3 right-16 z-10 glass-panel-elevated rounded-2xl p-3 border-2 border-cyan-400 shadow-2xl flex items-center justify-between gap-2 max-w-md">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-cyan-500 text-slate-950 flex items-center justify-center font-black shrink-0">
                <Route className="w-4 h-4" />
              </div>
              <div>
                <span className="text-[10px] font-mono font-black text-cyan-300 uppercase tracking-wider block">
                  🛡️ SAFEST ROAD ROUTE ACTIVE
                </span>
                <p className="text-xs font-bold text-white line-clamp-1">{activeRouteTarget.name}</p>
                <p className="text-[10px] text-slate-300 font-mono">
                  {activeRouteGeometry.summary} • Well-lit avenues & CCTV protected
                </p>
              </div>
            </div>
            <button
              onClick={() => {
                setActiveRouteTarget(null);
                setActiveRouteGeometry(null);
              }}
              className="px-2 py-1 rounded-lg bg-slate-800 text-rose-300 hover:text-rose-200 text-xs font-bold shrink-0 cursor-pointer"
            >
              Clear
            </button>
          </div>
        )}

        {/* Bottom Legend & Movement Trail Bar */}
        <div className="absolute bottom-3 left-3 right-3 z-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 p-2.5 rounded-2xl glass-panel-elevated border border-slate-800 text-[11px]">
          <div className="flex items-center gap-3 flex-wrap text-slate-300">
            <span className="flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-pulse" />
              <strong className="text-white">🔴 You</strong>
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-full bg-blue-500" />
              <span>🔵 Police 112</span>
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
              <span>🟡 Hospital</span>
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
              <span>🟢 Guardian</span>
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-full bg-purple-400" />
              <span>🟣 Safe Place</span>
            </span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              onClick={() => setShowMovementTrail(!showMovementTrail)}
              className="text-cyan-400 font-bold hover:underline text-[11px] flex items-center gap-1 cursor-pointer"
            >
              <Footprints className="w-3.5 h-3.5" />
              <span>Movement trail ({movementTrail.length} pts)</span>
            </button>
            <button
              onClick={() => setShowHistoryModal(true)}
              className="text-slate-400 font-bold hover:underline text-[11px] cursor-pointer"
            >
              IndexedDB ({totalRecordedPoints} pts)
            </button>
          </div>
        </div>
      </div>
        {/* 10. FIND NEARBY HELP (Ranked by Real GPS Distance) */}
      <div className="p-4 sm:p-5 rounded-3xl glass-panel-elevated border border-slate-800 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-2xl bg-cyan-500/20 text-cyan-300 flex items-center justify-center font-black">
              <Navigation2 className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-black text-sm text-white uppercase tracking-wider">
                🛡️ Nearby Help & Safe Havens (Ranked by Distance)
              </h2>
              <p className="text-xs text-slate-400">
                Calculated dynamically from your live coordinates using OpenStreetMap Overpass & Verified Guardian registry.
              </p>
            </div>
            <span className="text-xs font-mono font-bold text-cyan-300">
              {location ? `GPS Lat ${location.lat.toFixed(4)}, Lng ${location.lng.toFixed(4)}` : 'Awaiting GPS...'}
            </span>
          </div>
        </div>

        <div className="p-2.5 rounded-xl bg-blue-950/40 border border-blue-500/30 text-[11px] text-blue-200 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="text-sm">ℹ️</span>
            <span><strong>Police Station Info:</strong> Police station found nearby. Emergency information prepared for authorized response.</span>
          </div>
          <button
            onClick={handleFindNearestPolice}
            className="px-3 py-1 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs shrink-0 cursor-pointer"
          >
            🚔 Nearest Police
          </button>
        </div>

        {rankedNearbyHelp.length === 0 ? (
          <div className="p-4 rounded-2xl bg-slate-900/90 border border-slate-800 text-center text-xs text-slate-400 font-medium">
            No nearby places available.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 pt-1">
          {rankedNearbyHelp.map((item) => {
            const isPolice = item.type === 'police';
            const isHospital = item.type === 'hospital';
            const isGuardian = item.type === 'guardian';

            return (
              <div
                key={item.id}
                className="p-3.5 rounded-2xl bg-slate-900/90 border border-slate-800 hover:border-cyan-500/50 transition-all flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <div
                        className={`w-7 h-7 rounded-xl flex items-center justify-center text-white text-xs ${
                          isPolice
                            ? 'bg-blue-600'
                            : isHospital
                            ? 'bg-amber-500'
                            : isGuardian
                            ? 'bg-emerald-600'
                            : 'bg-purple-600'
                        }`}
                      >
                        {isPolice ? (
                          <Shield className="w-3.5 h-3.5" />
                        ) : isHospital ? (
                          <Cross className="w-3.5 h-3.5" />
                        ) : isGuardian ? (
                          <UserCheck className="w-3.5 h-3.5" />
                        ) : (
                          <Building2 className="w-3.5 h-3.5" />
                        )}
                      </div>
                      <span
                        className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-full ${
                          isPolice
                            ? 'bg-blue-950 text-blue-300 border border-blue-600/40'
                            : isHospital
                            ? 'bg-amber-950 text-amber-300 border border-amber-600/40'
                            : isGuardian
                            ? 'bg-emerald-950 text-emerald-300 border border-emerald-600/40'
                            : 'bg-purple-950 text-purple-300 border border-purple-600/40'
                        }`}
                      >
                        {isPolice
                          ? '🔵 Police 112'
                          : isHospital
                          ? '🟡 Hospital ER'
                          : isGuardian
                          ? '🟢 Verified Guardian'
                          : '🟣 Safe Place'}
                      </span>
                    </div>

                    <span className="font-mono text-xs font-black text-cyan-300">
                      {formatDistance(item.distanceMeters)}
                    </span>
                  </div>

                  <h3 className="font-bold text-xs text-white mt-2 line-clamp-1">{item.name}</h3>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    ETA: {formatWalkingTime(item.distanceMeters)}
                  </p>
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <a
                    href={`tel:${item.phone.split('/')[0].trim()}`}
                    className="flex-1 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-[11px] flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <PhoneCall className="w-3 h-3 text-cyan-400" />
                    <span>Call</span>
                  </a>

                  <button
                    onClick={() => {
                      setActiveRouteTarget(item.data);
                      setSelectedEntity({ type: item.type, data: item.data });
                    }}
                    className="flex-1 py-1.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-black text-[11px] flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Route className="w-3 h-3" />
                    <span>Safest Route</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
        )}
      </div>

      {/* 11. Selected Marker Info Card / Sheet */}
      {selectedEntity && (
        <div className="p-4 sm:p-5 rounded-3xl glass-panel-elevated border-2 border-cyan-500/60 space-y-3 shadow-2xl">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <div
                className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 text-white shadow-lg ${
                  selectedEntity.type === 'police'
                    ? 'bg-blue-600'
                    : selectedEntity.type === 'hospital'
                    ? 'bg-amber-500'
                    : selectedEntity.type === 'guardian'
                    ? 'bg-emerald-600'
                    : 'bg-purple-600'
                }`}
              >
                {selectedEntity.type === 'police' ? (
                  <Shield className="w-6 h-6" />
                ) : selectedEntity.type === 'hospital' ? (
                  <Cross className="w-6 h-6" />
                ) : selectedEntity.type === 'guardian' ? (
                  <UserCheck className="w-6 h-6" />
                ) : (
                  <Building2 className="w-6 h-6" />
                )}
              </div>

              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="font-extrabold text-base text-white">{selectedEntity.data.name}</h3>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold ${
                      selectedEntity.type === 'police'
                        ? 'bg-blue-950 text-blue-300 border border-blue-500/40'
                        : selectedEntity.type === 'hospital'
                        ? 'bg-amber-950 text-amber-300 border border-amber-500/40'
                        : selectedEntity.type === 'guardian'
                        ? 'bg-emerald-950 text-emerald-300 border border-emerald-500/40'
                        : 'bg-purple-950 text-purple-300 border border-purple-500/40'
                    }`}
                  >
                    {selectedEntity.type === 'police'
                      ? '🔵 Police 112 Helpdesk'
                      : selectedEntity.type === 'hospital'
                      ? '🟡 24/7 Hospital ER'
                      : selectedEntity.type === 'guardian'
                      ? '🟢 Verified Civilian Guardian'
                      : '🟣 24/7 Safe Haven'}
                  </span>
                </div>

                <p className="text-xs text-slate-300 mt-1">
                  {'address' in selectedEntity.data ? selectedEntity.data.address : (selectedEntity.data as Guardian).bio}
                </p>

                <div className="flex items-center gap-3 mt-2 text-xs font-mono">
                  <span className="text-cyan-300 font-bold flex items-center gap-1">
                    <Navigation2 className="w-3.5 h-3.5" />
                    <span>{formatDistance(selectedEntity.data.distanceMeters)} away</span>
                  </span>
                  <span className="text-slate-400">•</span>
                  <span className="text-emerald-400 font-bold">
                    {formatWalkingTime(selectedEntity.data.distanceMeters)}
                  </span>
                </div>
              </div>
            </div>

            <button
              onClick={() => setSelectedEntity(null)}
              className="text-slate-400 hover:text-white p-1 rounded-lg text-sm cursor-pointer"
            >
              ✕
            </button>
          </div>

          <div className="flex items-center gap-2 pt-1 flex-wrap">
            <a
              href={`tel:${selectedEntity.data.phone.split('/')[0].trim()}`}
              className="px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-black text-xs flex items-center gap-1.5 shadow-md active:scale-95"
            >
              <PhoneCall className="w-3.5 h-3.5" />
              <span>Call ({selectedEntity.data.phone.split('/')[0].trim()})</span>
            </a>

            <button
              onClick={() => setActiveRouteTarget(selectedEntity.data)}
              className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-cyan-500/40 font-black text-xs flex items-center gap-1.5 active:scale-95 cursor-pointer"
            >
              <Route className="w-3.5 h-3.5" />
              <span>🛡️ Find Safest Route</span>
            </button>
          </div>
        </div>
      )}

      {/* 12. Privacy Guarantee Box */}
      <div className="glass-panel rounded-2xl p-4 border border-cyan-500/30 space-y-3">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-cyan-500/20 text-cyan-300 flex items-center justify-center">
            <Lock className="w-4 h-4" />
          </div>
          <div>
            <h3 className="font-extrabold text-sm text-white">
              🔐 Location Sharing Privacy Protocol (Telangana State Protected)
            </h3>
            <p className="text-xs text-slate-400">
              Continuous GPS coordinates are encrypted and accessible strictly to authorized emergency responders.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
          <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-800 space-y-1">
            <span className="text-slate-300 font-bold">Trusted Contacts</span>
            <p className="text-[11px] text-slate-400">{contacts.length} verified contacts in your safety circle.</p>
          </div>
          <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-800 space-y-1">
            <span className="text-slate-300 font-bold">Verified Guardians</span>
            <p className="text-[11px] text-slate-400">Assigned responders only receive location during emergencies.</p>
          </div>
          <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-800 space-y-1">
            <span className="text-rose-400 font-bold">Public Discoverability</span>
            <p className="text-[11px] text-slate-400">Strictly blocked — zero ads, zero public tracking.</p>
          </div>
        </div>
      </div>

      {/* 13. Telangana 33 Districts Quick Selector Modal */}
      {showDistrictModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
          <div className="glass-panel max-w-2xl w-full rounded-3xl p-5 space-y-4 border border-cyan-500/50 shadow-2xl text-left">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-black text-white text-base">Telangana 33 Districts Quick Navigator</h3>
                <p className="text-xs text-slate-400">Jump to any district headquarters in Telangana State.</p>
              </div>
              <button
                onClick={() => setShowDistrictModal(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-white bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search district name or Telugu name..."
                value={districtSearchTerm}
                onChange={(e) => setDistrictSearchTerm(e.target.value)}
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs placeholder-slate-500 focus:outline-none focus:border-cyan-500"
              />
            </div>

            <div className="max-h-80 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-2 pr-1">
              {filteredDistricts.map((d) => (
                <button
                  key={d.id}
                  onClick={() => handleSelectDistrict(d)}
                  className="p-3 rounded-2xl bg-slate-900/90 hover:bg-slate-800/90 border border-slate-800 hover:border-cyan-500/40 text-left transition-all cursor-pointer flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between gap-1">
                      <strong className="text-white text-xs">{d.name}</strong>
                      <span className="text-[11px] text-cyan-300 font-bold">{d.teluguName}</span>
                    </div>
                    <p className="text-[10px] text-slate-400 mt-1 line-clamp-1">{d.description}</p>
                  </div>
                  <div className="mt-2 text-[10px] font-mono text-slate-400 flex items-center justify-between">
                    <span>HQ: {d.headquarters}</span>
                    <span className="text-emerald-400 font-bold">112 Ready</span>
                  </div>
                </button>
              ))}
            </div>

            <div className="flex justify-end pt-1">
              <button
                onClick={() => setShowDistrictModal(false)}
                className="px-4 py-2 rounded-xl bg-slate-800 text-white font-bold text-xs"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 14. IndexedDB History Modal */}
      {showHistoryModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
          <div className="glass-panel max-w-lg w-full rounded-2xl p-5 space-y-4 border border-cyan-500/50 shadow-2xl text-left">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Database className="w-5 h-5 text-cyan-400" />
                <h3 className="font-bold text-white text-base">IndexedDB GPS Trail Buffer</h3>
              </div>
              <button
                onClick={() => setShowHistoryModal(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-white cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 text-xs font-mono flex items-center justify-between">
              <div>
                <span className="text-slate-500">Total Points:</span> <strong className="text-white">{totalRecordedPoints}</strong>
              </div>
              <div>
                <span className="text-slate-500">Pending Sync:</span>{' '}
                <strong className={pendingSyncCount > 0 ? 'text-amber-400' : 'text-emerald-400'}>
                  {pendingSyncCount}
                </strong>
              </div>
            </div>

            <div className="max-h-60 overflow-y-auto space-y-2 pr-1 text-xs">
              {movementTrail.map((pt, idx) => (
                <div
                  key={idx}
                  className="p-2.5 rounded-xl bg-slate-900/80 border border-slate-800 flex items-center justify-between"
                >
                  <div className="space-y-0.5">
                    <p className="font-mono text-slate-200 font-semibold">
                      Lat {pt.lat.toFixed(6)}, Lng {pt.lng.toFixed(6)}
                    </p>
                    <p className="text-[10px] text-slate-400 font-mono">
                      Accuracy: ±{Math.round(pt.accuracy)}m • {new Date(pt.timestamp).toLocaleTimeString()}
                    </p>
                  </div>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-cyan-950 text-cyan-300 border border-cyan-600/50">
                    Live Point
                  </span>
                </div>
              ))}
            </div>

            <div className="flex justify-between items-center pt-2">
              <button
                onClick={async () => {
                  await LocationDB.clearHistory();
                  setMovementTrail([]);
                  refreshDBStats();
                }}
                className="text-xs text-rose-400 hover:text-rose-300 font-semibold cursor-pointer"
              >
                Clear History
              </button>
              <button
                onClick={() => setShowHistoryModal(false)}
                className="px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs shadow-md cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
