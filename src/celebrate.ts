// Confetti when a lesson or a whole book is finished. A lesson gets a burst; a book gets a bigger, longer one
// with a banner. Pure DOM and CSS, so no extra library. Turned off for people who ask for reduced motion.

const COLORS = ['#7c5cff', '#22d3ee', '#f59e0b', '#f43f5e', '#22c55e', '#fde047', '#f472b6'];

export function celebrate(kind: 'lesson' | 'book') {
  if (typeof document === 'undefined') return;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;

  const big = kind === 'book';
  const count = big ? 260 : 90;
  const layer = document.createElement('div');
  layer.className = `confetti-layer${big ? ' big' : ''}`;
  layer.setAttribute('aria-hidden', 'true');

  for (let i = 0; i < count; i++) {
    const piece = document.createElement('span');
    const size = big ? 7 + Math.random() * 10 : 6 + Math.random() * 6;
    const drift = (Math.random() - 0.5) * (big ? 420 : 220);
    const spin = Math.random() * 720 - 360;
    const delay = Math.random() * (big ? 1.4 : 0.4);
    const duration = (big ? 3 : 2.2) + Math.random() * 1.4;
    piece.className = 'confetti-piece';
    piece.style.cssText = [
      `left:${Math.random() * 100}vw`,
      `width:${size}px`,
      `height:${size * (0.4 + Math.random() * 0.6)}px`,
      `background:${COLORS[i % COLORS.length]}`,
      `border-radius:${Math.random() < 0.3 ? '50%' : '2px'}`,
      `animation-duration:${duration}s`,
      `animation-delay:${delay}s`,
      `--drift:${drift}px`,
      `--spin:${spin}deg`,
    ].join(';');
    layer.appendChild(piece);
  }

  const banner = document.createElement('div');
  banner.className = 'confetti-banner';
  banner.textContent = big ? 'Book complete! 🏆' : 'Lesson complete! ✨';
  layer.appendChild(banner);

  document.body.appendChild(layer);
  window.setTimeout(() => layer.remove(), big ? 5500 : 3200);
}
