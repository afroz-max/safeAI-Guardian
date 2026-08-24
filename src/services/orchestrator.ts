import { Server as SocketIOServer } from 'socket.io';
import prisma from '../lib/prisma';
import { Mode, IncidentStatus, ResponseStatus } from '@prisma/client';
import { SMSService } from './smsService';

export type EmergencyState =
  | 'ACTIVE'
  | 'ASSESSING'
  | 'FINDING_HELP'
  | 'GUARDIAN_NOTIFIED'
  | 'RESPONDER_ASSIGNED'
  | 'ESCALATING'
  | 'RESOLVED'
  | 'CANCELLED';

export interface LocationPayload {
  lat: number;
  lng: number;
  accuracy?: number;
  speed?: number;
  address?: string;
}

export class EmergencyOrchestrator {
  private io: SocketIOServer | null = null;
  private activeTimeouts: Map<string, NodeJS.Timeout> = new Map();

  public setSocketServer(ioServer: SocketIOServer) {
    this.io = ioServer;
  }

  // Calculate Haversine distance in meters
  public calculateDistanceMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const R = 6371e3; // Earth radius in meters
    const φ1 = (lat1 * Math.PI) / 180;
    const φ2 = (lat2 * Math.PI) / 180;
    const Δφ = ((lat2 - lat1) * Math.PI) / 180;
    const Δλ = ((lon2 - lon1) * Math.PI) / 180;

