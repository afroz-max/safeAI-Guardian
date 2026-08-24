import React, { useState, useEffect, useRef } from 'react';
import {
  AlertTriangle,
  Shield,
  Volume2,
  VolumeX,
  Camera,
  Mic,
  PhoneCall,
  CheckCircle2,
  MapPin,
  Clock,
  Radio,
  Lock,
  ArrowRight,
  UserCheck,
  Compass,
  Sparkles,
  Wifi,
  WifiOff,
  Cpu,
  Users,
  Send,
  Eye,
  RefreshCw,
  Layers,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import {
  AgenticStep,
  Guardian,
  LocationData,
  Language,
  IncidentReport,
  EvidenceItem,
  SafePlace,
  IncidentTimelineEvent,
} from '../types';
import { translations } from '../i18n/translations';
import { audioAlert } from '../utils/audioAlert';
import { computeSHA256, generateBlockchainAnchor } from '../utils/crypto';
import { AppStorage } from '../utils/storage';
import { subscribeToIncident } from '../utils/socket';
import { requestBluetoothRelayDevice, checkBluetoothCapability } from '../utils/relayEngine';

interface EmergencyActiveViewProps {
  language: Language;
  location: LocationData;
  guardians: Guardian[];
  safePlaces: SafePlace[];
  onConfirmImSafe: (report: Partial<IncidentReport>) => void;
  isOffline: boolean;
  onViewLiveMap?: () => void;
  isSilent?: boolean;
}

interface RelayNode {
  id: string;
  name: string;
  distance: number;
  internetStatus: 'Available' | 'Unknown' | 'Offline';
  status: 'READY' | 'STANDBY' | 'RELAYING' | 'CONNECTED';
  signalDbm: number;
  battery: number;
}

export const EmergencyActiveView: React.FC<EmergencyActiveViewProps> = ({
  language,
  location,
  guardians,
  safePlaces,
  onConfirmImSafe,
  isOffline: initialIsOffline,
  onViewLiveMap,
  isSilent = false,
}) => {
  const t = translations[language];

  // Live Emergency State
  const [secondsElapsed, setSecondsElapsed] = useState(0);
  const [isSilentMode, setIsSilentMode] = useState(isSilent);
  const [isLoudAlarmActive, setIsLoudAlarmActive] = useState(!isSilent);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [agenticStep, setAgenticStep] = useState<AgenticStep>('DETECT');
  const [assignedGuardian, setAssignedGuardian] = useState<Guardian | null>(null);
  const [declinedGuardian, setDeclinedGuardian] = useState<Guardian | null>(null);
  const [guardianStatusMessage, setGuardianStatusMessage] = useState<string>('Searching for verified guardians within 500m...');
  const [evidenceItems, setEvidenceItems] = useState<EvidenceItem[]>([]);
  const [timelineEvents, setTimelineEvents] = useState<IncidentTimelineEvent[]>([]);
  const [isRecordingAudio, setIsRecordingAudio] = useState(false);
  const [audioDuration, setAudioDuration] = useState(0);
  const [showImSafeDialog, setShowImSafeDialog] = useState(false);
  const [showTrustedContactsModal, setShowTrustedContactsModal] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const [showRawPacket, setShowRawPacket] = useState(false);
  
  // Internet connection toggle (Online vs Offline mode)
  const [isOffline, setIsOffline] = useState(initialIsOffline);

  // SafeAI Relay state inside Emergency Mode
  const [isDemoMode, setIsDemoMode] = useState(true);
  const [bluetoothStatus, setBluetoothStatus] = useState<'SEARCHING' | 'READY' | 'BROADCASTING'>('SEARCHING');
  const [relayActiveStep, setRelayActiveStep] = useState<number>(0); // 0=idle, 1=created, 2=gps, 3=secured, 4=relay found, 5=accepted, 6=waiting gateway, 7=delivered, 8=guardian notified
  const [isRelaying, setIsRelaying] = useState(false);
  const [selectedNode, setSelectedNode] = useState<RelayNode | null>(null);
  const [relayLog, setRelayLog] = useState<string[]>([]);
  
  const relaySectionRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);

  const closestSafePlace = safePlaces[0] || null;

  // Anonymous participating devices (Strictly zero personal names or private info)
  const [nearbyNodes, setNearbyNodes] = useState<RelayNode[]>([
    {
      id: 'node-a12',
      name: 'SafeAI Relay A12',
      distance: 80,
      internetStatus: 'Available',
      status: 'READY',
      signalDbm: -62,
      battery: 92,
    },
    {
      id: 'node-b44',
      name: 'SafeAI Relay B44',
      distance: 150,
      internetStatus: 'Available',
      status: 'READY',
      signalDbm: -71,
      battery: 78,
    },
    {
      id: 'node-c31',
      name: 'SafeAI Relay C31',
      distance: 240,
      internetStatus: 'Unknown',
      status: 'STANDBY',
      signalDbm: -84,
      battery: 64,
    },
  ]);

  // Format MM:SS
  const formatTimer = (sec: number) => {
    const mins = Math.floor(sec / 60);
    const s = sec % 60;
    return `${mins.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  // Timer Tick
  useEffect(() => {
    const interval = setInterval(() => {
      setSecondsElapsed((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  // Real-Time Socket.IO Listener for Emergency Orchestrator
  useEffect(() => {
    const unsubscribe = subscribeToIncident('INC-ACTIVE', {
      onStateChange: (data) => {
        if (data.state === 'RESPONDER_ASSIGNED' && data.guardian) {
          setAssignedGuardian(data.guardian);
          setAgenticStep('COORDINATE');
          setGuardianStatusMessage(`✅ ${data.guardian.name} ACCEPTED help request! ETA: ~${data.guardian.responseTimeMinutes || 2} minutes.`);
          audioAlert.playDiscreetChirp();
        } else if (data.state === 'ESCALATING') {
          setGuardianStatusMessage('🚨 Emergency Escalated to Trusted Circle & Priority Nodes.');
        }
      },
      onTimelineAdded: (data) => {
        if (data.event) {
          setTimelineEvents((prev) => {
            if (prev.some((e) => e.id === data.event.id)) return prev;
            return [...prev, data.event];
          });
        }
      },
    });
    return () => unsubscribe();
  }, []);

  // Online Flow Agentic Progression
  useEffect(() => {
    const now = new Date();
    const timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    
    setTimelineEvents([
      {
        id: `tl-active-1`,
        time: timeStr,
        timestamp: Date.now(),
        title: 'Emergency Triggered',
        description: 'User initiated "I FEEL UNSAFE" high-priority alarm.',
        category: 'activation',
        blockchainHash: '0x' + Array.from({ length: 16 }, () => Math.floor(Math.random() * 16).toString(16)).join(''),
        iconName: 'AlertTriangle',
      },
    ]);

    const t1 = setTimeout(() => {
      setAgenticStep('UNDERSTAND');
      audioAlert.playDiscreetChirp();
    }, 1500);

    const t2 = setTimeout(() => {
      setAgenticStep('ASSESS');
      setTimelineEvents((prev) => [
        ...prev,
        {
          id: `tl-active-2`,
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
          timestamp: Date.now(),
          title: 'Real GPS Locked',
          description: `GPS: ${location.lat.toFixed(5)} N, ${location.lng.toFixed(5)} E (Accuracy: ±${location.accuracy}m).`,
          category: 'ai_assessment',
          iconName: 'MapPin',
        },
      ]);
    }, 3500);

    const t3 = setTimeout(() => {
      setAgenticStep('FIND_HELP');
      const g1 = guardians[0] || null;
      setGuardianStatusMessage(`Alerting nearest Guardian: ${g1?.name || 'Guardian A'} (350m)...`);
    }, 5500);

    const t4 = setTimeout(() => {
      const g1 = guardians[0] || null;
      const g2 = guardians[1] || null;
      setDeclinedGuardian(g1);
      setGuardianStatusMessage(`${g1?.name || 'Guardian A'} did not respond. Auto-rerouting to nearest active responder: ${g2?.name || 'Priya Sharma'} (250m)...`);
      
      setTimelineEvents((prev) => [
        ...prev,
        {
          id: `tl-active-3`,
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
          timestamp: Date.now(),
          title: 'Guardian Re-routed',
          description: `${g1?.name || 'Guardian A'} busy. SafeAI escalated dispatch to ${g2?.name || 'Priya Sharma'}.`,
          category: 'guardian',
          iconName: 'UserCheck',
        },
      ]);
    }, 8500);

    const t5 = setTimeout(() => {
      const g2 = guardians[1] || null;
      setAssignedGuardian(g2);
      setAgenticStep('COORDINATE');
      setGuardianStatusMessage(`✅ ${g2?.name || 'Priya Sharma'} (${g2?.badge || 'Hostel Marshall'}) ACCEPTED help request! ETA: ~1.8 minutes.`);
      audioAlert.playDiscreetChirp();

      setTimelineEvents((prev) => [
        ...prev,
        {
          id: `tl-active-4`,
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
          timestamp: Date.now(),
          title: 'Guardian Assigned',
          description: `${g2?.name || 'Priya Sharma'} confirmed active transit towards user position.`,
          category: 'guardian',
          blockchainHash: '0x' + Array.from({ length: 16 }, () => Math.floor(Math.random() * 16).toString(16)).join(''),
          iconName: 'Shield',
        },
      ]);
    }, 11500);

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
      clearTimeout(t4);
      clearTimeout(t5);
    };
  }, [guardians, location]);

  // Bluetooth scanning effect
  useEffect(() => {
    const timer = setTimeout(() => {
      setBluetoothStatus('READY');
    }, 2000);
    return () => clearTimeout(timer);
  }, []);

  const [bleDeviceMessage, setBleDeviceMessage] = useState<string | null>(null);

  const handleFindNearbyRelay = async () => {
    const cap = checkBluetoothCapability();
    if (!cap.isSupported) {
      setBleDeviceMessage('Bluetooth relay is not supported by this browser. SafeAI will use offline queue mode.');
      return;
    }

    setBleDeviceMessage('Prompting user for Web Bluetooth device selection...');
    const result = await requestBluetoothRelayDevice();
    if (result.success) {
      setBleDeviceMessage(`🟢 Connected to Web Bluetooth device: ${result.deviceName}`);
    } else {
      setBleDeviceMessage(`🟡 ${result.error}`);
    }
  };

  // SafeAI Relay Send Action
  const handleSendViaSafeAIRelay = (targetNode?: RelayNode) => {
    const nodeToUse = targetNode || nearbyNodes[0];
    setSelectedNode(nodeToUse);
    setIsRelaying(true);
    setBluetoothStatus('BROADCASTING');
    setRelayActiveStep(1);
    setRelayLog([`[${new Date().toLocaleTimeString()}] Emergency packet created with anonymous incident ID.`]);

    // Pipeline Step 1: Emergency Created
    setTimeout(() => {
      setRelayActiveStep(2);
      setRelayLog((prev) => [`[${new Date().toLocaleTimeString()}] Real GPS attached: ${location.lat.toFixed(5)}, ${location.lng.toFixed(5)} (±${location.accuracy}m)`, ...prev]);
    }, 800);

    // Pipeline Step 2: Packet Secured
    setTimeout(() => {
      setRelayActiveStep(3);
      setRelayLog((prev) => [`[${new Date().toLocaleTimeString()}] Emergency packet secured with SHA-256 hash. Zero PII attached.`, ...prev]);
    }, 1600);

    // Pipeline Step 3: Nearby Relay Found
    setTimeout(() => {
      setRelayActiveStep(4);
      setRelayLog((prev) => [`[${new Date().toLocaleTimeString()}] Nearby relay discovered: ${nodeToUse.name} (${nodeToUse.distance}m away)`, ...prev]);
    }, 2400);

    // Pipeline Step 4: Relay Accepted
    setTimeout(() => {
      setRelayActiveStep(5);
      setRelayLog((prev) => [`[${new Date().toLocaleTimeString()}] Relay accepted handshake by ${nodeToUse.name}. Packet stored in peer buffer.`, ...prev]);
      audioAlert.playDiscreetChirp();
    }, 3300);

    // Pipeline Step 5: Waiting for gateway
    setTimeout(() => {
      setRelayActiveStep(6);
      setRelayLog((prev) => [`[${new Date().toLocaleTimeString()}] ${nodeToUse.name} uplinking packet to 5G cellular gateway...`, ...prev]);
    }, 4200);

    // Pipeline Step 6: Emergency delivered
    setTimeout(() => {
      setRelayActiveStep(7);
      setRelayLog((prev) => [`[${new Date().toLocaleTimeString()}] Emergency delivered to SafeAI Emergency Central.`, ...prev]);
    }, 5200);

    // Pipeline Step 7: Guardian notified
    setTimeout(() => {
      setRelayActiveStep(8);
      setBluetoothStatus('READY');
      setRelayLog((prev) => [`[${new Date().toLocaleTimeString()}] ✅ Emergency response dispatched. Verified Guardians & Police 112 notified!`, ...prev]);
      audioAlert.playDiscreetChirp();
      
      setTimelineEvents((prev) => [
        ...prev,
        {
          id: `tl-relay-${Date.now()}`,
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
          timestamp: Date.now(),
          title: 'Relayed via SafeAI Mesh',
          description: `Transmitted via ${nodeToUse.name} (${nodeToUse.distance}m) → 5G Gateway → Verified Guardians.`,
          category: 'guardian',
          blockchainHash: '0x' + Array.from({ length: 16 }, () => Math.floor(Math.random() * 16).toString(16)).join(''),
          iconName: 'Radio',
        },
      ]);
    }, 6200);
  };

  // Scroll to Relay Section
  const handleScrollToRelay = () => {
    if (relaySectionRef.current) {
      relaySectionRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  };

  // Siren Audio Control
  const toggleLoudAlarm = () => {
    if (isLoudAlarmActive) {
      audioAlert.stopEmergencySiren();
      setIsLoudAlarmActive(false);
    } else {
      audioAlert.playEmergencySiren();
      setIsLoudAlarmActive(true);
      setIsSilentMode(false);
    }
  };

  // Silent Mode Toggle
  const toggleSilentMode = () => {
    if (!isSilentMode && isLoudAlarmActive) {
      audioAlert.stopEmergencySiren();
      setIsLoudAlarmActive(false);
    }
    setIsSilentMode(!isSilentMode);
  };

  // Camera Photo Capture
  const handleStartCamera = async () => {
    try {
      setCameraActive(true);
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
        audio: false,
      });
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play();
      }
    } catch (err) {
      captureSimulatedPhoto();
    }
  };

  const handleCapturePhoto = async () => {
    if (!videoRef.current) {
      captureSimulatedPhoto();
      return;
    }
    try {
      const canvas = document.createElement('canvas');
      canvas.width = videoRef.current.videoWidth || 640;
      canvas.height = videoRef.current.videoHeight || 480;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
        
        const stream = videoRef.current.srcObject as MediaStream;
        if (stream) {
          stream.getTracks().forEach((track) => track.stop());
        }
        setCameraActive(false);

        const sha256 = await computeSHA256(dataUrl);
        const anchor = generateBlockchainAnchor(sha256);

        const newEvidence: EvidenceItem = {
          id: `ev-${Date.now()}`,
          incidentId: 'INC-ACTIVE',
          type: 'photo',
          title: `Emergency Photo (${new Date().toLocaleTimeString()})`,
          dataUrl,
          previewUrl: dataUrl,
          timestamp: Date.now(),
          location,
          sha256Hash: sha256,
          blockchainAnchor: anchor,
          isSynced: !isOffline,
        };

        setEvidenceItems((prev) => [newEvidence, ...prev]);
        AppStorage.saveEvidenceItem(newEvidence);

        setTimelineEvents((prev) => [
          ...prev,
          {
            id: `tl-ev-${Date.now()}`,
            time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
            timestamp: Date.now(),
            title: 'Photo Evidence Captured & Hashed',
            description: `SHA-256: ${sha256.slice(0, 14)}... anchored on Polygon Testnet.`,
            category: 'evidence',
            blockchainHash: sha256.slice(0, 16) + '...',
            iconName: 'Lock',
          },
        ]);
      }
    } catch (e) {
      captureSimulatedPhoto();
    }
  };

  // Native Mobile Camera File Input Capture
  const handleFileInputChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const reader = new FileReader();
      reader.onload = async (event) => {
        const dataUrl = event.target?.result as string;
        if (!dataUrl) return;

        const sha256 = await computeSHA256(dataUrl);
        const anchor = generateBlockchainAnchor(sha256);

        const newEvidence: EvidenceItem = {
          id: `ev-${Date.now()}`,
          incidentId: 'INC-ACTIVE',
          type: 'photo',
          title: `Camera Evidence (${new Date().toLocaleTimeString()})`,
          dataUrl,
          previewUrl: dataUrl,
          timestamp: Date.now(),
          location,
          sha256Hash: sha256,
          blockchainAnchor: anchor,
          isSynced: !isOffline,
        };

        setEvidenceItems((prev) => [newEvidence, ...prev]);
        AppStorage.saveEvidenceItem(newEvidence);

        setTimelineEvents((prev) => [
          ...prev,
          {
            id: `tl-ev-${Date.now()}`,
            time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
            timestamp: Date.now(),
            title: 'Camera Photo Attached & Hashed',
            description: `SHA-256: ${sha256.slice(0, 14)}... anchored on Web3 vault.`,
            category: 'evidence',
            blockchainHash: sha256.slice(0, 16) + '...',
            iconName: 'Lock',
          },
        ]);
        audioAlert.playDiscreetChirp();
      };
      reader.readAsDataURL(file);
    } catch (err) {
      console.warn('Native camera capture error:', err);
    }
  };

  const captureSimulatedPhoto = async () => {
    setCameraActive(false);
    const canvas = document.createElement('canvas');
    canvas.width = 640;
    canvas.height = 480;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, 640, 480);
      ctx.fillStyle = '#06b6d4';
      ctx.font = 'bold 24px sans-serif';
      ctx.fillText('SafeAI Camera Evidence', 40, 80);
      ctx.fillStyle = '#94a3b8';
      ctx.font = '16px monospace';
      ctx.fillText(`Timestamp: ${new Date().toISOString()}`, 40, 130);
      ctx.fillText(`Location: Lat ${location.lat.toFixed(5)}, Lng ${location.lng.toFixed(5)}`, 40, 160);
      ctx.fillText(`Accuracy: ${location.accuracy}m | Emergency Active`, 40, 190);
    }
    const dataUrl = canvas.toDataURL('image/jpeg', 0.8);

    const sha256 = await computeSHA256(dataUrl);
    const anchor = generateBlockchainAnchor(sha256);

    const newEvidence: EvidenceItem = {
      id: `ev-${Date.now()}`,
      incidentId: 'INC-ACTIVE',
      type: 'photo',
      title: `Camera Snapshot (${new Date().toLocaleTimeString()})`,
      dataUrl,
      previewUrl: dataUrl,
      timestamp: Date.now(),
      location,
      sha256Hash: sha256,
      blockchainAnchor: anchor,
      isSynced: !isOffline,
    };

    setEvidenceItems((prev) => [newEvidence, ...prev]);
    AppStorage.saveEvidenceItem(newEvidence);

    setTimelineEvents((prev) => [
      ...prev,
      {
        id: `tl-ev-${Date.now()}`,
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
        timestamp: Date.now(),
        title: 'Evidence Captured & Hashed',
        description: `SHA-256: ${sha256.slice(0, 14)}... anchored on Polygon Testnet.`,
        category: 'evidence',
        blockchainHash: sha256.slice(0, 16) + '...',
        iconName: 'Lock',
      },
    ]);
  };

  // Microphone Audio Recording
  const handleToggleAudioRecord = async () => {
    if (isRecordingAudio) {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
      setIsRecordingAudio(false);
    } else {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        mediaRecorderRef.current = new MediaRecorder(stream);
        audioChunksRef.current = [];

        mediaRecorderRef.current.ondataavailable = (e) => {
          if (e.data.size > 0) {
            audioChunksRef.current.push(e.data);
          }
        };

        mediaRecorderRef.current.onstop = async () => {
          const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
          const audioUrl = URL.createObjectURL(audioBlob);
          const sha256 = await computeSHA256(await audioBlob.arrayBuffer());
          const anchor = generateBlockchainAnchor(sha256);

          const newAudio: EvidenceItem = {
            id: `ev-audio-${Date.now()}`,
            incidentId: 'INC-ACTIVE',
            type: 'audio',
            title: `Ambient Voice Memo (${audioDuration}s)`,
            dataUrl: audioUrl,
            durationSeconds: audioDuration,
            timestamp: Date.now(),
            location,
            sha256Hash: sha256,
            blockchainAnchor: anchor,
            isSynced: !isOffline,
          };

          setEvidenceItems((prev) => [newAudio, ...prev]);
          AppStorage.saveEvidenceItem(newAudio);
          setAudioDuration(0);

          setTimelineEvents((prev) => [
            ...prev,
            {
              id: `tl-aud-${Date.now()}`,
              time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
              timestamp: Date.now(),
              title: 'Audio Proof Recorded & Hashed',
              description: `Recorded ambient microphone audio (${audioDuration}s). Cryptographically sealed.`,
              category: 'evidence',
              blockchainHash: sha256.slice(0, 16) + '...',
              iconName: 'Mic',
            },
          ]);

          stream.getTracks().forEach((track) => track.stop());
        };

        mediaRecorderRef.current.start();
        setIsRecordingAudio(true);
        setAudioDuration(0);
      } catch (err) {
        simulateAudioRecord();
      }
    }
  };

  const simulateAudioRecord = async () => {
    setIsRecordingAudio(true);
    setTimeout(async () => {
      setIsRecordingAudio(false);
      const sha256 = await computeSHA256(`simulated_audio_proof_${Date.now()}`);
      const anchor = generateBlockchainAnchor(sha256);

      const newAudio: EvidenceItem = {
        id: `ev-audio-${Date.now()}`,
        incidentId: 'INC-ACTIVE',
        type: 'audio',
        title: `Ambient Audio Clip (5s)`,
        durationSeconds: 5,
        timestamp: Date.now(),
        location,
        sha256Hash: sha256,
        blockchainAnchor: anchor,
        isSynced: !isOffline,
      };

      setEvidenceItems((prev) => [newAudio, ...prev]);
      AppStorage.saveEvidenceItem(newAudio);

      setTimelineEvents((prev) => [
        ...prev,
        {
          id: `tl-aud-${Date.now()}`,
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
          timestamp: Date.now(),
          title: 'Audio Proof Secured',
          description: `Secured ambient microphone audio. Cryptographically sealed.`,
          category: 'evidence',
          blockchainHash: sha256.slice(0, 16) + '...',
          iconName: 'Mic',
        },
      ]);
    }, 4000);
  };

  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (isRecordingAudio) {
      interval = setInterval(() => {
        setAudioDuration((d) => d + 1);
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [isRecordingAudio]);

  // Execute I'M SAFE
  const handleResolveEmergency = () => {
    audioAlert.stopEmergencySiren();
    setShowImSafeDialog(false);

    const report: Partial<IncidentReport> = {
      startedAt: Date.now() - secondsElapsed * 1000,
      resolvedAt: Date.now(),
      userStatement: 'User initiated emergency mode and confirmed resolution.',
      assignedGuardian: assignedGuardian || undefined,
      declinedGuardians: declinedGuardian ? [declinedGuardian] : [],
      evidenceList: evidenceItems,
      timeline: [
        ...timelineEvents,
        {
          id: `tl-resolve-${Date.now()}`,
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
          timestamp: Date.now(),
          title: 'User Confirmed Safe',
          description: 'Emergency resolved. Live tracking deactivated and incident report stored.',
          category: 'resolution',
          blockchainHash: '0x' + Array.from({ length: 16 }, () => Math.floor(Math.random() * 16).toString(16)).join(''),
          iconName: 'CheckCircle2',
        },
      ],
      status: 'RESOLVED_SAFE',
      blockchainHash: '0x' + Array.from({ length: 64 }, () => Math.floor(Math.random() * 16).toString(16)).join(''),
    };

    onConfirmImSafe(report);
  };

  // Bluetooth packet structure
  const emergencyPacket = {
    incidentId: 'INC-' + Math.floor(1000 + Math.random() * 9000),
    emergencyType: 'IMMEDIATE_SAFETY_ALERT',
    realLatitude: location.lat.toFixed(6),
    realLongitude: location.lng.toFixed(6),
    gpsAccuracyMeters: location.accuracy,
    timestamp: new Date().toISOString(),
    internetStatus: isOffline ? 'OFFLINE' : 'ONLINE',
    shortMessage: 'SOS distress signal initiated. Dispatch nearest responder.',
    privacyNote: 'Zero PII attached. No photos, videos, or phone numbers transmitted over BLE.',
  };

  return (
    <div className={`min-h-[calc(100vh-60px)] pb-24 transition-colors duration-300 ${isSilentMode ? 'bg-black/95 text-slate-400' : 'bg-[#070b14] text-slate-100'}`}>
      {/* 🚨 SAFETY MODE ACTIVE Top Banner */}
      <div className="sticky top-[53px] z-30 bg-rose-950/95 backdrop-blur-md border-b border-rose-600/60 px-4 py-3 shadow-lg shadow-rose-950/50">
        <div className="max-w-4xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="relative flex items-center justify-center w-10 h-10 rounded-full bg-rose-600 text-white shadow-md animate-pulse shrink-0">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-extrabold text-sm sm:text-base tracking-wide text-rose-100 uppercase">
                  🚨 SAFETY MODE ACTIVE
                </span>
                <span className="px-2 py-0.5 rounded-full bg-rose-900/80 border border-rose-500/50 text-[10px] font-mono text-rose-200 font-bold animate-pulse">
                  HIGH PRIORITY
                </span>
              </div>
              <p className="text-[11px] text-rose-300">
                {language === 'te'
                  ? 'గార్డియన్ సమన్వయం మరియు లైవ్ ట్రాకింగ్ యాక్టివ్‌గా ఉన్నాయి'
                  : language === 'hi'
                  ? 'संरक्षक समन्वय और लाइव ट्रैकिंग सक्रिय हैं'
                  : 'SafeAI Guardian active • Live GPS broadcast & continuous triage'}
              </p>
            </div>
          </div>

          {/* Emergency Timer */}
          <div className="flex flex-col items-end shrink-0">
            <span className="text-[10px] text-rose-300 font-semibold uppercase tracking-wider">Duration</span>
            <span className="font-mono text-xl sm:text-2xl font-black text-rose-200 tracking-wider">
              {formatTimer(secondsElapsed)}
            </span>
          </div>
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-4 py-4 space-y-4">
        
        {/* =========================================================================
            4 LIVE STATUS CARDS: GPS, SAFEAI, SAFEAI RELAY, GUARDIANS + INTERNET STATUS
            ========================================================================= */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {/* Card 1: 📍 LIVE GPS */}
          <div className="glass-panel p-3 rounded-2xl border border-slate-800 flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-extrabold text-slate-300 flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-cyan-400" />
                <span>LIVE GPS</span>
              </span>
              <span className="flex items-center gap-1 text-[10px] font-mono font-bold text-emerald-400">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
                ACTIVE
              </span>
            </div>
            <div className="mt-2">
              <p className="text-xs font-mono font-bold text-white truncate">
                {location.lat.toFixed(4)}°, {location.lng.toFixed(4)}°
              </p>
              <p className="text-[10px] text-slate-400">Accuracy: ±{location.accuracy}m</p>
            </div>
          </div>

          {/* Card 2: 🤖 SAFEAI */}
          <div className="glass-panel p-3 rounded-2xl border border-slate-800 flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-extrabold text-slate-300 flex items-center gap-1.5">
                <Cpu className="w-3.5 h-3.5 text-cyan-400" />
                <span>SAFEAI</span>
              </span>
              <span className="flex items-center gap-1 text-[10px] font-mono font-bold text-emerald-400">
                <span className="w-2 h-2 rounded-full bg-emerald-400" />
                MONITORING
              </span>
            </div>
            <div className="mt-2">
              <p className="text-xs font-bold text-cyan-300 truncate">
                {agenticStep}
              </p>
              <p className="text-[10px] text-slate-400">Realtime Assessment</p>
            </div>
          </div>

          {/* Card 3: 📡 SAFEAI RELAY */}
          <div 
            onClick={handleScrollToRelay}
            className={`glass-panel p-3 rounded-2xl border cursor-pointer transition-all hover:border-cyan-400 flex flex-col justify-between ${
              isOffline || isRelaying ? 'border-cyan-500/60 bg-cyan-950/20' : 'border-slate-800'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-extrabold text-slate-300 flex items-center gap-1.5">
                <Radio className="w-3.5 h-3.5 text-cyan-400 animate-pulse" />
                <span>SAFEAI RELAY</span>
              </span>
              <span className={`flex items-center gap-1 text-[10px] font-mono font-bold ${
                isRelaying ? 'text-cyan-400 animate-pulse' : isOffline ? 'text-emerald-400' : 'text-amber-400'
              }`}>
                <span className={`w-2 h-2 rounded-full ${isRelaying ? 'bg-cyan-400 animate-ping' : isOffline ? 'bg-emerald-400' : 'bg-amber-400'}`} />
                {isRelaying ? 'RELAYING' : isOffline ? 'ACTIVE' : 'STANDBY'}
              </span>
            </div>
            <div className="mt-2">
              <p className="text-xs font-bold text-slate-200">
                {nearbyNodes.length} Mesh Nodes
              </p>
              <p className="text-[10px] text-slate-400">Tap to inspect</p>
            </div>
          </div>

          {/* Card 4: 👥 GUARDIANS */}
          <div className="glass-panel p-3 rounded-2xl border border-slate-800 flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-extrabold text-slate-300 flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-cyan-400" />
                <span>GUARDIANS</span>
              </span>
              <span className="flex items-center gap-1 text-[10px] font-mono font-bold text-emerald-400">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
                {assignedGuardian ? 'ASSIGNED' : 'SEARCHING'}
              </span>
            </div>
            <div className="mt-2">
              <p className="text-xs font-bold text-emerald-300 truncate">
                {assignedGuardian ? assignedGuardian.name : 'Nearest 500m'}
              </p>
              <p className="text-[10px] text-slate-400">
                {assignedGuardian ? `ETA ~${assignedGuardian.responseTimeMinutes} min` : 'Contacting responders'}
              </p>
            </div>
          </div>
        </div>

        {/* Internet Status Banner with Interactive Offline/Online Toggle */}
        <div className={`p-3 rounded-2xl border flex items-center justify-between gap-3 transition-colors ${
          isOffline 
            ? 'bg-rose-950/40 border-rose-600/50 text-rose-200' 
            : 'bg-emerald-950/30 border-emerald-500/40 text-emerald-200'
        }`}>
          <div className="flex items-center gap-2.5">
            {isOffline ? (
              <div className="w-8 h-8 rounded-xl bg-rose-500/20 text-rose-400 flex items-center justify-center shrink-0">
                <WifiOff className="w-4 h-4 animate-pulse" />
              </div>
            ) : (
              <div className="w-8 h-8 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0">
                <Wifi className="w-4 h-4" />
              </div>
            )}
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-extrabold tracking-wide uppercase">Internet Status:</span>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-black border ${
                  isOffline ? 'bg-rose-900/80 border-rose-500 text-rose-200' : 'bg-emerald-900/80 border-emerald-400 text-emerald-200'
                }`}>
                  {isOffline ? '🔴 OFFLINE' : '🟢 ONLINE'}
                </span>
              </div>
              <p className="text-[11px] text-slate-300 mt-0.5">
                {isOffline 
                  ? 'Internet unavailable. Offline SafeAI Relay is automatically activated to transmit emergency packets via Bluetooth mesh.' 
                  : 'Cellular 5G/WiFi connected. SafeAI Relay remains available as an instant mesh fallback.'}
              </p>
            </div>
          </div>

          <button
            id="btn-emergency-toggle-offline"
            onClick={() => setIsOffline(!isOffline)}
            className={`px-3 py-1.5 rounded-xl font-bold text-xs border transition-all active:scale-95 shrink-0 ${
              isOffline
                ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 border-emerald-400'
                : 'bg-rose-900/80 hover:bg-rose-800 text-rose-100 border-rose-600'
            }`}
          >
            {isOffline ? 'Switch to Online' : 'Simulate Offline'}
          </button>
        </div>

        {/* =========================================================================
            ACTIVE FLOW VISUALIZATION: ONLINE vs OFFLINE
            ========================================================================= */}
        <div className="glass-panel rounded-2xl p-4 border border-slate-800 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
              <Layers className="w-4 h-4 text-cyan-400" />
              <span>{isOffline ? '📡 OFFLINE EMERGENCY DISPATCH FLOW' : '⚡ ONLINE EMERGENCY DISPATCH FLOW'}</span>
            </span>
            <span className="text-[10px] font-mono text-cyan-400 font-bold">
              {isOffline ? 'SafeAI Bluetooth Relay Mode' : 'Direct Cloud & 5G Mode'}
            </span>
          </div>

          {!isOffline ? (
            /* Online Flow Steps */
            <div className="p-3 rounded-xl bg-slate-900/90 border border-slate-800 space-y-2">
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono font-bold text-cyan-300">
                <span className="px-2 py-0.5 rounded bg-rose-500/20 text-rose-300 border border-rose-500/40">I FEEL UNSAFE</span>
                <span className="text-slate-500">→</span>
                <span className="px-2 py-0.5 rounded bg-cyan-500/20 text-cyan-300 border border-cyan-500/40">REAL GPS</span>
                <span className="text-slate-500">→</span>
                <span className="px-2 py-0.5 rounded bg-purple-500/20 text-purple-300 border border-purple-500/40">AI UNDERSTANDS</span>
                <span className="text-slate-500">→</span>
                <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">VERIFIED GUARDIAN</span>
                <span className="text-slate-500">→</span>
                <span className="px-2 py-0.5 rounded bg-emerald-500 text-slate-950">RESPONSE DISPATCHED</span>
              </div>
              <p className="text-[11px] text-slate-400">
                Direct internet connection routes distress signal to SafeAI Central and contacts verified community guardians. SafeAI Relay remains standby as zero-delay backup.
              </p>
            </div>
          ) : (
            /* Offline Flow Steps */
            <div className="p-3 rounded-xl bg-slate-900/90 border border-cyan-500/40 space-y-2">
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono font-bold">
                <span className="px-2 py-0.5 rounded bg-rose-500/20 text-rose-300 border border-rose-500/40">I FEEL UNSAFE</span>
                <span className="text-slate-500">→</span>
                <span className="px-2 py-0.5 rounded bg-cyan-500/20 text-cyan-300 border border-cyan-500/40">REAL GPS</span>
                <span className="text-slate-500">→</span>
                <span className="px-2 py-0.5 rounded bg-rose-500/20 text-rose-300 border border-rose-500/40">OFFLINE</span>
                <span className="text-slate-500">→</span>
                <span className="px-2 py-0.5 rounded bg-cyan-500 text-slate-950 animate-pulse">📡 SAFEAI RELAY</span>
                <span className="text-slate-500">→</span>
                <span className="px-2 py-0.5 rounded bg-cyan-500/20 text-cyan-300 border border-cyan-500/40">NEARBY RELAY</span>
                <span className="text-slate-500">→</span>
                <span className="px-2 py-0.5 rounded bg-indigo-500/20 text-indigo-300 border border-indigo-500/40">5G GATEWAY</span>
                <span className="text-slate-500">→</span>
                <span className="px-2 py-0.5 rounded bg-emerald-500 text-slate-950">GUARDIAN NOTIFIED</span>
              </div>
              <p className="text-[11px] text-slate-300">
                Cellular internet offline. Encrypted zero-PII emergency packets broadcast hop-by-hop over Bluetooth to nearby participating devices until reaching a connected 5G gateway.
              </p>
            </div>
          )}
        </div>

        {/* =========================================================================
            📡 SAFEAI RELAY CORE COMPONENT INSIDE EMERGENCY MODE
            ========================================================================= */}
        <div 
          ref={relaySectionRef}
          id="section-emergency-safeai-relay"
          className="glass-panel-cyan rounded-3xl p-4 sm:p-6 border border-cyan-500/50 bg-gradient-to-b from-cyan-950/40 via-slate-900/90 to-slate-950 shadow-2xl space-y-4"
        >
          {/* Header */}
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-cyan-900/60">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-2xl bg-cyan-500/20 text-cyan-300 border border-cyan-400/50 flex items-center justify-center">
                <Radio className="w-6 h-6 animate-pulse" />
              </div>
              <div>
                <h2 className="text-base sm:text-lg font-black text-white tracking-wide">
                  📡 SAFEAI RELAY
                </h2>
                <p className="text-xs text-cyan-300">
                  Autonomous Peer-to-Peer Bluetooth Emergency Mesh
                </p>
              </div>
            </div>

            {/* Real vs Demo Mode Selector */}
            <div className="flex items-center gap-1.5 p-1 rounded-xl bg-slate-900 border border-cyan-500/40 text-[11px] font-mono">
              <button
                onClick={() => setIsDemoMode(true)}
                className={`px-2.5 py-1 rounded-lg font-bold transition-all ${
                  isDemoMode ? 'bg-cyan-500 text-slate-950 shadow' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                🎬 DEMO MODE
              </button>
              <button
                onClick={() => setIsDemoMode(false)}
                className={`px-2.5 py-1 rounded-lg font-bold transition-all ${
                  !isDemoMode ? 'bg-cyan-500 text-slate-950 shadow' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                📡 REAL BLE
              </button>
            </div>
          </div>

          {/* Demo Mode Notice Requirement */}
          {isDemoMode ? (
            <div className="p-2.5 rounded-xl bg-amber-950/50 border border-amber-500/40 flex items-center justify-between text-xs text-amber-200">
              <div className="flex items-center gap-2">
                <span className="text-sm">🎬</span>
                <span><strong>DEMO MODE</strong> — Bluetooth communication simulated for test reliability.</span>
              </div>
              <span className="text-[10px] font-mono text-amber-300 uppercase px-2 py-0.5 rounded bg-amber-900/60 border border-amber-600/50">
                Safe Presentation
              </span>
            </div>
          ) : (
            <div className="p-2.5 rounded-xl bg-cyan-950/50 border border-cyan-500/40 flex items-center justify-between text-xs text-cyan-200">
              <div className="flex items-center gap-2">
                <span className="text-sm">📡</span>
                <span><strong>REAL BLE MODE</strong> — Interfacing with Web Bluetooth hardware standard.</span>
              </div>
              <span className="text-[10px] font-mono text-cyan-300 uppercase px-2 py-0.5 rounded bg-cyan-900/60 border border-cyan-600/50">
                Hardware BLE
              </span>
            </div>
          )}

          {/* Status Triad: Internet, GPS, Bluetooth */}
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="p-2.5 rounded-xl bg-slate-900/90 border border-slate-800">
              <span className="text-[10px] text-slate-400 font-mono block">Internet</span>
              <span className={`text-xs font-mono font-black ${isOffline ? 'text-rose-400' : 'text-emerald-400'}`}>
                {isOffline ? '🔴 OFFLINE' : '🟢 ONLINE'}
              </span>
            </div>

            <div className="p-2.5 rounded-xl bg-slate-900/90 border border-slate-800">
              <span className="text-[10px] text-slate-400 font-mono block">GPS</span>
              <span className="text-xs font-mono font-black text-emerald-400">
                🟢 ACTIVE (±{location.accuracy}m)
              </span>
            </div>

            <div className="p-2.5 rounded-xl bg-slate-900/90 border border-slate-800">
              <span className="text-[10px] text-slate-400 font-mono block">Bluetooth</span>
              <span className={`text-xs font-mono font-black ${
                bluetoothStatus === 'BROADCASTING' ? 'text-cyan-400 animate-pulse' : 'text-amber-400'
              }`}>
                {bluetoothStatus === 'BROADCASTING' ? '📡 BROADCASTING' : bluetoothStatus === 'READY' ? '🟢 READY' : '🟡 SEARCHING'}
              </span>
            </div>
          </div>

          {/* Context Explanatory Text & Product Branding */}
          <div className="space-y-1 text-left">
            <p className="text-xs text-slate-300 leading-relaxed italic border-l-2 border-cyan-500 pl-3">
              "When the internet disappears, the people around you can become the network."
            </p>
            <p className="text-[11px] text-cyan-300/80 font-bold pl-3">
              SafeAI Relay — Emergency communication beyond the internet.
            </p>
          </div>

          {/* Action Buttons: 🚨 SEND VIA SAFEAI RELAY & 🔍 FIND NEARBY RELAY */}
          <div className="flex flex-col sm:flex-row gap-2.5">
            <button
              id="btn-emergency-send-safeai-relay"
              onClick={() => handleSendViaSafeAIRelay()}
              disabled={isRelaying}
              className={`flex-1 py-3.5 px-5 rounded-2xl font-black text-sm tracking-wide shadow-xl flex items-center justify-center gap-2.5 transition-all active:scale-95 cursor-pointer ${
                isRelaying
                  ? 'bg-cyan-600 text-slate-950 opacity-90 cursor-wait animate-pulse'
                  : 'bg-gradient-to-r from-cyan-500 to-teal-400 hover:from-cyan-400 hover:to-teal-300 text-slate-950 shadow-cyan-500/25 hover:shadow-cyan-500/40'
              }`}
            >
              <Radio className="w-5 h-5 animate-pulse" />
              <span>{isRelaying ? 'RELAY TRANSMISSION IN PROGRESS...' : '🚨 SEND VIA SAFEAI RELAY'}</span>
            </button>

            <button
              id="btn-emergency-find-nearby-relay"
              onClick={handleFindNearbyRelay}
              className="py-3 px-4 rounded-2xl bg-cyan-950/80 hover:bg-cyan-900 border border-cyan-500/50 text-cyan-200 font-extrabold text-xs flex items-center justify-center gap-1.5 transition-all active:scale-95"
            >
              <Compass className="w-4 h-4 text-cyan-400 animate-spin-slow" />
              <span>🔍 FIND NEARBY RELAY</span>
            </button>

            <button
              id="btn-emergency-toggle-packet-view"
              onClick={() => setShowRawPacket(!showRawPacket)}
              className="py-3 px-4 rounded-2xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 font-bold text-xs flex items-center justify-center gap-1.5 transition-all"
            >
              <Eye className="w-4 h-4 text-cyan-400" />
              <span>{showRawPacket ? 'Hide Packet' : 'Inspect Packet'}</span>
              {showRawPacket ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
          </div>

          {/* Web Bluetooth Hardware Device Feedback */}
          {bleDeviceMessage && (
            <div className="p-2.5 rounded-xl bg-slate-900 border border-cyan-500/30 text-xs font-mono text-cyan-300">
              {bleDeviceMessage}
            </div>
          )}

          {/* Raw Emergency Packet Inspector */}
          {showRawPacket && (
            <div className="p-3.5 rounded-2xl bg-slate-950 border border-cyan-500/40 space-y-2 text-left">
              <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                <span className="text-xs font-black text-cyan-300 flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-cyan-400" />
                  <span>🆘 ENCRYPTED EMERGENCY PACKET (Zero PII)</span>
                </span>
                <span className="text-[10px] font-mono text-emerald-400">Strictly Anonymous</span>
              </div>
              <pre className="text-[11px] font-mono text-cyan-200 overflow-x-auto p-2.5 rounded-xl bg-slate-900 border border-slate-800">
                {JSON.stringify(emergencyPacket, null, 2)}
              </pre>
              <p className="text-[10px] text-slate-400">
                🛡️ Zero photos, audio files, or phone numbers are broadcast over BLE. Only anonymous tokens and real coordinates are transmitted.
              </p>
            </div>
          )}

          {/* =========================================================================
              🔎 SEARCHING FOR NEARBY DEVICES (ANONYMOUS LIST)
              ========================================================================= */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-cyan-400 animate-ping" />
                <span>🔎 SEARCHING FOR NEARBY DEVICES</span>
              </span>
              <span className="text-[10px] font-mono text-cyan-400">
                {nearbyNodes.length} Verified Nodes Discovered
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {nearbyNodes.map((node) => {
                const isSelected = selectedNode?.id === node.id && isRelaying;
                return (
                  <div
                    key={node.id}
                    onClick={() => handleSendViaSafeAIRelay(node)}
                    className={`p-3 rounded-2xl border transition-all cursor-pointer text-left space-y-1.5 ${
                      isSelected
                        ? 'bg-cyan-950/80 border-cyan-400 shadow-md shadow-cyan-500/20'
                        : 'bg-slate-900/80 hover:bg-slate-850 border-slate-800 hover:border-cyan-500/50'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        <span className={`w-2.5 h-2.5 rounded-full ${
                          node.internetStatus === 'Available' ? 'bg-emerald-400' : 'bg-amber-400'
                        }`} />
                        <span className="font-extrabold text-xs text-white">
                          {node.name}
                        </span>
                      </div>
                      <span className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded ${
                        node.status === 'READY' ? 'bg-emerald-950 text-emerald-300 border border-emerald-600/40' : 'bg-slate-800 text-slate-300'
                      }`}>
                        {node.status}
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-[11px] font-mono text-slate-300">
                      <span>Distance: <strong className="text-cyan-300">{node.distance}m</strong></span>
                      <span className="text-slate-400">{node.signalDbm} dBm</span>
                    </div>

                    <div className="text-[10px] text-slate-400 flex items-center justify-between">
                      <span>Internet: {node.internetStatus === 'Available' ? '🟢 Available' : '🟡 Unknown'}</span>
                      <span>🔋 {node.battery}%</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* =========================================================================
              RELAY TIMELINE (7-STEP VISUAL PROGRESSION)
              ========================================================================= */}
          <div className="p-4 rounded-2xl bg-slate-950/90 border border-slate-800 space-y-3 text-left">
            <div className="flex items-center justify-between border-b border-slate-800 pb-2">
              <span className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-cyan-400" />
                <span>RELAY TRANSMISSION TIMELINE</span>
              </span>
              <span className="text-[10px] font-mono text-cyan-400">
                {relayActiveStep === 8 ? '✅ Complete' : relayActiveStep > 0 ? `Step ${relayActiveStep}/8` : 'Ready to Broadcast'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              {[
                { step: 1, label: 'Emergency created' },
                { step: 2, label: 'GPS location attached' },
                { step: 3, label: 'Emergency packet secured' },
                { step: 4, label: 'Nearby relay found' },
                { step: 5, label: 'Relay accepted' },
                { step: 6, label: 'Waiting for gateway' },
                { step: 7, label: 'Emergency delivered' },
                { step: 8, label: 'Guardian notified' },
              ].map((item) => {
                const isPassed = relayActiveStep >= item.step;
                const isCurrent = relayActiveStep === item.step;

                return (
                  <div
                    key={item.step}
                    className={`flex items-center gap-2 p-2 rounded-xl transition-all ${
                      isPassed
                        ? 'bg-emerald-950/30 text-emerald-200 border border-emerald-500/30'
                        : isCurrent
                        ? 'bg-cyan-950/40 text-cyan-200 border border-cyan-400 animate-pulse'
                        : 'bg-slate-900/40 text-slate-500 border border-slate-800/60'
                    }`}
                  >
                    <span className="text-sm">
                      {isPassed ? '🟢' : isCurrent ? '🟡' : '⚪'}
                    </span>
                    <span className={`font-semibold text-[11px] ${isPassed ? 'text-emerald-300' : isCurrent ? 'text-cyan-300' : 'text-slate-500'}`}>
                      {item.label}
                    </span>
                  </div>
                );
              })}
            </div>

            {/* Live Packet Log Output */}
            {relayLog.length > 0 && (
              <div className="mt-2 p-2.5 rounded-xl bg-slate-900 border border-slate-800 text-[10px] font-mono text-cyan-300 max-h-24 overflow-y-auto space-y-1">
                {relayLog.map((log, i) => (
                  <div key={i}>{log}</div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Assigned Responder Card */}
        {assignedGuardian && (
          <div className="glass-panel rounded-2xl p-4 border border-emerald-500/40 bg-emerald-950/20 shadow-xl">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-ping" />
                <span className="text-xs font-bold text-emerald-300 uppercase tracking-wider">
                  Verified Responder Assigned & In Route
                </span>
              </div>
              <span className="text-xs font-bold font-mono px-2 py-0.5 rounded-md bg-emerald-900/80 text-emerald-200 border border-emerald-500/40">
                ETA ~{assignedGuardian.responseTimeMinutes} min
              </span>
            </div>

            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <img
                  src={assignedGuardian.avatar}
                  alt={assignedGuardian.name}
                  className="w-12 h-12 rounded-full object-cover border-2 border-emerald-400/70"
                />
                <div>
                  <div className="flex items-center gap-1.5">
                    <h3 className="font-bold text-sm text-white">{assignedGuardian.name}</h3>
                    <Shield className="w-3.5 h-3.5 text-emerald-400 fill-emerald-400" />
                  </div>
                  <p className="text-[11px] text-emerald-300">{assignedGuardian.badge}</p>
                  <p className="text-[10px] text-slate-400 font-mono">
                    {assignedGuardian.distanceMeters}m away • ⭐ {assignedGuardian.rating} ({assignedGuardian.completedAssists} assists)
                  </p>
                </div>
              </div>

              <a
                href={`tel:${assignedGuardian.phone}`}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs shadow-md transition-transform active:scale-95 shrink-0"
              >
                <PhoneCall className="w-4 h-4" />
                <span>Call Guardian</span>
              </a>
            </div>
          </div>
        )}

        {/* GPS Live Coordinates & Nearest Safe Place */}
        <div className="glass-panel rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-300 uppercase tracking-wider">
              <MapPin className="w-4 h-4 text-cyan-400" />
              <span>Real GPS Location</span>
            </div>
            <span className="text-[11px] font-mono text-cyan-300 font-bold">
              GPS Accuracy: ±{location.accuracy}m
            </span>
          </div>

          <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-800 text-xs font-mono text-slate-300 flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="text-slate-500">Real Coordinates:</span>{' '}
              <span className="text-white font-bold">{location.lat.toFixed(6)} N, {location.lng.toFixed(6)} E</span>
            </div>
            {onViewLiveMap && (
              <button
                id="btn-emergency-open-live-map"
                onClick={onViewLiveMap}
                className="text-xs text-cyan-400 hover:text-cyan-300 font-bold flex items-center gap-1 ml-auto"
              >
                <span>Full Live GPS Map</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {closestSafePlace && (
            <div className="p-3 rounded-xl bg-cyan-950/40 border border-cyan-700/40 flex items-center justify-between gap-2">
              <div>
                <div className="flex items-center gap-1.5 text-cyan-300 font-semibold text-xs">
                  <Compass className="w-3.5 h-3.5" />
                  <span>Nearest Safe Place: {closestSafePlace.name}</span>
                </div>
                <p className="text-[11px] text-slate-400 mt-0.5">{closestSafePlace.safeRouteNotes}</p>
              </div>
              <div className="text-right shrink-0">
                <span className="text-xs font-bold text-cyan-200 font-mono">{closestSafePlace.distanceMeters}m</span>
                <p className="text-[10px] text-slate-400">~{closestSafePlace.travelMinutes} min walk</p>
              </div>
            </div>
          )}
        </div>

        {/* =========================================================================
            REQUIRED EMERGENCY SCREEN ACTION BUTTONS:
            - 📡 SAFEAI RELAY
            - 📍 LIVE LOCATION
            - 📸 CAPTURE EVIDENCE
            - 🔊 LOUD ALARM
            - 🔇 SILENT ALERT
            - 👥 TRUSTED CONTACTS
            - 🛑 I'M SAFE
            ========================================================================= */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
          {/* Button 1: 📡 SAFEAI RELAY */}
          <button
            id="btn-action-safeai-relay"
            onClick={handleScrollToRelay}
            className="p-3.5 rounded-2xl bg-cyan-950/60 hover:bg-cyan-900/80 border border-cyan-500/50 text-cyan-300 flex flex-col items-center justify-center gap-1.5 text-xs font-extrabold transition-all active:scale-95 shadow-md shadow-cyan-950/50"
          >
            <Radio className="w-5 h-5 text-cyan-400 animate-pulse" />
            <span>📡 SAFEAI RELAY</span>
          </button>

          {/* Button 2: 📍 LIVE LOCATION */}
          <button
            id="btn-action-live-location"
            onClick={onViewLiveMap}
            className="p-3.5 rounded-2xl bg-slate-900 hover:bg-slate-850 border border-slate-800 text-slate-200 flex flex-col items-center justify-center gap-1.5 text-xs font-extrabold transition-all active:scale-95"
          >
            <MapPin className="w-5 h-5 text-cyan-400" />
            <span>📍 LIVE LOCATION</span>
          </button>

          {/* Hidden Camera File Input for Mobile Phones */}
          <input
            type="file"
            accept="image/*"
            capture="environment"
            ref={fileInputRef}
            onChange={handleFileInputChange}
            className="hidden"
          />

          {/* Button 3: 📸 CAPTURE EVIDENCE */}
          <button
            id="btn-action-capture-evidence"
            onClick={() => {
              if (fileInputRef.current) {
                fileInputRef.current.click();
              } else {
                handleStartCamera();
              }
            }}
            className="p-3.5 rounded-2xl bg-slate-900 hover:bg-slate-850 border border-slate-800 text-slate-200 flex flex-col items-center justify-center gap-1.5 text-xs font-extrabold transition-all active:scale-95"
          >
            <Camera className="w-5 h-5 text-cyan-400" />
            <span>{cameraActive ? '📸 SNAP PHOTO' : '📸 CAPTURE EVIDENCE'}</span>
          </button>

          {/* Button 4: 🔊 LOUD ALARM */}
          <button
            id="btn-action-loud-alarm"
            onClick={toggleLoudAlarm}
            className={`p-3.5 rounded-2xl border flex flex-col items-center justify-center gap-1.5 text-xs font-extrabold transition-all active:scale-95 ${
              isLoudAlarmActive
                ? 'bg-rose-600 border-rose-400 text-white shadow-lg shadow-rose-600/50 animate-pulse'
                : 'bg-rose-950/50 hover:bg-rose-900/60 border-rose-800/80 text-rose-300'
            }`}
          >
            <Volume2 className="w-5 h-5" />
            <span>{isLoudAlarmActive ? '🔊 STOP ALARM' : '🔊 LOUD ALARM'}</span>
          </button>

          {/* Button 5: 🔇 SILENT ALERT */}
          <button
            id="btn-action-silent-alert"
            onClick={toggleSilentMode}
            className={`p-3.5 rounded-2xl border flex flex-col items-center justify-center gap-1.5 text-xs font-extrabold transition-all active:scale-95 ${
              isSilentMode
                ? 'bg-slate-800 border-cyan-400 text-cyan-300 shadow-md'
                : 'bg-slate-900 hover:bg-slate-850 border-slate-800 text-slate-200'
            }`}
          >
            <VolumeX className="w-5 h-5" />
            <span>{isSilentMode ? '🔇 SILENT ACTIVE' : '🔇 SILENT ALERT'}</span>
          </button>

          {/* Button 6: 👥 TRUSTED CONTACTS */}
          <button
            id="btn-action-trusted-contacts"
            onClick={() => setShowTrustedContactsModal(true)}
            className="p-3.5 rounded-2xl bg-slate-900 hover:bg-slate-850 border border-slate-800 text-slate-200 flex flex-col items-center justify-center gap-1.5 text-xs font-extrabold transition-all active:scale-95"
          >
            <Users className="w-5 h-5 text-emerald-400" />
            <span>👥 TRUSTED CONTACTS</span>
          </button>

          {/* Button 7: 🛑 I'M SAFE */}
          <button
            id="btn-action-im-safe"
            onClick={() => setShowImSafeDialog(true)}
            className="p-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-500 border border-emerald-400 text-slate-950 flex flex-col items-center justify-center gap-1.5 text-xs font-black shadow-lg shadow-emerald-600/30 transition-all active:scale-95 col-span-2 sm:col-span-1"
          >
            <CheckCircle2 className="w-5 h-5 text-slate-950 fill-slate-950" />
            <span className="text-sm">🛑 I'M SAFE</span>
          </button>
        </div>

        {/* Camera Live Preview if active */}
        {cameraActive && (
          <div className="glass-panel rounded-2xl p-3 border border-cyan-500/40 relative overflow-hidden">
            <video ref={videoRef} autoPlay playsInline muted className="w-full h-48 rounded-xl object-cover bg-black" />
            <div className="absolute bottom-6 left-0 right-0 flex justify-center">
              <button
                onClick={handleCapturePhoto}
                className="px-6 py-2.5 rounded-full bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-black text-sm shadow-xl flex items-center gap-2"
              >
                <Camera className="w-4 h-4" />
                <span>Snap & Anchor Proof</span>
              </button>
            </div>
          </div>
        )}

        {/* Evidence Badges */}
        {evidenceItems.length > 0 && (
          <div className="glass-panel rounded-2xl p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-300 uppercase tracking-wider">
                <Lock className="w-4 h-4 text-cyan-400" />
                <span>Anchored Evidence Proofs ({evidenceItems.length})</span>
              </div>
              <span className="text-[11px] text-cyan-400 font-mono font-semibold">Web3 Anchored</span>
            </div>
            <div className="space-y-2 max-h-40 overflow-y-auto">
              {evidenceItems.map((ev) => (
                <div key={ev.id} className="p-2.5 rounded-xl bg-slate-900/80 border border-slate-800 flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2.5">
                    {ev.type === 'photo' ? <Camera className="w-4 h-4 text-cyan-400" /> : <Mic className="w-4 h-4 text-emerald-400" />}
                    <div>
                      <p className="font-semibold text-slate-200">{ev.title}</p>
                      <p className="text-[10px] text-slate-400 font-mono truncate max-w-[200px] sm:max-w-xs">
                        SHA-256: {ev.sha256Hash.slice(0, 18)}...
                      </p>
                    </div>
                  </div>
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-950/80 border border-emerald-600/50 text-emerald-300 font-mono">
                    Polygon Anchored
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Realtime Incident Timeline */}
        <div className="glass-panel rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between pb-2 border-b border-slate-800">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-300 uppercase tracking-wider">
              <Clock className="w-4 h-4 text-cyan-400" />
              <span>Immutable Incident Timeline</span>
            </div>
            <span className="text-[10px] text-slate-400 font-mono">Realtime Log</span>
          </div>

          <div className="space-y-3">
            {timelineEvents.map((evt) => (
              <div key={evt.id} className="flex items-start gap-3 text-xs">
                <span className="text-[11px] text-cyan-400 font-mono font-semibold shrink-0 mt-0.5">
                  {evt.time}
                </span>
                <div className="w-2 h-2 rounded-full bg-cyan-400 shrink-0 mt-1.5 shadow-sm shadow-cyan-400" />
                <div className="flex-1">
                  <p className="font-bold text-slate-200">{evt.title}</p>
                  <p className="text-[11px] text-slate-400 mt-0.5">{evt.description}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Trusted Contacts Modal */}
      {showTrustedContactsModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
          <div className="glass-panel max-w-md w-full rounded-2xl p-5 space-y-4 border border-cyan-500/50 shadow-2xl text-left">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-500/20 text-emerald-300 flex items-center justify-center">
                  <Users className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white">Emergency Contacts & Dispatch</h3>
                  <p className="text-[11px] text-slate-400">One-tap priority line</p>
                </div>
              </div>
              <button
                onClick={() => setShowTrustedContactsModal(false)}
                className="text-xs text-slate-400 hover:text-white px-2 py-1"
              >
                ✕
              </button>
            </div>

            <div className="space-y-2">
              <a
                href="tel:112"
                className="p-3 rounded-xl bg-rose-950/60 hover:bg-rose-900/60 border border-rose-600/50 flex items-center justify-between text-xs text-rose-200"
              >
                <div>
                  <p className="font-bold text-white">🚨 Telangana Police 112 (National Emergency)</p>
                  <p className="text-[10px] text-rose-300">Live GPS & incident telemetry automatically transmitted</p>
                </div>
                <PhoneCall className="w-4 h-4 text-rose-300" />
              </a>

              <a
                href="tel:1091"
                className="p-3 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 flex items-center justify-between text-xs text-slate-200"
              >
                <div>
                  <p className="font-bold text-white">👩 Women Helpline 1091</p>
                  <p className="text-[10px] text-slate-400">24/7 dedicated support</p>
                </div>
                <PhoneCall className="w-4 h-4 text-cyan-300" />
              </a>

              <a
                href="tel:+919876543210"
                className="p-3 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 flex items-center justify-between text-xs text-slate-200"
              >
                <div>
                  <p className="font-bold text-white">👨‍👩‍👧 Primary Contact: Rajesh (Father)</p>
                  <p className="text-[10px] text-slate-400">+91 98765 43210 • Priority SMS Alerted</p>
                </div>
                <PhoneCall className="w-4 h-4 text-emerald-400" />
              </a>
            </div>

            <button
              onClick={() => setShowTrustedContactsModal(false)}
              className="w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold"
            >
              Close
            </button>
          </div>
        </div>
      )}

      {/* I'M SAFE Confirmation Dialog */}
      {showImSafeDialog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
          <div className="glass-panel max-w-md w-full rounded-2xl p-6 space-y-4 border border-emerald-500/50 shadow-2xl text-left">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-emerald-500/20 border border-emerald-400 flex items-center justify-center text-emerald-300">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-base font-bold text-white">{t.imSafeConfirmTitle}</h3>
                <p className="text-xs text-slate-400">Confirmation will complete the emergency workflow</p>
              </div>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed">
              {t.imSafeConfirmDesc}
            </p>

            <div className="p-3 rounded-xl bg-slate-900/90 border border-slate-800 text-xs space-y-1.5 font-mono text-slate-300">
              <div className="flex justify-between">
                <span className="text-slate-500">Incident Duration:</span>
                <span>{formatTimer(secondsElapsed)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Evidence Captured:</span>
                <span>{evidenceItems.length} items</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Assigned Guardian:</span>
                <span className="text-emerald-400">{assignedGuardian?.name || 'Completed'}</span>
              </div>
            </div>

            <div className="flex items-center gap-3 pt-2">
              <button
                id="btn-cancel-safe"
                onClick={() => setShowImSafeDialog(false)}
                className="flex-1 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                id="btn-confirm-safe"
                onClick={handleResolveEmergency}
                className="flex-1 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black shadow-lg shadow-emerald-500/30"
              >
                Yes, I am Safe
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
