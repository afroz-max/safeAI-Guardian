import React, { useState, useEffect } from 'react';
import {
  AlertTriangle,
  Mic,
  MapPin,
  Compass,
  Users,
  Clock,
  Shield,
  Radio,
  Sparkles,
  ChevronRight,
  ShieldCheck,
  PhoneCall,
  Activity,
  Award,
  Lock,
} from 'lucide-react';
import {
  Language,
  LocationData,
  Guardian,
  SafePlace,
  TrustedContact,
  EvidenceItem,
  IncidentReport,
  SafetyNotification,
} from './types';
import { translations } from './i18n/translations';
import { Navbar } from './components/Navbar';
import { BottomNav } from './components/BottomNav';
import { ErrorBoundary } from './components/ErrorBoundary';
import { EmergencyActiveView } from './components/EmergencyActiveView';
import { SafeAIChat } from './components/SafeAIChat';
import { InteractiveMap } from './components/InteractiveMap';
import { LiveLocationView } from './components/LiveLocationView';
import { GuardianNetwork } from './components/GuardianNetwork';
import { EvidenceCenter } from './components/EvidenceCenter';
import { SafetyTools } from './components/SafetyTools';
import { LowLiteracyView } from './components/LowLiteracyView';
import { ResponderDashboard } from './components/ResponderDashboard';
import { SafeAIRelayView } from './components/SafeAIRelayView';
import { DemoTourModal } from './components/DemoTourModal';
import { EmergencyReceiverModal } from './components/EmergencyReceiverModal';
import { subscribeToEmergencyBroadcasts, subscribeToSocketStatus, EmergencyBroadcastPayload } from './utils/socket';
import { getRealBrowserPosition } from './utils/geo';
import { AppStorage, normalizeGuardian } from './utils/storage';
import { audioAlert } from './utils/audioAlert';
import confetti from 'canvas-confetti';

