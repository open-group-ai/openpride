import { config } from '../config.ts';
import { pushConfigured } from '../lib/push.ts';
import { configured } from './identities.ts';
import { calendarClient } from './inboxCalendar.ts';
import { phoneEnabled } from './phone.ts';

// Evaluate on the API host. Worker snapshots cannot see API-only credentials.
// Returning only booleans and fixed labels avoids exposing provider details.
export function providerStatus() {
  const calendar = config.googleCalendar;
  return {
    identity: {
      OpenIdentity: !!configured('openidentity'), Apple: !!configured('apple'),
      Google: !!configured('google'), Meta: !!configured('meta'), Instagram: !!configured('instagram'),
      SMS: !!phoneEnabled('sms'), WhatsApp: !!phoneEnabled('whatsapp'),
    },
    sources: {
      Eventbrite: !!config.eventbrite.token.trim(), Ticketmaster: !!config.ticketmasterKey.trim(),
      'Google Calendar': !!(calendar.clientId && calendar.clientSecret && calendar.refreshToken),
      'Luma Plus': false, 'Meetup Pro': false,
    },
    outputs: {
      'Google Calendar': !!calendarClient(), 'Web Push': pushConfigured(),
      APNs: false, FCM: false,
    },
  };
}
