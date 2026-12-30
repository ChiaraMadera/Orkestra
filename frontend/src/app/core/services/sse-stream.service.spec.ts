import { describe, expect, it } from 'vitest';
import { parseSseBuffer } from './sse-stream.service';

describe('parseSseBuffer', () => {
  it('parses named SSE events with JSON and preserves the incomplete remainder', () => {
    const chunk1 =
      'event:step_started\n' +
      'data:{"stepIndex":0,"stepId":"generate-code","displayName":"Generate code"}\n\n' +
      'event:step_chunk\n' +
      'data:{"stepIndex":0,"chunk":"class Foo';

    const first = parseSseBuffer(chunk1);
    expect(first.messages).toHaveLength(1);
    expect(first.messages[0].event).toBe('step_started');
    expect(first.messages[0].data).toEqual({
      stepIndex: 0,
      stepId: 'generate-code',
      displayName: 'Generate code',
    });
    expect(first.remainder).toContain('event:step_chunk');

    const second = parseSseBuffer(first.remainder + ' {}"}\n\n');
    expect(second.messages).toHaveLength(1);
    expect(second.messages[0].event).toBe('step_chunk');
    expect(second.messages[0].data).toEqual({ stepIndex: 0, chunk: 'class Foo {}' });
    expect(second.remainder).toBe('');
  });

  it('supports CRLF line breaks and ignores keep-alive comments', () => {
    const raw = ': keep-alive\r\n\r\nevent:run_saved\r\ndata:{"runId":"abc-123"}\r\n\r\n';
    const result = parseSseBuffer(raw);

    expect(result.messages).toHaveLength(1);
    expect(result.messages[0]).toEqual({ event: 'run_saved', data: { runId: 'abc-123' } });
  });

  it('ignores comment-only blocks between events without breaking the following ones', () => {
    const raw =
      'event:step_started\ndata:{"stepIndex":0}\n\n' +
      ': keep-alive\n\n' +
      'event:step_completed\ndata:{"stepIndex":0}\n\n';
    const result = parseSseBuffer(raw);

    expect(result.messages.map((m) => m.event)).toEqual(['step_started', 'step_completed']);
    expect(parseSseBuffer(': keep-alive\n\n')).toEqual({ messages: [], remainder: '' });
  });
});
