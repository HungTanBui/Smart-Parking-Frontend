import React from 'react';

export interface PriceReply {
  title: string;
  rows: string[];
  footer: string;
}

// shortcut: reads the server-composed sentence (PriceQuestion/LotTariff in the assistant service);
// any other wording falls back to plain text. Move to a structured field in ChatReply if the wording changes often.
const PRICE_REPLY = /^(?:Bảng giá (.+?)|(.+?) đang cùng bảng giá):\s*(.+?)\.\s+Ngoài ra,\s*(.+?)\.(?:\s+(\p{Lu}.*))?$/su;

export const parsePriceReply = (text: string): PriceReply | null => {
  const m = PRICE_REPLY.exec(text.trim());
  if (!m) return null;
  const rows = [...m[3].split(/;\s*/), ...m[4].split(/;\s*/)]
    .map((r) => r.trim())
    .filter(Boolean)
    .map((r) => r.charAt(0).toUpperCase() + r.slice(1));
  return { title: m[1] ?? m[2].replace(/ và /, ' · '), rows, footer: (m[5] ?? '').trim() };
};

// Amounts in bold so the eye finds the price first
const Amounts: React.FC<{ text: string }> = ({ text }) => (
  <>
    {text.split(/(\+?[\d.]+đ)/).map((part, i) =>
      /^\+?[\d.]+đ$/.test(part) ? (
        <strong key={i} className="text-[var(--primary)] font-bold whitespace-nowrap">{part}</strong>
      ) : (
        <React.Fragment key={i}>{part}</React.Fragment>
      )
    )}
  </>
);

export const NaviPriceCard: React.FC<{ price: PriceReply }> = ({ price }) => (
  <div className="space-y-2">
    <p className="font-semibold text-[var(--text-main)] flex items-center gap-1.5">
      <span>Bảng giá · {price.title}</span>
    </p>
    <ul className="rounded-[12px] border border-[var(--border-main)] bg-[var(--bg-surface)] divide-y divide-[var(--border-subtle)] overflow-hidden">
      {price.rows.map((row) => (
        <li key={row} className="px-3 py-1.5 text-[12.5px] leading-snug text-[var(--text-main)]">
          <Amounts text={row} />
        </li>
      ))}
    </ul>
    {price.footer && <p className="text-[12.5px] text-[var(--text-main)]">{price.footer}</p>}
  </div>
);
