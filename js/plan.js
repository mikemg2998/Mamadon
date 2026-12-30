// Plan base. Es de solo lectura: los registros personales viven en store.js.
export const VERSION = '1.0.0';
export const SEMANAS = 8;

export const TABLA = [
  null,
  { series: [2, 2, 1, 1, 1, 1], rir: '3 o 4', rirMin: 3 },
  { series: [2, 2, 2, 2, 2, 2], rir: '3', rirMin: 3 },
  { series: [3, 3, 2, 2, 2, 2], rir: '2 o 3', rirMin: 2 },
  { series: [3, 3, 2, 2, 2, 2], rir: '2 o 3', rirMin: 2 },
  { series: [3, 3, 3, 2, 2, 2], rir: '1 o 2', rirMin: 1 },
  { series: [3, 3, 3, 2, 2, 2], rir: '1 o 2', rirMin: 1 },
  { series: [3, 3, 3, 2, 2, 2], rir: '1 o 2', rirMin: 1 },
  { series: [3, 3, 3, 2, 2, 2], rir: '1 o 2', rirMin: 1 }
];

export const DESCANSOS = {
  basico: { nombre: 'Básicos', min: 120, max: 180, base: 150 },
  ligero: { nombre: 'Ligeros', min: 60, max: 120, base: 90 },
  encogimiento: { nombre: 'Encogimientos', min: 60, max: 90, base: 75 }
};

const ABS = { tipo: 'abdomen', nombre: 'Abdomen · 5 ejercicios a tu elección' };

// carga: 'si' exige kg; 'opcional' permite dejarla vacía.
// lado: null, 'pierna', 'brazo' o 'lado'.
// bajada: movimiento que se frena. fin: cómo termina la segunda mitad.
const e = (nombre, min, max, descanso, carga, tecnica, extra = {}) =>
  ({ tipo: 'series', nombre, min, max, descanso, carga, tecnica, lado: null, unidad: 'repeticiones', ...extra });

