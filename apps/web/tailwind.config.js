/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        navy: {
          DEFAULT: '#102A43',
          light: '#1B3F63',
          dark: '#0A1C2E',
        },
        ocean: {
          DEFAULT: '#0077B6',
          light: '#0096C7',
          dark: '#005F92',
        },
        coral: {
          DEFAULT: '#FF6B4A',
          light: '#FF856A',
          dark: '#E55333',
        },
        canvas: '#F5F7FA',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
      },
      boxShadow: {
        soft: '0 8px 30px rgba(16, 42, 67, 0.08)',
        card: '0 2px 12px rgba(16, 42, 67, 0.06)',
        hover: '0 14px 36px rgba(16, 42, 67, 0.12)',
      },
    },
  },
  plugins: [],
};
