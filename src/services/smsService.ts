import twilio from 'twilio';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

export interface SMSDispatchResult {
  success: boolean;
  provider: 'twilio' | 'unconfigured';
  messageSid?: string;
  status: 'queued' | 'sent' | 'delivered' | 'failed' | 'UNCONFIGURED';
  locationLink?: string;
  to?: string;
  body?: string;
  error?: string;
}

export class SMSService {
  /**
   * Fetch primary priority trusted contact from PostgreSQL database (Sangamesh: +919515947166)
   */
  public static async getPrimaryTrustedContact(userId: string = 'user-primary-1') {
    let contact = await prisma.trustedContact.findFirst({
      where: { userId, isPriority: true },
    });

    if (!contact) {
      contact = await prisma.trustedContact.findFirst({
        where: {
          OR: [
            { phone: { contains: '9515947166' } },
            { name: { contains: 'Sangamesh' } },
          ],
        },
      });
    }

    if (!contact) {
      contact = await prisma.trustedContact.create({
        data: {
          id: `tc-sangamesh-${Date.now()}`,
          userId,
          name: 'Sangamesh',
          relation: 'Primary Trusted Emergency Contact',
          phone: '+919515947166',
          isPriority: true,
          notifiedCount: 0,
          avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=120&auto=format&fit=crop&q=80',
        },
      });
      console.log(`[SafeAI SMS] Initialized Sangamesh (+919515947166) in PostgreSQL database.`);
    }

    return contact;
  }

  /**
   * Send REAL Twilio Emergency SMS to trusted contact
   */
  public static async sendEmergencySMS({
    to,
    incidentId,
    userId = 'user-primary-1',
    emergencyType = 'Panic SOS Alert',
    lat,
    lng,
    address,
  }: {
    to?: string;
    incidentId: string;
    userId?: string;
    emergencyType?: string;
    lat: number;
    lng: number;
    address?: string;
  }): Promise<SMSDispatchResult> {
    const contact = await this.getPrimaryTrustedContact(userId);
    const targetPhone = to || contact.phone;

    const formattedTime = new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });
    const hostIp = process.env.PUBLIC_HOST || '192.168.137.118';
    const port = process.env.PORT || '3000';
    const locationLink = `http://${hostIp}:${port}/?incidentId=${incidentId}&lat=${lat}&lng=${lng}`;

    const messageBody = `🚨 SAFEAI EMERGENCY\n\nSomeone needs help.\n\nEmergency type: ${emergencyType}\nTime: ${formattedTime}\n\n📍 View location:\n${locationLink}\n\nIncident ID:\n${incidentId}`;

    const accountSid = process.env.TWILIO_ACCOUNT_SID?.trim();
    const authToken = process.env.TWILIO_AUTH_TOKEN?.trim();
    const fromNumber = process.env.TWILIO_PHONE_NUMBER?.trim();

    // Verify if Twilio environment variables are configured
    if (!accountSid || !authToken || !fromNumber) {
      const errorMsg = 'Twilio SMS service is not configured. Missing TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, or TWILIO_PHONE_NUMBER in .env';
      console.warn(`[SafeAI SMS Error] ${errorMsg}`);

      const result: SMSDispatchResult = {
        success: false,
        error: errorMsg,
        provider: 'unconfigured',
        status: 'UNCONFIGURED',
        locationLink,
        to: targetPhone,
        body: messageBody,
      };

      await this.auditLogSMS(incidentId, contact, result);
      return result;
    }

    try {
      console.log(`[SafeAI SMS] Contacting Twilio REST API for ${targetPhone}...`);
      const client = twilio(accountSid, authToken);
      const response = await client.messages.create({
        to: targetPhone,
        from: fromNumber,
        body: messageBody,
      });

      console.log(`[SafeAI Twilio SMS Success] Message SID: ${response.sid}, Status: ${response.status}`);

      let status: 'queued' | 'sent' | 'delivered' | 'failed' = 'queued';
      if (response.status === 'delivered') status = 'delivered';
      else if (response.status === 'sent') status = 'sent';
      else if (response.status === 'failed' || response.status === 'undelivered') status = 'failed';

      const result: SMSDispatchResult = {
        success: true,
        provider: 'twilio',
        messageSid: response.sid,
        status,
        locationLink,
        to: targetPhone,
        body: messageBody,
      };

      await this.auditLogSMS(incidentId, contact, result);
      return result;
    } catch (err: any) {
      console.error('[SafeAI Twilio SMS Failed]', err);

      const result: SMSDispatchResult = {
        success: false,
        error: err.message || 'Twilio API call failed',
        provider: 'twilio',
        status: 'failed',
        locationLink,
        to: targetPhone,
        body: messageBody,
      };

      await this.auditLogSMS(incidentId, contact, result);
      return result;
    }
  }

  private static async auditLogSMS(incidentId: string, contact: any, result: SMSDispatchResult) {
    try {
      if (contact?.id) {
        await prisma.trustedContact.update({
          where: { id: contact.id },
          data: { notifiedCount: { increment: 1 } },
        });
      }

      const existingIncident = await prisma.emergencyIncident.findUnique({
        where: { id: incidentId },
      });

      if (existingIncident) {
        await prisma.incidentTimelineEvent.create({
          data: {
            incidentId,
            time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
            title: `📱 Twilio SMS (${result.status})`,
            description: `Provider: ${result.provider} | SID: ${result.messageSid || 'N/A'} | Status: ${result.status} | Recipient: ${contact.name} (${result.to}) ${result.error ? `| Error: ${result.error}` : ''}`,
            category: 'trusted_contact',
            iconName: 'MessageSquare',
          },
        });

        await prisma.safetyNotification.create({
          data: {
            title: `📱 Emergency Twilio SMS (${result.status})`,
            message: result.success
              ? `Real SMS dispatched to trusted contact ${contact.name} (${result.to}). Twilio SID: ${result.messageSid}`
              : `Twilio SMS dispatch notice: ${result.error}`,
            type: 'emergency',
            incidentId,
          },
        });
      }
    } catch (dbErr) {
      console.warn('[SafeAI SMS Audit] Database log notice:', dbErr);
    }
  }
}
