import type { Messages } from "../catalog.ts";
import type { help as source } from "../en/help.ts";

export const help = {
  helpClose: "Cerrar ayuda",
  helpShowMe: "Muéstramelo",
  helpShowMeLabel: "Muéstrame {title}",
  helpAllTips: "Todos los consejos",
  helpStepCount: "{index} de {total}",
  helpStepStatus: "{title}, {index} de {total}. {body}",
  helpTryIt: "Pruébalo",
  helpBack: "Atrás",
  helpDone: "Listo",
  helpNext: "Siguiente",
  helpMeetingsHeading: "Cómo funciona Reuniones",
  helpMeetingsOverview:
    "Voice anota lo que dices tú y lo que dicen los demás en una reunión, en este Mac, y lo resume cuando terminas.",
  helpMeetingsStartTitle: "Iniciar una reunión",
  helpMeetingsStartBody:
    "Graba tu micrófono y el audio de los demás participantes. Detenla aquí, desde la barra de menús o con tu atajo de reuniones.",
  helpMeetingsSettingsTitle: "Ajustes de reuniones",
  helpMeetingsSettingsBody:
    "Define la duración máxima, cuánto tiempo se conservan las reuniones, las carpetas automáticas y cuándo se abre el resumen.",
  helpMeetingsTabsTitle: "Notas anteriores y Carpetas",
  helpMeetingsTabsBody:
    "Notas anteriores muestra todas las reuniones por día. Carpetas muestra las reuniones que agrupaste.",
  helpMeetingsSearchTitle: "Buscar",
  helpMeetingsSearchBody:
    "Encuentra una reunión por su título, su resumen, tus ideas o cualquier cosa que se dijo en ella.",
  helpMeetingsListTitle: "Tus reuniones",
  helpMeetingsListBody:
    "Haz clic en una reunión para leer su transcripción y su resumen. Con Añadir a carpeta la archivas.",
  helpMeetingsOverviewTitle: "Vista general",
  helpMeetingsOverviewBody:
    "El resumen de la reunión que señalas. Las reuniones cortas solo lo tienen si lo pides.",
  helpInsightsHeading: "Cómo funciona Estadísticas",
  helpInsightsOverview:
    "Se calculan en este Mac a partir de tus dictados. Voice guarda las cifras y las apps, nunca tus palabras.",
  helpInsightsPaceTitle: "Ritmo",
  helpInsightsPaceBody: "Lo rápido que hablas en palabras por minuto, comparado con escribir.",
  helpInsightsWordsTitle: "Palabras",
  helpInsightsWordsBody: "Todas las palabras que has dictado con Voice.",
  helpInsightsFixesTitle: "Correcciones de Voice",
  helpInsightsFixesBody: "Palabras que la limpieza y tu diccionario corrigieron por ti.",
  helpInsightsStreakTitle: "Racha",
  helpInsightsStreakBody:
    "Días seguidos en los que dictaste. Cada cuadrado es un día; cuanto más oscuro, más palabras.",
  helpInsightsWhereTitle: "Dónde dictas",
  helpInsightsWhereBody:
    "Qué tipos de apps reciben tus palabras. Cambia la categoría de una app en Estilo.",
} as const satisfies Messages<typeof source>;
