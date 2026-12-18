// Plays a recording from public/audio/<slug>.ogg if one exists (e.g. la_france.ogg),
// otherwise uses the device's French voice. The turtle button plays at 60% speed.

const slugify = (s: string) =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');

let frVoice: SpeechSynthesisVoice | null = null;

function pickVoice() {
  if (!('speechSynthesis' in window)) return;
  const vs = speechSynthesis.getVoices();
  frVoice =
    vs.find(v => /^fr-FR/i.test(v.lang) && /Google|Natural|Denise|Amélie|Hortense|Henri|Paul/i.test(v.name)) ??
    vs.find(v => /^fr/i.test(v.lang)) ??
    null;
}

if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
  pickVoice();
  speechSynthesis.onvoiceschanged = pickVoice;
}

function speak(text: string, rate: number) {
  if (!('speechSynthesis' in window)) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'fr-FR';
  if (frVoice) u.voice = frVoice;
  u.rate = rate;
  speechSynthesis.speak(u);
}

export function playFrench(fr: string, slow: boolean) {
  const rate = slow ? 0.6 : 0.95;
  const audio = new Audio(`${import.meta.env.BASE_URL}audio/${slugify(fr)}.ogg`);
  audio.playbackRate = slow ? 0.6 : 1;
  audio.onerror = () => speak(fr, rate);
  audio.play().catch(() => speak(fr, rate));
}
