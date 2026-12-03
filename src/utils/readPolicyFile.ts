/**
 * Reads the text of a policy file the lot owner picks (PDF or .txt) entirely in the browser:
 * the file is never sent to the server, and the text then goes through the same clause split as a paste.
 */

export const POLICY_FILE_LIMITS = {
  pdfMaxBytes: 5 * 1024 * 1024,
  txtMaxBytes: 1024 * 1024,
  pdfMaxPages: 20,
  // Below this many characters per page the PDF is almost surely a scan (images, no text layer).
  minCharsPerPage: 30,
} as const;

/** A file the page cannot read; `message` is shown to the lot owner as is. */
export class PolicyFileError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PolicyFileError';
  }
}

export const POLICY_FILE_ACCEPT = '.pdf,.txt,application/pdf,text/plain';

/** True when the file is read as a PDF (its text then gets the PDF-only repairs of the clause split). */
export const isPolicyPdf = (file: File) => file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
const isTxt = (file: File) => file.type === 'text/plain' || /\.txt$/i.test(file.name);

/** Reads a File into bytes; jsdom and older browsers lack `File.arrayBuffer`, so fall back to FileReader. */
const readBytes = (file: File): Promise<ArrayBuffer> =>
  typeof file.arrayBuffer === 'function'
    ? file.arrayBuffer()
    : new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as ArrayBuffer);
        reader.onerror = () => reject(reader.error);
        reader.readAsArrayBuffer(file);
      });

/** Returns the plain text of a PDF or .txt policy file, or throws a PolicyFileError with a Vietnamese message. */
export const readPolicyFile = async (file: File): Promise<string> => {
  if (isPolicyPdf(file)) return readPdf(file);
  if (isTxt(file)) {
    if (file.size > POLICY_FILE_LIMITS.txtMaxBytes) throw new PolicyFileError('File .txt quá lớn (tối đa 1 MB).');
    return decodeText(new Uint8Array(await readBytes(file)));
  }
  throw new PolicyFileError('Chỉ hỗ trợ file PDF hoặc .txt. Với file Word, hãy mở file, sao chép nội dung rồi dán vào ô Hoặc dán nội dung.');
};

/**
 * Decodes a .txt file: UTF-16 (Notepad's "Unicode") by its byte order mark, otherwise strict UTF-8, so a file
 * saved in an old Vietnamese code page (Windows-1258, TCVN3) is refused instead of shown as broken letters.
 */
const decodeText = (bytes: Uint8Array): string => {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes.subarray(2));
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes.subarray(2));
  const body = bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf ? bytes.subarray(3) : bytes;
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(body);
  } catch {
    throw new PolicyFileError('File .txt không phải mã UTF-8. Hãy lưu lại file dạng UTF-8 rồi tải lên.');
  }
};

interface PdfTextItem {
  str?: string;
  hasEOL?: boolean;
  transform?: number[];
}

/** Rebuilds the lines of one page from pdf.js text items (a new line when the item says so or the baseline moves). */
export const pageItemsToText = (items: PdfTextItem[]): string => {
  let text = '';
  let lastY: number | null = null;
  for (const item of items) {
    if (typeof item.str !== 'string') continue;
    const y = item.transform?.[5] ?? null;
    if (lastY !== null && y !== null && Math.abs(y - lastY) > 2 && text && !text.endsWith('\n')) text += '\n';
    text += item.str;
    if (item.hasEOL) text += '\n';
    if (y !== null) lastY = y;
  }
  return text;
};

const PDF_READER_ERROR = 'Không tải được bộ đọc PDF. Vui lòng tải lại trang hoặc dán nội dung thủ công.';
// pdf.js errors that mean the file itself cannot be read
const PDF_FILE_ERRORS = new Set(['InvalidPDFException', 'FormatError', 'UnknownErrorException', 'ResponseException']);

const readPdf = async (file: File): Promise<string> => {
  if (file.size > POLICY_FILE_LIMITS.pdfMaxBytes) throw new PolicyFileError('File PDF quá lớn (tối đa 5 MB).');
  const data = new Uint8Array(await readBytes(file));
  // Check the signature rather than trusting the extension or the browser's MIME type.
  if (String.fromCharCode(...data.slice(0, 5)) !== '%PDF-') {
    throw new PolicyFileError('File không phải PDF hợp lệ.');
  }

  // Loaded only when a PDF is picked, so the rest of the app does not carry pdf.js. A failed download (offline,
  // a new deploy replaced the hashed chunk) is not the file's fault, so it gets its own message.
  let pdfjs: typeof import('pdfjs-dist');
  try {
    const [lib, worker] = await Promise.all([import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?url')]);
    pdfjs = lib;
    pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  } catch {
    throw new PolicyFileError(PDF_READER_ERROR);
  }

  // pdf.js only reads text here: no rendering, no scripting (its viewer's JS support is off by default).
  const task = pdfjs.getDocument({ data });
  let doc;
  try {
    doc = await task.promise;
  } catch (err) {
    void task.destroy();
    const { name, message } = (err ?? {}) as { name?: string; message?: string };
    if (name === 'PasswordException') {
      throw new PolicyFileError('File PDF có mật khẩu. Hãy bỏ mật khẩu rồi tải lại.');
    }
    // The worker script did not load (pdf.js then tries a "fake worker", which fails the same way)
    if (!PDF_FILE_ERRORS.has(name ?? '') && /worker/i.test(message ?? '')) throw new PolicyFileError(PDF_READER_ERROR);
    throw new PolicyFileError('Không đọc được file PDF này. File có thể bị hỏng.');
  }

  try {
    if (doc.numPages > POLICY_FILE_LIMITS.pdfMaxPages) {
      throw new PolicyFileError(`File PDF quá dài (tối đa ${POLICY_FILE_LIMITS.pdfMaxPages} trang).`);
    }
    const pages: string[] = [];
    for (let n = 1; n <= doc.numPages; n++) {
      const page = await doc.getPage(n);
      const content = await page.getTextContent();
      pages.push(pageItemsToText(content.items as PdfTextItem[]).replace(/\n+$/, ''));
    }
    const text = pages.join('\n').replace(/[ \t]+\n/g, '\n').trim();
    if (text.replace(/\s/g, '').length < POLICY_FILE_LIMITS.minCharsPerPage * doc.numPages) {
      throw new PolicyFileError(
        'Không tìm thấy chữ trong file PDF (có thể là ảnh scan). Hãy dùng PDF có chữ hoặc nhập nội dung thủ công.'
      );
    }
    return text;
  } finally {
    void task.destroy();
  }
};
