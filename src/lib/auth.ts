export interface AuthStatus {
  configured: boolean;
  authenticated: boolean;
  username: string | null;
  expiresAt: string | null;
  lastActiveAt: string | null;
  activeSessionCount: number;
  sessionTtlHours: number;
}

const AUTH_HEADERS: Record<string, string> = {
  'Content-Type': 'application/json',
  'X-Requested-With': 'vastbound',
};

async function parseAuthResponse(res: Response): Promise<AuthStatus & { error?: string }> {
  let data: any = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  if (!res.ok) {
    throw new Error(data?.error || `Request failed (${res.status}).`);
  }
  return {
    configured: Boolean(data?.configured),
    authenticated: Boolean(data?.authenticated),
    username: typeof data?.username === 'string' ? data.username : null,
    expiresAt: typeof data?.expiresAt === 'string' ? data.expiresAt : null,
    lastActiveAt: typeof data?.lastActiveAt === 'string' ? data.lastActiveAt : null,
    activeSessionCount: typeof data?.activeSessionCount === 'number' ? data.activeSessionCount : 0,
    sessionTtlHours: typeof data?.sessionTtlHours === 'number' ? data.sessionTtlHours : 48,
  };
}

export async function fetchAuthStatus(): Promise<AuthStatus> {
  try {
    const res = await fetch('/api/auth/status', {
      credentials: 'include',
      headers: { 'X-Requested-With': 'vastbound' },
      cache: 'no-store',
    });
    if (!res.ok) {
      return {
        configured: false,
        authenticated: false,
        username: null,
        expiresAt: null,
        lastActiveAt: null,
        activeSessionCount: 0,
        sessionTtlHours: 48,
      };
    }
    return await parseAuthResponse(res);
  } catch {
    return {
      configured: false,
      authenticated: false,
      username: null,
      expiresAt: null,
      lastActiveAt: null,
      activeSessionCount: 0,
      sessionTtlHours: 48,
    };
  }
}

export async function setupAccount(username: string, password: string): Promise<AuthStatus> {
  const res = await fetch('/api/auth/setup', {
    method: 'POST',
    credentials: 'include',
    headers: AUTH_HEADERS,
    body: JSON.stringify({ username, password }),
  });
  return parseAuthResponse(res);
}

export async function loginAccount(username: string, password: string): Promise<AuthStatus> {
  const res = await fetch('/api/auth/login', {
    method: 'POST',
    credentials: 'include',
    headers: AUTH_HEADERS,
    body: JSON.stringify({ username, password }),
  });
  return parseAuthResponse(res);
}

export async function logoutAccount(): Promise<AuthStatus> {
  const res = await fetch('/api/auth/logout', {
    method: 'POST',
    credentials: 'include',
    headers: AUTH_HEADERS,
  });
  return parseAuthResponse(res);
}

export async function logoutAllSessions(): Promise<AuthStatus> {
  const res = await fetch('/api/auth/logout-all', {
    method: 'POST',
    credentials: 'include',
    headers: AUTH_HEADERS,
  });
  return parseAuthResponse(res);
}

export async function updateAccount(params: {
  currentPassword: string;
  newUsername?: string;
  newPassword?: string;
}): Promise<AuthStatus> {
  const res = await fetch('/api/auth/update', {
    method: 'POST',
    credentials: 'include',
    headers: AUTH_HEADERS,
    body: JSON.stringify(params),
  });
  return parseAuthResponse(res);
}

export async function disableAccount(currentPassword: string): Promise<AuthStatus> {
  const res = await fetch('/api/auth/disable', {
    method: 'POST',
    credentials: 'include',
    headers: AUTH_HEADERS,
    body: JSON.stringify({ currentPassword }),
  });
  return parseAuthResponse(res);
}
