// Guion y dirección de prueba: el ejemplo del README (sección 19.4), copiado aquí para que los
// tests no dependan de ningún vídeo del repo.
export const guionDePrueba = () => structuredClone(GUION);
export const direccionDePrueba = () => structuredClone(DIRECCION);

const GUION = {
  "id": "2026-12-02-pedo-en-el-ascensor",
  "tema": "sin-que-te-pillen",
  "titulo": "Cómo tirarte un pedo sin que te echen la culpa",
  "premisa": "Guía paso a paso, muy seria, para sobrevivir a un pedo en un ascensor lleno",
  "famosos": [],
  "datos": [],
  "hook": "Si te tiras un pedo en un ascensor, tienes cuatro segundos.",
  "caption": "Guárdalo: algún día te salvará la vida 🙏 #humor #consejos #paridas #ascensor",
  "musica": "patron-saint-of-heists",
  "reparto": [
    {
      "id": "tu",
      "nombre": null,
      "actor": "protagonista",
      "vestuario": "oficina",
      "colores": {
        "arriba": "#dfe7f2",
        "abajo": "#2b2f3a",
        "zapatos": "#1c1a18"
      },
      "accesorios": []
    },
    {
      "id": "senora",
      "nombre": "la señora del perfume",
      "actor": "abuela",
      "vestuario": "traje",
      "colores": {
        "arriba": "#7a1f3d",
        "abajo": "#3b1020",
        "zapatos": "#141414"
      },
      "accesorios": [
        "gafas"
      ]
    },
    {
      "id": "becario",
      "nombre": "el becario",
      "actor": "joven",
      "vestuario": "casual",
      "colores": {
        "arriba": "#e3a32b",
        "abajo": "#3d4a5c",
        "zapatos": "#f2f2f2"
      },
      "accesorios": [
        "auriculares"
      ]
    },
    {
      "id": "jefe",
      "nombre": "el de contabilidad",
      "actor": "oficinista",
      "vestuario": "oficina",
      "colores": {
        "arriba": "#cfe0f2",
        "abajo": "#2d3340",
        "zapatos": "#2a1d14"
      },
      "accesorios": []
    },
    {
      "id": "guardia",
      "nombre": "el de seguridad",
      "actor": "fuerte",
      "vestuario": "uniforme",
      "colores": {
        "arriba": "#2b3a55",
        "abajo": "#1c2433",
        "zapatos": "#111111"
      },
      "accesorios": []
    }
  ],
  "sets": [
    "ascensor",
    "cuarto-seguridad"
  ],
  "frases": [
    {
      "texto": "La mayoría se queda quieta, mirando al techo.",
      "set": "ascensor",
      "luz": "fluorescente",
      "queSeVe": "Tú, rígido, mirando al techo. Los demás te miran de reojo."
    },
    {
      "texto": "Error.",
      "set": "ascensor",
      "luz": "fluorescente",
      "queSeVe": "Primer plano tuyo, golpe de zoom."
    },
    {
      "texto": "Quien no se mueve, es culpable.",
      "set": "ascensor",
      "luz": "fluorescente",
      "queSeVe": "Los otros tres giran la cabeza hacia ti a la vez."
    },
    {
      "texto": "Paso uno: arruga la nariz antes que nadie.",
      "set": "ascensor",
      "luz": "fluorescente",
      "queSeVe": "Tú olfateas el aire exageradamente."
    },
    {
      "texto": "El primero que lo huele nunca es sospechoso.",
      "set": "ascensor",
      "luz": "fluorescente",
      "queSeVe": "La señora te mira y asiente, aprobando."
    },
    {
      "texto": "Paso dos: busca un culpable.",
      "set": "ascensor",
      "luz": "fluorescente",
      "queSeVe": "Tú miras a izquierda y derecha."
    },
    {
      "texto": "El becario es perfecto.",
      "set": "ascensor",
      "luz": "fluorescente",
      "queSeVe": "El becario, con auriculares, bailando solo."
    },
    {
      "texto": "Despistado y con auriculares: no se va a defender.",
      "set": "ascensor",
      "luz": "fluorescente",
      "queSeVe": "Primer plano del becario, ajeno a todo."
    },
    {
      "texto": "Míralo fijamente y niega con la cabeza, despacio.",
      "set": "ascensor",
      "luz": "fluorescente",
      "queSeVe": "Tú niegas con la cabeza mirándolo."
    },
    {
      "texto": "Paso tres: di en voz alta que hoy había lentejas en el comedor.",
      "set": "ascensor",
      "luz": "fluorescente",
      "queSeVe": "Plano medio tuyo, muy serio; luego todos."
    },
    {
      "texto": "Ahora todos sospechan del comedor, no de ti.",
      "set": "ascensor",
      "luz": "fluorescente",
      "queSeVe": "Todos asienten, pensativos."
    },
    {
      "texto": "[whispers] Paso cuatro, el más importante.",
      "set": "ascensor",
      "luz": "fluorescente",
      "queSeVe": "La cámara se acerca despacio a tu cara."
    },
    {
      "texto": "Cuando se abran las puertas, no salgas el primero.",
      "set": "ascensor",
      "luz": "fluorescente",
      "queSeVe": "Las puertas se abren; tú no te mueves."
    },
    {
      "texto": "Salir el primero es una confesión.",
      "set": "ascensor",
      "luz": "fluorescente",
      "queSeVe": "Imagen congelada tuya, con viñeta."
    },
    {
      "texto": "Deja pasar a todos con una sonrisa educada.",
      "set": "ascensor",
      "luz": "fluorescente",
      "queSeVe": "Tú haces el gesto de «usted primero» y los demás salen."
    },
    {
      "texto": "Si alguien te mira raro, abanica el aire: qué barbaridad.",
      "set": "ascensor",
      "luz": "fluorescente",
      "queSeVe": "La señora se gira a mirarte desde fuera; tú abanicas el aire."
    },
    {
      "texto": "Con esto, nadie podrá demostrar nada.",
      "set": "ascensor",
      "luz": "fluorescente",
      "queSeVe": "Plano general: sales tú, el último, muy digno."
    },
    {
      "texto": "[sighs] Bueno. Casi nadie.",
      "set": "ascensor",
      "luz": "fluorescente",
      "queSeVe": "Corte seco a tu cara."
    },
    {
      "texto": "Porque el ascensor tiene cámara.",
      "set": "ascensor",
      "luz": "fluorescente",
      "queSeVe": "Vista desde la cámara del techo, en blanco y negro, repitiendo lo de antes."
    },
    {
      "texto": "Y el de seguridad lo ha visto todo.",
      "set": "cuarto-seguridad",
      "luz": "fluorescente",
      "queSeVe": "El guardia, con un bocadillo, mirando el monitor, que enseña el ascensor."
    },
    {
      "texto": "Y ya lo ha mandado al grupo de la oficina.",
      "set": "cuarto-seguridad",
      "luz": "fluorescente",
      "queSeVe": "Primer plano del guardia, que se ríe con el móvil en la mano."
    }
  ],
  "created": "2026-12-02",
  "queued": "2026-12-02T12:00:00.000Z"
};

