import type { PolicyClause } from '@/domain/entities/parking-policy.entity';

/** A piece of one policy line: plain text or a `**bold**` run. */
export interface PolicyTextSegment {
  text: string;
  bold: boolean;
}

const BOLD_RE = /\*\*(.+?)\*\*/g;

/** Splits one line on `**bold**` markers; an unmatched `**` stays as literal text. */
export const parsePolicyLine = (line: string): PolicyTextSegment[] => {
  const segments: PolicyTextSegment[] = [];
  let last = 0;
  for (const match of line.matchAll(BOLD_RE)) {
    const start = match.index ?? 0;
    if (start > last) segments.push({ text: line.slice(last, start), bold: false });
    segments.push({ text: match[1], bold: true });
    last = start + match[0].length;
  }
  if (last < line.length) segments.push({ text: line.slice(last), bold: false });
  return segments;
};

// Control characters the server rejects (everything below U+0020 except \t and \n, plus DEL).
// eslint-disable-next-line no-control-regex
const CONTROL_CHARS_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

/** True when the text holds a character the server refuses (\n and \t are allowed). */
export const hasControlChars = (text: string): boolean => {
  CONTROL_CHARS_RE.lastIndex = 0;
  return CONTROL_CHARS_RE.test(text);
};

/** How the text reached the page; PDF text needs repairs that would damage typed or pasted text. */
export interface PolicyParseOptions {
  /** Text extracted from a PDF: page footers are dropped, page-width wraps joined, lost bullets restored. */
  fromPdf?: boolean;
}

// Invisible characters that PDF/Word copies carry (zero-width space/joiners, BOM, soft hyphen).
const INVISIBLE_RE = /[​-‍﻿­]/g;

/** Same text in one form: NFC (a decomposed "Điều" must still match), no invisible characters, "Ð" (Eth) read as "Đ". */
const normalizeText = (text: string): string =>
  (text ?? '')
    .normalize('NFC')
    .replace(/\r\n?/g, '\n')
    .replace(INVISIBLE_RE, '')
    .replace(/Ð/g, 'Đ')
    .replace(CONTROL_CHARS_RE, '')
    .trim();

// A clause starts on a line such as "Điều 1", "Điều 1.", "Điều 1:", "1.", "1)", "1.Tốc độ", "I." or "IV)".
// The number must be followed by a space, the end of line or (after the dot) a capital letter, so "1.5 km/h"
// and "10.000 đ" are not taken for headings. "Điều" is matched in any letter case.
const DIEU_HEADING_RE =
  /^\s*(?:[Đđ][Ii][Ềề][Uu]|[Dd][Ii][Ee][Uu])\s+(?:\d{1,3}|[IVXLC]{1,7})(?:\s*[.:)\-–]?(?=\s|$)|\s*[.:)\-–](?=\p{Lu}))\s*(.*)$/u;
const NUMBER_HEADING_RE = /^\s*\d{1,3}\s*[.)](?=\s|$|\p{Lu})\s*(.*)$/u;
const ROMAN_HEADING_RE = /^\s*([IVXLC]{1,7})\s*[.)](?=\s|$)\s*(.*)$/u;

const ROMAN_VALUES: Record<string, number> = { I: 1, V: 5, X: 10, L: 50, C: 100 };

/** "IV" → 4; only used to check that Roman headings run I, II, III… */
const romanToInt = (roman: string): number => {
  let total = 0;
  for (let i = 0; i < roman.length; i++) {
    const value = ROMAN_VALUES[roman[i]];
    const next = ROMAN_VALUES[roman[i + 1]] ?? 0;
    total += value < next ? -value : value;
  }
  return total;
};

type HeadingKind = 'dieu' | 'number' | 'roman';

interface HeadingCandidate {
  kind: HeadingKind;
  /** Text after the number on the same line ("" when the number stands alone). */
  title: string;
  /** Value of a Roman numeral, to tell "I., II., III." apart from a lone letter such as "C.". */
  roman?: number;
}

/** What a line would be as a heading, before the document's main numbering style is known. */
const headingCandidate = (line: string): HeadingCandidate | null => {
  const dieu = DIEU_HEADING_RE.exec(line);
  if (dieu) return { kind: 'dieu', title: dieu[1] ?? '' };
  const number = NUMBER_HEADING_RE.exec(line);
  if (number) return { kind: 'number', title: number[1] ?? '' };
  const roman = ROMAN_HEADING_RE.exec(line);
  if (roman) return { kind: 'roman', title: roman[2] ?? '', roman: romanToInt(roman[1]) };
  return null;
};

