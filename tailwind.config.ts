import type { Config } from 'tailwindcss'

const config: Config = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        primary: {
          50: '#edfcf5',
          100: '#d4f7e6',
          200: '#acedd2',
          300: '#76deb8',
          400: '#3ec896',
          500: '#1aad7c',
          600: '#0d8c64',
          700: '#0b7053',
          800: '#0b5943',
          900: '#0a4938',
          950: '#042920',
        },
        dark: {
          50: '#f6f6f7',
          100: '#e2e3e5',
          200: '#c4c6cb',
          300: '#9fa2a9',
          400: '#7a7e87',
          500: '#5f636c',
          600: '#4b4e56',
          700: '#3e4046',
          800: '#2d2f33',
          900: '#1a1b1e',
          950: '#0f1012',
        },
      },
    },
  },
  plugins: [],
}
export default config
