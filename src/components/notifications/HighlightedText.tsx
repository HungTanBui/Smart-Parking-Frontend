import React from 'react';

/**
 * Renders the BE's `**key fact**` markers as <strong>. Only text nodes are produced, so no HTML
 * from the payload is ever interpreted; an odd marker count is shown literally rather than guessed.
 * Accent tokens keep >= 4.5:1 on every item background (light #00734c >= 4.79, dark #10B981 >= 5.22).
 */
export const HighlightedText: React.FC<{ text: string }> = ({ text }) => {
  const parts = text.split('**');
  if (parts.length === 1 || parts.length % 2 === 0) return <>{text}</>;
  return (
    <>
      {parts.map((part, i) =>
        i % 2 === 1 ? (
          <strong key={i} className="font-semibold text-[var(--primary-hover)] dark:text-[var(--primary)]">
            {part}
          </strong>
        ) : (
          <React.Fragment key={i}>{part}</React.Fragment>
        )
      )}
    </>
  );
};

export default HighlightedText;
