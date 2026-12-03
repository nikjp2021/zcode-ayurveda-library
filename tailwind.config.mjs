import defaultTheme from 'tailwindcss/defaultTheme';

/** @type {import('tailwindcss').Config} */
export default {
  content: ['./src/**/*.{astro,html,js,jsx,md,mdx,svelte,ts,tsx,vue}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        // Brand palette — measured from the GOAL "Semantic Discovery" panels
        // (Library Plan images) and ayurvedalibrary.org inline styles.
        // Teal is the hero/brand colour; copper is the warm secondary accent.
        teal: {
          50: '#eefcfb',
          100: '#d6f5f3',
          200: '#b3eceb',
          300: '#7fdcdb',
          400: '#4cc7c6',
          500: '#23afb0', // bright secondary teal
          600: '#0d8f95',
          700: '#0a757b',
          800: '#00737a', // primary deep teal
          900: '#00606c', // ink-teal (text)
        },
        // Warm secondary accents (copper / terracotta family from live site)
        copper: {
          50: '#faf5f2',
          100: '#f3e8e1',
          200: '#e6d2c7',
          300: '#d3a691', // tagline copper
          400: '#c6a9a0',
          500: '#af6e5a',
          600: '#9c5f4b',
          700: '#8c4225', // rust ink
          800: '#683f32',
          900: '#4f3127',
        },
        terracotta: '#d07154',
        tan: '#cf9b6c',
        // Semantic colour system from the panels:
        // teal = semantic/trust, crimson = keyword-only/limited,
        // peach = neutral chip, ivory = governance/evidence
        crimson: {
          100: '#fde8e0',
          300: '#f4b8a4',
          500: '#c72e0e', // keyword-only / limited-match semantic
          700: '#9f2e0e',
        },
        peach: {
          100: '#fff3e9',
          200: '#ffe5cf',
          300: '#fec99d',
          400: '#f6c195',
        },
        ivory: {
          50: '#fefefc',
          100: '#fefdf9',
          200: '#fef1e0',
        },
        cream: '#fcfbf7', // page background
        ink: '#020101',
        forest: '#133831',
        // Source categories (GOAL evidence taxonomy)
        classical: '#8c4225',
        clinical: '#00737a',
        research: '#00737a',
        media: '#c6a9a0',
      },
      fontFamily: {
        serif: ['"Libre Baskerville"', 'Merriweather', 'Georgia', 'serif'],
        sans: ['Lato', ...defaultTheme.fontFamily.sans],
        display: ['Montserrat', ...defaultTheme.fontFamily.sans],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'monospace'],
      },
    },
  },
  plugins: [],
};