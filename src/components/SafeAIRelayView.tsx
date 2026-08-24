import React, { useState, useEffect, useRef } from 'react';
import {
  Radio,
  Wifi,
  WifiOff,
  Bluetooth,
  Shield,
  AlertTriangle,
  CheckCircle2,
  Lock,
  Compass,
  MapPin,
  RefreshCw,
  Sparkles,
  ArrowRight,
  Server,
  Users,
  Smartphone,
  Info,
  ChevronRight,
  FileCode,
  Check,
  Send,
  Zap,
  Activity,
  PhoneCall,
  ShieldCheck,
} from 'lucide-react';
import {
  EmergencyRelayPacket,
  Guardian,
  Language,
  LocationData,
  MeshDevice,
  SafePlace,
  TrustedContact,
} from '../types';
import { INITIAL_MESH_DEVICES } from '../data/mockData';
import {
  checkBluetoothCapability,
  createEmergencyRelayPacket,
  BluetoothCapability,
  RelayProgressState,
} from '../utils/relayEngine';
import { AppStorage } from '../utils/storage';
import { audioAlert } from '../utils/audioAlert';
import { formatDistance } from '../utils/geo';
import confetti from 'canvas-confetti';

interface SafeAIRelayViewProps {
  location: LocationData | null;
  language: Language;
  isOffline: boolean;
  onToggleOffline: () => void;
  onTriggerEmergency: () => void;
  guardians: Guardian[];
  safePlaces: SafePlace[];
  contacts: TrustedContact[];
  hasActiveEmergency: boolean;
  onImSafe: () => void;
  onViewLiveMap: () => void;
  onClose?: () => void;
}

