import React from 'react';
import { GlasmioSurface } from './GlasmioSurface';

export interface GlasmioAlertDialogProps {
  open: boolean;
  title: string;
  message: string;
  secondaryLabel: string;
  primaryLabel: string;
  isDark: boolean;
  onSecondary: () => void;
  onPrimary: () => void;
}

/**
 * Apple-style liquid glass alert dialog (left gray button, right blue #007AFF button).
 */
export const GlasmioAlertDialog: React.FC<GlasmioAlertDialogProps> = ({
  open,
  title,
  message,
  secondaryLabel,
  primaryLabel,
  isDark,
  onSecondary,
  onPrimary,
}) => {
  if (!open) return null;

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 100,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: isDark ? 'rgba(0,0,0,0.48)' : 'rgba(0,0,0,0.24)',
        backdropFilter: 'blur(3px)',
      }}
      onClick={onSecondary}
    >
      <div onClick={(e) => e.stopPropagation()}>
        <GlasmioSurface
          variant="dialog"
          isDark={isDark}
          borderRadius={28}
          style={{ width: '340px' }}
        >
          <div style={{ padding: '24px 20px 18px', width: '100%' }}>
            <div
              style={{
                fontSize: '18px',
                fontWeight: 700,
                textAlign: 'center',
                color: 'var(--text-primary)',
              }}
            >
              {title}
            </div>
            <div
              style={{
                fontSize: '13.5px',
                lineHeight: 1.55,
                textAlign: 'center',
                color: 'var(--text-secondary)',
                marginTop: '10px',
                marginBottom: '20px',
                whiteSpace: 'pre-line',
              }}
            >
              {message}
            </div>
            <div style={{ display: 'flex', gap: '10px' }}>
              <button
                onClick={onSecondary}
                style={{
                  flex: 1,
                  height: '42px',
                  borderRadius: '999px',
                  background: isDark ? 'rgba(255,255,255,0.14)' : 'rgba(118,118,128,0.16)',
                  color: 'var(--text-primary)',
                  fontSize: '14.5px',
                  fontWeight: 600,
                }}
              >
                {secondaryLabel}
              </button>
              <button
                onClick={onPrimary}
                style={{
                  flex: 1,
                  height: '42px',
                  borderRadius: '999px',
                  background: '#007AFF',
                  color: '#FFFFFF',
                  fontSize: '14.5px',
                  fontWeight: 600,
                }}
              >
                {primaryLabel}
              </button>
            </div>
          </div>
        </GlasmioSurface>
      </div>
    </div>
  );
};
