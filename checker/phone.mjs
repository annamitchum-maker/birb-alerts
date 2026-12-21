// Sends alerts to the phone whose setup code is saved in phone.json.
import { existsSync, readFileSync } from 'node:fs';
import webpush from 'web-push';

export function parseCode(text) {
  let code;
  try {
    code = JSON.parse(text);
  } catch {
    return null;
  }
  const ok = code?.subscription?.endpoint?.startsWith('https://') && code.subscription.keys?.p256dh
    && code.subscription.keys?.auth && code.publicKey && code.privateKey;
  return ok ? code : null;
}

export function makeSender(file) {
  if (!existsSync(file)) return null;
  const phone = parseCode(readFileSync(file, 'utf8'));
  if (!phone) throw new Error('The saved setup code is damaged. Run connect again.');
  return async (message) => {
    try {
      await webpush.sendNotification(phone.subscription, JSON.stringify(message), {
        vapidDetails: {
          subject: 'https://annamitchum-maker.github.io/birb-alerts/',
          publicKey: phone.publicKey,
          privateKey: phone.privateKey,
        },
        urgency: 'high',
        TTL: 24 * 60 * 60,
        timeout: 20000,
      });
    } catch (error) {
      if (error.statusCode === 404 || error.statusCode === 410) {
        const gone = new Error('The phone is no longer registered. Open Birbs on it, turn alerts on again, and run connect.');
        gone.gone = true;
        throw gone;
      }
      throw new Error(`The alert could not be sent (${error.statusCode || error.message}).`);
    }
  };
}
