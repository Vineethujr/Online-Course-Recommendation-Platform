export interface UserProfile {
  id: string;
  email: string;
  name: string | null;
  role: 'STUDENT' | 'INSTRUCTOR' | 'ADMIN';
}

export interface CourseItem {
  id: string;
  title: string;
  subtitle?: string | null;
  desc: string;
  level: 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED';
  skills: string[];
  tags: string[];
  thumbUrl?: string | null;
  avgRating?: number;
  ratingCount?: number;
  lessons?: any[];
  quizzes?: any[];
  ratings?: any[];
  author?: { id: string; name: string | null; email?: string } | null;
}

const TOKEN_KEY = 'lms_jwt_token';
const USER_KEY = 'lms_user_profile';

export function getStoredToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem(TOKEN_KEY);
}

export function getStoredUser(): UserProfile | null {
  if (typeof window === 'undefined') return null;
  const raw = localStorage.getItem(USER_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function setAuthSession(token: string, user: UserProfile) {
  if (typeof window === 'undefined') return;
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function clearAuthSession() {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}

export async function apiFetch<T = any>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers = new Headers(init.headers || {});
  if (!headers.has('Content-Type') && init.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const res = await fetch(`/api${path.startsWith('/') ? path : `/${path}`}`, {
    ...init,
    headers,
    credentials: 'include',
  });

  if (!res.ok) {
    let msg = `API error ${res.status}`;
    try {
      const err = await res.json();
      msg = err.message || msg;
    } catch {
      // ignore
    }
    throw new Error(Array.isArray(msg) ? msg.join(', ') : msg);
  }

  return res.json();
}

export async function trackInteraction(courseId: string, event: string, meta?: any) {
  if (!getStoredToken()) return;
  try {
    await apiFetch('/interactions', {
      method: 'POST',
      body: JSON.stringify({ courseId, event, meta }),
    });
  } catch {
    // non-fatal telemetry
  }
}
