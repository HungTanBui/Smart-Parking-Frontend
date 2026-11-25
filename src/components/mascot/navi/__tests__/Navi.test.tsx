import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, act } from '@testing-library/react';
import Navi from '../Navi';

// jsdom has no WebGL: a minimal renderer double lets the real start-up and teardown paths run.
const gl = vi.hoisted(() => ({ dispose: vi.fn(), forceContextLoss: vi.fn(), compileAsync: vi.fn(), render: vi.fn() }));

vi.mock('three', async (importOriginal) => {
  const THREE = await importOriginal<typeof import('three')>();
  class WebGLRenderer {
    domElement = document.createElement('canvas');
    toneMapping = 0;
    setPixelRatio() {}
    setSize() {}
    compileAsync = gl.compileAsync;
    render = gl.render;
    dispose = gl.dispose;
    forceContextLoss = gl.forceContextLoss;
  }
  class PMREMGenerator {
    fromScene() {
      return { texture: new THREE.Texture() };
    }
    dispose() {}
  }
  return { ...THREE, WebGLRenderer, PMREMGenerator };
});

const flushInit = () => act(async () => { await vi.advanceTimersByTimeAsync(200); });

describe('Navi (AAA Pattern)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    // The model paints its face textures on a 2D canvas, which jsdom lacks: accept any drawing call
    const ctx2d: any = new Proxy({}, { get: () => () => ctx2d, set: () => true });
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx2d);
    gl.compileAsync.mockResolvedValue(undefined);
  });

  it('should release the WebGL context exactly once when unmounted after start-up', async () => {
    // Arrange
    const { container, unmount } = render(<Navi size={72} placeholder="/p.png" />);
    await flushInit();
    expect(container.querySelector('canvas')).not.toBeNull();
    expect(container.querySelector('img')).toBeNull();

    // Act
    unmount();

    // Assert
    expect(gl.dispose).toHaveBeenCalledTimes(1);
    expect(gl.forceContextLoss).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });

  it('should release the context and never attach a canvas when unmounted during start-up', async () => {
    // Arrange: show the placeholder while the scene is still being built
    const { container, unmount } = render(<Navi size={72} placeholder="/p.png" />);
    expect(container.querySelector('img')).not.toBeNull();

    // Act
    unmount();
    await flushInit();

    // Assert
    expect(gl.dispose).toHaveBeenCalledTimes(1);
    expect(gl.forceContextLoss).toHaveBeenCalledTimes(1);
    expect(container.querySelector('canvas')).toBeNull();
    vi.useRealTimers();
  });

  it('should keep the walk cycle running under reduced motion but draw a standing Navi only once', async () => {
    // Arrange: reduced motion on (Khôi 12/11: the guided walk keeps its full animation)
    (window.matchMedia as any).mockImplementation((q: string) => ({ matches: q.includes('reduce'), media: q, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
    const { rerender, unmount } = render(<Navi size={72} state="walk" />);
    await flushInit();

    // Act / Assert: walking redraws every frame
    gl.render.mockClear();
    await act(async () => { await vi.advanceTimersByTimeAsync(500); });
    expect(gl.render.mock.calls.length).toBeGreaterThan(10);

    // Act / Assert: once standing (pointing), one still frame and nothing more
    rerender(<Navi size={72} state="point" />);
    await act(async () => { await vi.advanceTimersByTimeAsync(100); });
    gl.render.mockClear();
    await act(async () => { await vi.advanceTimersByTimeAsync(500); });
    expect(gl.render).not.toHaveBeenCalled();
    unmount();
    vi.useRealTimers();
  });
});
