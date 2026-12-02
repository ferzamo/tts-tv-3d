import { loadFont as cargarMontserrat } from "@remotion/google-fonts/Montserrat";
import { loadFont as cargarPlayfair } from "@remotion/google-fonts/PlayfairDisplay";

// Solo los pesos y subconjuntos que se usan: menos descargas y render más rápido.
export const { fontFamily: MONTSERRAT } = cargarMontserrat("normal", {
  weights: ["700", "800", "900"],
  subsets: ["latin", "latin-ext"],
});

export const { fontFamily: PLAYFAIR } = cargarPlayfair("italic", {
  weights: ["700", "800"],
  subsets: ["latin", "latin-ext"],
});
