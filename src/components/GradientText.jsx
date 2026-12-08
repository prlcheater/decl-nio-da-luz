import './GradientText.css';

// Texto com gradiente animado. A animação é só CSS (keyframes na GPU), sem
// JavaScript por quadro: mesma aparência da versão React Bits, custo quase zero.
export default function GradientText({
  children,
  className = '',
  colors = ['#5227FF', '#FF9FFC', '#B497CF'],
  animationSpeed = 8,
  showBorder = false,
  direction = 'horizontal',
  pauseOnHover = false,
  yoyo = true
}) {
  const vertical = direction === 'vertical';
  const gradientAngle = vertical ? 'to bottom' : direction === 'horizontal' ? 'to right' : 'to bottom right';
  // Repete a primeira cor no fim para o laço ficar contínuo.
  const style = {
    backgroundImage: `linear-gradient(${gradientAngle}, ${[...colors, colors[0]].join(', ')})`,
    backgroundSize: vertical ? '100% 300%' : direction === 'horizontal' ? '300% 100%' : '300% 300%',
    animationName: vertical ? 'gradient-text-pan-y' : 'gradient-text-pan-x',
    animationDuration: `${animationSpeed}s`,
    animationDirection: yoyo ? 'alternate' : 'normal'
  };

  return (
    <div className={`animated-gradient-text ${showBorder ? 'with-border' : ''} ${pauseOnHover ? 'pause-on-hover' : ''} ${className}`}>
      {showBorder && <div className="gradient-overlay gradient-animated" style={style} />}
      <div className="text-content gradient-animated" style={style}>
        {children}
      </div>
    </div>
  );
}
