import React from 'react';
import { WordAnalysis } from '../data/lexicon';
import { HoverSettings } from '../hooks/useStudyStore';

interface WordHoverCardProps {
  analysis: WordAnalysis | null;
  position: { x: number; y: number } | null;
  settings: HoverSettings;
}

export const WordHoverCard: React.FC<WordHoverCardProps> = ({
  analysis,
  position,
  settings,
}) => {
  if (!analysis || !position) return null;

  const hasAnyEnabled =
    settings.showStrong || settings.showParsing || settings.showMeaning;
  if (!hasAnyEnabled) return null;

  const cardWidth = 300;
  const padding = 12;
  const viewportW = typeof window !== 'undefined' ? window.innerWidth : 1200;
  const clampedLeft = Math.max(
    padding,
    Math.min(position.x - cardWidth / 2, viewportW - cardWidth - padding),
  );
  const showBelow = position.y < 180;

  return (
    <div
      role="tooltip"
      style={{
        left: `${clampedLeft}px`,
        top: showBelow ? `${position.y + 26}px` : `${position.y - 10}px`,
        transform: showBelow ? 'none' : 'translateY(-100%)',
        width: `${cardWidth}px`,
      }}
      className="fixed z-50 pointer-events-none rounded-md border border-[#D6CEBE] bg-[#FBF9F5] p-3 shadow-lg text-left"
    >
      <div className="flex items-baseline justify-between gap-2 pb-1.5 border-b border-[#E7E2D8]">
        <div className="flex items-baseline gap-2 min-w-0">
          <span className="font-greek text-base font-semibold text-[#1C1917] truncate">
            {analysis.polytonic}
          </span>
          {analysis.lemma && analysis.lemma !== analysis.polytonic && (
            <span className="font-greek text-xs text-[#78716C] truncate">
              ({analysis.lemma})
            </span>
          )}
        </div>
        {settings.showStrong && analysis.strongs !== '—' && (
          <span className="text-xs font-semibold text-[#1E3A8A] tabular-nums shrink-0">
            {analysis.strongs}
          </span>
        )}
      </div>

      <div className="mt-1.5 space-y-1">
        {settings.showMeaning && (
          <p className="text-xs font-medium text-[#1C1917] leading-snug">
            {analysis.meaningUk}
          </p>
        )}
        {settings.showParsing && (
          <p className="text-[11px] text-[#57534E] leading-snug">
            {analysis.parsingUk}
            {analysis.rmac !== '—' && (
              <span className="ml-1.5 text-[#78716C] font-mono text-[10px]">
                [{analysis.rmac}]
              </span>
            )}
          </p>
        )}
      </div>
    </div>
  );
};