export const DIAS = [
  {
    id: 'lun', dia: 'Lunes', letra: 'L', nombre: 'Pierna A', foco: 'Cuádriceps y pantorrillas',
    inicio: 'Empieza con el peso corporal en las búlgaras. Añade carga cuando controles ambos lados.',
    cierre: 'Si 12 búlgaras con buena técnica se vuelven fáciles, sube un poco el peso. Si ya usas toda la carga, prueba una pausa de un segundo abajo.',
    ejercicios: [
      e('Sentadilla búlgara', 8, 12, 'basico', 'opcional', 'Apoya el pie de atrás en un banco firme. Si pierdes el equilibrio, deja ambos pies en el suelo.',
        { lado: 'pierna', tope: 'Si ya usas toda la carga, prueba una pausa de un segundo abajo.' }),
      e('Sentadilla con mancuernas', 10, 15, 'basico', 'si', 'Sujeta una pesa a cada lado. Mantén toda la planta apoyada y baja hasta donde controles.'),
      e('Peso muerto rumano', 8, 15, 'basico', 'si', 'Lleva la cadera atrás con las rodillas algo flexionadas. Mantén las pesas cerca de las piernas.'),
      e('Pantorrilla de pie a una pierna', 12, 20, 'ligero', 'opcional', 'Sujétate a un apoyo fijo. Sube el talón, haz una pausa y vuelve al suelo sin rebotes.',
        { lado: 'pierna', pantorrilla: true }),
      ABS
    ]
  },
  {
    id: 'mar', dia: 'Martes', letra: 'M', nombre: 'Pecho, hombros y tríceps', foco: 'Empuje',
    inicio: 'Verifica que las tuercas estén firmes. Elige una carga que puedas colocar y retirar con control.',
    cierre: 'Para progresar en flexiones, aumenta las repeticiones. Cuando completes todas las series con margen, prueba a elevar los pies en un escalón firme.',
    ejercicios: [
      e('Flexiones', 8, 20, 'basico', 'opcional', 'Mantén el torso firme. Si faltan repeticiones, eleva las manos sobre un apoyo estable.',
        { propio: 'flexion', bajada: 'Acerca el pecho al suelo o al apoyo. Frena más desde la mitad, con pecho y cadera alineados.', fin: 'acercar el pecho al suelo o al apoyo' }),
      e('Press de hombros de pie', 8, 12, 'basico', 'si', 'Empuja las pesas desde los hombros. Evita arquear la zona lumbar para terminar la repetición.',
        { bajada: 'Baja las pesas desde arriba de la cabeza. Frena más desde la mitad hasta llegar a la altura de los hombros.', fin: 'llegar a la altura de los hombros' }),
      e('Press con mancuernas en el suelo', 8, 15, 'basico', 'si', 'Apoya los pies y mantén las muñecas sobre los codos. Vuelve a empujar sin rebotar.',
        { bajada: 'Flexiona los codos y baja las pesas. Frena más desde la mitad hasta que la parte posterior de los brazos roce el suelo.', fin: 'rozar el suelo con la parte posterior de los brazos' }),
      e('Elevaciones laterales', 12, 20, 'ligero', 'si', 'Usa poco peso y sube los brazos sin impulso hasta una altura cómoda.',
        { bajada: 'Baja los brazos por los lados. Frena más desde la mitad hasta acercar las pesas a los muslos, sin dejarlas caer.', fin: 'acercar las pesas a los muslos' }),
      e('Flexiones con manos más juntas', 6, 15, 'basico', 'opcional', 'Coloca las manos bajo los hombros y lleva los codos cerca del cuerpo. Eleva las manos si hace falta.',
        { propio: 'flexion', bajada: 'Acerca el pecho al apoyo con los codos cerca del torso. Frena más en la mitad final sin perder la alineación.', fin: 'acercar el pecho al apoyo' })
    ]
  },
  {
    id: 'mie', dia: 'Miércoles', letra: 'X', nombre: 'Espalda y bíceps', foco: 'Tracción y trapecio',
    inicio: 'En la primera semana, prueba 2 series de 4 dominadas solo si controlas la bajada y respetas el margen previsto. Haz menos si hace falta.',
    cierre: 'Pasa de 4 y 4 dominadas a 5 y 4, luego a 5 y 5. Suma una repetición solo cuando mantengas la misma duración de bajada y el esfuerzo previsto.',
    ejercicios: [
      e('Dominadas pronas', 4, 7, 'basico', 'opcional', 'Palmas al frente, cuerpo estable y descenso controlado. Detente antes de que necesites impulso.',
        { propio: 'dominada', agarre: 'prono', bajada: 'Desciende desde arriba. Frena más desde la mitad hasta extender los codos, sin dejarte caer ni dar un tirón al final.', fin: 'terminar de extender los codos' }),
      e('Remo a una mano', 8, 15, 'basico', 'si', 'Apoya la mano libre en una superficie firme. Acerca el codo a la cadera sin girar el tronco.',
        { lado: 'brazo', bajada: 'Aleja la pesa de la cadera. Frena más desde la mitad hasta extender el brazo bajo el hombro, sin girar el torso.', fin: 'extender el brazo bajo el hombro' }),
      e('Aperturas inversas', 12, 20, 'ligero', 'si', 'Inclina el torso desde la cadera. Abre los brazos con poco peso y sin encoger los hombros.',
        { bajada: 'Baja las mancuernas en arco. Frena más desde la mitad hasta que queden bajo los hombros, sin cambiar la flexión de los codos.', fin: 'dejar las mancuernas bajo los hombros' }),
      e('Curl de bíceps con palmas arriba', 8, 15, 'ligero', 'si', 'Mantén los codos junto al torso. Usa tu carga de referencia solo si aún te quedan las repeticiones en reserva previstas.',
        { bajada: 'Extiende los codos con las palmas hacia arriba. Frena más desde la mitad hasta que los brazos queden extendidos, sin balancearte.', fin: 'terminar de extender los brazos' }),
      ABS,
      e('Encogimientos con dos mancuernas', 12, 20, 'encogimiento', 'si', 'Mantén los brazos rectos. Sube los hombros sin girarlos y haz una pausa de 1 segundo arriba.',
        { pausa: 'Pausa de 1 s arriba, antes de bajar', bajada: 'Tras la pausa, baja ambos hombros. Frena más en la mitad final hasta su posición natural, sin empujarlos hacia abajo.', fin: 'volver a la posición natural de los hombros' })
    ]
  },
  {
    id: 'jue', dia: 'Jueves', letra: 'J', nombre: 'Pierna B', foco: 'Glúteos e isquiotibiales',
    inicio: 'Antes de cargar las pesas, ensaya la bisagra de cadera. Inicia cada serie por la pierna menos fuerte.',
    cierre: 'En el peso muerto, usa el pie de atrás para equilibrarte. Deberías sentir el esfuerzo en el glúteo y en la parte posterior del muslo de la pierna que está delante.',
    ejercicios: [
      e('Peso muerto rumano con apoyo atrás', 8, 12, 'basico', 'si', 'Pon un pie algo atrás y apoya la punta. Carga la pierna delantera y lleva la cadera hacia atrás.', { lado: 'pierna' }),
      e('Zancada hacia atrás', 8, 12, 'basico', 'opcional', 'Da un paso atrás, baja con control y vuelve empujando con el pie delantero.', { lado: 'pierna' }),
      e('Puente de glúteos a una pierna', 10, 15, 'ligero', 'opcional', 'Boca arriba, empuja con el pie apoyado. Sube la pelvis sin girarla ni arquear la espalda.', { lado: 'pierna' }),
      e('Pasos de talones desde el puente', 4, 8, 'ligero', 'opcional', 'Con la cadera elevada, aleja los talones a pasitos y regresa. Acorta el recorrido si pierdes altura.', { unidad: 'recorridos', propio: 'talones' }),
      e('Pantorrilla de pie a una pierna', 12, 20, 'ligero', 'opcional', 'Usa un apoyo firme y baja despacio. Si te resulta fácil, sujeta una mancuerna con la mano libre.',
        { lado: 'pierna', pantorrilla: true })
    ]
  },
  {
    id: 'vie', dia: 'Viernes', letra: 'V', nombre: 'Torso completo', foco: 'Espalda, pecho, brazos y trapecio',
    inicio: 'Repite las dominadas con agarre neutro si está disponible. Mantén el margen de esfuerzo de esta semana.',
    cierre: 'Compara tus dominadas con las del último viernes en que usaste el mismo agarre y ritmo. Si la técnica empeora, descansa más o recorta repeticiones antes de subir la carga.',
    ejercicios: [
      e('Dominadas neutras', 4, 7, 'basico', 'opcional', 'Palmas enfrentadas. Si tu barra carece de asas paralelas, repite el agarre del miércoles.',
        { propio: 'dominada', agarre: 'neutro', eligeAgarre: true, bajada: 'Desciende sin balancearte. Frena más desde la mitad hasta extender los codos y evita soltar el peso del cuerpo de golpe.', fin: 'terminar de extender los codos' }),
      e('Flexiones', 8, 20, 'basico', 'opcional', 'Elige una altura de apoyo que te permita mantener el mismo recorrido en todas las repeticiones.',
        { propio: 'flexion', bajada: 'Acerca el pecho al suelo o al apoyo. Frena más desde la mitad, con pecho y cadera alineados.', fin: 'acercar el pecho al suelo o al apoyo' }),
      e('Remo a una mano', 8, 15, 'basico', 'si', 'Apoya la mano libre y haz una pausa breve con el codo junto al torso. No uses el impulso de la cadera.',
        { lado: 'brazo', pausa: 'Pausa breve arriba, antes de bajar', bajada: 'Tras la pausa, aleja la pesa de la cadera. Frena más desde la mitad hasta extender el brazo bajo el hombro sin girar el torso.', fin: 'extender el brazo bajo el hombro' }),
      e('Elevaciones laterales', 12, 20, 'ligero', 'si', 'Empieza ligero y baja con control. Termina la serie si empiezas a balancear el cuerpo.',
        { bajada: 'Baja los brazos por los lados. Frena más desde la mitad hasta acercar las pesas a los muslos, sin dejarlas caer.', fin: 'acercar las pesas a los muslos' }),
      e('Curl martillo', 8, 15, 'ligero', 'si', 'Palmas enfrentadas y muñecas rectas. Haz el mismo número de repeticiones con cada brazo.',
        { bajada: 'Baja las pesas con las palmas enfrentadas. Frena más desde la mitad hasta extender los codos, sin adelantar los hombros.', fin: 'terminar de extender los codos' }),
      e('Encogimiento con una mancuerna', 10, 15, 'encogimiento', 'si', 'Sin inclinar el torso, eleva solo el hombro que lleva la carga. Haz una pausa de 1 segundo arriba.',
        { lado: 'lado', pausa: 'Pausa de 1 s arriba, antes de bajar', bajada: 'Tras la pausa, baja el hombro que sostiene la carga. Frena más en la mitad final hasta su posición natural, sin inclinar el torso.', fin: 'volver a la posición natural del hombro' })
    ]
  }
];

DIAS.forEach((d, i) => {
  d.indice = i;
  d.ejercicios = d.ejercicios.map((x, j) => Object.freeze({ ...x, id: `${d.id}-${j + 1}`, pos: j + 1, diaId: d.id }));
});

export const diaPorId = id => DIAS.find(d => d.id === id);
export const ejercicioPorId = id => { for (const d of DIAS) for (const x of d.ejercicios) if (x.id === id) return x; return null; };

export const GUIA = [
  ['Peso medio', 'Promedia tres o cuatro mañanas en condiciones similares.'],
  ['Cintura', 'Mídela una vez por semana.'],
  ['Proteína', 'Objetivo orientativo de 105 a 125 g diarios.'],
  ['Si el peso se mantiene estable', 'El plan propone añadir de 150 a 200 kcal diarias y observar durante tres semanas una tendencia de unos 100 a 200 g por semana.'],
  ['Si peso y rendimiento siguen iguales', 'La guía contempla unas 100 kcal adicionales.'],
  ['Si ganas fuerza y la cintura se mantiene', 'No hace falta forzar la subida.'],
  ['Si la cintura aumenta durante varias semanas y el peso sube muy rápido', 'La guía propone reducir un poco la porción.']
];
