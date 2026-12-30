import { describe, expect, it } from 'vitest';
import { StepViewState } from '../models/api.models';
import { StageLayout } from './latency';
import {
  STAGE_GLYPH,
  STAGE_WORD,
  describeBar,
  isStageOpen,
  medianText,
  runPhase,
  stageTone,
} from './stage-row';

const layout = (over: Partial<StageLayout>): StageLayout => ({
  startMs: 0,
  barMs: null,
  live: false,
  ghostMs: null,
  endMs: 0,
  ...over,
});
const step = (status: StepViewState['status']): Pick<StepViewState, 'status'> => ({ status });

describe('stageTone', () => {
  it('maps each lifecycle to a tone; a pending stage is "skip" once the run is over', () => {
    expect(stageTone('RUNNING', true)).toBe('run');
    expect(stageTone('COMPLETED', false)).toBe('ok');
    expect(stageTone('FAILED', false)).toBe('err');
    expect(stageTone('CANCELLED', false)).toBe('cancel');
    expect(stageTone('PENDING', true)).toBe('pend');
    expect(stageTone('PENDING', false)).toBe('skip');
  });

  it('has a glyph and a word for every tone', () => {
    expect(STAGE_GLYPH).toEqual({ run: '●', ok: '✓', err: '✕', cancel: '■', pend: '○', skip: '□' });
    expect(STAGE_WORD).toEqual({
      run: 'running',
      ok: 'completed',
      err: 'error',
      cancel: 'cancelled',
      pend: 'waiting',
      skip: 'not run',
    });
  });
});

describe('isStageOpen', () => {
  it('opens the running, failed and cancelled stages by themselves and collapses completed ones', () => {
    expect(isStageOpen('run', undefined, false, false)).toBe(true);
    expect(isStageOpen('err', undefined, false, false)).toBe(true);
    expect(isStageOpen('cancel', undefined, false, false)).toBe(true);
    expect(isStageOpen('ok', undefined, true, false)).toBe(false);
    expect(isStageOpen('pend', undefined, false, false)).toBe(false);
  });

  it('opens the last stage once the whole run completed', () => {
    expect(isStageOpen('ok', undefined, true, true)).toBe(true);
    expect(isStageOpen('ok', undefined, false, true)).toBe(false);
  });

  it('lets the user override any default', () => {
    expect(isStageOpen('run', false, false, false)).toBe(false);
    expect(isStageOpen('ok', true, false, false)).toBe(true);
  });
});

describe('runPhase', () => {
  it('is running while a run is active, whatever the last status was', () => {
    expect(runPhase(true, 'FAILED', [step('RUNNING')])).toBe('running');
  });

  it('follows the final status of an ended run', () => {
    expect(runPhase(false, 'COMPLETED', [step('COMPLETED')])).toBe('completed');
    expect(runPhase(false, 'FAILED', [step('FAILED')])).toBe('failed');
    expect(runPhase(false, 'CANCELLED', [step('CANCELLED')])).toBe('cancelled');
  });

  it('is idle with every stage pending and no status, incomplete when a stream closed half way', () => {
    expect(runPhase(false, null, [step('PENDING'), step('PENDING')])).toBe('idle');
    expect(runPhase(false, null, [])).toBe('idle');
    expect(runPhase(false, null, [step('COMPLETED'), step('PENDING')])).toBe('incomplete');
  });
});

describe('medianText and describeBar', () => {
  it('words the median of previous runs, singular and plural, and its absence', () => {
    expect(medianText({ medianMs: null, samples: 0 })).toBe('no prior median');
    expect(medianText({ medianMs: 500, samples: 1 })).toBe('median 500 ms from 1 prior run');
    expect(medianText({ medianMs: 2000, samples: 2 })).toBe('median 2.0 s from 2 prior runs');
  });

  it('describes a live, measured, predicted, cancelled, unmeasured and never-run bar', () => {
    const median = { medianMs: 2000, samples: 2 };
    const none = { medianMs: null, samples: 0 };
    expect(describeBar('RUNNING', layout({ barMs: 1500, live: true }), median, true)).toBe(
      'From 0 ms, running for 1.5 s; median 2.0 s from 2 prior runs',
    );
    expect(describeBar('COMPLETED', layout({ startMs: 500, barMs: 300 }), median, false)).toBe(
      'From 500 ms to 800 ms; median 2.0 s from 2 prior runs',
    );
    expect(describeBar('PENDING', layout({ startMs: 2000, ghostMs: 500 }), median, true)).toBe(
      'Expected from 2.0 s to 2.5 s; median 2.0 s from 2 prior runs',
    );
    expect(describeBar('CANCELLED', layout({}), none, false)).toBe(
      'Cancelled with no recorded duration; no prior median',
    );
    expect(describeBar('PENDING', layout({}), none, true)).toBe('No duration; no prior median');
    expect(describeBar('PENDING', layout({}), none, false)).toBe('Not run; no prior median');
  });
});