/**
 * Indexes of the lines that start a clause. Only the document's main numbering style counts, so a list
 * inside a clause stays in its body: with any "Điều N" only "Điều" lines start a clause; Roman numerals only
 * when they run I, II, III… (a lone "C." is a letter); otherwise "1." / "1)" lines.
 */
const headingLines = (candidates: (HeadingCandidate | null)[]): Set<number> => {
  if (candidates.some((c) => c?.kind === 'dieu')) {
    return new Set(candidates.flatMap((c, i) => (c?.kind === 'dieu' ? [i] : [])));
  }
  const roman = new Set<number>();
  let expected = 1;
  candidates.forEach((c, i) => {
    if (c?.kind === 'roman' && c.roman === expected) {
      roman.add(i);
      expected++;
    }
  });
  const numbers = candidates.flatMap((c, i) => (c?.kind === 'number' ? [i] : []));
  if (roman.size >= 2 || (roman.size === 1 && numbers.length === 0)) return roman;
  return new Set(numbers);
};

const SHORT_TITLE_WORDS = 6;

/**
 * A clause written on one line ("1. Xe ra vào bãi phải đi chậm dưới 5 km/h.") has no body. "Tốc độ: tối đa
 * 5 km/h." splits at the colon; any other line becomes the body, and its first few words the title.
 */
const fillEmptyBody = (clause: PolicyClause): PolicyClause => {
  if (clause.body || !clause.title) return clause;
  // A space after the colon, so a time such as "6:00" is not cut
  const colon = /^(.{1,80}?):\s+(\S.*)$/u.exec(clause.title);
  if (colon) return { title: colon[1].trim(), body: colon[2].trim() };
  const title = clause.title
    .split(/\s+/)
    .slice(0, SHORT_TITLE_WORDS)
    .join(' ')
    .replace(/[\s.,;:!?…]+$/u, '');
  return { title, body: clause.title };
};

/** Turns the lines of one clause into a clause: first non-empty line is the title, the rest the body. */
const toClause = (heading: string | null, lines: string[], fromPdf: boolean): PolicyClause => {
  const rest = [...lines];
  let title = heading?.trim() ?? '';
  if (!title) {
    while (rest.length > 0 && !rest[0].trim()) rest.shift();
    title = (rest.shift() ?? '').trim();
  }
  let bodyLines = rest.map((l) => l.trim()).filter(Boolean);
  if (fromPdf) bodyLines = markListRuns(unwrapLines(bodyLines));
  return fillEmptyBody({ title, body: bodyLines.join('\n').trim() });
};

// A line that ends a sentence, or a line that starts a list item, is a real line break.
const SENTENCE_END_RE = /[.!?:;…)"'”»]$/u;
const LIST_ITEM_RE = /^(?:[-•*+–]\s|[a-zđ]\)\s|\d{1,3}[.)]\s)/iu;
const LOWERCASE_START_RE = /^\p{Ll}/u;
// The last word of a sentence pushed to the next line ("…hoàn 100% vào ví" + "SPACEIN.")
const LAST_WORD_RE = /^\S+[.!?…]$/u;

// A line shorter than this share of the block's longest line ended on purpose (a list item, a short
// note), not because the PDF ran out of page width.
const WRAPPED_LINE_RATIO = 0.6;
const WRAPPED_LINE_MIN = 40;

/**
 * Joins lines that a PDF wrapped at the page width ("…Khách đặt chỗ" + "trước được ưu tiên…") back into one
 * line. Only a long line can have been wrapped, and only when it stops mid-sentence and the next line goes on
 * in lower case or is a sentence's last word (or the long line ends with a comma); a short line, a list item
 * or a new sentence stays apart.
 */
const unwrapLines = (lines: string[]): string[] => {
  const longest = Math.max(0, ...lines.map((l) => l.length));
  const wrapAt = Math.max(WRAPPED_LINE_MIN, Math.floor(longest * WRAPPED_LINE_RATIO));
  const out: string[] = [];
  let prevRaw = '';
  for (const line of lines) {
    const prev = out.length > 0 ? out[out.length - 1] : null;
    const continues =
      prev !== null &&
      (prev.endsWith(',') || (!SENTENCE_END_RE.test(prev) && (LOWERCASE_START_RE.test(line) || LAST_WORD_RE.test(line))));
    if (prev && line && prevRaw.length >= wrapAt && continues && !LIST_ITEM_RE.test(line)) {
      out[out.length - 1] = `${prev} ${line}`;
    } else {
      out.push(line);
    }
    prevRaw = line;
  }
  return out;
};

const LIST_RUN_MAX = 80;

