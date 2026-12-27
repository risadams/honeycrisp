// Every word the windows show, in each language the app speaks. English is the reference:
// a key missing from another language falls back to it. The tray menu, which is drawn by Go,
// keeps its own short list in tray.go.

const en = {
  // panel: what is playing
  nowPlaying: "now playing",
  paused: "paused",
  nothingPlaying: "Nothing playing",
  pickSomething: "Pick a playlist or search for a song.",
  previous: "Previous song",
  next: "Next song",
  play: "Play",
  pause: "Pause",
  songPosition: "Song position",
  volume: "Volume",
  settings: "Settings",

  // panel: tabs
  panelViews: "Panel views",
  playlists: "Playlists",
  lyrics: "Lyrics",
  search: "Search",

  // panel: playlists
  playlist: "Playlist",
  songCount: "{n} songs",
  oneSong: "1 song",
  noPlaylists: "No playlists in your library yet. Make one in Apple Music and it will show up here.",
  noSongs: "This playlist is empty.",
  loadFailed: "That didn't load.",
  tryAgain: "Try again",
  playFailed: "That didn't play.",

  // panel: lyrics
  noLyrics: "No synced lyrics for this song.",

  // panel: search
  searchLabel: "Search Apple Music",
  searchPlaceholder: "Songs, artists, albums",
  songs: "songs",
  artists: "artists",
  albums: "albums",
  nothingFound: "Nothing for that yet. Try a song, an artist or an album.",
  searchFailed: "The search didn't go through.",

  // panel: signed out and starting up
  beforeTheMusic: "before the music",
  signInTo: "Sign in to",
  signInBody: "You'll sign in on Apple's own page. Your password never passes through Honeycrisp.",
  signIn: "Sign in",
  subscription: "Apple Music subscription required",
  oneMoment: "one moment",
  starting: "Starting Apple Music",
  startingBody: "This takes a few seconds the first time.",
  stillStarting: "Still trying to reach Apple Music. Check your connection; Honeycrisp will keep trying.",

  // bar
  signInBar: "Sign in to Apple Music",
  startingBar: "Starting…",
  openPanel: "Open the panel",
  copyLink: "Copy link",
  linkCopied: "Link copied",
  by: "{title} by {artist}",

  // settings
  makeItYours: "make it yours",
  livesIn: "Lives in",
  theTaskbar: "The taskbar",
  theTray: "The tray",
  livesInHelp: "Cover and song on the taskbar, or only an icon by the clock.",
  theme: "Theme",
  inkPaper: "Ink Paper",
  inkParchment: "Ink Parchment",
  matchWindows: "Match Windows",
  ink: "Ink",
  rose: "Rose",
  teal: "Teal",
  plum: "Plum",
  sepia: "Sepia",
  barSize: "Bar size",
  small: "Small",
  medium: "Medium",
  large: "Large",
  barView: "Bar view",
  coverAndText: "Cover and text",
  coverOnly: "Cover only",
  hoverButtons: "Hover buttons",
  btnPrevious: "Previous",
  btnPlay: "Play",
  btnNext: "Next",
  language: "Language",
  startup: "Startup",
  startWithWindows: "Start with Windows",
  startupFailed: "Windows would not change the startup entry.",
  copyDiagnostics: "Copy diagnostics",
  copied: "Copied",
  signOut: "Sign out",
  backToPlayer: "Back to the player",
  diagnosticsHelp: "Diagnostics hold times and error codes, never your songs or your account.",
};

export type Key = keyof typeof en;

