import test from 'node:test';
import assert from 'node:assert/strict';
import { buildPrintableSetlistHtml, escapeHtml, formatPlainTextSetlist } from './setlistPrint';
import type { Setlist, Song } from '../types';

const songsById: Record<string, Song> = {
  s1: {
    id: 's1',
    title: 'Cambaz <Live>',
    artist: 'Mor ve Ötesi',
    key: 'Dm',
    bpm: 132,
    durationSec: 230,
    capo: 2,
    category: 'Türkçe Rock',
    stageNotes: '',
    content: '',
    createdBy: 'u1',
  },
};

const sampleSetlist: Setlist = {
  id: 'sl1',
  name: 'Kadıköy & Co',
  venue: 'Dorock <XL>',
  date: '2026-12-20',
  notes: '',
  createdBy: 'u1',
  items: [
    { id: 'i1', type: 'song', songId: 's1', label: '', durationSec: 230, note: 'Direkt bağla' },
    { id: 'b1', type: 'break', songId: '', label: '15 Dk Mola', durationSec: 900, note: 'Akort' },
  ],
};

test('escapeHtml neutralizes HTML injection characters', () => {
  assert.equal(
    escapeHtml('<script>"alert(\'xss\')" &</script>'),
    '&lt;script&gt;&quot;alert(&#39;xss&#39;)&quot; &amp;&lt;/script&gt;',
  );
});

test('formatPlainTextSetlist produces numbered song list with breaks and capo', () => {
  const txt = formatPlainTextSetlist({
    bandName: 'Gece Vardiyası',
    setlist: sampleSetlist,
    songsById,
  });
  assert.ok(txt.includes('Gece Vardiyası — Kadıköy & Co'));
  assert.ok(txt.includes('01. Cambaz <Live> (Dm · 132 BPM · 3:50 · Kapo 2) — Direkt bağla'));
  assert.ok(txt.includes('--- 15 Dk Mola · 15:00 (Akort) ---'));
});

test('buildPrintableSetlistHtml escapes dynamic strings and includes A4 print styles', () => {
  const html = buildPrintableSetlistHtml({
    bandName: 'Gece Vardiyası',
    setlist: sampleSetlist,
    songsById,
  });
  assert.ok(html.includes('@page { size: A4;'));
  assert.ok(html.includes('Cambaz &lt;Live&gt;'));
  assert.ok(html.includes('Dorock &lt;XL&gt;'));
  assert.ok(!html.includes('<Live>'));
  assert.ok(html.includes('<svg'));
  assert.ok(html.includes('GrooveOn (SahneAkışı) ile oluşturuldu'));
});

test('setlistPrint supports English locale in plain text and printable HTML', () => {
  const txt = formatPlainTextSetlist(
    {
      bandName: 'Night Shift',
      setlist: sampleSetlist,
      songsById,
    },
    'en',
  );
  assert.ok(txt.includes('Venue: Dorock <XL>'));
  assert.ok(txt.includes('Date: 2026-12-20'));
  assert.ok(txt.includes('1 song · 19 min'));
  assert.ok(txt.includes('01. Cambaz <Live> (Dm · 132 BPM · 3:50 · Capo 2) — Direkt bağla'));

  const html = buildPrintableSetlistHtml({
    bandName: 'Night Shift',
    setlist: sampleSetlist,
    songsById,
    locale: 'en',
  });
  assert.ok(html.includes('<html lang="en">'));
  assert.ok(html.includes('Night Shift · Stage Sheet'));
  assert.ok(html.includes('1 Song'));
  assert.ok(html.includes('Avg. 132 BPM'));
  assert.ok(html.includes('Capo 2'));
  assert.ok(html.includes('Note: Direkt bağla'));
  assert.ok(html.includes('Created with GrooveOn'));

  const emptyHtml = buildPrintableSetlistHtml({
    bandName: 'Night Shift',
    setlist: { ...sampleSetlist, items: [] },
    songsById,
    locale: 'en',
  });
  assert.ok(emptyHtml.includes('No songs in this setlist yet.'));
});

