import express from 'express';
import http from 'http';
import path from 'path';
import dotenv from 'dotenv';
import bcrypt from 'bcryptjs';
import { Server as SocketIOServer } from 'socket.io';
import { GoogleGenAI } from '@google/genai';
import { createServer as createViteServer } from 'vite';
import prisma from './src/lib/prisma';
import { orchestrator } from './src/services/orchestrator';
import { authenticateToken, generateToken, AuthenticatedRequest, requireRole } from './src/middleware/auth';
import { generateLocalAIResponse, detectMessageLanguage, ChatContextState } from './src/utils/aiEngine';
import { SafePlace } from './src/types';
import { SMSService } from './src/services/smsService';

dotenv.config();

const app = express();
const server = http.createServer(app);
const io = new SocketIOServer(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST'],
  },
});

orchestrator.setSocketServer(io);

const PORT = Number(process.env.PORT) || 3000;
let currentAppMode: 'REAL' | 'DEMO' = (process.env.APP_MODE as 'REAL' | 'DEMO') || 'REAL';

app.use(express.json({ limit: '15mb' }));

// Lazy initialize Gemini client
let geminiClient: GoogleGenAI | null = null;
function getGemini(): GoogleGenAI | null {
  if (!geminiClient && process.env.GEMINI_API_KEY) {
    geminiClient = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  }
  return geminiClient;
}

// ----------------------------------------------------
// Socket.IO Room & Connection Management
// ----------------------------------------------------
io.on('connection', (socket) => {
  console.log(`[Socket.IO] Client connected: ${socket.id}`);

  socket.on('join_incident', ({ incidentId }) => {
    socket.join(`incident:${incidentId}`);
    console.log(`[Socket.IO] Client ${socket.id} joined room incident:${incidentId}`);
  });

  socket.on('leave_incident', ({ incidentId }) => {
    socket.leave(`incident:${incidentId}`);
  });

  socket.on('guardian:acknowledge', async ({ incidentId, guardianName, timestamp }) => {
    console.log(`[Socket.IO] Guardian ${guardianName} acknowledged incident ${incidentId}`);
    io.to(`incident:${incidentId}`).emit('incident:guardian_notified', {
      incidentId,
      guardianName: guardianName || 'Authorized Receiver (Phone B)',
      timestamp: timestamp || new Date().toISOString(),
      status: 'GUARDIAN_NOTIFIED',
    });
    io.emit('incident:guardian_notified', {
      incidentId,
      guardianName: guardianName || 'Authorized Receiver (Phone B)',
      timestamp: timestamp || new Date().toISOString(),
      status: 'GUARDIAN_NOTIFIED',
    });

    try {
      await orchestrator.addTimelineEvent(
        incidentId,
        '✅ Receiver Acknowledged Emergency',
        `Phone B (${guardianName || 'Authorized Receiver'}) received distress broadcast & acknowledged emergency transit.`,
        'guardian',
        'CheckCircle'
      );
    } catch (err) {
      console.warn('[Socket.IO Acknowledge Error]', err);
    }
  });

  socket.on('disconnect', () => {
    console.log(`[Socket.IO] Client disconnected: ${socket.id}`);
  });
});

// ----------------------------------------------------
// 1. Health & Configuration Endpoints
// ----------------------------------------------------
import os from 'os';

app.get('/api/health', async (req, res) => {
  let dbStatus = 'disconnected';
  try {
    await prisma.$queryRaw`SELECT 1`;
    dbStatus = 'connected';
  } catch (err) {
    console.error('Database connection check error:', err);
  }

  const networkInterfaces = os.networkInterfaces();
  const lanIps: string[] = [];
  Object.keys(networkInterfaces).forEach((ifname) => {
    networkInterfaces[ifname]?.forEach((iface) => {
      if ('IPv4' === iface.family && !iface.internal) {
        lanIps.push(iface.address);
      }
    });
  });

  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    database: dbStatus,
    mode: currentAppMode,
    lanIps,
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
    pwaReady: true,
  });
});

app.get('/api/config', (req, res) => {
  res.json({
    mode: currentAppMode,
    databaseUrlConfigured: Boolean(process.env.DATABASE_URL),
    version: '1.0.0-production',
  });
});

