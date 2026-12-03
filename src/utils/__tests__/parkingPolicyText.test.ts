import { describe, expect, it } from 'vitest';
import { formatPolicyDate, hasControlChars, parsePastedPolicy, parsePolicyLine, splitPolicyText } from '../parkingPolicyText';

describe('parsePolicyLine', () => {
  it('splits **bold** runs and keeps an unmatched marker as text', () => {
    expect(parsePolicyLine('Đi **dưới 5 km/h** và **bật đèn**.')).toEqual([
      { text: 'Đi ', bold: false },
      { text: 'dưới 5 km/h', bold: true },
      { text: ' và ', bold: false },
      { text: 'bật đèn', bold: true },
      { text: '.', bold: false },
    ]);
    expect(parsePolicyLine('a ** b')).toEqual([{ text: 'a ** b', bold: false }]);
    expect(parsePolicyLine('')).toEqual([]);
  });
});

describe('splitPolicyText', () => {
  it('splits numbered lines "1." / "2)" into title + body', () => {
    const text = '1. Tốc độ\r\nDi chuyển dưới 5 km/h.\r\nBật đèn hazard.\r\n2) Khu vực đỗ\r\nĐỗ đúng ô.';
    expect(splitPolicyText(text)).toEqual([
      { title: 'Tốc độ', body: 'Di chuyển dưới 5 km/h.\nBật đèn hazard.' },
      { title: 'Khu vực đỗ', body: 'Đỗ đúng ô.' },
    ]);
  });

  it('understands "Điều 1", "Điều 2." and a heading alone on its line', () => {
    const text = 'Điều 1\nTốc độ\nDưới 5 km/h.\n\nĐiều 2. Hàng cấm\nKhông mang chất cháy nổ.\nĐIỀU 3: Phí\nTheo bảng giá.';
    expect(splitPolicyText(text)).toEqual([
      { title: 'Tốc độ', body: 'Dưới 5 km/h.' },
      { title: 'Hàng cấm', body: 'Không mang chất cháy nổ.' },
      { title: 'Phí', body: 'Theo bảng giá.' },
    ]);
  });

  it('understands Roman numerals and keeps text before the first heading as its own clause', () => {
    const text = 'NỘI QUY BÃI XE\nÁp dụng từ 01/12.\nI. Quy định chung\nGiữ trật tự.\nII. Thanh toán\nTrả tại cổng.';
    expect(splitPolicyText(text)).toEqual([
      { title: 'NỘI QUY BÃI XE', body: 'Áp dụng từ 01/12.' },
      { title: 'Quy định chung', body: 'Giữ trật tự.' },
      { title: 'Thanh toán', body: 'Trả tại cổng.' },
    ]);
  });

  it('does not take numbers inside sentences ("1.5 km", "10.000 đ") for headings', () => {
    const text = '1. Tốc độ\n1.5 km/h là tối đa.\n10.000 đ mỗi giờ.';
    expect(splitPolicyText(text)).toEqual([{ title: 'Tốc độ', body: '1.5 km/h là tối đa.\n10.000 đ mỗi giờ.' }]);
  });

  it('returns the whole text as one clause when no number is found', () => {
    expect(splitPolicyText('Nội quy\nGiữ trật tự trong bãi.\nKhông hút thuốc.')).toEqual([
      { title: 'Nội quy', body: 'Giữ trật tự trong bãi.\nKhông hút thuốc.' },
    ]);
    // A lone line is the content; its first words make the title the server requires
    expect(splitPolicyText('Chỉ một dòng nội dung.')).toEqual([{ title: 'Chỉ một dòng nội dung', body: 'Chỉ một dòng nội dung.' }]);
  });

  it('returns nothing for blank text and strips control characters', () => {
    expect(splitPolicyText('   \n  ')).toEqual([]);
    expect(splitPolicyText('1. A\u0007B\nC\u0000D')).toEqual([{ title: 'AB', body: 'CD' }]);
  });
});

describe('hasControlChars', () => {
  it('allows \n and \t only', () => {
    expect(hasControlChars('a\nb\tc')).toBe(false);
    expect(hasControlChars('a\u0001b')).toBe(true);
    // Twice on purpose: the shared global regex must not carry lastIndex between calls
    expect(hasControlChars('a\u0001b')).toBe(true);
  });
});

