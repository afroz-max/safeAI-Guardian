export type Language = 'en' | 'te' | 'hi';

export type AgenticStep = 
  | 'DETECT'
  | 'UNDERSTAND'
  | 'ASSESS'
  | 'FIND_HELP'
  | 'COORDINATE'
  | 'ESCALATE'
  | 'CONFIRM_SAFETY';

export interface LocationData {
  lat: number;
  lng: number;
  accuracy: number; // in meters
  altitude?: number | null;
  speed?: number | null;
  heading?: number | null;
  address?: string;
  timestamp: number;
  isSimulated?: boolean;
}

export interface GuardianReview {
  id: string;
  userName: string;
  rating: number;
  comment: string;
  date: string;
  verifiedIncident: boolean;
}

export interface Guardian {
  id: string;
  name: string;
  avatar: string;
  phone: string;
  distanceMeters: number;
  rating: number;
  totalReviews: number;
  responseTimeMinutes: number;
  completedAssists: number;
  status: 'available' | 'busy' | 'responding' | 'offline';
  badge: 'Certified Responder' | 'Community Patrol' | 'Hostel Marshall' | 'Medical First Responder';
  bio: string;
  lat: number;
  lng: number;
  isCurrentUser?: boolean;
  web3CredentialHash?: string;
  verifiedAt: string;
  reviews: GuardianReview[];
  blocked?: boolean;
}

export interface SafePlace {
  id: string;
  name: string;
  type: 'police' | 'hospital' | 'pharmacy' | 'hostel_desk' | 'business' | 'metro_hub';
  address: string;
  distanceMeters: number;
  travelMinutes: number;
  isOpen24x7: boolean;
  phone: string;
  lat: number;
  lng: number;
  verifiedBadge: string;
  safeRouteNotes: string;
}

export interface TrustedContact {
  id: string;
  name: string;
  relation: string;
  phone: string;
  isPriority: boolean;
  notifiedCount: number;
  avatar?: string;
}

export interface EvidenceItem {
  id: string;
  incidentId: string;
  type: 'photo' | 'audio' | 'video' | 'note';
  title: string;
  dataUrl?: string; // base64 or audio blob url
  previewUrl?: string;
  durationSeconds?: number;
  noteText?: string;
  timestamp: number;
  location: LocationData;
  sha256Hash: string;
  blockchainAnchor: {
    network: 'Polygon PoS Testnet (Prototype)' | 'Ethereum Sepolia';
    blockNumber: number;
    transactionHash: string;
    verified: boolean;
  };
  isSynced: boolean;
}

export interface IncidentTimelineEvent {
  id: string;
  time: string;
  timestamp: number;
  title: string;
  description: string;
  category: 'activation' | 'ai_assessment' | 'guardian' | 'evidence' | 'trusted_contact' | 'escalation' | 'resolution';
  blockchainHash?: string;
  iconName: string;
}

export interface IncidentReport {
  id: string;
  startedAt: number;
  resolvedAt?: number;
  userStatement: string;
  aiAnalysis?: {
    urgencyLevel: 'high' | 'medium' | 'low';
    safetyCategory: string;
    aiResponse: string;
    suggestedActions: string[];
  };
  initialLocation: LocationData;
  currentLocation?: LocationData;
  assignedGuardian?: Guardian;
  declinedGuardians?: Guardian[];
  notifiedContacts: TrustedContact[];
  evidenceList: EvidenceItem[];
  timeline: IncidentTimelineEvent[];
  status: 'ACTIVE_EMERGENCY' | 'HELP_COORDINATING' | 'GUARDIAN_ASSIGNED' | 'ESCALATING' | 'RESOLVED_SAFE';
  blockchainHash: string;
  reportSummary?: string;
}

export interface MeshDevice {
  id: string;
  name: string;
  distanceMeters: number;
  signalStrengthDbm: number;
  batteryPct: number;
  lastPacketTime: string;
  status: 'relay_ready' | 'relaying' | 'standby';
  isSafeAINode: boolean;
  hasInternetGateway?: boolean;
  gatewayType?: 'TS_POLICE_5G_UPLINK' | 'COMMERCIAL_SAFE_HAVEN' | 'CIVILIAN_PEER_HOTSPOT' | 'PEER_MESH_HOP';
  lat?: number;
  lng?: number;
}

export interface EmergencyRelayPacket {
  packetId: string;
  incidentId: string;
  emergencyType: 'PANIC_SOS' | 'HARASSMENT' | 'MEDICAL_EMERGENCY' | 'UNSAFE_ROUTE' | 'SILENT_ALERT';
  lat: number;
  lng: number;
  accuracy: number; // in meters
  timestamp: number;
  message: string;
  internetStatus: 'OFFLINE' | 'ONLINE';
  encryptedPayloadHash: string;
  hopCount: number;
  relayPath: string[];
  targetRecipient: 'TELANGANA_112_AND_GUARDIANS';
  delivered: boolean;
  deliveredAt?: number;
  gatewayNodeId?: string;
  guardianAck?: {
    guardianId: string;
    guardianName: string;
    ackTimestamp: number;
    etaMinutes: number;
  };
}

export interface JourneyCheckIn {
  id: string;
  destination: string;
  durationMinutes: number;
  startedAt: number;
  expiresAt: number;
  status: 'active' | 'completed' | 'triggered_alarm' | 'cancelled';
  notifyContacts: string[];
}

export interface PrivacySettings {
  liveLocationSharing: boolean;
  guardianNetworkAccess: boolean;
  trustedCircleAlerts: boolean;
  restrictedEvidenceVault: boolean;
  incognitoProfile: boolean;
  allowMeshRelay: boolean;
  autoAudioCaptureOnSOS: boolean;
}

export interface SafetyNotification {
  id: string;
  title: string;
  message: string;
  timestamp: string;
  type: 'emergency' | 'guardian' | 'evidence' | 'system' | 'checkin';
  read: boolean;
}

export type AppMode = 'REAL' | 'DEMO';

