export class ApiError extends Error {
  public readonly status: number;
  public readonly isTimeout: boolean;

  constructor(message: string, status = 0, isTimeout = false) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.isTimeout = isTimeout;
  }
}

interface RequestOptions<T> {
  timeoutMs?: number;
  signal?: AbortSignal;
  validate?: (value: unknown) => T | null;
}

function extractMessage(body: unknown, status: number): string {
  if (typeof body === "object" && body !== null) {
    const record = body as Record<string, unknown>;
    if (typeof record.detail === "string" && record.detail.trim()) {
      return record.detail;
    }
    if (typeof record.error === "string" && record.error.trim()) {
      return record.error;
    }
  }
  return `Request failed with HTTP ${status}.`;
}

async function parseBody(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

async function requestJson<T>(
  url: string,
  init: RequestInit,
  options: RequestOptions<T>
): Promise<T> {
  const { timeoutMs = 9000, signal, validate } = options;
  const controller = new AbortController();
  let timedOut = false;

  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  const abortFromCaller = () => controller.abort();
  if (signal) {
    if (signal.aborted) controller.abort();
    else signal.addEventListener("abort", abortFromCaller, { once: true });
  }

  try {
    const response = await fetch(url, {
      ...init,
      cache: "no-store",
      signal: controller.signal,
    });
    const body = await parseBody(response);
    if (!response.ok) {
      throw new ApiError(extractMessage(body, response.status), response.status);
    }
    if (validate) {
      const parsed = validate(body);
      if (parsed === null) {
        throw new ApiError("The API returned data in an unexpected format.", 502);
      }
      return parsed;
    }
    return body as T;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (timedOut) {
      throw new ApiError("The request timed out. Try again.", 0, true);
    }
    if (signal?.aborted) {
      throw new ApiError("The request was cancelled.", 0);
    }
    throw new ApiError("The service could not be reached. Check the connection.");
  } finally {
    clearTimeout(timer);
    if (signal) signal.removeEventListener("abort", abortFromCaller);
  }
}

export function getJson<T>(
  url: string,
  options: RequestOptions<T> = {}
): Promise<T> {
  return requestJson<T>(url, { method: "GET" }, options);
}

export function postFormData<T>(
  url: string,
  formData: FormData,
  options: RequestOptions<T> = {}
): Promise<T> {
  return requestJson<T>(url, { method: "POST", body: formData }, options);
}

// --- App-platform client (blueprint section 30.1) ---

export class ClientError extends Error {
  constructor(public status: number, public code: string, message: string, public requestId?: string, public details?: unknown) {
    super(message);
    this.name = "ClientError";
  }
}

export interface Envelope<T> { data: T; meta?: { nextCursor: string | null } }

interface ErrorEnvelope { ok: false; error?: { code?: string; message?: string; requestId?: string; details?: unknown } }

export async function api<T>(path: string, init: { method?: string; json?: unknown; signal?: AbortSignal } = {}): Promise<Envelope<T>> {
  const res = await fetch(`/api/${path}`, {
    method: init.method ?? "GET",
    signal: init.signal,
    headers: { "x-bp-csrf": "1", ...(init.json === undefined ? {} : { "content-type": "application/json" }) },
    body: init.json === undefined ? undefined : JSON.stringify(init.json),
  });
  const body = (await res.json().catch(() => null)) as (Envelope<T> & { ok: true }) | ErrorEnvelope | null;
  if (res.status === 401) window.location.assign("/login");
  if (!res.ok || !body || !("ok" in body) || body.ok !== true) {
    const failure = body && "error" in body ? body.error : undefined;
    throw new ClientError(res.status, failure?.code ?? "NETWORK", failure?.message ?? "Request failed", failure?.requestId, failure?.details);
  }
  return { data: body.data, meta: body.meta };
}
