import React from 'react';
import type { PolicyClause } from '@/domain/entities/parking-policy.entity';
import { parsePolicyLine } from '@/utils/parkingPolicyText';

export { DEFAULT_PARKING_POLICY } from './defaultParkingPolicy';

/**
 * Policy text with `**bold**` and line breaks. Built from React elements only, so anything the lot owner
 * typed (including markup such as <script>) is shown as plain text and never interpreted.
 */
export const PolicyRichText: React.FC<{ text: string }> = ({ text }) => {
  const lines = (text ?? '').replace(/\r\n?/g, '\n').split('\n');
  return (
    <>
      {lines.map((line, lineIndex) => (
        <React.Fragment key={lineIndex}>
          {lineIndex > 0 && <br />}
          {parsePolicyLine(line).map((segment, i) =>
            segment.bold ? (
              <strong key={i} className="text-[var(--primary)] font-bold">
                {segment.text}
              </strong>
            ) : (
              <React.Fragment key={i}>{segment.text}</React.Fragment>
            )
          )}
        </React.Fragment>
      ))}
    </>
  );
};

/** Numbered policy clauses, as shown in the booking page's policy dialog and the owner's preview. */
export const ParkingPolicyContent: React.FC<{ clauses: PolicyClause[]; className?: string }> = ({ clauses, className = '' }) => (
  <ol className={`space-y-3.5 ${className}`} aria-label="Điều khoản chính sách bãi đỗ">
    {clauses.map((clause, index) => (
      <li
        key={index}
        className="p-3.5 rounded-xl bg-[var(--bg-surface-2)]/40 border border-[var(--border-main)] space-y-1.5"
      >
        <div className="flex items-center gap-2 font-bold text-[var(--text-main)] text-xs sm:text-sm">
          <span className="w-5 h-5 rounded-full bg-[var(--primary)] text-[var(--on-primary)] text-xs flex items-center justify-center shrink-0">
            {index + 1}
          </span>
          <span>{clause.title}</span>
        </div>
        <p className="text-[var(--text-muted)] text-xs leading-relaxed pl-7 break-words">
          <PolicyRichText text={clause.body} />
        </p>
      </li>
    ))}
  </ol>
);

export default ParkingPolicyContent;
