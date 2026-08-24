import {
  Guardian,
  SafePlace,
  TrustedContact,
  EvidenceItem,
  IncidentReport,
  JourneyCheckIn,
  PrivacySettings,
  SafetyNotification,
  Language,
  EmergencyRelayPacket,
} from '../types';
import {
  INITIAL_GUARDIANS,
  INITIAL_SAFE_PLACES,
  INITIAL_TRUSTED_CONTACTS,
  SAMPLE_TIMELINE,
} from '../data/mockData';

const KEYS = {
  LANGUAGE: 'safeai_lang',
  GUARDIANS: 'safeai_guardians',
  SAFE_PLACES: 'safeai_safe_places',
  CONTACTS: 'safeai_trusted_contacts',
  EVIDENCE: 'safeai_evidence_list',
  INCIDENTS: 'safeai_incidents',
  CHECK_INS: 'safeai_checkins',
  PRIVACY: 'safeai_privacy',
  NOTIFICATIONS: 'safeai_notifications',
  OFFLINE_QUEUE: 'safeai_offline_queue',
  RELAY_PACKETS: 'safeai_relay_packets',
  SIMULATED_OFFLINE: 'safeai_simulated_offline',
  LOW_LITERACY: 'safeai_low_literacy_mode',
  APP_MODE: 'safeai_app_mode',
};

export const DEFAULT_PRIVACY: PrivacySettings = {
  liveLocationSharing: true,
  guardianNetworkAccess: true,
  trustedCircleAlerts: true,
  restrictedEvidenceVault: true,
  incognitoProfile: false,
  allowMeshRelay: true,
  autoAudioCaptureOnSOS: true,
};

