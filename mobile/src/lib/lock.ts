import * as LocalAuthentication from 'expo-local-authentication';

let busy = false;
const listeners = new Set<() => void>();
/** Called after every successful unlock (app lock screen or turning app lock on in Settings). */
export function onUnlock(fn: () => void) {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}
/** The PIN prompt is another Android screen, so the app looks "away" while it is up; the lock ignores that. */
export const authenticating = () => busy;

/** Settings → App lock: the phone's own fingerprint, face or PIN. Returns an error message, or null when unlocked. */
export async function authenticate(reason: string): Promise<string | null> {
  busy = true;
  try {
    if ((await LocalAuthentication.getEnrolledLevelAsync()) === LocalAuthentication.SecurityLevel.NONE) {
      return 'Set a screen lock (PIN, pattern or fingerprint) on your phone first.';
    }
    const r = await LocalAuthentication.authenticateAsync({ promptMessage: reason, cancelLabel: 'Cancel' });
    if (r.success) listeners.forEach((fn) => fn());
    return r.success ? null : 'Not unlocked.';
  } catch (e) {
    return (e as Error).message;
  } finally {
    setTimeout(() => { busy = false; }, 1000); // the app turns active again just after the prompt closes
  }
}
