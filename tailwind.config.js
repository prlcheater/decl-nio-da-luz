/** @type {import('tailwindcss').Config} */
export default {
  // terraMap.ts é só coordenada (386 KB) e trava a busca de classes.
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}', '!./src/lib/terraMap.ts'],
  theme: {
    extend: {
      screens: {
        // Celular na horizontal (tela baixa): o VTT compacta HUD e painéis.
        short: { raw: '(max-height: 500px)' },
      },
      colors: {
        base: '#101010',
        // 3.9.2: cards 20% mais escuros no site todo (padrão: 900 #171717, 950 #0a0a0a).
        neutral: { 900: '#121212', 950: '#080808' },
      },
      fontFamily: {
        title: ['Montserrat', 'sans-serif'],
        body: ['Syne', 'sans-serif'],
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
      },
    },
  },
  plugins: [],
}
