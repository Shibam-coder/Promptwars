import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{js,ts,jsx,tsx,mdx}'],
  theme: {
    extend: {
      colors: {
        ops: {
          950: '#070b14',
          900: '#0b1120',
          850: '#0f172a',
          800: '#162036',
          700: '#1e293b',
          600: '#334155',
        },
        critical: '#f43f5e',
        high: '#fb923c',
        medium: '#facc15',
        low: '#38bdf8',
        verified: '#34d399',
      },
      fontFamily: {
        sans: ['var(--font-sans)', 'system-ui', '-apple-system', 'Segoe UI', 'Noto Sans Bengali', 'Noto Sans Devanagari', 'sans-serif'],
        mono: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
    },
  },
  plugins: [],
};

export default config;
