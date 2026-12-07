/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./src/**/*.{ts,tsx,html}'],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#eff6ff',
          100: '#dbeafe',
          500: '#0f6cbd',
          600: '#115ea3',
          700: '#0c3b5e',
        },
        surface: {
          light: '#ffffff',
          subtle: '#f5f5f5',
          dark: '#1f1f1f',
          darkSubtle: '#292929',
        },
      },
      borderRadius: {
        fluent: '8px',
        fluentLg: '12px',
      },
      boxShadow: {
        fluent: '0 4px 16px rgba(0, 0, 0, 0.14), 0 1px 4px rgba(0, 0, 0, 0.08)',
      },
      keyframes: {
        'fade-slide-up': {
          '0%': { opacity: '0', transform: 'translateY(8px) scale(0.98)' },
          '100%': { opacity: '1', transform: 'translateY(0) scale(1)' },
        },
      },
      animation: {
        'fade-slide-up': 'fade-slide-up 160ms cubic-bezier(0.16, 1, 0.3, 1)',
      },
    },
  },
  plugins: [],
};
