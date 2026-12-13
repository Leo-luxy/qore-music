import React, { useEffect, useState } from 'react';

export const TitleBar: React.FC = () => {
  const [maximized, setMaximized] = useState(false);
  const platform = window.qoreDesktop?.platform ?? 'win32';
  const isMac = platform === 'darwin';

  useEffect(() => {
    window.qoreDesktop?.isMaximized().then(setMaximized).catch(() => {});
    return window.qoreDesktop?.onMaximizedChange(setMaximized);
  }, []);

  return (
    <div
      className="app-drag-region"
      style={{
        height: '32px',
        width: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: isMac ? 'flex-end' : 'space-between',
        padding: isMac ? '0 14px 0 78px' : '0 0 0 16px',
        flexShrink: 0,
        zIndex: 60,
        background: 'transparent',
      }}
    >
      {!isMac && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            fontSize: '12px',
            fontWeight: 600,
            color: 'var(--text-secondary)',
          }}
        >
          <span
            style={{
              width: '8px',
              height: '8px',
              borderRadius: '999px',
              background: 'var(--accent)',
              display: 'inline-block',
            }}
          />
          <span>Qore Music</span>
        </div>
      )}

      {!isMac && (
        <div className="app-no-drag" style={{ display: 'flex', height: '100%' }}>
          <button
            aria-label="最小化"
            onClick={() => window.qoreDesktop?.minimize()}
            style={{
              width: '44px',
              height: '100%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--text-secondary)',
            }}
          >
            <svg width="11" height="11" viewBox="0 0 12 12">
              <path d="M2 6h8" stroke="currentColor" strokeWidth="1.2" />
            </svg>
          </button>
          <button
            aria-label={maximized ? '还原' : '最大化'}
            onClick={() => window.qoreDesktop?.toggleMaximize().then(setMaximized)}
            style={{
              width: '44px',
              height: '100%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--text-secondary)',
            }}
          >
            <svg width="11" height="11" viewBox="0 0 12 12">
              <rect x="2.2" y="2.2" width="7.6" height="7.6" rx="1" fill="none" stroke="currentColor" strokeWidth="1.2" />
            </svg>
          </button>
          <button
            aria-label="关闭"
            onClick={() => window.qoreDesktop?.close()}
            style={{
              width: '46px',
              height: '100%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--text-secondary)',
            }}
          >
            <svg width="11" height="11" viewBox="0 0 12 12">
              <path d="M2.5 2.5l7 7M9.5 2.5l-7 7" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" />
            </svg>
          </button>
        </div>
      )}
    </div>
  );
};
