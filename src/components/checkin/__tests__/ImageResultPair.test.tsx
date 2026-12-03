import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ImageResultPair } from '../ImageResultPair';

describe('ImageResultPair', () => {
  it('returns null when uiState is empty', () => {
    const { container } = render(
      <ImageResultPair
        uiState="empty"
        fullImageUrl="blob:in-full"
        croppedPlateUrl="blob:in-crop"
        confidence={0}
      />
    );
    expect(container.firstChild).toBeNull();
  });

  it('renders checkin spinners during processing and full/cropped images (with fallback) when ready', () => {
    const { container, rerender } = render(
      <ImageResultPair
        uiState="processing"
        fullImageUrl="blob:in-full"
        croppedPlateUrl=""
        confidence={0}
      />
    );

    expect(container.querySelectorAll('.animate-spin').length).toBe(2);

    // Ready with fullImageUrl only -> activeCropUrl falls back to fullImageUrl
    rerender(
      <ImageResultPair
        uiState="success"
        fullImageUrl="blob:in-full"
        croppedPlateUrl=""
        confidence={95}
      />
    );

    expect(screen.getByAltText('Xe vào')).toHaveAttribute('src', 'blob:in-full');
    expect(screen.getByAltText('Ảnh cắt biển số vào')).toHaveAttribute('src', 'blob:in-full');

    // Ready with empty URLs in checkin -> renders empty frames without images
    rerender(
      <ImageResultPair
        uiState="error"
        fullImageUrl=""
        croppedPlateUrl=""
        confidence={0}
      />
    );
    expect(screen.queryByRole('img')).toBeNull();
  });

  it('renders checkout side-by-side comparison, handles processing, missing URLs, and image load errors', () => {
    const { container, rerender } = render(
      <ImageResultPair
        mode="checkout"
        uiState="processing"
        fullImageUrl="blob:out-full"
        croppedPlateUrl="blob:out-crop"
        entryFullImageUrl="blob:in-full"
        entryCroppedPlateUrl="blob:in-crop"
        confidence={0}
      />
    );

    expect(container.querySelectorAll('.animate-spin').length).toBe(4);

    // Ready with all 4 images
    rerender(
      <ImageResultPair
        mode="checkout"
        uiState="success"
        fullImageUrl="blob:out-full"
        croppedPlateUrl="blob:out-crop"
        entryFullImageUrl="blob:in-full"
        entryCroppedPlateUrl="blob:in-crop"
        confidence={92}
      />
    );

    const entryFull = screen.getByAltText('Xe vào đã lưu');
    const entryCrop = screen.getByAltText('Biển số xe vào đã cắt');
    expect(entryFull).toHaveAttribute('src', 'blob:in-full');
    expect(entryCrop).toHaveAttribute('src', 'blob:in-crop');
    expect(screen.getByAltText('Xe ra vừa quét')).toHaveAttribute('src', 'blob:out-full');
    expect(screen.getByAltText('Biển số xe ra đã cắt')).toHaveAttribute('src', 'blob:out-crop');

    // Trigger onError on saved entry images -> switches to text fallbacks
    fireEvent.error(entryFull);
    fireEvent.error(entryCrop);
    expect(screen.getByText('Chưa có ảnh xe vào')).toBeInTheDocument();
    expect(screen.getByText('Chưa có biển số vào')).toBeInTheDocument();

    // Updating entry URLs resets error flags; clearing exit URLs shows exit text fallbacks
    rerender(
      <ImageResultPair
        mode="checkout"
        uiState="low_confidence"
        fullImageUrl=""
        croppedPlateUrl=""
        entryFullImageUrl="blob:in-full-2"
        entryCroppedPlateUrl="blob:in-crop-2"
        confidence={50}
      />
    );

    expect(screen.getByAltText('Xe vào đã lưu')).toHaveAttribute('src', 'blob:in-full-2');
    expect(screen.getByAltText('Biển số xe vào đã cắt')).toHaveAttribute('src', 'blob:in-crop-2');
    expect(screen.getByText('Chưa có ảnh xe ra')).toBeInTheDocument();
    expect(screen.getByText('Chưa có biển số ra')).toBeInTheDocument();
  });
});
