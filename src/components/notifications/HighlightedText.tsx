import React from 'react';

/**
 * Renders the BE's `**key fact**` markers as <strong>. Only text nodes are produced, so no HTML
 * from the payload is ever interpreted; an odd marker count is shown literally rather than guessed.
 */
export const HighlightedText: React.FC<{ text: string }> = ({ text }) => {
  const parts = text.split('**');
  if (parts.length === 1 || parts.length % 2 === 0) return <>{text}</>;
  return (
    <>
      {parts.map((part, i) =>
        i % 2 === 1 ? (
          <strong key={i} className="font-bold text-[var(--text-main)]">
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
