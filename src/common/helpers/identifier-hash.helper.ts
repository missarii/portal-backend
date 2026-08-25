import { createHmac } from 'crypto';

export function hashIdentifier(input: string): string {
  const pepper = process.env.IDENTIFIER_HASH_PEPPER;
  if (!pepper) {
    throw new Error('IDENTIFIER_HASH_PEPPER environment variable is not set');
  }
  return createHmac('sha256', pepper)
    .update(input.toLowerCase().trim())
    .digest('hex');
}
