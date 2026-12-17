import test from 'node:test';
import assert from 'node:assert/strict';
import { computeBeatIntervalMs, getBeatFrequencyHz } from './metronomeAudio';

test('computeBeatIntervalMs converts and clamps BPM accurately', () => {
  assert.equal(computeBeatIntervalMs(120), 500);
  assert.equal(computeBeatIntervalMs(60), 1000);
  assert.equal(computeBeatIntervalMs(10), 1500); // clamped to 40 BPM
  assert.equal(computeBeatIntervalMs(400), 250); // clamped to 240 BPM
});

test('getBeatFrequencyHz accents beat 1 above subdivisions and separates count-in pitch', () => {
  assert.ok(getBeatFrequencyHz(0, false) > getBeatFrequencyHz(1, false));
  assert.equal(getBeatFrequencyHz(1, false), getBeatFrequencyHz(3, false));
  assert.ok(getBeatFrequencyHz(0, true) > getBeatFrequencyHz(0, false));
  assert.equal(getBeatFrequencyHz(4, false), getBeatFrequencyHz(0, false));
});
