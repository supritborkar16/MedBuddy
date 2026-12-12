import { gcm } from '@noble/ciphers/aes.js';
import { bytesToHex, bytesToUtf8, hexToBytes, utf8ToBytes } from '@noble/ciphers/utils.js';
import { pbkdf2Async } from '@noble/hashes/pbkdf2.js';
import { sha256 } from '@noble/hashes/sha2.js';

import { DataError } from '../db/sql.ts';

/** A backup file locked with the user's password: PBKDF2-SHA256 → AES-256-GCM. Without the password it is noise;
 * GCM also catches a wrong password or a damaged file. Random bytes come from the caller (expo-crypto in the app). */
export const ENCRYPTED_FORMAT = 'medbuddy-backup-encrypted';
const ITERATIONS = 100_000; // shortcut: ~1-3 s in Hermes; raise when a native KDF is available
export const MIN_PASSWORD = 8;

export type EncryptedBackup = {
  format: typeof ENCRYPTED_FORMAT; version: 1; kdf: 'PBKDF2-SHA256'; iterations: number; salt: string;
  cipher: 'AES-256-GCM'; nonce: string; data: string;
};

const keyFor = (password: string, salt: Uint8Array, iterations: number) =>
  pbkdf2Async(sha256, utf8ToBytes(password), salt, { c: iterations, dkLen: 32 });

export async function lock(json: string, password: string, random: (n: number) => Uint8Array): Promise<EncryptedBackup> {
  if (password.length < MIN_PASSWORD) throw new DataError(422, `Use a password of at least ${MIN_PASSWORD} characters`);
  const salt = random(16), nonce = random(12);
  const data = gcm(await keyFor(password, salt, ITERATIONS), nonce).encrypt(utf8ToBytes(json));
  return { format: ENCRYPTED_FORMAT, version: 1, kdf: 'PBKDF2-SHA256', iterations: ITERATIONS, salt: bytesToHex(salt),
    cipher: 'AES-256-GCM', nonce: bytesToHex(nonce), data: bytesToHex(data) };
}

export const isLocked = (body: unknown): body is EncryptedBackup => (body as EncryptedBackup)?.format === ENCRYPTED_FORMAT;

/** Back to the plain medbuddy-export object that restore() reads. */
export async function unlock(file: EncryptedBackup, password: string): Promise<unknown> {
  if (file.version !== 1 || file.cipher !== 'AES-256-GCM' || file.kdf !== 'PBKDF2-SHA256') {
    throw new DataError(422, 'This backup was made by a newer MedBuddy. Update the app first.');
  }
  try {
    const key = await keyFor(password, hexToBytes(file.salt), file.iterations);
    return JSON.parse(bytesToUtf8(gcm(key, hexToBytes(file.nonce)).decrypt(hexToBytes(file.data))));
  } catch {
    throw new DataError(422, 'Wrong password, or the backup file is damaged');
  }
}
