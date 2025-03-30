import nodemailer, { type Transporter } from 'nodemailer';
import { config } from '../config/env';
import { logger } from '../config/logger';
import { notificationRepo, userRepo } from '../db/store';
import type { NotificationCategory, NotificationDTO } from '../../shared/types';

export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

export interface EmailTransportProvider {
  readonly name: string;
  send(message: EmailMessage): Promise<{ messageId: string; accepted: boolean }>;
}

export interface SmsMessage {
  to: string;
  body: string;
}

export interface SmsTransportProvider {
  readonly name: string;
  send(message: SmsMessage): Promise<{ accepted: boolean }>;
}

export interface OutboxRecord {
  channel: 'email' | 'sms';
  to: string;
  subject?: string;
  body: string;
  provider: string;
  sentAt: string;
}

// Ring buffer for dev/test inspection (last 100 outbound notifications)
const memoryOutbox: OutboxRecord[] = [];

export function getNotificationOutbox(): OutboxRecord[] {
  return [...memoryOutbox];
}

export function clearNotificationOutbox(): void {
  memoryOutbox.length = 0;
}

function pushOutbox(record: OutboxRecord): void {
  memoryOutbox.unshift(record);
  if (memoryOutbox.length > 100) {
    memoryOutbox.pop();
  }
}

class NodemailerSmtpProvider implements EmailTransportProvider {
  readonly name = 'nodemailer-smtp';
  private transporter: Transporter;

  constructor() {
    this.transporter = nodemailer.createTransport({
      host: config.email.smtpHost,
      port: config.email.smtpPort,
      secure: config.email.smtpSecure,
      auth:
        config.email.smtpUser && config.email.smtpPass
          ? { user: config.email.smtpUser, pass: config.email.smtpPass }
          : undefined,
    });
  }

  async send(message: EmailMessage): Promise<{ messageId: string; accepted: boolean }> {
    const info = await this.transporter.sendMail({
      from: config.email.from,
      to: message.to,
      subject: message.subject,
      text: message.text,
      html: message.html,
    });
    return { messageId: info.messageId, accepted: true };
  }
}

class ConsoleEmailProvider implements EmailTransportProvider {
  readonly name = 'console-outbox';

