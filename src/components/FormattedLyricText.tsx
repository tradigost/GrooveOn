import React from 'react';
import type { StyledTextSegment } from '../types';
import { STAGE_TEXT_COLORS } from '../utils/musicTheory';

interface FormattedLyricTextProps {
  segments?: StyledTextSegment[];
  fallbackText: string;
}

/**
 * Safely renders inline bold (`**...**`) and color (`{color:...}`) segments as JSX spans.
 */
export function FormattedLyricText({ segments, fallbackText }: FormattedLyricTextProps) {
  if (!segments || segments.length === 0) {
    return <>{fallbackText}</>;
  }

  return (
    <>
      {segments.map((seg, idx) => {
        const hex = seg.color ? STAGE_TEXT_COLORS[seg.color]?.hex : undefined;
        return (
          <span
            key={idx}
            className={seg.bold ? 'font-extrabold' : undefined}
            style={hex ? { color: hex } : undefined}
          >
            {seg.text}
          </span>
        );
      })}
    </>
  );
}
