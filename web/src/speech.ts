// One voice only: the device's French voice, chosen once. The turtle button plays at 60% speed.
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

export function playFrench(fr: string, slow: boolean) {
  if (!('speechSynthesis' in window)) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(fr);
  u.lang = 'fr-FR';
  if (frVoice) u.voice = frVoice;
  u.rate = slow ? 0.6 : 0.95;
  speechSynthesis.speak(u);
}
