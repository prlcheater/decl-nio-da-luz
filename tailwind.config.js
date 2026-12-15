/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      screens: {
        // Celular na horizontal (tela baixa): o VTT compacta HUD e painéis.
        short: { raw: '(max-height: 500px)' },
      },
      colors: {
        base: '#101010',
      },
      fontFamily: {
        // 3.4: sem serifa e futurista, com os acentos do português completos.
        title: ['"Space Grotesk"', 'sans-serif'],
        body: ['"Inter Tight"', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'monospace'],
      },
      // Escala tipográfica padrão do Tailwind, com +2px em cada degrau para
      // melhorar legibilidade/acessibilidade em todo o site.
      fontSize: {
        xs: ['0.9375rem', { lineHeight: '1.125rem' }],
        sm: ['1.0625rem', { lineHeight: '1.375rem' }],
        base: ['1.125rem', { lineHeight: '1.5rem' }],
        lg: ['1.25rem', { lineHeight: '1.75rem' }],
        xl: ['1.375rem', { lineHeight: '1.75rem' }],
        '2xl': ['1.625rem', { lineHeight: '2rem' }],
        '3xl': ['2rem', { lineHeight: '2.25rem' }],
        '4xl': ['2.375rem', { lineHeight: '2.5rem' }],
        '5xl': ['3.125rem', { lineHeight: '1' }],
        '6xl': ['3.875rem', { lineHeight: '1' }],
        '7xl': ['4.625rem', { lineHeight: '1' }],
        // 3.4: degraus nomeados, os mesmos em todas as páginas.
        label: ['0.8125rem', { lineHeight: '1.125rem', letterSpacing: '0.08em' }],
        h3: ['1.25rem', { lineHeight: '1.75rem' }],
        h2: ['1.875rem', { lineHeight: '2.25rem', letterSpacing: '-0.01em' }],
        h1: ['2.5rem', { lineHeight: '2.875rem', letterSpacing: '-0.02em' }],
        display: ['clamp(2.75rem, 8vw, 4.75rem)', { lineHeight: '1.02', letterSpacing: '-0.03em' }],
      },
      // 3.4: cantos retos do HUD vêm da configuração, não de remendo no CSS.
      borderRadius: {
        md: '4px',
        lg: '4px',
        xl: '4px',
        '2xl': '4px',
      },
    },
  },
  plugins: [],
}