describe('formatPolicyDate', () => {
  it('shows the date in Vietnam time (UTC+7)', () => {
    expect(formatPolicyDate('2026-11-16T18:30:00Z')).toBe('17/11/2026');
    expect(formatPolicyDate('2026-11-16T18:30:00Z', true)).toBe('17/11/2026 01:30');
    expect(formatPolicyDate(null)).toBe('');
    expect(formatPolicyDate('not a date')).toBe('');
  });
});

describe('parsePastedPolicy', () => {
  // As copied from a PDF viewer: page-width line wraps, a two-line intro and a signature at the end.
  const pdfText = [
    'NỘI QUY BÃI XE NGẦM C',
    'Áp dụng cho mọi khách hàng gửi xe ô tô tại tầng hầm tòa nhà SPACEIN Tower, 12 Lê',
    'Duẩn, Quận 1',
    'Điều 1. Giờ hoạt động',
    'Bãi xe mở cửa 24/7. Xe ra vào bằng nhận diện biển số tự động tại barrier. Khách đặt chỗ',
    'trước được ưu tiên làn vào riêng.',
    'Điều 2. Kích thước và loại xe',
    'Chỉ nhận ô tô con có chiều cao dưới 2,1 m.',
    '- Không nhận xe máy',
    '- Không nhận xe tải',
    'Điều 3. Sự cố và liên hệ',
    'Liên hệ nhân viên trực qua nút hỗ trợ trên ứng dụng hoặc hotline in tại lối thang',
    'máy.',
    'Ban quản lý Bãi xe ngầm C',
    'Ngày 17 tháng 11 năm 2026',
  ].join('\r\n');

  it('takes the heading line as the title, leaves the intro out (reported) and joins wrapped lines', () => {
    const result = parsePastedPolicy(pdfText, { fromPdf: true });
    expect(result.title).toBe('NỘI QUY BÃI XE NGẦM C');
    // Clause 1 of the file is clause 1 of the editor
    expect(result.clauses.map((c) => c.title)).toEqual(['Giờ hoạt động', 'Kích thước và loại xe', 'Sự cố và liên hệ']);
    // "Duẩn" starts with a capital, so it is not taken for the rest of the line above (the notice joins them anyway)
    expect(result.droppedIntro).toEqual([
      'Áp dụng cho mọi khách hàng gửi xe ô tô tại tầng hầm tòa nhà SPACEIN Tower, 12 Lê',
      'Duẩn, Quận 1',
    ]);
    expect(result.clauses[0].body).toBe(
      'Bãi xe mở cửa 24/7. Xe ra vào bằng nhận diện biển số tự động tại barrier. Khách đặt chỗ trước được ưu tiên làn vào riêng.'
    );
    // A sentence end and list items keep their own lines
    expect(result.clauses[1].body).toBe('Chỉ nhận ô tô con có chiều cao dưới 2,1 m.\n- Không nhận xe máy\n- Không nhận xe tải');
  });

  it('drops the closing signature (signer + date) from the last clause', () => {
    const result = parsePastedPolicy(pdfText, { fromPdf: true });
    expect(result.clauses.at(-1)!.body).toBe('Liên hệ nhân viên trực qua nút hỗ trợ trên ứng dụng hoặc hotline in tại lối thang máy.');
    expect(result.droppedSignature).toEqual(['Ban quản lý Bãi xe ngầm C', 'Ngày 17 tháng 11 năm 2026']);
  });

  it('has no title when the text starts with a clause, and only a title line before it gives no intro clause', () => {
    expect(parsePastedPolicy('Điều 1. A\nNội dung A.\nĐiều 2. B\nNội dung B.')).toEqual({
      title: null,
      clauses: [
        { title: 'A', body: 'Nội dung A.' },
        { title: 'B', body: 'Nội dung B.' },
      ],
      droppedIntro: [],
      droppedSignature: [],
    });
    expect(parsePastedPolicy('NỘI QUY\n1. A\nNội dung.').title).toBe('NỘI QUY');
    expect(parsePastedPolicy('NỘI QUY\n1. A\nNội dung.').clauses).toEqual([{ title: 'A', body: 'Nội dung.' }]);
  });

  it('drops a signature dated "TP. Hồ Chí Minh, ngày 18/11/2026" (a dot in the place name)', () => {
    const r = parsePastedPolicy('Điều 1. A\nNội dung A.\nBan quản lý toà nhà SPACEIN\nTP. Hồ Chí Minh, ngày 18/11/2026');
    expect(r.clauses).toEqual([{ title: 'A', body: 'Nội dung A.' }]);
  });

  it('keeps a signature-like date that is part of a rule sentence', () => {
    const r = parsePastedPolicy('1. Hiệu lực\nNội quy có hiệu lực từ ngày 17 tháng 11 năm 2026.');
    expect(r.clauses[0].body).toBe('Nội quy có hiệu lực từ ngày 17 tháng 11 năm 2026.');
  });

  it('returns nothing for blank text', () => {
    expect(parsePastedPolicy('  \n ')).toEqual({ title: null, clauses: [], droppedIntro: [], droppedSignature: [] });
  });

  it('turns short lines without a full stop (a PDF list that lost its bullets) into "- " items', () => {
    const r = parsePastedPolicy(
      'Điều 3. Loại xe được nhận\nChỉ nhận ô tô con dưới 9 chỗ.\n\nChiều cao tối đa 2,1 m\n\nKhông nhận xe kéo rơ-moóc\n\nKhông nhận xe chở hàng cồng kềnh',
      { fromPdf: true }
    );
    expect(r.clauses[0].body).toBe(
      'Chỉ nhận ô tô con dưới 9 chỗ.\n- Chiều cao tối đa 2,1 m\n- Không nhận xe kéo rơ-moóc\n- Không nhận xe chở hàng cồng kềnh'
    );
  });

  it('does not join a short line with the next one, and leaves a single short line alone', () => {
    const r = parsePastedPolicy('1. Giờ mở cửa\nMở cửa 6:00\n2. Phí\nTheo bảng giá niêm yết tại cổng vào và trên ứng dụng SPACEIN');
    expect(r.clauses.map((c) => c.body)).toEqual(['Mở cửa 6:00', 'Theo bảng giá niêm yết tại cổng vào và trên ứng dụng SPACEIN']);
  });
});

