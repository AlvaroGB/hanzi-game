import sourceUIStringOverrides from '../ui-string-overrides.source.json';

export const UI_LANGUAGE_OPTIONS = [
  { code: 'en', label: 'English' },
  { code: 'spanish', label: 'Español' },
];

const UI_STRING_OVERRIDES_STORAGE_KEY = 'hanzi_ui_string_overrides_v1';
const I18N_OVERRIDES_EVENT = 'hanzi-i18n-overrides-changed';
const SOURCE_UI_STRING_OVERRIDES = {
  en: typeof sourceUIStringOverrides?.en === 'object' && sourceUIStringOverrides.en ? sourceUIStringOverrides.en : {},
  spanish: typeof sourceUIStringOverrides?.spanish === 'object' && sourceUIStringOverrides.spanish ? sourceUIStringOverrides.spanish : {},
};

const UI_STRINGS = {
  spanish: {
    'Settings': 'Configuración',
    'Send Feedback': 'Enviar comentario',
    'Guide': 'Guía',
    'Record': 'Progreso',
    'Your Record': 'Tu progreso',
    'Sign out': 'Cerrar sesión',
    'Sign in': 'Iniciar sesión',
    'Sign in with Google': 'Iniciar sesión con Google',
    'Guest': 'Invitado',
    'Daily Goal': 'Meta diaria',
    'App Language': 'Idioma de la app',
    'Translation Language': 'Idioma de la app',
    'Target Level': 'Nivel objetivo',
    'Fullscreen': 'Pantalla completa',
    'Music': 'Música',
    'Audio': 'Audio',
    'Sound Effects': 'Efectos de sonido',
    'Voice': 'Voz',
    'Leaving Hanzi Samurai': 'Saliendo de Hanzi Samurai',
    "You'll be taken to an external site (ko-fi.com). Your study progress is saved automatically.": 'Vas a salir a un sitio externo (ko-fi.com). Tu progreso de estudio se guarda automáticamente.',
    'Stay': 'Quedarme',
    'Continue to Ko-fi': 'Continuar a Ko-fi',
    'Support the Developer': 'Apoyar al desarrollador',
    'Streak:': 'Racha:',
    'day': 'día',
    'days': 'días',
    '🔥 {count} {unit}': '🔥 {count} {unit}',
    'Upgrade': 'Mejorar',
    'See Plans': 'Ver planes',
    'Student Portal': 'Portal del estudiante',
    "You're in!": 'Ya estás dentro',
    'Enter your class code': 'Introduce tu código de clase',
    'Ask your teacher for the 6-character code.': 'Pide a tu profesor el código de 6 caracteres.',
    'Code not found — check with your teacher.': 'Código no encontrado; revísalo con tu profesor.',
    'Something went wrong. Please try again.': 'Algo salió mal. Vuelve a intentarlo.',
    'Looking up…': 'Buscando…',
    'Join Class': 'Unirse a la clase',
    "Sign in with Google first so your progress is saved to your teacher's roster.": 'Primero inicia sesión con Google para que tu progreso se guarde en la lista de tu profesor.',
    'Exit Student Portal': 'Salir del portal del estudiante',
    'Customer': 'Cliente',
    'Teacher Dashboard': 'Panel docente',
    'Begin Training': 'Empezar sesión inteligente',
    'Session Complete': 'Sesión completada',
    'Another Round': 'Otra ronda',
    'Next session: {count} {unit} ready to study': 'Próxima sesión: {count} {unit} listas para estudiar',
    'Preview Class': 'Clase de vista previa',
    'Preview mode': 'Modo de vista previa',
    'You are viewing demo classroom data. Teacher analytics, roster management, and real class tools are included with the teacher subscription.': 'Estás viendo datos demo del aula. La analítica docente, la gestión de alumnos y las herramientas de clase reales están incluidas en la suscripción Teacher.',
    'English': 'Inglés',
    'Español': 'Español',
    'Close': 'Cerrar',
    'Back to Menu': 'Volver al menú',
    'Send': 'Enviar',
    'Thanks for your feedback!': 'Gracias por tu comentario',
    'Your message has been sent.': 'Tu mensaje se ha enviado.',
    'Something went wrong': 'Algo salió mal',
    'The app hit a snag and needs a quick reset.': 'La app encontró un problema y necesita reiniciarse.',
    'Guide': 'Guía',
    'Mastery': 'Dominio',
    'Extra': 'Extra',
    'Study': 'Estudiar',
    'Smart Study': 'Sesión inteligente',
    'Sentence Builder': 'Constructor de frases',
    'Mind Map': 'Mapa mental',
    'Recall': 'Recordar',
    'Read': 'Leer',
    'Listen': 'Escuchar',
    'Use': 'Usar',
    'Build': 'Construir',
    'Link': 'Relacionar',
    'Track': 'Seguimiento',
    'Pronounce': 'Pronunciar',
    'Write': 'Escribir',
    'Noun': 'Sustantivo',
    'Verb': 'Verbo',
    'Adjective': 'Adjetivo',
    'Adverb': 'Adverbio',
    'Pronoun': 'Pronombre',
    'Measure Word': 'Clasificador',
    'Measure word': 'Clasificador',
    'Number': 'Número',
    'Preposition': 'Preposición',
    'Localizer': 'Localizador',
    'Conjunction': 'Conjunción',
    'Particle': 'Partícula',
    'Modal Verb': 'Verbo modal',
    'Interjection': 'Interjección',
    'Phrase': 'Expresión',
    'literary': 'literario',
    'formal': 'formal',
    'spoken': 'oral',
    'Words studied today': 'Palabras estudiadas hoy',
    'Sessions': 'Sesiones',
    'to study': 'para estudiar',
    'ready to study': 'listas para estudiar',
    'Grammar · Studied': 'Gramática · Estudiada',
    'Next →': 'Siguiente →',
    'Forgot': 'Ni idea',
    'Hard': 'Difícil',
    'Good': 'Bien',
    'Again': 'Otra vez',
    'Easy': 'Fácil',
    'Tap to reveal': 'Toca para revelar',
    'Tap to continue': 'Toca para continuar',
    'Tap to study': 'Toca para estudiar',
    'Say it in Chinese:': 'Dilo en chino:',
    'What does this mean?': '¿Qué significa esto?',
    'Repeat aloud': 'Repítelo en voz alta',
    'Repeat the sentence aloud:': 'Repite la frase en voz alta:',
    'Say the full sentence, then rate yourself': 'Di la frase completa y luego valórate',
    'Read the chunk aloud': 'Lee el bloque en voz alta',
    'Classifier fluency': 'Fluidez con clasificadores',
    'Classifier:': 'Clasificador:',
    'What measure word?': '¿Qué clasificador?',
    'Has {count} hanzi.': 'Tiene {count} hanzi.',
    'What does this 字 mean?': '¿Qué significa este 字?',
    'Unlock this word to add it to your study set': 'Desbloquea esta palabra para añadirla a tu set de estudio',
    'tap to unlock': 'toca para desbloquear',
    'Cancel': 'Cancelar',
    'Unlock': 'Desbloquear',
    'Pattern': 'Patrón',
    'Examples': 'Ejemplos',
    'Study {count} more words to unlock': 'Estudia {count} palabras más para desbloquear',
    'Study this word to unlock': 'Estudia esta palabra para desbloquearla',
    'All HSK': 'Todos los HSK',
    'All Types': 'Todos los tipos',
    'Patterns': 'Patrones',
    'Particles': 'Partículas',
    'Prepositions': 'Preposiciones',
    'Clear': 'Quitar filtros',
    'No words match your search': 'No hay palabras que coincidan con tu búsqueda',
    'Study to unlock new words': 'Estudia para desbloquear nuevas palabras',
    'Locked for now': 'Bloqueado por ahora',
    'Your first session unlocks the map': 'Tu primera sesión desbloquea el mapa',
    'Your first completed training session unlocks the map': 'Tu primera sesión inteligente completada desbloquea el mapa',
    'Your first completed Smart Session unlocks the map': 'Tu primera sesión inteligente completada desbloquea el mapa',
    'You will learn a few core HSK 1 words first. After that, this library starts filling in with your progress.': 'Primero aprenderás unas pocas palabras clave de HSK 1. Después, esta biblioteca empezará a llenarse con tu progreso.',
    'Go start your first session': 'Ir a empezar mi primera sesión inteligente',
    'Go finish your first training session': 'Ir a terminar mi primera sesión inteligente',
    'Go finish your first Smart Session': 'Ir a terminar tu primera sesión inteligente',
    'Come back here once you have met a few words.': 'Vuelve aquí cuando ya hayas conocido unas pocas palabras.',
    'Come back once you complete it.': 'Vuelve cuando la completes.',
    'View mastery details': 'Ver detalle de dominio',
    'Your mastery appears here after your first unlocked words': 'Tu dominio aparecerá aquí después de desbloquear tus primeras palabras',
    'Separable': 'Separables',
    'Separable verb': 'Verbo separable',
    'Has alternate form': 'Tiene una forma alternativa',
    'Variant': 'Variante',
    'Grammar Tip': 'Consejo gramatical',
    'Separable Verbs (离合词)': 'Verbos separables (离合词)',
    'These are verb-object compounds that look like single words but can be split apart in certain grammar patterns. The verb and object separate when other elements need to go between them.': 'Son compuestos de verbo y objeto que parecen una sola palabra, pero pueden separarse en ciertos patrones gramaticales. El verbo y el objeto se separan cuando otros elementos deben ir en medio.',
    'Common Split Patterns': 'Patrones frecuentes de separación',
    'Past tense: 吃了饭 (ate), 见了面 (met)': 'Pasado: 吃了饭 (comió), 见了面 (se vieron).',
    'Experience: 见过面 (have met), 结过婚 (been married)': 'Experiencia: 见过面 (se han visto), 结过婚 (ha estado casado).',
    "Inability: 睡不着觉 (can't sleep), 帮不了忙 (can't help)": 'Imposibilidad: 睡不着觉 (no puede dormir), 帮不了忙 (no puede ayudar).',
    'Insert quantity/adjective: 唱一首歌 (sing a song), 生他的气 (angry at him)': 'Inserta cantidad o adjetivo: 唱一首歌 (cantar una canción), 生他的气 (enfadarse con él).',
    'Key Rule': 'Regla clave',
    'You cannot put 了 after the whole word. Say 吃了饭, not 吃饭了. The aspect marker goes between the verb and object.': 'No puedes poner 了 después de toda la palabra. Se dice 吃了饭, no 吃饭了. El marcador aspectual va entre el verbo y el objeto.',
    'Tip: When you see a Separable badge on a word, try making sentences where you split it — this is key to sounding natural in Chinese!': 'Consejo: cuando veas la etiqueta de separable en una palabra, intenta crear frases donde la separes; es clave para sonar natural en chino.',
    'Word Variants (词语变体)': 'Variantes de palabra (词语变体)',
    'Chinese words often exist in short and long forms. Both are correct — the short form tends to be more casual and spoken, while the long form is clearer and more common in writing.': 'Las palabras chinas suelen existir en forma corta y larga. Ambas son correctas: la forma corta tiende a ser más coloquial y oral, mientras que la larga es más clara y más común al escribir.',
    'With object': 'Con objeto',
    'Without object': 'Sin objeto',
    'highlighted': 'resaltado',
    "What's an object?": '¿Qué es un objeto?',
    'No examples available yet': 'Aún no hay ejemplos disponibles',
    'Character Breakdown': 'Desglose del carácter',
    'Separable Verb': 'Verbo separable',
    'Insert 了/过/modifier between verb and object': 'Inserta 了/过/modificador entre el verbo y el objeto',
    'Tap for grammar': 'Toca para ver la gramática',
    'Also appears as': 'También aparece como',
    'Antonym': 'Antónimo',
    'Related Quantity Words': 'Palabras de cantidad relacionadas',
    'Other meanings of {hanzi}': 'Otros significados de {hanzi}',
    'Looks like': 'Se parece a',
    'vs': 'vs',
    'rare / non-HSK': 'raro / no HSK',
    'Back to {hanzi}': 'Volver a {hanzi}',
    'Report issue with this word': 'Informar de un problema con esta palabra',
    'also:': 'también:',
    'V + insert + O': 'V + inserción + O',
    'Skill Progress': 'Progreso por habilidad',
    'Stats': 'Estadísticas',
    'Since first seen': 'Desde que apareció por primera vez',
    'Avg speed': 'Velocidad media',
    'Isolation acc.': 'Precisión aislada',
    'Review Depth': 'Profundidad de repaso',
    'Across {count} skills': 'Abarca {count} habilidades',
    'Next Review': 'Próximo repaso',
    'Due now': 'Toca ahora',
    'In {time}': 'En {time}',
    'Overdue by {time}': 'Retrasado {time}',
    '{count}d window': 'Ventana de {count}d',
    'Longest Hold': 'Retención máxima',
    '{count}d': '{count}d',
    '{context}% vs {isolation}% isolated': '{context}% vs {isolation}% aislado',
    'Sentence accuracy': 'Precisión en frases',
    'Isolation Accuracy': 'Precisión aislada',
    'Outside sentences': 'Fuera de frases',
    'Average Pace': 'Ritmo medio',
    'Response rhythm': 'Ritmo de respuesta',
    'Main Confusion': 'Confusión principal',
    'Best in {strong}; needs support in {weak}.': 'Va mejor en {strong}; necesita refuerzo en {weak}.',
    'Tracked in {count} skills.': 'Registrada en {count} habilidades.',
    'Tracking starts after the first review.': 'El seguimiento empieza tras el primer repaso.',
    'Often confused with': 'Se confunde a menudo con',
    'The object is the thing or person that receives the action of the verb.': 'El objeto es la cosa o persona que recibe la acción del verbo.',
    'I eat an apple.': 'Yo como una manzana.',
    'Subject + Verb + Object': 'Sujeto + Verbo + Objeto',
    'Some verbs can work with an object (transitive) or without one (intransitive):': 'Algunos verbos pueden funcionar con objeto (transitivos) o sin él (intransitivos):',
    'She sings a song. (transitive)': 'Ella canta una canción. (transitivo)',
    'She sings very well. (intransitive)': 'Ella canta muy bien. (intransitivo)',
    'In these examples, the verb is in gold and the object is in blue.': 'En estos ejemplos, el verbo está en dorado y el objeto en azul.',
    '{count} more variant to discover': '{count} variante más por descubrir',
    '{count} more antonym to discover': '{count} antónimo más por descubrir',
    '{count} antonym to discover': '{count} antónimo por descubrir',
    '{count} more to discover': '{count} más por descubrir',
    '{count} more meaning to discover': '{count} significado más por descubrir',
    'Common Patterns': 'Patrones frecuentes',
    'Dropping a character': 'Omitir un carácter',
    'The shorter form is more informal and often used in fast speech.': 'La forma corta es más informal y suele usarse al hablar rápido.',
    'Adding a complement': 'Añadir un complemento',
    'The longer form adds a result complement emphasizing completion.': 'La forma larga añade un complemento resultativo que enfatiza la culminación.',
    'Formal ↔ casual register': 'Registro formal ↔ coloquial',
    'Shortened forms are intimate or colloquial; full forms are neutral.': 'Las formas abreviadas son íntimas o coloquiales; las completas son neutras.',
    "What's NOT a variant": 'Qué NO es una variante',
    "Adding 子/儿/们 usually changes the word's meaning or register, so these are tracked as separate entries rather than variants.": 'Añadir 子/儿/们 suele cambiar el significado o el registro, así que se tratan como entradas separadas y no como variantes.',
    'Tip: Both forms appear as separate study cards. Learning to recognize and use both makes you sound natural — short forms in conversation, long forms in writing.': 'Consejo: ambas formas aparecen como tarjetas separadas. Aprender a reconocerlas y usarlas te hace sonar natural: formas cortas al hablar, formas largas al escribir.',
    '记得→记 (remember), 觉得→觉 (feel), 认识→识 (know)': '记得→记 (recordar), 觉得→觉 (sentir), 认识→识 (conocer)',
    '看→看见 (see/spot), 听→听见 (hear), 找→找到 (find)': '看→看见 (ver/distinguir), 听→听见 (oír), 找→找到 (encontrar)',
    '牛奶→奶 (milk), 妈妈→妈 (mom), 爸爸→爸 (dad)': '牛奶→奶 (leche), 妈妈→妈 (mamá), 爸爸→爸 (papá)',
    'e.g.': 'p. ej.',
    'e.g. V了O': 'p. ej. V了O',
    'Thank you for your feedback!': 'Gracias por tu comentario',
    'Bug reports, ideas, or anything on your mind — we read every message.': 'Informes de fallos, ideas o cualquier cosa que tengas en mente: leemos todos los mensajes.',
    'Write your feedback here...': 'Escribe aquí tu comentario...',
    'Seasons': 'Estaciones',
    'Weather': 'Tiempo',
    'Nature': 'Naturaleza',
    'Animals': 'Animales',
    'Family': 'Familia',
    'People': 'Personas',
    'Body': 'Cuerpo',
    'Health': 'Salud',
    'Emotions': 'Emociones',
    'Colors': 'Colores',
    'Numbers': 'Números',
    'Time': 'Tiempo',
    'Calendar': 'Calendario',
    'Food': 'Comida',
    'Drinks': 'Bebidas',
    'School': 'Escuela',
    'Transport': 'Transporte',
    'Directions': 'Direcciones',
    'Places': 'Lugares',
    'Home': 'Hogar',
    'Jobs': 'Trabajo',
    'Sports': 'Deportes',
    'Clothing': 'Ropa',
    'Tech': 'Tecnología',
    'Money': 'Dinero',
    'Communication': 'Comunicación',
    'Entertainment': 'Entretenimiento',
    'Geography': 'Geografía',
    'Travel': 'Viajes',
    'Work': 'Trabajo',
    'Society': 'Sociedad',
    'Science': 'Ciencia',
    'Daily': 'Diario',
    'Social': 'Social',
    'Thinking': 'Pensamiento',
    'Movement': 'Movimiento',
    'Descriptions': 'Descripciones',
    'Evaluation': 'Evaluación',
    'Change': 'Cambio',
    'Quantity': 'Cantidad',
    'Reading': 'Lectura',
    'Relationships': 'Relaciones',
    'Competition': 'Competición',
    'Life': 'Vida',
    'Ability': 'Capacidad',
    'Which one means "{meaning}"?': '¿Cuál significa "{meaning}"?',
    'different char': 'carácter distinto',
    '← correct': '← correcto',
    'Correct': 'Correcto',
    'Your choice': 'Tu elección',
    'Try again': 'Inténtalo otra vez',
    'What does this character mean?': '¿Qué significa este carácter?',
    'What does {hanzi} mean here?': '¿Qué significa {hanzi} aquí?',
    'Which word completes this sentence?': '¿Qué palabra completa esta frase?',
    '{hanzi} fits perfectly': '{hanzi} encaja perfectamente',
    'The correct word is {hanzi} ({meaning})': 'La palabra correcta es {hanzi} ({meaning})',
    'Which pinyin matches how this is actually spoken?': '¿Qué pinyin coincide con cómo se pronuncia realmente?',
    'Which word did you hear?': '¿Qué palabra has oído?',
    'Learn to distinguish between {pair}.': 'Aprende a distinguir entre {pair}.',
    'Play audio': 'Reproducir audio',
    'Tip': 'Consejo',
    'When two 3rd tones come together, the first one usually changes to 2nd tone in real speech. The second syllable stays 3rd tone.': 'Cuando dos terceros tonos van juntos, el primero suele cambiar a segundo tono en el habla real. La segunda sílaba se mantiene en tercer tono.',
    '一 changes from yī to yí before a 4th-tone syllable. It rises to make the transition smoother in real speech.': '一 cambia de yī a yí antes de una sílaba en cuarto tono. Sube para que la transición suene más natural en el habla real.',
    '一 changes from yī to yì before a 1st, 2nd, or 3rd-tone syllable. It becomes a sharp 4th tone in real speech.': '一 cambia de yī a yì antes de una sílaba en primer, segundo o tercer tono. Se vuelve un cuarto tono marcado en el habla real.',
    '不 changes from bù to bú before a 4th-tone syllable. It rises to make the transition smoother in real speech.': '不 cambia de bù a bú antes de una sílaba en cuarto tono. Sube para que la transición suene más natural en el habla real.',
    'Which character?': '¿Qué carácter?',
    'Spot the Component': 'Encuentra el componente',
    'Build the Character': 'Construye el carácter',
    'Think of at least one character you know that uses this component.': 'Piensa en al menos un carácter que conozcas que use este componente.',
    '{count} character in your vocab': '{count} carácter en tu vocabulario',
    '{count} characters in your vocab': '{count} caracteres en tu vocabulario',
    'Learn Chinese the way your brain actually works.': 'Aprende chino de la forma en que realmente funciona tu cerebro.',
    'Six skills. One word at a time.': 'Seis habilidades. Una palabra cada vez.',
    'Every word you learn is trained across recall, read, listen, use, pronounce, and write — your weakest skill always gets priority.': 'Cada palabra se entrena en recordar, leer, escuchar, usar, pronunciar y escribir; la habilidad más débil siempre tiene prioridad.',
    'Your progress, visualized.': 'Tu progreso, visualizado.',
    'Class progress at a glance': 'El progreso de la clase, de un vistazo',
    'Open the dashboard to review activity, weak skills, and class trends.': 'Abre el panel para revisar la actividad, las habilidades débiles y las tendencias de la clase.',
    'Review student activity, weakest skills, and class progress': 'Revisa la actividad del alumnado, las habilidades más débiles y el progreso de la clase',
    'Open demo analytics and see how class tracking works': 'Abre analíticas de ejemplo y descubre cómo funciona el seguimiento de la clase',
    'As you study, your skill map fills in. Study 10 words to unlock it.': 'A medida que estudias, tu mapa de habilidades se completa. Estudia 10 palabras para desbloquearlo.',
    '5 minutes a day.': '5 minutos al día.',
    "That's all it takes. Your first session starts now.": 'Eso es todo lo que hace falta. Tu primera sesión inteligente empieza ahora.',
    'Discover 10 words': 'Descubre 10 palabras',
    'to reveal your skill map': 'para revelar tu mapa de habilidades',
    "Today's goal reached": 'Meta de hoy alcanzada',
    'Your study awaits': 'Tu estudio te espera',
    'Focus: {a} · {b}': 'Enfoque: {a} · {b}',
    'or tap a skill on the chart to focus there': 'o toca una habilidad del gráfico para centrarte en ella',
    'Browse Mind Map': 'Explorar mapa mental',
    'Study Complete!': 'Sesión completada',
    'Review Complete!': 'Repaso completado',
    'Next Stage →': 'Siguiente etapa →',
    'New Grammar Unlocked!': 'Nueva gramática desbloqueada',
    'Check Study or Mind Map → Grammar': 'Mira Estudiar o Mapa mental → Gramática',
    'Study is now unlocked — test what you learned →': 'Estudiar ya está desbloqueado: prueba lo que aprendiste →',
    'New': 'Nueva',
    'Long-term': 'A largo plazo',
    'Untouched': 'Sin tocar',
    'Learning': 'Aprendiendo',
    'Stable': 'Estable',
    'Introduced {count}': '{count} introducidas',
    'Got it {count}/{total}': 'Bien {count}/{total}',
    'Knew it · {count} words': 'Sabidas · {count} palabras',
    'Knew it · {count} word': 'Sabida · {count} palabra',
    'Needs practice · {count} words': 'Necesitan práctica · {count} palabras',
    'Needs practice · {count} word': 'Necesita práctica · {count} palabra',
    'Newly introduced · {count} words': 'Recién introducidas · {count} palabras',
    'Newly introduced · {count} word': 'Recién introducida · {count} palabra',
    'Strong': 'Fuerte',
    'Avg': 'Media',
    'Memory · {count} days ago': 'Memoria · hace {count} días',
    'Memory · {count} day ago': 'Memoria · hace {count} día',
    'Memory · {count} days': 'Memoria · {count} días',
    'Memory · {count} day': 'Memoria · {count} día',
    'Try another skill, unlock a few more words in the Mind Map, or come back when your next study window opens.': 'Prueba otra habilidad, desbloquea algunas palabras más en el Mapa mental o vuelve cuando se abra tu próxima ventana de estudio.',
    'Class is {pct}% ready for HSK {level} — on track': 'La clase está al {pct}% para HSK {level}; va por buen camino',
    'Only {pct}% class readiness for HSK {level} — consider slowing pace': 'La clase solo está al {pct}% para HSK {level}; conviene bajar el ritmo',
    'Class-wide weakness: {skill} ({pct}%) — consider group exercises': 'Debilidad general de la clase: {skill} ({pct}%); convienen ejercicios grupales',
    '{count} words unseen by most students — introduce in upcoming lessons': '{count} palabras no vistas por la mayoría del alumnado; introdúcelas en próximas lecciones',
    'Hardest words for the class: {names} — review in next session': 'Palabras más difíciles para la clase: {names}; revísalas en la próxima sesión',
    '{count} student inactive for 5+ days': '{count} estudiante inactivo durante más de 5 días',
    '{count} students inactive for 5+ days': '{count} estudiantes inactivos durante más de 5 días',
    'Strong HSK {level} progress — {pct}% mastered': 'Buen progreso en HSK {level}: {pct}% dominado',
    'Only {pct}% of HSK {level} vocab mastered — needs focused study': 'Solo {pct}% del vocabulario HSK {level} está dominado; hace falta estudio enfocado',
    'Strong receptive skills but weak production — assign more speaking/writing practice': 'Buenas habilidades receptivas pero producción débil; conviene practicar más hablar y escribir',
    'Unusual pattern: productive skills stronger than receptive — may need more reading/listening input': 'Patrón poco habitual: la producción es más fuerte que la recepción; quizá necesita más lectura y escucha',
    '{weakest} is significantly weaker than {strongest} — targeted drills recommended': '{weakest} es claramente más débil que {strongest}; se recomiendan ejercicios específicos',
    '{count} overdue words — retention at risk without review': '{count} palabras atrasadas; la retención corre riesgo sin repaso',
    'No overdue words — great review discipline': 'No hay palabras atrasadas; excelente disciplina de repaso',
    'Confusing {count} character pairs — consider explicit contrast drills': 'Hay confusión entre {count} pares de caracteres; convienen ejercicios de contraste',
    '{fragile} fragile words vs {mastered} mastered — needs more repetition before exam': '{fragile} palabras frágiles frente a {mastered} dominadas; hace falta más repetición antes del examen',
    'Never': 'Nunca',
    'Today': 'Hoy',
    'Yesterday': 'Ayer',
    '{count}d ago': 'hace {count} d',
    '{count}w ago': 'hace {count} sem',
    '{count}mo ago': 'hace {count} mes',
    'Not enough data yet.': 'Aún no hay suficientes datos.',
    'No overdue words — great!': 'No hay palabras atrasadas. Muy bien.',
    'No confusable pairs recorded yet.': 'Todavía no hay pares confundibles registrados.',
    'Receptive': 'Receptivo',
    'Productive': 'Productivo',
    '(recall + reading + listening)': '(recordar + leer + escuchar)',
    '(speaking + phonetics + writing)': '(usar + pronunciar + escribir)',
    'Hanzi': 'Hanzi',
    'Pinyin': 'Pinyin',
    'English': 'Traducción',
    'Days Overdue': 'Días de atraso',
    'Skill Profile': 'Perfil de habilidades',
    'Receptive vs Productive': 'Receptivo vs productivo',
    'HSK Coverage': 'Cobertura HSK',
    'Strongest Words': 'Palabras más fuertes',
    'Weakest Words': 'Palabras más débiles',
    'Most Overdue Words': 'Palabras más atrasadas',
    'Confusable Pairs': 'Pares confundibles',
    'Insights': 'Ideas clave',
    'Gap Analysis': 'Análisis de brechas',
    '(click to collapse)': '(toca para plegar)',
    '(click to expand)': '(toca para desplegar)',
    'Hardest Words': 'Palabras más difíciles',
    'Most Confused Pairs': 'Pares más confundidos',
    'Weakest Skills (Class Average)': 'Habilidades más débiles (promedio de clase)',
    'Coverage Gaps (Unseen by >50% of class)': 'Brechas de cobertura (no vistas por >50% de la clase)',
    'Avg Ease': 'Facilidad media',
    'Students': 'Estudiantes',
    '% Unseen': '% no visto',
    'Barely': 'Casi',
    'Got it': 'Bien',
    'Obvious': 'Obvio',
    'Replay': 'Repetir',
    'Done →': 'Listo →',
    'I got it → Practice': 'Ya lo tengo → Practicar',
    'Show hint 提示': 'Mostrar pista 提示',
    'Trace each stroke in order ✍️': 'Traza cada trazo en orden ✍️',
    'Pay attention to the stroke order.': 'Fíjate en el orden de los trazos.',
    'Pick the matching hanzi.': 'Elige el hanzi que corresponde.',
    'Pick the matching component.': 'Elige el componente que aparece en el hanzi.',
    'Build the word from its components.': 'Construye la palabra a partir de sus componentes.',
    'Spot the Component': 'Encuentra el componente',
    'Session Plan': 'Plan de sesión',
    'Progress': 'Progreso',
    'Begin Session': 'Empezar sesión',
    'Continue': 'Continuar',
    'Tap or Press Space': 'Toca o pulsa espacio',
    'Long-term Memory': 'Memoria a largo plazo',
    'You learned this {count} day ago · You still know it': 'Aprendiste esto hace {count} día · Aún lo recuerdas',
    'You learned this {count} days ago · You still know it': 'Aprendiste esto hace {count} días · Aún lo recuerdas',
    'Free Practice': 'Práctica libre',
    "Let's revisit": 'Vamos a repasarlo',
    'Show me again': 'Enséñamelo otra vez',
    "I've got it": 'Ya lo tengo',
    '{count} cards done': '{count} tarjetas hechas',
    '{count} card': '{count} tarjeta',
    '{count} cards': '{count} tarjetas',
    'New Word': 'Palabra nueva',
    'New Meaning': 'Significado nuevo',
    "Let's try it": 'Vamos a probarlo',
    'using {count} hanzi:': 'usando {count} hanzi:',
    '{count} hanzi': '{count} hanzi',
    'Meet this meaning before you study it.': 'Conoce este significado antes de estudiarlo.',
    'Nice. This meaning just got stronger.': 'Bien. Este significado acaba de hacerse más fuerte.',
    'Tap anywhere to continue': 'Toca cualquier parte para continuar',
    'Tap to begin': 'Toca para empezar',
    'Fully Mastered': 'Dominio total',
    'Level Up': 'Subes de nivel',
    'Unlocked': 'Desbloqueado',
    'word': 'palabra',
    'words': 'palabras',
    'added': 'añadidas',
    'Added': 'Añadida',
    "You're going to remember this.": 'Vas a recordar esto.',
    'Not just recognise it in a lesson.': 'No solo reconocerlo en una lección.',
    'Actually remember it — tomorrow, next week, next month.': 'Recordarlo de verdad: mañana, la semana que viene, el mes que viene.',
    '汉字侠 builds memory that lasts.': '汉字侠 construye memoria que dura.',
    'A map of your memory.': 'Un mapa de tu memoria.',
    'Your brain stores a word in 6 different ways. Most apps only train one or two.': 'Tu cerebro guarda una palabra de 6 maneras distintas. La mayoría de apps solo entrenan una o dos.',
    "The radar shows where you're weak — and puts those words first.": 'El radar muestra dónde flojeas y pone esas palabras primero.',
    'Not a phrasebook.': 'No es un libro de frases.',
    'Not flashcards.': 'No son solo tarjetas.',
    'Most apps test you the same way, once. We track 6 dimensions of memory for every word — and surface the right one at the right moment.': 'La mayoría de apps te evalúan siempre igual y una sola vez. Aquí seguimos 6 dimensiones de memoria por palabra y sacamos la correcta en el momento adecuado.',
    'Your brain builds real connections, not rote answers.': 'Tu cerebro crea conexiones reales, no respuestas mecánicas.',
    'Native voices.': 'Voces nativas.',
    'Real strokes.': 'Trazos reales.',
    'Actual context.': 'Contexto de verdad.',
    'Native audio': 'Audio nativo',
    'Audio unavailable on this device.': 'Audio no disponible en este dispositivo.',
    'Scroll for more': 'Desplázate para ver más',
    'Studio-quality Mandarin for every word': 'Mandarín con calidad de estudio para cada palabra',
    'Stroke order': 'Orden de trazos',
    'Animated stroke sequences, no shortcuts': 'Secuencias animadas de trazos, sin atajos',
    'Sentences': 'Frases',
    'Real example sentences in full context': 'Frases reales de ejemplo en contexto completo',
    'Nothing is generated or approximate — these are the words that matter, built properly.': 'Nada es generado ni aproximado: estas son las palabras que importan, trabajadas como es debido.',
    'Progress you can feel': 'Progreso que se nota',
    'in one session.': 'en una sola sesión.',
    'Sessions are short by design. Each one ends with a moment — a word that clicked, a tone that finally made sense.': 'Las sesiones son cortas a propósito. Cada una termina con un momento: una palabra que encaja, un tono que por fin tiene sentido.',
    "The app remembers everything so you don't have to start over.": 'La app lo recuerda todo para que no tengas que empezar de cero.',
    'Start now →': 'Empieza ahora →',
    'Your first 5 minutes.': 'Tus primeros 5 minutos.',
    '15 words introduced': '15 palabras presentadas',
    'Instant first drill session': 'Primera sesión al instante',
    'Your radar starts filling in': 'Tu radar empieza a llenarse',
    'Tap Smart Train and go — the app guides you from there.': 'Toca Smart Train y sigue: la app te guía desde ahí.',
    'Start Training →': 'Empezar sesión inteligente →',
    'Got it →': 'Entendido →',
    'Show me how →': 'Enséñame cómo →',
    'Skip for now': 'Saltar por ahora',
    'Loading class data…': 'Cargando datos de la clase…',
    'Create Another Class': 'Crear otra clase',
    'Create Your Class': 'Crear tu clase',
    'Add a new class with its own join code and curriculum settings.': 'Añade una clase nueva con su propio código de acceso y su propia configuración curricular.',
    "You don't have a class yet. Create one to get a join code for your students.": 'Aún no tienes ninguna clase. Crea una para conseguir un código de acceso para tu alumnado.',
    'Class name': 'Nombre de la clase',
    'Creating…': 'Creando…',
    'Create Class': 'Crear clase',
    'My Class': 'Mi clase',
    'Class': 'Clase',
    'Email': 'Correo',
    'Join Code': 'Código de acceso',
    'Copied': 'Copiado',
    'Copy': 'Copiar',
    'Share this code with students so they can join your class.': 'Comparte este código con el alumnado para que pueda unirse a tu clase.',
    'Curriculum Lock': 'Límite curricular',
    'All': 'Todo',
    'Extra': 'Extra',
    'Restricts vocabulary shown to students. Extra includes supplementary words.': 'Restringe el vocabulario que se muestra al alumnado. Extra incluye palabras complementarias.',
    'Class Readiness — HSK {level}': 'Preparación de la clase — HSK {level}',
    'Mastered': 'Dominado',
    'Fragile': 'Frágil',
    'Unseen': 'No visto',
    '(demo)': '(demo)',
    '{count} enrolled': '{count} inscritos',
    'Demo data': 'Datos demo',
    'Export CSV': 'Exportar CSV',
    'Loading...': 'Cargando...',
    'Meanings': 'significados',
    'Progress syncs across all your devices': 'Tu progreso se sincroniza en todos tus dispositivos',
    'Continue as Guest': 'Continuar como invitado',
    'Start in under a minute. You can begin as a guest now and sign in later when you want sync.': 'Empieza en menos de un minuto. Puedes entrar como invitado ahora y ya iniciar sesión más tarde cuando quieras sincronizar.',
    'Start as Guest': 'Entrar como invitado',
    'Saved on this device. Best for trying the app right away.': 'Se guarda en este dispositivo. Es la mejor opción para probar la app al momento.',
    'Sync across your devices and keep a cloud backup.': 'Sincroniza entre tus dispositivos y guarda una copia en la nube.',
    'Sign-in is unavailable right now, but guest mode still works.': 'El inicio de sesión no está disponible ahora mismo, pero el modo invitado sí funciona.',
    'Preparing for': 'Preparando',
    'Learn in': 'Aprender en',
    'Choose English or Spanish for meanings and examples.': 'Elige inglés o español para los significados y los ejemplos.',
    'Select Your Target Level': 'Elige tu nivel objetivo',
    "Select the HSK level you're aiming for": 'Selecciona el nivel HSK al que apuntas',
    'Beginner': 'Inicial',
    'Intermediate': 'Intermedio',
    'Advanced': 'Avanzado',
    'Essential words for daily life': 'Palabras esenciales para la vida diaria',
    'HSK 1 + 2 — expand your conversation': 'HSK 1 + 2: amplía tu conversación',
    'HSK 1 + 2 + 3 — full vocabulary': 'HSK 1 + 2 + 3: vocabulario completo',
    'Start with your first 10 words': 'Empieza con tus primeras 10 palabras',
    'Study 10 words': 'Estudia 10 palabras',
    'to unlock your skill map': 'para desbloquear tu mapa de habilidades',
    'Finish your first training session': 'Termina tu primera sesión inteligente',
    'Finish your first Smart Session': 'Termina tu primera sesión inteligente',
    'Finish your first training session all the way through to unlock the Mind Map and start tracking your progress here.': 'Termina tu primera sesión inteligente hasta el final para desbloquear el mapa mental y empezar a seguir tu progreso aquí.',
    'Finish your first Smart Session all the way through to unlock the Mind Map and start tracking your progress here.': 'Termina tu primera sesión inteligente hasta el final para desbloquear el mapa mental y empezar a seguir tu progreso aquí.',
    'This map shows how each word is settling into your brain, so you can see what to improve next. Finish your first training session to unlock it.': 'Este mapa muestra cómo cada palabra se va asentando en tu cerebro, para que puedas ver qué mejorar a continuación. Termina tu primera sesión inteligente para desbloquearlo.',
    'This map shows how each word is settling into your brain, so you can see what to improve next. Finish your first Smart Session to unlock it.': 'Este mapa muestra cómo cada palabra se va asentando en tu cerebro, para que puedas ver qué mejorar a continuación. Termina tu primera sesión inteligente para desbloquearlo.',
    'Start with a short guided Smart Session': 'Empieza con una sesión inteligente guiada y breve',
    'Your free Smart Session is spent. Upgrade to keep going today.': 'Tu sesión inteligente gratuita de hoy ya está gastada. Mejora para seguir hoy.',
    'Free includes 1 Smart Session a day. Radar free practice is part of Pro.': 'Free incluye 1 sesión inteligente al día. El free practice del radar forma parte de Pro.',
    'Start with a short guided session': 'Empieza con una sesión guiada breve',
    'You will meet a few core HSK 1 words first, then the rest of the app opens up naturally.': 'Primero conocerás unas pocas palabras clave de HSK 1 y luego el resto de la app se irá abriendo de forma natural.',
    'Auto-progression': 'Progresión automática',
    'Unlock levels as you advance — recommended': 'Desbloquea niveles a medida que avanzas: recomendado',
    'Begin': 'Empezar',
    'You can change this later in Settings': 'Puedes cambiarlo más tarde en Configuración',
    'Words': 'Palabras',
    'Grammar': 'Gramática',
    'Search': 'Buscar',
    'All HSK': 'Todos los HSK',
    'All Types': 'Todos los tipos',
    'All Topics': 'Todos los temas',
    'Unsorted': 'Sin ordenar',
    'Best ↓': 'Mejor ↓',
    'Weak ↓': 'Débil ↓',
    'See all': 'Ver todo',
    'See unlocked': 'Ver desbloqueadas',
    'See locked': 'Ver bloqueadas',
    'Clear': 'Limpiar',
    'Showing all words': 'Mostrando todas las palabras',
    'Showing unlocked only': 'Mostrando solo las desbloqueadas',
    'Showing locked only': 'Mostrando solo las bloqueadas',
    'Name': 'Nombre',
    'HSK Level': 'Nivel HSK',
    'HSK Readiness': 'Preparación HSK',
    'Weakest Skill': 'Habilidad más débil',
    'Study Time': 'Tiempo de estudio',
    'Study Time (min)': 'Tiempo de estudio (min)',
    'Last Active': 'Última actividad',
    'Share your join code': 'Comparte tu código de acceso',
    'with students — real data will appear once they enroll.': 'con tu alumnado: los datos reales aparecerán cuando se inscriban.',
    'Never active': 'Nunca activo',
    '{count}m studied': '{count} min estudiados',
    'No major coverage gaps — good progress!': 'No hay grandes brechas de cobertura. Buen progreso.',
    '{count} student · {total}×': '{count} estudiante · {total}×',
    '{count} students · {total}×': '{count} estudiantes · {total}×',
    "Tap words that don't belong": 'Toca las palabras que no encajan',
    'Confirm →': 'Confirmar →',
    'All {count} intruder found!': 'Encontrado el intruso',
    'All {count} intruders found!': 'Encontrados los {count} intrusos',
    'Found {found}/{total} intruder': 'Encontrado {found}/{total} intruso',
    'Found {found}/{total} intruders': 'Encontrados {found}/{total} intrusos',
    '{count} false positive': '{count} falso positivo',
    '{count} false positives': '{count} falsos positivos',
    'See the translation': 'Mira la traducción',
    'Recall the Chinese word from memory': 'Recuerda la palabra china de memoria',
    'See the Chinese word': 'Mira la palabra en chino',
    'Choose or confirm the meaning': 'Elige o confirma el significado',
    'Hear the pronunciation': 'Escucha la pronunciación',
    'Identify the word you hear': 'Identifica la palabra que oyes',
    'Distinguish the following words.': 'Distingue las siguientes palabras.',
    'Say it aloud — pronunciation drill': 'Dila en voz alta: ejercicio de pronunciación',
    'b has no puff of air; p does. Hold your hand in front of your mouth — 跑 pǎo should feel like a small burst.': 'b no lleva soplo de aire; p sí. Pon la mano delante de la boca: 跑 pǎo debería sentirse como una pequeña ráfaga.',
    'd has no puff of air; t does. Think "d = dull", "t = turbo".': 'd no lleva soplo de aire; t sí. Piensa en "d = suave" y "t = turbo".',
    'g has no puff of air; k does. Same puff test as b/p.': 'g no lleva soplo de aire; k sí. Usa la misma prueba del soplo que con b/p.',
    'j has no puff of air; q does. Both use the same tongue position — only the puff differs.': 'j no lleva soplo de aire; q sí. Ambas usan la misma posición de la lengua: solo cambia el soplo.',
    'zh: curl your tongue tip back toward the roof. z: keep tongue flat behind your teeth.': 'zh: curva la punta de la lengua hacia atrás, hacia el paladar. z: mantén la lengua plana detrás de los dientes.',
    'ch: tongue curled back + puff of air. c: tongue flat + puff of air.': 'ch: lengua curvada hacia atrás + soplo de aire. c: lengua plana + soplo de aire.',
    'sh: tongue curled back, like English "sh" but further back. s: tongue flat, like English "s".': 'sh: lengua curvada hacia atrás, como la "sh" inglesa pero más atrás. s: lengua plana, como la "s" inglesa.',
    'r starts like "zh" with a curled tongue, then buzzes. l touches the ridge behind your teeth and releases.': 'r empieza como "zh", con la lengua curvada, y luego vibra. l toca la encía detrás de los dientes y se suelta.',
    'n blocks air through the nose; l lets air flow around the sides of the tongue.': 'n bloquea el aire y lo saca por la nariz; l deja que el aire pase por los lados de la lengua.',
    'an ends at the teeth (tongue touches top teeth). ang ends in the throat — mouth stays open.': 'an termina en los dientes, con la lengua tocando arriba. ang termina más en la garganta: la boca se queda abierta.',
    'en closes at the teeth. eng resonates further back in the throat.': 'en se cierra en los dientes. eng resuena más atrás, en la garganta.',
    'in closes at the teeth. ing ends with the back of the tongue raised toward the throat.': 'in se cierra en los dientes. ing termina con la parte trasera de la lengua elevada hacia la garganta.',
    'ie: starts with "ee" then opens to "eh" (like "yeah"). ei: starts open then closes to "ee" (like "hey").': 'ie: empieza como "i" y luego se abre hacia "e", como en "yeah". ei: empieza más abierto y luego se cierra hacia "i", como en "hey".',
    'uo: starts with a round "w" shape then opens. ou: starts open then rounds (like English "oh").': 'uo: empieza con una forma redonda de "u/w" y luego se abre. ou: empieza más abierto y luego se redondea, como el "oh" inglés.',
    'an: bright "ah" vowel. en: neutral "uh" vowel, mouth barely open.': 'an: vocal clara tipo "a". en: vocal neutra, con la boca apenas abierta.',
    'Read a full sentence': 'Lee una frase completa',
    'Repeat it aloud, then self-rate your speaking': 'Repítela en voz alta y luego valora cómo te ha salido',
    'See a classifier chunk': 'Mira un bloque con clasificador',
    'Read the whole phrase aloud naturally': 'Lee toda la expresión en voz alta de forma natural',
    'See a noun': 'Mira un sustantivo',
    'Pick the correct measure word (量词)': 'Elige el clasificador correcto (量词)',
    'See a word': 'Mira una palabra',
    'Find its opposite': 'Encuentra su opuesto',
    'Read a sentence': 'Lee una frase',
    'Fill in the missing word': 'Completa la palabra que falta',
    'See a character': 'Mira un carácter',
    'Break it down by component meaning': 'Descompónlo por el significado de sus componentes',
    'See a sentence': 'Mira una frase',
    'Identify the grammar pattern': 'Identifica el patrón gramatical',
    'See similar characters': 'Mira caracteres parecidos',
    'Spot the one that matches the clue': 'Encuentra el que encaja con la pista',
    'See a radical': 'Mira un radical',
    'Identify what it contributes to meaning': 'Identifica qué aporta al significado',
    'Read a passage': 'Lee un fragmento',
    'Answer questions about it': 'Responde preguntas sobre él',
    'Find its natural partner': 'Encuentra su pareja natural',
    'See pinyin': 'Mira el pinyin',
    'Match it to the right character': 'Relaciona el sonido con el carácter correcto',
    'See a meaning': 'Mira un significado',
    'Write the character from memory': 'Escribe el carácter de memoria',
    'Sentence Shadow': 'Sombra de frases',
    'Classifier Chunk': 'Bloque con clasificador',
    'Measure Words': 'Clasificadores',
    'Antonyms': 'Antónimos',
    'Fill the Gap': 'Rellena el hueco',
    'Character Meaning': 'Significado del carácter',
    'Spot Difference': 'Encuentra la diferencia',
    'Components': 'Componentes',
    'In Context': 'En contexto',
    'Collocation': 'Colocación',
    'Memory': 'Memoria',
    'Short ↔ Long': 'Corto ↔ Largo',
    "That's all it takes. You'll land on your home screen next.": 'Eso es todo lo que hace falta. Ahora irás a tu pantalla principal.',
    'See my study home →': 'Ver mi pantalla de estudio →',
    'Continue to the card': 'Continuar a la tarjeta',
    'Start this card': 'Empezar esta tarjeta',
    'You can also tap anywhere': 'También puedes tocar cualquier parte',
    'First card': 'Primera tarjeta',
    'Read the prompt, then reveal the answer when you are ready.': 'Lee la pista y revela la respuesta cuando estés listo.',
    'Tap the card to reveal': 'Toca la tarjeta para revelar',
    'Click the card or press Space to reveal': 'Haz clic en la tarjeta o pulsa espacio para revelar',
    'Reveal answer': 'Revelar respuesta',
    'Listen and identify': 'Escucha e identifica',
    'Tap to replay': 'Toca para repetir',
    'What is the opposite?': '¿Cuál es lo contrario?',
    'opposite': 'contrario',
    'What is the shorter form?': '¿Cuál es la forma corta?',
    'What is the fuller form?': '¿Cuál es la forma completa?',
    'shorter form': 'forma corta',
    'fuller form': 'forma completa',
    'Fill in the blank': 'Completa el hueco',
    'Grammar Rule': 'Regla gramatical',
    'Flip to see explanation': 'Gira para ver la explicación',
    'Upgrade to keep training': 'Mejora para seguir con sesiones inteligentes',
    'How to rate': 'Cómo valorar',
    'Great streak!': '¡Buena racha!',
    '{count} in a row!': '¡{count} seguidas!',
    'Be honest. Rate only the question you were asked, not the other parts of the meaning. If you got this prompt right, mark it right even if you missed the hanzi or pronunciation. Those are trained separately. Forgot = clueless. Barely = partial or slightly off. Got it = correct. Obvious = correct and too easy.': 'Sé honesto. Puntúa solo la pregunta que se te hizo, no las otras partes del significado. Si acertaste esta pista, márcala como correcta aunque fallaras el hanzi o la pronunciación. Eso se entrena por separado. Ni idea = olvidada. Casi = parcial o por poco. Bien = correcto. Obvio = correcto y demasiado fácil.',
    'Rate only the prompt you saw. Forgot = clueless. Barely = partial. Got it = correct. Obvious = too easy.': 'Puntúa solo la consigna que viste. Ni idea = olvidada. Casi = parcial. Bien = correcto. Obvio = demasiado fácil.',
  },
};

