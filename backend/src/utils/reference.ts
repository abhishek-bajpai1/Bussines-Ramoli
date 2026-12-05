import crypto from 'crypto';

/**
 * Generates a customer-friendly unique application reference: BCO-YYYY-XXXXXX
 */
export function generateApplicationReference(): string {
  const year = new Date().getFullYear();
  const token = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `BCO-${year}-${token}`;
}
