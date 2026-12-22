import type { ReactNode } from 'react';

export function ClerkProvider({ children }: { children: ReactNode }) {
  return <>{children}</>;
}

export function useAuth() {
  return {
    isLoaded: true,
    isSignedIn: true,
    userId: 'user_e2e',
    getToken: async () => 'e2e-token',
    signOut: async () => undefined,
  };
}

function emailAddress(address: string) {
  const resource = {
    id: address,
    emailAddress: address,
    verification: { status: 'unverified' },
    linkedTo: [],
    prepareVerification: async () => resource,
    attemptVerification: async () => {
      throw { errors: [{ code: 'form_code_incorrect' }] };
    },
    destroy: async () => undefined,
  };
  return resource;
}

const user = {
  firstName: 'Test',
  passwordEnabled: true,
  primaryEmailAddress: emailAddress('test@example.com'),
  emailAddresses: [],
  createEmailAddress: async ({ email }: { email: string }) => emailAddress(email),
  updatePassword: async () => {
    throw { errors: [{ code: 'form_password_incorrect' }] };
  },
};

export function useUser() {
  return { isLoaded: true, isSignedIn: true, user };
}

const session = {
  startVerification: async () => ({ status: 'needs_first_factor' }),
  prepareFirstFactorVerification: async () => ({ status: 'needs_first_factor' }),
  attemptFirstFactorVerification: async ({ code }: { code?: string }) => {
    if (code !== '654321') throw { errors: [{ code: 'form_password_incorrect' }] };
    return { status: 'complete' };
  },
};

export function useSession() {
  return { isLoaded: true, isSignedIn: true, session };
}

export function useReverification(fetcher: (...args: unknown[]) => Promise<unknown>, options?: { passReverificationResult?: boolean }) {
  return (...args: unknown[]) => (options?.passReverificationResult ? fetcher(undefined, ...args) : fetcher(...args));
}

export function useClerk() {
  return { client: null };
}

export function useSignIn() {
  return { isLoaded: true, signIn: null, setActive: async () => undefined };
}

export function useSignUp() {
  return { isLoaded: true, signUp: null, setActive: async () => undefined };
}

export function AuthenticateWithRedirectCallback() {
  return null;
}