const normalizeLanguage = (lang = 'en') => (lang === 'spanish' ? 'spanish' : 'en');
const ALL_UI_STRING_KEYS = Array.from(new Set(
  [
    ...Object.values(UI_STRINGS).flatMap((entries) => Object.keys(entries || {})),
    ...Object.values(SOURCE_UI_STRING_OVERRIDES).flatMap((entries) => Object.keys(entries || {})),
  ]
)).sort((a, b) => a.localeCompare(b));

const getDefaultValueForKey = (lang, key) => {
  if (lang === 'en') return SOURCE_UI_STRING_OVERRIDES.en?.[key] ?? key;
  return SOURCE_UI_STRING_OVERRIDES[lang]?.[key] ?? UI_STRINGS[lang]?.[key] ?? '';
};

const readOverridesFromStorage = () => {
  if (typeof window === 'undefined') return { en: {}, spanish: {} };
  try {
    const parsed = JSON.parse(window.localStorage.getItem(UI_STRING_OVERRIDES_STORAGE_KEY) || '{}');
    return {
      en: typeof parsed.en === 'object' && parsed.en ? parsed.en : {},
      spanish: typeof parsed.spanish === 'object' && parsed.spanish ? parsed.spanish : {},
    };
  } catch {
    return { en: {}, spanish: {} };
  }
};

