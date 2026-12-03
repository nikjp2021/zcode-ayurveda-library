import defaultTheme from 'tailwindcss/defaultTheme';

/** @type {import('tailwindcss').Config} */
export default {
  content: ['./src/**/*.{astro,html,js,jsx,md,mdx,svelte,ts,tsx,vue}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        // Ayurveda Library Brand Colors
        primary: {
          50: '#f0f9f8',
          100: '#d9f2ef',
          200: '#b3e5df',
          300: '#80d4cc',
          400: '#4ecdc4',
          500: '#2a9d8f', // Primary teal
          600: '#238b7e',
          700: '#1d7a6e',
          800: '#166860',
          900: '#0f4d47',
        },
        secondary: {
          50: '#fdf6f4',
          100: '#f8e9e3',
          200: '#f0d4c9',
          300: '#e9b8a2', // Copper light
          400: '#d5896f', // Copper medium
          500: '#c4704f',
          600: '#a85c3e',
          700: '#8c4a32',
          800: '#703a28',
          900: '#542c1e',
        },
        accent: {
          50: '#fff8e1',
          100: '#ffecb3',
          200: '#ffe082',
          300: '#ffd54f',
          400: '#ffca28',
          500: '#ffc107', // Saffron
          600: '#ffb300',
          700: '#ffa000',
          800: '#ff8f00',
          900: '#ff6f00',
        },
        // Four Pillar colors
        explore: {
          100: '#fef3c7',
          500: '#8b6914', // Saffron/gold
          900: '#78350f',
        },
        evidence: {
          100: '#e0f2fe',
          500: '#1e88a0', // Teal variant
          900: '#0c4a6e',
        },
        innovation: {
          100: '#f1f5f9',
          500: '#5c6d70', // Slate
          900: '#334155',
        },
        integration: {
          100: '#fef2f2',
          500: '#6b4c35', // Copper/brown
          900: '#7f1d1d',
        },
      },
      fontFamily: {
        sans: ['Inter', ...defaultTheme.fontFamily.sans],
        serif: ['Merriweather', ...defaultTheme.fontFamily.serif],
        mono: ['JetBrains Mono', ...defaultTheme.fontFamily.mono],
      },
      animation: {
        'fade-in': 'fadeIn 0.5s ease-out',
        'slide-up': 'slideUp 0.3s ease-out',
      },
      keyframes: {
        fadeIn: {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        slideUp: {
          '0%': { transform: 'translateY(10px)', opacity: '0' },
          '100%': { transform: 'translateY(0)', opacity: '1' },
        },
      },
    },
  },
  plugins: [
    function ({ addComponents, theme }) {
      addComponents({
        '.prose-custom': {
          lineHeight: '1.75',
          color: theme('colors.gray.800'),
          'h1, h2, h3, h4': {
            color: theme('colors.gray.900'),
            fontWeight: '600',
            marginTop: '1.5em',
            marginBottom: '0.5em',
          },
          'h1': { fontSize: '1.875rem', lineHeight: '1.2' },
          'h2': { fontSize: '1.5rem', lineHeight: '1.3' },
          'h3': { fontSize: '1.25rem', lineHeight: '1.4' },
          p: { marginBottom: '1em' },
          'ul, ol': { marginLeft: '1.5em', marginBottom: '1em' },
          'li': { marginBottom: '0.25em' },
          a: { color: theme('colors.primary.600'), textDecoration: 'underline' },
          'a:hover': { color: theme('colors.primary.700') },
        },
      });
    },
  ],
};
