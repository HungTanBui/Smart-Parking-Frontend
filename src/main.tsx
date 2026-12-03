import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { GoogleOAuthProvider } from '@react-oauth/google'
import './index.css'
import App from './App'
import { GOOGLE_CLIENT_ID, isGoogleAuthEnabled } from './components/auth/googleAuthConfig'

if (!isGoogleAuthEnabled) {
  console.warn('[SPACEIN] VITE_GOOGLE_CLIENT_ID chưa được cấu hình trong .env - nút "Đăng nhập với Google" sẽ bị ẩn.')
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {isGoogleAuthEnabled ? (
      <GoogleOAuthProvider clientId={GOOGLE_CLIENT_ID} locale="vi">
        <App />
      </GoogleOAuthProvider>
    ) : (
      <App />
    )}
  </StrictMode>,
)
