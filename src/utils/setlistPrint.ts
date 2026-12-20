import type { Locale } from '../i18n/types';
import type { Setlist, Song } from '../types';
import {
  calculateSetlistStats,
  formatDuration,
  formatSetlistTotalDuration,
} from './musicTheory';

const PRINT_LOGO_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" fill="none" aria-hidden="true">
  <path d="M 64 18 C 90 18, 106 27, 106 46 C 106 68, 75 110, 64 110 C 53 110, 22 68, 22 46 C 22 27, 38 18, 64 18 Z" fill="#111111" />
  <path d="M 37 56 C 41.5 39, 50.5 39, 55 56 C 59.5 73, 68.5 73, 73 56 C 77.5 39, 86.5 39, 91 56" stroke="#FFFFFF" stroke-width="8.5" stroke-linecap="round" />
  <circle cx="64" cy="86" r="5.5" fill="#FFFFFF" />
</svg>`;

export function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function formatPlainTextSetlist(
  params: {
    bandName: string;
    setlist: Setlist;
    songsById: Record<string, Song>;
    locale?: Locale;
  },
  locale?: Locale,
): string {
  const { bandName, setlist, songsById } = params;
  const loc: Locale = params.locale ?? locale ?? 'tr';
  const isEn = loc === 'en';
  const stats = calculateSetlistStats(setlist.items, songsById);
  const songWord = isEn ? (stats.songCount === 1 ? 'song' : 'songs') : 'şarkı';
  const metaParts = [
    setlist.venue ? `${isEn ? 'Venue' : 'Mekan'}: ${setlist.venue}` : '',
    setlist.date ? `${isEn ? 'Date' : 'Tarih'}: ${setlist.date}` : '',
    `${stats.songCount} ${songWord} · ${formatSetlistTotalDuration(stats.totalSeconds, loc)}`,
  ].filter(Boolean);

  const lines: string[] = [
    `${bandName} — ${setlist.name}`,
    metaParts.join(' | '),
    '',
  ];

  let songIndex = 0;
  for (const item of setlist.items) {
    if (item.type === 'break') {
      const breakNote = item.note ? ` (${item.note})` : '';
      lines.push(`--- ${item.label} · ${formatDuration(item.durationSec, loc)}${breakNote} ---`);
      continue;
    }

    songIndex += 1;
    const song = songsById[item.songId];
    const num = String(songIndex).padStart(2, '0');
    if (!song) {
      lines.push(`${num}. ${isEn ? 'Deleted Song' : 'Silinmiş Şarkı'}`);
      continue;
    }
    const capoStr = song.capo > 0 ? ` · ${isEn ? 'Capo' : 'Kapo'} ${song.capo}` : '';
    const noteStr = item.note ? ` — ${item.note}` : '';
    lines.push(
      `${num}. ${song.title} (${song.key} · ${song.bpm} BPM · ${formatDuration(song.durationSec, loc)}${capoStr})${noteStr}`,
    );
  }

  return lines.join('\n');
}

export function buildPrintableSetlistHtml(
  params: {
    bandName: string;
    setlist: Setlist;
    songsById: Record<string, Song>;
    locale?: Locale;
  },
  locale?: Locale,
): string {
  const { bandName, setlist, songsById } = params;
  const loc: Locale = params.locale ?? locale ?? 'tr';
  const isEn = loc === 'en';
  const stats = calculateSetlistStats(setlist.items, songsById);

  let songNumber = 0;
  const rowsHtml = setlist.items
    .map((item) => {
      if (item.type === 'break') {
        const noteHtml = item.note
          ? `<span class="break-note">${escapeHtml(item.note)}</span>`
          : '';
        return `
          <tr class="break-row">
            <td colspan="4">
              <div class="break-box">
                <span>☕ ${escapeHtml(item.label)} (${escapeHtml(formatDuration(item.durationSec, loc))})</span>
                ${noteHtml}
              </div>
            </td>
          </tr>`;
      }

      songNumber += 1;
      const song = songsById[item.songId];
      const title = song ? song.title : isEn ? 'Deleted Song' : 'Silinmiş Şarkı';
      const artist = song ? song.artist : '';
      const key = song ? song.key : '-';
      const bpm = song ? `${song.bpm} BPM` : '-';
      const dur = formatDuration(song ? song.durationSec : item.durationSec, loc);
      const capoBadge =
        song && song.capo > 0 ? ` · ${isEn ? 'Capo' : 'Kapo'} ${song.capo}` : '';
      const noteLine = item.note
        ? `<div class="transition-note">${isEn ? 'Note' : 'Not'}: ${escapeHtml(item.note)}</div>`
        : '';

      return `
        <tr>
          <td class="col-num">${String(songNumber).padStart(2, '0')}</td>
          <td class="col-title">
            <div class="song-title">${escapeHtml(title)}</div>
            ${artist ? `<div class="song-artist">${escapeHtml(artist)}</div>` : ''}
            ${noteLine}
          </td>
          <td class="col-key">${escapeHtml(key)}${escapeHtml(capoBadge)}</td>
          <td class="col-meta">${escapeHtml(bpm)} · ${escapeHtml(dur)}</td>
        </tr>`;
    })
    .join('');

  const songWordTitle = isEn ? (stats.songCount === 1 ? 'Song' : 'Songs') : 'Şarkı';
  const metaBits = [
    setlist.venue ? escapeHtml(setlist.venue) : '',
    setlist.date ? escapeHtml(setlist.date) : '',
    `${stats.songCount} ${songWordTitle}`,
    escapeHtml(formatSetlistTotalDuration(stats.totalSeconds, loc)),
    stats.averageBpm > 0 ? `${isEn ? 'Avg.' : 'Ort.'} ${stats.averageBpm} BPM` : '',
  ]
    .filter(Boolean)
    .join(' · ');

  return `<!doctype html>
