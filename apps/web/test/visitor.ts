import { randomInt } from 'node:crypto';
import { type Analysis, analysisSchema, type ErrorResponse } from '@tracefold/contracts';
import { NextRequest, type NextResponse } from 'next/server';
import { POST as postAnalysis } from '@/app/api/v1/analyses/route';

export const SOURCE = 'canary = 1\n';

export type Endpoint = typeof postAnalysis;
export interface Options {
  method?: string;
  body?: unknown;
  id?: string;
  params?: Record<string, string>;
  /** Path and query, for endpoints that read them. */
  path?: string;
  headers?: Record<string, string>;
}

/** A visitor with their own cookie jar and network address. */
export class Visitor {
  readonly cookies = new Map<string, string>();
  address = `10.${randomInt(256)}.${randomInt(256)}.${randomInt(1, 255)}`;

  async call(endpoint: Endpoint, options: Options = {}): Promise<NextResponse> {
    const { method = 'GET', body, id = '', params, path = '/api', headers } = options;
    const cookie = [...this.cookies].map((pair) => pair.join('=')).join('; ');
    const request = new NextRequest(new URL(path, 'http://localhost:3100'), {
      method,
      headers: {
        'x-client-ip': this.address,
        ...(cookie && { cookie }),
        ...(body !== undefined && { 'content-type': 'application/json' }),
        ...headers,
      },
      ...(body !== undefined && { body: typeof body === 'string' ? body : JSON.stringify(body) }),
    });
    const response = await endpoint(request, { params: Promise.resolve({ id, ...params }) });
    this.remember(response.headers.getSetCookie());
    return response;
  }

  private remember(lines: string[]) {
    for (const line of lines) {
      const [name = '', value = ''] = (line.split(';')[0] ?? '').split(/=(.*)/s);
      if (/max-age=0/i.test(line)) this.cookies.delete(name);
      else this.cookies.set(name, value);
    }
  }

  submit(extra: object = {}, headers?: Record<string, string>) {
    const body = { language: 'python', source: SOURCE, ...extra };
    return this.call(postAnalysis, { method: 'POST', body, ...(headers && { headers }) });
  }

  async submitted(extra: object = {}): Promise<Analysis> {
    const response = await this.submit(extra);
    if (response.status !== 202) throw new Error(`Submitting answered ${response.status}.`);
    return analysisSchema.parse(await response.json());
  }
}

export const errorCode = async (response: Response) =>
  ((await response.json()) as ErrorResponse).error.code;
