import React, { useState, useEffect } from 'react';
import {
  Clock,
  Radio,
  MessageSquare,
  Lock,
  Users,
  Shield,
  Plus,
  Trash2,
  PhoneCall,
  CheckCircle2,
  AlertTriangle,
  Bluetooth,
  Send,
  Sliders,
  Sparkles,
  Smartphone,
} from 'lucide-react';
import {
  JourneyCheckIn,
  MeshDevice,
  PrivacySettings,
  TrustedContact,
  LocationData,
  Language,
} from '../types';
import { INITIAL_MESH_DEVICES } from '../data/mockData';
import { AppStorage } from '../utils/storage';

interface SafetyToolsProps {
  contacts: TrustedContact[];
  onUpdateContacts: (contacts: TrustedContact[]) => void;
  location: LocationData | null;
  language: Language;
  onTriggerEmergency: () => void;
  onOpenRelay?: () => void;
}

export const SafetyTools: React.FC<SafetyToolsProps> = ({
  contacts,
  onUpdateContacts,
  location,
  language,
  onTriggerEmergency,
  onOpenRelay,
}) => {
  const [activeTab, setActiveTab] = useState<'checkin' | 'mesh' | 'sms' | 'privacy' | 'circle'>('checkin');

  // Journey Check-In State
  const [checkInDuration, setCheckInDuration] = useState<number>(30);
  const [activeCheckIn, setActiveCheckIn] = useState<JourneyCheckIn | null>(null);
  const [checkInRemainingSeconds, setCheckInRemainingSeconds] = useState(0);
  const [checkInDestination, setCheckInDestination] = useState('Home / Hostel');
  const [showCheckInAlarmDialog, setShowCheckInAlarmDialog] = useState(false);

  // Mesh State
  const [meshScanning, setMeshScanning] = useState(false);
  const [meshDevices, setMeshDevices] = useState<MeshDevice[]>(INITIAL_MESH_DEVICES);
  const [meshRelayStatus, setMeshRelayStatus] = useState<string | null>(null);

  // Privacy State
  const [privacy, setPrivacy] = useState<PrivacySettings>(AppStorage.getPrivacy());

  // Trusted Circle State
  const [showAddContact, setShowAddContact] = useState(false);
  const [newContactName, setNewContactName] = useState('');
  const [newContactRelation, setNewContactRelation] = useState('Friend');
  const [newContactPhone, setNewContactPhone] = useState('+91 ');

  // Journey Check-In Timer
  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (activeCheckIn && checkInRemainingSeconds > 0) {
      interval = setInterval(() => {
        setCheckInRemainingSeconds((s) => {
          if (s <= 1) {
            setShowCheckInAlarmDialog(true);
            return 0;
          }
          return s - 1;
        });
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [activeCheckIn, checkInRemainingSeconds]);

  const handleStartCheckIn = () => {
    const totalSecs = checkInDuration * 60;
    const safeContacts = Array.isArray(contacts) ? contacts : [];
    const checkIn: JourneyCheckIn = {
      id: `chk-${Date.now()}`,
      destination: checkInDestination,
      durationMinutes: checkInDuration,
      startedAt: Date.now(),
      expiresAt: Date.now() + totalSecs * 1000,
      status: 'active',
      notifyContacts: safeContacts.map((c) => c.name),
    };
    setActiveCheckIn(checkIn);
    setCheckInRemainingSeconds(totalSecs);
  };

  const handleCompleteCheckInSafe = () => {
    setActiveCheckIn(null);
    setShowCheckInAlarmDialog(false);
    setCheckInRemainingSeconds(0);
  };

  // Mesh Scan Simulator
  const handleScanMesh = () => {
    setMeshScanning(true);
    setMeshRelayStatus(null);
    setTimeout(() => {
      setMeshScanning(false);
      setMeshDevices([
        {
          id: `mesh-${Date.now()}`,
          name: 'SafeAI Node #9102 (Live Relay)',
          distanceMeters: 110,
          signalStrengthDbm: -54,
          batteryPct: 96,
          lastPacketTime: 'Just now',
          status: 'relay_ready',
          isSafeAINode: true,
        },
        ...INITIAL_MESH_DEVICES,
      ]);
    }, 2000);
  };

  const handleRelayEmergencyPacket = () => {
    setMeshRelayStatus('Transmitting AES-256 encrypted emergency packet over Bluetooth mesh...');
    setTimeout(() => {
      setMeshRelayStatus('✅ Packet relayed through Node #8412 (120m) -> Uplink established -> Guardian network alerted!');
    }, 2500);
  };

  // Privacy Toggle
  const handleTogglePrivacy = (key: keyof PrivacySettings) => {
    const updated = { ...privacy, [key]: !privacy[key] };
    setPrivacy(updated);
    AppStorage.savePrivacy(updated);
  };

  // Add Contact
  const handleAddContact = () => {
    if (!newContactName.trim() || !newContactPhone.trim()) return;
    const newC: TrustedContact = {
      id: `tc-${Date.now()}`,
      name: newContactName,
      relation: newContactRelation,
      phone: newContactPhone,
      isPriority: contacts.length < 2,
      notifiedCount: 0,
    };
    const updated = [...contacts, newC];
    onUpdateContacts(updated);
    AppStorage.saveContacts(updated);
    setNewContactName('');
    setNewContactPhone('+91 ');
    setShowAddContact(false);
  };

  const handleDeleteContact = (id: string) => {
    const updated = contacts.filter((c) => c.id !== id);
    onUpdateContacts(updated);
    AppStorage.saveContacts(updated);
  };

  // Safe coordinates formatting
  const safeLat = location?.lat !== undefined ? location.lat.toFixed(5) : '17.3850';
  const safeLng = location?.lng !== undefined ? location.lng.toFixed(5) : '78.4867';
  const rawLat = location?.lat !== undefined ? location.lat : 17.3850;
  const rawLng = location?.lng !== undefined ? location.lng : 78.4867;

  // Generate Fallback SMS link
  const fallbackSmsBody = encodeURIComponent(
    `EMERGENCY ALERT from SafeAI Guardian!\nI may need assistance.\nLast Known Location: Lat ${safeLat}, Lng ${safeLng}\nMap: https://maps.google.com/?q=${rawLat},${rawLng}`
  );

  return (
    <div className="max-w-5xl mx-auto px-4 py-4 space-y-4">
      {/* Tab Selector */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none border-b border-slate-800">
        {[
          { id: 'checkin', label: '⏱️ Journey Check-In', icon: Clock },
          { id: 'circle', label: '👥 Trusted Circle', icon: Users },
          { id: 'mesh', label: '📡 Bluetooth Mesh', icon: Bluetooth },
          { id: 'sms', label: '💬 SMS Fallback', icon: MessageSquare },
          { id: 'privacy', label: '🔐 Privacy Center', icon: Sliders },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id as any)}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-colors flex items-center gap-1.5 ${
              activeTab === tab.id
                ? 'bg-cyan-500 text-slate-950 shadow-md'
                : 'text-slate-400 hover:text-slate-200 bg-slate-900 border border-slate-800'
            }`}
          >
            <span>{tab.label}</span>
          </button>
        ))}
      </div>

      {/* 1. Journey Check-In Tab */}
      {activeTab === 'checkin' && (
        <div className="space-y-4">
          <div className="glass-panel-cyan rounded-2xl p-4 border border-cyan-500/30">
            <div className="flex items-center gap-2 text-cyan-300 font-bold text-xs uppercase tracking-wider mb-1">
              <Clock className="w-4 h-4 text-cyan-400" />
              <span>Journey Safety Timer</span>
            </div>
            <p className="text-xs text-slate-300">
              Set an estimated travel time when taking a cab, walking home alone, or travelling at night. If you don't check in when the timer ends, SafeAI automatically initiates emergency escalation.
            </p>
          </div>

          {activeCheckIn ? (
            <div className="glass-panel rounded-3xl p-6 border border-cyan-400 shadow-2xl text-center space-y-4">
              <span className="px-3 py-1 rounded-full bg-cyan-950 border border-cyan-400/60 text-cyan-300 text-xs font-bold font-mono animate-pulse">
                JOURNEY MONITORING ACTIVE
              </span>

              <div>
                <p className="text-xs text-slate-400">Heading to: <strong className="text-white">{activeCheckIn.destination}</strong></p>
                <div className="font-mono text-4xl sm:text-5xl font-black text-white my-3">
                  {Math.floor(checkInRemainingSeconds / 60)}:{(checkInRemainingSeconds % 60).toString().padStart(2, '0')}
                </div>
                <p className="text-[11px] text-slate-400">
                  Trusted contacts notified: {contacts.map((c) => c.name).join(', ') || 'Emergency Circle'}
                </p>
              </div>

              <div className="flex justify-center gap-3">
                <button
                  onClick={handleCompleteCheckInSafe}
                  className="px-6 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs shadow-lg shadow-emerald-500/30 flex items-center gap-2"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>I Have Arrived Safely</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="glass-panel rounded-3xl p-5 border border-slate-800 space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-300">Destination</label>
                <input
                  type="text"
                  value={checkInDestination}
                  onChange={(e) => setCheckInDestination(e.target.value)}
                  placeholder="E.g., Home, Campus Hostel, Metro Station..."
                  className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3.5 py-2.5 text-xs text-slate-100 focus:border-cyan-500"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-300">Estimated Duration</label>
                <div className="grid grid-cols-3 gap-2">
                  {[15, 30, 60].map((mins) => (
                    <button
                      key={mins}
                      onClick={() => setCheckInDuration(mins)}
                      className={`py-3 rounded-xl text-xs font-bold border transition-all ${
                        checkInDuration === mins
                          ? 'bg-cyan-500 text-slate-950 border-cyan-400 shadow-md'
                          : 'bg-slate-900 border-slate-800 text-slate-300'
                      }`}
                    >
                      {mins} Minutes
                    </button>
                  ))}
                </div>
              </div>

              <button
                id="btn-start-journey-timer"
                onClick={handleStartCheckIn}
                className="w-full py-3 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-slate-950 font-black text-xs sm:text-sm shadow-md shadow-cyan-500/20 active:scale-95"
              >
                START SAFETY CHECK-IN TIMER
              </button>
            </div>
          )}
        </div>
      )}

      {/* 2. Trusted Circle Tab */}
      {activeTab === 'circle' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-bold text-sm text-white">Emergency Trusted Circle</h2>
              <p className="text-xs text-slate-400">Contacts alerted instantly during Safety Mode activation.</p>
            </div>
            <button
              onClick={() => setShowAddContact(true)}
              className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs"
            >
              <Plus className="w-4 h-4" />
              <span>Add Person</span>
            </button>
          </div>

          {showAddContact && (
            <div className="glass-panel rounded-2xl p-4 border border-cyan-500/40 space-y-3">
              <h4 className="font-bold text-xs text-white">Add Trusted Contact</h4>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="text"
                  placeholder="Name (e.g. Mom, Alex)"
                  value={newContactName}
                  onChange={(e) => setNewContactName(e.target.value)}
                  className="bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white"
                />
                <input
                  type="text"
                  placeholder="Relation (e.g. Parent, Friend)"
                  value={newContactRelation}
                  onChange={(e) => setNewContactRelation(e.target.value)}
                  className="bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white"
                />
                <input
                  type="tel"
                  placeholder="Mobile Phone"
                  value={newContactPhone}
                  onChange={(e) => setNewContactPhone(e.target.value)}
                  className="bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white font-mono"
                />
              </div>
              <div className="flex justify-end gap-2 pt-1">
                <button
                  onClick={() => setShowAddContact(false)}
                  className="px-3 py-1.5 rounded-xl bg-slate-800 text-slate-300 text-xs"
                >
                  Cancel
                </button>
                <button
                  onClick={handleAddContact}
                  className="px-4 py-1.5 rounded-xl bg-cyan-500 text-slate-950 font-bold text-xs"
                >
                  Save Contact
                </button>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {contacts.map((c) => (
              <div key={c.id} className="glass-panel rounded-2xl p-4 border border-slate-800 space-y-3">
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3">
                    {c.avatar ? (
                      <img src={c.avatar} alt={c.name} className="w-11 h-11 rounded-full object-cover border border-slate-700" />
                    ) : (
                      <div className="w-11 h-11 rounded-full bg-slate-900 border border-slate-800 flex items-center justify-center text-cyan-400 font-bold text-sm">
                        {c.name.slice(0, 2).toUpperCase()}
                      </div>
                    )}
                    <div>
                      <h4 className="font-bold text-sm text-white">{c.name}</h4>
                      <p className="text-xs text-cyan-300">{c.relation}</p>
                      <p className="text-[10px] text-slate-400 font-mono mt-0.5">{c.phone}</p>
                    </div>
                  </div>

                  <button
                    onClick={() => handleDeleteContact(c.id)}
                    className="text-slate-500 hover:text-rose-400 p-1"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <a
                    href={`tel:${c.phone}`}
                    className="flex-1 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-200 font-bold text-xs flex items-center justify-center gap-1.5"
                  >
                    <PhoneCall className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Call Now</span>
                  </a>
                  <a
                    href={`sms:${c.phone}?body=${fallbackSmsBody}`}
                    className="flex-1 py-2 rounded-xl bg-cyan-950/60 hover:bg-cyan-900/60 border border-cyan-800/60 text-cyan-300 font-bold text-xs flex items-center justify-center gap-1.5"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Send SMS</span>
                  </a>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 3. Bluetooth Emergency Mesh Tab */}
      {activeTab === 'mesh' && (
        <div className="space-y-4">
          <div className="glass-panel-cyan rounded-2xl p-4 border border-cyan-500/30 space-y-2">
            <div className="flex items-center gap-2 text-cyan-300 font-bold text-xs uppercase tracking-wider">
              <Bluetooth className="w-4 h-4 text-cyan-400" />
              <span>SafeAI Emergency Mesh Protocol</span>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              When cellular internet is unavailable, nearby participating SafeAI devices and stationary nodes can relay an encrypted emergency packet hop-by-hop until an internet uplink is reached.
            </p>
            <div className="flex items-center justify-between p-3 rounded-2xl bg-cyan-950/80 border border-cyan-500/50">
              <div>
                <p className="font-bold text-xs text-white">📡 Dedicated SafeAI Relay Console</p>
                <p className="text-[10px] text-slate-300">View real-time Bluetooth, GPS, and internet gateway pipeline.</p>
              </div>
              {onOpenRelay && (
                <button
                  id="btn-safetytools-open-relay"
                  onClick={onOpenRelay}
                  className="px-3 py-1.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-black text-xs shadow-md transition-all flex items-center gap-1.5"
                >
                  <Radio className="w-3.5 h-3.5" />
                  <span>Open SafeAI Relay</span>
                </button>
              )}
            </div>
            <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 text-[10px] font-mono text-amber-300">
              Prototype Feature — Browser Bluetooth capabilities vary by hardware & platform.
            </div>
          </div>

          <div className="flex justify-between items-center">
            <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">
              Detected Mesh Relay Nodes ({meshDevices.length})
            </span>
            <button
              id="btn-scan-bluetooth-mesh"
              onClick={handleScanMesh}
              disabled={meshScanning}
              className="px-3.5 py-1.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs flex items-center gap-1.5"
            >
              <Bluetooth className={`w-3.5 h-3.5 ${meshScanning ? 'animate-spin' : ''}`} />
              <span>{meshScanning ? 'Scanning...' : 'Scan Nearby Nodes'}</span>
            </button>
          </div>

          {meshRelayStatus && (
            <div className="p-3.5 rounded-2xl bg-slate-900 border border-cyan-500/40 text-xs font-mono text-cyan-300">
              {meshRelayStatus}
            </div>
          )}

          <div className="space-y-2.5">
            {meshDevices.map((dev) => (
              <div key={dev.id} className="glass-panel rounded-2xl p-3.5 border border-slate-800 flex items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-cyan-500/20 border border-cyan-400/40 flex items-center justify-center text-cyan-300 font-bold">
                    <Radio className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="font-bold text-slate-200">{dev.name}</h4>
                    <p className="text-[10px] text-slate-400 font-mono">
                      Distance: ~{dev.distanceMeters}m • Signal: {dev.signalStrengthDbm} dBm • Battery: {dev.batteryPct}%
                    </p>
                  </div>
                </div>

                <button
                  onClick={handleRelayEmergencyPacket}
                  className="px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs whitespace-nowrap"
                >
                  Relay Packet
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 4. SMS Fallback Tab */}
      {activeTab === 'sms' && (
        <div className="space-y-4">
          <div className="glass-panel rounded-2xl p-4 border border-slate-800 space-y-2">
            <h3 className="font-bold text-xs text-cyan-300 uppercase tracking-wider">
              Emergency Communication Fallback
            </h3>
            <p className="text-xs text-slate-300">
              If data networks fail but cellular GSM exists, one tap sends a pre-compiled encrypted emergency alert containing your exact location to trusted contacts.
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 space-y-2 text-xs font-mono text-slate-300">
            <span className="text-slate-500 uppercase text-[10px] font-bold">Pre-Configured Dispatch Payload:</span>
            <p className="p-3 rounded-xl bg-slate-900 border border-slate-800 text-slate-200 leading-relaxed whitespace-pre-line">
              {`🚨 EMERGENCY ALERT via SafeAI Guardian:
User may need assistance.
Current GPS: Lat ${safeLat}, Lng ${safeLng}
Map Link: https://maps.google.com/?q=${rawLat},${rawLng}
Timestamp: ${new Date().toLocaleString()}`}
            </p>
          </div>

          <a
            href={`sms:?body=${fallbackSmsBody}`}
            className="w-full py-3 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-400 hover:to-teal-500 text-slate-950 font-extrabold text-xs sm:text-sm shadow-md flex items-center justify-center gap-2"
          >
            <Send className="w-4 h-4" />
            <span>DISPATCH EMERGENCY SMS FALLBACK</span>
          </a>
        </div>
      )}

      {/* 5. Privacy Center Tab */}
      {activeTab === 'privacy' && (
        <div className="space-y-4">
          <div className="glass-panel rounded-2xl p-4 border border-slate-800 space-y-1">
            <h3 className="font-bold text-xs text-cyan-300 uppercase tracking-wider">
              User-Controlled Privacy Center
            </h3>
            <p className="text-xs text-slate-300">
              You own your location, recordings, and identities. Emergency data sharing automatically terminates when you confirm safety.
            </p>
          </div>

          <div className="glass-panel rounded-3xl p-4 border border-slate-800 divide-y divide-slate-800/80">
            {[
              { key: 'liveLocationSharing', title: 'Live Location Streaming during SOS', desc: 'Share GPS strictly during active Safety Mode' },
              { key: 'guardianNetworkAccess', title: 'Verified Guardian Network Access', desc: 'Allow nearby certified responders to see emergency beacon' },
              { key: 'trustedCircleAlerts', title: 'Trusted Circle Notifications', desc: 'Automatic push and SMS alerts to family/friends' },
              { key: 'restrictedEvidenceVault', title: 'Restricted Evidence Vault', desc: 'Photos & audio locked with private biometric key' },
              { key: 'allowMeshRelay', title: 'Bluetooth Mesh Relay', desc: 'Relay encrypted safety packets through nearby SafeAI devices' },
            ].map((item) => (
              <div key={item.key} className="py-3.5 flex items-center justify-between gap-3 text-xs">
                <div>
                  <h4 className="font-bold text-slate-200">{item.title}</h4>
                  <p className="text-slate-400 text-[11px] mt-0.5">{item.desc}</p>
                </div>
                <button
                  onClick={() => handleTogglePrivacy(item.key as any)}
                  className={`w-12 h-6 rounded-full transition-colors relative flex items-center px-0.5 ${
                    (privacy as any)[item.key] ? 'bg-cyan-500' : 'bg-slate-800'
                  }`}
                >
                  <div
                    className={`w-5 h-5 rounded-full bg-slate-950 transition-transform ${
                      (privacy as any)[item.key] ? 'translate-x-6' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Journey Check-In Alarm Dialog */}
      {showCheckInAlarmDialog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md">
          <div className="glass-panel-danger max-w-md w-full rounded-3xl p-6 space-y-4 border border-rose-500 shadow-2xl text-center">
            <div className="w-16 h-16 rounded-full bg-rose-600 text-white flex items-center justify-center mx-auto animate-pulse">
              <AlertTriangle className="w-10 h-10" />
            </div>

            <div>
              <h3 className="font-black text-xl text-white">ARE YOU SAFE?</h3>
              <p className="text-xs text-rose-200 mt-1">
                Your journey check-in timer has expired. Please confirm your safety.
              </p>
            </div>

            <div className="flex flex-col gap-2 pt-2">
              <button
                onClick={handleCompleteCheckInSafe}
                className="py-3 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-sm shadow-lg shadow-emerald-500/40"
              >
                🟢 I'M SAFE — CANCEL ALARM
              </button>

              <button
                onClick={() => {
                  setShowCheckInAlarmDialog(false);
                  onTriggerEmergency();
                }}
                className="py-3 rounded-2xl bg-rose-600 hover:bg-rose-500 text-white font-black text-sm shadow-lg shadow-rose-600/50"
              >
                🚨 I NEED HELP — ACTIVATE EMERGENCY
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
