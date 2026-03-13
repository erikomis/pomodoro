/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        bg: '#0f172a',
        surface: '#1e293b',
        surface2: '#263248',
        border: '#334155',
        text: '#e2e8f0',
        muted: '#94a3b8',
        accent: '#6366f1',
        'accent-h': '#4f46e5',
        good: '#4ade80',
        warn: '#facc15',
        bad: '#f87171',
      },
    },
  },
  plugins: [],
}