let UI_STRING_OVERRIDES = readOverridesFromStorage();

const emitOverridesChanged = () => {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(I18N_OVERRIDES_EVENT, {
    detail: {
      overrides: UI_STRING_OVERRIDES,
      updatedAt: Date.now(),
    },
  }));
};

const persistOverrides = () => {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(UI_STRING_OVERRIDES_STORAGE_KEY, JSON.stringify(UI_STRING_OVERRIDES));
  } catch {}
  emitOverridesChanged();
};

export function getUIStringOverrides() {
  return {
    en: { ...(UI_STRING_OVERRIDES.en || {}) },
    spanish: { ...(UI_STRING_OVERRIDES.spanish || {}) },
  };
}

export function setUIStringOverrides(nextOverrides) {
  UI_STRING_OVERRIDES = {
    en: typeof nextOverrides?.en === 'object' && nextOverrides.en ? { ...nextOverrides.en } : {},
    spanish: typeof nextOverrides?.spanish === 'object' && nextOverrides.spanish ? { ...nextOverrides.spanish } : {},
  };
  persistOverrides();
}

export function updateUIStringOverride(lang, key, value) {
  const normalized = normalizeLanguage(lang);
  const nextOverrides = getUIStringOverrides();
  const baseValue = getDefaultValueForKey(normalized, key);
  const normalizedValue = typeof value === 'string' ? value : String(value ?? '');
  if (!normalizedValue || normalizedValue === baseValue) delete nextOverrides[normalized][key];
  else nextOverrides[normalized][key] = normalizedValue;
  setUIStringOverrides(nextOverrides);
}

