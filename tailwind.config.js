// tailwind.config.js
import plugin from 'tailwindcss/plugin'
/** @type {import('tailwindcss').Config} */
export default {
  content: [
    './index.html',
    './src/**/*.{js,ts,jsx,tsx}',
  ],
  theme: {
    extend: {
      fontFamily: {
        display: ["'Space Grotesk'", 'system-ui', 'sans-serif'],
        body:    ["'Bricolage Grotesque'", 'system-ui', 'sans-serif'],
        serif:   ["'Space Grotesk'", 'system-ui', 'sans-serif'],
        mono:    ["'JetBrains Mono'", 'ui-monospace', 'monospace'],
      },
      keyframes: {
        shimmer: {
          '0%':   { backgroundPosition: '200% 0' },
          '100%': { backgroundPosition: '-200% 0' },
        },
        // Design-spells: sweeping shine across progress bar
        sweep: {
          '0%':   { transform: 'translateX(-100%) skewX(-12deg)' },
          '100%': { transform: 'translateX(400%) skewX(-12deg)' },
        },
        // Design-spells: live broadcast indicator pulse
        'live-pulse': {
          '0%, 100%': { opacity: '1',   transform: 'scale(1)' },
          '50%':       { opacity: '0.35', transform: 'scale(0.75)' },
        },
        // Design-spells: staggered slide-in for list items
        'slide-in': {
          '0%':   { opacity: '0', transform: 'translateX(-10px)' },
          '100%': { opacity: '1', transform: 'translateX(0)' },
        },
        // Page/section entrance — fade up from slight offset
        'fade-up': {
          '0%':   { opacity: '0', transform: 'translateY(18px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        // Subtle ambient glow pulse for accent elements
        'glow-pulse': {
          '0%, 100%': { boxShadow: '0 0 16px rgba(232,160,32,0.18)' },
          '50%':       { boxShadow: '0 0 32px rgba(232,160,32,0.38)' },
        },
        // Skeleton loader wave
        'skeleton': {
          '0%':   { backgroundPosition: '200% 0' },
          '100%': { backgroundPosition: '-200% 0' },
        },
        // Hero slide-bar: active dot fills left-to-right over the rotate interval
        'dot-fill': {
          '0%':   { transform: 'scaleX(0)' },
          '100%': { transform: 'scaleX(1)' },
        },
        // Ambient wash: slow drifting swirl behind the hero's color-extracted glow
        'wash-drift': {
          '0%, 100%': { transform: 'translate(-4%, -2%) scale(1)' },
          '50%':       { transform: 'translate(4%, 3%) scale(1.12)' },
        },
      },
      animation: {
        shimmer:       'shimmer 1.8s linear infinite',
        sweep:         'sweep 2.4s ease-in-out infinite',
        'live-pulse':  'live-pulse 1.6s ease-in-out infinite',
        'slide-in':    'slide-in 0.35s cubic-bezier(0.22,1,0.36,1) both',
        'fade-up':     'fade-up 0.5s cubic-bezier(0.22,1,0.36,1) both',
        'glow-pulse':  'glow-pulse 2.4s ease-in-out infinite',
        'skeleton':    'skeleton 1.8s linear infinite',
        // Duration is overridden inline per use to match the live rotate interval
        'dot-fill':    'dot-fill 1ms linear forwards',
        'wash-drift':  'wash-drift 18s ease-in-out infinite',
      },
    },
  },
  plugins: [
    // `coarse:` — touch-first devices (phones + tablets), regardless of width.
    plugin(({ addVariant }) => {
      addVariant('coarse', '@media (pointer: coarse)')
    }),
  ],
}