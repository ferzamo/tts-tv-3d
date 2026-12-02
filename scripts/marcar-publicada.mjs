// Marca como publicada la parte del vídeo de salida/estado.json: la que acaba de generar
// diario.mjs o la preparada en local que acaba de sacar publicar.mjs. El workflow lo ejecuta solo
// después de subir el artefacto.
import path from "node:path";
import { leerJSON } from "./lib/archivos.mjs";
import { configHorario } from "./lib/config.mjs";
import { fechaLocal, franjaDe, franjaDeTexto } from "./lib/dia.mjs";
import { entradaRegistro, guardarRegistro, leerRegistro } from "./lib/registro.mjs";
import { ENVIO_TELEGRAM, ESTADO, dirHistoria, esPrincipal } from "./lib/rutas.mjs";

/**
 * Apunta en `registro` la publicación de la parte `parte` de la historia `id`. Una historia
 * empezada con un vídeo preparado en local todavía no está en el registro: entra ahora, con los
 * datos de `leerHistoria()` (su historia.json). `telegram`: si el vídeo llegó a Telegram (para
 * ESTADO.md). Devuelve { entrada, yaEstaba, nueva }.
 */
export const marcarParte = async ({ registro, id, parte, leerHistoria, ahora, franja, zona, run, telegram }) => {
  let entrada = registro.stories.find((s) => s.id === id);
  const nueva = !entrada;
  if (nueva) {
    entrada = entradaRegistro(await leerHistoria());
    registro.stories.push(entrada);
  }
  if (entrada.published.some((p) => p.part === parte)) return { entrada, yaEstaba: true, nueva };
  entrada.published.push({
    part: parte,
    date: franja?.dia ?? fechaLocal(ahora, zona),
    hora: franja?.hora ?? null,
    // Instante real: ordena las publicaciones para turnar las historias (registro.mjs, planificar).
    at: ahora.toISOString(),
    run: run ?? null,
    ...(telegram === undefined ? {} : { telegram }),
  });
  entrada.published.sort((a, b) => a.part - b.part);
  if (entrada.published.length >= entrada.parts) entrada.status = "finished";
  return { entrada, yaEstaba: false, nueva };
};

if (esPrincipal(import.meta)) {
  const estado = await leerJSON(ESTADO);
  const registro = await leerRegistro();
  const { horas, zona } = configHorario();
  const { GITHUB_SERVER_URL, GITHUB_REPOSITORY, GITHUB_RUN_ID, FRANJA } = process.env;
  // La franja la decidió toca-hoy.mjs al empezar (el render puede acabar ya fuera de ella).
  // En local, o lanzado a mano fuera de toda franja, la de ahora o ninguna (hora: null).
  const ahora = new Date();
  // telegram.mjs enviar deja constancia solo si mandó el vídeo (si falla o no está configurado, nada).
  const envio = await leerJSON(ENVIO_TELEGRAM, null);
  const telegram = envio?.historia === estado.historia && envio?.parte === estado.parte && envio.video === true;
  const { entrada, yaEstaba, nueva } = await marcarParte({
    registro,
    id: estado.historia,
    parte: estado.parte,
    leerHistoria: () => leerJSON(path.join(dirHistoria(estado.historia), "historia.json")),
    ahora,
    franja: franjaDeTexto(FRANJA) ?? franjaDe(ahora, horas, zona),
    zona,
    run: GITHUB_RUN_ID ? `${GITHUB_SERVER_URL}/${GITHUB_REPOSITORY}/actions/runs/${GITHUB_RUN_ID}` : null,
    telegram,
  });
  if (yaEstaba) {
    console.log(`La parte ${estado.parte} de «${entrada.title}» ya estaba marcada.`);
  } else {
    await guardarRegistro(registro);
    console.log(
      `Publicada la parte ${estado.parte} de ${entrada.parts} de «${entrada.title}»` +
        (nueva ? " (empieza ahora en el registro)" : "") +
        (entrada.status === "finished" ? ". Historia terminada: deja sitio para empezar otra." : "."),
    );
  }
}
