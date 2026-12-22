import type { useSession } from '@clerk/react';

export type ClerkSession = NonNullable<ReturnType<typeof useSession>['session']>;
type IdentityProof = Parameters<ClerkSession['attemptFirstFactorVerification']>[0];

export async function sendIdentityCode(session: ClerkSession, emailAddressId: string): Promise<void> {
  await session.startVerification({ level: 'first_factor' });
  await session.prepareFirstFactorVerification({ strategy: 'email_code', emailAddressId });
}

async function proveIdentity(session: ClerkSession, proof: IdentityProof): Promise<void> {
  const { status } = await session.attemptFirstFactorVerification(proof);
  if (status !== 'complete') throw new Error(`Identity check ended with status ${status}`);
}

export function confirmIdentityWithCode(session: ClerkSession, code: string): Promise<void> {
  return proveIdentity(session, { strategy: 'email_code', code });
}

export async function confirmIdentityWithPassword(session: ClerkSession, password: string): Promise<void> {
  await session.startVerification({ level: 'first_factor' });
  await proveIdentity(session, { strategy: 'password', password });
}
