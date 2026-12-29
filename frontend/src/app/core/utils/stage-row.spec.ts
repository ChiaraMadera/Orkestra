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
      run: 'ejecutando',
      ok: 'completada',
      err: 'error',
      cancel: 'cancelada',
      pend: 'en espera',
      skip: 'no se ejecutó',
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
    expect(medianText({ medianMs: null, samples: 0 })).toBe('sin mediana previa');
    expect(medianText({ medianMs: 500, samples: 1 })).toBe('mediana 500 ms de 1 corrida anterior');
    expect(medianText({ medianMs: 2000, samples: 2 })).toBe('mediana 2.0 s de 2 corridas anteriores');
  });

  it('describes a live, measured, predicted, cancelled, unmeasured and never-run bar', () => {
    const median = { medianMs: 2000, samples: 2 };
    const none = { medianMs: null, samples: 0 };
    expect(describeBar('RUNNING', layout({ barMs: 1500, live: true }), median, true)).toBe(
      'Desde 0 ms, en curso hace 1.5 s; mediana 2.0 s de 2 corridas anteriores',
    );
    expect(describeBar('COMPLETED', layout({ startMs: 500, barMs: 300 }), median, false)).toBe(
      'De 500 ms a 800 ms; mediana 2.0 s de 2 corridas anteriores',
    );
    expect(describeBar('PENDING', layout({ startMs: 2000, ghostMs: 500 }), median, true)).toBe(
      'Prevista desde 2.0 s hasta 2.5 s; mediana 2.0 s de 2 corridas anteriores',
    );
    expect(describeBar('CANCELLED', layout({}), none, false)).toBe(
      'Cancelada sin duración registrada; sin mediana previa',
    );
    expect(describeBar('PENDING', layout({}), none, true)).toBe('Sin duración; sin mediana previa');
    expect(describeBar('PENDING', layout({}), none, false)).toBe('No ejecutada; sin mediana previa');
  });
});
