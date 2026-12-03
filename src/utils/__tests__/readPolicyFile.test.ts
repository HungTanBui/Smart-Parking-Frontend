import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// pdf.js itself is not run in jsdom: the tests drive readPolicyFile with a fake document.
const getDocumentMock = vi.fn();
vi.mock('pdfjs-dist', () => ({
  GlobalWorkerOptions: { workerSrc: '' },
  getDocument: (...args: unknown[]) => getDocumentMock(...args),
}));
vi.mock('pdfjs-dist/build/pdf.worker.min.mjs?url', () => ({ default: '/pdf.worker.min.mjs' }));

import { isPolicyPdf, pageItemsToText, POLICY_FILE_LIMITS, PolicyFileError, readPolicyFile } from '../readPolicyFile';

const pdfBytes = (extra = 'rest') => new TextEncoder().encode(`%PDF-1.7\n${extra}`);
const fileOf = (parts: BlobPart[], name: string, type: string) => new File(parts, name, { type });

/** A fake pdf.js loading task whose pages return the given lines as text items. */
const fakeTask = (pages: string[][]) => {
  const destroy = vi.fn().mockResolvedValue(undefined);
  const doc = {
    numPages: pages.length,
    getPage: vi.fn(async (n: number) => ({
      getTextContent: async () => ({
        items: pages[n - 1].map((str, i) => ({ str, hasEOL: true, transform: [1, 0, 0, 1, 0, 800 - i * 20] })),
      }),
    })),
  };
  return { task: { promise: Promise.resolve(doc), destroy }, destroy };
};

