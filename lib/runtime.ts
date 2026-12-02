import type { Settings } from './cricfy';
/** Server-only runtime configuration on Vercel/Node. Never use NEXT_PUBLIC_ for these values. */
export function settings():Settings{return process.env as unknown as Settings;}
