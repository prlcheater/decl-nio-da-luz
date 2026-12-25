/** Texto simples onde só **trechos assim** ficam em negrito (descrição de habilidade gerada pela IA). */
export default function TextoNegrito({ texto }: { texto: string }) {
  return <>{texto.split(/(\*\*[^*]+\*\*)/g).map((parte, i) => parte.startsWith('**') && parte.endsWith('**') && parte.length > 4
    ? <strong key={i} className="font-semibold text-neutral-200">{parte.slice(2, -2)}</strong>
    : parte)}</>
}