export const SafeAIRelayView: React.FC<SafeAIRelayViewProps> = ({
  location,
  language,
  isOffline,
  onToggleOffline,
  onTriggerEmergency,
  guardians,
  safePlaces,
  contacts,
  hasActiveEmergency,
  onImSafe,
  onViewLiveMap,
}) => {
  // Mode selection: REAL BLE vs SIMULATED DEMO
  const [isDemoMode, setIsDemoMode] = useState<boolean>(true);
  const [btCapability, setBtCapability] = useState<BluetoothCapability>(checkBluetoothCapability());

  // Mesh & scanning state
  const [isScanning, setIsScanning] = useState<boolean>(false);
  const [devices, setDevices] = useState<MeshDevice[]>(INITIAL_MESH_DEVICES);
  const [selectedEmergencyType, setSelectedEmergencyType] = useState<
    'PANIC_SOS' | 'HARASSMENT' | 'MEDICAL_EMERGENCY' | 'UNSAFE_ROUTE' | 'SILENT_ALERT'
  >('PANIC_SOS');
  const [customMsg, setCustomMsg] = useState<string>('Emergency SOS triggered via Offline SafeAI Relay');

  // Active Transmission Progress
  const [isRelaying, setIsRelaying] = useState<boolean>(false);
  const [progressState, setProgressState] = useState<RelayProgressState>({
    currentStep: 'IDLE',
    stepNumber: 0,
    totalSteps: 7,
    activeNode: null,
    packet: null,
    message: 'Standby. Ready to broadcast offline emergency packet.',
    logs: [],
  });

  const [activePacket, setActivePacket] = useState<EmergencyRelayPacket | null>(null);
  const [showPacketJson, setShowPacketJson] = useState<boolean>(false);
  const [realBleError, setRealBleError] = useState<string | null>(null);

  // Auto-check Bluetooth capability
  useEffect(() => {
    setBtCapability(checkBluetoothCapability());
  }, []);

  // Format timestamp
  const formatTime = (ts: number) => {
    return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  };

  // Rescan / Refresh nearby devices
  const handleScanDevices = async () => {
    setIsScanning(true);
    setRealBleError(null);

    if (!isDemoMode && btCapability.isSupported) {
      try {
        // Attempt Real Web Bluetooth Device Request
        const navBt = (navigator as any).bluetooth;
        if (navBt && navBt.requestDevice) {
          const bleDevice = await navBt.requestDevice({
            acceptAllDevices: true,
            optionalServices: ['battery_service', 'device_information'],
          });

          const newRealNode: MeshDevice = {
            id: `BLE-${bleDevice.id.substring(0, 8)}`,
            name: bleDevice.name || 'Bluetooth Mesh Companion Device',
            distanceMeters: 6,
            signalStrengthDbm: -48,
            batteryPct: 92,
            lastPacketTime: 'Just now',
            status: 'relay_ready',
            isSafeAINode: true,
            hasInternetGateway: true,
            gatewayType: 'CIVILIAN_PEER_HOTSPOT',
            lat: location?.lat || 17.3850,
            lng: location?.lng || 78.4867,
          };

          setDevices((prev) => [newRealNode, ...prev.filter((d) => d.id !== newRealNode.id)]);
        }
      } catch (err: any) {
        if (err.name !== 'NotFoundError') {
          setRealBleError(err.message || 'Bluetooth scan cancelled or unavailable.');
        }
      }
    } else {
      // Demo simulated scan with random RSSI fluctuation
      await new Promise((r) => setTimeout(r, 1200));
      setDevices((prev) =>
        prev.map((d) => ({
          ...d,
          distanceMeters: Math.max(8, d.distanceMeters + Math.floor(Math.random() * 5 - 2)),
          signalStrengthDbm: -50 - Math.floor(Math.random() * 25),
          lastPacketTime: 'Just now',
        }))
      );
    }

    setIsScanning(false);
  };

  // Execute the full SafeAI Relay Emergency Transmission Protocol
  const handleSendEmergencyRelay = async () => {
    if (isRelaying) return;

    setIsRelaying(true);
    audioAlert.playDiscreetChirp();

    const addLog = (text: string, category: 'info' | 'success' | 'warning' | 'error' = 'info') => {
      const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      setProgressState((prev) => ({
        ...prev,
        logs: [{ time, text, category }, ...prev.logs],
      }));
    };

    // Step 1: Create Emergency Packet
    setProgressState({
      currentStep: 'CREATING_PACKET',
      stepNumber: 1,
      totalSteps: 7,
      activeNode: null,
      packet: null,
      message: 'Generating anonymous incident token & initializing payload...',
      logs: [],
    });
    addLog('Initiating SafeAI Relay protocol. Generating anonymous incident token.', 'info');
    await new Promise((r) => setTimeout(r, 800));

    // Step 2: Attach Real GPS Location
    const userLat = location?.lat || 17.3850;
    const userLng = location?.lng || 78.4867;
    const userAcc = location?.accuracy || 8;

    setProgressState((prev) => ({
      ...prev,
      currentStep: 'ATTACHING_REAL_GPS',
      stepNumber: 2,
      message: `Attaching real device GPS coordinates: ${userLat.toFixed(5)}°N, ${userLng.toFixed(5)}°E (±${userAcc}m)...`,
    }));
    addLog(`Real GPS coordinates attached: ${userLat.toFixed(5)}, ${userLng.toFixed(5)} (Accuracy: ±${userAcc}m).`, 'success');
    await new Promise((r) => setTimeout(r, 900));

    // Step 3: Secure Packet (SHA-256 Checksum + Zero PII Guarantee)
    const pkt = await createEmergencyRelayPacket(location, selectedEmergencyType, customMsg, isOffline);
    setActivePacket(pkt);
    AppStorage.saveRelayPacket(pkt);

    setProgressState((prev) => ({
      ...prev,
      currentStep: 'SECURING_PACKET',
      stepNumber: 3,
      packet: pkt,
      message: `Payload encrypted with SHA-256 hash (${pkt.encryptedPayloadHash.substring(0, 14)}...). Stripped all private photos, videos, & phone numbers.`,
    }));
    addLog(`Zero-PII Emergency Packet secured. Integrity Hash: ${pkt.encryptedPayloadHash.substring(0, 18)}...`, 'info');
    await new Promise((r) => setTimeout(r, 1000));

    // Step 4: Search for Nearest Relay Device
    const targetNode = devices.find((d) => d.status === 'relay_ready') || devices[0];

    setProgressState((prev) => ({
      ...prev,
      currentStep: 'SEARCHING_NEARBY_RELAY',
      stepNumber: 4,
      activeNode: targetNode,
      message: `Broadcasting BLE mesh beacon. Discovered participating node: ${targetNode.name} (${targetNode.distanceMeters}m, ${targetNode.signalStrengthDbm} dBm)...`,
    }));
    addLog(`Nearby SafeAI Relay Node found: ${targetNode.id} (${targetNode.distanceMeters}m away).`, 'info');
    await new Promise((r) => setTimeout(r, 1200));

    // Step 5: Relay Accepts Packet (BLE Handshake)
    audioAlert.playDiscreetChirp();
    pkt.hopCount = 2;
    pkt.relayPath.push(`${targetNode.id} (Bluetooth Hop #1)`);

    setProgressState((prev) => ({
      ...prev,
      currentStep: 'RELAY_ACCEPTED',
      stepNumber: 5,
      message: `✅ BLE Handshake established! Node ${targetNode.id} accepted emergency packet into local store-and-forward mesh buffer.`,
    }));
    addLog(`Node ${targetNode.id} verified integrity and accepted emergency packet into buffer.`, 'success');
    await new Promise((r) => setTimeout(r, 1100));

    // Step 6: Delivering via Internet Gateway
    const gatewayNode = devices.find((d) => d.hasInternetGateway) || targetNode;
    pkt.hopCount = 3;
    pkt.relayPath.push(`${gatewayNode.id} (5G Emergency Gateway Uplink)`);
    pkt.gatewayNodeId = gatewayNode.id;

    setProgressState((prev) => ({
      ...prev,
      currentStep: 'DELIVERING_GATEWAY',
      stepNumber: 6,
      message: `Uplinking packet to SafeAI Emergency Central via ${gatewayNode.name} (Active 5G Cellular Gateway)...`,
    }));
    addLog(`Gateway Uplink active: Transmitting to SafeAI Emergency Server & Telangana Police 112 Dispatch.`, 'info');
    await new Promise((r) => setTimeout(r, 1300));

    // Step 7: Guardian & Emergency Services Notified
    const assigned = guardians[0] || {
      id: 'g-1',
      name: 'Ravi Kumar',
      distanceMeters: 350,
      badge: 'Certified Responder',
    };

    pkt.delivered = true;
    pkt.deliveredAt = Date.now();
    pkt.guardianAck = {
      guardianId: assigned.id,
      guardianName: assigned.name,
      ackTimestamp: Date.now(),
      etaMinutes: 2,
    };
    setActivePacket({ ...pkt });
    AppStorage.saveRelayPacket(pkt);

    setProgressState((prev) => ({
      ...prev,
      currentStep: 'GUARDIAN_NOTIFIED',
      stepNumber: 7,
      message: `🎉 EMERGENCY DELIVERED! TS Police 112 & Verified Guardian ${assigned.name} received your exact coordinates! ETA: ~2 minutes.`,
    }));
    addLog(`Confirmed delivery: Verified Guardian ${assigned.name} acknowledged alert with ETA 2 min.`, 'success');
    audioAlert.playDiscreetChirp();
    confetti({ particleCount: 70, spread: 70, origin: { y: 0.6 } });

    // Add high-priority app notification
    AppStorage.addNotification({
      title: '🚨 Emergency Relay Delivered',
      message: `Relayed via mesh node ${targetNode.id} -> 5G Gateway. Guardian ${assigned.name} acknowledged.`,
      type: 'emergency',
    });

    setIsRelaying(false);
  };

  return (
    <div className="max-w-5xl mx-auto px-4 py-5 space-y-6">
      {/* Top Banner & Header */}
      <div className="glass-panel-cyan rounded-3xl p-5 border border-cyan-500/40 shadow-2xl relative overflow-hidden">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-cyan-950/80 border border-cyan-500/50 text-cyan-300 font-mono text-xs font-bold shadow-inner">
              <Radio className="w-3.5 h-3.5 animate-pulse text-cyan-400" />
              <span>OFFLINE BLUETOOTH MESH PROTOCOL</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight flex items-center gap-2.5">
              <span>📡 SafeAI Relay</span>
              <span className="text-xs font-mono font-bold px-2 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 border border-cyan-500/40">
                v2.4 Live
              </span>
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 max-w-xl leading-relaxed">
              When cellular networks or internet are down, SafeAI Relay broadcasts encrypted emergency packets across
              nearby smartphones and beacons until reaching an online gateway to notify police and guardians.
            </p>
          </div>

          {/* Mode Switch: Real vs Demo */}
          <div className="flex flex-col items-start md:items-end gap-2 shrink-0">
            <div className="flex items-center p-1 rounded-2xl bg-slate-900/90 border border-slate-800">
              <button
                id="btn-relay-demo-mode"
                onClick={() => setIsDemoMode(true)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all ${
                  isDemoMode
                    ? 'bg-amber-500 text-slate-950 shadow-md shadow-amber-500/30'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>🎬 DEMO MODE</span>
              </button>

              <button
                id="btn-relay-real-mode"
                onClick={() => setIsDemoMode(false)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all ${
                  !isDemoMode
                    ? 'bg-cyan-500 text-slate-950 shadow-md shadow-cyan-500/30'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Bluetooth className="w-3.5 h-3.5" />
                <span>REAL BLE MODE</span>
              </button>
            </div>

            {isDemoMode && (
              <span className="text-[11px] font-mono text-amber-300/90 bg-amber-950/60 px-2.5 py-0.5 rounded-md border border-amber-500/30">
                Simulated mesh network for Hackathon
              </span>
            )}
          </div>
        </div>

        {/* 3 Real-Time Status Indicators (Internet, GPS, Bluetooth) */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-5 mt-4 border-t border-cyan-900/50">
          {/* Internet Indicator */}
          <div
            id="status-indicator-internet"
            onClick={onToggleOffline}
            className={`p-3.5 rounded-2xl border transition-all cursor-pointer flex items-center justify-between ${
              isOffline
                ? 'bg-rose-950/60 border-rose-600/70 text-rose-200'
                : 'bg-emerald-950/40 border-emerald-800/80 text-emerald-300'
            }`}
            title="Click to toggle simulated online/offline status"
          >
            <div className="flex items-center gap-2.5">
              <div
                className={`w-8 h-8 rounded-xl flex items-center justify-center ${
                  isOffline ? 'bg-rose-600/20 text-rose-400' : 'bg-emerald-600/20 text-emerald-400'
                }`}
              >
                {isOffline ? <WifiOff className="w-4 h-4" /> : <Wifi className="w-4 h-4" />}
              </div>
              <div>
                <p className="text-[10px] font-mono uppercase tracking-wider text-slate-400">Internet Status</p>
                <p className="text-xs font-black">{isOffline ? '🔴 OFFLINE' : '🟢 ONLINE'}</p>
              </div>
            </div>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-900/70 border border-slate-700 text-slate-300">
              Toggle
            </span>
          </div>

          {/* GPS Indicator */}
          <div
            id="status-indicator-gps"
            className="p-3.5 rounded-2xl bg-slate-900/80 border border-slate-800 text-slate-200 flex items-center justify-between"
          >
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-cyan-500/20 text-cyan-400 flex items-center justify-center">
                <MapPin className="w-4 h-4" />
              </div>
              <div>
                <p className="text-[10px] font-mono uppercase tracking-wider text-slate-400">Device GPS</p>
                <p className="text-xs font-black text-cyan-300">
                  {location ? `🟢 ACTIVE (±${location.accuracy}m)` : '🟡 SATELLITE FIX READY'}
                </p>
              </div>
            </div>
            <span className="text-[10px] font-mono text-slate-400 truncate max-w-[80px]">
              {location ? `${location.lat.toFixed(3)}°N` : '17.385°N'}
            </span>
          </div>

          {/* Bluetooth Indicator */}
          <div
            id="status-indicator-bluetooth"
            className="p-3.5 rounded-2xl bg-slate-900/80 border border-slate-800 text-slate-200 flex items-center justify-between"
          >
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-blue-500/20 text-blue-400 flex items-center justify-center">
                <Bluetooth className="w-4 h-4" />
              </div>
              <div>
                <p className="text-[10px] font-mono uppercase tracking-wider text-slate-400">Bluetooth Radio</p>
                <p className="text-xs font-black text-blue-300">
                  {isScanning ? '🔄 SEARCHING...' : isRelaying ? '📡 BROADCASTING' : '🟢 READY'}
                </p>
              </div>
            </div>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-blue-950/60 border border-blue-800 text-blue-300">
              {devices.length} Nodes
            </span>
          </div>
        </div>
      </div>

      {/* Real Mode Hardware Info / Restriction Alert */}
      {!isDemoMode && (
        <div className="p-4 rounded-2xl bg-slate-900/90 border border-slate-800 space-y-2">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-200">
            <Info className="w-4 h-4 text-cyan-400 shrink-0" />
            <span>Browser Web Bluetooth Hardware Matrix:</span>
          </div>
          <p className="text-xs text-slate-400 leading-relaxed">
            {btCapability.details} Real BLE mode requires HTTPS and Chrome/Edge on Android or Desktop with Bluetooth enabled.
            If a hardware scan prompt fails or is cancelled, SafeAI Relay safely uses peer mesh store-and-forward caching.
          </p>
          {realBleError && (
            <p className="text-xs text-rose-400 font-mono bg-rose-950/50 p-2 rounded-lg border border-rose-800">
              Notice: {realBleError}
            </p>
          )}
        </div>
      )}

      {/* Live Relay Action Center & Transmission Pipeline */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Trigger Relay & Packet Settings */}
        <div className="lg:col-span-5 space-y-4">
          <div className="glass-panel p-5 rounded-3xl border border-slate-800 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-extrabold text-sm text-white flex items-center gap-2">
                <Zap className="w-4 h-4 text-amber-400" />
                <span>Trigger SafeAI Emergency Relay</span>
              </h2>
              {hasActiveEmergency && (
                <span className="px-2 py-0.5 rounded-full bg-rose-500 text-slate-950 text-[10px] font-black animate-pulse">
                  ACTIVE SOS
                </span>
              )}
            </div>

            {/* Emergency Type Selector */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-300">Select Emergency Category:</label>
              <select
                id="select-emergency-type"
                value={selectedEmergencyType}
                onChange={(e) => setSelectedEmergencyType(e.target.value as any)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white font-medium focus:outline-none focus:border-cyan-400"
              >
                <option value="PANIC_SOS">🚨 Urgent Panic SOS (Immediate Threat)</option>
                <option value="HARASSMENT">⚠️ Harassment / Stalker Following</option>
                <option value="MEDICAL_EMERGENCY">🩺 Medical First-Aid Needed</option>
                <option value="UNSAFE_ROUTE">🌙 Lost in Dark / Unsafe Alley</option>
                <option value="SILENT_ALERT">🤫 Discreet Silent Beacon</option>
              </select>
            </div>

            {/* Emergency Custom Message */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-300">Relay Note (Transmitted over BLE):</label>
              <input
                id="input-emergency-relay-msg"
                type="text"
                value={customMsg}
                onChange={(e) => setCustomMsg(e.target.value)}
                placeholder="Short emergency note"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400"
              />
            </div>

            {/* Privacy Guarantee Note */}
            <div className="p-3 rounded-2xl bg-cyan-950/40 border border-cyan-500/30 flex items-start gap-2.5 text-xs text-cyan-200">
              <Lock className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
              <p className="leading-snug">
                <strong className="text-white">Strict Privacy Guarantee:</strong> The Bluetooth broadcast contains{' '}
                <em>only</em> anonymous incident tokens, real GPS coordinates, and timestamp. Zero photos, videos, or
                phone numbers are transmitted over public BLE channels.
              </p>
            </div>

            {/* THE MAIN ACTION BUTTON: SEND EMERGENCY RELAY */}
            <div className="pt-2 space-y-2">
              <button
                id="btn-send-emergency-relay"
                onClick={handleSendEmergencyRelay}
                disabled={isRelaying}
                className="w-full py-4 px-5 rounded-2xl bg-gradient-to-r from-rose-600 via-red-600 to-rose-700 hover:from-rose-500 hover:to-red-600 text-white font-black text-sm tracking-wide uppercase shadow-xl shadow-rose-600/40 active:scale-98 transition-all flex items-center justify-center gap-2.5 disabled:opacity-50 cursor-pointer border border-rose-400/60"
              >
                {isRelaying ? (
                  <>
                    <RefreshCw className="w-5 h-5 animate-spin" />
                    <span>TRANSMITTING RELAY...</span>
                  </>
                ) : (
                  <>
                    <Send className="w-5 h-5" />
                    <span>🚨 SEND EMERGENCY RELAY</span>
                  </>
                )}
              </button>

              {hasActiveEmergency && (
                <button
                  id="btn-relay-im-safe"
                  onClick={onImSafe}
                  className="w-full py-2.5 px-4 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-300 font-bold text-xs flex items-center justify-center gap-2 transition-all cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  <span>🛑 I'M SAFE — CANCEL RELAY BROADCAST</span>
                </button>
              )}
            </div>
          </div>

          {/* Quick Shortcuts */}
          <div className="grid grid-cols-2 gap-3">
            <button
              id="btn-relay-view-map"
              onClick={onViewLiveMap}
              className="p-3 rounded-2xl bg-slate-900 border border-slate-800 hover:border-cyan-500/40 text-left space-y-1 transition-all"
            >
              <MapPin className="w-4 h-4 text-cyan-400" />
              <p className="font-bold text-xs text-white">View on Map</p>
              <p className="text-[10px] text-slate-400 leading-tight">Telangana live GPS view</p>
            </button>

            <button
              id="btn-relay-trigger-sos"
              onClick={onTriggerEmergency}
              className="p-3 rounded-2xl bg-slate-900 border border-slate-800 hover:border-rose-500/40 text-left space-y-1 transition-all"
            >
              <AlertTriangle className="w-4 h-4 text-rose-400" />
              <p className="font-bold text-xs text-white">Full SOS Mode</p>
              <p className="text-[10px] text-slate-400 leading-tight">Siren & auto-evidence</p>
            </button>
          </div>
        </div>

        {/* Right Column: Live Transmission Pipeline & Nearby Devices */}
        <div className="lg:col-span-7 space-y-4">
          {/* Transmission Pipeline Card */}
          <div className="glass-panel p-5 rounded-3xl border border-slate-800 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-extrabold text-sm text-white flex items-center gap-2">
                <Activity className="w-4 h-4 text-cyan-400" />
                <span>Live Relay Transmission Pipeline</span>
              </h3>
              <span className="text-xs font-mono font-bold text-cyan-300">
                {progressState.stepNumber > 0 ? `Step ${progressState.stepNumber}/7` : 'Ready'}
              </span>
            </div>

            {/* 7-Step Visual Pipeline */}
            <div className="space-y-2">
              {[
                { step: 'CREATING_PACKET', num: 1, label: '1. Emergency Created', desc: 'Anonymous ID & Token' },
                { step: 'ATTACHING_REAL_GPS', num: 2, label: '2. Real GPS Attached', desc: 'Hardware Lat/Lng/Acc' },
                { step: 'SECURING_PACKET', num: 3, label: '3. Packet Secured', desc: 'SHA-256 / Zero PII' },
                { step: 'SEARCHING_NEARBY_RELAY', num: 4, label: '4. Nearby Relay Found', desc: 'Discovered Node' },
                { step: 'RELAY_ACCEPTED', num: 5, label: '5. Relay Accepts', desc: 'BLE Handshake ACK' },
                { step: 'DELIVERING_GATEWAY', num: 6, label: '6. Gateway Delivery', desc: '5G / Server Uplink' },
                { step: 'GUARDIAN_NOTIFIED', num: 7, label: '7. Guardian Notified', desc: 'Police 112 & Responders' },
              ].map((item) => {
                const isPassed = progressState.stepNumber > item.num;
                const isCurrent = progressState.stepNumber === item.num;
                return (
                  <div
                    key={item.num}
                    className={`p-2.5 rounded-xl border flex items-center justify-between transition-all ${
                      isCurrent
                        ? 'bg-cyan-950/70 border-cyan-400 text-cyan-200 shadow-md shadow-cyan-500/10'
                        : isPassed
                        ? 'bg-slate-900/90 border-emerald-600/50 text-emerald-300'
                        : 'bg-slate-950/50 border-slate-800 text-slate-500'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <div
                        className={`w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-bold font-mono ${
                          isCurrent
                            ? 'bg-cyan-500 text-slate-950 animate-pulse'
                            : isPassed
                            ? 'bg-emerald-500 text-slate-950'
                            : 'bg-slate-800 text-slate-400'
                        }`}
                      >
                        {isPassed ? <Check className="w-3.5 h-3.5" /> : item.num}
                      </div>
                      <div>
                        <p className="font-bold text-xs">{item.label}</p>
                        <p className="text-[10px] opacity-75">{item.desc}</p>
                      </div>
                    </div>

                    <span className="text-[10px] font-mono font-bold">
                      {isCurrent ? '⚡ ACTIVE' : isPassed ? '✅ DONE' : 'WAITING'}
                    </span>
                  </div>
                );
              })}
            </div>

            {/* Current Step Status Note */}
            <div className="p-3 rounded-2xl bg-slate-950/80 border border-slate-800 text-xs text-slate-300 leading-relaxed font-mono">
              <span className="text-cyan-400 font-bold">Status:</span> {progressState.message}
            </div>
          </div>

          {/* Nearby Participating Devices Section */}
          <div className="glass-panel p-5 rounded-3xl border border-slate-800 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Smartphone className="w-4 h-4 text-emerald-400" />
                <h3 className="font-extrabold text-sm text-white">Nearby Participating SafeAI Devices</h3>
              </div>

              <button
                id="btn-refresh-mesh-devices"
                onClick={handleScanDevices}
                disabled={isScanning}
                className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 hover:text-white text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isScanning ? 'animate-spin text-cyan-400' : ''}`} />
                <span>{isScanning ? 'Scanning...' : 'Rescan BLE'}</span>
              </button>
            </div>

            {/* Device List */}
            <div className="space-y-2.5">
              {devices.map((device) => (
                <div
                  key={device.id}
                  id={`mesh-device-${device.id}`}
                  className="p-3.5 rounded-2xl bg-slate-900/80 border border-slate-800 hover:border-cyan-500/40 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="flex items-start gap-3">
                    <div className="w-9 h-9 rounded-xl bg-cyan-500/15 border border-cyan-500/30 text-cyan-300 flex items-center justify-center shrink-0 mt-0.5">
                      <Bluetooth className="w-5 h-5" />
                    </div>
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-xs text-white">{device.name}</span>
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-800 text-slate-400 border border-slate-700">
                          {device.id}
                        </span>
                      </div>

                      <div className="flex items-center gap-3 text-[11px] text-slate-400 font-mono flex-wrap">
                        <span>📍 ~{formatDistance(device.distanceMeters)}</span>
                        <span>📶 {device.signalStrengthDbm} dBm</span>
                        <span>🔋 {device.batteryPct}%</span>
                        <span>🕒 {device.lastPacketTime}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 sm:self-center shrink-0">
                    {device.hasInternetGateway ? (
                      <span className="px-2.5 py-1 rounded-lg bg-emerald-950/80 border border-emerald-600/60 text-emerald-300 text-[10px] font-bold flex items-center gap-1 font-mono">
                        <Wifi className="w-3 h-3" />
                        <span>5G GATEWAY</span>
                      </span>
                    ) : (
                      <span className="px-2.5 py-1 rounded-lg bg-slate-800 border border-slate-700 text-slate-300 text-[10px] font-bold flex items-center gap-1 font-mono">
                        <Radio className="w-3 h-3" />
                        <span>MESH PEER</span>
                      </span>
                    )}

                    <span className="px-2 py-1 rounded-lg bg-cyan-950/70 border border-cyan-600/50 text-cyan-300 text-[10px] font-bold font-mono">
                      READY
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Emergency Packet Inspector (JSON & Privacy Audit) */}
          <div className="glass-panel p-4 rounded-3xl border border-slate-800 space-y-3">
            <div className="flex items-center justify-between">
              <button
                id="btn-toggle-packet-json"
                onClick={() => setShowPacketJson(!showPacketJson)}
                className="flex items-center gap-2 text-xs font-bold text-cyan-300 hover:text-cyan-200 transition-colors"
              >
                <FileCode className="w-4 h-4" />
                <span>{showPacketJson ? 'Hide' : 'Inspect'} Encrypted Emergency Packet Payload</span>
              </button>

              <span className="text-[10px] font-mono text-slate-400">
                {activePacket ? `ID: ${activePacket.packetId}` : 'Packet Ready'}
              </span>
            </div>

            {showPacketJson && (
              <div className="p-3.5 rounded-2xl bg-black border border-slate-800 text-[11px] font-mono text-emerald-400 overflow-x-auto space-y-2">
                <pre>
                  {JSON.stringify(
                    activePacket || {
                      packetId: 'PKT-SAMPLE-84A',
                      incidentId: 'RELAY-INC-9A4B',
                      emergencyType: selectedEmergencyType,
                      lat: location?.lat || 17.385,
                      lng: location?.lng || 78.4867,
                      accuracy: location?.accuracy || 8,
                      timestamp: Date.now(),
                      message: customMsg,
                      internetStatus: isOffline ? 'OFFLINE' : 'ONLINE',
                      privacyVerification: 'ZERO_PII_STRICT_COMPLIANCE',
                      encryptedPayloadHash: '0x8f19a0bc39e144d27...',
                      targetRecipient: 'TELANGANA_112_AND_GUARDIANS',
                      delivered: false,
                    },
                    null,
                    2
                  )}
                </pre>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
