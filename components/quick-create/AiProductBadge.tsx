'use client';

import {
  DraftParametersMap,
  GradingGrade,
  PARAMETER_LABELS,
  VERTICAL_LABELS,
} from '@/lib/quickCreate';

interface AiProductBadgeProps {
  grade: GradingGrade | null;
  gradeLabel?: string | null;
  conditionNotes?: string | null;
  vertical?: string | null;
  parameters: DraftParametersMap;
  needsCheck: string[];
  compact?: boolean;
}

const GRADE_STYLES: Record<
  GradingGrade,
  { badge: string; dot: string; text: string }
> = {
  A: {
    badge: 'bg-emerald-50 text-emerald-800 border-emerald-200/90',
    dot: 'bg-emerald-500',
    text: 'Grade A',
  },
  B: {
    badge: 'bg-sky-50 text-sky-800 border-sky-200/90',
    dot: 'bg-sky-500',
    text: 'Grade B',
  },
  C: {
    badge: 'bg-amber-50 text-amber-800 border-amber-200/90',
    dot: 'bg-amber-500',
    text: 'Grade C',
  },
};

export default function AiProductBadge({
  grade,
  gradeLabel,
  conditionNotes,
  vertical,
  parameters,
  needsCheck,
  compact = false,
}: AiProductBadgeProps) {
  const gradeStyle = grade ? GRADE_STYLES[grade] : null;
  const verticalLabel = vertical ? VERTICAL_LABELS[vertical] || vertical : null;

  const paramEntries = Object.entries(parameters).filter(
    ([, item]) => item && item.value !== null && String(item.value).trim() !== ''
  );

  const missingCheckLabels = needsCheck
    .filter((key) => key !== 'price')
    .filter((key) => {
      const p = parameters[key];
      return !p || p.value === null || String(p.value).trim() === '' || p.confidence !== 'verified';
    });

  return (
    <div className="space-y-2">
      {/* Row 1: Grading + Vertical */}
      <div className="flex flex-wrap items-center gap-1.5">
        {gradeStyle && (
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-extrabold tracking-tight ${gradeStyle.badge}`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${gradeStyle.dot}`} />
            {gradeLabel || gradeStyle.text}
          </span>
        )}
        {verticalLabel && (
          <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
            {verticalLabel}
          </span>
        )}
        {missingCheckLabels.length > 0 && (
          <span className="inline-flex items-center gap-1 rounded-full border border-amber-300/90 bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">
            Ke kontrole ({missingCheckLabels.length})
          </span>
        )}
      </div>

      {/* Condition notes */}
      {!compact && conditionNotes && (
        <p className="text-xs leading-relaxed text-slate-600">{conditionNotes}</p>
      )}

      {/* Parameter pills */}
      {paramEntries.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {paramEntries.map(([key, item]) => {
            const label = PARAMETER_LABELS[key] || key;
            const isVerified = item.confidence === 'verified';
            const displayValue =
              key === 'quantity' ? `${item.value} ks` : String(item.value);

            return (
              <span
                key={key}
                title={isVerified ? 'Přečteno z fotky / hlasovky' : 'Odhad AI – ověřte'}
                className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[11px] font-semibold ${
                  isVerified
                    ? 'border-slate-200/90 bg-white text-slate-800'
                    : 'border-amber-200/90 bg-amber-50/70 text-amber-900'
                }`}
              >
                <span className="text-slate-400 font-medium">{label}:</span>
                <span>{displayValue}</span>
              </span>
            );
          })}
        </div>
      )}
    </div>
  );
}
