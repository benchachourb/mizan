/** `code` is a key of the translations, for example "insufficient_stock". */
export class ApiError extends Error {
  constructor(public code: string, public status: number) { super(code); }
}

export async function api<T>(path: string, body?: unknown, method = body === undefined ? 'GET' : 'POST'): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api/${path}`, {
      method,
      headers: { 'X-Mizan': '1', ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError('offline', 0);
  }
  if (response.status === 204) return undefined as T;
  const data = await response.json().catch(() => null);
  if (!response.ok || data === null) {
    if (response.status === 401 && path !== 'login' && path !== 'me') dispatchEvent(new Event('signed-out'));
    throw new ApiError(typeof data?.detail === 'string' ? data.detail : 'server_error', response.status);
  }
  return data as T;
}