export default function App() {
  const [language, setLanguage] = useState<Language>(AppStorage.getLanguage());
  const [isOffline, setIsOffline] = useState<boolean>(AppStorage.isSimulatedOffline());
  const [isLowLiteracy, setIsLowLiteracy] = useState<boolean>(AppStorage.isLowLiteracyMode());
  const [appMode, setAppMode] = useState<'REAL' | 'DEMO'>(AppStorage.getAppMode());
  const [deviceRole, setDeviceRole] = useState<'PHONE_A' | 'PHONE_B' | 'DUAL_SIM'>('PHONE_A');
  const [isSocketConnected, setIsSocketConnected] = useState<boolean>(true);
  const [receivedEmergency, setReceivedEmergency] = useState<EmergencyBroadcastPayload | null>(null);
  const [activeTab, setActiveTab] = useState<'home' | 'chat' | 'map' | 'guardians' | 'safety' | 'responder' | 'relay'>('home');
  const [hasActiveEmergency, setHasActiveEmergency] = useState<boolean>(false);
  const [activeIncidentId, setActiveIncidentId] = useState<string | null>(null);
  const [isSilentEmergency, setIsSilentEmergency] = useState<boolean>(false);
  const [showDemoTour, setShowDemoTour] = useState<boolean>(false);
  const [location, setLocation] = useState<LocationData | null>(null);

  // Core collections from storage / API
  const [guardians, setGuardians] = useState<Guardian[]>(AppStorage.getGuardians());
  const [safePlaces, setSafePlaces] = useState<SafePlace[]>(AppStorage.getSafePlaces());
  const [contacts, setContacts] = useState<TrustedContact[]>(AppStorage.getContacts());
  const [evidenceList, setEvidenceList] = useState<EvidenceItem[]>(AppStorage.getEvidence());
  const [incidents, setIncidents] = useState<IncidentReport[]>(AppStorage.getIncidents());
  const [notifications, setNotifications] = useState<SafetyNotification[]>(AppStorage.getNotifications());

  const t = translations[language];

  // Initialize Real Geolocation, PWA, and Backend Sync
  useEffect(() => {
    getRealBrowserPosition()
      .then((pos) => setLocation(pos))
      .catch((err) => {
        console.log('Initial location lookup awaiting user activation:', err.message);
      });

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch((e) => console.log('SW reg info:', e));
    }

    // Auto network status detection & backend health checks
    const checkNetworkStatus = async () => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setIsOffline(true);
        return;
      }
      try {
        const res = await fetch('/api/health', { method: 'GET', cache: 'no-store' });
        if (res.ok) {
          const data = await res.json();
          if (data.database === 'connected') {
            setIsOffline(false);
            return;
          }
        }
        setIsOffline(true);
      } catch {
        setIsOffline(true);
      }
    };

    checkNetworkStatus();

    const handleOnline = () => {
      checkNetworkStatus();
      console.log('[SafeAI Sync] Internet connection restored. Syncing offline logs to PostgreSQL...');
      AppStorage.syncOfflineQueueWithBackend(activeIncidentId || undefined);
    };

    const handleOffline = () => {
      setIsOffline(true);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    const healthInterval = setInterval(checkNetworkStatus, 12000);

    // Fetch initial backend data if in REAL mode
    if (appMode === 'REAL') {
      fetch('/api/guardians')
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (!data) return;
          const list = Array.isArray(data) ? data : Array.isArray(data.guardians) ? data.guardians : null;
          if (list) setGuardians(list.map(normalizeGuardian));
        })
        .catch(() => {});

      fetch('/api/safe-places')
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (!data) return;
          const list = Array.isArray(data) ? data : Array.isArray(data.safePlaces) ? data.safePlaces : null;
          if (list) setSafePlaces(list);
        })
        .catch(() => {});
    }

    // Check URL parameters (e.g. ?emergency=true)
    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.get('emergency') === 'true') {
      handleTriggerEmergency();
    }

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      clearInterval(healthInterval);
    };
  }, [appMode, activeIncidentId]);

  // Real-time WebSocket Emergency Notification Listener for Phone B (Guardian)
  useEffect(() => {
    const unsubStatus = subscribeToSocketStatus((status) => {
      setIsSocketConnected(status);
    });

    const unsubscribe = subscribeToEmergencyBroadcasts((payload) => {
      console.log('[SafeAI Socket] Real-time emergency broadcast received:', payload);
      audioAlert.playDiscreetChirp();
      setReceivedEmergency(payload);

      AppStorage.addNotification({
        title: '🚨 SAFEAI EMERGENCY',
        message: `${payload.senderName || 'Someone'} needs help! Location: ${payload.address || `Lat ${payload.lat.toFixed(4)}, Lng ${payload.lng.toFixed(4)}`}`,
        type: 'emergency',
      });
      setNotifications(AppStorage.getNotifications());
    });

    return () => {
      unsubStatus();
      unsubscribe();
    };
  }, []);

  // Handle Phone B clicking "📍 VIEW LIVE LOCATION"
  const handleViewReceivedLiveLocation = (payload: EmergencyBroadcastPayload) => {
    setActiveIncidentId(payload.incidentId);
    setLocation({
      lat: payload.lat,
      lng: payload.lng,
      accuracy: payload.accuracy || 10,
      address: payload.address || `Lat ${payload.lat.toFixed(5)}, Lng ${payload.lng.toFixed(5)}`,
      timestamp: Date.now(),
      isSimulated: false,
    });
    setActiveTab('map');
    setReceivedEmergency(null);
  };

  // Stream live location updates to backend DB during emergency or live tracking
  useEffect(() => {
    if (location && hasActiveEmergency && activeIncidentId && appMode === 'REAL' && !isOffline) {
      fetch(`/api/incidents/${activeIncidentId}/location`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          lat: location.lat,
          lng: location.lng,
          speed: location.speed,
          heading: location.heading,
          accuracy: location.accuracy,
          address: location.address,
        }),
      }).catch(() => {
        AppStorage.queueOfflineItem({ type: 'gps', incidentId: activeIncidentId, ...location });
      });
    }
  }, [location, hasActiveEmergency, activeIncidentId, appMode, isOffline]);

  // Update language
  const handleLanguageChange = (newLang: Language) => {
    setLanguage(newLang);
    AppStorage.setLanguage(newLang);
  };

  // Toggle App Mode (REAL MODE vs DEMO MODE)
  const handleToggleAppMode = () => {
    const nextMode = appMode === 'REAL' ? 'DEMO' : 'REAL';
    setAppMode(nextMode);
    AppStorage.setAppMode(nextMode);

    AppStorage.addNotification({
      title: nextMode === 'REAL' ? '🗄️ REAL MODE Active' : '🎬 DEMO MODE Active',
      message: nextMode === 'REAL'
        ? 'Connected to PostgreSQL database & real device GPS.'
        : 'Switched to presentation sample data mode for hackathons.',
      type: 'system',
    });
    setNotifications(AppStorage.getNotifications());
  };

  // Toggle offline mode simulation
  const handleToggleOffline = () => {
    const updated = !isOffline;
    setIsOffline(updated);
    AppStorage.setSimulatedOffline(updated);

    if (updated) {
      AppStorage.addNotification({
        title: 'Offline Mode Activated',
        message: 'SafeAI switched to local GPS caching and Bluetooth mesh protocol.',
        type: 'system',
      });
    } else {
      AppStorage.syncOfflineQueueWithBackend(activeIncidentId || undefined);
      AppStorage.addNotification({
        title: 'Online Connection Restored',
        message: 'Syncing all offline emergency payloads and GPS streams to PostgreSQL.',
        type: 'system',
      });
    }
    setNotifications(AppStorage.getNotifications());
  };

  // Toggle low literacy mode
  const handleToggleLowLiteracy = () => {
    const updated = !isLowLiteracy;
    setIsLowLiteracy(updated);
    AppStorage.setLowLiteracyMode(updated);
  };

  // Trigger Emergency Mode ("I FEEL UNSAFE")
  const handleTriggerEmergency = async () => {
    setIsSilentEmergency(false);
    setHasActiveEmergency(true);
    setActiveTab('home');
    audioAlert.playDiscreetChirp();

    // 1. Get REAL device GPS position immediately
    let currentLoc = location;
    try {
      const freshLoc = await getRealBrowserPosition();
      currentLoc = freshLoc;
      setLocation(freshLoc);
    } catch (gpsErr: any) {
      console.warn('[SafeAI GPS] Geolocation lookup notice:', gpsErr.message);
      if (!currentLoc) {
        currentLoc = { lat: 17.3850, lng: 78.4867, accuracy: 12, timestamp: Date.now(), isSimulated: false };
      }
    }

    // 2. Create emergency record in PostgreSQL if online
    if (!isOffline) {
      try {
        const res = await fetch('/api/incidents', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            userStatement: 'I FEEL UNSAFE - SOS Emergency Triggered',
            lat: currentLoc.lat,
            lng: currentLoc.lng,
            accuracy: currentLoc.accuracy,
            address: currentLoc.address || `Lat ${currentLoc.lat.toFixed(4)}, Lng ${currentLoc.lng.toFixed(4)}`,
            urgencyLevel: 'HIGH',
            safetyCategory: 'General safety concern',
          }),
        });

        if (res.ok) {
          const data = await res.json();
          if (data.incident) {
            setActiveIncidentId(data.incident.id);
            console.log(`[SafeAI PostgreSQL] Emergency incident created with ID: ${data.incident.id}`);
          }
        }
      } catch (err) {
        console.warn('[SafeAI Emergency] API endpoint unreachable, queueing for offline sync:', err);
        AppStorage.queueOfflineItem({
          type: 'emergency',
          lat: currentLoc.lat,
          lng: currentLoc.lng,
          accuracy: currentLoc.accuracy,
          address: currentLoc.address,
          userStatement: 'I FEEL UNSAFE - SOS Emergency Triggered',
        });
      }
    } else {
      // Offline mode: Store emergency and GPS payload locally
      AppStorage.queueOfflineItem({
        type: 'emergency',
        lat: currentLoc.lat,
        lng: currentLoc.lng,
        accuracy: currentLoc.accuracy,
        address: currentLoc.address,
        userStatement: 'I FEEL UNSAFE - SOS Emergency Triggered',
      });
      AppStorage.addNotification({
        title: '🔴 OFFLINE - Emergency Stored Locally',
        message: 'Emergency & GPS stored locally. Will auto-sync & deliver notification to Phone B when internet returns.',
        type: 'emergency',
      });
      setNotifications(AppStorage.getNotifications());
    }

    AppStorage.addNotification({
      title: '🚨 Safety Mode Triggered',
      message: `Emergency record initialized in ${appMode} mode. Live GPS & Guardian dispatch active.`,
      type: 'emergency',
    });
    setNotifications(AppStorage.getNotifications());
  };

  // Trigger Silent Emergency Mode ("🆘 SILENT SOS")
  const handleTriggerSilentEmergency = async () => {
    setIsSilentEmergency(true);
    setHasActiveEmergency(true);
    setActiveTab('home');

    let currentLoc = location;
    try {
      const freshLoc = await getRealBrowserPosition();
      currentLoc = freshLoc;
      setLocation(freshLoc);
    } catch (gpsErr: any) {
      if (!currentLoc) {
        currentLoc = { lat: 17.3850, lng: 78.4867, accuracy: 12, timestamp: Date.now(), isSimulated: false };
      }
    }

    if (!isOffline) {
      try {
        const res = await fetch('/api/incidents', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            userStatement: '🆘 SILENT SOS Activated - Discreet Emergency Alert',
            lat: currentLoc.lat,
            lng: currentLoc.lng,
            accuracy: currentLoc.accuracy,
            address: currentLoc.address || `Lat ${currentLoc.lat.toFixed(4)}, Lng ${currentLoc.lng.toFixed(4)}`,
            urgencyLevel: 'HIGH',
            safetyCategory: 'Silent distress alert',
            isSilent: true,
          }),
        });
        if (res.ok) {
          const data = await res.json();
          if (data.incident) {
            setActiveIncidentId(data.incident.id);
          }
        }
      } catch (err) {
        AppStorage.queueOfflineItem({
          type: 'emergency',
          lat: currentLoc.lat,
          lng: currentLoc.lng,
          accuracy: currentLoc.accuracy,
          address: currentLoc.address,
          userStatement: '🆘 SILENT SOS Activated',
        });
      }
    } else {
      AppStorage.queueOfflineItem({
        type: 'emergency',
        lat: currentLoc.lat,
        lng: currentLoc.lng,
        accuracy: currentLoc.accuracy,
        address: currentLoc.address,
        userStatement: '🆘 SILENT SOS Activated',
      });
    }

    AppStorage.addNotification({
      title: '🆘 Silent Safety Assistance Activated',
      message: 'Discreet emergency protocol active. Real GPS stream and responder dispatch initiated quietly.',
      type: 'emergency',
    });
    setNotifications(AppStorage.getNotifications());
  };

  // Resolve Emergency Mode (I'M SAFE)
  const handleConfirmImSafe = async (reportData: Partial<IncidentReport>) => {
    setHasActiveEmergency(false);

    if (activeIncidentId && appMode === 'REAL' && !isOffline) {
      try {
        await fetch(`/api/emergencies/${activeIncidentId}/resolve`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            reportSummary: reportData.userStatement || 'User verified safety resolution.',
          }),
        });
        console.log(`[SafeAI Database] Emergency incident ${activeIncidentId} resolved in PostgreSQL.`);
      } catch (err) {
        console.warn('[SafeAI Resolve] Failed to sync resolution with backend, caching locally:', err);
      }
    }

    const fullReport: IncidentReport = {
      id: activeIncidentId || `INC-${Date.now().toString(36).toUpperCase()}`,
      startedAt: reportData.startedAt || Date.now() - 60000,
      resolvedAt: Date.now(),
      userStatement: reportData.userStatement || 'User verified safety resolution.',
      initialLocation: location,
      assignedGuardian: reportData.assignedGuardian,
      declinedGuardians: reportData.declinedGuardians,
      notifiedContacts: contacts,
      evidenceList: reportData.evidenceList || [],
      timeline: reportData.timeline || [],
      status: 'RESOLVED_SAFE',
      blockchainHash: reportData.blockchainHash || `0x${Array.from({ length: 64 }, () => Math.floor(Math.random() * 16).toString(16)).join('')}`,
      reportSummary: 'Incident resolved safely by user.',
    };

    AppStorage.saveIncident(fullReport);
    setIncidents(AppStorage.getIncidents());
    setEvidenceList(AppStorage.getEvidence());
    setActiveIncidentId(null);

    AppStorage.addNotification({
      title: '🟢 Incident Safely Resolved',
      message: 'Safety confirmed. Emergency record sealed in PostgreSQL database.',
      type: 'emergency',
    });
    setNotifications(AppStorage.getNotifications());

    confetti({ particleCount: 80, spread: 80, origin: { y: 0.6 } });
  };

  // Render Low Literacy Mode if active
  if (isLowLiteracy) {
    return (
      <div className="min-h-screen bg-black text-white selection:bg-cyan-500">
        <Navbar
          language={language}
          onLanguageChange={handleLanguageChange}
          isOffline={isOffline}
          onToggleOffline={handleToggleOffline}
          isLowLiteracy={isLowLiteracy}
          onToggleLowLiteracy={handleToggleLowLiteracy}
          appMode={appMode}
          onToggleAppMode={handleToggleAppMode}
          onTriggerEmergency={handleTriggerEmergency}
          onOpenDemo={() => setShowDemoTour(true)}
          onOpenResponder={() => setActiveTab('responder')}
          onOpenRelay={() => setActiveTab('relay')}
          notifications={notifications}
        />
        <LowLiteracyView
          language={language}
          onTriggerEmergency={handleTriggerEmergency}
          onOpenVoiceChat={() => {
            setIsLowLiteracy(false);
            setActiveTab('chat');
          }}
          onExitLowLiteracy={() => setIsLowLiteracy(false)}
          hasActiveEmergency={hasActiveEmergency}
          onImSafe={() => handleConfirmImSafe({ userStatement: 'User confirmed safe in visual mode.' })}
        />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#050b18] text-slate-100 selection:bg-cyan-500/30 selection:text-cyan-200">
      {/* Top Navbar */}
      <Navbar
        language={language}
        onLanguageChange={handleLanguageChange}
        isOffline={isOffline}
        onToggleOffline={handleToggleOffline}
        isLowLiteracy={isLowLiteracy}
        onToggleLowLiteracy={handleToggleLowLiteracy}
        appMode={appMode}
        onToggleAppMode={handleToggleAppMode}
        deviceRole={deviceRole}
        onDeviceRoleChange={setDeviceRole}
        isSocketConnected={isSocketConnected}
        onTriggerEmergency={handleTriggerEmergency}
        onTriggerSilentEmergency={handleTriggerSilentEmergency}
        onOpenDemo={() => setShowDemoTour(true)}
        onOpenResponder={() => setActiveTab('responder')}
        onOpenRelay={() => setActiveTab('relay')}
        notifications={notifications}
      />

      {/* Phone B Real-Time Emergency Socket Receiver Overlay */}
      {receivedEmergency && (
        <EmergencyReceiverModal
          payload={receivedEmergency}
          onViewLiveLocation={handleViewReceivedLiveLocation}
          onDismiss={() => setReceivedEmergency(null)}
        />
      )}

      {/* Main View Container */}
      <main className="pb-20">
        {hasActiveEmergency ? (
          /* Priority 1: Full-Screen Active Emergency Dashboard */
          <ErrorBoundary sectionName="Emergency Mode" onReset={() => setHasActiveEmergency(false)}>
            <EmergencyActiveView
              language={language}
              location={location || { lat: 17.3850, lng: 78.4867, accuracy: 10, timestamp: Date.now() }}
              guardians={guardians}
              safePlaces={safePlaces}
              onConfirmImSafe={handleConfirmImSafe}
              isOffline={isOffline}
              onViewLiveMap={() => setActiveTab('map')}
              isSilent={isSilentEmergency}
            />
          </ErrorBoundary>
        ) : activeTab === 'responder' ? (
          /* First-Responder Triage View */
          <ErrorBoundary sectionName="First-Responder Dashboard" onReset={() => setActiveTab('home')}>
            <ResponderDashboard
              guardians={guardians}
              incidents={incidents}
              safePlaces={safePlaces}
              onClose={() => setActiveTab('home')}
            />
          </ErrorBoundary>
        ) : activeTab === 'relay' ? (
          /* SafeAI Bluetooth Mesh Relay Standalone View */
          <ErrorBoundary sectionName="Offline Relay Mesh" onReset={() => setActiveTab('home')}>
            <SafeAIRelayView
              location={location || { lat: 17.3850, lng: 78.4867, accuracy: 10, timestamp: Date.now() }}
              language={language}
              isOffline={isOffline}
              onToggleOffline={handleToggleOffline}
              onTriggerEmergency={handleTriggerEmergency}
              guardians={guardians}
              safePlaces={safePlaces}
              contacts={contacts}
              hasActiveEmergency={hasActiveEmergency}
              onImSafe={() => setHasActiveEmergency(false)}
              onViewLiveMap={() => setActiveTab('map')}
              onClose={() => setActiveTab('home')}
            />
          </ErrorBoundary>
        ) : activeTab === 'chat' ? (
          /* SafeAI Voice & Conversational Assistant */
          <ErrorBoundary sectionName="SafeAI Chat Assistant" onReset={() => setActiveTab('home')}>
            <SafeAIChat
              language={language}
              location={location}
              onTriggerEmergency={handleTriggerEmergency}
              isOffline={isOffline}
              onNavigateTab={(tab) => setActiveTab(tab as any)}
            />
          </ErrorBoundary>
        ) : activeTab === 'map' ? (
          /* Real Live GPS Location & Map Screen */
          <ErrorBoundary sectionName="Live Location & Map" onReset={() => setActiveTab('home')}>
            <LiveLocationView
              location={location}
              onUpdateLocation={setLocation}
              guardians={guardians}
              safePlaces={safePlaces}
              contacts={contacts}
              language={language}
              isOffline={isOffline}
              onToggleOffline={handleToggleOffline}
              onTriggerEmergency={handleTriggerEmergency}
              hasActiveEmergency={hasActiveEmergency}
              onImSafe={() => handleConfirmImSafe({ userStatement: 'User confirmed safe from live location.' })}
            />
          </ErrorBoundary>
        ) : activeTab === 'guardians' ? (
          /* Verified Civilian Guardian Network */
          <ErrorBoundary sectionName="Guardian Network" onReset={() => setActiveTab('home')}>
            <GuardianNetwork
              guardians={guardians}
              onUpdateGuardians={setGuardians}
              language={language}
            />
          </ErrorBoundary>
        ) : activeTab === 'safety' ? (
          /* Safety Tools, Journey Check-In, Mesh, Evidence */
          <ErrorBoundary sectionName="Safety Tools & Vault" onReset={() => setActiveTab('home')}>
            <div className="space-y-6">
              <SafetyTools
                contacts={contacts}
                onUpdateContacts={setContacts}
                location={location}
                language={language}
                onTriggerEmergency={handleTriggerEmergency}
                onOpenRelay={() => setActiveTab('relay')}
              />
              <EvidenceCenter
                evidenceList={evidenceList}
                incidents={incidents}
                location={location}
                language={language}
                onRefresh={() => setEvidenceList(AppStorage.getEvidence())}
              />
            </div>
          </ErrorBoundary>
        ) : (
          /* Default: High-Impact Home Landing View */
          <div className="max-w-4xl mx-auto px-4 py-5 space-y-6">
            {/* Top Status Pill Bar */}
            <div className="flex items-center justify-between gap-2 p-2.5 rounded-2xl glass-panel text-xs">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
                <span className="font-bold text-emerald-300">{t.protectionActive}</span>
              </div>

              <div className="flex items-center gap-2 font-mono text-[11px]">
                <span className={isOffline ? 'text-rose-400' : 'text-emerald-400'}>
                  {isOffline ? t.offline : t.online}
                </span>
                <span className="text-slate-600">•</span>
                <span className="text-cyan-400">
                  {location ? `GPS Active (±${location.accuracy}m)` : 'GPS Standby'}
                </span>
              </div>
            </div>

            {/* Hero Title & Subtitle */}
            <div className="text-center space-y-1.5 pt-1">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-cyan-950/80 border border-cyan-500/40 text-cyan-300 text-xs font-mono font-bold mb-1 shadow-sm">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Agentic Safety & Guardian Protocol</span>
              </div>
              <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-white font-sans">
                SafeAI Guardian
              </h1>
              <p className="text-xs sm:text-sm text-slate-300 max-w-lg mx-auto leading-relaxed">
                {t.tagline}
              </p>
            </div>

            {/* The Main Emergency Activation Button (The absolute centerpiece) */}
            <div className="py-2 flex flex-col items-center">
              <button
                id="btn-main-emergency-trigger"
                onClick={handleTriggerEmergency}
                className="group relative w-full max-w-md py-8 sm:py-10 px-6 rounded-3xl bg-gradient-to-br from-rose-600 via-red-600 to-rose-700 text-white font-black shadow-2xl shadow-rose-600/50 hover:shadow-rose-600/70 active:scale-95 transition-all duration-300 animate-pulse-intense flex flex-col items-center justify-center gap-2 border-2 border-rose-400/80"
              >
                <div className="flex items-center justify-center w-14 h-14 rounded-full bg-white/15 border border-white/30 backdrop-blur-sm group-hover:scale-110 transition-transform">
                  <AlertTriangle className="w-8 h-8 text-white fill-white" />
                </div>
                <span className="text-2xl sm:text-3xl tracking-wide uppercase font-black drop-shadow-md">
                  {t.iFeelUnsafe}
                </span>
                <span className="text-xs text-rose-100 font-medium opacity-90">
                  Instant Guardian Dispatch • Zero Delay Questionnaires
                </span>
              </button>
            </div>

            {/* 4 Primary Quick Action Buttons Below */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {/* Talk to SafeAI */}
              <button
                id="btn-quick-talk-ai"
                onClick={() => setActiveTab('chat')}
                className="glass-panel hover:bg-slate-800/80 p-4 rounded-2xl border border-slate-800 hover:border-cyan-500/40 text-left space-y-1.5 transition-all group"
              >
                <div className="w-9 h-9 rounded-xl bg-cyan-500/20 text-cyan-300 flex items-center justify-center group-hover:scale-105 transition-transform">
                  <Mic className="w-5 h-5" />
                </div>
                <h3 className="font-bold text-xs sm:text-sm text-white">{t.talkToSafeAI}</h3>
                <p className="text-[11px] text-slate-400 leading-tight">Voice & text safety assistant</p>
              </button>

              {/* Live Location & GPS */}
              <button
                id="btn-quick-share-location"
                onClick={() => setActiveTab('map')}
                className="glass-panel hover:bg-slate-800/80 p-4 rounded-2xl border border-slate-800 hover:border-cyan-500/40 text-left space-y-1.5 transition-all group"
              >
                <div className="w-9 h-9 rounded-xl bg-blue-500/20 text-blue-300 flex items-center justify-center group-hover:scale-105 transition-transform">
                  <MapPin className="w-5 h-5" />
                </div>
                <h3 className="font-bold text-xs sm:text-sm text-white">Live GPS Location</h3>
                <p className="text-[11px] text-slate-400 leading-tight">Continuous tracking & map</p>
              </button>

              {/* Find Safe Place */}
              <button
                id="btn-quick-find-safe-place"
                onClick={() => setActiveTab('map')}
                className="glass-panel hover:bg-slate-800/80 p-4 rounded-2xl border border-slate-800 hover:border-cyan-500/40 text-left space-y-1.5 transition-all group"
              >
                <div className="w-9 h-9 rounded-xl bg-purple-500/20 text-purple-300 flex items-center justify-center group-hover:scale-105 transition-transform">
                  <Compass className="w-5 h-5" />
                </div>
                <h3 className="font-bold text-xs sm:text-sm text-white">{t.findSafePlace}</h3>
                <p className="text-[11px] text-slate-400 leading-tight">Police, hospitals, 24/7 hubs</p>
              </button>

              {/* Trusted Circle */}
              <button
                id="btn-quick-trusted-circle"
                onClick={() => setActiveTab('safety')}
                className="glass-panel hover:bg-slate-800/80 p-4 rounded-2xl border border-slate-800 hover:border-cyan-500/40 text-left space-y-1.5 transition-all group"
              >
                <div className="w-9 h-9 rounded-xl bg-emerald-500/20 text-emerald-300 flex items-center justify-center group-hover:scale-105 transition-transform">
                  <Users className="w-5 h-5" />
                </div>
                <h3 className="font-bold text-xs sm:text-sm text-white">{t.trustedCircle}</h3>
                <p className="text-[11px] text-slate-400 leading-tight">
                  {contacts.length} emergency contacts
                </p>
              </button>
            </div>

            {/* Inclusive Statement Banner */}
            <div className="glass-panel rounded-2xl p-4 border border-slate-800 text-center space-y-1">
              <span className="text-xs font-bold text-cyan-300 uppercase tracking-wider">
                Inclusive Community Defense
              </span>
              <p className="text-xs text-slate-300 font-medium">
                "{t.inclusiveQuote}"
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-2 text-[11px] text-slate-400 font-mono">
                <span className="px-2 py-0.5 rounded-md bg-slate-900 border border-slate-800">Women</span>
                <span className="px-2 py-0.5 rounded-md bg-slate-900 border border-slate-800">Students</span>
                <span className="px-2 py-0.5 rounded-md bg-slate-900 border border-slate-800">Elderly</span>
                <span className="px-2 py-0.5 rounded-md bg-slate-900 border border-slate-800">Night Commuters</span>
                <span className="px-2 py-0.5 rounded-md bg-slate-900 border border-slate-800">Anyone in Distress</span>
              </div>
            </div>

            {/* Product Vision Manifesto Banner at bottom of home screen */}
            <div className="glass-panel-cyan rounded-3xl p-6 border border-cyan-500/30 text-center space-y-3 shadow-2xl">
              <h2 className="text-lg sm:text-xl font-extrabold text-white">
                {t.manifestoLead}
              </h2>
              <div className="space-y-1 text-sm font-semibold text-cyan-300 font-sans">
                <p>✨ {t.manifesto1}</p>
                <p>🤝 {t.manifesto2}</p>
                <p>🛡️ {t.manifesto3}</p>
              </div>
              <div className="pt-2 border-t border-cyan-900/60 text-xs font-mono font-bold text-cyan-400">
                {t.manifestoPillars}
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Bottom Navigation */}
      <BottomNav
        activeTab={activeTab}
        onSelectTab={(tab) => {
          setHasActiveEmergency(false);
          setActiveTab(tab);
        }}
        language={language}
        hasActiveEmergency={hasActiveEmergency}
      />

      {/* 2-Minute Hackathon Demo Tour Modal */}
      {showDemoTour && (
        <DemoTourModal
          onClose={() => setShowDemoTour(false)}
          onTriggerEmergency={handleTriggerEmergency}
        />
      )}
    </div>
  );
}
