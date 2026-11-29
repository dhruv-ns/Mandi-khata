/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        forest: {
          50: '#EEF5F0',
          100: '#D8E7DC',
          200: '#B5D1BD',
          600: '#2D6A4F',
          700: '#1B4332',
          800: '#143326',
          900: '#0D2219',
        },
        ivory: '#FAF7F0',
        sage: '#E9F0EA',
        terracotta: {
          50: '#FDF3ED',
          100: '#F9E1D3',
          500: '#C86D3B',
          600: '#B35B2B',
        },
        charcoal: '#1F2937',
      },
      fontFamily: {
        sans: ['Inter', 'Noto Sans Devanagari', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
};