export function resetUIStringOverrides(lang = null) {
  if (!lang) {
    setUIStringOverrides({ en: {}, spanish: {} });
    return;
  }
  const normalized = normalizeLanguage(lang);
  const nextOverrides = getUIStringOverrides();
  nextOverrides[normalized] = {};
  setUIStringOverrides(nextOverrides);
}

export function getEditableUIStrings(lang = 'en') {
  const normalized = normalizeLanguage(lang);
  const baseKeys = normalized === 'en'
    ? ALL_UI_STRING_KEYS
    : Array.from(new Set([
      ...Object.keys(UI_STRINGS[normalized] || {}),
      ...Object.keys(SOURCE_UI_STRING_OVERRIDES[normalized] || {}),
    ]));
  const overrideStrings = UI_STRING_OVERRIDES[normalized] || {};
  const keys = Array.from(new Set([
    ...baseKeys,
    ...Object.keys(overrideStrings),
  ])).sort((a, b) => a.localeCompare(b));
  return keys.map((key) => ({
    key,
    value: overrideStrings[key] ?? getDefaultValueForKey(normalized, key),
    baseValue: getDefaultValueForKey(normalized, key),
    overridden: Object.prototype.hasOwnProperty.call(overrideStrings, key),
  }));
}

export function subscribeToUIStringOverrides(listener) {
  if (typeof window === 'undefined') return () => {};
  const handler = (event) => listener?.(event.detail?.overrides || getUIStringOverrides());
  window.addEventListener(I18N_OVERRIDES_EVENT, handler);
  return () => window.removeEventListener(I18N_OVERRIDES_EVENT, handler);
}