export const normalizeGuardian = (g: any): Guardian => {
  if (!g) {
    return {
      id: `g-${Date.now()}`,
      name: 'Verified Responder',
      avatar: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150&auto=format&fit=crop&q=80',
      phone: '+91 90000 00000',
      distanceMeters: 250,
      rating: 4.9,
      totalReviews: 0,
      responseTimeMinutes: 2.0,
      completedAssists: 1,
      status: 'available',
      badge: 'Certified Responder',
      bio: 'SafeAI Verified Guardian.',
      lat: 17.3850,
      lng: 78.4867,
      verifiedAt: 'Active',
      reviews: [],
    };
  }

  const reviewsArr = Array.isArray(g.reviews) ? g.reviews : [];

  return {
    ...g,
    id: String(g.id || `g-${Math.random()}`),
    name: String(g.name || 'Verified Responder'),
    avatar: String(g.avatar || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150&auto=format&fit=crop&q=80'),
    phone: String(g.phone || '+91 90000 00000'),
    distanceMeters: typeof g.distanceMeters === 'number' ? g.distanceMeters : 250,
    rating: typeof g.rating === 'number' ? g.rating : 4.9,
    totalReviews: typeof g.totalReviews === 'number' ? g.totalReviews : reviewsArr.length,
    responseTimeMinutes: typeof g.responseTimeMinutes === 'number' ? g.responseTimeMinutes : 2.0,
    completedAssists: typeof g.completedAssists === 'number' ? g.completedAssists : 0,
    status: g.status || 'available',
    badge: g.badge || 'Certified Responder',
    bio: String(g.bio || 'SafeAI Verified Civilian Guardian.'),
    lat: typeof g.lat === 'number' ? g.lat : (g.location?.latitude || 17.3850),
    lng: typeof g.lng === 'number' ? g.lng : (g.location?.longitude || 78.4867),
    verifiedAt: String(g.verifiedAt || 'Active'),
    reviews: reviewsArr,
  };
};

export class AppStorage {
  public static getLanguage(): Language {
    return (localStorage.getItem(KEYS.LANGUAGE) as Language) || 'en';
  }

  public static setLanguage(lang: Language) {
    localStorage.setItem(KEYS.LANGUAGE, lang);
  }

  public static isLowLiteracyMode(): boolean {
    return localStorage.getItem(KEYS.LOW_LITERACY) === 'true';
  }

  public static setLowLiteracyMode(val: boolean) {
    localStorage.setItem(KEYS.LOW_LITERACY, String(val));
  }

  public static isSimulatedOffline(): boolean {
    return localStorage.getItem(KEYS.SIMULATED_OFFLINE) === 'true';
  }

  public static setSimulatedOffline(val: boolean) {
    localStorage.setItem(KEYS.SIMULATED_OFFLINE, String(val));
  }

  public static getGuardians(): Guardian[] {
    const raw = localStorage.getItem(KEYS.GUARDIANS);
    let list: any[] = INITIAL_GUARDIANS;
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          list = parsed;
        }
      } catch {
        list = INITIAL_GUARDIANS;
      }
    } else {
      localStorage.setItem(KEYS.GUARDIANS, JSON.stringify(INITIAL_GUARDIANS));
    }
    return list.map(normalizeGuardian);
  }

  public static saveGuardians(guardians: Guardian[]) {
    localStorage.setItem(KEYS.GUARDIANS, JSON.stringify(guardians));
  }

  public static getSafePlaces(): SafePlace[] {
    const raw = localStorage.getItem(KEYS.SAFE_PLACES);
    if (!raw) {
      localStorage.setItem(KEYS.SAFE_PLACES, JSON.stringify(INITIAL_SAFE_PLACES));
      return INITIAL_SAFE_PLACES;
    }
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : INITIAL_SAFE_PLACES;
    } catch {
      return INITIAL_SAFE_PLACES;
    }
  }

  public static getContacts(): TrustedContact[] {
    const raw = localStorage.getItem(KEYS.CONTACTS);
    if (!raw) {
      localStorage.setItem(KEYS.CONTACTS, JSON.stringify(INITIAL_TRUSTED_CONTACTS));
      return INITIAL_TRUSTED_CONTACTS;
    }
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : INITIAL_TRUSTED_CONTACTS;
    } catch {
      return INITIAL_TRUSTED_CONTACTS;
    }
  }

  public static saveContacts(contacts: TrustedContact[]) {
    localStorage.setItem(KEYS.CONTACTS, JSON.stringify(contacts));
  }

  public static getEvidence(): EvidenceItem[] {
    const raw = localStorage.getItem(KEYS.EVIDENCE);
    if (!raw) return [];
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  public static saveEvidenceItem(item: EvidenceItem) {
    const list = this.getEvidence();
    list.unshift(item);
    localStorage.setItem(KEYS.EVIDENCE, JSON.stringify(list));
  }

  public static getIncidents(): IncidentReport[] {
    const raw = localStorage.getItem(KEYS.INCIDENTS);
    if (!raw) {
      const sampleIncident: IncidentReport = {
        id: 'INC-2026-8819',
        startedAt: Date.now() - 3600000 * 4,
        resolvedAt: Date.now() - 3600000 * 3.7,
        userStatement: 'Reported suspicious individual following on foot near Metro Gate.',
        aiAnalysis: {
          urgencyLevel: 'high',
          safetyCategory: 'Potential immediate safety concern',
          aiResponse: 'Safety Mode activated and Guardian assigned.',
          suggestedActions: ['Move to lit safe point', 'Stay on line with SafeAI'],
        },
        initialLocation: {
          lat: 17.3850,
          lng: 78.4867,
          accuracy: 6,
          address: 'Metro Station Safe Hub Sector 4',
          timestamp: Date.now() - 3600000 * 4,
        },
        notifiedContacts: INITIAL_TRUSTED_CONTACTS.slice(0, 2),
        evidenceList: [],
        timeline: SAMPLE_TIMELINE,
        status: 'RESOLVED_SAFE',
        blockchainHash: '0x7a998bc1902ae887b19a3ef982c4418a0029b9f91a0c102a9b3f4e1d2044',
        reportSummary: 'User reached safe destination. Verified Guardian Priya Sharma provided visual proximity escort.',
      };
      localStorage.setItem(KEYS.INCIDENTS, JSON.stringify([sampleIncident]));
      return [sampleIncident];
    }
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  public static saveIncident(incident: IncidentReport) {
    const list = this.getIncidents();
    const idx = list.findIndex((i) => i.id === incident.id);
    if (idx >= 0) {
      list[idx] = incident;
    } else {
      list.unshift(incident);
    }
    localStorage.setItem(KEYS.INCIDENTS, JSON.stringify(list));
  }

  public static getPrivacy(): PrivacySettings {
    const raw = localStorage.getItem(KEYS.PRIVACY);
    if (!raw) return DEFAULT_PRIVACY;
    try {
      return { ...DEFAULT_PRIVACY, ...JSON.parse(raw) };
    } catch {
      return DEFAULT_PRIVACY;
    }
  }

  public static savePrivacy(privacy: PrivacySettings) {
    localStorage.setItem(KEYS.PRIVACY, JSON.stringify(privacy));
  }

  public static getNotifications(): SafetyNotification[] {
    const raw = localStorage.getItem(KEYS.NOTIFICATIONS);
    if (!raw) {
      const initial: SafetyNotification[] = [
        {
          id: 'n-1',
          title: 'SafeAI Protection Active',
          message: 'Continuous background safety monitoring & guardian relay ready.',
          timestamp: 'Just now',
          type: 'system',
          read: false,
        },
        {
          id: 'n-2',
          title: 'Verified Guardians in Range',
          message: '5 verified civilian responders and emergency posts active within 1.2km.',
          timestamp: '10m ago',
          type: 'guardian',
          read: false,
        },
      ];
      return initial;
    }
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  public static addNotification(notif: Omit<SafetyNotification, 'id' | 'timestamp' | 'read'>) {
    const list = this.getNotifications();
    const newItem: SafetyNotification = {
      ...notif,
      id: `notif-${Date.now()}`,
      timestamp: 'Just now',
      read: false,
    };
    list.unshift(newItem);
    localStorage.setItem(KEYS.NOTIFICATIONS, JSON.stringify(list.slice(0, 30)));
  }

  public static getOfflineQueue(): any[] {
    const raw = localStorage.getItem(KEYS.OFFLINE_QUEUE);
    if (!raw) return [];
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  public static queueOfflineItem(item: any) {
    const list = this.getOfflineQueue();
    list.push({ ...item, queuedAt: Date.now() });
    localStorage.setItem(KEYS.OFFLINE_QUEUE, JSON.stringify(list));
  }

  public static clearOfflineQueue() {
    localStorage.removeItem(KEYS.OFFLINE_QUEUE);
  }

  public static getAppMode(): 'REAL' | 'DEMO' {
    return (localStorage.getItem(KEYS.APP_MODE) as 'REAL' | 'DEMO') || 'REAL';
  }

  public static setAppMode(mode: 'REAL' | 'DEMO') {
    localStorage.setItem(KEYS.APP_MODE, mode);
    fetch('/api/config/mode', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode }),
    }).catch(() => {});
  }

  public static async syncOfflineQueueWithBackend(incidentId?: string): Promise<{ success: boolean; syncedCount: number }> {
    const queue = this.getOfflineQueue();
    if (queue.length === 0) return { success: true, syncedCount: 0 };

    try {
      const gpsPoints = queue.filter((i) => i.type === 'gps' || i.lat !== undefined);
      const events = queue.filter((i) => i.type === 'event' || i.category !== undefined);
      const evidence = queue.filter((i) => i.type === 'evidence' || i.sha256Hash !== undefined);

      const res = await fetch('/api/sync-offline', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          queuedGpsPoints: gpsPoints,
          queuedEvents: events,
          queuedEvidence: evidence,
          incidentId,
        }),
      });

      if (res.ok) {
        const data = await res.json();
        this.clearOfflineQueue();
        console.log(`[SafeAI Sync] Successfully synced ${data.syncedGpsCount + data.syncedEventsCount + data.syncedEvidenceCount} items with PostgreSQL.`);
        return { success: true, syncedCount: queue.length };
      }
    } catch (err) {
      console.warn('[SafeAI Sync] Network sync unavailable, keeping offline queue.', err);
    }
    return { success: false, syncedCount: 0 };
  }

  public static getRelayPackets(): EmergencyRelayPacket[] {
    const raw = localStorage.getItem(KEYS.RELAY_PACKETS);
    if (!raw) return [];
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  public static saveRelayPacket(packet: EmergencyRelayPacket) {
    const list = this.getRelayPackets();
    const existingIdx = list.findIndex((p) => p.packetId === packet.packetId);
    if (existingIdx >= 0) {
      list[existingIdx] = packet;
    } else {
      list.unshift(packet);
    }
    localStorage.setItem(KEYS.RELAY_PACKETS, JSON.stringify(list.slice(0, 30)));
  }

  public static clearRelayPackets() {
    localStorage.removeItem(KEYS.RELAY_PACKETS);
  }
}
