// "Ouvir o resultado": a voz do próprio navegador (funciona sem internet na maioria dos aparelhos).

export function podeFalar() {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

export function falar(texto: string) {
  if (!podeFalar()) return;
  const synth = window.speechSynthesis;
  synth.cancel();
  const fala = new SpeechSynthesisUtterance(texto);
  fala.lang = "pt-BR";
  const voz = synth.getVoices().find((v) => v.lang.toLowerCase().startsWith("pt"));
  if (voz) fala.voice = voz;
  fala.rate = 0.95;
  synth.speak(fala);
}