export function t(lang, key, vars = {}) {
  const normalized = normalizeLanguage(lang);
  const template = UI_STRING_OVERRIDES[normalized]?.[key]
    || SOURCE_UI_STRING_OVERRIDES[normalized]?.[key]
    || UI_STRINGS[normalized]?.[key]
    || key;
  return template.replace(/\{(\w+)\}/g, (_, name) => String(vars[name] ?? `{${name}}`));
}

export function getWordTranslation(word, lang = 'en') {
  if (!word) return '';
  if (lang === 'spanish') return word.spanish || word.english || '';
  return word.english || '';
}

export function getShortWordTranslation(word, lang = 'en') {
  return getWordTranslation(word, lang).split(/[,;]/)[0].trim();
}

const normalizeForMatch = (text = '') => text
  .toLowerCase()
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '');

export function getSentenceTranslation(sentence, lang = 'en', focusWord = null) {
  if (!sentence) return '';
  const base = lang === 'spanish'
    ? (sentence.spanish || sentence.es || sentence.english || sentence.en || '')
    : (sentence.english || sentence.en || '');
  if (lang !== 'spanish' || !focusWord || base) return base;
  const focus = getShortWordTranslation(focusWord, lang);
  if (!focus) return base;
  return normalizeForMatch(base).includes(normalizeForMatch(focus)) ? base : `${base} · ${focus}`;
}

