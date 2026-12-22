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

export function useUser() {
  return { isLoaded: true, isSignedIn: true, user: { firstName: 'Test', primaryEmailAddress: { emailAddress: 'test@example.com' } } };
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
