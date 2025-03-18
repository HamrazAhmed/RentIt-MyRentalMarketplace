import crypto from 'node:crypto';
import { config } from '../config/env';

export type WebhookProvider = 'jazzcash' | 'easypaisa' | 'card';

export function computeWebhookSignature(provider: WebhookProvider, rawPayload: string): string {
  const secret = config.webhookSecrets[provider];
  return crypto.createHmac('sha256', secret).update(rawPayload, 'utf8').digest('hex');
}

export function verifyWebhookSignature(
  provider: WebhookProvider,
  rawPayload: string,
  providedSignature: string | undefined
): boolean {
  if (!providedSignature || typeof providedSignature !== 'string') {
    return false;
  }
  const normalized = providedSignature.replace(/^sha256=/i, '').trim();
  if (!/^[a-f0-9]{64}$/i.test(normalized)) {
    return false;
  }

  const expected = computeWebhookSignature(provider, rawPayload);
  const expectedBuf = Buffer.from(expected, 'hex');
  const providedBuf = Buffer.from(normalized, 'hex');

  if (expectedBuf.length !== providedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(expectedBuf, providedBuf);
}
