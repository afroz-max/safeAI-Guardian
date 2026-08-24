import { io, Socket } from 'socket.io-client';

let socket: Socket | null = null;

const statusSubscribers = new Set<(connected: boolean) => void>();

export function getSocket(): Socket {
  if (!socket) {
    // Connect to current origin (works when accessing host via LAN IP e.g. http://192.168.x.x:3000)
    socket = io(window.location.origin, {
      autoConnect: true,
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
      timeout: 20000,
      transports: ['websocket', 'polling'],
    });

    socket.on('connect', () => {
      console.log('[SafeAI Socket] 🟢 Socket connected to server:', socket?.id);
      statusSubscribers.forEach((fn) => fn(true));
    });

    socket.on('disconnect', (reason) => {
      console.warn('[SafeAI Socket] 🔴 Socket disconnected:', reason);
      statusSubscribers.forEach((fn) => fn(false));
    });

    socket.on('connect_error', (err) => {
      console.warn('[SafeAI Socket] 🔴 Connection error:', err.message);
      statusSubscribers.forEach((fn) => fn(false));
    });
  }
  return socket;
}

export function subscribeToSocketStatus(onStatusChange: (connected: boolean) => void) {
  statusSubscribers.add(onStatusChange);
  const s = getSocket();
  onStatusChange(s.connected);
  return () => {
    statusSubscribers.delete(onStatusChange);
  };
}

export interface EmergencyBroadcastPayload {
  incidentId: string;
  senderName: string;
  senderPhone?: string;
  userId?: string;
  lat: number;
  lng: number;
  accuracy: number;
  address?: string;
  timestamp: string;
  formattedTime?: string;
  userStatement?: string;
  urgencyLevel?: string;
  safetyCategory?: string;
  hasEvidence?: boolean;
  evidenceUrl?: string;
  evidenceType?: string;
}

export function subscribeToEmergencyBroadcasts(onBroadcast: (data: EmergencyBroadcastPayload) => void) {
  const s = getSocket();
  const handleEvent = (data: EmergencyBroadcastPayload) => {
    console.log("==========================================");
    console.log("EMERGENCY RECEIVED FROM SERVER");
    console.log(data);
    console.log("==========================================");
    onBroadcast(data);
  };
  s.on('emergency:broadcast', handleEvent);
  return () => {
    s.off('emergency:broadcast', handleEvent);
  };
}

export function subscribeToIncident(incidentId: string, callbacks: {
  onStateChange?: (data: any) => void;
  onLocationUpdate?: (data: any) => void;
  onTimelineAdded?: (data: any) => void;
  onGuardianNotified?: (data: any) => void;
  onEscalated?: (data: any) => void;
  onResolved?: (data: any) => void;
}) {
  const s = getSocket();
  s.emit('join_incident', { incidentId });

  if (callbacks.onStateChange) s.on('incident:state_changed', callbacks.onStateChange);
  if (callbacks.onLocationUpdate) s.on('incident:location_updated', callbacks.onLocationUpdate);
  if (callbacks.onTimelineAdded) s.on('incident:timeline_added', callbacks.onTimelineAdded);
  if (callbacks.onGuardianNotified) s.on('incident:guardian_notified', callbacks.onGuardianNotified);
  if (callbacks.onEscalated) s.on('incident:escalated', callbacks.onEscalated);
  if (callbacks.onResolved) s.on('incident:resolved', callbacks.onResolved);

  return () => {
    if (callbacks.onStateChange) s.off('incident:state_changed', callbacks.onStateChange);
    if (callbacks.onLocationUpdate) s.off('incident:location_updated', callbacks.onLocationUpdate);
    if (callbacks.onTimelineAdded) s.off('incident:timeline_added', callbacks.onTimelineAdded);
    if (callbacks.onGuardianNotified) s.off('incident:guardian_notified', callbacks.onGuardianNotified);
    if (callbacks.onEscalated) s.off('incident:escalated', callbacks.onEscalated);
    if (callbacks.onResolved) s.off('incident:resolved', callbacks.onResolved);
  };
}
