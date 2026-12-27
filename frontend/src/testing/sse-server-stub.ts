/**
 * Test-only stand-in for the backend SSE endpoints consumed through `fetch`.
 *
 * Install `stub.fetch` as the global `fetch` and drive the stream from the test:
 * `stub.send('step_started', {...})`, `stub.sendRaw(...)`, `stub.close()`.
 * Aborting the request signal errors the stream with an `AbortError`, like a real fetch.
 */

export interface RecordedFetchCall {
  url: string;
  init: RequestInit;
}

type ResponsePlan =
  | { kind: 'stream' }
  | { kind: 'http-error'; status: number; body: unknown }
  | { kind: 'network-error'; error: Error };

interface FakeResponse {
  ok: boolean;
  status: number;
  body: ReadableStream<Uint8Array> | null;
  json(): Promise<unknown>;
}

export class SseServerStub {
  readonly calls: RecordedFetchCall[] = [];
  private readonly plans: ResponsePlan[] = [];
  private readonly encoder = new TextEncoder();
  private controller: ReadableStreamDefaultController<Uint8Array> | null = null;

  /** Next request fails with an HTTP status; `body` is returned by `json()` (non-JSON when `undefined`). */
  respondWithHttpError(status: number, body?: unknown): void {
    this.plans.push({ kind: 'http-error', status, body });
  }

  /** Next request rejects before any response (e.g. backend unreachable). */
  respondWithNetworkError(error: Error): void {
    this.plans.push({ kind: 'network-error', error });
  }

  get lastCall(): RecordedFetchCall {
    const call = this.calls[this.calls.length - 1];
    if (!call) {
      throw new Error('fetch was never called');
    }
    return call;
  }

  get lastSignal(): AbortSignal {
    const signal = this.lastCall.init.signal;
    if (!signal) {
      throw new Error('fetch was called without an AbortSignal');
    }
    return signal;
  }

  readonly fetch = (input: RequestInfo | URL, init: RequestInit = {}): Promise<FakeResponse> => {
    this.calls.push({ url: String(input), init });
    const plan = this.plans.shift() ?? { kind: 'stream' };

    if (plan.kind === 'network-error') {
      return Promise.reject(plan.error);
    }
    if (plan.kind === 'http-error') {
      return Promise.resolve({
        ok: false,
        status: plan.status,
        body: null,
        json: () =>
          plan.body === undefined
            ? Promise.reject(new SyntaxError('Unexpected token < in JSON'))
            : Promise.resolve(plan.body),
      });
    }

    const body = new ReadableStream<Uint8Array>({
      start: (controller) => {
        this.controller = controller;
      },
    });
    init.signal?.addEventListener(
      'abort',
      () => {
        try {
          this.controller?.error(new DOMException('The operation was aborted.', 'AbortError'));
        } catch {
          // Stream already closed.
        }
      },
      { once: true },
    );
    return Promise.resolve({ ok: true, status: 200, body, json: () => Promise.resolve({}) });
  };

  /** Emits one complete named SSE event with a JSON payload. */
  send(event: string, data: unknown): void {
    this.sendRaw(`event:${event}\ndata:${JSON.stringify(data)}\n\n`);
  }

  /** Emits raw bytes, allowing events split across network chunks. */
  sendRaw(text: string): void {
    if (!this.controller) {
      throw new Error('No open SSE stream');
    }
    this.controller.enqueue(this.encoder.encode(text));
  }

  close(): void {
    this.controller?.close();
    this.controller = null;
  }
}
