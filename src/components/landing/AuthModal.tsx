import React from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import AuthContainer, { AuthView } from '../auth/AuthContainer';
import { useUserStore, homePathForRole } from '@/stores/useUserStore';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialMode?: 'login' | 'register' | 'signin' | 'signup' | 'forgot' | 'otp';
}

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  initialMode = 'register',
}) => {
  const navigate = useNavigate();
  if (!isOpen) return null;

  const viewMapping: AuthView =
    initialMode === 'login' || initialMode === 'signin'
      ? 'signin'
      : initialMode === 'register' || initialMode === 'signup'
      ? 'signup'
      : initialMode === 'forgot'
      ? 'forgot'
      : initialMode === 'otp'
      ? 'otp'
      : 'signin';

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
        {/* Backdrop with smooth blur */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 bg-[#062319]/70 backdrop-blur-sm"
        />

        {/* Modal Window Container */}
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 16 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 16 }}
          transition={{ duration: 0.28, ease: 'easeOut' }}
          className="relative z-10 w-full max-w-[460px]"
          style={{ colorScheme: 'light' }}
        >
          <AuthContainer
            initialView={viewMapping}
            isModal={true}
            onClose={onClose}
            onSuccess={() => {
              onClose();
              navigate(homePathForRole(useUserStore.getState().role));
            }}
          />
        </motion.div>
      </div>
    </AnimatePresence>
  );
};

export default AuthModal;