  async send(message: EmailMessage): Promise<{ messageId: string; accepted: boolean }> {
    const messageId = `dev-mail-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    pushOutbox({
      channel: 'email',
      to: message.to,
      subject: message.subject,
      body: message.text,
      provider: this.name,
      sentAt: new Date().toISOString(),
    });
    logger.info('Notification email dispatched (console provider)', {
      to: message.to,
      subject: message.subject,
      messageId,
    });
    return { messageId, accepted: true };
  }
}

class ConsoleSmsProvider implements SmsTransportProvider {
  readonly name = 'console-sms';

  async send(message: SmsMessage): Promise<{ accepted: boolean }> {
    pushOutbox({
      channel: 'sms',
      to: message.to,
      body: message.body,
      provider: this.name,
      sentAt: new Date().toISOString(),
    });
    logger.info('Notification SMS dispatched (console provider)', {
      to: message.to,
    });
    return { accepted: true };
  }
}

let activeEmailProvider: EmailTransportProvider =
  config.email.provider === 'smtp' && config.email.smtpHost
    ? new NodemailerSmtpProvider()
    : new ConsoleEmailProvider();

let activeSmsProvider: SmsTransportProvider = new ConsoleSmsProvider();

/** Allows swapping the email transport at runtime (e.g. SendGrid/SES/Resend/test spy). */
export function setEmailProvider(provider: EmailTransportProvider): void {
  activeEmailProvider = provider;
}

export function setSmsProvider(provider: SmsTransportProvider): void {
  activeSmsProvider = provider;
}

export function getActiveEmailProviderName(): string {
  return activeEmailProvider.name;
}

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export interface NotifyUserParams {
  userId: string;
  category: NotificationCategory;
  title: string;
  message: string;
  link?: string;
  sendEmail?: boolean;
  sendSms?: boolean;
  forceEmail?: boolean;
}

/**
 * Persists an in-app notification and dispatches an email (and optional SMS)
 * via the configured provider abstraction, respecting user notification preferences.
 * Never throws into the calling request flow so a transient SMTP failure does not break bookings/payments.
 */
export async function notifyUser(params: NotifyUserParams): Promise<NotificationDTO | null> {
  try {
    const recipient = await userRepo.findById(params.userId);
    if (!recipient) return null;

    const prefs = recipient.notifications;
    const prefAllowed =
      params.forceEmail ||
      (params.category === 'booking' && prefs.bookingUpdates) ||
      (params.category === 'payment' && prefs.bookingUpdates) ||
      (params.category === 'message' && prefs.messages) ||
      (params.category === 'dispute' && prefs.securityAlerts) ||
      (params.category === 'verification' && prefs.securityAlerts) ||
      (params.category === 'account' && prefs.securityAlerts);

    let emailSent = false;
    if (params.sendEmail !== false && prefAllowed && recipient.email) {
      try {
        const actionUrl = params.link ? `${config.appUrl.replace(/\/$/, '')}${params.link}` : config.appUrl;
        const safeTitle = escapeHtml(params.title);
        const safeMessage = escapeHtml(params.message);
        const res = await activeEmailProvider.send({
          to: recipient.email,
          subject: `[MyRental] ${params.title}`,
          text: `${params.title}\n\n${params.message}\n\nView details: ${actionUrl}\n\n— MyRental Marketplace Pakistan`,
          html: `
            <div style="font-family:system-ui,-apple-system,sans-serif;max-width:560px;margin:0 auto;padding:24px;border:1px solid #e7e5e4;border-radius:12px;">
              <p style="font-size:12px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#FF385C;margin:0 0 8px;">MyRental Marketplace</p>
              <h2 style="font-size:18px;color:#111827;margin:0 0 12px;">${safeTitle}</h2>
              <p style="font-size:14px;line-height:1.6;color:#44403c;margin:0 0 20px;">${safeMessage}</p>
              <a href="${escapeHtml(actionUrl)}" style="display:inline-block;background:#FF385C;color:#ffffff;text-decoration:none;font-size:13px;font-weight:600;padding:10px 18px;border-radius:8px;">Open in MyRental</a>
            </div>
          `,
        });
        emailSent = res.accepted;
      } catch (mailErr) {
        logger.error('Failed to send email notification; continuing with in-app fallback', {
          userId: params.userId,
          category: params.category,
          provider: activeEmailProvider.name,
          error: mailErr instanceof Error ? mailErr.message : String(mailErr),
        });
      }
    }

    if (params.sendSms && prefAllowed && recipient.phone) {
      await activeSmsProvider
        .send({
          to: recipient.phone,
          body: `MyRental: ${params.title} — ${params.message}`.slice(0, 160),
        })
        .catch((smsErr) => {
          logger.warn('SMS notification dispatch failed', {
            userId: params.userId,
            error: smsErr instanceof Error ? smsErr.message : String(smsErr),
          });
        });
    }

    return await notificationRepo.create({
      userId: params.userId,
      category: params.category,
      title: params.title,
      message: params.message,
      link: params.link,
      read: false,
      emailSent,
    });
  } catch (err) {
    logger.error('Notification pipeline error', {
      userId: params.userId,
      category: params.category,
      error: err instanceof Error ? err.message : String(err),
    });
    return null;
  }
}

export async function dispatchSupportEmail(params: {
  ticketId: string;
  name: string;
  email: string;
  topic: string;
  message: string;
}): Promise<void> {
  try {
    await activeEmailProvider.send({
      to: 'support@myrental.pk',
      subject: `[Support ${params.ticketId}] ${params.topic} — ${params.name}`,
      text: `Ticket: ${params.ticketId}\nFrom: ${params.name} <${params.email}>\nTopic: ${params.topic}\n\n${params.message}`,
    });
    await activeEmailProvider.send({
      to: params.email,
      subject: `[MyRental Support] We received your request (${params.ticketId})`,
      text: `Assalam-o-Alaikum ${params.name},\n\nWe received your support message regarding "${params.topic}" (Reference: ${params.ticketId}). Our Trust & Support team responds within 12 hours.\n\n— MyRental Marketplace Pakistan`,
    });
  } catch (err) {
    logger.warn('Failed to dispatch support ticket email', {
      ticketId: params.ticketId,
      error: err instanceof Error ? err.message : String(err),
    });
  }
}
