import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveStageShortcut } from './stageShortcuts';

test('resolveStageShortcut maps Bluetooth pedal and keyboard keys accurately', () => {
  assert.equal(resolveStageShortcut({ code: 'Space', key: ' ' }), 'toggle_scroll');
  assert.equal(resolveStageShortcut({ code: 'ArrowRight', key: 'ArrowRight' }), 'next_song');
  assert.equal(resolveStageShortcut({ code: 'ArrowLeft', key: 'ArrowLeft' }), 'prev_song');
  assert.equal(resolveStageShortcut({ code: 'PageDown', key: 'PageDown' }), 'page_down');
  assert.equal(resolveStageShortcut({ code: 'PageUp', key: 'PageUp' }), 'page_up');
  assert.equal(resolveStageShortcut({ code: 'ArrowDown', key: 'ArrowDown' }), 'page_down');
  assert.equal(resolveStageShortcut({ code: 'ArrowUp', key: 'ArrowUp' }), 'page_up');
  assert.equal(resolveStageShortcut({ code: 'Home', key: 'Home' }), 'reset_scroll');
  assert.equal(resolveStageShortcut({ code: 'Equal', key: '+' }), 'speed_up');
  assert.equal(resolveStageShortcut({ code: 'Minus', key: '-' }), 'speed_down');
  assert.equal(resolveStageShortcut({ code: 'KeyL', key: 'l' }), 'toggle_stage_lock');
  assert.equal(resolveStageShortcut({ code: 'Escape', key: 'Escape' }), 'escape');
});

test('resolveStageShortcut ignores input fields, modifier keys, and non-repeating key holds', () => {
  assert.equal(resolveStageShortcut({ code: 'Space', key: ' ', targetTagName: 'INPUT' }), null);
  assert.equal(resolveStageShortcut({ code: 'ArrowRight', key: 'ArrowRight', targetTagName: 'textarea' }), null);
  assert.equal(resolveStageShortcut({ code: 'PageDown', key: 'PageDown', targetTagName: 'SELECT' }), null);
  assert.equal(resolveStageShortcut({ code: 'Space', key: ' ', targetIsContentEditable: true }), null);
  assert.equal(resolveStageShortcut({ code: 'ArrowRight', key: 'ArrowRight', ctrlKey: true }), null);
  assert.equal(resolveStageShortcut({ code: 'KeyL', key: 'l', metaKey: true }), null);
  assert.equal(resolveStageShortcut({ code: 'Space', key: ' ', repeat: true }), null);
  assert.equal(resolveStageShortcut({ code: 'ArrowRight', key: 'ArrowRight', repeat: true }), null);
  // Scroll keys can repeat smoothly when held
  assert.equal(resolveStageShortcut({ code: 'PageDown', key: 'PageDown', repeat: true }), 'page_down');
});
