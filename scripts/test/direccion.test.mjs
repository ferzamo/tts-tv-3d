import assert from "node:assert/strict";
import { test } from "node:test";
import { cargarBiblioteca } from "../lib/catalogo3d.mjs";
import { cargarEfectos, cargarValoresDireccion } from "../lib/catalogos.mjs";
import { validarDireccion } from "../lib/validar.mjs";
import { direccionDePrueba, guionDePrueba } from "./datos.mjs";

const contexto = async () => ({ bib: await cargarBiblioteca(), valores: await cargarValoresDireccion(), efectos: await cargarEfectos() });

test("la dirección del ejemplo es válida", async () => {
  assert.deepEqual(validarDireccion(direccionDePrueba(), guionDePrueba(), await contexto()), []);
});

test("marcas, cámaras, animaciones y objetos tienen que existir y encajar", async () => {
  const d = direccionDePrueba();
  const g = guionDePrueba();
  const p = d.find((x) => x.frase === 1);
  p.plano = "travelling";
  p.actores[0].marca = "tejado";
  p.actores[1].animacion = "volar";
  p.actores[2].destino = "fuera";
  p.actores[3].objeto = "lanzallamas";
  p.sujeto = "guardia";
  const q = d.find((x) => x.frase === 13);
  q.camara = "dron";
  q.mecanismos = { puertas: "rotas" };
  const r = d.find((x) => x.frase === 20);
  r.pantalla = { donde: "tele", muestra: "seguridad", set: "ascensor" };
  const s = d.find((x) => x.frase === 4);
  s.actores[0].objeto = "movil";
  s.actores[0].animacion = "taparse-nariz";
  s.sonido = "explosion";
  s.rotulo = "paso uno";
  const err = validarDireccion(d, g, await contexto());
  const hay = (t) => assert.ok(err.some((e) => e.includes(t)), `falta: ${t}\n${err.join("\n")}`);
  hay('plano "travelling" no existe');
  hay('no tiene la marca "tejado"');
  hay('la animación "volar" no existe');
  hay("con destino hace falta una animación que avance");
  hay('el objeto "lanzallamas" no existe');
  hay('el sujeto "guardia" no sale en el plano');
  hay('no tiene la cámara "dron"');
  hay('"puertas" no puede estar "rotas"');
  hay('no tiene la pantalla "tele"');
  hay("tiene las manos ocupadas y no puede llevar movil");
  hay('el efecto de sonido "explosion" no existe');
  hay("el rótulo va en mayúsculas");
});

test("sentarse necesita silla, repetir solo hacia atrás y el segundo plano dentro de la frase", async () => {
  const d = direccionDePrueba();
  d.find((x) => x.frase === 1).actores[0].animacion = "sentado";
  d.find((x) => x.frase === 19).repite = { frase: 20 };
  d.find((x) => x.frase === 10).segundoPlano.desdePalabra = 40;
  const err = validarDireccion(d, guionDePrueba(), await contexto());
  assert.ok(err.some((e) => e.includes('"sentado" necesita una marca con silla')));
  assert.ok(err.some((e) => e.includes("solo se puede repetir una frase anterior")));
  assert.ok(err.some((e) => e.includes("segundoPlano.desdePalabra tiene que estar entre 1 y")));
});
