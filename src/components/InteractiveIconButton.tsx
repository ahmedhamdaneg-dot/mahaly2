import React, { useState } from 'react';

interface InteractiveIconButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  children: React.ReactNode;
  rippleColor?: string;
}

export const InteractiveIconButton: React.FC<InteractiveIconButtonProps> = ({
  children,
  className = '',
  onClick,
  rippleColor = 'bg-blue-400/40',
  ...props
}) => {
  const [animKey, setAnimKey] = useState(0);
  const [showRipple, setShowRipple] = useState(false);

  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    setAnimKey((prev) => prev + 1);
    setShowRipple(true);
    window.setTimeout(() => setShowRipple(false), 380);
    onClick?.(e);
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      className={`relative overflow-hidden inline-flex items-center justify-center transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-1 cursor-pointer select-none ${className}`}
      {...props}
    >
      {showRipple && (
        <span
          key={`ripple-${animKey}`}
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 rounded-full ${rippleColor} icon-ripple-ring`}
        />
      )}
      <span
        key={`icon-${animKey}`}
        className={`relative z-10 inline-flex items-center justify-center ${
          animKey > 0 ? 'icon-spring-active' : ''
        }`}
      >
        {children}
      </span>
    </button>
  );
};