describe('parsePastedPolicy – signature', () => {
  it('keeps a rule whose last line is a date when no signer stands with it', () => {
    const text = 'NỘI QUY\n1. A\nNội dung.\n2. Hiệu lực\nNội quy có hiệu lực kể từ khi ký.\nÁp dụng từ\nngày 17/11/2026';
    const r = parsePastedPolicy(text);
    expect(r.clauses[1]).toEqual({ title: 'Hiệu lực', body: 'Nội quy có hiệu lực kể từ khi ký.\nÁp dụng từ\nngày 17/11/2026' });
    expect(r.droppedSignature).toEqual([]);
    // Same from a PDF: nothing dropped, nothing joined or turned into a list
    expect(parsePastedPolicy(text, { fromPdf: true }).clauses[1].body).toBe('Nội quy có hiệu lực kể từ khi ký.\nÁp dụng từ\nngày 17/11/2026');
  });

  it('keeps a sentence that starts like a signer ("Ban quản lý giữ quyền …") above a date', () => {
    const r = parsePastedPolicy('NỘI QUY\n1. Hiệu lực\nBan quản lý giữ quyền sửa đổi.\nHà Nội, ngày 17/11/2026');
    expect(r.clauses[0].body).toBe('Ban quản lý giữ quyền sửa đổi.\nHà Nội, ngày 17/11/2026');
    expect(r.droppedSignature).toEqual([]);
  });

  it('drops a title + name signature with its date, without turning it into "- " items', () => {
    const r = parsePastedPolicy('NỘI QUY\n1. A\nNội dung.\nGIÁM ĐỐC\nNguyễn Văn A\nNgày 17 tháng 11 năm 2026', { fromPdf: true });
    expect(r.clauses).toEqual([{ title: 'A', body: 'Nội dung.' }]);
    expect(r.droppedSignature).toEqual(['GIÁM ĐỐC', 'Nguyễn Văn A', 'Ngày 17 tháng 11 năm 2026']);
  });

  it('drops "Hà Nội, ngày …" written above the signer title and name', () => {
    const r = parsePastedPolicy('NỘI QUY\n1. A\nNội dung.\nHà Nội, ngày 17 tháng 11 năm 2026\nTM. BAN QUẢN LÝ\nTrần Thị B');
    expect(r.clauses).toEqual([{ title: 'A', body: 'Nội dung.' }]);
    expect(r.droppedSignature).toEqual(['Hà Nội, ngày 17 tháng 11 năm 2026', 'TM. BAN QUẢN LÝ', 'Trần Thị B']);
  });
});