const DIRECCION = [{"frase":0,"plano":"general","sujeto":"tu","camara":null,"movimiento":"acercarse","efecto":"ninguno","sonido":"pedo-corto","rotulo":null,"pantalla":null,"mecanismos":null,"repite":null,"actores":[{"id":"tu","marca":"fondo-izq","animacion":"rigido","destino":null,"miraA":null,"objeto":null},{"id":"senora","marca":"delante-izq","animacion":"quieto","destino":null,"miraA":null,"objeto":null},{"id":"becario","marca":"delante-der","animacion":"bailar-1","destino":null,"miraA":null,"objeto":null},{"id":"jefe","marca":"fondo-der","animacion":"mirar-movil","destino":null,"miraA":null,"objeto":"movil"}],"segundoPlano":null},{"frase":1,"plano":"medio","sujeto":"tu","camara":null,"movimiento":"fija","efecto":"ninguno","sonido":null,"rotulo":null,"pantalla":null,"mecanismos":null,"repite":null,"actores":[{"id":"tu","marca":"fondo-izq","animacion":"mirar-techo","destino":null,"miraA":null,"objeto":null},{"id":"senora","marca":"delante-izq","animacion":"quieto","destino":null,"miraA":null,"objeto":null},{"id":"becario","marca":"delante-der","animacion":"bailar-1","destino":null,"miraA":null,"objeto":null},{"id":"jefe","marca":"fondo-der","animacion":"mirar-movil","destino":null,"miraA":null,"objeto":"movil"}],"segundoPlano":null},{"frase":2,"plano":"primer-plano","sujeto":"tu","camara":null,"movimiento":"fija","efecto":"golpe-zoom","sonido":"disco-rayado","rotulo":"ERROR","pantalla":null,"mecanismos":null,"repite":null,"actores":[{"id":"tu","marca":"fondo-izq","animacion":"mirar-techo","destino":null,"miraA":null,"objeto":null},{"id":"senora","marca":"delante-izq","animacion":"quieto","destino":null,"miraA":null,"objeto":null},{"id":"becario","marca":"delante-der","animacion":"bailar-1","destino":null,"miraA":null,"objeto":null},{"id":"jefe","marca":"fondo-der","animacion":"mirar-movil","destino":null,"miraA":null,"objeto":"movil"}],"segundoPlano":null},{"frase":3,"plano":"general","sujeto":null,"camara":null,"movimiento":"acercarse","efecto":"ninguno","sonido":null,"rotulo":null,"pantalla":null,"mecanismos":null,"repite":null,"actores":[{"id":"tu","marca":"fondo-izq","animacion":"mirar-techo","destino":null,"miraA":null,"objeto":null},{"id":"senora","marca":"delante-izq","animacion":"quieto","destino":null,"miraA":"tu","objeto":null},{"id":"becario","marca":"delante-der","animacion":"bailar-1","destino":null,"miraA":null,"objeto":null},{"id":"jefe","marca":"fondo-der","animacion":"quieto","destino":null,"miraA":"tu","objeto":"movil"}],"segundoPlano":null},{"frase":4,"plano":"primer-plano","sujeto":"tu","camara":null,"movimiento":"fija","efecto":"ninguno","sonido":"olfateo","rotulo":"PASO 1","pantalla":null,"mecanismos":null,"repite":null,"actores":[{"id":"tu","marca":"fondo-izq","animacion":"olfatear","destino":null,"miraA":null,"objeto":null},{"id":"senora","marca":"delante-izq","animacion":"quieto","destino":null,"miraA":"tu","objeto":null},{"id":"becario","marca":"delante-der","animacion":"bailar-1","destino":null,"miraA":null,"objeto":null},{"id":"jefe","marca":"fondo-der","animacion":"quieto","destino":null,"miraA":"tu","objeto":"movil"}],"segundoPlano":null},{"frase":5,"plano":"medio","sujeto":"senora","camara":null,"movimiento":"fija","efecto":"ninguno","sonido":null,"rotulo":null,"pantalla":null,"mecanismos":null,"repite":null,"actores":[{"id":"tu","marca":"fondo-izq","animacion":"olfatear","destino":null,"miraA":null,"objeto":null},{"id":"senora","marca":"delante-izq","animacion":"asentir","destino":null,"miraA":"tu","objeto":null},{"id":"becario","marca":"delante-der","animacion":"bailar-1","destino":null,"miraA":null,"objeto":null},{"id":"jefe","marca":"fondo-der","animacion":"quieto","destino":null,"miraA":"tu","objeto":"movil"}],"segundoPlano":null},{"frase":6,"plano":"medio","sujeto":"tu","camara":null,"movimiento":"fija","efecto":"ninguno","sonido":null,"rotulo":"PASO 2","pantalla":null,"mecanismos":null,"repite":null,"actores":[{"id":"tu","marca":"fondo-izq","animacion":"quieto-nervioso","destino":null,"miraA":null,"objeto":null},{"id":"senora","marca":"delante-izq","animacion":"quieto","destino":null,"miraA":"tu","objeto":null},{"id":"becario","marca":"delante-der","animacion":"bailar-1","destino":null,"miraA":null,"objeto":null},{"id":"jefe","marca":"fondo-der","animacion":"mirar-movil","destino":null,"miraA":null,"objeto":"movil"}],"segundoPlano":null},{"frase":7,"plano":"medio","sujeto":"becario","camara":null,"movimiento":"acercarse","efecto":"ninguno","sonido":null,"rotulo":null,"pantalla":null,"mecanismos":null,"repite":null,"actores":[{"id":"tu","marca":"fondo-izq","animacion":"quieto","destino":null,"miraA":"becario","objeto":null},{"id":"senora","marca":"delante-izq","animacion":"quieto","destino":null,"miraA":"tu","objeto":null},{"id":"becario","marca":"delante-der","animacion":"bailar-1","destino":null,"miraA":null,"objeto":null},{"id":"jefe","marca":"fondo-der","animacion":"mirar-movil","destino":null,"miraA":null,"objeto":"movil"}],"segundoPlano":null},{"frase":8,"plano":"primer-plano","sujeto":"becario","camara":null,"movimiento":"fija","efecto":"ninguno","sonido":null,"rotulo":null,"pantalla":null,"mecanismos":null,"repite":null,"actores":[{"id":"tu","marca":"fondo-izq","animacion":"quieto","destino":null,"miraA":"becario","objeto":null},{"id":"senora","marca":"delante-izq","animacion":"quieto","destino":null,"miraA":"tu","objeto":null},{"id":"becario","marca":"delante-der","animacion":"bailar-1","destino":null,"miraA":null,"objeto":null},{"id":"jefe","marca":"fondo-der","animacion":"mirar-movil","destino":null,"miraA":null,"objeto":"movil"}],"segundoPlano":null},{"frase":9,"plano":"medio","sujeto":"tu","camara":null,"movimiento":"acercarse","efecto":"ninguno","sonido":null,"rotulo":null,"pantalla":null,"mecanismos":null,"repite":null,"actores":[{"id":"tu","marca":"fondo-izq","animacion":"negar-cabeza","destino":null,"miraA":"becario","objeto":null},{"id":"senora","marca":"delante-izq","animacion":"quieto","destino":null,"miraA":"becario","objeto":null},{"id":"becario","marca":"delante-der","animacion":"bailar-1","destino":null,"miraA":null,"objeto":null},{"id":"jefe","marca":"fondo-der","animacion":"mirar-movil","destino":null,"miraA":null,"objeto":"movil"}],"segundoPlano":null},{"frase":10,"plano":"medio","sujeto":"tu","camara":null,"movimiento":"fija","efecto":"ninguno","sonido":null,"rotulo":"PASO 3","pantalla":null,"mecanismos":null,"repite":null,"actores":[{"id":"tu","marca":"fondo-izq","animacion":"hablar","destino":null,"miraA":"senora","objeto":null},{"id":"senora","marca":"delante-izq","animacion":"quieto","destino":null,"miraA":"tu","objeto":null},{"id":"becario","marca":"delante-der","animacion":"bailar-1","destino":null,"miraA":null,"objeto":null},{"id":"jefe","marca":"fondo-der","animacion":"quieto","destino":null,"miraA":"tu","objeto":"movil"}],"segundoPlano":{"desdePalabra":9,"plano":"primer-plano","sujeto":"senora"}},{"frase":11,"plano":"general","sujeto":null,"camara":null,"movimiento":"orbita","efecto":"ninguno","sonido":null,"rotulo":null,"pantalla":null,"mecanismos":null,"repite":null,"actores":[{"id":"tu","marca":"fondo-izq","animacion":"asentir","destino":null,"miraA":"senora","objeto":null},{"id":"senora","marca":"delante-izq","animacion":"asentir","destino":null,"miraA":"tu","objeto":null},{"id":"becario","marca":"delante-der","animacion":"bailar-1","destino":null,"miraA":null,"objeto":null},{"id":"jefe","marca":"fondo-der","animacion":"asentir","destino":null,"miraA":"tu","objeto":"movil"}],"segundoPlano":null},{"frase":12,"plano":"primer-plano","sujeto":"tu","camara":null,"movimiento":"acercarse","efecto":"ninguno","sonido":null,"rotulo":"PASO 4","pantalla":null,"mecanismos":null,"repite":null,"actores":[{"id":"tu","marca":"fondo-izq","animacion":"quieto","destino":null,"miraA":"camara","objeto":null},{"id":"senora","marca":"delante-izq","animacion":"quieto","destino":null,"miraA":null,"objeto":null},{"id":"becario","marca":"delante-der","animacion":"bailar-1","destino":null,"miraA":null,"objeto":null},{"id":"jefe","marca":"fondo-der","animacion":"mirar-movil","destino":null,"miraA":null,"objeto":"movil"}],"segundoPlano":null},{"frase":13,"plano":"camara-set","sujeto":null,"camara":"interior-puerta","movimiento":"fija","efecto":"ninguno","sonido":null,"rotulo":null,"pantalla":null,"mecanismos":{"puertas":"abiertas"},"repite":null,"actores":[{"id":"tu","marca":"fondo-izq","animacion":"rigido","destino":null,"miraA":null,"objeto":null},{"id":"senora","marca":"delante-izq","animacion":"quieto","destino":null,"miraA":null,"objeto":null},{"id":"becario","marca":"delante-der","animacion":"quieto","destino":null,"miraA":null,"objeto":null},{"id":"jefe","marca":"fondo-der","animacion":"mirar-movil","destino":null,"miraA":null,"objeto":"movil"}],"segundoPlano":null},{"frase":14,"plano":"primer-plano","sujeto":"tu","camara":null,"movimiento":"fija","efecto":"congelar","sonido":"disco-rayado","rotulo":null,"pantalla":null,"mecanismos":null,"repite":null,"actores":[{"id":"tu","marca":"fondo-izq","animacion":"rigido","destino":null,"miraA":null,"objeto":null},{"id":"senora","marca":"delante-izq","animacion":"quieto","destino":null,"miraA":null,"objeto":null},{"id":"becario","marca":"delante-der","animacion":"quieto","destino":null,"miraA":null,"objeto":null},{"id":"jefe","marca":"fondo-der","animacion":"mirar-movil","destino":null,"miraA":null,"objeto":"movil"}],"segundoPlano":null},{"frase":15,"plano":"camara-set","sujeto":null,"camara":"general","movimiento":"fija","efecto":"ninguno","sonido":null,"rotulo":null,"pantalla":null,"mecanismos":null,"repite":null,"actores":[{"id":"tu","marca":"fondo-izq","animacion":"usted-primero","destino":null,"miraA":null,"objeto":null},{"id":"senora","marca":"delante-izq","animacion":"andar","destino":"salida-izq","miraA":null,"objeto":null},{"id":"becario","marca":"delante-der","animacion":"andar","destino":"salida-der","miraA":null,"objeto":null},{"id":"jefe","marca":"fondo-der","animacion":"andar","destino":"pasillo","miraA":null,"objeto":"movil"}],"segundoPlano":null},{"frase":16,"plano":"medio","sujeto":"senora","camara":null,"movimiento":"fija","efecto":"ninguno","sonido":null,"rotulo":null,"pantalla":null,"mecanismos":null,"repite":null,"actores":[{"id":"tu","marca":"fondo-izq","animacion":"abanicar","destino":null,"miraA":"senora","objeto":null},{"id":"senora","marca":"salida-izq","animacion":"quieto","destino":null,"miraA":"tu","objeto":null},{"id":"becario","marca":"salida-der","animacion":"andar","destino":"lejos-der","miraA":null,"objeto":null},{"id":"jefe","marca":"pasillo","animacion":"andar","destino":"lejos","miraA":null,"objeto":"movil"}],"segundoPlano":{"desdePalabra":5,"plano":"primer-plano","sujeto":"tu"}},{"frase":17,"plano":"camara-set","sujeto":"tu","camara":"rellano","movimiento":"fija","efecto":"ninguno","sonido":null,"rotulo":null,"pantalla":null,"mecanismos":null,"repite":null,"actores":[{"id":"tu","marca":"fondo-izq","animacion":"andar-elegante","destino":"fuera","miraA":null,"objeto":null},{"id":"senora","marca":"salida-izq","animacion":"andar","destino":"lejos-izq","miraA":null,"objeto":null}],"segundoPlano":null},{"frase":18,"plano":"primer-plano","sujeto":"tu","camara":null,"movimiento":"fija","efecto":"ninguno","sonido":"grillos","rotulo":null,"pantalla":null,"mecanismos":null,"repite":null,"actores":[{"id":"tu","marca":"fuera","animacion":"quieto","destino":null,"miraA":"camara","objeto":null}],"segundoPlano":null},{"frase":19,"plano":"camara-set","sujeto":null,"camara":"seguridad","movimiento":"fija","efecto":"camara-seguridad","sonido":null,"rotulo":null,"pantalla":null,"mecanismos":null,"repite":{"frase":1},"actores":[],"segundoPlano":null},{"frase":20,"plano":"camara-set","sujeto":"guardia","camara":"sobre-hombro","movimiento":"fija","efecto":"ninguno","sonido":null,"rotulo":null,"pantalla":{"donde":"monitor","muestra":"seguridad","set":"ascensor"},"mecanismos":null,"repite":{"frase":1,"set":"ascensor"},"actores":[{"id":"guardia","marca":"silla","animacion":"sentado","destino":null,"miraA":"monitor","objeto":"bocadillo"}],"segundoPlano":null},{"frase":21,"plano":"medio","sujeto":"guardia","camara":null,"movimiento":"fija","efecto":"ninguno","sonido":"movil","rotulo":null,"pantalla":null,"mecanismos":null,"repite":null,"actores":[{"id":"guardia","marca":"silla","animacion":"sentado-reirse-movil","destino":null,"miraA":null,"objeto":"movil"}],"segundoPlano":null}];
