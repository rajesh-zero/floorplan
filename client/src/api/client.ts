import type {
  ApiTokenItem,
  DesignMode,
  FloorPlanData,
  FloorPlanRecord,
  FloorPlanSummary,
  MeasurementUnit,
  UserAccount,
} from '../types/floor';

class ApiError extends Error {
  status: number;
  code: string;
  constructor(status: number, message: string, code = 'ERROR') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(path, {
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(init.headers || {}),
    },
    ...init,
  });

  if (!res.ok) {
    let body: { error?: string; code?: string } = {};
    try {
      body = await res.json();
    } catch {
      // Ignore parse errors
    }
    throw new ApiError(res.status, body.error || `Request failed (${res.status})`, body.code || 'ERROR');
  }

  return res.json() as Promise<T>;
}

export const api = {
  getAuthConfig: () => request<{ allowRegistration: boolean }>('/api/auth/config'),
  getMe: () => request<{ user: UserAccount; authType: string }>('/api/auth/me'),
  login: (email: string, password: string) =>
    request<{ user: UserAccount }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),
  register: (name: string, email: string, password: string) =>
    request<{ user: UserAccount }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ name, email, password }),
    }),
  logout: () => request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),
  changePassword: (currentPassword: string, newPassword: string) =>
    request<{ ok: boolean }>('/api/auth/password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword }),
    }),
  listTokens: () => request<{ tokens: ApiTokenItem[] }>('/api/auth/tokens'),
  createToken: (name: string) =>
    request<{ token: string; record: ApiTokenItem }>('/api/auth/tokens', {
      method: 'POST',
      body: JSON.stringify({ name }),
    }),
  revokeToken: (id: number) => request<{ ok: boolean }>(`/api/auth/tokens/${id}`, { method: 'DELETE' }),

  listPlans: () => request<{ plans: FloorPlanSummary[] }>('/api/plans'),
  getPlan: (id: number) => request<{ plan: FloorPlanRecord }>(`/api/plans/${id}`),
  createPlan: (payload: {
    title: string;
    designMode: DesignMode;
    unit: MeasurementUnit;
    plotWidth: number | null;
    plotDepth: number | null;
    builtArea: number;
    estimatedCost?: number | null;
    planData: FloorPlanData;
  }) =>
    request<{ plan: FloorPlanRecord }>('/api/plans', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updatePlan: (
    id: number,
    payload: {
      title: string;
      designMode: DesignMode;
      unit: MeasurementUnit;
      plotWidth: number | null;
      plotDepth: number | null;
      builtArea: number;
      estimatedCost?: number | null;
      planData: FloorPlanData;
    }
  ) =>
    request<{ plan: FloorPlanRecord }>(`/api/plans/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  duplicatePlan: (id: number) =>
    request<{ plan: FloorPlanRecord }>(`/api/plans/${id}/duplicate`, { method: 'POST' }),
  deletePlan: (id: number) => request<{ ok: boolean }>(`/api/plans/${id}`, { method: 'DELETE' }),
};