export function getSkillLabel(skill, lang = 'en') {
  const labels = lang === 'spanish'
    ? {
      recall: 'Recordar',
      reading: 'Leer',
      listening: 'Escuchar',
      production: 'Usar',
      phonetics: 'Pronunciar',
      writing: 'Escribir',
    }
    : {
      recall: 'Recall',
      reading: 'Read',
      listening: 'Listen',
      production: 'Use',
      phonetics: 'Pronounce',
      writing: 'Write',
    };
  return labels[skill] || skill;
}

export function getStudyModeLabel(mode, lang = 'en') {
  const labels = {
    activeRecall: 'Recall',
    reading: 'Read',
    recognition: 'Read',
    listening: 'Listen',
    production: 'Use',
    sentenceShadow: 'Sentence Shadow',
    classifierChunk: 'Classifier Chunk',
    measureWord: 'Measure Words',
    antonym: 'Antonyms',
    cloze: 'Fill the Gap',
    charMeaning: 'Character Meaning',
    grammar: 'Grammar',
    charDisc: 'Spot Difference',
    radicalQuiz: 'Components',
    context: 'In Context',
    collocation: 'Collocation',
    phonetics: 'Pronounce',
    writing: 'Write',
    memoryMoment: 'Memory',
    synonym: 'Short ↔ Long',
  };
  return t(lang, labels[mode] || mode);
}