/**
 * PDF text loses the bullet glyphs of a list, leaving short lines without a full stop one under the other.
 * A run of at least two such lines gets "- " back so it still reads as a list. A line going on in lower case
 * ("Áp dụng từ" / "ngày 17/11/2026") continues a sentence, so it is not a list item.
 */
const markListRuns = (lines: string[]): string[] => {
  const isItem = (l: string) =>
    l.length > 0 && l.length <= LIST_RUN_MAX && !SENTENCE_END_RE.test(l) && !LIST_ITEM_RE.test(l) && !LOWERCASE_START_RE.test(l);
  const out = [...lines];
  let i = 0;
  while (i < out.length) {
    let j = i;
    while (j < out.length && isItem(out[j])) j++;
    if (j - i >= 2) for (let k = i; k < j; k++) out[k] = `- ${out[k]}`;
    i = Math.max(j, i + 1);
  }
  return out;
};

// Page numbers a PDF repeats on every page ("Trang 1/2", "Page 3", "2").
const PAGE_FOOTER_RE = /^\s*(?:(?:trang|page)\s+\d{1,4}(?:\s*(?:\/|of|trên)\s*\d{1,4})?|\d{1,4})\s*$/iu;

// "Ngày 17 tháng 11 năm 2026" / "TP. HCM, ngày 17/11/2026": the date under a signature, not a rule.
// The whole line must be the date (an optional place before a comma), so a rule that mentions a date stays.
const SIGNATURE_DATE_RE =
  /^\s*(?:[^,]{1,40},\s*)?ngày\s+\d{1,2}(?:\s+tháng\s+\d{1,2}\s+năm\s+\d{4}|\s*\/\s*\d{1,2}\s*\/\s*\d{4})\s*$/iu;
// Who signs: "TM. BAN QUẢN LÝ", "Giám đốc", "Ban quản lý Bãi xe ngầm C", "Người ký"…
const SIGNER_TITLE_RE = /^(?:TM\.|KT\.|Q\.|Giám đốc|Phó giám đốc|Trưởng ban|Ban quản lý|Ban điều hành|Người ký|Quản lý bãi)/iu;
const SIGNED_NOTE_RE = /^\(?\s*(?:đã ký|ký(?:,)? ghi rõ họ tên|ký tên)[^()]*\)?$/iu;
// "Nguyễn Văn A": 2 to 5 capitalised words, accepted only right under a signer title
const PERSON_NAME_RE = /^\p{Lu}\p{Ll}*(?:\s+\p{Lu}\p{Ll}*){1,4}$/u;
const SIGNATURE_MAX_LINES = 6;
const SIGNER_LINE_MAX = 60;

/** "GIÁM ĐỐC", "TM. BAN QUẢN LÝ" or a line starting with a signer title; never a sentence. */
const isSignerTitle = (line: string): boolean => {
  if (!line || line.length > SIGNER_LINE_MAX || SENTENCE_END_RE.test(line)) return false;
  const allCaps = /\p{Lu}.*\p{Lu}/u.test(line) && !/\p{Ll}/u.test(line) && !/\d/.test(line);
  return allCaps || SIGNER_TITLE_RE.test(line);
};

/** One line of a signature block: a signer title, "(Đã ký)", or a name right under one of them. */
const isSignerLine = (line: string, above: string): boolean =>
  isSignerTitle(line) ||
  SIGNED_NOTE_RE.test(line) ||
  (line.length <= 40 && PERSON_NAME_RE.test(line) && (isSignerTitle(above) || SIGNED_NOTE_RE.test(above)));

/**
 * Removes a trailing signature: a block at the very end made of one stand-alone date line and at least one
 * signer line ("GIÁM ĐỐC", "Nguyễn Văn A", "Ban quản lý …"), in any order. A date without a signer is kept
 * (it may end a rule such as "Áp dụng từ / ngày 17/11/2026"). Returns the kept lines and the dropped ones.
 */
const dropSignature = (lines: string[]): { lines: string[]; dropped: string[] } => {
  const trimmed = lines.map((l) => l.trim());
  let end = trimmed.length;
  while (end > 0 && !trimmed[end - 1]) end--;
  const block = trimmed.slice(0, end);
  const nonBlankAbove = (i: number) => {
    for (let k = i - 1; k >= 0; k--) if (block[k]) return block[k];
    return '';
  };

  let start = block.length;
  let dates = 0;
  let signers = 0;
  for (let i = block.length - 1, seen = 0; i >= 0 && seen < SIGNATURE_MAX_LINES; i--) {
    const line = block[i];
    if (!line) continue;
    seen++;
    if (dates === 0 && SIGNATURE_DATE_RE.test(line)) dates++;
    else if (isSignerLine(line, nonBlankAbove(i))) signers++;
    else break;
    start = i;
  }
  if (dates !== 1 || signers === 0) return { lines, dropped: [] };
  const kept = lines.slice(0, start);
  while (kept.length > 0 && !kept[kept.length - 1].trim()) kept.pop();
  return { lines: kept, dropped: block.slice(start).filter(Boolean) };
};

