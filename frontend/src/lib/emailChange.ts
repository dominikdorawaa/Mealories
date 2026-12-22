import type { useUser } from '@clerk/react';
import type { AuthUser } from './apiClient';

export type ClerkUser = NonNullable<ReturnType<typeof useUser>['user']>;
export type ClerkEmail = ClerkUser['emailAddresses'][number];
export type RunVerified = <T>(action: () => Promise<T>) => Promise<T>;

export type EmailChange =
  | { outcome: 'changed' | 'takenInApp' | 'notRefreshed' }
  | { outcome: 'oldEmailKept'; oldEmail: string };

export function isSameEmail(first: string | undefined, second: string | undefined): boolean {
  return first?.toLowerCase() === second?.toLowerCase();
}

export function isConfirmed(address: ClerkEmail): boolean {
  return address.verification.status === 'verified';
}

export async function findOrAddEmail(user: ClerkUser, email: string, run: RunVerified): Promise<ClerkEmail> {
  const known = user.emailAddresses.find(address => isSameEmail(address.emailAddress, email));
  return known ?? run(() => user.createEmailAddress({ email }));
}

async function removeEmail(address: ClerkEmail, run: RunVerified): Promise<boolean> {
  if (address.linkedTo.length > 0) return false;
  return run(() => address.destroy()).then(() => true, () => false);
}

export async function makeEmailPrimary(
  user: ClerkUser,
  address: ClerkEmail,
  run: RunVerified,
  refreshUser: () => Promise<AuthUser>
): Promise<EmailChange> {
  const previous = user.primaryEmailAddress;
  await run(() => user.update({ primaryEmailAddressId: address.id }));
  const refreshed = await refreshUser().catch(() => null);
  if (refreshed && previous && !isSameEmail(refreshed.email, address.emailAddress)) {
    await run(() => user.update({ primaryEmailAddressId: previous.id }));
    await removeEmail(address, run);
    return { outcome: 'takenInApp' };
  }
  if (previous && !(await removeEmail(previous, run))) return { outcome: 'oldEmailKept', oldEmail: previous.emailAddress };
  return { outcome: refreshed ? 'changed' : 'notRefreshed' };
}