function finalizeInstructionText(text) {
  if (!text) return '';
  const trimmed = text.trim().replace(/[:：]\s*$/, '.');
  if (/[.?!]$/.test(trimmed)) return trimmed;
  return `${trimmed}.`;
}

export function getStudyModeInstructions(mode, lang = 'en') {
  const instructions = {
    activeRecall: ['See the translation', 'Recall the Chinese word from memory'],
    reading: ['See the Chinese word', 'Choose or confirm the meaning'],
    listening: ['Hear the pronunciation', 'Identify the word you hear'],
    production: ['See the Chinese word', 'Say it aloud — pronunciation drill'],
    sentenceShadow: ['Read a full sentence', 'Repeat it aloud, then self-rate your speaking'],
    classifierChunk: ['See a classifier chunk', 'Read the whole phrase aloud naturally'],
    measureWord: ['See a noun', 'Pick the correct measure word (量词)'],
    antonym: ['See a word', 'Find its opposite'],
    cloze: ['Read a sentence', 'Fill in the missing word'],
    charMeaning: ['See a character', 'Break it down by component meaning'],
    grammar: ['See a sentence', 'Identify the grammar pattern'],
    charDisc: ['See similar characters', 'Spot the one that matches the clue'],
    radicalQuiz: ['See a radical', 'Identify what it contributes to meaning'],
    context: ['Read a passage', 'Answer questions about it'],
    collocation: ['See a word', 'Find its natural partner'],
    phonetics: ['See pinyin', 'Match it to the right character'],
    writing: ['See a meaning', 'Write the character from memory'],
  };
  const [instruction = '', benefit = ''] = instructions[mode] || [];
  const localizedInstruction = instruction ? t(lang, instruction) : '';
  const localizedBenefit = benefit ? t(lang, benefit) : '';
  return [
    finalizeInstructionText(localizedInstruction),
    finalizeInstructionText(localizedBenefit),
  ];
}

export function formatRelativeLastActive(date, lang = 'en') {
  if (!date) return t(lang, 'Never');
  const diffMs = Date.now() - date.getTime();
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
  if (diffDays === 0) return t(lang, 'Today');
  if (diffDays === 1) return t(lang, 'Yesterday');
  if (diffDays < 7) return t(lang, '{count}d ago', { count: diffDays });
  if (diffDays < 30) return t(lang, '{count}w ago', { count: Math.floor(diffDays / 7) });
  return t(lang, '{count}mo ago', { count: Math.floor(diffDays / 30) });
}

export function toDocumentLanguage(lang = 'en') {
  return lang === 'spanish' ? 'es' : 'en';
}
