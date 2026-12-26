import { Injectable } from '@angular/core';
import { ExecuteRequest, SseMessage } from '../models/api.models';

export interface SseParseResult {
  messages: SseMessage[];
  remainder: string;
}

/**
 * Parsea bloques SSE completos (`\n\n` o `\r\n\r\n`) devolviendo los eventos parseados
 * y el remanente incompleto para el siguiente chunk del stream.
 */
export function parseSseBuffer(buffer: string): SseParseResult {
  const normalized = buffer.replace(/\r\n/g, '\n');
  const blocks = normalized.split('\n\n');
  const remainder = blocks.pop() ?? '';
  const messages: SseMessage[] = [];

  for (const block of blocks) {
    if (!block.trim()) {
      continue;
    }
    let eventName = 'message';
    const dataLines: string[] = [];

    for (const line of block.split('\n')) {
      if (line.startsWith(':')) {
        continue;
      }
      if (line.startsWith('event:')) {
        eventName = line.slice(6).trim();
      } else if (line.startsWith('data:')) {
        dataLines.push(line.slice(5).trimStart());
      }
    }

    if (dataLines.length === 0) {
      continue;
    }

    const rawData = dataLines.join('\n');
    let parsed: unknown = rawData;
    try {
      parsed = JSON.parse(rawData);
    } catch {
      // Mantiene el texto plano si no es JSON.
    }
    messages.push({ event: eventName, data: parsed });
  }

  return { messages, remainder };
}

/**
 * Consume endpoints POST con respuesta `text/event-stream` usando Fetch + ReadableStream
 * y soporta cancelación real mediante `AbortController`.
 */
@Injectable({ providedIn: 'root' })
export class SseStreamService {
  async stream(
    url: string,
    payload: ExecuteRequest,
    onMessage: (message: SseMessage) => void,
    signal: AbortSignal,
  ): Promise<void> {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'text/event-stream',
      },
      body: JSON.stringify(payload),
      signal,
    });

    if (!response.ok) {
      const errorText = await this.extractErrorMessage(response);
      throw new Error(errorText);
    }

    if (!response.body) {
      throw new Error('El servidor no devolvió un stream de eventos válido.');
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) {
          break;
        }
        buffer += decoder.decode(value, { stream: true });
        const { messages, remainder } = parseSseBuffer(buffer);
        buffer = remainder;
        for (const message of messages) {
          onMessage(message);
        }
      }

      buffer += decoder.decode();
      if (buffer.trim()) {
        const { messages } = parseSseBuffer(buffer + '\n\n');
        for (const message of messages) {
          onMessage(message);
        }
      }
    } finally {
      reader.releaseLock();
    }
  }

  private async extractErrorMessage(response: Response): Promise<string> {
    try {
      const json = (await response.json()) as { message?: string; error?: string };
      if (json.message) {
        return json.message;
      }
      if (json.error) {
        return json.error;
      }
    } catch {
      // Fallback al código HTTP si no es JSON.
    }
    return `Error HTTP ${response.status} al iniciar el streaming.`;
  }
}
