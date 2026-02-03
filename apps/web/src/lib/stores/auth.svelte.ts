import { getCurrentUser, logout as apiLogout, type AuthUser } from '$lib/api/client';

// Simple reactive auth state using Svelte 5 runes pattern
let user = $state<AuthUser | null>(null);
let loading = $state(true);
let initialized = $state(false);

export function getAuthState() {
  return {
    get user() { return user; },
    get loading() { return loading; },
    get initialized() { return initialized; },
    get isAuthenticated() { return user !== null; },
  };
}

export async function initAuth(): Promise<AuthUser | null> {
  if (initialized) {
    return user;
  }

  loading = true;
  try {
    const result = await getCurrentUser();
    if (result.success && result.data) {
      user = result.data.user;
    } else {
      user = null;
    }
  } catch {
    user = null;
  } finally {
    loading = false;
    initialized = true;
  }

  return user;
}

export function setUser(newUser: AuthUser | null) {
  user = newUser;
  initialized = true;
  loading = false;
}

export async function logout(): Promise<boolean> {
  try {
    await apiLogout();
    user = null;
    return true;
  } catch {
    return false;
  }
}
