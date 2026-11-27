import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';

// Mock googleAuthConfig
vi.mock('../googleAuthConfig', () => ({
  isGoogleAuthEnabled: true,
  GOOGLE_CLIENT_ID: 'test-client-id.apps.googleusercontent.com',
}));

// Mock @react-oauth/google
let capturedProps: any = null;
let resizeCallback: any = null;
vi.mock('@react-oauth/google', () => ({
  GoogleLogin: (props: any) => {
    capturedProps = props;
    return (
      <button
        data-testid="mock-google-login-btn"
        onClick={() => props.onSuccess({ credential: 'mock-google-id-token-xyz' })}
      >
        Google Login Mock
      </button>
    );
  },
}));

import { GoogleSignInButton } from '../GoogleSignInButton';

describe('GoogleSignInButton', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    capturedProps = null;

    // Polyfill ResizeObserver
    global.ResizeObserver = class ResizeObserver {
      constructor(cb: any) {
        resizeCallback = cb;
      }
      observe = vi.fn();
      unobserve = vi.fn();
      disconnect = vi.fn();
    } as any;
  });

  it('should render GoogleLogin button and pass correct props', () => {
    // Arrange
    const onCredential = vi.fn();
    const onError = vi.fn();

    // Act
    render(
      <GoogleSignInButton
        text="signin_with"
        onCredential={onCredential}
        onError={onError}
      />
    );

    // Assert
    expect(screen.getByTestId('mock-google-login-btn')).toBeInTheDocument();
    expect(capturedProps.text).toBe('signin_with');
    expect(capturedProps.theme).toBe('outline');
  });

  it('should invoke onCredential when login succeeds with a credential', () => {
    // Arrange
    const onCredential = vi.fn();
    const onError = vi.fn();
    render(
      <GoogleSignInButton
        text="signin_with"
        onCredential={onCredential}
        onError={onError}
      />
    );

    // Act: Click mock button triggering onSuccess
    const btn = screen.getByTestId('mock-google-login-btn');
    fireEvent.click(btn);

    // Assert
    expect(onCredential).toHaveBeenCalledWith('mock-google-id-token-xyz');
    expect(onError).not.toHaveBeenCalled();
  });

  it('should invoke onError when login succeeds but credential is missing', () => {
    // Arrange
    const onCredential = vi.fn();
    const onError = vi.fn();
    render(
      <GoogleSignInButton
        text="signup_with"
        onCredential={onCredential}
        onError={onError}
      />
    );

    // Act: Simulate onSuccess with empty response
    capturedProps.onSuccess({});

    // Assert
    expect(onError).toHaveBeenCalledTimes(1);
    expect(onCredential).not.toHaveBeenCalled();
  });

  it('should invoke onError when GoogleLogin fires onError', () => {
    // Arrange
    const onCredential = vi.fn();
    const onError = vi.fn();
    render(
      <GoogleSignInButton
        text="signin_with"
        onCredential={onCredential}
        onError={onError}
      />
    );

    // Act: Trigger error
    capturedProps.onError();

    // Assert
    expect(onError).toHaveBeenCalledTimes(1);
  });

  it('should apply disabled styling and aria attribute when disabled', () => {
    // Arrange
    const onCredential = vi.fn();
    const onError = vi.fn();

    // Act
    const { container } = render(
      <GoogleSignInButton
        text="signin_with"
        disabled={true}
        onCredential={onCredential}
        onError={onError}
      />
    );

    // Assert
    const wrapper = container.firstChild as HTMLElement;
    expect(wrapper).toHaveAttribute('aria-disabled', 'true');
    expect(wrapper.className).toContain('pointer-events-none');
    expect(wrapper.className).toContain('opacity-60');
  });

  it('should adjust button width when container resizes and clamp to [200, 400]', () => {
    // Arrange
    const onCredential = vi.fn();
    const onError = vi.fn();
    render(
      <GoogleSignInButton
        text="signin_with"
        onCredential={onCredential}
        onError={onError}
      />
    );

    // Act: Trigger resize callback with 320, same 320, below min (120), above max (600)
    act(() => {
      resizeCallback?.([{ contentRect: { width: 320 } }]);
    });
    expect(capturedProps.width).toBe(320);

    act(() => {
      resizeCallback?.([{ contentRect: { width: 320 } }]);
    });
    expect(capturedProps.width).toBe(320);

    act(() => {
      resizeCallback?.([{ contentRect: { width: 120 } }]);
    });
    expect(capturedProps.width).toBe(200);

    act(() => {
      resizeCallback?.([{ contentRect: { width: 600 } }]);
    });
    expect(capturedProps.width).toBe(400);
  });

  it('should render nothing when Google Auth is disabled', async () => {
    vi.resetModules();
    vi.doMock('../googleAuthConfig', () => ({
      isGoogleAuthEnabled: false,
      GOOGLE_CLIENT_ID: '',
    }));
    const { GoogleSignInButton: DisabledBtn } = await import('../GoogleSignInButton');
    const { container } = render(
      <DisabledBtn text="signin_with" onCredential={vi.fn()} onError={vi.fn()} />
    );
    expect(container.firstChild).toBeNull();
  });
});