/**
 * Splits text pasted from a PDF/Word file into clauses. A new clause starts at a line beginning with
 * "1.", "1)", "Điều 1", "I."…; that line (without its number) is the title and the following lines the body.
 * Text before the first heading becomes its own clause. Without any heading the whole text is one clause.
 * This is only a guess: the lot owner reviews the result before saving.
 */
export const splitPolicyText = (text: string, options: PolicyParseOptions = {}): PolicyClause[] =>
  splitGroups(text, Boolean(options.fromPdf)).map((g) => toClause(g.heading, g.lines, Boolean(options.fromPdf)));

interface ClauseGroup {
  /** Title found on the numbered line ("" when the number stands alone); null for text before any number. */
  heading: string | null;
  lines: string[];
}

/** Cuts normalised text into groups, one per numbered heading, plus the text before the first one. */
const splitGroups = (text: string, fromPdf: boolean): ClauseGroup[] => {
  const normalized = normalizeText(text);
  if (!normalized) return [];

  const lines = normalized.split('\n').filter((line) => !(fromPdf && PAGE_FOOTER_RE.test(line)));
  const candidates = lines.map(headingCandidate);
  const headings = headingLines(candidates);

  const groups: ClauseGroup[] = [];
  let current: ClauseGroup = { heading: null, lines: [] };
  lines.forEach((line, i) => {
    if (headings.has(i)) {
      if (current.heading !== null || current.lines.some((l) => l.trim())) groups.push(current);
      current = { heading: candidates[i]?.title ?? '', lines: [] };
    } else {
      current.lines.push(line);
    }
  });
  if (current.heading !== null || current.lines.some((l) => l.trim())) groups.push(current);
  return groups;
};

/** Result of reading a whole pasted policy document. */
export interface PastedPolicy {
  /** The document's heading line ("NỘI QUY BÃI XE …"), or null when the text starts with a clause. */
  title: string | null;
  clauses: PolicyClause[];
  /** Intro lines between the heading and the first clause, left out so clause 1 of the file stays clause 1. */
  droppedIntro: string[];
  /** Closing signature lines ("GIÁM ĐỐC", "Nguyễn Văn A", "Ngày …") left out of the last clause. */
  droppedSignature: string[];
}

/**
 * Reads a whole policy pasted from a PDF/Word file: the heading line before the first clause becomes the
 * policy title, the other intro lines are left out (and reported) so the editor's numbering matches the
 * file, and a closing signature (signer + "Ngày … tháng … năm …") is dropped (and reported). Lines a PDF
 * wrapped are joined back only for text read from a PDF.
 */
export const parsePastedPolicy = (text: string, options: PolicyParseOptions = {}): PastedPolicy => {
  const fromPdf = Boolean(options.fromPdf);
  const groups = splitGroups(text, fromPdf);
  if (groups.length === 0) return { title: null, clauses: [], droppedIntro: [], droppedSignature: [] };

  let droppedSignature: string[] = [];
  const last = groups[groups.length - 1];
  if (groups.length > 1 || last.heading !== null) {
    const signature = dropSignature(last.lines);
    last.lines = signature.lines;
    droppedSignature = signature.dropped;
  }

  let title: string | null = null;
  let droppedIntro: string[] = [];
  const clauses: PolicyClause[] = [];
  groups.forEach((g, index) => {
    if (index === 0 && g.heading === null && groups.length > 1) {
      const lines = g.lines.map((l) => l.trim()).filter(Boolean);
      const [first, ...rest] = lines;
      if (first && first.length <= 200) {
        title = first;
        droppedIntro = (fromPdf ? unwrapLines(rest) : rest).filter(Boolean);
        return;
      }
    }
    clauses.push(toClause(g.heading, g.lines, fromPdf));
  });
  return { title, clauses, droppedIntro, droppedSignature };
};

const vietnamDate = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

/** "2026-11-16T18:30:00Z" → "17/11/2026" (or "17/11/2026 01:30" with time), in Vietnam time (UTC+7). */
export const formatPolicyDate = (iso: string | null | undefined, withTime = false): string => {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const p = Object.fromEntries(vietnamDate.formatToParts(date).map((part) => [part.type, part.value]));
  const day = `${p.day}/${p.month}/${p.year}`;
  return withTime ? `${day} ${p.hour}:${p.minute}` : day;
};