describe('parsePastedPolicy – headings', () => {
  const titles = (text: string) => parsePastedPolicy(text).clauses.map((c) => c.title);

  it('reads "Điều" in any letter case, decomposed (NFD), with an Eth "Ð" or zero-width characters', () => {
    expect(titles('NỘI QUY\nđiều 1. Tốc độ\nChậm.\nĐIỀU 2. Đỗ\nĐúng.')).toEqual(['Tốc độ', 'Đỗ']);
    expect(titles('NỘI QUY\nĐiều 1. Tốc độ\nChậm.\nĐiều 2. Đỗ\nĐúng.'.normalize('NFD'))).toEqual(['Tốc độ', 'Đỗ']);
    expect(titles('NỘI QUY\n\u00D0iều 1. Tốc độ\nChậm.\n\u00D0iều 2. Đỗ\nĐúng.')).toEqual(['Tốc độ', 'Đỗ']);
    expect(titles('NỘI QUY\n\u200B1. Tốc độ\nChậm.\n\uFEFF2. Đỗ\nĐúng.')).toEqual(['Tốc độ', 'Đỗ']);
  });

  it('reads "1.Tốc độ" (no space before a capital) but not "1.5 km" or "10.000 đ"', () => {
    const r = parsePastedPolicy('NỘI QUY\n1.Tốc độ\nChạy chậm.\n1.5 km là tối đa.\n10.000 đ mỗi giờ.\n2.Đỗ xe\nĐúng.');
    expect(r.clauses).toEqual([
      { title: 'Tốc độ', body: 'Chạy chậm.\n1.5 km là tối đa.\n10.000 đ mỗi giờ.' },
      { title: 'Đỗ xe', body: 'Đúng.' },
    ]);
  });

  it('turns a clause written on one line into a body, splitting "Tiêu đề: nội dung" at the colon', () => {
    const r = parsePastedPolicy(
      'NỘI QUY BÃI XE\n1. Xe ra vào bãi phải đi chậm dưới 5 km/h.\n2. Tốc độ: tối đa 5 km/h.\n3. Giờ mở cửa 6:00'
    );
    expect(r.clauses).toEqual([
      { title: 'Xe ra vào bãi phải đi', body: 'Xe ra vào bãi phải đi chậm dưới 5 km/h.' },
      { title: 'Tốc độ', body: 'tối đa 5 km/h.' },
      // "6:00" has no space after the colon: not a title/content split
      { title: 'Giờ mở cửa 6:00', body: 'Giờ mở cửa 6:00' },
    ]);
  });

  it('keeps numbered and lettered lists inside "Điều N" as content', () => {
    const r = parsePastedPolicy(
      'NỘI QUY\nĐiều 1. Phí gửi xe\nBảng giá như sau:\n1. Ô tô 4 chỗ: 20.000đ/giờ\n2) Ô tô 7 chỗ: 30.000đ/giờ\na) Ban đêm thu gấp đôi\nI. Khu A\nĐiều 2. Giờ mở cửa\nTừ 6h đến 22h.'
    );
    expect(r.clauses).toEqual([
      {
        title: 'Phí gửi xe',
        body: 'Bảng giá như sau:\n1. Ô tô 4 chỗ: 20.000đ/giờ\n2) Ô tô 7 chỗ: 30.000đ/giờ\na) Ban đêm thu gấp đôi\nI. Khu A',
      },
      { title: 'Giờ mở cửa', body: 'Từ 6h đến 22h.' },
    ]);
  });

  it('takes a lone letter such as "C." for content, and Roman numerals only when they run I, II, III…', () => {
    expect(parsePastedPolicy('NỘI QUY\n1. Quy định\nC. Xe tải không được vào.\n2. Khác\nX.').clauses).toEqual([
      { title: 'Quy định', body: 'C. Xe tải không được vào.' },
      { title: 'Khác', body: 'X.' },
    ]);
    expect(titles('QUY ĐỊNH\nI. Chung\nGiữ trật tự.\n1. Không ồn ào.\nII. Đỗ xe\nĐúng ô.')).toEqual(['Chung', 'Đỗ xe']);
  });
});

