import { Types } from 'mongoose';
import { Notification } from '../models/Notification';
import { env } from '../config/env';

interface DispatchNotificationInput {
  userId: Types.ObjectId | string;
  applicationId?: Types.ObjectId | string;
  channel: 'EMAIL' | 'SMS';
  eventType: 'OTP' | 'APPLICATION_SUBMITTED' | 'ACTION_REQUIRED' | 'STATUS_CHANGED' | 'RESUBMISSION_RECEIVED';
  recipient: string;
  subject: string;
  bodyPreview: string;
}

/**
 * Pluggable notification dispatcher.
 * Logs delivery in dev mode and persists customer notification history in MongoDB.
 */
export async function dispatchNotification(input: DispatchNotificationInput): Promise<void> {
  if (env.isDev) {
    console.log(
      `[notify:${input.channel}] to=${input.recipient} event=${input.eventType} subject="${input.subject}"`
    );
  }

  await Notification.create({
    userId: input.userId,
    applicationId: input.applicationId,
    channel: input.channel,
    eventType: input.eventType,
    recipient: input.recipient,
    subject: input.subject,
    bodyPreview: input.bodyPreview.slice(0, 500),
    status: env.isDev ? 'LOGGED_DEV' : 'SENT',
    sentAt: new Date(),
  });
}
