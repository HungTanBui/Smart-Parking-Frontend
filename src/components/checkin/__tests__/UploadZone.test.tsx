import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { UploadZone, type UploadZoneHandle } from '../UploadZone';

describe('UploadZone', () => {
  it('validates file MIME type and max size (5MB) on input change and drag-and-drop', () => {
    const onFileSelect = vi.fn();
    const { container } = render(
      <UploadZone
        laneLabel="Làn Vào"
        previewUrl={null}
        onFileSelect={onFileSelect}
        onClear={vi.fn()}
      />
    );

    const input = container.querySelector('input[type="file"]') as HTMLInputElement;
    const dropzone = screen.getByRole('button', { name: /Làn Vào: Kéo thả hoặc bấm chọn ảnh/i });

    // Empty file change -> no-op
    fireEvent.change(input, { target: { files: [] } });
    expect(onFileSelect).not.toHaveBeenCalled();

    // Invalid MIME type
    const gifFile = new File(['gif'], 'anim.gif', { type: 'image/gif' });
    fireEvent.change(input, { target: { files: [gifFile] } });
    expect(screen.getByRole('alert')).toHaveTextContent('Chỉ nhận JPG/PNG');
    expect(onFileSelect).not.toHaveBeenCalled();

    // Oversized PNG (> 5MB)
    const bigPng = new File(['x'], 'huge.png', { type: 'image/png' });
    Object.defineProperty(bigPng, 'size', { value: 5 * 1024 * 1024 + 10 });
    fireEvent.drop(dropzone, { dataTransfer: { files: [bigPng] } });
    expect(screen.getByRole('alert')).toHaveTextContent('Ảnh tối đa 5MB');
    expect(onFileSelect).not.toHaveBeenCalled();

    // Drag over / drag leave / valid drop
    fireEvent.dragOver(dropzone);
    expect(dropzone.className).toContain('bg-[var(--primary-soft)]');
    fireEvent.dragLeave(dropzone);
    expect(dropzone.className).not.toContain('bg-[var(--primary-soft)]');

    const validJpg = new File(['jpg-bytes'], 'car.jpg', { type: 'image/jpeg' });
    fireEvent.dragOver(dropzone);
    fireEvent.drop(dropzone, { dataTransfer: { files: [validJpg] } });

    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(onFileSelect).toHaveBeenCalledWith(validJpg);
  });

  it('triggers file picker via click, Enter, Space, and imperative ref unless isProcessing is true, and hides dropzone when previewUrl exists', () => {
    const ref = React.createRef<UploadZoneHandle>();
    const onFileSelect = vi.fn();

    const { container, rerender } = render(
      <UploadZone
        ref={ref}
        previewUrl={null}
        onFileSelect={onFileSelect}
        onClear={vi.fn()}
      />
    );

    const input = container.querySelector('input[type="file"]') as HTMLInputElement;
    const clickSpy = vi.spyOn(input, 'click');
    const dropzone = screen.getByRole('button', { name: /Tải ảnh xe/i });

    fireEvent.click(dropzone);
    expect(clickSpy).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(dropzone, { key: 'Enter' });
    expect(clickSpy).toHaveBeenCalledTimes(2);

    fireEvent.keyDown(dropzone, { key: ' ' });
    expect(clickSpy).toHaveBeenCalledTimes(3);

    fireEvent.keyDown(dropzone, { key: 'Tab' });
    expect(clickSpy).toHaveBeenCalledTimes(3);

    ref.current?.triggerPicker();
    expect(clickSpy).toHaveBeenCalledTimes(4);

    // When isProcessing is true -> picker, dragOver, and drop are blocked
    rerender(
      <UploadZone
        ref={ref}
        previewUrl={null}
        isProcessing={true}
        onFileSelect={onFileSelect}
        onClear={vi.fn()}
      />
    );

    const busyDropzone = screen.getByRole('button', { name: /Tải ảnh xe/i });
    fireEvent.click(busyDropzone);
    ref.current?.triggerPicker();
    fireEvent.dragOver(busyDropzone);
    fireEvent.drop(busyDropzone, {
      dataTransfer: { files: [new File(['x'], 'car.png', { type: 'image/png' })] },
    });
    expect(clickSpy).toHaveBeenCalledTimes(4);
    expect(onFileSelect).not.toHaveBeenCalled();

    // When previewUrl is set -> renders only hidden input
    rerender(
      <UploadZone
        ref={ref}
        previewUrl="blob:preview-1"
        onFileSelect={onFileSelect}
        onClear={vi.fn()}
      />
    );
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(container.querySelector('input[type="file"]')).toHaveClass('hidden');
  });
});
