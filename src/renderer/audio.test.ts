import { describe, expect, it } from 'vitest';

import {
  POST_ROLL_MS,
  PRE_ROLL_MS,
  computeRmsLevels,
  parseWavFile,
  toSpeakPlan,
} from './audio';

function createMono16BitWav(samples: number[], sampleRate: number): ArrayBuffer {
  const bytesPerSample = 2;
  const dataSize = samples.length * bytesPerSample;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);
  let offset = 0;

  function writeAscii(value: string): void {
    for (let index = 0; index < value.length; index += 1) {
      view.setUint8(offset, value.charCodeAt(index));
      offset += 1;
    }
  }

  writeAscii('RIFF');
  view.setUint32(offset, 36 + dataSize, true);
  offset += 4;
  writeAscii('WAVE');
  writeAscii('fmt ');
  view.setUint32(offset, 16, true);
  offset += 4;
  view.setUint16(offset, 1, true);
  offset += 2;
  view.setUint16(offset, 1, true);
  offset += 2;
  view.setUint32(offset, sampleRate, true);
  offset += 4;
  view.setUint32(offset, sampleRate * bytesPerSample, true);
  offset += 4;
  view.setUint16(offset, bytesPerSample, true);
  offset += 2;
  view.setUint16(offset, 16, true);
  offset += 2;
  writeAscii('data');
  view.setUint32(offset, dataSize, true);
  offset += 4;

  for (const sample of samples) {
    view.setInt16(offset, sample, true);
    offset += 2;
  }

  return buffer;
}

describe('computeRmsLevels', () => {
  it('returns louder and quieter chunks', () => {
    const samples = [
      ...new Array(100).fill(0.8),
      ...new Array(100).fill(0.1),
    ];

    const levels = computeRmsLevels(samples, 1, 1000, 100);

    expect(levels).toHaveLength(2);
    expect(levels[0]).toBeGreaterThan(levels[1]);
    expect(levels[0]).toBeGreaterThan(0.7);
    expect(levels[1]).toBeLessThan(0.2);
  });
});

describe('parseWavFile', () => {
  it('parses 16-bit mono wav files', () => {
    const wav = createMono16BitWav([32767, -32768, 0], 24000);

    const parsed = parseWavFile(wav);

    expect(parsed.channels).toBe(1);
    expect(parsed.sampleRate).toBe(24000);
    expect(parsed.samples).toEqual([1, -1, 0]);
  });
});

describe('toSpeakPlan', () => {
  it('adds pre-roll and post-roll to the visible duration', () => {
    const wav = createMono16BitWav(new Array(24000).fill(0), 24000);
    const parsed = parseWavFile(wav);

    const plan = toSpeakPlan(parsed);

    expect(plan.audioDurationMs).toBe(1000);
    expect(plan.visibleDurationMs).toBe(1000 + PRE_ROLL_MS + POST_ROLL_MS);
    expect(plan.levels.length).toBeGreaterThan(0);
  });
});
