// 5.9: a entrada de Destinos quando a página ainda está a caminho (rede lenta).
// Só aparece depois de um instante, para quem já tem a página baixada não ver nada.
// Tudo em CSS, só com transform e opacity.
export default function ChegadaDestinos() {
  return (
    <div role="status" aria-live="polite" className="d2-fundo fixed inset-0 z-[90] flex items-center justify-center">
      <div aria-hidden className="d2-nebulosa absolute inset-0 opacity-70" />
      <div className="d2-chegada relative flex flex-col items-center gap-7">
        <span aria-hidden className="relative block h-28 w-28">
          <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full text-[#dbe7ff]" fill="none" stroke="currentColor">
            <circle cx="50" cy="50" r="48" strokeOpacity="0.14" vectorEffect="non-scaling-stroke" />
          </svg>
          <svg viewBox="0 0 100 100" className="d2-chegada-orbita absolute inset-0 h-full w-full text-[#dbe7ff]" fill="none" stroke="currentColor">
            <circle cx="50" cy="50" r="40" strokeOpacity="0.45" strokeDasharray="1 5" vectorEffect="non-scaling-stroke" />
            <circle cx="50" cy="10" r="3" fill="#67e8f9" stroke="none" />
          </svg>
          <span className="d2-chegada-terra absolute left-1/2 top-1/2 h-9 w-9 -translate-x-1/2 -translate-y-1/2 rounded-full" />
        </span>
        <p className="font-title text-sm font-bold uppercase tracking-[0.32em] text-white">
          Carregando destinos
          <span aria-hidden className="d2-chegada-ponto">.</span><span aria-hidden className="d2-chegada-ponto [animation-delay:200ms]">.</span><span aria-hidden className="d2-chegada-ponto [animation-delay:400ms]">.</span>
        </p>
      </div>
    </div>
  )
}