describe('readPolicyFile', () => {
  beforeEach(() => getDocumentMock.mockReset());
  afterEach(() => vi.clearAllMocks());

  it('reads a .txt file as UTF-8', async () => {
    const text = await readPolicyFile(fileOf(['Điều 1. Giờ mở cửa\nMở 24/7.'], 'noi-quy.txt', 'text/plain'));
    expect(text).toBe('Điều 1. Giờ mở cửa\nMở 24/7.');
  });

  it('refuses other file types, a too large .txt and a too large PDF', async () => {
    await expect(readPolicyFile(fileOf(['x'], 'noi-quy.docx', 'application/msword'))).rejects.toThrow(/Chỉ hỗ trợ file PDF hoặc .txt/);
    const bigTxt = fileOf([new Uint8Array(POLICY_FILE_LIMITS.txtMaxBytes + 1)], 'a.txt', 'text/plain');
    await expect(readPolicyFile(bigTxt)).rejects.toThrow('File .txt quá lớn (tối đa 1 MB).');
    const bigPdf = fileOf([new Uint8Array(POLICY_FILE_LIMITS.pdfMaxBytes + 1)], 'a.pdf', 'application/pdf');
    await expect(readPolicyFile(bigPdf)).rejects.toThrow('File PDF quá lớn (tối đa 5 MB).');
    expect(getDocumentMock).not.toHaveBeenCalled();
  });

  it('checks the %PDF- signature instead of trusting the extension', async () => {
    const fake = fileOf(['<html><script>alert(1)</script>'], 'noi-quy.pdf', 'application/pdf');
    await expect(readPolicyFile(fake)).rejects.toThrow('File không phải PDF hợp lệ.');
    expect(getDocumentMock).not.toHaveBeenCalled();
  });

  it('returns the text of every page, one line per text line', async () => {
    const { task, destroy } = fakeTask([
      ['NỘI QUY BÃI XE A', 'Điều 1. Giờ hoạt động', 'Bãi mở cửa 24/7 cho mọi khách hàng gửi xe.'],
      ['Điều 2. Hàng cấm', 'Không mang chất cháy nổ vào trong khu vực bãi xe.'],
    ]);
    getDocumentMock.mockReturnValue(task);

    const text = await readPolicyFile(fileOf([pdfBytes()], 'noi-quy.pdf', 'application/pdf'));

    expect(text).toBe(
      'NỘI QUY BÃI XE A\nĐiều 1. Giờ hoạt động\nBãi mở cửa 24/7 cho mọi khách hàng gửi xe.\n' +
        'Điều 2. Hàng cấm\nKhông mang chất cháy nổ vào trong khu vực bãi xe.'
    );
    expect(getDocumentMock).toHaveBeenCalledWith({ data: expect.any(Uint8Array) });
    expect(destroy).toHaveBeenCalled();
  });

  it('reports a scanned PDF (no text layer), a PDF with too many pages and a password', async () => {
    getDocumentMock.mockReturnValueOnce(fakeTask([[''], ['  ']]).task);
    await expect(readPolicyFile(fileOf([pdfBytes()], 'scan.pdf', 'application/pdf'))).rejects.toThrow(/ảnh scan/);

    getDocumentMock.mockReturnValueOnce(fakeTask(Array.from({ length: POLICY_FILE_LIMITS.pdfMaxPages + 1 }, () => ['x'])).task);
    await expect(readPolicyFile(fileOf([pdfBytes()], 'long.pdf', 'application/pdf'))).rejects.toThrow(/tối đa 20 trang/);

    const passwordError = Object.assign(new Error('needs password'), { name: 'PasswordException' });
    const rejected = Promise.reject(passwordError);
    rejected.catch(() => undefined);
    getDocumentMock.mockReturnValueOnce({ promise: rejected, destroy: vi.fn().mockResolvedValue(undefined) });
    await expect(readPolicyFile(fileOf([pdfBytes()], 'locked.pdf', 'application/pdf'))).rejects.toThrow(/có mật khẩu/);
  });

  it('reads a UTF-16 .txt (Notepad "Unicode") by its byte order mark, and a UTF-8 file with a BOM', async () => {
    const text = 'NỘI QUY\r\nĐiều 1. Tốc độ\r\nChạy chậm.';
    const utf16le = new Uint8Array([0xff, 0xfe, ...Array.from(text).flatMap((ch) => [ch.charCodeAt(0) & 0xff, ch.charCodeAt(0) >> 8])]);
    expect(await readPolicyFile(fileOf([utf16le], 'le.txt', 'text/plain'))).toBe(text);
    const utf16be = new Uint8Array([0xfe, 0xff, ...Array.from(text).flatMap((ch) => [ch.charCodeAt(0) >> 8, ch.charCodeAt(0) & 0xff])]);
    expect(await readPolicyFile(fileOf([utf16be], 'be.txt', 'text/plain'))).toBe(text);
    const utf8bom = new Uint8Array([0xef, 0xbb, 0xbf, ...new TextEncoder().encode(text)]);
    expect(await readPolicyFile(fileOf([utf8bom], 'bom.txt', 'text/plain'))).toBe(text);
  });

  it('refuses a .txt saved in an old code page (Windows-1258) instead of showing broken letters', async () => {
    // "Nội quy" in Windows-1258: bytes that are not valid UTF-8
    const cp1258 = new Uint8Array([0x4e, 0xf4, 0xf2, 0x69, 0x20, 0x71, 0x75, 0x79]);
    await expect(readPolicyFile(fileOf([cp1258], 'cu.txt', 'text/plain'))).rejects.toThrow(
      'File .txt không phải mã UTF-8. Hãy lưu lại file dạng UTF-8 rồi tải lên.'
    );
  });

  it('tells a PDF reader that failed to load apart from a damaged file', async () => {
    const failWith = (error: Error) => {
      const rejected = Promise.reject(error);
      rejected.catch(() => undefined);
      getDocumentMock.mockReturnValueOnce({ promise: rejected, destroy: vi.fn().mockResolvedValue(undefined) });
    };
    failWith(new Error('Setting up fake worker failed: "Failed to fetch dynamically imported module".'));
    await expect(readPolicyFile(fileOf([pdfBytes()], 'a.pdf', 'application/pdf'))).rejects.toThrow(
      'Không tải được bộ đọc PDF. Vui lòng tải lại trang hoặc dán nội dung thủ công.'
    );
    failWith(Object.assign(new Error('Invalid PDF structure.'), { name: 'InvalidPDFException' }));
    await expect(readPolicyFile(fileOf([pdfBytes()], 'b.pdf', 'application/pdf'))).rejects.toThrow(/File có thể bị hỏng/);
  });

  it('every refusal is a PolicyFileError, so the page can show its message as is', async () => {
    await expect(readPolicyFile(fileOf(['x'], 'a.png', 'image/png'))).rejects.toBeInstanceOf(PolicyFileError);
  });

  it('falls back to FileReader when File.arrayBuffer is unavailable, detects extensions without MIME, and handles null pdf errors', async () => {
    expect(isPolicyPdf(fileOf([], 'DOC.PDF', ''))).toBe(true);

    const legacyTxt = fileOf(['Điều 1. Nội dung'], 'PLAIN.TXT', '');
    Object.defineProperty(legacyTxt, 'arrayBuffer', { value: undefined });
    expect(await readPolicyFile(legacyTxt)).toBe('Điều 1. Nội dung');

    const rejected = Promise.reject(null);
    rejected.catch(() => undefined);
    getDocumentMock.mockReturnValueOnce({ promise: rejected, destroy: vi.fn().mockResolvedValue(undefined) });
    await expect(readPolicyFile(fileOf([pdfBytes()], 'broken.pdf', ''))).rejects.toThrow(/File có thể bị hỏng/);
  });
});

describe('pageItemsToText', () => {
  it('starts a new line when the baseline moves even without hasEOL, and skips marked-content items', () => {
    expect(
      pageItemsToText([
        { str: 'Mở đầu ' },
        { str: 'Điều 1.', transform: [1, 0, 0, 1, 0, 700] },
        { str: ' Giờ mở cửa', transform: [1, 0, 0, 1, 40, 700] },
        {},
        { str: 'Mở 24/7.', transform: [1, 0, 0, 1, 0, 680] },
      ])
    ).toBe('Mở đầu Điều 1. Giờ mở cửa\nMở 24/7.');
  });
});