const fr: Partial<Record<Key, string>> = {
  nowPlaying: "en lecture",
  paused: "en pause",
  nothingPlaying: "Aucune lecture en cours",
  pickSomething: "Choisissez une playlist ou cherchez un morceau.",
  previous: "Morceau précédent",
  next: "Morceau suivant",
  play: "Lecture",
  pause: "Pause",
  songPosition: "Position dans le morceau",
  volume: "Volume",
  settings: "Réglages",

  panelViews: "Vues du panneau",
  playlists: "Playlists",
  lyrics: "Paroles",
  search: "Recherche",

  playlist: "Playlist",
  songCount: "{n} morceaux",
  oneSong: "1 morceau",
  noPlaylists: "Aucune playlist dans votre bibliothèque pour l'instant. Créez-en une dans Apple Music et elle apparaîtra ici.",
  noSongs: "Cette playlist est vide.",
  loadFailed: "Le chargement a échoué.",
  tryAgain: "Réessayer",
  playFailed: "La lecture n'a pas démarré.",

  noLyrics: "Pas de paroles synchronisées pour ce morceau.",

  searchLabel: "Rechercher dans Apple Music",
  searchPlaceholder: "Morceaux, artistes, albums",
  songs: "morceaux",
  artists: "artistes",
  albums: "albums",
  nothingFound: "Rien pour le moment. Essayez un morceau, un artiste ou un album.",
  searchFailed: "La recherche n'a pas abouti.",

  beforeTheMusic: "avant la musique",
  signInTo: "Connectez-vous à",
  signInBody: "Vous vous connecterez sur la page d'Apple. Votre mot de passe ne passe jamais par Honeycrisp.",
  signIn: "Se connecter",
  subscription: "Abonnement Apple Music requis",
  oneMoment: "un instant",
  starting: "Démarrage d'Apple Music",
  startingBody: "Cela prend quelques secondes la première fois.",
  stillStarting: "Apple Music reste injoignable. Vérifiez votre connexion ; Honeycrisp continue d'essayer.",

  signInBar: "Se connecter à Apple Music",
  startingBar: "Démarrage…",
  openPanel: "Ouvrir le panneau",
  copyLink: "Copier le lien",
  linkCopied: "Lien copié",
  by: "{title} par {artist}",

  makeItYours: "à votre goût",
  livesIn: "Emplacement",
  theTaskbar: "La barre des tâches",
  theTray: "La zone de notification",
  livesInHelp: "Pochette et morceau dans la barre des tâches, ou seulement une icône près de l'horloge.",
  theme: "Thème",
  inkPaper: "Ink Paper",
  inkParchment: "Ink Parchment",
  matchWindows: "Comme Windows",
  ink: "Encre",
  rose: "Rose",
  teal: "Sarcelle",
  plum: "Prune",
  sepia: "Sépia",
  barSize: "Taille de la barre",
  small: "Petite",
  medium: "Moyenne",
  large: "Grande",
  barView: "Affichage de la barre",
  coverAndText: "Pochette et texte",
  coverOnly: "Pochette seule",
  hoverButtons: "Boutons au survol",
  btnPrevious: "Précédent",
  btnPlay: "Lecture",
  btnNext: "Suivant",
  language: "Langue",
  startup: "Démarrage",
  startWithWindows: "Lancer avec Windows",
  startupFailed: "Windows a refusé de modifier l'entrée de démarrage.",
  copyDiagnostics: "Copier le diagnostic",
  copied: "Copié",
  signOut: "Se déconnecter",
  backToPlayer: "Retour au lecteur",
  diagnosticsHelp: "Le diagnostic contient des heures et des codes d'erreur, jamais vos morceaux ni votre compte.",
};