describe('parsePastedPolicy – PDF-only repairs', () => {
  it('drops page numbers and joins a line the page width cut before a lower-case word', () => {
    const text =
      'NỘI QUY\n1. Phí\nKhách gửi xe quá giờ sẽ bị tính phí phạt bằng hai lần giá giờ gốc theo\nTrang 1/2\nblock 60 phút và thanh toán tại cổng ra.\n2\n2. Liên hệ\nGọi hotline.\nPage 2';
    expect(parsePastedPolicy(text, { fromPdf: true }).clauses).toEqual([
      { title: 'Phí', body: 'Khách gửi xe quá giờ sẽ bị tính phí phạt bằng hai lần giá giờ gốc theo block 60 phút và thanh toán tại cổng ra.' },
      { title: 'Liên hệ', body: 'Gọi hotline.' },
    ]);
  });

  it('joins the last word of a sentence that a PDF pushed to its own line', () => {
    const text = 'NỘI QUY\n1. Hủy\nHủy trước giờ hẹn tối thiểu 60 phút được hoàn 100% số tiền đã trả vào ví\nSPACEIN.\nKhông hủy sau giờ hẹn.';
    expect(parsePastedPolicy(text, { fromPdf: true }).clauses[0].body).toBe(
      'Hủy trước giờ hẹn tối thiểu 60 phút được hoàn 100% số tiền đã trả vào ví SPACEIN.\nKhông hủy sau giờ hẹn.'
    );
  });

  it('keeps pasted lines as they are: a list without full stops gets no "- "', () => {
    const text = 'NỘI QUY\n1. Cấm\nHút thuốc\nXả rác\nĐể xe qua đêm';
    expect(parsePastedPolicy(text).clauses[0].body).toBe('Hút thuốc\nXả rác\nĐể xe qua đêm');
    expect(parsePastedPolicy(text, { fromPdf: true }).clauses[0].body).toBe('- Hút thuốc\n- Xả rác\n- Để xe qua đêm');
  });

  it('handles subtractive Roman numerals (IV), single Roman heading, PDF intro unwrap with blank lines, and signed note signatures', () => {
    expect(splitPolicyText(null as unknown as string)).toEqual([]);

    const singleRoman = splitPolicyText('I. Quy định chung\nGiữ vé cẩn thận.');
    expect(singleRoman).toEqual([{ title: 'Quy định chung', body: 'Giữ vé cẩn thận.' }]);

    const fourRoman = splitPolicyText(
      'I. Mục một\nA.\nII. Mục hai\nB.\nIII. Mục ba\nC.\nIV. Mục bốn\nD.'
    );
    expect(fourRoman).toHaveLength(4);
    expect(fourRoman[3]).toEqual({ title: 'Mục bốn', body: 'D.' });

    const pdfWithIntroAndSig = parsePastedPolicy(
      'NỘI QUY BÃI XE\nCăn cứ quy chế vận hành và nội quy quản lý của\nđơn vị quản lý.\n\n1. Giờ hoạt động\nMở cửa cả tuần.\n\nÁp dụng cho ô tô.\nNgày 10 tháng 11 năm 2026\nGIÁM ĐỐC\n(Đã ký)\nNguyễn Văn An',
      { fromPdf: true }
    );
    expect(pdfWithIntroAndSig.title).toBe('NỘI QUY BÃI XE');
    expect(pdfWithIntroAndSig.droppedIntro).toEqual([
      'Căn cứ quy chế vận hành và nội quy quản lý của đơn vị quản lý.',
    ]);
    expect(pdfWithIntroAndSig.droppedSignature).toContain('Nguyễn Văn An');
  });
});
