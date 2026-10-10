import type { APIRequestContext, APIResponse } from '@playwright/test';
import { z } from 'zod';
import { createLogger, FrameworkError, isMonitorRun } from '@core';
import { noAuth, type AuthStrategy } from './auth';

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
type Schema = z.ZodType | undefined;
type BodyOf<S extends Schema> = S extends z.ZodType ? z.output<S> : unknown;

export interface RequestOptions<S extends Schema = undefined> {
  query?: Record<string, string | number | boolean>;
  headers?: Record<string, string>;
  body?: unknown;
  /** Validates the response body and types `result.body`. */
  schema?: S;
  /** Fails fast with the response body when the status is not one of these. */
  expectStatus?: number | number[];
}

/** One request and its response, as seen by the client; observers decide what to keep. */
export interface ApiExchange {
  method: HttpMethod;
  url: string;
  status: number;
  durationMs: number;
  requestHeaders: Record<string, string>;
  requestBody?: unknown;
  responseHeaders: Record<string, string>;
  responseBody?: unknown;
}

export type ExchangeObserver = (exchange: ApiExchange) => void;

export interface ApiResult<T> {
  status: number;
  headers: Record<string, string>;
  body: T;
  /** Wall-clock time of the request; groundwork for performance budgets. */
  durationMs: number;
}

async function readBody(response: APIResponse): Promise<unknown> {
  const text = await response.text();
  if (!text) return undefined;
  return (response.headers()['content-type'] ?? '').includes('json') ? JSON.parse(text) : text;
}

export class ApiClient {
  private readonly log = createLogger('api');

  constructor(
    private readonly context: APIRequestContext,
    private readonly auth: AuthStrategy = noAuth(),
    /** Sees every exchange before status and contract checks, so failures still leave evidence. */
    private readonly observe?: ExchangeObserver,
  ) {}

  get<S extends Schema = undefined>(url: string, options?: RequestOptions<S>) {
    return this.send('GET', url, options);
  }
  post<S extends Schema = undefined>(url: string, options?: RequestOptions<S>) {
    return this.send('POST', url, options);
  }
  put<S extends Schema = undefined>(url: string, options?: RequestOptions<S>) {
    return this.send('PUT', url, options);
  }
  patch<S extends Schema = undefined>(url: string, options?: RequestOptions<S>) {
    return this.send('PATCH', url, options);
  }
  delete<S extends Schema = undefined>(url: string, options?: RequestOptions<S>) {
    return this.send('DELETE', url, options);
  }

  async send<S extends Schema = undefined>(
    method: HttpMethod,
    url: string,
    options: RequestOptions<S> = {},
  ): Promise<ApiResult<BodyOf<S>>> {
    if (isMonitorRun() && !['GET', 'HEAD', 'OPTIONS'].includes(method))
      throw new FrameworkError(
        `Monitor runs are read-only: ${method} ${url} refused (#286)`,
        'MONITOR_READ_ONLY',
      );
    const headers = { ...(await this.auth.headers()), ...options.headers };
    const started = performance.now();
    const response = await this.context.fetch(url, {
      method,
      headers,
      params: options.query,
      data: options.body,
    });
    const durationMs = Math.round(performance.now() - started);
    const status = response.status();
    this.log.debug(`${method} ${url} -> ${status} (${durationMs}ms)`);

    const body = await readBody(response);
    this.observe?.({
      method,
      url,
      status,
      durationMs,
      requestHeaders: headers,
      requestBody: options.body,
      responseHeaders: response.headers(),
      responseBody: body,
    });
    if (options.expectStatus !== undefined) {
      const allowed = ([] as number[]).concat(options.expectStatus);
      if (!allowed.includes(status)) {
        throw new FrameworkError(
          `${method} ${url} returned ${status}, expected ${allowed.join(' | ')}. Body: ${JSON.stringify(body)}`,
          'API_UNEXPECTED_STATUS',
        );
      }
    }

    let typed: unknown = body;
    if (options.schema) {
      const parsed = options.schema.safeParse(body);
      if (!parsed.success) {
        throw new FrameworkError(
          `${method} ${url} response violates contract:\n${z.prettifyError(parsed.error)}`,
          'API_CONTRACT_VIOLATION',
        );
      }
      typed = parsed.data;
    }
    return { status, headers: response.headers(), body: typed as BodyOf<S>, durationMs };
  }
}
