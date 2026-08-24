import { EmergencyRelayPacket, LocationData, MeshDevice } from '../types';
import { computeSHA256 } from './crypto';
import { LocationDB } from './locationDB';
import { AppStorage } from './storage';

export interface BluetoothCapability {
  isSupported: boolean;
  state: 'AVAILABLE' | 'UNSUPPORTED_BROWSER' | 'PERMISSIONS_REQUIRED' | 'RADIO_OFF';
  details: string;
}

export const DEMO_RELAY_NODES: MeshDevice[] = [
  {
    id: 'node-demo-a12',
    name: 'SafeAI Relay A12',
    distanceMeters: 80,
    signalStrengthDbm: -58,
    batteryPct: 92,
    lastPacketTime: '1 sec ago',
    status: 'relay_ready',
    isSafeAINode: true,
    hasInternetGateway: true,
    gatewayType: 'TS_POLICE_5G_UPLINK',
  },
  {
    id: 'node-demo-b44',
    name: 'SafeAI Relay B44',
    distanceMeters: 150,
    signalStrengthDbm: -72,
    batteryPct: 88,
    lastPacketTime: '3 sec ago',
    status: 'relay_ready',
    isSafeAINode: true,
    hasInternetGateway: true,
    gatewayType: 'CIVILIAN_PEER_HOTSPOT',
  },
  {
    id: 'node-demo-c31',
    name: 'SafeAI Relay C31',
    distanceMeters: 250,
    signalStrengthDbm: -85,
    batteryPct: 65,
    lastPacketTime: '8 sec ago',
    status: 'standby',
    isSafeAINode: true,
    hasInternetGateway: false,
    gatewayType: 'PEER_MESH_HOP',
  },
];

/**
 * Checks the browser's Web Bluetooth API support.
 */
export function checkBluetoothCapability(): BluetoothCapability {
  if (typeof navigator === 'undefined') {
    return {
      isSupported: false,
      state: 'UNSUPPORTED_BROWSER',
      details: 'Server environment detected without Web Bluetooth.',
    };
  }

  if ('bluetooth' in navigator && typeof (navigator as any).bluetooth?.requestDevice === 'function') {
    return {
      isSupported: true,
      state: 'AVAILABLE',
      details: 'Web Bluetooth API is supported on this browser (Chrome / Edge / Opera).',
    };
  }

  return {
    isSupported: false,
    state: 'UNSUPPORTED_BROWSER',
    details:
      'Bluetooth relay is not supported by this browser. SafeAI will use offline queue mode.',
  };
}

/**
 * Explicit user-triggered Web Bluetooth pairing request.
 */
export async function requestBluetoothRelayDevice(): Promise<{ success: boolean; deviceName?: string; error?: string }> {
  const cap = checkBluetoothCapability();
  if (!cap.isSupported) {
    return {
      success: false,
      error: 'Bluetooth relay is not supported by this browser. SafeAI will use offline queue mode.',
    };
  }

  try {
    const bluetooth = (navigator as any).bluetooth;
    const device = await bluetooth.requestDevice({
      acceptAllDevices: true,
      optionalServices: ['generic_access'],
    });

    return {
      success: true,
      deviceName: device.name || device.id || 'SafeAI Bluetooth Gateway',
    };
  } catch (err: any) {
    return {
      success: false,
      error: err.message || 'Bluetooth device selection cancelled or unavailable.',
    };
  }
}

/**
 * Creates an anonymous, privacy-preserving emergency relay packet.
 * CRITICAL PRIVACY: Does NOT include photos, videos, phone numbers, or user names.
 */
export async function createEmergencyRelayPacket(
  location: LocationData | null,
  emergencyType: 'PANIC_SOS' | 'HARASSMENT' | 'MEDICAL_EMERGENCY' | 'UNSAFE_ROUTE' | 'SILENT_ALERT' = 'PANIC_SOS',
  customMessage = 'Emergency SOS triggered via Offline SafeAI Relay',
  isOffline = true
): Promise<EmergencyRelayPacket> {
  const timestamp = Date.now();
  const hexIncident = Math.random().toString(36).substring(2, 8).toUpperCase();
  const incidentId = `RELAY-INC-${hexIncident}`;
  const packetId = `PKT-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).substring(2, 5).toUpperCase()}`;

  const lat = location?.lat || 17.3850;
  const lng = location?.lng || 78.4867;
  const accuracy = location?.accuracy || 8;

  // Minimalist, privacy-preserving payload for raw cryptographic hashing
  const rawPayload = JSON.stringify({
    packetId,
    incidentId,
    emergencyType,
    lat,
    lng,
    accuracy,
    timestamp,
    message: customMessage,
    internetStatus: isOffline ? 'OFFLINE' : 'ONLINE',
  });

  const encryptedPayloadHash = await computeSHA256(rawPayload);

  const packet: EmergencyRelayPacket = {
    packetId,
    incidentId,
    emergencyType,
    lat,
    lng,
    accuracy,
    timestamp,
    message: customMessage,
    internetStatus: isOffline ? 'OFFLINE' : 'ONLINE',
    encryptedPayloadHash: `0x${encryptedPayloadHash}`,
    hopCount: 1,
    relayPath: ['User-Origin (Offline Mesh Node)'],
    targetRecipient: 'TELANGANA_112_AND_GUARDIANS',
    delivered: false,
  };

  // Queue locally in LocationDB / localStorage for offline durability
  try {
    await LocationDB.savePoint({
      lat,
      lng,
      accuracy,
      timestamp,
      isOffline,
      syncStatus: isOffline ? 'pending' : 'synced',
      address: `SafeAI Relay Incident ${incidentId}`,
      emergencyActive: true,
    });
  } catch (err) {
    console.warn('Failed saving relay packet to LocationDB:', err);
  }

  AppStorage.queueOfflineItem({
    type: 'EMERGENCY_RELAY_PACKET',
    packet,
  });

  return packet;
}

export type RelayTransmissionStep =
  | 'IDLE'
  | 'CREATING_PACKET'
  | 'ATTACHING_REAL_GPS'
  | 'SECURING_PACKET'
  | 'SEARCHING_NEARBY_RELAY'
  | 'RELAY_ACCEPTED'
  | 'DELIVERING_GATEWAY'
  | 'GUARDIAN_NOTIFIED'
  | 'TRANSMISSION_COMPLETE'
  | 'FAILED';

export interface RelayProgressState {
  currentStep: RelayTransmissionStep;
  stepNumber: number;
  totalSteps: number;
  activeNode: MeshDevice | null;
  packet: EmergencyRelayPacket | null;
  message: string;
  logs: Array<{ time: string; text: string; category: 'info' | 'success' | 'warning' | 'error' }>;
}