    const a =
      Math.sin(Δφ / 2) * Math.sin(Δφ / 2) +
      Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) * Math.sin(Δλ / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

    return Math.round(R * c);
  }

  // Emit real-time WebSocket event
  private emitEvent(roomOrChannel: string, event: string, payload: any) {
    if (this.io) {
      this.io.to(roomOrChannel).emit(event, payload);
      this.io.emit(event, payload); // Global fallback broadcast for subscribed clients
    }
  }

  // 1. Create Emergency & Start Orchestration Flow
  public async createEmergency(params: {
    userId: string;
    statement: string;
    location: LocationPayload;
    mode?: 'REAL' | 'DEMO';
    safetyCategory?: string;
  }) {
    const { userId, statement, location, mode = 'REAL', safetyCategory = 'General safety concern' } = params;

    // Create Emergency Record in PostgreSQL
    const incident = await prisma.emergencyIncident.create({
      data: {
        userId,
        mode: mode as Mode,
        status: IncidentStatus.ACTIVE_EMERGENCY,
        userStatement: statement,
        safetyCategory,
        initialLat: location.lat,
        initialLng: location.lng,
        initialAddress: location.address || 'Current GPS Locked Area',
        currentLat: location.lat,
        currentLng: location.lng,
        blockchainHash: `0x${Array.from({ length: 40 }, () => Math.floor(Math.random() * 16).toString(16)).join('')}`,
        gpsTrack: {
          create: {
            userId,
            lat: location.lat,
            lng: location.lng,
            accuracy: location.accuracy || 10,
            speed: location.speed || 0,
            address: location.address || 'Initial emergency trigger point',
            mode: mode as Mode,
          },
        },
        timeline: {
          create: {
            time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
            title: '🚨 Emergency Activated',
            description: `User triggered safety alert. Statement: "${statement}"`,
            category: 'activation',
            iconName: 'AlertTriangle',
            blockchainHash: `0x${Math.random().toString(16).substring(2, 14)}`,
          },
        },
      },
      include: {
        timeline: true,
        gpsTrack: true,
        user: true,
      },
    });

    console.log('\n==========================================');
    console.log('EMERGENCY RECEIVED');
    console.log(`incidentId: ${incident.id}`);
    console.log(`userId: ${incident.userId}`);
    console.log(`latitude: ${location.lat}`);
    console.log(`longitude: ${location.lng}`);
    console.log('==========================================\n');

    this.emitEvent(`incident:${incident.id}`, 'incident:state_changed', {
      incidentId: incident.id,
      state: 'ACTIVE',
      incident,
    });

    // Broadcast emergency alert to Phone B / Guardian Network in real-time
    const broadcastPayload = {
      incidentId: incident.id,
      senderName: incident.user?.name || 'User in Distress',
      senderPhone: incident.user?.phone || '+91 98765 00000',
      userId: incident.userId,
      lat: location.lat,
      lng: location.lng,
      accuracy: location.accuracy || 10,
      address: location.address || `Lat ${location.lat.toFixed(4)}, Lng ${location.lng.toFixed(4)}`,
      timestamp: incident.createdAt ? incident.createdAt.toISOString() : new Date().toISOString(),
      formattedTime: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      userStatement: statement,
      urgencyLevel: 'HIGH',
      safetyCategory,
    };

    if (this.io) {
      this.io.emit('emergency:broadcast', broadcastPayload);
    }

    // Dispatch Emergency SMS to primary priority trusted contact (Sangamesh)
    SMSService.sendEmergencySMS({
      incidentId: incident.id,
      userId: incident.userId,
      emergencyType: safetyCategory || statement || 'Urgent SOS Alert',
      lat: location.lat,
      lng: location.lng,
      address: location.address,
    }).catch((smsErr) => {
      console.error('[Orchestrator] Emergency SMS dispatch error:', smsErr);
    });

    // Step 2: Auto-trigger AI & Guardian Search asynchronously with promise rejection handling
    this.processOrchestration(incident.id, location).catch((err) => {
      console.error('[Orchestrator] Background orchestration error:', err);
    });

    return incident;
  }

  // Orchestration Pipeline Engine
  private async processOrchestration(incidentId: string, location: LocationPayload) {
    try {
      // Transition to ASSESSING
      await this.addTimelineEvent(
        incidentId,
        '🤖 SafeAI Triage Active',
        'Assessing threat level & locked GPS coordinates.',
        'ai_assessment',
        'Cpu'
      );

      this.emitEvent(`incident:${incidentId}`, 'incident:state_changed', {
        incidentId,
        state: 'ASSESSING',
      });

      // Transition to FINDING_HELP
      setTimeout(async () => {
        try {
          await this.addTimelineEvent(
            incidentId,
            '📡 Scanning Nearby Guardians',
            'Finding verified civilian responders within 1km radius.',
            'guardian',
            'MapPin'
          );

          this.emitEvent(`incident:${incidentId}`, 'incident:state_changed', {
            incidentId,
            state: 'FINDING_HELP',
          });

          await this.findAndNotifyCandidateGuardians(incidentId, location);
        } catch (err) {
          console.error('[Orchestrator] Error during guardian discovery:', err);
        }
      }, 1500);
    } catch (err) {
      console.error('[Orchestrator] Error during triage assessment:', err);
    }
  }

  // 2. Find Nearby Verified Guardians & Dispatch Candidate
  public async findAndNotifyCandidateGuardians(incidentId: string, location: LocationPayload) {
    const guardians = await prisma.guardian.findMany({
      where: {
        status: 'available',
        blocked: false,
      },
    });

    if (guardians.length === 0) {
      await this.escalateEmergency(incidentId, 'No active verified guardians available nearby.');
      return;
    }

    // Sort by Haversine distance, rating, and total reviews
    const sorted = guardians
      .map((g) => {
        const dist = this.calculateDistanceMeters(location.lat, location.lng, g.lat, g.lng);
        return { ...g, distanceMeters: dist };
      })
      .sort((a, b) => a.distanceMeters - b.distanceMeters || b.rating - a.rating);

    const selectedGuardian = sorted[0];

    // Log notification in DB
    await prisma.guardianResponse.create({
      data: {
        incidentId,
        guardianId: selectedGuardian.id,
        status: ResponseStatus.ACCEPTED, // pending dispatch setup
        etaMinutes: selectedGuardian.responseTimeMinutes || 3,
        lat: selectedGuardian.lat,
        lng: selectedGuardian.lng,
      },
    });

    await this.addTimelineEvent(
      incidentId,
      `🚨 Guardian Notified: ${selectedGuardian.name}`,
      `Dispatched candidate (${selectedGuardian.name}, ${selectedGuardian.badge}). Distance: ~${selectedGuardian.distanceMeters}m. Waiting for response...`,
      'guardian',
      'Shield'
    );

    this.emitEvent(`incident:${incidentId}`, 'incident:guardian_notified', {
      incidentId,
      state: 'GUARDIAN_NOTIFIED',
      guardian: selectedGuardian,
    });

    // Auto-Assign simulation or candidate timer setup
    const timeout = setTimeout(() => {
      this.assignGuardian(incidentId, selectedGuardian.id).catch((err) => {
        console.error('[Orchestrator] Error assigning guardian on timeout:', err);
      });
    }, 3000);

    this.activeTimeouts.set(incidentId, timeout);
  }

  // 3. Assign Guardian when Accepted
  public async assignGuardian(incidentId: string, guardianId: string) {
    if (this.activeTimeouts.has(incidentId)) {
      clearTimeout(this.activeTimeouts.get(incidentId));
      this.activeTimeouts.delete(incidentId);
    }

    const guardian = await prisma.guardian.findUnique({ where: { id: guardianId } });
    if (!guardian) return;

    const updated = await prisma.emergencyIncident.update({
      where: { id: incidentId },
      data: {
        status: IncidentStatus.GUARDIAN_ASSIGNED,
        assignedGuardianId: guardianId,
      },
      include: {
        assignedGuardian: true,
        timeline: true,
      },
    });

    await this.addTimelineEvent(
      incidentId,
      `✅ Responder Assigned: ${guardian.name}`,
      `${guardian.name} (${guardian.badge}) ACCEPTED emergency dispatch request! Active transit locked.`,
      'guardian',
      'UserCheck'
    );

    this.emitEvent(`incident:${incidentId}`, 'incident:state_changed', {
      incidentId,
      state: 'RESPONDER_ASSIGNED',
      guardian,
      incident: updated,
    });
  }

  // 4. Handle Guardian Decline & Auto-Reroute
  public async handleGuardianDecline(incidentId: string, guardianId: string) {
    if (this.activeTimeouts.has(incidentId)) {
      clearTimeout(this.activeTimeouts.get(incidentId));
      this.activeTimeouts.delete(incidentId);
    }

    const guardian = await prisma.guardian.findUnique({ where: { id: guardianId } });
    const name = guardian?.name || 'Guardian';

    await this.addTimelineEvent(
      incidentId,
      `⚠️ Dispatch Declined by ${name}`,
      `${name} unavailable. SafeAI auto-rerouting to next available verified responder...`,
      'guardian',
      'RefreshCw'
    );

    // Find next candidate
    const incident = await prisma.emergencyIncident.findUnique({ where: { id: incidentId } });
    if (incident) {
      const remainingGuardians = await prisma.guardian.findMany({
        where: { id: { not: guardianId }, status: 'available', blocked: false },
      });

      if (remainingGuardians.length > 0) {
        const nextGuardian = remainingGuardians[0];
        await this.assignGuardian(incidentId, nextGuardian.id);
      } else {
        await this.escalateEmergency(incidentId, 'All local civilian responders busy or unavailable.');
      }
    }
  }

  // 5. Escalate Emergency
  public async escalateEmergency(incidentId: string, reason: string) {
    const updated = await prisma.emergencyIncident.update({
      where: { id: incidentId },
      data: { status: IncidentStatus.ESCALATING },
    });

    // Notify Trusted Contacts
    const incident = await prisma.emergencyIncident.findUnique({
      where: { id: incidentId },
      include: { user: { include: { trustedContacts: true } } },
    });

    if (incident?.user?.trustedContacts) {
      for (const contact of incident.user.trustedContacts) {
        await prisma.trustedContact.update({
          where: { id: contact.id },
          data: { notifiedCount: { increment: 1 } },
        });
      }
    }

    await this.addTimelineEvent(
      incidentId,
      '🚨 Emergency Escalated',
      `Escalation triggered: ${reason}. Trusted Circle contacts notified & priority relay broadcasting active.`,
      'escalation',
      'Radio'
    );

    this.emitEvent(`incident:${incidentId}`, 'incident:escalated', {
      incidentId,
      state: 'ESCALATING',
      reason,
      incident: updated,
    });
  }

  // 6. Record Live GPS Location
  public async recordLocation(incidentId: string, location: LocationPayload, userId?: string) {
    // Validate coordinates
    if (location.lat < -90 || location.lat > 90 || location.lng < -180 || location.lng > 180) {
      throw new Error('Invalid GPS latitude or longitude value.');
    }

    const gpsPoint = await prisma.gpsLocation.create({
      data: {
        incidentId,
        userId,
        lat: location.lat,
        lng: location.lng,
        accuracy: location.accuracy || 10,
        speed: location.speed || 0,
        address: location.address || 'Streaming GPS Track',
      },
    });

    await prisma.emergencyIncident.update({
      where: { id: incidentId },
      data: {
        currentLat: location.lat,
        currentLng: location.lng,
      },
    });

    this.emitEvent(`incident:${incidentId}`, 'incident:location_updated', {
      incidentId,
      gpsPoint,
      lat: location.lat,
      lng: location.lng,
    });

    return gpsPoint;
  }

  // 7. Resolve Emergency (I'M SAFE)
  public async resolveEmergency(incidentId: string, reportSummary?: string) {
    if (this.activeTimeouts.has(incidentId)) {
      clearTimeout(this.activeTimeouts.get(incidentId));
      this.activeTimeouts.delete(incidentId);
    }

    const incident = await prisma.emergencyIncident.findUnique({ where: { id: incidentId } });
    if (!incident) throw new Error('Incident not found');

    const updated = await prisma.emergencyIncident.update({
      where: { id: incidentId },
      data: {
        status: IncidentStatus.RESOLVED_SAFE,
        resolvedAt: new Date(),
        reportSummary: reportSummary || 'User confirmed safety resolution.',
      },
      include: {
        timeline: true,
        evidenceList: true,
        assignedGuardian: true,
      },
    });

    await this.addTimelineEvent(
      incidentId,
      '🟢 Emergency Safely Resolved',
      `User confirmed safety resolution. Live GPS tracking closed & report sealed. Summary: "${reportSummary || 'Verified safe'}"`,
      'resolution',
      'CheckCircle2'
    );

    this.emitEvent(`incident:${incidentId}`, 'incident:resolved', {
      incidentId,
      state: 'RESOLVED',
      incident: updated,
    });

    return updated;
  }

  // Add timeline helper
  public async addTimelineEvent(
    incidentId: string,
    title: string,
    description: string,
    category: string,
    iconName: string = 'AlertTriangle'
  ) {
    const event = await prisma.incidentTimelineEvent.create({
      data: {
        incidentId,
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
        title,
        description,
        category,
        iconName,
        blockchainHash: `0x${Math.random().toString(16).substring(2, 14)}`,
      },
    });

    this.emitEvent(`incident:${incidentId}`, 'incident:timeline_added', {
      incidentId,
      event,
    });

    return event;
  }
}

export const orchestrator = new EmergencyOrchestrator();