app.post('/api/config/mode', async (req, res) => {
  const { mode } = req.body;
  if (mode === 'REAL' || mode === 'DEMO') {
    currentAppMode = mode;
    try {
      await prisma.user.updateMany({
        data: { mode: currentAppMode },
      });
    } catch {
      // Ignore if user table empty
    }
    return res.json({ success: true, mode: currentAppMode });
  }
  res.status(400).json({ error: 'Invalid mode specified. Must be REAL or DEMO.' });
});

// ----------------------------------------------------
// 2. Authentication & User Management APIs
// ----------------------------------------------------
app.post('/api/auth/register', async (req, res) => {
  try {
    const { name, phone, email, password, role = 'USER' } = req.body;
    if (!name || !phone) {
      return res.status(400).json({ error: 'Name and phone are required.' });
    }

    const existing = await prisma.user.findFirst({
      where: { OR: [{ phone }, { email: email || undefined }] },
    });

    if (existing) {
      const token = generateToken({ id: existing.id, role: existing.role, phone: existing.phone, email: existing.email || undefined });
      return res.json({ success: true, user: existing, token });
    }

    const newUser = await prisma.user.create({
      data: {
        name,
        phone,
        email,
        role: role as any,
        avatar: `https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80`,
      },
    });

    const token = generateToken({ id: newUser.id, role: newUser.role, phone: newUser.phone, email: newUser.email || undefined });
    res.json({ success: true, user: newUser, token });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const { phone } = req.body;
    const user = await prisma.user.findFirst({ where: { phone } });
    if (!user) {
      return res.status(404).json({ error: 'User profile not found.' });
    }
    const token = generateToken({ id: user.id, role: user.role, phone: user.phone, email: user.email || undefined });
    res.json({ success: true, user, token });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/auth/me', authenticateToken, async (req: AuthenticatedRequest, res) => {
  try {
    const userId = req.user?.id || 'user-primary-1';
    const user = await prisma.user.findUnique({
      where: { id: userId },
      include: {
        trustedContacts: true,
        guardianProfile: true,
      },
    });

    if (!user) {
      // Fallback seed user
      const defaultUser = {
        id: 'user-primary-1',
        name: 'Aadya Sharma',
        phone: '+91 98765 00000',
        role: 'USER',
        mode: currentAppMode,
        trustedContacts: [
          { id: 'c-1', name: 'Rajesh Sharma', relation: 'Father', phone: '+91 98765 43210' },
          { id: 'c-2', name: 'Sunita Sharma', relation: 'Mother', phone: '+91 98765 43211' },
          { id: 'c-3', name: 'Ananya Sharma', relation: 'Sister', phone: '+91 98765 43212' },
        ],
      };
      return res.json({ success: true, user: defaultUser });
    }

    res.json({ success: true, user });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ----------------------------------------------------
// 3. Emergency Orchestrator Lifecycle APIs
// ----------------------------------------------------

// POST /api/incidents - Create Emergency (I FEEL UNSAFE)
app.post('/api/incidents', authenticateToken, async (req: AuthenticatedRequest, res) => {
  try {
    const { userStatement, lat, lng, address, urgencyLevel, safetyCategory } = req.body;
    const userId = req.user?.id || 'user-primary-1';

    if (lat === undefined || lng === undefined) {
      return res.status(400).json({ error: 'Valid latitude and longitude are required.' });
    }

    const incident = await orchestrator.createEmergency({
      userId,
      statement: userStatement || 'User activated I FEEL UNSAFE alert.',
      location: { lat: Number(lat), lng: Number(lng), address },
      mode: currentAppMode,
      safetyCategory,
    });

    res.json({ success: true, incident });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/emergencies/start (Legacy route alias)
app.post('/api/emergencies/start', authenticateToken, async (req: AuthenticatedRequest, res) => {
  try {
    const { userStatement, lat, lng, address, safetyCategory } = req.body;
    const userId = req.user?.id || 'user-primary-1';

    const incident = await orchestrator.createEmergency({
      userId,
      statement: userStatement || 'User triggered SOS alert',
      location: { lat: Number(lat || 17.385), lng: Number(lng || 78.4867), address },
      mode: currentAppMode,
      safetyCategory,
    });

    res.json({ success: true, incident });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ----------------------------------------------------
// SafeAI Bluetooth Mesh Relay APIs
// ----------------------------------------------------
app.get('/api/relay/devices', async (req, res) => {
  try {
    let devices = await prisma.relayDevice.findMany();
    if (devices.length === 0) {
      // Seed default relay nodes in DB
      await prisma.relayDevice.createMany({
        data: [
          { name: 'SafeAI Relay A12', distanceMeters: 80, internetStatus: 'ONLINE', batteryPercent: 92, relayStatus: 'ACTIVE' },
          { name: 'SafeAI Relay B44', distanceMeters: 150, internetStatus: 'ONLINE', batteryPercent: 88, relayStatus: 'ACTIVE' },
          { name: 'SafeAI Relay C31', distanceMeters: 250, internetStatus: 'OFFLINE', batteryPercent: 65, relayStatus: 'PASS-THROUGH' },
        ],
      });
      devices = await prisma.relayDevice.findMany();
    }
    res.json({ success: true, devices });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/relay/events', async (req, res) => {
  try {
    const { incidentId, eventType, message, nodeName, deviceId } = req.body;
    const event = await prisma.relayEvent.create({
      data: {
        incidentId,
        eventType: eventType || 'RELAY_SEARCH_STARTED',
        message: message || 'Relay step logged',
        nodeName,
        deviceId,
      },
    });

    if (incidentId) {
      io.to(`incident:${incidentId}`).emit('incident:relay_updated', {
        incidentId,
        event,
        eventType,
      });
    }

    res.json({ success: true, event });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/relay/transmit', async (req, res) => {
  try {
    const { packet, incidentId } = req.body;
    if (!packet || !packet.packetId) {
      return res.status(400).json({ error: 'Valid EmergencyRelayPacket is required.' });
    }

    const savedPacket = await prisma.emergencyRelayPacket.create({
      data: {
        incidentId: incidentId || undefined,
        emergencyType: packet.emergencyType || 'PANIC_SOS',
        lat: Number(packet.lat),
        lng: Number(packet.lng),
        accuracy: Number(packet.accuracy || 10),
        message: packet.message || 'Offline SafeAI Relay Emergency Packet',
        internetStatus: packet.internetStatus || 'OFFLINE',
        encryptedPayloadHash: packet.encryptedPayloadHash || '0x0000',
        relayPath: packet.relayPath || ['Origin Gateway'],
        delivered: true,
        deliveredAt: new Date(),
      },
    });

    if (incidentId) {
      await orchestrator.addTimelineEvent(
        incidentId,
        '📡 Mesh Relay Delivered',
        `Packet ${packet.packetId} relayed via participating gateway to SafeAI backend!`,
        'relay',
        'Radio'
      );
    }

    res.json({ success: true, packet: savedPacket });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/incidents/:id - Get Incident Details
app.get('/api/incidents/:id', async (req, res) => {
  try {
    const incident = await prisma.emergencyIncident.findUnique({
      where: { id: req.params.id },
      include: {
        timeline: { orderBy: { timestamp: 'asc' } },
        evidenceList: { orderBy: { timestamp: 'desc' } },
        gpsTrack: { orderBy: { timestamp: 'desc' }, take: 100 },
        assignedGuardian: true,
        user: { select: { name: true, phone: true } },
      },
    });

    if (!incident) return res.status(404).json({ error: 'Incident not found' });
    res.json({ success: true, incident });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/incidents/:id/location - Stream Live GPS Updates
app.post('/api/incidents/:id/location', async (req, res) => {
  try {
    const { lat, lng, accuracy, speed, address, userId } = req.body;
    const incidentId = req.params.id;

    const gpsPoint = await orchestrator.recordLocation(
      incidentId,
      { lat: Number(lat), lng: Number(lng), accuracy, speed, address },
      userId
    );

    res.json({ success: true, currentLat: lat, currentLng: lng, gpsPoint });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// GET /api/incidents/:id/location - Query GPS Location Track
app.get('/api/incidents/:id/location', async (req, res) => {
  try {
    const locations = await prisma.gpsLocation.findMany({
      where: { incidentId: req.params.id },
      orderBy: { timestamp: 'desc' },
      take: 50,
    });
    res.json({ success: true, locations });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/incidents/:id/events - Add Timeline Event
app.post('/api/incidents/:id/events', async (req, res) => {
  try {
    const { title, description, category, iconName } = req.body;
    const event = await orchestrator.addTimelineEvent(
      req.params.id,
      title || 'Incident Event',
      description || 'Timeline update recorded.',
      category || 'general',
      iconName || 'AlertTriangle'
    );
    res.json({ success: true, event });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/guardians/nearby - Query Verified Guardians
app.get('/api/guardians/nearby', async (req, res) => {
  try {
    const lat = Number(req.query.lat) || 17.385;
    const lng = Number(req.query.lng) || 78.4867;

    const guardians = await prisma.guardian.findMany({
      where: { status: 'available', blocked: false },
      include: { reviews: true },
    });

    const sorted = guardians
      .map((g) => {
        const distance = orchestrator.calculateDistanceMeters(lat, lng, g.lat, g.lng);
        return {
          ...g,
          distanceMeters: distance,
          reviews: Array.isArray((g as any).reviews) ? (g as any).reviews : [],
        };
      })
      .sort((a, b) => a.distanceMeters - b.distanceMeters || b.rating - a.rating);

    res.json({ success: true, guardians: sorted });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/incidents/:id/guardians/:guardianId/accept - Guardian Accept
app.post('/api/incidents/:id/guardians/:guardianId/accept', async (req, res) => {
  try {
    await orchestrator.assignGuardian(req.params.id, req.params.guardianId);
    res.json({ success: true, message: 'Guardian accepted emergency request.' });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/incidents/:id/guardians/:guardianId/decline - Guardian Decline
app.post('/api/incidents/:id/guardians/:guardianId/decline', async (req, res) => {
  try {
    await orchestrator.handleGuardianDecline(req.params.id, req.params.guardianId);
    res.json({ success: true, message: 'Guardian declined dispatch. Escalating to next candidate.' });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/incidents/:id/evidence - Vault Evidence SHA-256 Metadata
app.post('/api/incidents/:id/evidence', async (req, res) => {
  try {
    const { type, title, sha256Hash, lat, lng, dataUrl, previewUrl, durationSeconds } = req.body;
    const incidentId = req.params.id;

    if (!sha256Hash) {
      return res.status(400).json({ error: 'SHA-256 cryptographic hash is required for evidence vaulting.' });
    }

    const evidence = await prisma.evidenceItem.create({
      data: {
        incidentId,
        type: type || 'photo',
        title: title || 'Emergency Evidence',
        sha256Hash,
        lat: Number(lat || 17.385),
        lng: Number(lng || 78.4867),
        dataUrl,
        previewUrl,
        durationSeconds,
      },
    });

    await orchestrator.addTimelineEvent(
      incidentId,
      '🔒 Evidence Cryptographically Hashed',
      `Vaulted ${type || 'photo'} evidence. SHA-256: ${sha256Hash.slice(0, 16)}...`,
      'evidence',
      'Lock'
    );

    res.json({ success: true, evidence });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/incidents/:id/resolve - Complete Emergency (I'M SAFE)
app.post('/api/incidents/:id/resolve', async (req, res) => {
  try {
    const { reportSummary } = req.body;
    const resolved = await orchestrator.resolveEmergency(req.params.id, reportSummary);
    res.json({ success: true, incident: resolved, status: 'RESOLVED_SAFE' });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ----------------------------------------------------
// 4. SafeAI / Gemini Safety Assessment & Incident Summary
// ----------------------------------------------------
app.post('/api/ai/assess', async (req, res) => {
  try {
    const { prompt, location } = req.body;
    const ai = getGemini();

    if (!ai) {
      return res.json({
        assessment: 'SafeAI Assistant active. Emergency triage automated fallback engaged.',
        urgency: 'medium',
        suggestedActions: [
          'Stay in well-lit public area',
          'Share live GPS with trusted contacts',
          'Keep power bank ready',
        ],
      });
    }

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: `You are SafeAI Guardian Assistant. Assess the user's safety statement: "${prompt}". Location context: Lat ${location?.lat}, Lng ${location?.lng}. Provide structured JSON: {"urgency": "low|medium|high", "summary": "string", "suggestedActions": ["string"]}`,
    });

    res.json({ success: true, responseText: response.text });
  } catch (err: any) {
    res.json({
      assessment: 'SafeAI Assessment ready.',
      urgency: 'medium',
      suggestedActions: ['Keep continuous live GPS sharing enabled'],
    });
  }
});

app.post('/api/ai/chat', async (req, res) => {
  try {
    const { message = '', language = 'en', location, contextState, history = [] } = req.body;
    const ai = getGemini();

    // Query real safe places from DB for location queries
    let dbPlaces: any[] = [];
    try {
      dbPlaces = await prisma.safePlace.findMany();
    } catch {
      // Ignore if DB offline
    }

    const detectedLang = detectMessageLanguage(message, language);

    // Call local safety engine to get classified intent and fallback response
    const initialContext: ChatContextState = contextState || {
      language: detectedLang,
      activeIntents: [],
      turnCount: 1,
      incidentActive: false,
    };

    const localResult = generateLocalAIResponse(
      message,
      detectedLang,
      location || null,
      false,
      initialContext,
      dbPlaces as SafePlace[]
    );

    let replyText = localResult.response;
    let finalQueryType = localResult.queryType;
    let finalUrgency = localResult.urgency;
    let finalActions = localResult.suggestedActions;
    let mode: 'GEMINI' | 'FALLBACK' = 'FALLBACK';

    // Try Gemini API if key exists (with 10s timeout)
    if (ai) {
      try {
        const policeList = dbPlaces
          .filter((p) => p.type === 'police')
          .map((p) => `${p.name} (${p.address}, Phone: ${p.phone})`)
          .join('; ');

        const safeList = dbPlaces
          .map((p) => `${p.name} (${p.type}, ${p.address})`)
          .join('; ');

        const prompt = `You are SafeAI Guardian Assistant, an empathetic, highly intelligent 24/7 personal safety AI.

USER MESSAGE: "${message}"
DETECTED LANGUAGE: ${detectedLang} (Respond in ${detectedLang === 'te' ? 'Telugu (తెలుగు)' : detectedLang === 'hi' ? 'Hindi (हिंदी)' : 'English'})
USER GPS LOCATION CONTEXT: ${location ? `Active GPS (Lat: ${location.lat}, Lng: ${location.lng}, Address: ${location.address || 'User current position'})` : 'GPS Inactive'}
REAL NEARBY POLICE STATIONS IN DATABASE: ${policeList || 'Central Police Station (Women Helpdesk, 112)'}
REAL VERIFIED SAFE PLACES IN DATABASE: ${safeList || 'Apollo 24/7 Pharmacy, Metro Station Safe Hub'}
RECENT CONVERSATION HISTORY: ${JSON.stringify(history.slice(-6))}

INSTRUCTIONS:
1. Generate a natural, helpful, contextually accurate response based on the actual USER MESSAGE.
2. If the user asks "what can you do?", explain SafeAI's actual safety features.
3. If the user asks "what is GPS?", explain GPS simply.
4. If the user asks for police stations or safe places, ONLY use the REAL database places provided above. DO NOT invent non-existent police station names.
5. If the user expresses fear, threat, or being followed, provide immediate calm safety guidance. If GPS is active, do NOT ask "where are you?".
6. If the user asks non-safety questions (e.g. "I am hungry"), reply politely without triggering emergency alarms.
7. Return a structured JSON object with key fields:
{
  "reply": "string (the natural response to the user)",
  "language": "${detectedLang}",
  "queryType": "GREETING" | "CAPABILITIES" | "EXPLAIN_GPS" | "POLICE_QUERY" | "HOSPITAL_QUERY" | "SAFE_PLACE_QUERY" | "FOLLOWING" | "THREAT" | "FEAR_OR_DISTRESS" | "LOST" | "EMERGENCY" | "SAFE_NOW" | "CHITCHAT_FOOD" | "GRATITUDE" | "GENERAL_CONVERSATION",
  "urgency": "LOW" | "MEDIUM" | "HIGH",
  "suggestedActions": ["SHOW_ON_MAP" | "SHOW_NEAREST_POLICE" | "SHOW_NEAREST_HOSPITAL" | "SHOW_SAFE_PLACES" | "SHOW_GUARDIANS" | "TRIGGER_SOS"]
}`;

        const geminiCall = ai.models.generateContent({
          model: 'gemini-2.5-flash',
          contents: prompt,
        });

        const timeoutCall = new Promise<any>((_, reject) =>
          setTimeout(() => reject(new Error('Gemini API timeout')), 10000)
        );

        const geminiRes = await Promise.race([geminiCall, timeoutCall]);

        if (geminiRes && geminiRes.text && geminiRes.text.trim()) {
          const rawText = geminiRes.text.trim();
          try {
            const cleanJson = rawText.replace(/```json/g, '').replace(/```/g, '').trim();
            const parsed = JSON.parse(cleanJson);
            if (parsed.reply) {
              replyText = parsed.reply;
              if (parsed.queryType) finalQueryType = parsed.queryType;
              if (parsed.urgency) finalUrgency = parsed.urgency;
              if (Array.isArray(parsed.suggestedActions)) finalActions = parsed.suggestedActions;
              mode = 'GEMINI';
            }
          } catch {
            replyText = rawText;
            mode = 'GEMINI';
          }
        }
      } catch (geminiErr) {
        console.warn('[SafeAI Server] Gemini API error or timeout, using local safety engine:', geminiErr);
      }
    }

    let triggeredIncident = null;
    let smsDispatch = null;

    if ((finalQueryType === 'EMERGENCY' || finalActions.includes('TRIGGER_SOS')) && location) {
      try {
        triggeredIncident = await orchestrator.createEmergency({
          userId: (req as any).user?.id || 'user-primary-1',
          statement: message,
          location: {
            lat: location.lat,
            lng: location.lng,
            address: location.address || `Active GPS (${location.lat.toFixed(4)}, ${location.lng.toFixed(4)})`,
          },
          safetyCategory: 'Voice / AI Triggered Emergency',
        });
      } catch (incErr) {
        console.error('[SafeAI AI Chat] Emergency creation error:', incErr);
      }
    }

    res.json({
      success: true,
      reply: replyText,
      language: detectedLang,
      queryType: finalQueryType,
      urgency: finalUrgency,
      suggestSafetyMode: finalUrgency === 'HIGH',
      suggestedActions: finalActions,
      mode,
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
      incident: triggeredIncident,
      contextState: {
        ...localResult.contextState,
        lastIntent: finalQueryType,
      },
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/ai/incident-summary', async (req, res) => {
  try {
    const { incidentId } = req.body;
    const incident = await prisma.emergencyIncident.findUnique({
      where: { id: incidentId },
      include: { timeline: true, assignedGuardian: true, user: true },
    });

    if (!incident) return res.status(404).json({ error: 'Incident not found' });

    const ai = getGemini();
    let summaryText = `The user activated safety mode with statement: "${incident.userStatement}". Guardian ${incident.assignedGuardian?.name || 'community team'} was notified. Incident resolved safely.`;

    if (ai) {
      try {
        const response = await ai.models.generateContent({
          model: 'gemini-2.5-flash',
          contents: `Generate a concise 2-sentence neutral emergency incident summary. User statement: "${incident.userStatement}". Assigned responder: ${incident.assignedGuardian?.name || 'None'}. Timeline steps count: ${incident.timeline.length}. Do not make legal conclusions or claim guilt.`,
        });
        if (response.text) summaryText = response.text;
      } catch {
        // Fallback summary
      }
    }

    res.json({ success: true, summary: summaryText });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ----------------------------------------------------
// 5. Trusted Contacts & Notifications APIs
// ----------------------------------------------------
app.get('/api/trusted-contacts', authenticateToken, async (req: AuthenticatedRequest, res) => {
  try {
    const userId = req.user?.id || 'user-primary-1';
    const contacts = await prisma.trustedContact.findMany({ where: { userId } });
    res.json({ success: true, contacts });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/trusted-contacts', authenticateToken, async (req: AuthenticatedRequest, res) => {
  try {
    const userId = req.user?.id || 'user-primary-1';
    const { name, relation, phone } = req.body;

    const newContact = await prisma.trustedContact.create({
      data: {
        userId,
        name,
        relation,
        phone,
      },
    });

    res.json({ success: true, contact: newContact });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/notifications', authenticateToken, async (req: AuthenticatedRequest, res) => {
  try {
    const notifications = await prisma.safetyNotification.findMany({
      orderBy: { timestamp: 'desc' },
      take: 20,
    });
    res.json({ success: true, notifications });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/guardians', async (req, res) => {
  try {
    const guardians = await prisma.guardian.findMany({
      where: { blocked: false },
      include: { reviews: true },
    });
    const normalized = guardians.map((g) => ({
      ...g,
      reviews: Array.isArray((g as any).reviews) ? (g as any).reviews : [],
    }));
    res.json({ success: true, guardians: normalized });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/safe-places', async (req, res) => {
  try {
    const safePlaces = await prisma.safePlace.findMany();
    res.json({ success: true, safePlaces });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ----------------------------------------------------
// Trusted Contacts & SMS APIs
// ----------------------------------------------------
app.get('/api/trusted-contacts', async (req, res) => {
  try {
    const userId = (req as any).user?.id || 'user-primary-1';
    let contacts = await prisma.trustedContact.findMany({
      where: { userId },
      orderBy: { isPriority: 'desc' },
    });

    if (contacts.length === 0) {
      const defaultUser = await prisma.user.findFirst({ where: { id: userId } });
      const activeUserId = defaultUser ? defaultUser.id : 'user-primary-1';

      await SMSService.getPrimaryTrustedContact(activeUserId);
      contacts = await prisma.trustedContact.findMany({
        where: { userId: activeUserId },
        orderBy: { isPriority: 'desc' },
      });
    }

    res.json({ success: true, contacts });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/trusted-contacts', async (req, res) => {
  try {
    const userId = (req as any).user?.id || 'user-primary-1';
    const { name, phone, relation, isPriority } = req.body;

    const contact = await prisma.trustedContact.create({
      data: {
        userId,
        name: name || 'Sangamesh',
        phone: phone || '+919515947166',
        relation: relation || 'Primary Trusted Contact',
        isPriority: isPriority ?? true,
      },
    });

    res.json({ success: true, contact });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/test/send-emergency-sms', async (req, res) => {
  try {
    const { lat = 17.385, lng = 78.4867, emergencyType = 'Manual Test Alert', to } = req.body;
    const result = await SMSService.sendEmergencySMS({
      to,
      incidentId: `test-inc-${Date.now()}`,
      userId: 'user-primary-1',
      emergencyType,
      lat: Number(lat),
      lng: Number(lng),
    });
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/api/sms/test', async (req, res) => {
  try {
    const { lat = 17.385, lng = 78.4867, emergencyType = 'Manual Test Alert', to } = req.body;
    const result = await SMSService.sendEmergencySMS({
      to,
      incidentId: `test-inc-${Date.now()}`,
      userId: 'user-primary-1',
      emergencyType,
      lat: Number(lat),
      lng: Number(lng),
    });
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ----------------------------------------------------
// 6. Idempotent Offline Synchronization Engine
// ----------------------------------------------------
app.post('/api/sync-offline', async (req, res) => {
  try {
    const { queue } = req.body;
    if (!Array.isArray(queue) || queue.length === 0) {
      return res.json({ success: true, syncedCount: 0 });
    }

    let syncedCount = 0;
    for (const item of queue) {
      try {
        if ((item.type === 'emergency' || item.type === 'incident') && item.lat && item.lng) {
          await orchestrator.createEmergency({
            userId: item.userId || 'user-primary-1',
            statement: item.userStatement || 'Queued Offline Emergency Alert',
            location: {
              lat: Number(item.lat),
              lng: Number(item.lng),
              accuracy: Number(item.accuracy || 10),
              address: item.address || 'Synced Offline GPS Location',
            },
            mode: currentAppMode,
            safetyCategory: item.safetyCategory || 'General safety concern',
          });
          syncedCount++;
        } else if (item.type === 'location' && item.lat && item.lng) {
          await prisma.gpsLocation.create({
            data: {
              lat: Number(item.lat),
              lng: Number(item.lng),
              accuracy: item.accuracy || 10,
              address: item.address || 'Offline GPS Stream',
              isSimulated: false,
              mode: currentAppMode,
            },
          });
          syncedCount++;
        } else if (item.type === 'evidence' && item.sha256Hash && item.incidentId) {
          const exists = await prisma.evidenceItem.findFirst({ where: { sha256Hash: item.sha256Hash } });
          if (!exists) {
            await prisma.evidenceItem.create({
              data: {
                incidentId: item.incidentId,
                type: item.evidenceType || 'photo',
                title: item.title || 'Offline Evidence',
                sha256Hash: item.sha256Hash,
                lat: Number(item.lat || 17.385),
                lng: Number(item.lng || 78.4867),
                dataUrl: item.dataUrl,
              },
            });
            syncedCount++;
          }
        }
      } catch (itemErr) {
        console.warn('Skipped offline item during sync:', itemErr);
      }
    }

    res.json({ success: true, syncedCount, mode: currentAppMode });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ----------------------------------------------------
// Vite SPA / Static Asset Middleware
// ----------------------------------------------------
async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`⚡ SafeAI Guardian Emergency Orchestrator running on http://0.0.0.0:${PORT} (Mode: ${currentAppMode})`);
  });
}

startServer();