<html lang="${loc}">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(bandName)} — ${escapeHtml(setlist.name)}</title>
  <style>
    @page { size: A4; margin: 14mm; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 20px;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      color: #111111;
      background: #ffffff;
    }
    .header {
      border-bottom: 3px solid #111111;
      padding-bottom: 10px;
      margin-bottom: 14px;
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      gap: 16px;
    }
    .brand-badge {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-weight: 800;
      font-size: 13px;
      color: #111111;
      letter-spacing: -0.02em;
      white-space: nowrap;
      flex-shrink: 0;
    }
    .brand-badge svg {
      width: 24px;
      height: 24px;
      display: block;
    }
    .band-name {
      font-size: 13px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: #444444;
    }
    h1 {
      margin: 2px 0 4px;
      font-size: 24px;
      line-height: 1.15;
    }
    .meta {
      font-size: 12px;
      color: #333333;
      font-weight: 600;
    }
    table {
      width: 100%;
      border-collapse: collapse;
    }
    tr {
      border-bottom: 1px solid #d4d4d4;
      page-break-inside: avoid;
    }
    td {
      padding: 9px 6px;
      vertical-align: top;
    }
    .col-num {
      width: 36px;
      font-family: ui-monospace, SFMono-Regular, monospace;
      font-weight: 700;
      font-size: 14px;
      color: #555555;
    }
    .song-title {
      font-size: 17px;
      font-weight: 800;
      line-height: 1.25;
    }
    .song-artist {
      font-size: 12px;
      color: #555555;
      margin-top: 1px;
    }
    .transition-note {
      font-size: 12px;
      font-style: italic;
      color: #222222;
      margin-top: 3px;
    }
    .col-key {
      width: 96px;
      font-family: ui-monospace, SFMono-Regular, monospace;
      font-weight: 800;
      font-size: 15px;
      text-align: right;
      white-space: nowrap;
    }
    .col-meta {
      width: 135px;
      font-family: ui-monospace, SFMono-Regular, monospace;
      font-size: 12px;
      color: #333333;
      text-align: right;
      white-space: nowrap;
    }
    .break-row {
      border-bottom: 1px dashed #999999;
    }
    .break-box {
      padding: 6px 10px;
      background: #f3f3f3;
      border: 1px dashed #777777;
      font-weight: 700;
      font-size: 13px;
      display: flex;
      justify-content: space-between;
      gap: 12px;
    }
    .break-note {
      font-weight: 400;
      color: #444444;
    }
    .footer {
      margin-top: 16px;
      font-size: 11px;
      color: #666666;
      display: flex;
      align-items: center;
      justify-content: flex-end;
      gap: 6px;
    }
    .footer svg {
      width: 14px;
      height: 14px;
      display: block;
    }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <div class="band-name">${escapeHtml(bandName)} · ${isEn ? 'Stage Sheet' : 'Sahne Kağıdı'}</div>
      <h1>${escapeHtml(setlist.name)}</h1>
      <div class="meta">${metaBits}</div>
    </div>
    <div class="brand-badge">
      ${PRINT_LOGO_SVG}
      <span>GrooveOn</span>
    </div>
  </div>
  <table>
    <tbody>
      ${rowsHtml || `<tr><td colspan="4">${isEn ? 'No songs in this setlist yet.' : 'Bu setlistte henüz şarkı yok.'}</td></tr>`}
    </tbody>
  </table>
  <div class="footer">${PRINT_LOGO_SVG}<span>${isEn ? 'Created with GrooveOn' : 'GrooveOn (SahneAkışı) ile oluşturuldu'}</span></div>
</body>
</html>`;
}