const es: Partial<Record<Key, string>> = {
  nowPlaying: "sonando ahora",
  paused: "en pausa",
  nothingPlaying: "No hay nada en reproducción",
  pickSomething: "Elige una playlist o busca una canción.",
  previous: "Canción anterior",
  next: "Canción siguiente",
  play: "Reproducir",
  pause: "Pausa",
  songPosition: "Posición en la canción",
  volume: "Volumen",
  settings: "Ajustes",

  panelViews: "Vistas del panel",
  playlists: "Playlists",
  lyrics: "Letra",
  search: "Buscar",

  playlist: "Playlist",
  songCount: "{n} canciones",
  oneSong: "1 canción",
  noPlaylists: "Todavía no hay playlists en tu biblioteca. Crea una en Apple Music y aparecerá aquí.",
  noSongs: "Esta playlist está vacía.",
  loadFailed: "No se pudo cargar.",
  tryAgain: "Reintentar",
  playFailed: "No se pudo reproducir.",

  noLyrics: "No hay letra sincronizada para esta canción.",

  searchLabel: "Buscar en Apple Music",
  searchPlaceholder: "Canciones, artistas, álbumes",
  songs: "canciones",
  artists: "artistas",
  albums: "álbumes",
  nothingFound: "Nada por ahora. Prueba con una canción, un artista o un álbum.",
  searchFailed: "La búsqueda no se completó.",

  beforeTheMusic: "antes de la música",
  signInTo: "Inicia sesión en",
  signInBody: "Iniciarás sesión en la página de Apple. Tu contraseña nunca pasa por Honeycrisp.",
  signIn: "Iniciar sesión",
  subscription: "Requiere una suscripción a Apple Music",
  oneMoment: "un momento",
  starting: "Iniciando Apple Music",
  startingBody: "La primera vez tarda unos segundos.",
  stillStarting: "Apple Music sigue sin responder. Revisa tu conexión; Honeycrisp seguirá intentándolo.",

  signInBar: "Iniciar sesión en Apple Music",
  startingBar: "Iniciando…",
  openPanel: "Abrir el panel",
  copyLink: "Copiar enlace",
  linkCopied: "Enlace copiado",
  by: "{title} de {artist}",

  makeItYours: "a tu manera",
  livesIn: "Ubicación",
  theTaskbar: "La barra de tareas",
  theTray: "La bandeja",
  livesInHelp: "Portada y canción en la barra de tareas, o solo un icono junto al reloj.",
  theme: "Tema",
  inkPaper: "Ink Paper",
  inkParchment: "Ink Parchment",
  matchWindows: "Como Windows",
  ink: "Tinta",
  rose: "Rosa",
  teal: "Verde azulado",
  plum: "Ciruela",
  sepia: "Sepia",
  barSize: "Tamaño de la barra",
  small: "Pequeña",
  medium: "Mediana",
  large: "Grande",
  barView: "Vista de la barra",
  coverAndText: "Portada y texto",
  coverOnly: "Solo portada",
  hoverButtons: "Botones al pasar el cursor",
  btnPrevious: "Anterior",
  btnPlay: "Reproducir",
  btnNext: "Siguiente",
  language: "Idioma",
  startup: "Inicio",
  startWithWindows: "Iniciar con Windows",
  startupFailed: "Windows no permitió cambiar la entrada de inicio.",
  copyDiagnostics: "Copiar diagnóstico",
  copied: "Copiado",
  signOut: "Cerrar sesión",
  backToPlayer: "Volver al reproductor",
  diagnosticsHelp: "El diagnóstico contiene horas y códigos de error, nunca tus canciones ni tu cuenta.",
};

const languages: Record<string, Partial<Record<Key, string>>> = { en, fr, es };

let current = "en";

/** Chooses the language. An unknown code leaves the app in English. */
export function setLanguage(code: string): void {
  current = code in languages ? code : "en";
  document.documentElement.lang = current;
}

/** The text for key in the chosen language, with {name} placeholders filled from vars. */
export function t(key: Key, vars?: Record<string, string | number>): string {
  let text = languages[current]?.[key] ?? en[key];
  if (vars) {
    for (const [name, value] of Object.entries(vars)) text = text.replace(`{${name}}`, String(value));
  }
  return text;
}

/**
 * Fills in the fixed text of a page. Elements say what they want with data-t (their text),
 * data-t-label (their accessible name) or data-t-placeholder.
 */
export function localize(root: ParentNode = document): void {
  for (const el of root.querySelectorAll<HTMLElement>("[data-t]")) el.textContent = t(el.dataset.t as Key);
  for (const el of root.querySelectorAll<HTMLElement>("[data-t-label]")) el.setAttribute("aria-label", t(el.dataset.tLabel as Key));
  for (const el of root.querySelectorAll<HTMLInputElement>("[data-t-placeholder]")) el.placeholder = t(el.dataset.tPlaceholder as Key);
}
