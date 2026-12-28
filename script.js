/* ============================================================
   AI-Fuel NFC – Frontend Script
   WebSocket, Live-Daten, Profil-Wizard, Sprachausgabe
   ============================================================ */

// --- Globals ---
let ws = null;
let profiles = [];
let currentProfileIdx = 0;
let wizEditIndex = -1; // -1 = neues Profil
let _everConn = false;      // war die Anlage schon einmal erreichbar?
let reconnectTimer = null;
let offlineTimer = null;
let connected = false;
let speechEnabled = true;  // Wird vom ESP synchronisiert
let settingsLoaded = false;
let currentLang = 0;  // 0=DE, 1=EN, 2=FR, 3=ES
let ttsLang = 'de-DE';
// Version der Web-Dateien. Muss bei jeder Auslieferung mit FW_VERSION in
// config.h übereinstimmen — sonst zeigt die Systeminfo eine Warnung.
// (Firmware und Web-Dateien werden getrennt aufgespielt; ohne diese Anzeige
//  sieht man nicht, dass noch eine alte Oberfläche läuft.)
const WEB_VERSION = '3.2.0';
const _mitNfc = location.search.includes('nfc=');   // Chip gescannt: Seite ohne Anleitung oeffnen

// --- Übersetzungen ---
const LANGS = ['de','en','fr','es'];
const LANG_NAMES = ['Deutsch','English','Français','Español'];

const I18N = {
  tankTypes:  [['Beuteltank','Hartschalentank'],['Bladder tank','Hardshell tank'],['Réservoir souple','Réservoir rigide'],['Tanque bolsa','Tanque rígido']],
  mediaTypes: [
    ['Petroleum','Diesel','Benzin','Kerosin','Nitromethan','Smoke Öl','Akku','Gas','Wasser','Öl'],
    ['Petroleum','Diesel','Gasoline','Kerosene','Nitromethane','Smoke Oil','Battery','Gas','Water','Oil'],
    ['Pétrole','Diesel','Essence','Kérosène','Nitrométhane','Huile fumée','Batterie','Gaz','Eau','Huile'],
    ['Petróleo','Diésel','Gasolina','Queroseno','Nitrometano','Aceite humo','Batería','Gas','Agua','Aceite']
  ],
  stateNames: [
    ['Boot','Bereit','Menü','Betanken','Enttanken','Rücksaugen','Zyklus','Manuell','NOTAUS','Shutdown','Entlüften'],
    ['Boot','Ready','Menu','Fueling','Defueling','Suckback','Cycle','Manual','E-STOP','Shutdown','Purging'],
    ['Boot','Prêt','Menu','Ravitaillement','Vidange','Aspiration','Cycle','Manuel','ARRÊT','Arrêt','Purge'],
    ['Boot','Listo','Menú','Repostando','Vaciando','Retroceso','Ciclo','Manual','PARADA','Apagar','Purga']
  ],
  // UI-Texte: key → [de, en, fr, es]
  // Hinweis: defuel/stop/profiles/info/wizard/notes sind KNOPF-Beschriftungen.
  // Die Knoepfe haben ein eigenes Symbol (.btn-icon) - bis 3.0.6 stand hier
  // zusaetzlich ein Emoji, die Knoepfe zeigten es doppelt ("⏹ ⏹ Stopp").
  ui: {
    fuel:     ['Betanken','Fuel','Ravitailler','Repostar'],
    defuel:   ['Enttanken','Defuel','Vidanger','Vaciar'],
    stop:     ['Stopp','Stop','Arrêt','Parar'],
    settings: ['System','System','Système','Sistema'],
    info:     ['Info','Info','Info','Info'],
    notes:    ['Notizen','Notes','Notes','Notas'],
    restart:  ['Neustart','Restart','Redémarrer','Reiniciar'],
    confirmQ: ['Sind alle Schläuche am Modell angeschlossen?','Are all hoses connected to the model?','Tous les tuyaux sont connectés?','¿Están todas las mangueras conectadas?'],
    start:    ['Starten','Start','Démarrer','Iniciar'],
    noteProf: ['Modell(e) mit Notiz','model(s) with a note','modèle(s) avec note','modelo(s) con nota'],
    otaOk:    ['Update erfolgreich!','Update successful!','Mise à jour réussie!','Actualización exitosa!'],
    otaFail:  ['Update fehlgeschlagen!','Update failed!','Échec de la mise à jour!','¡Actualización fallida!'],
    otaRestart:['Gerät startet neu...','Device restarting...','Redémarrage...','Reiniciando...'],
    suckback: ['Rücksaugen','Suckback','Aspiration','Retroceso'],
    // Werte der Profilkarte. Standen bis 3.0.3 fest auf Deutsch, auch
    // wenn Englisch/Franzoesisch/Spanisch eingestellt war.
    pumpOff:  ['Aus','Off','Arrêt','Parada'],
    loadError:['Fehler beim Laden','Loading failed','Erreur de chargement','Error al cargar'],
    // Dieser Schluessel fehlte: t() gibt bei einem unbekannten Schluessel den
    // NAMEN zurueck, und der ist nicht leer — der vorgesehene Rueckfalltext
    // hinter || kam deshalb nie zum Zug und im Dialog stand "foilTeachAsk".
    foilTeachAsk:['Aktuellen Wert als \u201eBeutel voll\u201c einlernen?','Teach current value as \u201cbladder full\u201d?','Enregistrer la valeur actuelle comme \u00ab vessie pleine \u00bb ?','\u00bfAprender el valor actual como \u201cbolsa llena\u201d?'],
    // Ab 3.0.7: Meldungen der Web-UI ({0},{1} = eingesetzte Werte, siehe tf())
    diagWlan: ['WLAN Modus','WiFi mode','Mode WiFi','Modo WiFi'],
    diagStatus: ['Status','Status','Statut','Estado'],
    diagClients: ['Clients','Clients','Clients','Clientes'],
    diagBoot: ['Boot','Boot','Démarrage','Arranque'],
    diagClean: ['sauber','clean','propre','limpio'],
    diagStaUsed: ['STA benutzt!','STA used!','STA utilisé !','¡STA usado!'],
    diagNormal: ['normal','normal','normal','normal'],
    suckIn: ['Rücksaugen in {0}s...','Suckback in {0}s...','Aspiration dans {0} s...','Retroceso en {0} s...'],
    wifiConnTo: ['Verbunden mit <strong>{0}</strong><br>IP: {1}','Connected to <strong>{0}</strong><br>IP: {1}','Connecté à <strong>{0}</strong><br>IP : {1}','Conectado a <strong>{0}</strong><br>IP: {1}'],
    wifiConnToast: ['WiFi verbunden: {0}','WiFi connected: {0}','WiFi connecté : {0}','WiFi conectado: {0}'],
    wifiConnToast2: ['WiFi verbunden: {0}','WiFi connected: {0}','WiFi connecté : {0}','WiFi conectado: {0}'],
    wifiConnSpeak: ['WiFi verbunden','WiFi connected','WiFi connecté','WiFi conectado'],
    connFailed: ['Verbindung fehlgeschlagen','Connection failed','Échec de la connexion','Conexión fallida'],
    wifiFailToast: ['WiFi Verbindung fehlgeschlagen','WiFi connection failed','Échec de la connexion WiFi','Falló la conexión WiFi'],
    wifiFailToast2: ['WiFi Verbindung fehlgeschlagen','WiFi connection failed','Échec de la connexion WiFi','Falló la conexión WiFi'],
    staOffStatus: ['Heim-WLAN deaktiviert','Home WiFi disabled','WiFi maison désactivé','WiFi de casa desactivado'],
    staOffToast: ['Heim-WLAN deaktiviert','Home WiFi disabled','WiFi maison désactivé','WiFi de casa desactivado'],
    pwSaved: ['(gespeichert)','(saved)','(enregistré)','(guardado)'],
    pwPh: ['WLAN Passwort','WiFi password','Mot de passe WiFi','Contraseña WiFi'],
    notConnTo: ['Nicht verbunden mit {0}','Not connected to {0}','Non connecté à {0}','No conectado a {0}'],
    scanning: ['Scanne...','Scanning...','Recherche...','Buscando...'],
    searchNets: ['Suche Netzwerke...','Searching networks...','Recherche des réseaux...','Buscando redes...'],
    noNets: ['Keine Netzwerke gefunden','No networks found','Aucun réseau trouvé','No se encontraron redes'],
    searchBtn: ['Netzwerke suchen','Search networks','Rechercher des réseaux','Buscar redes'],
    scanFailed: ['Scan fehlgeschlagen','Scan failed','Échec de la recherche','Error de búsqueda'],
    pwFor: ['Passwort für {0}','Password for {0}','Mot de passe pour {0}','Contraseña de {0}'],
    enterSsid: ['SSID eingeben!','Enter SSID!','Saisir le SSID !','¡Introduzca el SSID!'],
    connectingHtml: ['<strong>Verbinde mit {0}...</strong><br>Dies kann bis zu 20 Sekunden dauern.<br>Das Smartphone wird kurz die WiFi-Verbindung verlieren.','<strong>Connecting to {0}...</strong><br>This can take up to 20 seconds.<br>The phone will briefly lose the WiFi connection.','<strong>Connexion à {0}...</strong><br>Cela peut prendre jusqu\'à 20 secondes.<br>Le smartphone perdra brièvement la connexion WiFi.','<strong>Conectando a {0}...</strong><br>Puede tardar hasta 20 segundos.<br>El móvil perderá brevemente la conexión WiFi.'],
    connectingBtn: ['Verbinde...','Connecting...','Connexion...','Conectando...'],
    connectingToast: ['{0} – Verbinde...','{0} – connecting...','{0} – connexion...','{0} – conectando...'],
    reqFailed: ['Anfrage fehlgeschlagen. Bitte erneut versuchen.','Request failed. Please try again.','La requête a échoué. Veuillez réessayer.','La solicitud falló. Inténtelo de nuevo.'],
    saveConnect: ['Speichern & Verbinden','Save & connect','Enregistrer et connecter','Guardar y conectar'],
    connToFailed: ['Verbindung mit {0} fehlgeschlagen','Connection to {0} failed','Échec de la connexion à {0}','Falló la conexión a {0}'],
    updAvailHtml: ['🆕 <strong>Update {0}</strong> verfügbar (aktuell {1})','🆕 <strong>Update {0}</strong> available (current {1})','🆕 <strong>Mise à jour {0}</strong> disponible (actuelle {1})','🆕 <strong>Actualización {0}</strong> disponible (actual {1})'],
    updChecking: ['Suche nach Updates…','Checking for updates…','Recherche de mises à jour…','Buscando actualizaciones…'],
    updConfirm: ['Update {0} jetzt installieren?\n\nDas Gerät startet danach neu. Nicht ausschalten!','Install update {0} now?\n\nThe device will restart afterwards. Do not switch off!','Installer la mise à jour {0} maintenant ?\n\nL\'appareil redémarrera ensuite. Ne pas éteindre !','¿Instalar la actualización {0} ahora?\n\nEl equipo se reiniciará después. ¡No lo apague!'],
    noProfiles: ['Keine Profile geladen','No profiles loaded','Aucun profil chargé','No hay perfiles cargados'],
    noNote: ['Keine Notiz','No note','Aucune note','Sin nota'],
    noteFor: ['Notiz: {0}','Note: {0}','Note : {0}','Nota: {0}'],
    noteSaved: ['Notiz gespeichert','Note saved','Note enregistrée','Nota guardada'],
    saveFailed: ['Speichern fehlgeschlagen','Saving failed','Échec de l\'enregistrement','Error al guardar'],
    noteLabel: ['NOTIZ:','NOTE:','NOTE :','NOTA:'],
    unnamed: ['Unbenannt','Unnamed','Sans nom','Sin nombre'],
    profSwitchedTo: ['Profil gewechselt: {0}','Profile switched: {0}','Profil changé : {0}','Perfil cambiado: {0}'],
    profActivated: ['Profil {0} aktiviert','Profile {0} activated','Profil {0} activé','Perfil {0} activado'],
    noteAttention: ['Achtung, Notiz vorhanden: {0}','Attention, note present: {0}','Attention, note présente : {0}','Atención, hay una nota: {0}'],
    needOneProfile: ['Mindestens ein Profil muss vorhanden sein!','At least one profile must exist!','Au moins un profil doit exister !','¡Debe existir al menos un perfil!'],
    profDelConfirm: ['Profil "{0}" wirklich löschen?','Really delete profile "{0}"?','Vraiment supprimer le profil « {0} » ?','¿Eliminar realmente el perfil «{0}»?'],
    profDeleted: ['Profil gelöscht','Profile deleted','Profil supprimé','Perfil eliminado'],
    imgReadErr: ['Bild konnte nicht gelesen werden','Image could not be read','Impossible de lire l\'image','No se pudo leer la imagen'],
    imgUpErr: ['Bild-Upload fehlgeschlagen','Image upload failed','Échec de l\'envoi de l\'image','Error al subir la imagen'],
    enterProfName: ['Bitte Profilname eingeben!','Please enter a profile name!','Veuillez saisir un nom de profil !','¡Introduzca un nombre de perfil!'],
    profSavedTo: ['Profil gespeichert: {0}','Profile saved: {0}','Profil enregistré : {0}','Perfil guardado: {0}'],
    profSavedSpeak: ['Profil {0} gespeichert','Profile {0} saved','Profil {0} enregistré','Perfil {0} guardado'],
    saveError: ['Fehler beim Speichern!','Error while saving!','Erreur lors de l\'enregistrement !','¡Error al guardar!'],
    connError: ['Verbindungsfehler!','Connection error!','Erreur de connexion !','¡Error de conexión!'],
    nfcActivated: ['NFC Profil aktiviert!','NFC profile activated!','Profil NFC activé !','¡Perfil NFC activado!'],
    profSwitched: ['Profil gewechselt','Profile switched','Profil changé','Perfil cambiado'],
    nfcNotFound: ['NFC Profil nicht gefunden: {0}','NFC profile not found: {0}','Profil NFC introuvable : {0}','Perfil NFC no encontrado: {0}'],
    profNotFound: ['Profil nicht gefunden','Profile not found','Profil introuvable','Perfil no encontrado'],
    nfcConnErr: ['NFC Verbindungsfehler!','NFC connection error!','Erreur de connexion NFC !','¡Error de conexión NFC!'],
    nfcCopied: ['NFC-URL kopiert!','NFC URL copied!','URL NFC copiée !','¡URL NFC copiada!'],
    siWeb: ['Web-Dateien','Web files','Fichiers web','Archivos web'],
    siMismatch: [' ⚠ passt nicht zur Firmware',' ⚠ does not match firmware',' ⚠ ne correspond pas au firmware',' ⚠ no coincide con el firmware'],
    siHeap: ['Freier Heap','Free heap','Tas libre','Heap libre'],
    siFs: ['FS Belegt','FS used','FS utilisé','FS usado'],
    siUptime: ['Uptime','Uptime','Allumé depuis','Tiempo activo'],
    siClients: ['WiFi Clients','WiFi clients','Clients WiFi','Clientes WiFi'],
    profExported: ['Profile exportiert!','Profiles exported!','Profils exportés !','¡Perfiles exportados!'],
    selectFile: ['Bitte Datei auswählen!','Please select a file!','Veuillez choisir un fichier !','¡Seleccione un archivo!'],
    profImported: ['Profile importiert!','Profiles imported!','Profils importés !','¡Perfiles importados!'],
    profImportedSpeak: ['Profile importiert','Profiles imported','Profils importés','Perfiles importados'],
    importFailed: ['Import fehlgeschlagen!','Import failed!','Échec de l\'import !','¡Error de importación!'],
    restartConfirm: ['ESP32 wirklich neu starten?','Really restart the ESP32?','Vraiment redémarrer l\'ESP32 ?','¿Reiniciar realmente el ESP32?'],
    restartingToast: ['Neustart...','Restarting...','Redémarrage...','Reiniciando...'],
    fuelFirst: ['Erst betanken...','Fuel first...','Remplir d\'abord...','Primero repostar...'],
    enterShown: ['Angezeigte Menge eingeben!','Enter the displayed amount!','Saisissez la quantité affichée !','¡Introduzca la cantidad mostrada!'],
    enterActual: ['Tatsächliche Menge eingeben!','Enter the actual amount!','Saisissez la quantité réelle !','¡Introduzca la cantidad real!'],
    factorOutHtml: ['Faktor {0} liegt außerhalb des Bereichs (0.1–10.0)','Factor {0} is outside the range (0.1–10.0)','Le facteur {0} est hors plage (0.1–10.0)','El factor {0} está fuera de rango (0.1–10.0)'],
    calDoneHtml: ['<b>Kalibriert!</b><br>Alter Faktor: {0}<br>Neuer Faktor: {1}<br><small>Beim nächsten Tanken wird die korrekte Menge angezeigt.</small>','<b>Calibrated!</b><br>Old factor: {0}<br>New factor: {1}<br><small>The correct amount will be shown at the next fueling.</small>','<b>Étalonné !</b><br>Ancien facteur : {0}<br>Nouveau facteur : {1}<br><small>La quantité correcte s\'affichera au prochain remplissage.</small>','<b>¡Calibrado!</b><br>Factor anterior: {0}<br>Factor nuevo: {1}<br><small>En el próximo repostaje se mostrará la cantidad correcta.</small>'],
    factorRange: ['Faktor muss zwischen 0.1 und 10 liegen!','Factor must be between 0.1 and 10!','Le facteur doit être entre 0.1 et 10 !','¡El factor debe estar entre 0.1 y 10!'],
    fuelFactorSaved: ['Betanken-Faktor {0} gespeichert','Fueling factor {0} saved','Facteur de remplissage {0} enregistré','Factor de repostaje {0} guardado'],
    defuelFactorSaved: ['Enttanken-Faktor {0} gespeichert','Defueling factor {0} saved','Facteur de vidange {0} enregistré','Factor de vaciado {0} guardado'],
    presSensorSaved: ['Drucksensor gespeichert','Pressure sensor saved','Capteur de pression enregistré','Sensor de presión guardado'],
    presCalBad: ['Werte unplausibel – Offset 0–1 V, Scale 0 (Auto) oder 50–10000','Implausible values – offset 0–1 V, scale 0 (auto) or 50–10000','Valeurs invraisemblables – offset 0–1 V, échelle 0 (auto) ou 50–10000','Valores no plausibles – offset 0–1 V, escala 0 (auto) o 50–10000'],
    busyRunning: ['Nicht während eines laufenden Vorgangs','Not while a process is running','Impossible pendant une opération en cours','No durante un proceso en curso'],
    chartNoData: ['Keine Daten – erst tanken, dann Laden drücken','No data – fuel first, then press Load','Aucune donnée – remplir d\'abord, puis appuyer sur Charger','Sin datos – primero repostar, luego pulsar Cargar'],
    edit: ['Bearbeiten','Edit','Modifier','Editar'],
    del: ['Löschen','Delete','Supprimer','Eliminar'],
    // ── Ab 3.1.0: neue Oberflaeche ──
    tanken: ['Tanken','Fuel','Remplir','Repostar'],
    tankenS: ['vom Kanister ins Modell','from canister to model','du bidon vers le modèle','del bidón al modelo'],
    leeren: ['Leeren','Drain','Vidanger','Vaciar'],
    leerenS: ['zurück in den Kanister','back into the canister','retour dans le bidon','de vuelta al bidón'],
    andMod: ['Anderes Modell','Other model','Autre modèle','Otro modelo'],
    neuMod: ['Neues Modell','New model','Nouveau modèle','Modelo nuevo'],
    einst: ['Einstellungen','Settings','Réglages','Ajustes'],
    mehr: ['Mehr','More','Plus','Más'],
    schlLeer: ['Schlauch leeren','Empty hose','Vider le tuyau','Vaciar manguera'],
    handB: ['Handbetrieb','Manual mode','Mode manuel','Modo manual'],
    nfcTipp: ['NFC-Chip am Modell? Handy dranhalten, dann ist das richtige Modell gewählt.','NFC chip on the model? Hold your phone to it and the right model is selected.','Puce NFC sur le modèle ? Approchez le téléphone, le bon modèle est choisi.','¿Chip NFC en el modelo? Acerque el móvil y se elige el modelo correcto.'],
    beutel: ['Beutel','Bladder','Réservoir souple','Bolsa'],
    festT: ['Fester Tank','Rigid tank','Réservoir rigide','Tanque rígido'],
    vollBei: ['voll bei {0} mbar','full at {0} mbar','plein à {0} mbar','llena a {0} mbar'],
    akkuK: ['Akku','Batt.','Batt.','Bat.'],
    kan: ['Kanister','Canister','Bidon','Bidón'],
    pAus: ['Pumpe aus','Pump off','Pompe arrêt','Bomba off'],
    pVor: ['tankt','fuelling','remplit','llena'],
    pRueck: ['saugt zurück','sucks back','aspire','aspira'],
    pNot: ['NOTAUS','E-STOP','URGENCE','PARADA'],
    gDruck: ['Druck','Pressure','Pression','Presión'],
    gGut: ['Druck gut','Pressure ok','Pression ok','Presión ok'],
    gPrall: ['Beutel prall','Bladder firm','Bien tendu','Bolsa tensa'],
    gHoch: ['zu hoch','too high','trop haute','muy alta'],
    gFuell: ['Füllung','Filling','Remplissage','Llenado'],
    prozent: ['Prozent','percent','pour cent','por ciento'],
    ueberl: ['Überlauf','Overflow','Trop-plein','Rebose'],
    scAlt: ['Schaubild: Kanister, Tankanlage und Modell','Diagram: canister, fuel station and model','Schéma : bidon, station et modèle','Esquema: bidón, estación y modelo'],
    noConn: ['Keine Verbindung zur Anlage. Die Werte sind alt.','No connection to the station. Values are old.','Pas de connexion à la station. Valeurs anciennes.','Sin conexión con la estación. Valores antiguos.'],
    // Kontrolle vor dem Start
    chkT: ['Sieht es bei dir so aus?','Does it look like this?','Est-ce comme ceci chez vous ?','¿Se ve así?'],
    chkKan: ['Genug Sprit im Kanister, Schlauch steckt drin.','Enough fuel in the canister, hose is in it.','Assez de carburant dans le bidon, tuyau dedans.','Suficiente combustible en el bidón, manguera dentro.'],
    chkPlatz: ['Im Kanister ist Platz, Schlauch steckt drin.','The canister has room, hose is in it.','Il y a de la place dans le bidon, tuyau dedans.','Hay sitio en el bidón, manguera dentro.'],
    chkSchl: ['Schlauch steckt fest am Modell.','Hose is firmly attached to the model.','Le tuyau est bien fixé au modèle.','La manguera está bien conectada al modelo.'],
    chkUeb: ['Schlauch steckt fest am Modell, der Überlauf im Kanister.','Hose is firmly attached to the model, overflow is in the canister.','Tuyau bien fixé au modèle, trop-plein dans le bidon.','Manguera bien conectada al modelo, rebose en el bidón.'],
    chkB: ['Im Modell ist ein weicher Beutel.','The model has a soft bladder.','Le modèle a un réservoir souple.','El modelo tiene una bolsa blanda.'],
    chkF: ['Im Modell ist ein fester Tank. Stopp nach {0} ml.','The model has a rigid tank. Stop after {0} ml.','Le modèle a un réservoir rigide. Arrêt après {0} ml.','El modelo tiene un tanque rígido. Parada tras {0} ml.'],
    jaTank: ['Ja, jetzt tanken','Yes, fuel now','Oui, remplir','Sí, repostar ahora'],
    jaLeer: ['Ja, jetzt leeren','Yes, drain now','Oui, vidanger','Sí, vaciar ahora'],
    jaStart: ['Ja, starten','Yes, start','Oui, démarrer','Sí, iniciar'],
    neinZ: ['Nein, zurück','No, go back','Non, retour','No, volver'],
    notiz: ['Deine Notiz:','Your note:','Votre note :','Su nota:'],
    // Ablauf
    gepumpt: ['Gepumpt','Pumped','Pompé','Bombeado'],
    milliL: ['Milliliter','millilitres','millilitres','mililitros'],
    vonMl: ['von {0} ml','of {0} ml','sur {0} ml','de {0} ml'],
    tempo: ['Tempo','Speed','Vitesse','Velocidad'],
    von255: ['von 255','of 255','sur 255','de 255'],
    langs: ['langsamer','slower','moins vite','más lento'],
    schn: ['schneller','faster','plus vite','más rápido'],
    messw: ['Messwerte ansehen','Show readings','Voir les mesures','Ver mediciones'],
    r0: ['Schlauch wird entlüftet','Purging the hose','Purge du tuyau','Purgando la manguera'],
    r0s: ['Kurz rückwärts, damit keine Luft in den Beutel kommt.','Briefly in reverse so that no air gets into the bladder.','Brève marche arrière pour ne pas envoyer d\'air dans le réservoir.','Un momento hacia atrás para que no entre aire en la bolsa.'],
    r1: ['Der Beutel füllt sich','The bladder is filling','Le réservoir se remplit','La bolsa se llena'],
    r1s: ['Sprit läuft vom Kanister ins Modell.','Fuel flows from the canister to the model.','Le carburant va du bidon au modèle.','El combustible pasa del bidón al modelo.'],
    r2: ['Luft wird abgesaugt','Air is being removed','L\'air est aspiré','Se extrae el aire'],
    r2s: ['Die Blasen kommen zurück in den Kanister.','The bubbles go back into the canister.','Les bulles retournent dans le bidon.','Las burbujas vuelven al bidón.'],
    r3: ['Es wird weiter getankt','Fuelling continues','Le remplissage continue','Sigue el llenado'],
    r3s: ['Der Platz der Luft wird mit Sprit gefüllt.','Fuel takes the place of the air.','Le carburant prend la place de l\'air.','El combustible ocupa el lugar del aire.'],
    r4: ['Restluft wird abgesaugt','Remaining air is being removed','Le reste d\'air est aspiré','Se extrae el aire restante'],
    r4s: ['Damit der Motor keine Blasen bekommt.','So that the engine gets no bubbles.','Pour que le moteur ne reçoive pas de bulles.','Para que el motor no reciba burbujas.'],
    r5: ['Das letzte Stück','The last bit','Le dernier bout','El último tramo'],
    r5s: ['Gleich ist der Beutel voll.','The bladder is almost full.','Le réservoir est presque plein.','La bolsa está casi llena.'],
    r6: ['Druck wird abgelassen','Pressure is being released','La pression est relâchée','Se libera la presión'],
    r6s: ['Lass den Schlauch noch stecken, bis die Pumpe steht.','Leave the hose attached until the pump has stopped.','Laissez le tuyau branché jusqu\'à l\'arrêt de la pompe.','Deje la manguera conectada hasta que pare la bomba.'],
    h1: ['Der Tank füllt sich','The tank is filling','Le réservoir se remplit','El tanque se llena'],
    h2: ['Langsamer, gleich voll','Slower, almost full','Plus lent, presque plein','Más lento, casi lleno'],
    h2s: ['Ist der Tank voll, stoppt die Anlage von selbst.','When the tank is full, the station stops by itself.','Quand le réservoir est plein, la station s\'arrête seule.','Cuando el tanque está lleno, la estación para sola.'],
    d1: ['Das Modell wird geleert','The model is being drained','Le modèle se vide','El modelo se vacía'],
    d1s: ['Sprit läuft zurück in den Kanister.','Fuel flows back into the canister.','Le carburant retourne dans le bidon.','El combustible vuelve al bidón.'],
    s1: ['Der Schlauch wird geleert','The hose is being emptied','Le tuyau se vide','La manguera se vacía'],
    s1s: ['Damit nachher nichts tropft.','So that nothing drips afterwards.','Pour que rien ne goutte ensuite.','Para que luego no gotee nada.'],
    s0: ['Gleich wird der Schlauch geleert','The hose will be emptied in a moment','Le tuyau va être vidé','Enseguida se vacía la manguera'],
    m1: ['Handbetrieb','Manual mode','Mode manuel','Modo manual'],
    m1s: ['Dreh am Knopf der Anlage, dann läuft die Pumpe. Bei vollem Tank stoppt sie hier nicht von selbst, bleib dabei.','Turn the knob on the station to run the pump. It does not stop by itself here when the tank is full, stay with it.','Tournez le bouton de la station pour lancer la pompe. Ici, elle ne s\'arrête pas seule quand le réservoir est plein, restez à côté.','Gire el mando de la estación para mover la bomba. Aquí no para sola con el tanque lleno, quédese al lado.'],
    z1: ['Pause, die Pumpe steht','Pause, the pump is not running','Pause, la pompe est arrêtée','Pausa, la bomba está parada'],
    // Ende
    eOk: ['Fertig','Finished','Terminé','Listo'],
    eErr: ['Gestoppt','Stopped','Arrêté','Detenido'],
    eAus: ['Beendet','Ended','Fini','Terminado'],
    ePump: ['Gepumpt: {0} ml','Pumped: {0} ml','Pompé : {0} ml','Bombeado: {0} ml'],
    eA1: ['Schlauch am Modell abziehen.','Disconnect the hose from the model.','Débranchez le tuyau du modèle.','Desconecte la manguera del modelo.'],
    eA2: ['Anschluss am Modell verschließen.','Close the fitting on the model.','Fermez le raccord du modèle.','Cierre la conexión del modelo.'],
    eF1: ['Ist der Schlauch geknickt oder verstopft?','Is the hose kinked or blocked?','Le tuyau est-il plié ou bouché ?','¿Está la manguera doblada u obstruida?'],
    eF2: ['Ist der Beutel prall? Dann erst leeren.','Is the bladder firm? Then drain it first.','Le réservoir est-il tendu ? Alors videz-le d\'abord.','¿Está tensa la bolsa? Entonces vacíela primero.'],
    zStart: ['Zum Start','To start page','Accueil','Al inicio'],
    modLeer: ['Modell leeren','Drain model','Vider le modèle','Vaciar el modelo'],
    emgT: ['Notaus ist gedrückt','Emergency stop is pressed','Arrêt d\'urgence enfoncé','Parada de emergencia pulsada'],
    emgS: ['Die Pumpe steht. Dreh den roten Knopf an der Anlage, um ihn zu lösen. Lief gerade etwas, fragt die Anlage danach, ob es weitergehen soll.','The pump is stopped. Twist the red button on the station to release it. If something was running, the station then asks whether to continue.','La pompe est arrêtée. Tournez le bouton rouge de la station pour le libérer. Si une opération était en cours, la station demande ensuite s\'il faut continuer.','La bomba está parada. Gire el botón rojo de la estación para soltarlo. Si había algo en marcha, la estación pregunta después si debe continuar.'],
    emgFrage: ['Schau zuerst nach: Schlauch, Anschlüsse und Modell in Ordnung?','Check first: are hose, fittings and model all right?','Vérifiez d\'abord : tuyau, raccords et modèle en ordre ?','Compruebe primero: ¿manguera, conexiones y modelo en orden?'],
    ocBeutel: ['Die Pumpe wartet auf deine Antwort.','The pump is waiting for your answer.','La pompe attend votre réponse.','La bomba espera su respuesta.'],
    ocFest: ['Die Pumpe läuft langsamer weiter, bis du antwortest.','The pump keeps running slower until you answer.','La pompe continue plus lentement jusqu\'à votre réponse.','La bomba sigue más despacio hasta que responda.'],
    // Einstellungen
    zurueck: ['Zurück','Back','Retour','Atrás'],
    weiter: ['Weiter','Next','Suivant','Siguiente'],
    speich: ['Speichern','Save','Enregistrer','Guardar'],
    verwerf: ['Änderungen nicht gespeichert. Trotzdem zurück?','Changes not saved. Go back anyway?','Modifications non enregistrées. Revenir quand même ?','Cambios sin guardar. ¿Volver de todos modos?'],
    ja: ['Ja','Yes','Oui','Sí'],
    nein: ['Nein','No','Non','No'],
    tb0: ['Modell','Model','Modèle','Modelo'],
    tb1: ['Schlauch','Hose','Tuyau','Manguera'],
    tb2: ['Pumpe','Pump','Pompe','Bomba'],
    tb3: ['Druck','Pressure','Pression','Presión'],
    tb4: ['Luft','Air','Air','Aire'],
    tb5: ['Danach','After','Après','Después'],
    th1: ['Vor dem Tanken läuft die Pumpe kurz rückwärts und holt Luft aus dem Schlauch.','Before fuelling the pump briefly runs in reverse to draw air out of the hose.','Avant le remplissage, la pompe tourne brièvement en arrière pour retirer l\'air du tuyau.','Antes de repostar, la bomba gira un momento hacia atrás y saca el aire de la manguera.'],
    th2: ['Wie schnell gepumpt wird und wann die Pumpe geschützt abschaltet.','How fast it pumps and when the pump shuts off for protection.','La vitesse de pompage et quand la pompe se coupe par protection.','A qué velocidad se bombea y cuándo se apaga la bomba por protección.'],
    th3: ['Daran merkt die Anlage, dass der Beutel voll ist oder etwas nicht stimmt.','This is how the station notices that the bladder is full or something is wrong.','C\'est ainsi que la station sait que le réservoir est plein ou qu\'il y a un problème.','Así nota la estación que la bolsa está llena o que algo va mal.'],
    th4: ['Zweimal holt die Pumpe Luft aus dem Beutel zurück.','Twice the pump draws air back out of the bladder.','Deux fois, la pompe retire l\'air du réservoir.','Dos veces la bomba saca aire de la bolsa.'],
    th5: ['Nach dem Tanken kann der Schlauch leergesaugt werden, damit nichts tropft.','After fuelling the hose can be sucked empty so that nothing drips.','Après le remplissage, le tuyau peut être vidé pour que rien ne goutte.','Después de repostar se puede vaciar la manguera para que no gotee.'],
    nurB: ['Das gibt es nur beim Beutel. Dieses Modell hat einen festen Tank.','This only applies to a bladder. This model has a rigid tank.','Uniquement pour un réservoir souple. Ce modèle a un réservoir rigide.','Esto solo existe con bolsa. Este modelo tiene un tanque rígido.'],
    fDesc: ['Beschreibung','Description','Description','Descripción'],
    fName: ['Name des Modells','Name of the model','Nom du modèle','Nombre del modelo'],
    fNfc: ['NFC-Chip','NFC chip','Puce NFC','Chip NFC'],
    fNfcH: ['Diese Adresse auf den Chip schreiben. Antippen kopiert sie.','Write this address to the chip. Tap to copy.','Écrivez cette adresse sur la puce. Touchez pour copier.','Escriba esta dirección en el chip. Toque para copiar.'],
    fFill: ['Füllmenge','Fill amount','Quantité','Cantidad'],
    fRet: ['Stopp durch Überlauf','Stop by overflow','Arrêt par trop-plein','Parada por rebose'],
    fNotes: ['Notizen','Notes','Notes','Notas'],
    fNotesH: ['Wird vor jedem Tanken gezeigt.','Shown before every fuelling.','Affichées avant chaque remplissage.','Se muestran antes de cada repostaje.'],
    fSprit: ['Sprit','Fuel type','Carburant','Combustible'],
    fTank: ['Tank','Tank','Réservoir','Tanque'],
    fIrev: ['Entlüften: wie lange (0 = aus)','Purge: how long (0 = off)','Purge : durée (0 = non)','Purga: duración (0 = no)'],
    fRevS: ['Entlüften: Tempo','Purge: speed','Purge : vitesse','Purga: velocidad'],
    fLen: ['Schlauch im Modell bis zum Tank','Hose in the model up to the tank','Tuyau dans le modèle jusqu\'au réservoir','Manguera en el modelo hasta el tanque'],
    len0: ['Kurz','Short','Court','Corta'], len0s: ['bis etwa 50 cm','up to about 50 cm','jusqu\'à env. 50 cm','hasta unos 50 cm'],
    len1: ['Mittel','Medium','Moyen','Media'], len1s: ['bis etwa 1 m','up to about 1 m','jusqu\'à env. 1 m','hasta 1 m aprox.'],
    len2: ['Lang','Long','Long','Larga'], len2s: ['über 1 m','over 1 m','plus de 1 m','más de 1 m'],
    fPump: ['Tempo beim Tanken','Fuelling speed','Vitesse de remplissage','Velocidad al repostar'],
    fRup: ['Sanft anlaufen','Soft start','Démarrage doux','Arranque suave'],
    fRdn: ['Sanft auslaufen','Soft stop','Arrêt doux','Parada suave'],
    fPri: ['Ansaughilfe: Tempo (0 = aus)','Priming aid: speed (0 = off)','Aide à l\'amorçage : vitesse (0 = non)','Ayuda de cebado: velocidad (0 = no)'],
    fPriT: ['Ansaughilfe: höchstens','Priming aid: at most','Aide à l\'amorçage : max.','Ayuda de cebado: máx.'],
    fMaxT: ['Längste Tankzeit','Longest fuelling time','Durée max. de remplissage','Tiempo máx. de repostaje'],
    fSlow: ['Langsamer ab (0 = aus)','Slower from (0 = off)','Ralentir à partir de (0 = non)','Más lento desde (0 = no)'],
    fSlowS: ['Langsames Tempo','Slow speed','Vitesse lente','Velocidad lenta'],
    fMw: ['Motorstrom: Warnung','Motor current: warning','Courant moteur : alerte','Corriente del motor: aviso'],
    fMm: ['Motorstrom: Stopp','Motor current: stop','Courant moteur : arrêt','Corriente del motor: parada'],
    fMi: ['Zu hohen Strom ignorieren','Ignore excess current','Ignorer la surintensité','Ignorar la sobrecorriente'],
    fMiH: ['Es wird nur gemeldet, nie gestoppt.','It is only reported, never stopped.','Signalée seulement, jamais d\'arrêt.','Solo se avisa, nunca se para.'],
    fMa: ['Stromgrenzen selbst lernen','Learn current limits automatically','Apprendre les limites de courant','Aprender los límites de corriente'],
    fPl: ['Beutel voll bei','Bladder full at','Réservoir plein à','Bolsa llena a'],
    fBu: ['Berstschutz, Notstopp','Burst protection, stop','Anti-éclatement, arrêt','Antirrotura, parada'],
    fBuH: ['Mehr als 70 mbar lässt die Anlage nie zu.','The station never allows more than 70 mbar.','La station n\'autorise jamais plus de 70 mbar.','La estación nunca permite más de 70 mbar.'],
    fMin: ['Erst ab dieser Menge abschalten (0 = aus)','Only cut off after this amount (0 = off)','Couper seulement après cette quantité (0 = non)','Cortar solo tras esta cantidad (0 = no)'],
    fSys: ['Höchster Systemdruck','Highest system pressure','Pression système max.','Presión máx. del sistema'],
    fLeck: ['Kleinster Druck (Leck, 0 = aus)','Lowest pressure (leak, 0 = off)','Pression min. (fuite, 0 = non)','Presión mín. (fuga, 0 = no)'],
    fFoil: ['Foliensensor am Beutel','Film sensor on the bladder','Capteur film sur le réservoir','Sensor de lámina en la bolsa'],
    fFoilV: ['Gelernter Wert: {0}','Taught value: {0}','Valeur apprise : {0}','Valor aprendido: {0}'],
    fFoil0: ['noch keiner','none yet','aucune','ninguno'],
    fBub: ['Luftblasen erkennen','Detect air bubbles','Détecter les bulles d\'air','Detectar burbujas'],
    fAe: ['Luft absaugen','Remove air','Aspirer l\'air','Extraer el aire'],
    fA1: ['Erstes Mal: mindestens','First time: at least','Première fois : au moins','Primera vez: mínimo'],
    fA2: ['Erstes Mal: höchstens','First time: at most','Première fois : au plus','Primera vez: máximo'],
    fA3: ['Restluft: mindestens','Remaining air: at least','Air restant : au moins','Aire restante: mínimo'],
    fA4: ['Restluft: höchstens','Remaining air: at most','Air restant : au plus','Aire restante: máximo'],
    fAd: ['Warten vor dem Absaugen','Wait before removing','Attente avant l\'aspiration','Espera antes de extraer'],
    fAp: ['Pause danach','Pause afterwards','Pause ensuite','Pausa después'],
    fAs: ['Tempo beim Absaugen','Speed when removing','Vitesse d\'aspiration','Velocidad al extraer'],
    fSb: ['Schlauch danach leeren','Empty the hose afterwards','Vider le tuyau ensuite','Vaciar la manguera después'],
    fSd: ['Warten davor','Wait before','Attente avant','Espera antes'],
    fSt: ['Rücksaugen: Zeit','Suck back: time','Aspiration : durée','Retroceso: tiempo'],
    fSm: ['Rücksaugen: Menge','Suck back: amount','Aspiration : quantité','Retroceso: cantidad'],
    fHs: ['Schlauch leeren: Tempo','Empty hose: speed','Vidage : vitesse','Vaciado: velocidad'],
    fHt: ['Schlauch leeren: höchstens','Empty hose: at most','Vidage : au plus','Vaciado: máximo'],
    // Bild vom Modell
    bildT: ['Bild und Farben','Picture and colours','Image et couleurs','Imagen y colores'],
    grund: ['Grundfarbe','Main colour','Couleur principale','Color principal'],
    streif: ['Streifen und zweite Farbe','Stripes and second colour','Bandes et deuxième couleur','Franjas y segundo color'],
    kennz: ['Kennzeichen','Registration','Immatriculation','Matrícula'],
    eigFoto: ['Eigenes Foto als Profilbild','Own photo as profile picture','Photo personnelle comme image','Foto propia como imagen'],
    fotoNeu: ['Foto aufnehmen oder wählen','Take or choose a photo','Prendre ou choisir une photo','Hacer o elegir una foto'],
    fotoAnd: ['Anderes Foto','Other photo','Autre photo','Otra foto'],
    fotoWeg: ['Foto entfernen','Remove photo','Retirer la photo','Quitar la foto'],
    fotoMal: ['Wie gezeichnet','Drawn look','Effet dessiné','Como dibujo'],
    fotoH: ['Das Foto steht in der Modell-Liste und oben auf der Startseite. Im Schaubild bleibt das gezeichnete Modell.','The photo appears in the model list and at the top of the start page. The diagram keeps the drawn model.','La photo apparaît dans la liste et en haut de l\'accueil. Le schéma garde le modèle dessiné.','La foto aparece en la lista y arriba en el inicio. El esquema conserva el modelo dibujado.'],
    k_jet: ['Jet','Jet','Jet','Jet'], k_heli: ['Helikopter','Helicopter','Hélicoptère','Helicóptero'], k_segler: ['Segler','Glider','Planeur','Velero'],
    k_tief: ['Tiefdecker','Low wing','Aile basse','Ala baja'], k_mittel: ['Mitteldecker','Mid wing','Aile médiane','Ala media'], k_hoch: ['Hochdecker','High wing','Aile haute','Ala alta'], k_doppel: ['Doppeldecker','Biplane','Biplan','Biplano'],
    farben: ['weiß,rot,gelb,blau,grün,grau,dunkel','white,red,yellow,blue,green,grey,dark','blanc,rouge,jaune,bleu,vert,gris,sombre','blanco,rojo,amarillo,azul,verde,gris,oscuro'],
    // Neues Modell
    nFrage: ['Neues Modell, Frage {0} von {1}','New model, question {0} of {1}','Nouveau modèle, question {0} sur {1}','Modelo nuevo, pregunta {0} de {1}'],
    n1: ['Was für ein Modell ist es?','What kind of model is it?','Quel type de modèle est-ce ?','¿Qué tipo de modelo es?'],
    n2: ['Wie sieht es aus?','What does it look like?','À quoi ressemble-t-il ?','¿Cómo es?'],
    n3: ['Welcher Tank ist im Modell?','Which tank is in the model?','Quel réservoir est dans le modèle ?','¿Qué tanque lleva el modelo?'],
    n3a: ['weich, gibt beim Drücken nach','soft, gives when pressed','souple, cède sous la pression','blanda, cede al apretar'],
    n3b: ['hart, gibt nicht nach','hard, does not give','dur, ne cède pas','duro, no cede'],
    tankWaehlen: ['Tippe zuerst auf Beutel oder Fester Tank.','First tap bladder or rigid tank.','Touchez d\'abord souple ou rigide.','Toque primero Bolsa o Tanque rígido.'],
    inMehr: ['So geht\'s','How it works','Mode d\'emploi','Cómo funciona'],
    inMehrS: ['Schritt für Schritt','step by step','pas à pas','paso a paso'],
    inNie: ['Nicht mehr zeigen','Don\'t show again','Ne plus afficher','No mostrar más'],
    inMus: ['Musik','Music','Musique','Música'],
    wlanWeg: ['WLAN-Daten löschen','Delete Wi-Fi data','Effacer les données Wi-Fi','Borrar datos Wi-Fi'],
    wlanWegF: ['Heim-WLAN, Passwort und eigene Update-Adresse löschen? Zum Beispiel, bevor du die Anlage weitergibst.','Delete home Wi-Fi, password and own update address? For example before passing the station on.','Effacer le Wi-Fi domestique, le mot de passe et l\'adresse propre ? Par exemple avant de céder la station.','¿Borrar el Wi-Fi doméstico, la contraseña y la dirección propia? Por ejemplo, antes de entregar la estación.'],
    inUeb: ['Überspringen','Skip','Passer','Saltar'],
    inZu: ['Los geht\'s','Let\'s go','C\'est parti','Empezar'],
    in_ein: ['Einschalten','Switch on','Allumer','Encender'],
    in_einS: ['Der kleine Schalter sitzt seitlich an der Anlage. Drück ihn auf 1.','The small switch is on the side of the station. Push it to 1.','Le petit interrupteur est sur le côté. Mettez-le sur 1.','El interruptor pequeño está en el lateral. Póngalo en 1.'],
    in_saug: ['Saugschlauch verbinden','Connect the suction hose','Brancher le tuyau d\'aspiration','Conectar la manguera de aspiración'],
    in_saugS: ['Steck den gelben Stecker ganz in IN. Gelb gehört zu Gelb, die Dreiecke sind oben.','Push the yellow plug all the way into IN. Yellow goes to yellow, triangles on top.','Enfoncez la fiche jaune à fond dans IN. Jaune sur jaune, triangles en haut.','Meta el conector amarillo hasta el fondo en IN. Amarillo con amarillo, triángulos arriba.'],
    in_druck: ['Druckschlauch verbinden','Connect the pressure hose','Brancher le tuyau de pression','Conectar la manguera de presión'],
    in_druckS: ['Steck den roten Stecker ganz in OUT. Rot gehört zu Rot, die Dreiecke sind oben.','Push the red plug all the way into OUT. Red goes to red, triangles on top.','Enfoncez la fiche rouge à fond dans OUT. Rouge sur rouge, triangles en haut.','Meta el conector rojo hasta el fondo en OUT. Rojo con rojo, triángulos arriba.'],
    in_modell: ['Modell verbinden','Connect the model','Brancher le modèle','Conectar el modelo'],
    in_modellS: ['Das andere Ende vom Druckschlauch hat den gleichen roten Stecker. Steck ihn ganz ins Modell.','The other end of the pressure hose has the same red plug. Push it all the way into the model.','L\'autre bout du tuyau de pression a la même fiche rouge. Enfoncez-la à fond dans le modèle.','El otro extremo de la manguera de presión tiene el mismo conector rojo. Mételo hasta el fondo en el modelo.'],
    in_kan: ['Kanister anschließen','Connect the canister','Brancher le bidon','Conectar el bidón'],
    in_kanS: ['Zieh die weiße Kappe ab. Steck das andere Ende vom Saugschlauch ganz auf die zwei Stutzen, er passt nur richtig herum. Dünn saugt an, dick ist der Rücklauf.','Pull off the white cap. Push the other end of the suction hose all the way onto the two stubs, it only fits the right way round. Thin draws fuel, thick is the return.','Retirez le capuchon blanc. Enfoncez l\'autre bout du tuyau d\'aspiration sur les deux embouts, il n\'entre que dans le bon sens. Le fin aspire, le gros est le retour.','Quita la tapa blanca. Mete el otro extremo de la manguera de aspiración en las dos boquillas, solo encaja en la posición correcta. La fina aspira, la gruesa es el retorno.'],
    in_wlan: ['Mit dem WLAN verbinden','Connect to the Wi-Fi','Se connecter au Wi-Fi','Conectar al wifi'],
    in_wlanS: ['Öffne am Smartphone die Einstellungen, dann WLAN, und tippe auf AI-Fuel-NFC. Meldet es „kein Internet“, bleib trotzdem verbunden.','On the phone, open Settings, then Wi-Fi, and tap AI-Fuel-NFC. If it says "no internet", stay connected anyway.','Sur le téléphone, ouvrez Réglages, puis Wi-Fi, et touchez AI-Fuel-NFC. S\'il indique « pas d\'internet », restez connecté.','En el móvil, abre Ajustes, luego wifi, y toca AI-Fuel-NFC. Si dice "sin internet", sigue conectado.'],
    in_tag: ['Smartphone an den NFC-Tag','Phone to the NFC tag','Téléphone sur le tag NFC','Móvil en la etiqueta NFC'],
    in_tagS: ['Halte es an den runden Tag rechts unten neben dem Drehknopf. Kommt eine Meldung, tippe darauf. Dann öffnet sich die Seite.','Hold it to the round tag at the bottom right, next to the knob. If a message appears, tap it. The page then opens.','Posez-le sur le tag rond en bas à droite, à côté du bouton rotatif. Si un message apparaît, touchez-le. La page s\'ouvre.','Acércalo a la etiqueta redonda abajo a la derecha, junto al mando giratorio. Si aparece un aviso, tócalo. Se abre la página.'],
    in_start: ['Fertig','Done','Terminé','Listo'],
    in_startS: ['Die Startseite ist offen. Jetzt kannst du dein Modell wählen und tanken.','The home page is open. Now choose your model and fuel it.','La page d\'accueil est ouverte. Choisissez votre modèle et faites le plein.','La página de inicio está abierta. Ahora elige tu modelo y reposta.'],
    stopWeg: ['Keine Verbindung! Roten Notaus an der Anlage drücken.','No connection! Press the red emergency stop on the station.','Pas de connexion ! Appuyez sur l\'arrêt d\'urgence rouge.','¡Sin conexión! Pulse la parada de emergencia roja.'],
    n3h: ['Nicht sicher? Drück leicht auf den Tank. Gibt er nach, ist es ein Beutel.','Not sure? Press the tank gently. If it gives, it is a bladder.','Pas sûr ? Appuyez doucement. S\'il cède, c\'est un réservoir souple.','¿No está seguro? Apriete un poco. Si cede, es una bolsa.'],
    n4: ['Wann ist der Beutel voll?','When is the bladder full?','Quand le réservoir est-il plein ?','¿Cuándo está llena la bolsa?'],
    n4h: ['Ein voller Beutel wird prall, dann steigt der Druck. Bei diesem Wert saugt die Anlage Luft ab und hört am Ende auf. 40 mbar ist der Startwert.','A full bladder becomes firm and the pressure rises. At this value the station removes air and finally stops. 40 mbar is the starting value.','Un réservoir plein se tend et la pression monte. À cette valeur, la station aspire l\'air puis s\'arrête. 40 mbar est la valeur de départ.','Una bolsa llena se tensa y la presión sube. Con este valor la estación extrae el aire y al final para. 40 mbar es el valor inicial.'],
    n4s: ['Notstopp ab {0}','Stop from {0}','Arrêt dès {0}','Parada desde {0}'],
    n5: ['Wie lang ist der Schlauch im Modell?','How long is the hose in the model?','Quelle est la longueur du tuyau dans le modèle ?','¿Cuánto mide la manguera en el modelo?'],
    n5h: ['Gemeint ist der Weg vom Anschluss außen bis zum Tank. Bei langem Schlauch wartet die Anlage länger, bis der Druck ruhig ist. Nicht sicher? Kurz ist der Startwert.','From the outer fitting to the tank. With a long hose the station waits longer until the pressure settles. Not sure? Short is the starting value.','Du raccord extérieur jusqu\'au réservoir. Avec un long tuyau, la station attend plus longtemps que la pression se calme. Pas sûr ? Court est la valeur de départ.','Desde la conexión exterior hasta el tanque. Con manguera larga la estación espera más hasta que la presión se calme. ¿No está seguro? Corta es el valor inicial.'],
    n6: ['Gibt es einen Überlauf-Schlauch?','Is there an overflow hose?','Y a-t-il un tuyau de trop-plein ?','¿Hay manguera de rebose?'],
    n6a: ['Ja, mit Überlauf','Yes, with overflow','Oui, avec trop-plein','Sí, con rebose'],
    n6as: ['stoppt, sobald dort Sprit ankommt','stops as soon as fuel arrives there','s\'arrête dès que du carburant y arrive','para en cuanto llega combustible'],
    n6b: ['Nein, nur ein Schlauch','No, just one hose','Non, un seul tuyau','No, solo una manguera'],
    n6bs: ['stoppt nach der Füllmenge','stops after the fill amount','s\'arrête après la quantité','para tras la cantidad'],
    n7: ['Wie viel passt hinein?','How much does it hold?','Quelle quantité contient-il ?','¿Cuánto cabe?'],
    n7h: ['Spätestens bei dieser Menge hört die Anlage auf. Jede Flasche ist ein Liter.','The station stops at this amount at the latest. Each bottle is one litre.','La station s\'arrête au plus tard à cette quantité. Chaque bouteille fait un litre.','La estación para como máximo con esta cantidad. Cada botella es un litro.'],
    n8: ['Welcher Sprit kommt hinein?','Which fuel goes in?','Quel carburant utilisez-vous ?','¿Qué combustible lleva?'],
    n9: ['Wie heißt das Modell?','What is the model called?','Comment s\'appelle le modèle ?','¿Cómo se llama el modelo?'],
    n9h: ['Der Rest hat Startwerte. Du kannst alles später in den Einstellungen ändern.','Everything else has starting values. You can change it all later in the settings.','Le reste a des valeurs de départ. Tout est modifiable plus tard dans les réglages.','El resto tiene valores iniciales. Puede cambiarlo todo más tarde en los ajustes.'],
    // Foliensensor
    ftT: ['Foliensensor einlernen','Teach the film sensor','Apprendre le capteur film','Aprender el sensor de lámina'],
    ftS: ['Er liegt auf dem Beutel und spürt, wenn der prall wird. Er hilft zusätzlich zum Druck, er ersetzt ihn nicht.','It lies on the bladder and feels when it gets firm. It helps in addition to the pressure, it does not replace it.','Il est posé sur le réservoir et sent quand il se tend. Il complète la pression, il ne la remplace pas.','Va sobre la bolsa y nota cuando se tensa. Ayuda además de la presión, no la sustituye.'],
    ft1: ['Sensor auf den Beutel legen.','Place the sensor on the bladder.','Posez le capteur sur le réservoir.','Ponga el sensor sobre la bolsa.'],
    ft2: ['Tanken, bis der Beutel für dich voll ist.','Fuel until the bladder is full for you.','Remplissez jusqu\'à ce que le réservoir soit plein pour vous.','Reposte hasta que la bolsa esté llena para usted.'],
    ft3: ['Dann sofort „Das ist voll“ drücken.','Then press “That is full” right away.','Appuyez aussitôt sur « C\'est plein ».','Pulse enseguida «Está llena».'],
    ftBtn: ['Das ist voll','That is full','C\'est plein','Está llena'],
    ftVon: ['{0} von 4095','{0} of 4095','{0} sur 4095','{0} de 4095'],
    ftMod: ['Modell: {0}','Model: {0}','Modèle : {0}','Modelo: {0}'],
    ftAus: ['Bei diesem Modell ist der Foliensensor ausgeschaltet. Einschalten: Einstellungen, Druck.','The film sensor is switched off for this model. Switch on: Settings, Pressure.','Le capteur film est désactivé pour ce modèle. Activer : Réglages, Pression.','El sensor de lámina está apagado en este modelo. Activar: Ajustes, Presión.'],
    // Mehr
    mDiagS: ['Messwerte und Druckverlauf','Readings and pressure curve','Mesures et courbe de pression','Mediciones y curva de presión'],
    mLang: ['Sprache und Ton','Language and voice','Langue et voix','Idioma y voz'],
    mLangS: ['vier Sprachen','four languages','quatre langues','cuatro idiomas'],
    mFoilS: ['einlernen','teach','apprendre','aprender'],
    mNotS: ['zu allen Modellen','for all models','pour tous les modèles','de todos los modelos'],
    mCalS: ['Druck und Durchfluss','pressure and flow','pression et débit','presión y caudal'],
    mImpS: ['Profile sichern','back up profiles','sauvegarder les profils','guardar perfiles'],
    mWlanS: ['und Updates','and updates','et mises à jour','y actualizaciones'],
    mUpd: ['Update-Datei','Update file','Fichier de mise à jour','Archivo de actualización'],
    mUpdS: ['vom Handy hochladen','upload from phone','envoyer du téléphone','subir desde el móvil'],
    mInfS: ['Version, Speicher','version, memory','version, mémoire','versión, memoria'],
    mAus: ['Ausschalten','Switch off','Éteindre','Apagar'],
    ausFrage: ['Gerät ausschalten?','Switch off the device?','Éteindre l\'appareil ?','¿Apagar el equipo?'],
    spk: ['Ansagen vorlesen','Read messages aloud','Annonces vocales','Leer los avisos'],
    spkAn: ['Ansagen an','Voice on','Voix activée','Voz activada'],
    spkAus: ['Ansagen aus','Voice off','Voix désactivée','Voz desactivada'],
    spdSet: ['Tempo: {0}','Speed: {0}','Vitesse : {0}','Velocidad: {0}'],
    updNow: ['Jetzt installieren','Install now','Installer maintenant','Instalar ahora'],
    wenig: ['weniger','less','moins','menos'],
    mehrP: ['mehr','more','plus','más'],
    gewaehlt: ['gewählt','selected','choisi','elegido'],
    zust: ['Zustand','State','État','Estado'],
    stoppGr: ['STOPP','STOP','STOP','PARAR'],
    lgFlow: ['Durchfluss','Flow','Débit','Caudal'],
    lgBase: ['Grundwert','Baseline','Référence','Referencia'],
    lgLuft: ['Luft abgesaugt','Air removed','Air aspiré','Aire extraído'],
    phName: ['z. B. Aermacchi MB339','e.g. Aermacchi MB339','p. ex. Aermacchi MB339','p. ej. Aermacchi MB339'],
    pwZeig: ['Passwort zeigen','Show password','Afficher le mot de passe','Mostrar contraseña'],
  }
};

// Aktuelle Übersetzung holen
// ── Wizard- und Formular-Beschriftungen ──
// Werden über das Attribut data-i18n im HTML zugeordnet. Neue Felder brauchen
// nur das Attribut — applyLanguage() übersetzt sie dann automatisch mit.
const I18N_LABELS = {
    v03: ['Diagnose','Diagnostics','Diagnostic','Diagnóstico'],
    x16: ['Pumpe startet mit dieser Drehzahl und geht zurück, sobald Durchfluss da ist. Für Pumpen, die langsam nicht ansaugen.','The pump starts at this speed and drops back as soon as there is flow. For pumps that will not self-prime at low speed.','La pompe démarre à cette vitesse et redescend dès qu\'il y a du débit. Pour les pompes qui ne s\'amorcent pas à bas régime.','La bomba arranca a esta velocidad y baja en cuanto hay caudal. Para bombas que no se ceban a baja velocidad.'],
    x09: ['Foliensensor (roh)','Film sensor (raw)','Capteur film (brut)','Sensor de lámina (bruto)'],
    x05: ['Richtwert, Standard ist Kurz. Steigt der Druck nach dem Einschwingen noch langsam weiter, eine Stufe höher wählen.','Guide value, default is Short. If the pressure keeps creeping up after settling, choose the next level.','Valeur indicative, Courte par défaut. Si la pression continue de monter lentement après stabilisation, choisir le niveau suivant.','Valor orientativo, Corta por defecto. Si la presión sigue subiendo lentamente tras estabilizarse, elegir el nivel siguiente.'],
    x07: ['Druckabschaltung erst ab dieser Menge. Berstschutz bleibt immer aktiv.','Pressure cut-off only after this amount. Burst protection always stays active.','Arrêt par pression seulement après cette quantité. Protection anti-éclatement toujours active.','Corte por presión solo tras esta cantidad. La protección antirrotura siempre sigue activa.'],
    w02: ['Angezeigte Menge (ml) — vom Gerät','Displayed amount (ml) — from device','Quantité affichée (ml) — appareil','Cantidad mostrada (ml) — del equipo'],
    w14: ['Offset (V) — Standard 0.0','Offset (V) — default 0.0','Décalage (V) — défaut 0.0','Desfase (V) — estándar 0.0'],
    w15: ['Passwort','Password','Mot de passe','Contraseña'],
    w17: ['Profile importieren (JSON)','Import profiles (JSON)','Importer des profils (JSON)','Importar perfiles (JSON)'],
    w20: ['SSID (Netzwerkname)','SSID (network name)','SSID (nom du réseau)','SSID (nombre de red)'],
    w24: ['Skalierung (mbar/V) — 0 = Auto','Scaling (mbar/V) — 0 = auto','Échelle (mbar/V) — 0 = auto','Escala (mbar/V) — 0 = auto'],
    w27: ['Tatsächliche Menge (ml) — gemessen','Actual amount (ml) — measured','Quantité réelle (ml) — mesurée','Cantidad real (ml) — medida'],
    w28: ['Eigene Update-Adresse (normal leer lassen)','Own update address (normally leave empty)','Adresse propre (laisser vide normalement)','Dirección propia (normalmente vacía)'],
    w29: ['Verfügbare Netzwerke','Available networks','Réseaux disponibles','Redes disponibles'],
    // Ab 3.0.7: bisher unuebersetzte Beschriftungen, Tooltips, Platzhalter
    h001: ['Druck','Pressure','Pression','Presión'],
    h002: ['Flow Druck','Flow (pressure)','Débit (pression)','Caudal (presión)'],
    h003: ['Motor °C','Motor °C','Moteur °C','Motor °C'],
    h004: ['Akku','Battery','Batterie','Batería'],
    h013: ['Foliensensor','Film sensor','Capteur film','Sensor de lámina'],
    h017: ['Laden','Load','Charger','Cargar'],
    h022: ['Druck-Spannung','Pressure voltage','Tension capteur','Tensión sensor'],
    h023: ['Druck-Anstieg','Pressure rise','Hausse de pression','Subida de presión'],
    h024: ['Druck-Baseline','Pressure baseline','Pression de référence','Presión de referencia'],
    h025: ['Schleifenzeit','Loop time','Temps de boucle','Tiempo de bucle'],
    h026: ['Zeitfresser','Time consumers','Consommateurs de temps','Consumidores de tiempo'],
    h027: ['Flow Rücklauf','Flow (return)','Débit (retour)','Caudal (retorno)'],
    h028: ['Medium °C','Medium °C','Fluide °C','Fluido °C'],
    h029: ['Strom (akt/avg)','Current (now/avg)','Courant (act./moy.)','Corriente (act./med.)'],
    h030: ['Pumpe','Pump','Pompe','Bomba'],
    h046: ['Ullermann/Peristaltik: Warn 1500–2000 / Hard 3000 mA • Membranpumpe: Warn 800–1200 / Hard 2000 mA • Spannungskompensiert: bei 7V Akku gilt +17%','Ullermann/peristaltic: warn 1500–2000 / hard 3000 mA • Diaphragm pump: warn 800–1200 / hard 2000 mA • Voltage-compensated: +17% with a 7V battery','Ullermann/péristaltique : alerte 1500–2000 / limite 3000 mA • Pompe à membrane : alerte 800–1200 / limite 2000 mA • Compensé en tension : +17 % avec batterie 7V','Ullermann/peristáltica: aviso 1500–2000 / límite 3000 mA • Bomba de membrana: aviso 800–1200 / límite 2000 mA • Compensado por tensión: +17 % con batería de 7V'],
    h054: ['Systeminfo','System info','Infos système','Info del sistema'],
    h055: ['Import / Export','Import / Export','Import / Export','Importar / Exportar'],
    h056: ['Profile exportieren (JSON)','Export profiles (JSON)','Exporter les profils (JSON)','Exportar perfiles (JSON)'],
    h057: ['Profile importieren','Import profiles','Importer des profils','Importar perfiles'],
    h058: ['Notizen','Notes','Notes','Notas'],
    h059: ['Speichern','Save','Enregistrer','Guardar'],
    h060: ['Löschen','Delete','Supprimer','Eliminar'],
    h062: ['Pumpengeschwindigkeit','Pump speed','Vitesse de pompe','Velocidad de bomba'],
    h063: ['30 (langsam)','30 (slow)','30 (lent)','30 (lento)'],
    h064: ['Geschwindigkeit setzen','Set speed','Régler la vitesse','Ajustar velocidad'],
    h065: ['Überstrom erkannt','Overcurrent detected','Surintensité détectée','Sobrecorriente detectada'],
    h066: ['Notaus aufgehoben','Emergency stop released','Arrêt d\'urgence relâché','Parada de emergencia liberada'],
    h067: ['Vorgang wurde durch Notaus unterbrochen.','The process was interrupted by the emergency stop.','L\'opération a été interrompue par l\'arrêt d\'urgence.','El proceso fue interrumpido por la parada de emergencia.'],
    h068: ['Heim-WLAN','Home WiFi','WiFi maison','WiFi de casa'],
    h069: ['Aus lassen für volle Geschwindigkeit. Für die Update-Prüfung beim Start genügen die gespeicherten Zugangsdaten — das WLAN wird dafür kurz verbunden und danach automatisch wieder getrennt.','Leave off for full speed. For the update check at startup the stored credentials are enough — WiFi connects briefly and disconnects automatically afterwards.','Laisser désactivé pour une vitesse maximale. Pour la vérification des mises à jour au démarrage, les identifiants enregistrés suffisent — le WiFi se connecte brièvement puis se déconnecte automatiquement.','Déjelo apagado para máxima velocidad. Para comprobar actualizaciones al arrancar bastan los datos guardados: el WiFi se conecta brevemente y se desconecta automáticamente después.'],
    h070: ['Speichern & Verbinden','Save & connect','Enregistrer et connecter','Guardar y conectar'],
    h071: ['Schließen','Close','Fermer','Cerrar'],
    h072: ['Updates','Updates','Mises à jour','Actualizaciones'],
    h073: ['Adresse speichern','Save address','Enregistrer l\'adresse','Guardar dirección'],
    h074: ['Update prüfen','Check for update','Vérifier les mises à jour','Buscar actualización'],
    h075: ['Kalibrierung','Calibration','Étalonnage','Calibración'],
    h076: ['Durchfluss-Kalibrierung','Flow calibration','Étalonnage du débit','Calibración de caudal'],
    h077: ['Kalibrieren','Calibrate','Étalonner','Calibrar'],
    h078: ['Faktor direkt setzen','Set factor directly','Régler le facteur directement','Ajustar factor directamente'],
    h079: ['Betanken-Faktor speichern','Save fueling factor','Enregistrer le facteur de remplissage','Guardar factor de repostaje'],
    h080: ['Enttanken-Faktor speichern','Save defueling factor','Enregistrer le facteur de vidange','Guardar factor de vaciado'],
    h081: ['YF-S401 Sensor misst je Richtung unterschiedlich → separate Kalibrierung','The YF-S401 sensor measures differently in each direction → separate calibration','Le capteur YF-S401 mesure différemment selon le sens → étalonnage séparé','El sensor YF-S401 mide distinto en cada sentido → calibración separada'],
    h082: ['Drucksensor','Pressure sensor','Capteur de pression','Sensor de presión'],
    h083: ['Drucksensor speichern','Save pressure sensor','Enregistrer le capteur de pression','Guardar sensor de presión'],
    h084: ['Heim-WLAN im Dauerbetrieb aktiv','Home WiFi permanently on','WiFi maison activé en permanence','WiFi de casa siempre activo'],
    h085: ['Nach der Prüfung sofort zurück auf AP (empfohlen)','Return to AP right after the check (recommended)','Revenir en AP juste après la vérification (recommandé)','Volver a AP justo después de comprobar (recomendado)'],
    h086: ['Betanken-Faktor (aktuell:','Fueling factor (current:','Facteur de remplissage (actuel :','Factor de repostaje (actual:'],
    h087: ['Enttanken-Faktor (aktuell:','Defueling factor (current:','Facteur de vidange (actuel :','Factor de vaciado (actual:'],
    h088: ['Trag oben dein WLAN ein, mehr brauchst du nicht. Beim Einschalten sucht die Anlage dann selbst nach Updates und fragt am Display, bevor sie etwas ändert. Sie nimmt nur Updates an, die vom Hersteller freigegeben sind.','Just enter your Wi-Fi above. When switched on, the station looks for updates by itself and asks on the display before changing anything. It only accepts updates approved by the manufacturer.','Saisissez votre Wi-Fi ci-dessus, c\'est tout. À l\'allumage, la station cherche elle-même les mises à jour et demande à l\'écran avant de modifier quoi que ce soit. Elle n\'accepte que les mises à jour autorisées par le fabricant.','Introduzca arriba su Wi-Fi, no hace falta más. Al encender, la estación busca actualizaciones y pregunta en la pantalla antes de cambiar nada. Solo acepta actualizaciones autorizadas por el fabricante.'],
    h089: ['1. Tanke eine bekannte Menge (z.B. 1L Messbecher).<br>2. Trage oben die angezeigte und unten die tatsächliche Menge ein.<br>3. Klicke "Kalibrieren".','1. Fuel a known amount (e.g. 1 L measuring cup).<br>2. Enter the displayed amount above and the actual amount below.<br>3. Click "Calibrate".','1. Remplissez une quantité connue (p. ex. verre doseur de 1 L).<br>2. Saisissez en haut la quantité affichée et en bas la quantité réelle.<br>3. Cliquez sur « Étalonner ».','1. Reposte una cantidad conocida (p. ej. vaso medidor de 1 L).<br>2. Introduzca arriba la cantidad mostrada y abajo la real.<br>3. Pulse «Calibrar».'],
    h095: ['Dein WLAN Name','Your WiFi name','Nom de votre WiFi','Nombre de su WiFi'],
    h096: ['Notiz eingeben... z.B. Leitwerk prüfen, Fahrwerk klemmt links','Enter note... e.g. check tail, left gear sticks','Saisir une note... p. ex. vérifier l\'empennage, train gauche bloqué','Escriba una nota... p. ej. revisar cola, tren izquierdo se atasca'],
    h097: ['WLAN Passwort','WiFi password','Mot de passe WiFi','Contraseña WiFi'],
    h098: ['z.B. 1000','e.g. 1000','p. ex. 1000','p. ej. 1000'],
    h099: ['z.B. 900','e.g. 900','p. ex. 900','p. ej. 900'],
    h101: ['z.B. Leitwerk prüfen, Fahrwerk klemmt links...','e.g. check tail, left gear sticks...','p. ex. vérifier l\'empennage, train gauche bloqué...','p. ej. revisar cola, tren izquierdo se atasca...'],
    h102: ['z.B. Turbinen-Jet 1:6','e.g. turbine jet 1:6','p. ex. jet à turbine 1:6','p. ej. jet de turbina 1:6'],
    h103: ['FUEL:MeinModell','FUEL:MyModel','FUEL:MonModele','FUEL:MiModelo'],
    h105: ['Import/Export','Import/Export','Import/Export','Copia de perfiles'],
    h106: ['Kalibrierung','Calibration','Étalonnage','Calibración'],
    h109: ['Neustart','Restart','Redémarrer','Reiniciar'],
    h112: ['Ignorieren & weiter tanken','Ignore & keep fueling','Ignorer et continuer','Ignorar y seguir repostando'],
    h113: ['Stoppen','Stop','Arrêter','Parar'],
    h114: ['Fortsetzen','Resume','Reprendre','Continuar'],
    h115: ['Abbrechen & Reset','Cancel & reset','Annuler et réinitialiser','Cancelar y reiniciar'],
    h116: ['Druckverlauf','Pressure history','Historique de pression','Historial de presión'],
    h117: ['Netzwerke suchen','Search networks','Rechercher des réseaux','Buscar redes'],
    h118: ['Letzte Tankung','Last fueling','Dernier remplissage','Último repostaje'],
    h119: ['Vorherige','Previous','Précédent','Anterior'],
};

// Zahlenfeld robust auslesen.
// ACHTUNG: "parseFloat(...) || default" ist in JavaScript falsch, sobald 0 ein
// gueltiger Wert ist — 0 gilt als unwahr, also liefert "0 || 20" eine 20.
// Dadurch sprang jedes Feld mit der Bedeutung "0 = aus" beim Speichern
// stillschweigend auf seinen Vorgabewert zurueck.
// Zahl fuer die ANZEIGE formatieren: runden und unnoetige Nullen weg.
// Float-Werte aus der Firmware kommen gelegentlich als 3.9999999999 an —
// ohne Rundung landet genau das in der Profilkarte.
function fmtNum(v, dec) {
  const n = Number(v);
  if (!Number.isFinite(n)) return '0';
  let r = n.toFixed(dec === undefined ? 1 : dec);
  // Nullen NUR hinter dem Komma abschneiden — sonst wuerde aus 4000 eine 4.
  if (r.indexOf('.') >= 0) r = r.replace(/0+$/, '').replace(/\.$/, '');
  return r;
}

function numF(id, def) {
  const el = document.getElementById(id);
  if (!el) return def;
  const v = parseFloat(el.value);
  return Number.isFinite(v) ? v : def;
}
function numI(id, def) {
  const el = document.getElementById(id);
  if (!el) return def;
  const v = parseInt(el.value, 10);
  return Number.isFinite(v) ? v : def;
}

function t(key) {
  const arr = I18N.ui[key];
  return arr ? (arr[currentLang] || arr[0]) : key;
}

// Text mit Platzhaltern {0}, {1}: die Wortstellung unterscheidet sich je
// Sprache ("Profil X aktiviert" / "Profile X activated"), deshalb keine
// Verkettung im Code, sondern Platzhalter in der Tabelle.
function tf(key, ...args) {
  return t(key).replace(/\{(\d+)\}/g, (m, i) => (args[i] !== undefined ? args[i] : ''));
}

// Fuer Werte, die per innerHTML in die Seite kommen. WLAN-Namen aus der
// Netzwerksuche stammen von FREMDEN Routern: ein Name wie
// "<img src=x onerror=...>" lief bis 3.0.6 als Skript in der Web-UI.
function esc(v) {
  return String(v == null ? '' : v).replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

// Index passend zu DeviceState enum: 0=boot 1=standby 2=menu 3=fueling
// Zustaende: 0=boot 1=standby 2=menu 3=fueling 4=defueling 5=suckback 6=cycle
// 7=manual 8=emergency 9=shutdown 10=reverse_pulse

// --- Init ---
document.addEventListener('DOMContentLoaded', () => {
  bauFormular();
  fillForm(null);
  applyLanguage();
  showView('betrieb');
  connectWS();
  loadProfiles();
});

// ==================== WebSocket ====================

// Reisst das WLAN ab, meldet der Browser das oft erst nach Minuten. Die Anlage
// sendet viermal je Sekunde: bleibt das aus, ist die Verbindung tot.
let _letzte = 0;
setInterval(() => {
  if (!connected || Date.now() - _letzte < 5000) return;
  connected = false;
  show('offline', true);
  renderBetrieb();
  const alt = ws;
  alt.onclose = alt.onmessage = alt.onerror = null;
  alt.close();
  clearTimeout(reconnectTimer);
  connectWS();
}, 1000);

function connectWS() {
  const host = location.hostname || '192.168.4.1';
  ws = new WebSocket(`ws://${host}/ws`);

  ws.onopen = () => {
    connected = _everConn = true;
    _letzte = Date.now();
    clearTimeout(offlineTimer);
    show('offline', false);
    renderBetrieb();
    console.log('[WS] Verbunden');

    // Uhrzeit vom Smartphone an ESP senden
    const now = new Date();
    const timeStr = now.getHours().toString().padStart(2,'0') + ':' +
                    now.getMinutes().toString().padStart(2,'0') + ':' +
                    now.getSeconds().toString().padStart(2,'0');
    sendCmd('setTime', timeStr);
    console.log('[WS] Uhrzeit gesendet:', timeStr);

    // Einstellungen + Notizen vom ESP anfordern
    setTimeout(() => sendCmd('getSettings'), 500);
  };

  ws.onclose = () => {
    connected = false;
    // kurze Aussetzer nicht melden, erst wenn der naechste Versuch auch scheitert
    if ($('offline').hidden) { clearTimeout(offlineTimer); offlineTimer = setTimeout(() => { show('offline', true); renderBetrieb(); }, 3500); }
    console.log('[WS] Getrennt, reconnect in 2s...');
    clearTimeout(reconnectTimer);
    reconnectTimer = setTimeout(connectWS, 2000);
  };

  ws.onerror = () => {
    ws.close();
  };

  ws.onmessage = (evt) => {
    _letzte = Date.now();
    if (!$('offline').hasAttribute('hidden')) { show('offline', false); renderBetrieb(); }
    try {
      const d = JSON.parse(evt.data);
      if (d.notify) {
        handleNotify(d);
      } else {
        updateLiveData(d);
      }
    } catch(e) {}
  };
}

// ==================== Live Data ====================

function updateLiveData(d) {
  const vorher = _last;
  _last = d;
  introAuto(d);

  // Batterie
  setT('batText', (d.bat || 0) + '%');
  $('batLevel').classList.toggle('low', (d.bat || 0) <= 15);

  // Fuer die Kalibrierung: zuletzt getankte Menge (ueberlebt den Reset)
  window._lastTotalMl = d.total || 0;
  if (d.lastFuel > 0) window._lastCompletedFuel = d.lastFuel;
  if (d.tankType !== 0 && d.total > 0 && (d.state === 3 || d.state === 4)) window._lastCompletedFuel = d.total;

  // Profil an der Anlage gewechselt (Drehknopf, NFC)?
  if (d.profIdx !== undefined && d.profIdx !== currentProfileIdx) {
    currentProfileIdx = d.profIdx;
    loadProfiles();
  }

  // Messwerte (Diagnose)
  setT('lvState', getStateName(d.state === undefined ? 1 : d.state));
  setT('lvPressure', (d.pres || 0).toFixed(1) + ' mbar');
  if (d.presRawV !== undefined) setT('lvPresRawV', d.presRawV.toFixed(3) + ' V');
  if (d.foilRaw !== undefined) setT('lvFoil', d.foilRaw + ' / 4095');
  if (d.loopMax !== undefined) {
    setT('lvLoop', d.loopMax + ' / ' + (d.loopAvg || 0) + ' ms');
    // Farbe als Warnung: ab 20 ms wird die Pumpenregelung rau
    $('lvLoop').style.color = d.loopMax >= 20 ? '#FF8A7A' : (d.loopMax >= 10 ? '#EFCB78' : '');
  }
  if (d.secWeb !== undefined) {
    // Anteile pro Sekunde: 1000 ms = eine volle Sekunde Rechenzeit
    const parts = [['Sens',d.secSens],['WebSend',d.secWeb],['WebClean',d.secWebC||0],
                   ['LCD',d.secDisp],['LED',d.secLed],['Enc',d.secEnc]]
      .sort((a,b) => b[1]-a[1])
      .map(p => p[0]+' '+p[1]+'ms').join('  ');
    setT('lvSec', parts +
      '  | ' + t('diagWlan') + ' ' + (d.wMode!==undefined?d.wMode:'?') +
      ' ' + t('diagStatus') + ' ' + (d.wStat!==undefined?d.wStat:'?') +
      ' ' + t('diagClients') + ' ' + (d.wCli!==undefined?d.wCli:'?') +
      ' ' + t('diagBoot') + ' ' + (d.boot===2?t('diagClean'):(d.boot===1?t('diagStaUsed'):t('diagNormal'))));
  }
  if (d.presRise !== undefined) setT('lvPresRise', (d.presRise >= 0 ? '+' : '') + (d.presRise || 0).toFixed(1) + ' mbar');
  if (d.presBase !== undefined) setT('lvPresBase', (d.presBase || 0).toFixed(1) + ' mbar');
  // Enttanken: der Sensor im Druckschlauch misst in beide Richtungen
  setT('lvFlowP', Math.round(d.rateP || 0) + ' ml/min' + (d.state === 4 ? ' ◀' : ''));
  setT('lvFlowR', Math.round(d.rateR || 0) + ' ml/min');
  setT('lvTempM', (d.tempM || 0).toFixed(1) + ' °C');
  setT('lvTempMed', (d.tempMed || 0).toFixed(1) + ' °C');
  setT('lvCurrent', Math.round(d.current || 0) + ' / ' + Math.round(d.currentAvg || 0) + ' mA');
  setT('lvBatV', (d.batV || 0).toFixed(1) + ' V');
  setT('lvPump', d.pumpDir === 1 ? '▶ ' + (d.pumpSpd || 0) : d.pumpDir === 2 ? '◀ ' + (d.pumpSpd || 0) : t('pumpOff'));

  trackRun(d, vorher);
  drawScene();
  renderBetrieb();
  renderTeach();
}

// ==================== Notifications ====================

function handleNotify(d) {
  const type = d.notify;
  const msg = d.msg || '';

  // ── Settings-Antwort vom ESP ──
  if (type === 'settings') {
    speechEnabled = d.speech !== false;
    const toggle = document.getElementById('speechToggle');
    if (toggle) toggle.checked = speechEnabled;
    settingsLoaded = true;

    // Sprache setzen
    if (d.lang !== undefined) {
      currentLang = d.lang;
      ttsLang = d.tts || 'de-DE';
      applyLanguage();
    }

    // WiFi STA Status
    wifiStaEnabled = d.wifiSta || false;
    wifiSsid = d.wifiSsid || '';
    wifiConnected = d.wifiConn || false;
    wifiIp = d.wifiIp || '';
    updateWifiBadge();

    // NAS-Update
    window._updAvail = !!d.updAvail;
    window._updVer   = d.updVer || '';
    window._fwVer    = d.fwVer || '';
    const updUrlEl = document.getElementById('updUrl');
    if (updUrlEl && d.updUrl !== undefined && document.activeElement !== updUrlEl) updUrlEl.value = d.updUrl;
    const staUpdEl = document.getElementById('staUpdOnly');
    if (staUpdEl && d.staUpdOnly !== undefined) staUpdEl.checked = !!d.staUpdOnly;
    renderUpdInfo();

    // Kalibrierung
    window._flowCalFactor = d.flowCal || 2.0;
    window._flowCalFactorDefuel = d.flowCalDef || d.flowCal || 2.0;
    window._presScale = d.presScale || 0;
    window._presOff = d.presOff || 0;

    console.log('[Settings] Speech:', speechEnabled, 'Lang:', LANG_NAMES[currentLang],
                'WiFi:', wifiStaEnabled ? wifiSsid : 'off',
                'FlowCal:', window._flowCalFactor, '/', window._flowCalFactorDefuel);

    // Notizen-Erinnerung
    if (d.notes && d.notes.length > 0) {
      const count = d.notes.length;
      showToast(count + ' ' + t('noteProf'), 'warn');
      speak(count + ' ' + t('noteProf'));

      const badge = document.getElementById('notesBadge');
      if (badge) {
        badge.textContent = count;
        badge.hidden = false;
        badge.title = d.notes.map(n => n.name + ': ' + n.note).join('\n');
      }
    }
    return;
  }

  // ── Sprachwechsel vom LCD ──
  if (type === 'langChanged') {
    currentLang = d.lang || 0;
    ttsLang = d.tts || 'de-DE';
    applyLanguage();
    showToast(LANG_NAMES[currentLang], 'info');
    return;
  }

  // Ergebnis des laufenden oder gerade beendeten Vorgangs merken
  const lauf = _run || (_end && Date.now() - _end.t < 5000 ? _end : null);
  if (lauf) {
    if (type === 'successNow') lauf.ok = true;
    if (type === 'error') lauf.err = msg;
    renderBetrieb();
  }

  // ── WiFi Status Update ──
  if (type === 'wifiStatus') {
    wifiStaEnabled = d.en || false;
    wifiConnected = d.conn || false;
    wifiSsid = d.ssid || wifiSsid;
    wifiIp = d.ip || '';
    updateWifiBadge();
    // Update modal if open
    const statusEl = document.getElementById('wifiStatusBox');
    if (statusEl) {
      if (d.conn) {
        statusEl.className = 'wifi-status ok';
        statusEl.innerHTML = tf('wifiConnTo', esc(wifiSsid), esc(wifiIp));
        showToast(tf('wifiConnToast', wifiIp), 'success');
        speak(t('wifiConnSpeak'));
      } else if (d.en) {
        statusEl.className = 'wifi-status err';
        statusEl.textContent = t('connFailed');
        showToast(t('wifiFailToast'), 'error');
      } else {
        statusEl.className = 'wifi-status info';
        statusEl.textContent = t('staOffStatus');
      }
      statusEl.style.display = 'block';
    }
    return;
  }

  // ── OTA Update Benachrichtigung ──
  if (type === 'ota') {
    if (d.ok) {
      const kb = Math.round((d.size || 0) / 1024);
      showToast(t('otaOk') + ' (' + kb + ' KB) – ' + t('otaRestart'), 'success');
      speak(t('otaOk'));
    } else {
      showToast(t('otaFail'), 'error');
    }
    return;
  }

  let toastType = 'info';
  if (type === 'success' || type === 'successNow' || type === 'stop') toastType = 'success';
  if (type === 'warn') toastType = 'warn';
  if (type === 'error') toastType = 'error';
  if (type === 'start') toastType = 'info';
  if (type === 'silent') toastType = 'info';

  // Notaus-Resume Dialog - eigener Typ, sprachunabhaengig. Bis 3.0.6 wurde
  // am deutschen Text 'Fortsetzen oder Reset' erkannt, den niemand sendete.
  if (type === 'emgResume') {
    toastType = 'warn';
    _emgWait = true;
    showEmgResume();
  }

  // Überstrom Dialog - eigener Typ statt Textsuche nach 'berstrom'
  if (type === 'overcurrent') {
    toastType = 'error';
    setT('ocMessage', msg);
    // Beutel: Pumpe steht bis zur Antwort. Fester Tank: sie laeuft langsamer weiter.
    setT('ocHint', t(_last && _last.tankType === 0 ? 'ocBeutel' : 'ocFest'));
    openModal('modalOvercurrent');
  }

  showToast(msg, toastType);
  // 'silent' = nur Toast, keine Sprachausgabe (z.B. Uhr synchronisiert)
  // Fehler/Störungen überholen die Warteschlange (priority).
  // successNow/error überholen die Warteschlange, damit die Abschlussansage
  // nicht hinter Zwischenmeldungen hängt.
  if (type !== 'silent')
    speak(msg, { priority: (type === 'error' || type === 'successNow' || type === 'overcurrent' || type === 'emgResume') });
}

function showToast(msg, type = 'info') {
  const container = document.getElementById('toastContainer');
  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  toast.textContent = msg;
  container.appendChild(toast);
  setTimeout(() => toast.remove(), 3000);
}

// ==================== Speech Synthesis ====================

// Sequentielle Ansage-Warteschlange.
// FRÜHER: speechSynthesis.cancel() vor jedem speak() → bei schnell
// aufeinanderfolgenden Ansagen (Zyklus-Phasen, "Betankung beendet",
// "Enttanken") hat jede neue Ansage die vorherige abgewürgt, auf iOS ging
// die neue dabei oft ganz verloren. JETZT: nacheinander abspielen.
let _speechQueue = [];
let _speechBusy = false;
let _speechStartedAt = 0;

function _pickVoice(utter) {
  const langPrefix = ttsLang.substring(0, 2);
  const voices = speechSynthesis.getVoices();
  const bestVoice = voices.find(v => v.lang.startsWith(langPrefix) && v.name.includes('enhanced')) ||
                    voices.find(v => v.lang.startsWith(langPrefix) && v.name.includes('premium')) ||
                    voices.find(v => v.lang.startsWith(langPrefix) && !v.name.includes('Google')) ||
                    voices.find(v => v.lang.startsWith(langPrefix));
  if (bestVoice) utter.voice = bestVoice;
}

function _drainSpeech() {
  if (_speechBusy) return;
  const text = _speechQueue.shift();
  if (text === undefined) return;

  const utter = new SpeechSynthesisUtterance(text);
  utter.lang = ttsLang;
  utter.rate = 1.0;
  utter.pitch = 1.0;
  _pickVoice(utter);

  _speechBusy = true;
  _speechStartedAt = Date.now();
  const done = () => { _speechBusy = false; _drainSpeech(); };
  utter.onend = done;
  utter.onerror = done;

  speechSynthesis.speak(utter);
}

// text: Ansage. opts.priority=true → alles abbrechen und sofort sprechen
// (für Störungen/Notaus, damit die nicht hinter Routine-Ansagen warten).
function speak(text, opts) {
  if (!speechEnabled) return;
  if (!('speechSynthesis' in window)) return;
  if (!text) return;

  if (opts && opts.priority) {
    _speechQueue = [];
    try { speechSynthesis.cancel(); } catch (e) {}
    _speechBusy = false;
  }

  // Identische Ansage nicht doppelt direkt hintereinander
  if (_speechQueue[_speechQueue.length - 1] === text) return;

  _speechQueue.push(text);
  // Rückstau begrenzen: bei Burst nur die neuesten behalten
  while (_speechQueue.length > 5) _speechQueue.shift();

  _drainSpeech();
}

// Voices laden (async auf manchen Browsern)
if ('speechSynthesis' in window) {
  speechSynthesis.onvoiceschanged = () => speechSynthesis.getVoices();

  // iOS-Watchdog: manchmal feuert onend nicht zuverlässig und die Queue
  // bliebe hängen. Wenn "busy", aber die Engine nichts mehr spricht/plant,
  // Schlappe erkennen und weiterschalten.
  setInterval(() => {
    if (!_speechBusy) return;
    const stalled = !speechSynthesis.speaking && !speechSynthesis.pending;
    const tooLong = Date.now() - _speechStartedAt > 12000;
    if (stalled || tooLong) {
      _speechBusy = false;
      _drainSpeech();
    }
  }, 2000);
}

// ==================== Mehrsprachigkeit ====================

// Alle mit data-i18n ausgezeichneten Elemente übersetzen
function applyLabelTranslations() {
  const pick = key => {
    const arr = I18N_LABELS[key] || I18N.ui[key];
    return arr ? (arr[currentLang] || arr[0]) : null;
  };
  const alle = (attr, fn) => document.querySelectorAll('[' + attr + ']').forEach(el => {
    const v = pick(el.getAttribute(attr));
    if (v !== null) fn(el, v);
  });
  alle('data-i18n', (el, v) => { el.textContent = v; });
  // Absaetze mit fester Auszeichnung (<code>, <br>). Nur statische Werte aus
  // der eigenen Tabelle - keine Nutzereingaben -, daher innerHTML unbedenklich.
  alle('data-i18n-html', (el, v) => { el.innerHTML = v; });
  alle('data-i18n-title', (el, v) => { el.title = v; });
  alle('data-i18n-aria', (el, v) => { el.setAttribute('aria-label', v); });
  alle('data-i18n-ph', (el, v) => { el.placeholder = v; });
}

function applyLanguage() {
  introTexte();
  document.documentElement.lang = LANGS[currentLang] || 'de';
  applyLabelTranslations();
  renderCheck();
  renderBetrieb();
  drawScene();
  renderLang();
  renderTeach();
  renderUpdInfo();
  if (_view === 'list') renderList();
  if (_view === 'neu') renderNeu();
  if (_view === 'set') { renderSet(); renderLook(); }
  if (_view === 'diag') showPresLog(_presLogActiveRun);
}

function updateProfileCard() {
  if (_view === 'list') renderList();
  renderCheck();
  drawScene();
  loadLook(currentProfileIdx);
}

function changeLanguage(val) {
  currentLang = parseInt(val);
  ttsLang = ['de-DE','en-US','fr-FR','es-ES'][currentLang] || 'de-DE';
  sendCmd('setLang', String(currentLang));
  applyLanguage();
  showToast(LANG_NAMES[currentLang], 'info');
  speak(LANG_NAMES[currentLang]);
}

function getMediumType(idx) { return (I18N.mediaTypes[currentLang] || I18N.mediaTypes[0])[idx] || '---'; }
function getStateName(idx) { return (I18N.stateNames[currentLang] || I18N.stateNames[0])[idx] || '---'; }

// ==================== WiFi Heim-WLAN ====================

let wifiStaEnabled = false;
let wifiSsid = '';
let wifiConnected = false;
let wifiIp = '';
let wifiPollTimer = null;

function showWifiConfig() {
  document.getElementById('wifiStaEn').checked = wifiStaEnabled;
  document.getElementById('wifiSsid').value = wifiSsid;
  document.getElementById('wifiPass').value = '';
  document.getElementById('wifiPass').placeholder = wifiSsid ? t('pwSaved') : t('pwPh');
  updateWifiUI();
  updateWifiStatusDisplay();
  openModal('modalWifi');
}

function updateWifiStatusDisplay() {
  const statusEl = document.getElementById('wifiStatusBox');
  if (wifiStaEnabled && wifiConnected) {
    statusEl.className = 'wifi-status ok';
    statusEl.innerHTML = tf('wifiConnTo', esc(wifiSsid), esc(wifiIp));
    statusEl.style.display = 'block';
  } else if (wifiStaEnabled && wifiSsid) {
    statusEl.className = 'wifi-status err';
    statusEl.textContent = tf('notConnTo', wifiSsid);
    statusEl.style.display = 'block';
  } else {
    statusEl.style.display = 'none';
  }
}

function updateWifiUI() {
  const en = document.getElementById('wifiStaEn').checked;
  document.getElementById('wifiFields').style.opacity = en ? '1' : '0.4';
  document.getElementById('wifiFields').style.pointerEvents = en ? 'auto' : 'none';
}

function togglePassVis() {
  const inp = document.getElementById('wifiPass');
  inp.type = inp.type === 'password' ? 'text' : 'password';
}

function scanWifi() {
  const btn = document.getElementById('btnScanWifi');
  const list = document.getElementById('wifiScanResults');
  btn.disabled = true;
  btn.innerHTML = t('scanning');
  list.innerHTML = '<div class="wifi-scan-loading">' + t('searchNets') + '</div>';

  fetch('/api/wifi/scan').then(r => r.json()).then(d => {
    const nets = (d.networks || []).filter(n => n.ssid && n.ssid.length > 0);
    if (nets.length === 0) {
      list.innerHTML = '<div class="wifi-scan-empty">' + t('noNets') + '</div>';
    } else {
      nets.sort((a, b) => b.rssi - a.rssi);
      // Duplikate entfernen (gleiches SSID, stärkstes Signal behalten)
      const unique = [];
      const seen = new Set();
      nets.forEach(n => { if (!seen.has(n.ssid)) { seen.add(n.ssid); unique.push(n); } });

      list.innerHTML = unique.map(n => {
        const pct = Math.min(100, Math.max(0, (n.rssi + 100) * 2));
        const bars = pct > 75 ? '▂▄▆█' : pct > 50 ? '▂▄▆' : pct > 25 ? '▂▄' : '▂';
        const color = pct > 60 ? '#69f0ae' : pct > 30 ? '#ffab40' : '#ff5252';
        const lock = n.enc ? '🔒 ' : '';
        const active = (n.ssid === wifiSsid && wifiConnected) ? ' wifi-active' : '';
        // Name kommt von einem FREMDEN Router: nur escaped einsetzen und per
        // data-Attribut uebergeben statt als JS-Text im onclick.
        return '<div class="wifi-net' + active + '" data-ssid="' + esc(n.ssid) + '" onclick="selectWifiNet(this.dataset.ssid)">' +
          '<div class="wifi-net-left"><span class="wifi-net-lock">' + lock + '</span>' +
          '<span class="wifi-net-name">' + esc(n.ssid) + '</span></div>' +
          '<div class="wifi-net-right"><span class="wifi-net-bars" style="color:' + color + '">' + bars + '</span>' +
          '<span class="wifi-net-db">' + n.rssi + ' · Ch' + n.ch + '</span></div></div>';
      }).join('');
    }
    btn.disabled = false;
    btn.innerHTML = t('searchBtn');
  }).catch(e => {
    console.error('[WIFI] Scan error:', e);
    list.innerHTML = '<div class="wifi-scan-empty" style="color:#FF8A7A">' + t('scanFailed') + '</div>';
    btn.disabled = false;
    btn.innerHTML = t('searchBtn');
  });
}

function selectWifiNet(ssid) {
  document.getElementById('wifiSsid').value = ssid;
  document.getElementById('wifiStaEn').checked = true;
  updateWifiUI();
  document.getElementById('wifiPass').focus();
  document.getElementById('wifiPass').placeholder = tf('pwFor', ssid);
  document.querySelectorAll('.wifi-net').forEach(el => {
    el.classList.toggle('wifi-selected', el.querySelector('.wifi-net-name')?.textContent === ssid);
  });
}

function saveWifiConfig() {
  const en = document.getElementById('wifiStaEn').checked;
  const ssid = document.getElementById('wifiSsid').value.trim();
  const pass = document.getElementById('wifiPass').value;

  if (en && !ssid) {
    showToast(t('enterSsid'), 'error');
    return;
  }

  const statusEl = document.getElementById('wifiStatusBox');
  const saveBtn = document.querySelector('#modalWifi .btn-fuel');

  if (!en) {
    // Deaktivieren - über REST API
    fetch('/api/wifi/connect', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ en: false, ssid: '', pass: '' })
    });
    wifiStaEnabled = false;
    wifiConnected = false;
    showToast(t('staOffToast'), 'info');
    updateWifiBadge();
    statusEl.className = 'wifi-status info';
    statusEl.textContent = t('staOffStatus');
    statusEl.style.display = 'block';
    return;
  }

  // Aktivieren + Verbinden über REST API (NICHT WebSocket!)
  // REST antwortet sofort, WiFi-Verbindung läuft im Hintergrund.
  // Wir pollen danach den Status.
  statusEl.className = 'wifi-status info';
  statusEl.innerHTML = tf('connectingHtml', esc(ssid));
  statusEl.style.display = 'block';
  saveBtn.disabled = true;
  saveBtn.textContent = t('connectingBtn');

  fetch('/api/wifi/connect', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ en: true, ssid: ssid, pass: pass })
  }).then(r => r.json()).then(d => {
    console.log('[WIFI] Connect gestartet:', d);
    showToast(tf('connectingToast', ssid), 'info');
    // Status pollen (WiFi-Kanalwechsel → Phone reconnect nötig)
    startWifiStatusPoll(ssid, saveBtn);
  }).catch(e => {
    console.error('[WIFI] Connect error:', e);
    statusEl.className = 'wifi-status err';
    statusEl.textContent = t('reqFailed');
    saveBtn.disabled = false;
    saveBtn.textContent = t('saveConnect');
    // Auch per WS versuchen als Fallback
    sendCmd('setWifi', JSON.stringify({ en: true, ssid: ssid, pass: pass }));
  });
}

function startWifiStatusPoll(ssid, saveBtn) {
  let attempts = 0;
  const maxAttempts = 15;  // 15 × 2s = 30s max

  if (wifiPollTimer) clearInterval(wifiPollTimer);

  wifiPollTimer = setInterval(() => {
    attempts++;
    fetch('/api/wifi/status').then(r => r.json()).then(d => {
      console.log('[WIFI] Poll #' + attempts + ':', d);

      if (d.conn) {
        // Verbunden!
        clearInterval(wifiPollTimer);
        wifiPollTimer = null;
        wifiStaEnabled = true;
        wifiConnected = true;
        wifiSsid = d.ssid || ssid;
        wifiIp = d.ip || '';
        updateWifiBadge();
        updateWifiStatusDisplay();
        saveBtn.disabled = false;
        saveBtn.textContent = t('saveConnect');
        showToast(tf('wifiConnToast2', wifiIp), 'success');
        speak(t('wifiConnSpeak'));
      } else if (attempts >= maxAttempts) {
        // Timeout
        clearInterval(wifiPollTimer);
        wifiPollTimer = null;
        wifiStaEnabled = d.en;
        wifiConnected = false;
        updateWifiBadge();
        const statusEl = document.getElementById('wifiStatusBox');
        statusEl.className = 'wifi-status err';
        statusEl.textContent = tf('connToFailed', ssid);
        statusEl.style.display = 'block';
        saveBtn.disabled = false;
        saveBtn.textContent = t('saveConnect');
        showToast(t('wifiFailToast2'), 'error');
      }
    }).catch(() => {
      // Netzwerk noch nicht zurück – weiter pollen
      console.log('[WIFI] Poll #' + attempts + ': kein Netz (Kanalwechsel?)');
    });
  }, 2000);
}

// Kleines Zeichen am Knopf "Mehr" und "Heim-WLAN"
function updateWifiBadge() {
  ['wifiBadge', 'wifiBadge2'].forEach(id => {
    const b = $(id);
    b.hidden = !wifiStaEnabled;
    b.textContent = wifiConnected ? '✓' : '!';
    b.className = 'punkt' + (wifiConnected ? ' ok' : '');
  });
}

// ==================== Commands ====================

// ==================== NAS-Update ====================

function renderUpdInfo() {
  const info = document.getElementById('updInfo');
  const btn  = document.getElementById('btnUpdRun');
  if (!info || !btn) return;
  if (window._updAvail) {
    info.innerHTML = tf('updAvailHtml', esc(window._updVer), esc(window._fwVer));
    btn.style.display = '';
  } else {
    info.textContent = window._fwVer ? 'Firmware ' + window._fwVer : '';
    btn.style.display = 'none';
  }
}

function toggleStaUpdOnly() {
  const on = document.getElementById('staUpdOnly').checked;
  sendCmd('staUpdOnly', on ? '1' : '0');
}

function saveUpdUrl() {
  const v = (document.getElementById('updUrl').value || '').trim();
  sendCmd('updUrl', v);
}

function updCheck() {
  showToast(t('updChecking'), 'info');
  sendCmd('updCheck');
  // Ergebnis kommt als Notify; Settings danach neu holen für Button-Status
  setTimeout(() => sendCmd('getSettings'), 6000);
}

// Vor dem Weitergeben: Heim-WLAN, Passwort und eigene Adresse loeschen
function wlanWeg() {
  frage(t('wlanWegF'), () => {
    sendCmd('forgetWifi');
    ['wifiSsid', 'wifiPass', 'updUrl'].forEach(id => { $(id).value = ''; });
    $('wifiStaEn').checked = false;
    setTimeout(() => sendCmd('getSettings'), 1500);
  });
}

function updRun() {
  frage(tf('updConfirm', window._updVer || ''), () => sendCmd('updRun'));
}

function sendCmd(cmd, data) {
  const offen = ws && ws.readyState === WebSocket.OPEN;
  if (offen) ws.send(JSON.stringify({ cmd: cmd, data: data || '' }));
  // STOPP bei stockender Verbindung auf beiden Wegen schicken
  if (!offen || (cmd === 'stop' && Date.now() - _letzte > 1500)) {
    // Fallback über HTTP
    fetch('/api/command', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ cmd: cmd, data: data || '' })
    }).catch(() => showToast(t(cmd === 'stop' ? 'stopWeg' : 'connError'), 'error'));
  }
}

// ==================== Speech Toggle ====================

function toggleSpeech() {
  const toggle = document.getElementById('speechToggle');
  speechEnabled = toggle.checked;
  sendCmd('setSpeech', speechEnabled ? '1' : '0');
  showToast(t(speechEnabled ? 'spkAn' : 'spkAus'), 'info');
}

// ==================== Notizen Übersicht ====================

function showNotesOverview() {
  let html = '';
  if (profiles.length === 0) {
    html = '<p style="text-align:center;opacity:0.6">' + t('noProfiles') + '</p>';
  } else {
    profiles.forEach((p, i) => {
      const hasNote = p.notes && p.notes.trim() !== '';
      html += `<div class="notes-item">
        <div><strong>${esc(p.name)}</strong><button type="button" class="link" onclick="openNoteEditForProfile(${i})">${t('edit')}</button></div>
        <p>${hasNote ? esc(p.notes).replace(/\n/g, '<br>') : '<small>' + t('noNote') + '</small>'}</p>
      </div>`;
    });
  }
  document.getElementById('notesOverviewContent').innerHTML = html;
  openModal('modalNotesOverview');
}

// ==================== Notiz Schnell-Bearbeitung ====================

let noteEditProfileIndex = -1;

function openNoteEditForProfile(idx) {
  if (idx < 0 || idx >= profiles.length) return;
  noteEditProfileIndex = idx;
  const p = profiles[idx];
  document.getElementById('noteEditTitle').textContent = tf('noteFor', p.name || '---');
  document.getElementById('noteEditText').value = p.notes || '';
  closeModal('modalNotesOverview');
  openModal('modalNoteEdit');
  // Fokus auf Textfeld
  setTimeout(() => document.getElementById('noteEditText').focus(), 300);
}

function saveNoteEdit() {
  if (noteEditProfileIndex < 0) return;
  const text = document.getElementById('noteEditText').value.trim();
  profiles[noteEditProfileIndex].notes = text;
  saveProfileToESP(noteEditProfileIndex);
  closeModal('modalNoteEdit');
  updateProfileCard();
  updateNotesBadge();
}

function clearNoteEdit() {
  document.getElementById('noteEditText').value = '';
  saveNoteEdit();
}

function saveProfileToESP(idx) {
  const p = profiles[idx];
  fetch('/api/profile/save', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ index: idx, ...p })
  }).then(r => r.json()).then(d => {
    if (d.ok) { showToast(t('noteSaved'), 'success'); return; }
    showToast(t(d.busy ? 'busyRunning' : 'saveFailed'), d.busy ? 'warn' : 'error');
    loadProfiles();     // nicht gespeichert: Stand der Anlage wieder anzeigen
  }).catch(() => showToast(t('saveFailed'), 'error'));
}

function updateNotesBadge() {
  const count = profiles.filter(p => p.notes && p.notes.trim() !== '').length;
  const badge = document.getElementById('notesBadge');
  if (badge) {
    if (count > 0) {
      badge.textContent = count;
      badge.hidden = false;
    } else {
      badge.hidden = true;
    }
  }
}

// ==================== Profiles ====================

function loadProfiles() {
  return fetch('/api/profiles')
    .then(r => r.json())
    .then(data => {
      profiles = data.profiles || [];
      updateProfileCard();
      updateNotesBadge();
    })
    .catch(() => {});
}

// ==================== Profile Select Modal ====================

function selectProfile(idx) {
  fetch('/api/profile/select', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ index: idx })
  }).then(r => r.json()).then(d => {
    if (d.ok) {
      currentProfileIdx = idx;
      loadProfiles();
      showView('betrieb');
      showToast(tf('profSwitchedTo', profiles[idx]?.name || ''), 'success');
      speak(tf('profActivated', profiles[idx]?.name || ''));
      // Notiz-Warnung nach Profilwechsel
      const prof = profiles[idx];
      if (prof && prof.notes && prof.notes.trim()) {
        setTimeout(() => {
          showToast(t('noteLabel') + ' ' + prof.notes, 'warn');
          speak(tf('noteAttention', prof.notes));
        }, 1500);
      }
    } else if (d.busy) {
      // Firmware lehnt den Profilwechsel waehrend eines Vorgangs ab (409)
      showToast(t('busyRunning'), 'warn');
    }
  });
}

function deleteProfile(idx) {
  if (profiles.length <= 1) {
    showToast(t('needOneProfile'), 'warn');
    return;
  }
  frage(tf('profDelConfirm', profiles[idx]?.name || ''), () => {
    fetch('/api/profile/delete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ index: idx })
    }).then(r => r.json()).then(d => {
      if (d.ok) {
        looksVergessen();     // Nummern der Bilder ruecken auf
        loadProfiles();
        showToast(t('profDeleted'), 'info');
      } else if (d.busy) {
        showToast(t('busyRunning'), 'warn');
      }
    });
  });
}

// ==================== Profile Wizard ====================

// ==================== NFC ====================

function sendNFC(nfcData) {
  console.log('[NFC] Sende an ESP:', nfcData);
  fetch('/api/profile/nfc', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ nfc: nfcData })
  })
  .then(r => r.json())
  .then(d => {
    if (d.ok) {
      loadProfiles();
      showToast(t('nfcActivated'), 'success');
      speak(t('profSwitched'));
    } else if (d.busy) {
      showToast(t('busyRunning'), 'warn');
      speak(t('busyRunning'));
    } else {
      showToast(tf('nfcNotFound', nfcData), 'error');
      speak(t('profNotFound'));
      console.warn('[NFC] Kein Match für:', nfcData);
    }
  })
  .catch(err => {
    console.error('[NFC] Verbindungsfehler:', err);
    showToast(t('nfcConnErr'), 'error');
  });
}

function copyNFC() {
  // Kopiere die vollständige NFC-URL
  const el = document.getElementById('pNFC');
  if (el && el.textContent && el.textContent !== '---') {
    navigator.clipboard.writeText(el.textContent).then(() => {
      showToast(t('nfcCopied'), 'info');
    }).catch(() => {
      // Fallback: Alert
      showToast(el.textContent, 'info');
    });
  }
}

// ── iPhone NFC-Flow: URL-Parameter auslesen ──
// iPhone Kamera scannt NFC-Tag mit URL → Safari öffnet:
// http://192.168.4.1/?nfc=Aermacchi+MB339
// Diese Funktion liest den Parameter und sendet ihn an den ESP
function checkNfcUrl() {
  const params = new URLSearchParams(window.location.search);
  const nfcParam = params.get('nfc');
  if (nfcParam) {
    const nfcData = 'FUEL:' + nfcParam;
    console.log('[NFC] URL-Parameter erkannt:', nfcData);
    // Warten bis Seite geladen und ESP erreichbar
    setTimeout(() => {
      sendNFC(nfcData);
    }, 2000);
    // Parameter aus URL entfernen (sauber)
    window.history.replaceState({}, '', '/');
  }
}

// NDEF Text Record Dekoder (für Android Web NFC API)
function decodeNdefText(data) {
  const bytes = new Uint8Array(data instanceof ArrayBuffer ? data : data.buffer);
  if (bytes.length < 2) return '';
  const langLen = bytes[0] & 0x3F;
  return new TextDecoder().decode(bytes.slice(1 + langLen));
}

// ── Android: Browser NFC API (Chrome) ──
if ('NDEFReader' in window) {
  try {
    const reader = new NDEFReader();
    reader.scan().then(() => {
      reader.onreading = (event) => {
        for (const record of event.message.records) {
          let text = '';
          if (record.recordType === 'text') {
            text = decodeNdefText(record.data);
          } else if (record.recordType === 'url') {
            const decoder = new TextDecoder();
            text = decoder.decode(record.data);
          }
          console.log('[NFC] Gelesen:', text);
          if (text.startsWith('FUEL:')) {
            sendNFC(text);
          } else if (text.startsWith('http') && text.includes('nfc=')) {
            // URL-Record: Parameter extrahieren
            try {
              const url = new URL(text);
              const nfcParam = url.searchParams.get('nfc');
              if (nfcParam) {
                sendNFC('FUEL:' + nfcParam);
              }
            } catch(e) { console.warn('[NFC] URL parse error:', e); }
          }
        }
      };
    });
    console.log('[NFC] Web NFC Scanner aktiv');
  } catch(e) {
    console.log('[NFC] Web NFC nicht verfügbar:', e);
  }
}

// Bei Seitenstart NFC-URL prüfen
checkNfcUrl();

// ==================== System Info ====================

function showSystemInfo() {
  fetch('/api/sysinfo')
    .then(r => r.json())
    .then(d => {
      const uptime = formatUptime(d.uptime || 0);
      document.getElementById('sysInfoContent').innerHTML = `
        <div class="sysinfo-grid">
          <div class="si-item"><div class="si-label">Firmware</div><div class="si-value">${d.fw || '?'}</div></div>
          <div class="si-item"><div class="si-label">${t('siWeb')}</div><div class="si-value" style="${(d.fw && d.fw !== WEB_VERSION) ? 'color:#FF8A7A' : ''}">${WEB_VERSION}${(d.fw && d.fw !== WEB_VERSION) ? t('siMismatch') : ''}</div></div>
          <div class="si-item"><div class="si-label">Chip</div><div class="si-value">${d.chip || '?'}</div></div>
          <div class="si-item"><div class="si-label">${t('siHeap')}</div><div class="si-value">${formatBytes(d.heap)}</div></div>
          <div class="si-item"><div class="si-label">Flash</div><div class="si-value">${formatBytes(d.flash)}</div></div>
          <div class="si-item"><div class="si-label">${t('siFs')}</div><div class="si-value">${formatBytes(d.fs_used)} / ${formatBytes(d.fs_total)}</div></div>
          <div class="si-item"><div class="si-label">${t('siUptime')}</div><div class="si-value">${uptime}</div></div>
          <div class="si-item"><div class="si-label">${t('siClients')}</div><div class="si-value">${d.wifi_clients || 0}</div></div>
          <div class="si-item"><div class="si-label">IP</div><div class="si-value">${d.ip || '?'}</div></div>
        </div>
      `;
    })
    .catch(e => {
      console.error('[SysInfo]', e);
      document.getElementById('sysInfoContent').textContent = t('loadError');
    });
  openModal('modalSysInfo');
}

// ==================== Import / Export ====================

function showImportExport() {
  openModal('modalImportExport');
}

function exportProfiles() {
  fetch('/api/profiles')
    .then(r => r.json())
    .then(data => {
      const json = JSON.stringify(data, null, 2);
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'ai-fuel-nfc-profiles.json';
      a.click();
      URL.revokeObjectURL(url);
      showToast(t('profExported'), 'success');
    });
}

function importProfiles() {
  const input = document.getElementById('importFile');
  if (!input.files.length) {
    showToast(t('selectFile'), 'warn');
    return;
  }

  const reader = new FileReader();
  reader.onload = (e) => {
    fetch('/api/profiles/import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: e.target.result
    }).then(r => {
      if (r.ok) {
        looksVergessen();   // Bilder wurden auf der Anlage neu zugeordnet
        loadProfiles();
        closeModal('modalImportExport');
        showToast(t('profImported'), 'success');
        speak(t('profImportedSpeak'));
      } else if (r.status === 409) {
        showToast(t('busyRunning'), 'warn');
      } else {
        showToast(t('importFailed'), 'error');
      }
    });
  };
  reader.readAsText(input.files[0]);
}

// ==================== Restart ====================

function showSpeedPopup() {
  // Aktuelle Geschwindigkeit aus Live-Daten lesen
  const pumpText = document.getElementById('lvPump').textContent;
  const match = pumpText.match(/(\d+)/);
  if (match) {
    document.getElementById('speedSlider').value = match[1];
    document.getElementById('speedValue').textContent = match[1];
  }
  openModal('modalSpeed');
}

function applySpeed() {
  const spd = document.getElementById('speedSlider').value;
  sendCmd('speed', spd);
  closeModal('modalSpeed');
  showToast(tf('spdSet', spd), 'info');
}

function showEmgResume() {
  openModal('modalEmgResume');
}

function confirmRestart() {
  frage(t('restartConfirm'), () => {
    fetch('/api/restart', { method: 'POST' });
    showToast(t('restartingToast'), 'info');
    speak(t('restart'));
  });
}

// ==================== Modal Helpers ====================

function openModal(id) {
  document.getElementById(id).classList.add('active');
  renderBetrieb();     // STOPP-Leiste ueber dem Fenster
}

function closeModal(id) {
  const el = document.getElementById(id);
  if (el) el.classList.remove('active');
  renderBetrieb();
}

// Close modal on backdrop click
document.addEventListener('click', (e) => {
  if (e.target.classList.contains('modal') && !e.target.classList.contains('fest')) {
    closeModal(e.target.id);
  }
});

// Delegated handler für modal-close Buttons (höchste Priorität)
document.addEventListener('click', (e) => {
  // Prüfe ob Klick auf .modal-close oder ein Kind davon
  const btn = e.target.closest('.modal-close');
  if (btn) {
    const modal = btn.closest('.modal');
    if (modal) {
      closeModal(modal.id);
      console.log('[UI] Modal geschlossen:', modal.id);
    }
    e.preventDefault();
    e.stopPropagation();
    return;
  }
}, true);  // Capture-Phase für höhere Priorität

// ESC-Taste schließt offenes Modal (PC-Bedienung)
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    const active = document.querySelector('.modal.active:not(.fest)');
    if (active) {
      closeModal(active.id);
      console.log('[UI] Modal per ESC geschlossen:', active.id);
    }
  }
});

// ==================== Kalibrierung ====================

function showCalibration() {
  // Angezeigte Menge: beste verfügbare Quelle verwenden
  const dispEl = document.getElementById('calDisplayed');
  const lastCompleted = window._lastCompletedFuel || 0;
  const liveMl = window._lastTotalMl || 0;
  const bestValue = lastCompleted > 0 ? lastCompleted : liveMl;
  if (dispEl) {
    dispEl.value = bestValue > 0 ? Math.round(bestValue) : '';
    dispEl.placeholder = bestValue > 0 ? Math.round(bestValue) : t('fuelFirst');
  }
  // Ergebnis-Anzeige zurücksetzen
  document.getElementById('calResult').style.display = 'none';
  // Gespeicherte Werte laden
  const cal = window._flowCalFactor || 2.0;
  const calDef = window._flowCalFactorDefuel || cal;
  document.getElementById('calFactor').value = cal.toFixed(2);
  document.getElementById('calFactorInfo').textContent = cal.toFixed(2);
  // Enttanken-Faktor
  const defEl = document.getElementById('calFactorDefuel');
  if (defEl) defEl.value = calDef.toFixed(2);
  const defInfoEl = document.getElementById('calFactorDefInfo');
  if (defInfoEl) defInfoEl.textContent = calDef.toFixed(2);

  document.getElementById('calPresScale').value = (window._presScale || 0).toFixed(2);
  document.getElementById('calPresOff').value = (window._presOff || 0).toFixed(2);
  // Tatsächliche Menge leeren für neue Eingabe
  document.getElementById('calActual').value = '';

  openModal('modalCalibrate');
}

function applyFlowCal() {
  const displayed = parseFloat(document.getElementById('calDisplayed').value);
  const actual = parseFloat(document.getElementById('calActual').value);
  const resultDiv = document.getElementById('calResult');

  if (!displayed || displayed <= 0) {
    showToast(t('enterShown'), 'warn');
    return;
  }
  if (!actual || actual <= 0) {
    showToast(t('enterActual'), 'warn');
    return;
  }

  // Neuen Faktor berechnen und anzeigen (OHNE Modal zu schließen!)
  const oldFactor = window._flowCalFactor || 2.0;
  const raw = displayed / oldFactor;
  const newFactor = actual / raw;

  if (newFactor < 0.1 || newFactor > 10) {
    resultDiv.style.display = 'block';
    resultDiv.style.background = '#4A1512';
    resultDiv.innerHTML = tf('factorOutHtml', newFactor.toFixed(2));
    return;
  }

  // An ESP senden (mit beiden Werten!)
  sendCmd('calibrate', JSON.stringify({actual_ml: actual, displayed_ml: displayed}));

  // Lokale Anzeige aktualisieren
  window._flowCalFactor = newFactor;
  document.getElementById('calFactor').value = newFactor.toFixed(2);
  document.getElementById('calFactorInfo').textContent = newFactor.toFixed(2);

  // Ergebnis im Modal anzeigen (NICHT schließen!)
  resultDiv.style.display = 'block';
  resultDiv.style.background = '#1E3F1E';
  resultDiv.innerHTML = tf('calDoneHtml', oldFactor.toFixed(2), newFactor.toFixed(2));
}

function setFlowCalDirect() {
  const factor = parseFloat(document.getElementById('calFactor').value);
  if (!factor || factor < 0.1 || factor > 10) {
    showToast(t('factorRange'), 'warn');
    return;
  }
  sendCmd('setFlowCal', factor.toString());
  window._flowCalFactor = factor;
  document.getElementById('calFactorInfo').textContent = factor.toFixed(2);
  showToast(tf('fuelFactorSaved', factor.toFixed(2)), 'success');
}

function setFlowCalDefDirect() {
  const el = document.getElementById('calFactorDefuel');
  if (!el) return;
  const factor = parseFloat(el.value);
  if (!factor || factor < 0.1 || factor > 10) {
    showToast(t('factorRange'), 'warn');
    return;
  }
  sendCmd('setFlowCalDef', factor.toString());
  window._flowCalFactorDefuel = factor;
  const infoEl = document.getElementById('calFactorDefInfo');
  if (infoEl) infoEl.textContent = factor.toFixed(2);
  showToast(tf('defuelFactorSaved', factor.toFixed(2)), 'success');
}

function setPressCal() {
  const scale = numF('calPresScale', 0);
  const offset = numF('calPresOff', 0);
  // Gleiche Grenzen wie in der Firmware: ein zu grosser Offset liesse jeden
  // Druck auf 0 mbar fallen (Berstschutz blind). Scale 0 = Auto.
  if (!(offset >= 0 && offset <= 1) || !(scale === 0 || (scale >= 50 && scale <= 10000))) {
    showToast(t('presCalBad'), 'error');
    return;
  }
  sendCmd('setPressCal', JSON.stringify({scale: scale, offset: offset}));
  window._presScale = scale;
  window._presOff = offset;
  showToast(t('presSensorSaved'), 'success');
}

// ==================== Utility ====================

function formatBytes(bytes) {
  if (!bytes) return '0 B';
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
  return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
}

function formatUptime(seconds) {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  return `${h}h ${m}m ${s}s`;
}

// ==================== Druckverlauf-Diagramm ====================
let _presLogData = [null, null];  // [aktuell, vorherige]
let _presLogActiveRun = 0;

async function loadPresLog() {
  for (let run = 0; run < 2; run++) {
    try {
      const res = await fetch('/api/preslog?run=' + run);
      _presLogData[run] = await res.json();
    } catch (e) {
      _presLogData[run] = null;
    }
  }
  showPresLog(_presLogActiveRun);
}

function showPresLog(run) {
  _presLogActiveRun = run;
  $('chartRun0').classList.toggle('an', run === 0);
  $('chartRun1').classList.toggle('an', run === 1);
  drawPresChart(_presLogData[run]);
}

function drawPresChart(data) {
  const cv = document.getElementById('presChart');
  if (!cv) return;
  const ctx = cv.getContext('2d');
  const W = cv.width, H = cv.height;
  ctx.clearRect(0, 0, W, H);

  if (!data || !data.used || data.count < 2) {
    ctx.fillStyle = '#2A1B0C';
    ctx.font = '22px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(t('chartNoData'), W / 2, H / 2);
    return;
  }

  const pad = { l: 56, r: 62, t: 20, b: 36 };
  const plotW = W - pad.l - pad.r;
  const plotH = H - pad.t - pad.b;

  const tMax = Math.max(...data.t, 1);
  // Druck/Baseline Skala (links)
  let pMax = Math.max(...data.p, ...data.b, 10);
  pMax = Math.ceil(pMax / 50) * 50;
  // Flow Skala (rechts)
  let fMax = Math.max(...data.f, 10);
  fMax = Math.ceil(fMax / 50) * 50;

  const xOf = t => pad.l + (t / tMax) * plotW;
  const yOfP = v => pad.t + plotH - (v / pMax) * plotH;
  const yOfF = v => pad.t + plotH - (v / fMax) * plotH;

  // Gitter + Achsenbeschriftung
  ctx.strokeStyle = 'rgba(90,60,20,.22)';
  ctx.fillStyle = '#2A1B0C';
  ctx.font = '20px sans-serif';
  ctx.lineWidth = 1;
  for (let i = 0; i <= 4; i++) {
    const y = pad.t + (plotH / 4) * i;
    ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(W - pad.r, y); ctx.stroke();
    ctx.textAlign = 'right';
    ctx.fillStyle = '#B01E1E';
    ctx.fillText(Math.round(pMax - (pMax / 4) * i), pad.l - 6, y + 7);
    ctx.fillStyle = '#1B6FB5';
    ctx.textAlign = 'left';
    ctx.fillText(Math.round(fMax - (fMax / 4) * i), W - pad.r + 6, y + 7);
  }
  // X-Achse Zeit
  ctx.fillStyle = '#2A1B0C';
  ctx.textAlign = 'center';
  for (let i = 0; i <= 4; i++) {
    const t = (tMax / 4) * i;
    ctx.fillText(Math.round(t) + 's', xOf(t), H - 8);
  }

  const drawLine = (arr, yFn, color, strich) => {
    ctx.setLineDash(strich || []);
    ctx.strokeStyle = color;
    ctx.lineWidth = 4;
    ctx.beginPath();
    for (let i = 0; i < data.count; i++) {
      const x = xOf(data.t[i]), y = yFn(arr[i]);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.setLineDash([]);
  };

  drawLine(data.b, yOfP, '#6B5A3A', [3, 7]);   // Baseline
  drawLine(data.p, yOfP, '#B01E1E');   // Druck
  drawLine(data.f, yOfF, '#1B6FB5', [12, 8]);   // Flow

  // Event-Marker (Luft absaugen = 1)
  for (let i = 0; i < data.count; i++) {
    if (data.ev[i] === 1) {
      const x = xOf(data.t[i]);
      ctx.strokeStyle = '#C77700';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 3]);
      ctx.beginPath(); ctx.moveTo(x, pad.t); ctx.lineTo(x, pad.t + plotH); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#C77700';
      ctx.beginPath(); ctx.arc(x, pad.t + 8, 9, 0, 7); ctx.fill();
    }
  }
}

// ==================== Oberflaeche ab 3.1.0 ====================
// Eine Seite mit Schaubild (Kanister, Anlage, Modell, Rundinstrument) und
// darunter das Bedienfeld. Reine Anzeige: Ablauf, Druckwerte und Zeiten
// kommen weiterhin allein aus der Firmware.

const $ = id => document.getElementById(id);
const setT = (id, v) => { const e = $(id); if (e && e.textContent !== v) e.textContent = v; };
const setA = (id, a, v) => { const e = $(id); if (e && e.getAttribute(a) !== String(v)) e.setAttribute(a, v); };
// .hidden gibt es bei SVG-Teilen nicht, daher das Attribut selbst
const show = (id, on) => { const e = $(id); if (e) e.toggleAttribute('hidden', !on); };
const HART_STOPP = 70;   // hoechster Wert, den die Firmware beim Beutel zulaesst

let _last = null;        // letzter Status der Anlage
let _view = 'betrieb';
let _check = '';         // Startkontrolle offen: fuel | defuel | suckback
let _run = null;         // laufender Vorgang (nur Anzeige)
let _end = null;         // zuletzt beendeter Vorgang, bis "Zum Start"
let _emgWait = false;    // Notaus geloest, Anlage wartet auf Entscheidung

const VIEWS = { betrieb: 'viewBetrieb', set: 'viewSet', list: 'viewList', einst: 'viewEinst',
                diag: 'viewDiag', neu: 'viewNew', teach: 'viewTeach' };

function showView(name) {
  _view = name;
  Object.entries(VIEWS).forEach(([k, id]) => show(id, k === name));
  show('plant', name === 'betrieb' || name === 'set');
  $('plant').classList.toggle('klein', name === 'set');
  document.querySelectorAll('.scroll').forEach(e => { e.scrollTop = 0; });
  if (name === 'diag') loadPresLog();
  drawScene();
  renderBetrieb();
}

function aktiv(d) {
  return !!d && ((d.state >= 3 && d.state <= 7) || d.state === 10 || !!d.suckPend);
}

// Vorgang verfolgen. Die Firmware meldet keine Phase; sie ergibt sich aus
// Zustand und Pumpenrichtung. Wird die Seite mitten im Vorgang geoeffnet,
// fehlt der Anfang - dann werden keine Stationen gezeigt.
function trackRun(d, vorher) {
  const an = aktiv(d);
  if (d.state === 8 || _emgWait) introEnde();
  if (an && !_run) {
    introEnde();
    _run = { art: ({ 4: 'leer', 5: 'schl', 7: 'hand' })[d.state] || 'tank', ganz: !!vorher && !aktiv(vorher),
             soft: d.tankType === 0, luft: 0, dir: 0, ml: 0, ok: false, err: '' };
    _end = null; _check = '';
    if (_view !== 'betrieb' && _view !== 'teach') showView('betrieb');
  }
  if (!_run) return;
  if (an) {
    if (d.state === 3 || d.state === 6) {
      if (d.pumpDir === 2 && _run.dir !== 2) _run.luft++;
      if (d.pumpDir) _run.dir = d.pumpDir;
    }
    if (d.state === 4) { _run.art = 'leer'; _run.ml = d.totalDef || 0; }
    else if (d.state === 3) _run.ml = Math.max(_run.ml, d.total || 0);
    if (_emgWait) { _emgWait = false; closeModal('modalEmgResume'); }
    return;
  }
  if (d.state === 8 || (d.state === 2 && _emgWait)) return;   // Notaus: Vorgang ruht
  if (_emgWait) { _emgWait = false; closeModal('modalEmgResume'); }
  closeModal('modalOvercurrent');
  _end = _run.art === 'hand' ? null : _run;
  if (_end) _end.t = Date.now();
  _run = null;
}

// Station 0-6 beim Beutel, -1 = unbekannt
function station(d) {
  const r = _run;
  if (!r || !r.soft || r.art !== 'tank' || !r.ganz) return -1;
  if (d.state === 10) return 0;
  if (d.state !== 3) return 6;
  const p = profiles[currentProfileIdx] || {}, luftAn = p.airExtEn !== false;
  if (r.dir === 2) return !luftAn || r.luft > 2 ? 6 : (r.luft === 2 ? 4 : 2);
  return r.luft === 0 ? 1 : (r.luft === 1 ? 3 : 5);
}

function ablaufText(d) {
  if (d.suckPend) return [t('s0'), d.suckWait > 0 ? tf('suckIn', d.suckWait.toFixed(0)) : ''];
  if (d.state === 7) return [t('m1'), t('m1s')];
  if (d.state === 5) return [t('s1'), t('s1s')];
  if (d.state === 4 || d.state === 6) return [t('d1'), t('d1s')];
  if (d.tankType !== 0) {
    const p = profiles[currentProfileIdx] || {};
    return (p.slowPct > 0 && d.fillPct >= p.slowPct) ? [t('h2'), t('h2s')] : [t('h1'), t('r1s')];
  }
  const s = station(d);
  if (s >= 0) return [t('r' + s), t('r' + s + 's')];
  if (d.state === 10) return [t('r0'), t('r0s')];
  if (d.pumpDir === 2) return [t('r2'), t('r2s')];
  return d.pumpDir === 1 ? [t('r1'), t('r1s')] : [t('z1'), ''];
}

// Bedienfeld unter dem Schaubild: genau eines ist sichtbar
function renderBetrieb() {
  const d = _last || {};
  const emg = d.state === 8, run = !!_run && !emg;
  const pan = emg ? 'pEmg' : run ? 'pRun' : _check ? 'pCheck' : _end ? 'pEnd' : 'pHome';
  ['pHome', 'pCheck', 'pRun', 'pEnd', 'pEmg'].forEach(id => show(id, id === pan));
  show('s_marks', pan === 'pCheck' && _view === 'betrieb');
  // STOPP bleibt auf JEDER Seite und ueber jedem Fenster erreichbar
  const imBild = _view === 'betrieb' && run && !document.querySelector('.modal.active');
  show('stopBar', !emg && ((run && !imBild) || (!connected && !imBild && _everConn)));

  if (run) {
    const [a, b] = ablaufText(d), st = station(d);
    setT('runT', a); setT('runS', b);
    show('runStops', st >= 0);
    if (st >= 0) document.querySelectorAll('#runStops i').forEach((e, i) => {
      e.className = i < st ? 'war' : i === st ? 'ist' + (d.pumpDir === 2 ? ' rueck' : '') : '';
    });
    const ml = Math.max(0, Math.round(d.state === 4 ? (d.totalDef || 0) : (d.total || 0)));
    const z = String(ml).padStart(4, '0');
    if ($('odo').dataset.v !== z) {
      $('odo').dataset.v = z;
      $('odo').innerHTML = z.split('').map(c => '<b>' + c + '</b>').join('');
      $('odo').setAttribute('aria-label', ml + ' ml');
    }
    setT('odoS', d.state === 3 && d.tankType !== 0 && d.fillMax > 0 ? tf('vonMl', Math.round(d.fillMax)) : t('milliL'));
    setT('runSpd', String(d.pumpSpd || 0));
    $('spdMinus').disabled = $('spdPlus').disabled = $('runSpd').disabled = !d.pumpRun;
  }
  if (pan === 'pEnd') {
    const e = _end, art = e.err ? 'err' : e.ok ? 'ok' : 'aus';
    $('endIcon').className = 'eicon ' + art;
    setT('endIcon', art === 'ok' ? '✓' : '!');
    setT('endT', t(art === 'ok' ? 'eOk' : art === 'err' ? 'eErr' : 'eAus'));
    setT('endS', e.err || d.stopReason || '');
    setT('endMl', tf('ePump', Math.round(e.ml)));
    show('endMl', e.art !== 'schl');
    const li = art === 'ok' ? ['eA1', 'eA2'] : (art === 'err' && e.soft) ? ['eF1', 'eF2'] : [];
    const h = li.map(k => '<li>' + t(k) + '</li>').join('');
    if ($('endL').innerHTML !== h) $('endL').innerHTML = h;
    show('endDrain', art !== 'ok' && e.art === 'tank');
  }
}

function speedStep(n) {
  const v = Math.max(30, Math.min(255, ((_last && _last.pumpSpd) || 0) + n));
  setT('runSpd', String(v));
  sendCmd('speed', String(v));
}

function endeZu() { _end = null; renderBetrieb(); drawScene(); }

// ── Kontrolle vor dem Start ──
function startFuelAction() { confirmStart('fuel'); }

function confirmStart(cmd) {
  if (_run) return;
  _check = cmd; _end = null;
  if (_view !== 'betrieb') showView('betrieb');
  renderCheck(); renderBetrieb(); drawScene();
}

function renderCheck() {
  if (!_check) return;
  const p = profiles[currentProfileIdx] || {}, soft = p.tankType === 0;
  const li = _check === 'fuel'
    ? [t('chkKan'), t(!soft && p.stopReturn ? 'chkUeb' : 'chkSchl'), soft ? t('chkB') : tf('chkF', fmtNum(p.fillMl || 0, 0))]
    : [t('chkPlatz'), t(_check === 'suckback' ? 'confirmQ' : 'chkSchl')];
  $('chkL').innerHTML = li.map(x => '<li>' + esc(x) + '</li>').join('');
  setT('confirmTitle', t('chkT'));
  setT('confirmYes', t(_check === 'fuel' ? 'jaTank' : _check === 'defuel' ? 'jaLeer' : 'jaStart'));
  const note = (p.notes || '').trim();
  setT('confirmNoteText', note);
  show('confirmNoteWarn', !!note);
}

function confirmYes() {
  const c = _check;
  _check = '';
  if (c) sendCmd(c);
  renderBetrieb();
}

function confirmNo() { _check = ''; renderBetrieb(); drawScene(); }

// Eigene Rueckfrage statt confirm(): der Browser-Dialog haelt die ganze Seite
// an - auch den STOPP-Knopf, falls gerade gepumpt wird.
let _askFn = null;
function frage(text, fn) {
  _askFn = fn;
  setT('askText', text);
  openModal('modalAsk');
}
function frageJa() { const f = _askFn; _askFn = null; closeModal('modalAsk'); if (f) f(); }

// ==================== Schaubild ====================

const XY = (k, r) => { const a = (130 + k * 280) * Math.PI / 180; return [322 + r * Math.cos(a), 247 + r * Math.sin(a)]; };
const bogen = (a, b) => {
  if (b <= a) return '';
  const p = XY(a, 45), q = XY(b, 45);
  return `M${p[0].toFixed(1)} ${p[1].toFixed(1)} A45 45 0 ${(b - a) * 280 > 180 ? 1 : 0} 1 ${q[0].toFixed(1)} ${q[1].toFixed(1)}`;
};
let _skala = '';

function skala(soft, voll, stopp) {
  const key = soft + '|' + voll + '|' + stopp;
  if (key === _skala) return;
  _skala = key;
  const n = soft ? 14 : 20;
  let tk = '';
  for (let i = 0; i <= n; i++) {
    const a = XY(i / n, 41), b = XY(i / n, i % (soft ? 4 : 5) ? 37 : 34);
    tk += `M${a[0].toFixed(1)} ${a[1].toFixed(1)} L${b[0].toFixed(1)} ${b[1].toFixed(1)}`;
  }
  setA('g_ticks', 'd', tk);
  const max = soft ? HART_STOPP : 100, z = soft ? [0, 20, 40, 60] : [0, 25, 50, 75];
  $('g_nums').innerHTML = z.map(v => { const p = XY(v / max, 27); return `<text x="${p[0].toFixed(1)}" y="${(p[1] + 4).toFixed(1)}" font-size="11">${v}</text>`; }).join('');
  setA('g_gruen', 'd', soft ? bogen(0, Math.min(1, voll / max)) : bogen(0, 1));
  setA('g_gruen', 'stroke', soft ? '#3C8A3A' : '#2F7DCB');
  setA('g_gelb', 'd', soft ? bogen(Math.min(1, voll / max), stopp / max) : '');
  setA('g_rot', 'd', soft ? bogen(Math.min(stopp / max, .96), 1) : '');
}

// Welches Profil zeigt das Schaubild? In den Einstellungen das bearbeitete.
function bildIdx() { return _view === 'set' && wizEditIndex >= 0 ? wizEditIndex : currentProfileIdx; }

function drawScene() {
  const d = _last || {}, inSet = _view === 'set', idx = bildIdx();
  if (_view !== 'betrieb' && !inSet) return;
  const p = profiles[idx] || {};
  const soft = inSet ? wv('wizTankType') === 0 : p.tankType === 0;
  const voll = inSet ? wv('wizMaxPLine') : (p.maxPLine || 40);
  const stopp = Math.max(30, Math.min(HART_STOPP, (inSet ? wv('wizBurstP') : p.burstP) || HART_STOPP));
  const lk = inSet ? _look : lookOf(idx);
  const dir = d.pumpRun ? (d.pumpDir || 0) : 0, emg = d.state === 8, an = !!_run && !inSet;

  // Kopfzeile
  setT('mName', (inSet ? $('wizName').value : p.name) || '---');
  setT('mInfo', [getTankKurz(soft), soft ? tf('vollBei', fmtNum(voll, 0)) : fmtNum((inSet ? wv('wizFill') : p.fillMl) || 0, 0) + ' ml',
                 getMediumType(inSet ? wv('wizMedium') : p.mediumType)].join(', '));
  const foto = lk && lk.foto;
  if (foto && $('profImg').getAttribute('src') !== foto) $('profImg').src = foto;
  show('profImg', !!foto);

  // Modell
  setA('s_model', 'color', lk.a); setA('s_model', 'fill', lk.b);
  setA('s_modelU', 'href', '#m_' + lk.kind);
  const rp = REG_POS[lk.kind];
  setA('s_reg', 'x', rp[0]); setA('s_reg', 'y', rp[1]); setT('s_reg', lk.reg || '');

  // Schlauch und Pumpe
  const col = dir === 1 ? '#4FB0FF' : dir === 2 ? '#FF9A2E' : '#2A3547';
  setA('s_flow', 'stroke', col); setA('s_glow', 'stroke', col);
  setA('s_flow', 'class', dir === 1 ? 'fl hin' : dir === 2 ? 'fl her' : 'fl');
  setA('s_glow', 'opacity', dir ? .22 : 0);
  const ret = !soft && (inSet ? $('wizStopReturn').checked : !!p.stopReturn), retAn = ret && an && d.rateR > 0;
  show('s_ret', ret);
  setA('s_retF', 'stroke', retAn ? '#FF9A2E' : '#2A3547'); setA('s_retF', 'class', retAn ? 'fl hin' : 'fl');
  setA('s_pump', 'stroke', emg ? '#E24B4A' : dir ? col : '#6C7C94');
  setA('s_pumpI', 'd', dir === 1 ? 'M163 267 L177 276 L163 285Z' : dir === 2 ? 'M173 267 L159 276 L173 285Z' : 'M161 268 H166 V284 H161Z M170 268 H175 V284 H170Z');
  setT('s_pumpT', t(emg ? 'pNot' : dir === 1 ? 'pVor' : dir === 2 ? 'pRueck' : 'pAus'));

  // Tank: der Fuellstand im Beutel wird nicht gemessen. Die Form zeigt den Druck.
  const rise = Math.max(0, d.presRise || 0), pct = Math.max(0, Math.min(100, d.fillPct || 0));
  const fertig = !!_end && _end.ok && _end.art === 'tank' && !inSet;
  show('s_bag', soft); show('s_hart', !soft);
  if (soft) {
    const k = fertig ? 1 : an && !d.suckPend ? Math.min(1, rise / (voll || 40)) : 0, rx = 48, ry = 5 + 15 * k, y = 134;
    setA('s_bagP', 'd', `M${243 - rx} ${y} C${243 - rx} ${y - ry * 1.3} ${243 + rx} ${y - ry * 1.3} ${243 + rx} ${y} C${243 + rx} ${y + ry * 1.3} ${243 - rx} ${y + ry * 1.3} ${243 - rx} ${y}Z`);
    setA('s_bagH', 'd', `M${243 - rx * .6} ${y - ry * .42} C${243 - rx * .3} ${y - ry * .7} 243 ${y - ry * .72} ${243 + rx * .2} ${y - ry * .7}`);
  } else {
    const h = (fertig ? 1 : an && d.state === 3 ? pct / 100 : 0) * 42;
    setA('s_hartF', 'y', (155 - h).toFixed(1)); setA('s_hartF', 'height', h.toFixed(1));
  }
  show('s_luft', soft && an && d.state === 3 && dir === 2);

  // Rundinstrument
  skala(soft, voll, stopp);
  const wert = soft ? (an || emg ? rise : 0) : (an || fertig ? pct : 0);
  const gk = Math.min(1, soft ? wert / HART_STOPP : wert / 100);
  setA('g_nadel', 'transform', `rotate(${(130 + gk * 280).toFixed(1)} 322 247)`);
  setT('g_wert', (soft && wert >= .5 ? '+' : '') + Math.round(wert));
  setT('g_einh', soft ? 'mbar' : t('prozent'));
  let w = t(soft ? 'gDruck' : 'gFuell'), wc = '#2A1B0C';
  if (soft && an && dir === 1 && (d.presRaw || 0) > 5) {
    if (rise >= stopp) { w = t('gHoch'); wc = '#B01E1E'; }
    else if (rise >= voll * .8) { w = t('gPrall'); wc = '#8A5200'; }
    else { w = t('gGut'); wc = '#1E6B2A'; }
  }
  setT('g_wort', w); setA('g_wort', 'fill', wc);

  // Einstellungen: Ring um den Teil, um den es geht
  show('s_ring', inSet);
  if (inSet) { const r = RING[_tab]; setA('s_ring', 'cx', r[0]); setA('s_ring', 'cy', r[1]); setA('s_ring', 'r', r[2]); }
}

function getTankKurz(soft) { return t(soft ? 'beutel' : 'festT'); }

// ==================== Bild vom Modell ====================
// Gezeichnetes Modell (Typ, Farben, Kennzeichen) und eigenes Foto liegen
// zusammen in EINER Datei /img/p<Nr>.jpg: das JPEG ist das Foto bzw. die
// Zeichnung, Typ und Farben stehen als Kommentar im JPEG. So wandert beides
// beim Loeschen und Importieren gemeinsam mit, ohne neue Felder im Profil.

const KINDS = ['jet', 'heli', 'segler', 'tief', 'mittel', 'hoch', 'doppel'];
const REG_POS = { jet: [98, 151], heli: [110, 167], segler: [330, 134], tief: [340, 139], mittel: [340, 139], hoch: [340, 139], doppel: [340, 139] };
const FARBEN = ['#FFFFFF', '#C9302A', '#F2BC2F', '#2F6FB5', '#1E7A4C', '#8C98A4', '#1F2A33'];
const LOOK0 = { jet: [0, 1], heli: [1, 0], segler: [0, 1], tief: [2, 6], mittel: [0, 1], hoch: [0, 4], doppel: [1, 0] };
const neuLook = kind => ({ kind: kind, a: FARBEN[LOOK0[kind][0]], b: FARBEN[LOOK0[kind][1]], reg: '', foto: '', dirty: false });

let _looks = {};               // Nr -> Aussehen (aus dem JPEG gelesen)
let _look = neuLook('jet');    // im Formular bearbeitetes Aussehen
let _fotoRoh = null;           // gewaehltes Foto, unveraendert (fuer "Wie gezeichnet")

function lookOf(idx) { return _looks[idx] || neuLook('jet'); }

function comLesen(b) {
  // JPEG-Abschnitte bis zu den Bilddaten durchgehen
  for (let i = 2; i + 4 < b.length && b[i] === 0xFF && b[i + 1] !== 0xDA;) {
    const n = b[i + 2] * 256 + b[i + 3];
    if (b[i + 1] === 0xFE) {
      const s = String.fromCharCode(...b.subarray(i + 4, i + 2 + n)).split('|');
      const f = c => /^#[0-9A-Fa-f]{6}$/.test(c) ? c : '#FFFFFF';
      if (s[0] === 'AF1' && KINDS.includes(s[1])) {
        let reg = ''; try { reg = decodeURIComponent(s[4] || '').slice(0, 7); } catch (e) {}
        return { kind: s[1], a: f(s[2]), b: f(s[3]), reg: reg, istFoto: s[5] === 'F' };
      }
    }
    i += 2 + n;
  }
  return null;
}

function comSchreiben(b, lk) {
  const teile = [b.subarray(0, 2)];
  let i = 2;
  while (i + 4 < b.length && b[i] === 0xFF && b[i + 1] !== 0xDA) {   // alte Kommentare weglassen
    const n = 2 + b[i + 2] * 256 + b[i + 3];
    if (b[i + 1] !== 0xFE) teile.push(b.subarray(i, i + n));
    i += n;
  }
  const s = ['AF1', lk.kind, lk.a, lk.b, encodeURIComponent(lk.reg || ''), lk.foto ? 'F' : 'Z'].join('|');
  const c = new Uint8Array(4 + s.length);
  c.set([0xFF, 0xFE, (s.length + 2) >> 8, (s.length + 2) & 255]);
  for (let k = 0; k < s.length; k++) c[4 + k] = s.charCodeAt(k);
  // hinter den ersten Abschnitt (JFIF-Kopf), damit jeder Betrachter es liest
  teile.splice(Math.min(2, teile.length), 0, c);
  teile.push(b.subarray(i));
  return new Blob(teile, { type: 'image/jpeg' });
}

// Bilder nacheinander holen. Fehlt eines, liefert die Anlage die Startseite
// aus - am Inhaltstyp erkennbar, dann wird nicht weiter geladen.
let _ladeKette = Promise.resolve();
function loadLook(idx) {
  if (_looks[idx]) return Promise.resolve();
  _ladeKette = _ladeKette.then(async () => {
    if (_looks[idx] || idx >= profiles.length) return;
    const stand = _looks;
    const ab = new AbortController();
    try {
      const r = await fetch('/img/p' + idx + '.jpg?t=' + Date.now(), { signal: ab.signal });
      if (!r.ok || !(r.headers.get('content-type') || '').includes('image')) { ab.abort(); throw 0; }
      const b = new Uint8Array(await r.arrayBuffer());
      if (b[0] !== 0xFF || b[1] !== 0xD8) throw 0;
      const m = comLesen(b), lk = Object.assign(neuLook('jet'), m || {});
      if (!m || m.istFoto) lk.foto = URL.createObjectURL(new Blob([b], { type: 'image/jpeg' }));
      stand[idx] = lk;
    } catch (e) { stand[idx] = neuLook('jet'); }
    if (stand === _looks) lookNeu(idx);
  });
  return _ladeKette;
}

function lookNeu(idx) {
  if (idx === bildIdx()) drawScene();
  const el = document.querySelector(`#profileList [data-bild="${idx}"]`);
  if (el) el.innerHTML = bildHtml(lookOf(idx));
}

function looksVergessen() {
  Object.values(_looks).forEach(l => { if (l.foto) URL.revokeObjectURL(l.foto); });
  _looks = {};
}

function zeichnung(lk) {
  const rp = REG_POS[lk.kind];
  return `<svg viewBox="8 0 388 200" aria-hidden="true"><g color="${lk.a}" fill="${lk.b}"><use href="#m_${lk.kind}"/></g><text x="${rp[0]}" y="${rp[1]}" class="reg">${esc(lk.reg)}</text></svg>`;
}
function bildHtml(lk) { return lk.foto ? `<img src="${lk.foto}" alt="">` : zeichnung(lk); }

const alsBild = src => new Promise((ok, nein) => { const i = new Image(); i.onload = () => ok(i); i.onerror = nein; i.src = src; });
const alsJpeg = (c, q) => new Promise(ok => c.toBlob(ok, 'image/jpeg', q));

// Gezeichnetes Modell als kleines JPEG (Himmel als Hintergrund)
async function zeichnungJpeg(lk) {
  const c = document.createElement('canvas'); c.width = 320; c.height = 176;
  const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 176);
  g.addColorStop(0, '#4F7EA9'); g.addColorStop(1, '#9DBCD3'); x.fillStyle = g; x.fillRect(0, 0, 320, 176);
  try {
    const rp = REG_POS[lk.kind];
    const s = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="165" viewBox="8 0 388 200"><style>.s{fill:currentColor;stroke:#3C4650;stroke-width:1.4;stroke-linejoin:round}.z{fill:inherit}.h{fill:url(#sh)}.gl{fill:url(#glass);stroke:#E6F1FC;stroke-width:1.6}</style>${$('defs').outerHTML}<g color="${lk.a}" fill="${lk.b}"><use href="#m_${lk.kind}"/></g><text x="${rp[0]}" y="${rp[1]}" text-anchor="middle" font-size="13" font-weight="800" font-family="sans-serif" fill="#1B2430" stroke="#fff" stroke-width="2.5" paint-order="stroke">${esc(lk.reg)}</text></svg>`;
    x.drawImage(await alsBild('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s)), 0, 8);
  } catch (e) { console.warn('[BILD] Zeichnung', e); }
  return alsJpeg(c, .75);
}

// Foto an den Zeichenstil angleichen: Flaechen glaetten, Farben kraeftigen
function malen(c) {
  const w = c.width, h = c.height, x = c.getContext('2d'), D = x.getImageData(0, 0, w, h), a = D.data, o = new Uint8ClampedArray(a), R = 3;
  for (let y = 0; y < h; y++) for (let u0 = 0; u0 < w; u0++) {
    let best = 1e18, r = 0, g = 0, b = 0;
    for (let s = 0; s < 4; s++) {
      const x0 = s & 1 ? u0 : u0 - R, y0 = s & 2 ? y : y - R;
      let m = 0, sr = 0, sg = 0, sb = 0, l1 = 0, l2 = 0;
      for (let v = Math.max(0, y0); v <= y0 + R && v < h; v++) for (let u = Math.max(0, x0); u <= x0 + R && u < w; u++) {
        const q = (v * w + u) * 4, l = a[q] * .3 + a[q + 1] * .59 + a[q + 2] * .11;
        m++; sr += a[q]; sg += a[q + 1]; sb += a[q + 2]; l1 += l; l2 += l * l;
      }
      const va = l2 / m - (l1 / m) ** 2;
      if (va < best) { best = va; r = sr / m; g = sg / m; b = sb / m; }
    }
    const l = r * .3 + g * .59 + b * .11, k = l / 255, z = k * k * (3 - 2 * k) * .55 + k * .45;
    const n = (Math.round(z * 9) / 9 * .5 + z * .5) * 250 + 4, i = (y * w + u0) * 4;
    o[i] = n + (r - l) * 1.35; o[i + 1] = n + (g - l) * 1.35; o[i + 2] = n + (b - l) * 1.35;
  }
  D.data.set(o); x.putImageData(D, 0, 0);
}

// Das Bild wird im BROWSER verkleinert (Canvas) und erst beim Speichern
// hochgeladen: nur etwa 10-40 KB statt mehrerer MB vom Handy-Foto.
async function fotoRechnen() {
  if (!_fotoRoh) return;
  const im = _fotoRoh, sc = Math.min(1, 320 / Math.max(im.naturalWidth, im.naturalHeight));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(im.naturalWidth * sc)); c.height = Math.max(1, Math.round(im.naturalHeight * sc));
  const x = c.getContext('2d', { willReadFrequently: true });
  x.fillStyle = '#9DBCD3'; x.fillRect(0, 0, c.width, c.height);   // durchsichtige PNGs
  x.drawImage(im, 0, 0, c.width, c.height);
  if (_look.mal) malen(c);
  let b = await alsJpeg(c, .7);
  if (b && b.size > 55000) b = await alsJpeg(c, .45);              // Anlage nimmt hoechstens 60 KB
  if (!b) return;
  _look.foto = URL.createObjectURL(b); _look.dirty = true;
  renderLook(); drawScene();
}

async function wizImgPick(ev) {
  const f = ev.target.files && ev.target.files[0];
  if (!f) return;
  ev.target.value = '';
  try { _fotoRoh = await alsBild(URL.createObjectURL(f)); }
  catch (e) { showToast(t('imgReadErr'), 'warn'); return; }
  await fotoRechnen();
}

function wizImgClear() { _fotoRoh = null; _look.foto = ''; _look.mal = false; _look.dirty = true; renderLook(); drawScene(); }
function fotoMalen() { _look.mal = !_look.mal; fotoRechnen(); }

// Nach dem Speichern des Profils: Bild hochladen
async function wizImgApply(idx) {
  if (!_look.dirty) return;
  try {
    let b = null;
    if (_look.foto) b = await (await fetch(_look.foto)).blob();
    if (!b) b = await zeichnungJpeg(_look);
    b = comSchreiben(new Uint8Array(await b.arrayBuffer()), _look);
    const fd = new FormData();
    fd.append('file', b, 'p.jpg');
    const r = await fetch('/api/profimg?idx=' + idx, { method: 'POST', body: fd });
    if (!r.ok) throw 0;
  } catch (e) { showToast(t('imgUpErr'), 'warn'); }
}

function lookSet(k, v) {
  if (k === 'kind') { const w = _look; _look = Object.assign(neuLook(v), { reg: w.reg, foto: w.foto, mal: w.mal }); }
  else _look[k] = v;
  _look.dirty = true;
  if (k !== 'reg') renderLook();
  drawScene();
}

function typHtml() {
  return '<div class="typen">' + KINDS.map(k => {
    const on = _look.kind === k, l = on ? _look : neuLook(k);
    return `<button type="button" class="wahl${on ? ' an' : ''}" aria-pressed="${on}" data-kind="${k}">${zeichnung(l)}<span>${t('k_' + k)}</span></button>`;
  }).join('') + '</div>';
}

function farbHtml(key, titel) {
  const n = t('farben').split(',');
  return `<h4>${t(titel)}</h4><div class="farben">` + FARBEN.map((c, i) =>
    `<button type="button" style="background:${c}" class="${_look[key] === c ? 'an' : ''}" aria-pressed="${_look[key] === c}" aria-label="${n[i]}" data-fk="${key}" data-fc="${c}"></button>`).join('') + '</div>';
}

function fotoHtml() {
  const f = _look.foto;
  return `<h4>${t('eigFoto')}</h4>` + (f ? `<div class="fotobild"><img src="${f}" alt=""></div>` : '') +
    `<div class="reihe"><label class="btn ${f ? '' : 'btn-gold'}">${t(f ? 'fotoAnd' : 'fotoNeu')}<input type="file" accept="image/*" class="fotoWahl"></label>` +
    (f ? `<button type="button" class="btn" data-do="fotoWeg">${t('fotoWeg')}</button>` : '') + '</div>' +
    (_fotoRoh ? `<button type="button" class="btn${_look.mal ? ' an' : ''}" aria-pressed="${!!_look.mal}" data-do="fotoMal">${t('fotoMal')}</button>` : '') +
    `<p class="hilfe">${t('fotoH')}</p>`;
}

const kennzHtml = () => `<label class="feld-t">${t('kennz')}<input type="text" class="regIn" maxlength="7" placeholder="D-ABCD" value="${esc(_look.reg)}"></label>`;

// Baukasten in Einstellungen (alles) bzw. im Assistenten (Teil 1 / Teil 2)
function renderLook() {
  const s = $('lookSet');
  if (_view === 'set' && s) s.innerHTML = typHtml() + farbHtml('a', 'grund') + farbHtml('b', 'streif') + kennzHtml() + fotoHtml();
  if (_view === 'neu') renderNeu();
}

document.addEventListener('click', e => {
  const b = e.target.closest('[data-kind],[data-fk],[data-do]');
  if (!b) return;
  const x = b.dataset;
  if (x.kind) lookSet('kind', x.kind);
  else if (x.fk) lookSet(x.fk, x.fc);
  else if (x.do === 'fotoWeg') wizImgClear();
  else if (x.do === 'fotoMal') fotoMalen();
});
document.addEventListener('change', e => { if (e.target.classList.contains('fotoWahl')) wizImgPick(e); });
document.addEventListener('input', e => { if (e.target.classList.contains('regIn')) lookSet('reg', e.target.value.trim()); });

// ==================== Profil-Formular ====================
// EIN Formular fuer Einstellungen und Assistent. [Feld, JSON-Name, Startwert]
// Der Startwert gilt fuer neue Modelle und fuer leer gelassene Felder.
const FORM = [
  ['wizName', 'name', ''], ['wizDesc', 'desc', ''], ['wizNFC', 'nfc', ''], ['wizNotes', 'notes', ''],
  ['wizTankType', 'tankType', 1], ['wizMedium', 'mediumType', 3], ['wizFill', 'fillMl', 500],
  ['wizRampUp', 'rampUp', 2], ['wizRampDn', 'rampDown', 1.5], ['wizPumpSpd', 'pumpSpd', 150],
  ['wizPrimeSpd', 'primeSpd', 0], ['wizPrimeTime', 'primeTime', 3], ['wizRevSpd', 'revSpd', 180],
  ['wizAeSpd', 'aeSpd', 200], ['wizHoseSpd', 'hoseSpd', 180], ['wizMaxTime', 'maxTankTime', 180],
  ['wizMaxPLine', 'maxPLine', 40], ['wizInitRev', 'initRev', 2], ['wizBurstP', 'burstP', 70],
  ['wizHoseLen', 'hoseLen', 0], ['wizMinFill', 'minFill', 0], ['wizFoilEn', 'foilEn', false],
  ['wizMaxPFoil', 'maxPFoil', 2], ['wizMaxPSys', 'maxPSys', 600], ['wizMinPSys', 'minPSys', 0],
  ['wizBubble', 'bubble', false], ['wizStopReturn', 'stopReturn', false], ['wizSuckback', 'suckback', false],
  ['wizSuckTime', 'suckbackTime', 3], ['wizSuckMl', 'suckbackMl', 20], ['wizSuckDelay', 'suckbackDelay', 2],
  ['wizAirExtEn', 'airExtEn', true], ['wizAirExtPct', 'airExtPct', 85], ['wizAirExtTime', 'airExtTime', 15],
  ['wizAirExtMinTime', 'airExtMinTime', 5], ['wizAirExtFinalTime', 'airExtFinalTime', 15],
  ['wizAirExtFinalMin', 'airExtFinalMin', 8], ['wizAirExtDelay', 'airExtDelay', 2],
  ['wizCycPauseE', 'cycPauseE', 3], ['wizCycPauseF', 'cycPauseF', 1], ['wizSlowPct', 'slowPct', 90],
  ['wizSlowSpd', 'slowSpd', 80], ['wizHoseTime', 'hoseTime', 120], ['wizMotorWarn', 'motorWarn', 1800],
  ['wizMotorMax', 'motorMax', 3200], ['wizMotorIgnore', 'motorIgnore', false], ['wizMotorAutoLearn', 'motorAutoLearn', true]
];
const GANZ = ['tankType', 'mediumType', 'pumpSpd', 'primeSpd', 'revSpd', 'aeSpd', 'hoseSpd', 'burstP', 'hoseLen', 'minFill', 'slowPct', 'slowSpd', 'hoseTime', 'motorWarn', 'motorMax'];

const wv = id => numF(id, 0);

function fillForm(p) {
  FORM.forEach(([id, k, def]) => {
    const e = $(id), v = p && p[k] !== undefined && p[k] !== null ? p[k] : def;
    if (typeof def === 'boolean') e.checked = !!v;
    else e.value = typeof v === 'number' ? String(+v.toFixed(3)) : v;
  });
}

function readForm() {
  const o = {};
  FORM.forEach(([id, k, def]) => {
    const e = $(id);
    o[k] = typeof def === 'boolean' ? e.checked : typeof def === 'string' ? e.value : GANZ.includes(k) ? numI(id, def) : numF(id, def);
  });
  o.name = o.name.trim();
  // Ohne eigenen Text bekaemen alle neuen Modelle denselben Chip-Inhalt "FUEL:"
  if (!o.nfc || o.nfc === 'FUEL:') o.nfc = 'FUEL:' + o.name;
  if (o.tankType === 0) o.slowPct = 0;     // Beutel: druckgesteuert, kein Mengen-Slowdown
  return o;
}

// Einstellzeilen: [Seite, Feld, Text, Einheit, Schritt, min, max, Tank (0 Beutel, 1 fest), Hilfe]
// Ohne Einheit und Grenzen = Schalter.
const FELDER = [
  [0, 'wizFill', 'fFill', 'ml', 50, 10, 10000, 1],
  [0, 'wizStopReturn', 'fRet', , , , , 1],
  [1, 'wizInitRev', 'fIrev', 's', .5, 0, 10, 0],
  [1, 'wizRevSpd', 'fRevS', '', 5, 30, 255],
  [2, 'wizPumpSpd', 'fPump', '', 5, 30, 255],
  [2, 'wizRampUp', 'fRup', 's', .5, 0, 10],
  [2, 'wizRampDn', 'fRdn', 's', .5, 0, 10],
  [2, 'wizPrimeSpd', 'fPri', '', 5, 0, 255, , 'x16'],
  [2, 'wizPrimeTime', 'fPriT', 's', .5, .5, 15],
  [2, 'wizMaxTime', 'fMaxT', 's', 10, 10, 600],
  [2, 'wizSlowPct', 'fSlow', '%', 5, 0, 99, 1],
  [2, 'wizSlowSpd', 'fSlowS', '', 5, 30, 255, 1],
  [2, 'wizMotorWarn', 'fMw', 'mA', 100, 500, 3200, , 'h046'],
  [2, 'wizMotorMax', 'fMm', 'mA', 100, 1000, 3200],
  [2, 'wizMotorIgnore', 'fMi', , , , , , 'fMiH'],
  [2, 'wizMotorAutoLearn', 'fMa'],
  [3, 'wizMaxPLine', 'fPl', 'mbar', 5, 10, 60, 0],
  [3, 'wizBurstP', 'fBu', 'mbar', 5, 30, 70, 0, 'fBuH'],
  [3, 'wizMinFill', 'fMin', 'ml', 100, 0, 20000, 0, 'x07'],
  [3, 'wizMaxPSys', 'fSys', 'mbar', 10, 0, 6000],
  [3, 'wizMinPSys', 'fLeck', 'mbar', 1, 0, 1000],
  [3, 'wizBubble', 'fBub'],
  [3, 'wizFoilEn', 'fFoil', , , , , 0],
  [4, 'wizAirExtEn', 'fAe', , , , , 0],
  [4, 'wizAirExtMinTime', 'fA1', 's', 1, 3, 30, 0],
  [4, 'wizAirExtTime', 'fA2', 's', 1, 5, 60, 0],
  [4, 'wizAirExtFinalMin', 'fA3', 's', 1, 3, 30, 0],
  [4, 'wizAirExtFinalTime', 'fA4', 's', 1, 5, 60, 0],
  [4, 'wizAirExtDelay', 'fAd', 's', .5, 0, 10, 0],
  [4, 'wizCycPauseF', 'fAp', 's', .5, .5, 10, 0],
  [4, 'wizAeSpd', 'fAs', '', 5, 30, 255, 0],
  [5, 'wizSuckback', 'fSb'],
  [5, 'wizSuckDelay', 'fSd', 's', .5, 0, 30],
  [5, 'wizSuckTime', 'fSt', 's', .5, 0, 60],
  [5, 'wizSuckMl', 'fSm', 'ml', 5, 0, 500],
  [5, 'wizHoseSpd', 'fHs', '', 5, 30, 255],
  [5, 'wizHoseTime', 'fHt', 's', 10, 10, 600]
];
const RING = [[88, 132, 48], [243, 212, 24], [168, 276, 25], [322, 245, 64], [243, 134, 34], [243, 212, 24]];
const SPRIT = ['#F2E3B3', '#E3B23C', '#F0A08A', '#CFE3F5', '#E58BC0', '#B9C2C9', '#7DC36B', '#D9E8DF', '#5DB2F2', '#A87432'];
const LEN = ['M84 30 H112', 'M44 30 C54 8 64 8 72 30 C80 52 92 52 100 30 H112', 'M10 30 C16 4 30 4 36 30 C42 56 54 56 60 30 C66 4 80 4 86 30 C92 56 102 50 112 30'];

let _tab = 0;
let _stand = '';    // Formular beim Oeffnen, fuer die Nachfrage beim Verlassen

function bauFormular() {
  const zeile = f => {
    const [, id, k, u, st, mi, ma, tk, h] = f;
    const tt = tk === undefined ? '' : ` data-tank="${tk}"`, hilfe = h ? `<small data-i18n="${h}"></small>` : '';
    if (st === undefined)
      return `<div class="zeile"${tt}><label for="${id}"><span data-i18n="${k}"></span>${hilfe}</label><span class="toggle-switch"><input type="checkbox" id="${id}"><span class="toggle-slider"></span></span></div>`;
    return `<div class="zeile"${tt}><label for="${id}"><span data-i18n="${k}"></span>${hilfe}</label><span class="stell"><button type="button" class="rund" data-st="-${st}" data-i18n-aria="wenig">−</button><span class="wert"><input type="number" inputmode="decimal" id="${id}" step="any" min="${mi}" max="${ma}"><i>${u}</i></span><button type="button" class="rund" data-st="${st}" data-i18n-aria="mehrP">+</button></span></div>`;
  };
  for (let n = 0; n < 6; n++) $('zeilen' + n).innerHTML = FELDER.filter(f => f[0] === n).map(zeile).join('');
  $('setTabs').innerHTML = RING.map((r, i) => `<button type="button" role="tab" onclick="setTab(${i})" data-i18n="tb${i}"></button>`).join('');
}

// − / + und Grenzen. Gespeicherte Werte ausserhalb bleiben, bis man sie aendert.
document.addEventListener('click', e => {
  const b = e.target.closest('[data-st]');
  if (!b) return;
  const i = b.closest('.stell').querySelector('input'), st = parseFloat(b.dataset.st);
  const v = (parseFloat(i.value) || 0) + st;
  i.value = +Math.max(+i.min, Math.min(+i.max, v)).toFixed(2);
  drawScene();
});
document.addEventListener('change', e => {
  if (!e.target.closest('#viewSet')) return;
  if (e.target.matches('.stell input') && e.target.value !== '') {
    const i = e.target, v = parseFloat(i.value);
    if (Number.isFinite(v)) i.value = Math.max(+i.min, Math.min(+i.max, v));
  }
  drawScene();
});

function setTab(n) {
  _tab = n;
  document.querySelectorAll('#setTabs button').forEach((b, i) => { b.classList.toggle('an', i === n); b.setAttribute('aria-selected', i === n); });
  for (let i = 0; i < 6; i++) show('tab' + i, i === n);
  $('setScroll').scrollTop = 0;
  drawScene();
}

function renderSet() {
  const soft = wv('wizTankType') === 0;
  document.querySelectorAll('#viewSet [data-tank]').forEach(e => { e.hidden = (e.dataset.tank === '0') !== soft; });
  $('tankWahl').innerHTML = [0, 1].map(i => `<button type="button" class="wahl${wv('wizTankType') === i ? ' an' : ''}" aria-pressed="${wv('wizTankType') === i}" onclick="wizSelectTank(${i})">${tankBild(i)}<span>${t(i ? 'festT' : 'beutel')}</span></button>`).join('');
  $('spritWahl').innerHTML = spritHtml();
  $('lenWahl').innerHTML = lenHtml();
  const p = profiles[wizEditIndex] || {};
  setT('foilWert', tf('fFoilV', p.foilTeach > 0 ? p.foilTeach : t('fFoil0')));
  show('foilBtn', wizEditIndex === currentProfileIdx);
  const nfc = $('wizNFC').value || 'FUEL:' + $('wizName').value;
  setT('pNFC', 'http://192.168.4.1/?nfc=' + encodeURIComponent(nfc.startsWith('FUEL:') ? nfc.substring(5) : nfc));
}

const tankBild = i => i
  ? '<svg viewBox="40 0 220 122" aria-hidden="true"><path d="M202 88 H250" stroke="#4A5A72" stroke-width="12"/><rect x="58" y="36" width="144" height="72" rx="8" fill="#141C2A" stroke="#F7EFDC" stroke-width="4"/><rect x="63" y="66" width="134" height="37" rx="4" fill="url(#fuel)"/><path d="M114 33 L102 17 H109 V2 H119 V17 H126Z" fill="#F7EFDC"/></svg>'
  : '<svg viewBox="40 0 220 122" aria-hidden="true"><path d="M202 74 H250" stroke="#4A5A72" stroke-width="12"/><path d="M58 70 C60 42 92 38 112 42 C122 60 138 60 148 42 C172 38 200 42 202 70 C202 98 172 104 130 104 C88 104 58 98 58 70Z" fill="url(#fuel)" stroke="#F7EFDC" stroke-width="4"/><path d="M76 66 C84 58 92 56 100 58 M160 58 C172 56 180 60 186 68 M112 90 C124 94 138 94 150 90" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"/><path d="M130 48 L118 32 H125 V6 H135 V32 H142Z" fill="#F7EFDC"/></svg>';

function spritHtml() {
  const m = wv('wizMedium');
  return [3, 0, 1, 2, 4, 5, 9, 8, 7, 6].map(i => `<button type="button" class="wahl quer${m === i ? ' an' : ''}" aria-pressed="${m === i}" onclick="wizSelectMedium(${i})"><svg width="26" height="34" viewBox="0 0 44 56" aria-hidden="true"><path d="M22 3 C32 18 41 26 41 37 A19 17 0 0 1 3 37 C3 26 12 18 22 3Z" fill="${SPRIT[i]}" stroke="#F7EFDC" stroke-width="3"/></svg><span>${getMediumType(i)}</span></button>`).join('');
}
function lenHtml() {
  const n = wv('wizHoseLen'), soft = wv('wizTankType') === 0;
  const tank = soft ? '<ellipse cx="134" cy="30" rx="24" ry="17" fill="url(#fuel)" stroke="#F7EFDC" stroke-width="4"/>' : '<rect x="112" y="14" width="44" height="32" rx="4" fill="url(#fuel)" stroke="#F7EFDC" stroke-width="4"/>';
  return LEN.map((d, i) => `<button type="button" class="wahl${n === i ? ' an' : ''}" aria-pressed="${n === i}" onclick="wizSelectLen(${i})"><svg viewBox="0 0 160 62" aria-hidden="true"><path d="${d}" fill="none" stroke="#4FB0FF" stroke-width="7"/>${tank}</svg><span>${t('len' + i)}<small>${t('len' + i + 's')}</small></span></button>`).join('');
}

const nachWahl = () => { if (_view === 'neu') renderNeu(); else { renderSet(); drawScene(); } };
function wizSelectTank(v) { _tankOk = true; $('wizTankType').value = v; nachWahl(); }
function wizSelectMedium(v) { $('wizMedium').value = v; nachWahl(); }
function wizSelectLen(v) { $('wizHoseLen').value = v; nachWahl(); }

const formStand = () => JSON.stringify(readForm()) + _look.dirty;

function editProfile(idx) {
  if (!profiles[idx]) return;
  wizEditIndex = idx;
  fillForm(profiles[idx]);
  _fotoRoh = null;
  _look = Object.assign({}, lookOf(idx), { dirty: false, mal: false });
  loadLook(idx).then(() => {
    if (_view === 'set' && wizEditIndex === idx && !_look.dirty) { _look = Object.assign({}, lookOf(idx), { dirty: false }); renderLook(); drawScene(); }
  });
  _stand = formStand();
  showView('set');
  setTab(0); renderSet(); renderLook();
}

function setZurueck() {
  const weg = () => { _look.dirty = false; showView('betrieb'); };
  if (formStand() !== _stand) frage(t('verwerf'), weg); else weg();
}

// showWizard() = neues Modell mit Bildern, showWizard(Nr) = Einstellungen
function showWizard(editIdx) {
  if (typeof editIdx === 'number') { editProfile(editIdx); return; }
  wizEditIndex = -1;
  fillForm(null);
  _fotoRoh = null; _look = neuLook('jet'); _look.dirty = true;
  _schritt = 1; _tankOk = false;
  showView('neu');
  renderNeu();
}

// ==================== Neues Modell: Fragen mit Bildern ====================

let _schritt = 1;
let _tankOk = false;     // Tankart muss bewusst gewaehlt werden: Beutel als Fester Tank waere gefaehrlich
function neuFolge() { return wv('wizTankType') === 0 ? ['typ', 'farbe', 'tank', 'druck', 'len', 'sprit', 'name'] : ['typ', 'farbe', 'tank', 'ueber', 'menge', 'len', 'sprit', 'name']; }

function renderNeu() {
  const f = neuFolge(), s = f[_schritt - 1], b = $('neuBody');
  setT('neuNr', tf('nFrage', _schritt, f.length));
  setT('neuT', t({ typ: 'n1', farbe: 'n2', tank: 'n3', druck: 'n4', len: 'n5', ueber: 'n6', menge: 'n7', sprit: 'n8', name: 'n9' }[s]));
  setT('neuWeiter', t(s === 'name' ? 'speich' : 'weiter'));
  const oben = b.scrollTop, gleich = b.dataset.s === s;
  const wahl = (on, fn, bild, titel, sub) => `<button type="button" class="wahl gross${on ? ' an' : ''}" aria-pressed="${on}" onclick="${fn}">${bild}<span>${titel}<small>${sub}</small></span></button>`;
  const schieb = (id, min, max, st) => `<div class="schieb stell"><button type="button" class="rund gr" data-neu="-${st}" aria-label="${t('wenig')}">−</button><input type="range" min="${min}" max="${max}" step="${st}" value="${wv(id)}" data-ziel="${id}" aria-label="${$('neuT').textContent}"><button type="button" class="rund gr" data-neu="${st}" aria-label="${t('mehrP')}">+</button></div>`;
  let h = '';
  if (s === 'typ') h = typHtml();
  else if (s === 'farbe') h = `<div class="vorschau">${zeichnung(_look)}</div>` + farbHtml('a', 'grund') + farbHtml('b', 'streif') + kennzHtml() + fotoHtml();
  else if (s === 'tank') h = [0, 1].map(i => wahl(_tankOk && wv('wizTankType') === i, `wizSelectTank(${i})`, tankBild(i), t(i ? 'festT' : 'beutel'), t(i ? 'n3b' : 'n3a'))).join('') + `<p>${t('n3h')}</p>`;
  else if (s === 'druck') h = `<p class="hilfe">${t('n4h')}</p><div id="neuBild">${druckBild()}</div>` + schieb('wizMaxPLine', 10, 60, 5);
  else if (s === 'len') h = `<p class="hilfe">${t('n5h')}</p><div class="dreier">${lenHtml()}</div>`;
  else if (s === 'ueber') h = `<svg class="breit" viewBox="0 0 350 150" aria-hidden="true"><path d="M225 112 H330" stroke="#4A5A72" stroke-width="14"/><path d="M190 60 V22 H330" fill="none" stroke="#FFA63D" stroke-width="14"/><rect x="75" y="54" width="150" height="82" rx="8" fill="#141C2A" stroke="#F7EFDC" stroke-width="4"/><rect x="80" y="66" width="140" height="65" rx="4" fill="url(#fuel)"/></svg>` +
    [true, false].map(v => wahl($('wizStopReturn').checked === v, `neuUeber(${v})`, '', t(v ? 'n6a' : 'n6b'), t(v ? 'n6as' : 'n6bs'))).join('');
  else if (s === 'menge') h = `<p class="hilfe">${t('n7h')}</p><div id="neuBild">${mengeBild()}</div>` + schieb('wizFill', 100, 10000, 50);
  else if (s === 'sprit') h = `<div class="zweier">${spritHtml()}</div>`;
  else h = `<label class="feld-t oben">${t('fName')}<input type="text" id="neuName" maxlength="31" placeholder="${t('phName')}" value="${esc($('wizName').value)}"></label>
    <div class="fazit">${bildHtml(_look)}<div>${[getTankKurz(wv('wizTankType') === 0), wv('wizTankType') === 0 ? tf('vollBei', wv('wizMaxPLine')) : wv('wizFill') + ' ml', getMediumType(wv('wizMedium'))].join('<br>')}</div></div><p class="hilfe">${t('n9h')}</p>`;
  b.innerHTML = h; b.dataset.s = s;
  b.scrollTop = gleich ? oben : 0;
}
function neuUeber(v) { $('wizStopReturn').checked = v; renderNeu(); }

function druckBild() {
  const p = wv('wizMaxPLine'), x = p / 70 * 304;
  return `<svg class="breit" viewBox="0 0 350 196" aria-hidden="true"><path d="M95 66 C95 ${40 - p * .7} 255 ${40 - p * .7} 255 66 C255 ${92 + p * .7} 95 ${92 + p * .7} 95 66Z" fill="url(#fuel)" stroke="#F7EFDC" stroke-width="4"/><path d="M168 50 L175 40 L182 50Z M168 82 L175 92 L182 82Z M130 59 L118 66 L130 73Z M220 59 L232 66 L220 73Z" fill="#fff"/><rect y="146" width="${x}" height="22" fill="#4E8A2B"/><rect x="${x}" y="146" width="${304 - x}" height="22" fill="#EF9F27"/><rect x="306" y="146" width="44" height="22" fill="#E24B4A"/><rect x="${x - 3}" y="138" width="6" height="36" fill="#F7EFDC"/><text y="190" font-size="14" fill="#BCC7B8">0 mbar</text><text x="350" y="190" text-anchor="end" font-size="14" fill="#BCC7B8">${tf('n4s', 70)}</text></svg><div class="zahl">${p} mbar</div>`;
}
function mengeBild() {
  const ml = wv('wizFill'), n = Math.max(1, Math.ceil(ml / 1000)), br = Math.max(350, n * 62);
  let f = '';
  for (let i = 0; i < n; i++) {
    const h = Math.max(0, Math.min(1, ml / 1000 - i)) * 118;
    f += `<g transform="translate(${(br - n * 62) / 2 + i * 62 + 2} 0)"><path d="M20 4 H38 V34 C38 48 54 50 54 68 V174 Q54 184 44 184 H14 Q4 184 4 174 V68 C4 50 20 48 20 34Z" fill="#141C2A" stroke="#F7EFDC" stroke-width="3"/><rect x="9" y="${179 - h}" width="40" height="${h}" rx="4" fill="url(#fuel)"/></g>`;
  }
  return `<svg class="breit" viewBox="0 0 ${br} 190" aria-hidden="true">${f}</svg><div class="zahl">${ml < 1000 ? ml + ' ml' : (ml / 1000).toLocaleString(ttsLang, { maximumFractionDigits: 2 }) + ' l'}</div>`;
}
function neuWert(id, v) {
  $(id).value = v;
  const r = document.querySelector('#neuBody input[type=range]');
  if (r && +r.value !== v) r.value = v;
  $('neuBild').innerHTML = id === 'wizFill' ? mengeBild() : druckBild();
}
document.addEventListener('input', e => {
  if (e.target.dataset.ziel) neuWert(e.target.dataset.ziel, +e.target.value);
  if (e.target.id === 'neuName') $('wizName').value = e.target.value;
  if (e.target.id === 'wizName' || e.target.id === 'wizNFC') { renderSet(); drawScene(); }
});
document.addEventListener('click', e => {
  const b = e.target.closest('[data-neu]');
  if (!b) return;
  const r = b.parentNode.querySelector('input');
  neuWert(r.dataset.ziel, Math.max(+r.min, Math.min(+r.max, +r.value + +b.dataset.neu)));
});

function neuVor() {
  if (neuFolge()[_schritt - 1] === 'tank' && !_tankOk) { showToast(t('tankWaehlen'), 'warn'); return; }
  if (_schritt < neuFolge().length) { _schritt++; renderNeu(); } else wizSave();
}
function neuZurueck() {
  if (_schritt > 1) { _schritt--; renderNeu(); } else showView('betrieb');
}

function wizSave() {
  const profile = readForm(), neu = wizEditIndex < 0;
  if (!profile.name) {
    showToast(t('enterProfName'), 'warn');
    if (!neu) setTab(0);
    const n = $(neu ? 'neuName' : 'wizName'); if (n) n.focus();
    return;
  }
  profile.index = wizEditIndex;
  // Eingelernter Folienwert: gehoert der Anlage, wird nur mitgegeben
  if (!neu && profiles[wizEditIndex]) profile.foilTeach = profiles[wizEditIndex].foilTeach || 0;

  const btn = $(neu ? 'neuWeiter' : 'setSpeich');
  btn.disabled = true;
  fetch('/api/profile/save', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(profile)
  }).then(r => r.json()).then(async d => {
    if (d.busy) { showToast(t('busyRunning'), 'warn'); return; }   // Eingaben bleiben stehen
    if (!d.ok) { showToast(t('saveError'), 'error'); return; }
    const idx = (d.index !== undefined) ? d.index : wizEditIndex;  // neu: Nummer kommt von der Anlage
    await wizImgApply(idx);
    if (_look.dirty) delete _looks[idx];
    _look.dirty = false;
    showToast(tf('profSavedTo', profile.name), 'success');
    speak(tf('profSavedSpeak', profile.name));
    await loadProfiles();
    if (neu && idx >= 0) selectProfile(idx);
    else if (_view === 'set') showView('betrieb');
  }).catch(() => showToast(t('connError'), 'error'))
    .then(() => { btn.disabled = false; });
}

// ==================== Anleitung am Anfang ====================
// Gezeichnete Schritte nacheinander. Neuer Schritt: SVG mit id "i_<name>" in
// #introBild, Texte in_<name> und in_<name>S, hier Name und Dauer (Sekunden).
const INTRO = [['saug', 6], ['kan', 7], ['druck', 6], ['modell', 6], ['ein', 7], ['wlan', 7], ['tag', 7], ['start', 5]];
let _introNr = -1, _introAuto = null, _introTimer = null;

function introStart(vonHand) {
  if (_run || _emgWait || (_last && _last.state === 8)) return;
  _introAuto = !vonHand;
  _introNr = -1;
  $('introP').innerHTML = INTRO.map(() => '<i></i>').join('');
  show('introP', INTRO.length > 1);
  show('introNie', !vonHand);
  show('intro', true);
  musikStart();
  introWeiter();
}
function introWeiter() {
  clearTimeout(_introTimer);
  if (++_introNr >= INTRO.length) { introEnde(); return; }
  const [name, dauer] = INTRO[_introNr], letzter = _introNr === INTRO.length - 1;
  INTRO.forEach(([n], i) => { show('i_' + n, i === _introNr); $('introP').children[i].className = i < _introNr ? 'da' : i === _introNr ? 'an' : ''; });
  introTexte();
  if (!letzter || _introAuto) _introTimer = setTimeout(introWeiter, dauer * 1000);
}
function introTexte() {
  if (!INTRO[_introNr]) return;
  const name = INTRO[_introNr][0];
  setT('introT', t('in_' + name)); setT('introS', t('in_' + name + 'S'));
  setT('introW', t(_introNr === INTRO.length - 1 ? 'inZu' : 'weiter'));
}
function introEnde(nie) {
  clearTimeout(_introTimer);
  musikStopp();
  show('intro', false);
  if (nie) { try { localStorage.setItem('introAus', '1'); } catch (e) {} }
}
// ---- Musik zur Anleitung ----
// Dieselbe Musik wie im Film, eigene Komposition. Sie wird im Browser berechnet,
// denn als Datei waere sie zu gross fuer den Speicher der Anlage. Noten und
// Klaenge wie in anleitung-film/werkzeuge/musik.py (30 Takte, 52 s).
// Handys erlauben Ton erst nach einem Tippen: Oeffnet sich die Anleitung von
// selbst, beginnt die Musik beim ersten Tippen auf die Seite.
const MUSIK_AKK = { C: [48, 60, 64, 67], A: [45, 60, 64, 69], F: [41, 60, 65, 69], G: [43, 59, 62, 67], D: [50, 60, 62, 66] };
const MUSIK_FOLGE = 'CCCFCGCFGCFCGCCAFGCFCDGCFCFGCC';
// Je Takt ab Takt 3: Achtel (1 Ziffer), Tonhoehe (2), Laenge (1)
const MUSIK_MEL = '072117612792479158116792 081117912772472157716812 079117612722476157916762 074117612742471157416672 07211761279248426792 08111841281247726812 079117712741371147426792 0843479157916842 077117712812484158116772 076117612792484157916762 0741176127713791481158316792 084227924842 0762279247626722 0812276247226762 07711811284248126772 079118112791377147426792 072117612792479158116792 08111791277248126842 084117912762479157616722 074117812812478158116742 079118112831381147926742 08422792476157916842 081118412812477158116842 079118412792476157916842 08122772481158116842 083118112791381148326862 08434791579167917831'.split(' ');
let _mus = null, _musAus = false;
try { _musAus = localStorage.getItem('musikAus') === '1'; } catch (e) {}

function musikStart() {
  musikStopp();
  const AC = window.AudioContext || window.webkitAudioContext;
  show('introMus', !!AC);
  musikKnopf();
  if (!AC || _musAus) return;
  try {
    const c = new AC();
    _mus = musikBau(c, c.destination);
    const m = _mus;
    // Der Zeiger laeuft erst, wenn der Browser Ton erlaubt. Bis dahin wartet alles.
    m.uhr = setInterval(() => { if (c.state === 'running') m.weiter(c.currentTime + 1.5); }, 200);
    c.onstatechange = musikKnopf;
    const p = c.resume(); if (p) p.catch(() => {});
  } catch (e) { console.warn('[MUSIK]', e); _mus = null; }
}
function musikStopp() {
  const m = _mus; _mus = null;
  if (!m) return;
  clearInterval(m.uhr);
  const c = m.c;
  c.onstatechange = null;
  try {
    m.aus.gain.setValueAtTime(m.aus.gain.value, c.currentTime);
    m.aus.gain.linearRampToValueAtTime(0, c.currentTime + .3);
  } catch (e) {}
  setTimeout(() => { const p = c.close(); if (p) p.catch(() => {}); }, 400);
}
function musikSchalter() {
  // Wartet der Ton noch auf ein Tippen, schaltet dieses Tippen ihn ein
  if (_mus && _mus.wartet) { _mus.wartet = false; return; }
  _musAus = !_musAus;
  try { localStorage.setItem('musikAus', _musAus ? '1' : '0'); } catch (e) {}
  if (_musAus) { musikStopp(); musikKnopf(); } else musikStart();
}
function musikKnopf() {
  const an = !!_mus && _mus.c.state === 'running';
  $('introMus').setAttribute('aria-pressed', an);
  setT('introMusI', an ? '🔊' : '🔇');
}
document.addEventListener('click', e => {
  if (!_mus || _mus.c.state === 'running' || !e.target.closest('#intro')) return;
  _mus.wartet = !!e.target.closest('#introMus');
  const p = _mus.c.resume(); if (p) p.catch(() => {});
}, true);
document.addEventListener('visibilitychange', () => {
  if (!_mus) return;
  const p = document.hidden ? _mus.c.suspend() : _mus.c.resume(); if (p) p.catch(() => {});
});

function musikBau(c, ziel) {
  const SR = 32000, T = 52 / 30, A = T / 8, PI2 = 2 * Math.PI, lager = {};
  const f = m => 440 * 2 ** ((m - 69) / 12);
  const aus = c.createGain(), hall = c.createConvolver(), nass = c.createGain(), druck = c.createDynamicsCompressor();
  // Ton berechnen und merken: fn(t) liefert den Wert, a und r sind Ein- und Ausklang
  const ton = (key, d, fn, a, r) => {
    if (lager[key]) return lager[key];
    const n = Math.floor(d * SR), b = c.createBuffer(1, n, SR), x = b.getChannelData(0);
    for (let i = 0; i < n; i++) x[i] = fn(i / SR, i) * Math.min(1, i / (a * SR), (n - 1 - i) / (r * SR));
    return lager[key] = b;
  };
  // Gefiltertes Rauschen, w Schritte geglaettet, dann abgeleitet
  const rausch = (key, d, w, huell, a, r) => {
    let p = 0; const q = [];
    return ton(key, d, t => { q.push(Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(PI2 * Math.random())); if (q.length > w) q.shift(); const g = q.reduce((s, v) => s + v, 0) / w, y = g - p; p = g; return y * huell(t); }, a, r);
  };
  const S = Math.sin, E = Math.exp;
  const I = {
    marimba: (m, d) => { const w = PI2 * f(m); return ton('m' + m + d, d, t => S(w * t) * E(-5 * t) + .28 * S(3.93 * w * t) * E(-16 * t) + .08 * S(9.2 * w * t) * E(-35 * t), .003, .03); },
    zupf: (m, d) => { const w = PI2 * f(m), g = [...Array(9)].map((_, k) => S(Math.PI * (k + 1) * .22) / (k + 1) ** 1.15); return ton('z' + m + d, d, t => { let y = 0; for (let k = 1; k < 10; k++) y += g[k - 1] * S(w * k * t * (1 + .00012 * k * k)) * E(-(2.6 + 1.5 * k) * t); return y; }, .003, .03); },
    bass: (m, d) => { const w = PI2 * f(m); return ton('b' + m + d, d, t => (S(w * t) + .3 * S(2 * w * t) + .1 * S(3 * w * t)) * E(-3.2 * t), .006, .05); },
    glocke: (m, d) => { const w = PI2 * f(m); return ton('g' + m + d, d, t => S(w * t) * E(-2.6 * t) + .35 * S(2.76 * w * t) * E(-6 * t) + .15 * S(5.4 * w * t) * E(-12 * t), .003, .03); },
    pfiff: (m, d) => { let p = 0; return ton('p' + m + d, d, t => { p += PI2 * f(m) * (1 + .006 * S(PI2 * 5.6 * t) * Math.min(1, t / .18)) * (1 - .03 * E(-t * 45)) / SR; return S(p) + .12 * S(2 * p) + .03 * S(3 * p); }, .025, .07); },
    trommel: () => ton('t', .22, t => S(PI2 * (48 * t + 3.2 * (1 - E(-32 * t)))) * E(-15 * t), .003, .03),
    rassel: () => { let p = 0; return ton('r', .07, t => { const n = Math.random() * 3.46 - 1.73, y = (n - p) * 1.7; p = n; return y * E(-55 * t); }, .008, .01); },
    schnips: () => rausch('s', .12, 6, t => E(-45 * t), .001, .02),
    klatsch: () => rausch('k', .2, 4, t => (t < .011 ? E(-120 * t) : t < .021 ? E(-120 * (t - .011)) : E(-32 * (t - .021))), .001, .03),
  };
  let t0 = null;
  const spiel = (b, t, g, pan, send) => {
    const q = c.createBufferSource(), v = c.createGain(); q.buffer = b; v.gain.value = g; q.connect(v);
    let z = v;
    if (c.createStereoPanner) { z = c.createStereoPanner(); z.pan.value = pan; v.connect(z); }
    z.connect(druck);
    if (send > .05) { const s = c.createGain(); s.gain.value = send; z.connect(s); s.connect(hall); }
    q.start(Math.max(t0 + t, c.currentTime));
  };
  const z = (b, i) => b * T + i * A + (i % 2 ? A * .22 : 0);
  const takt = b => {
    const [r, ...ac] = MUSIK_AKK[MUSIK_FOLGE[b]];
    if (b === 29) {                                   // Schluss: Tusch
      for (const i of [0, 2, 3]) {
        [60, 64, 67, 72, 76].forEach((m, k) => spiel(I.zupf(m, i < 3 ? .35 : 1.1), z(b, i) + k * .008, .17, (k - 2) * .15, .3));
        spiel(I.bass(i < 3 ? 36 : 48, .4), z(b, i), .4, 0, 0); spiel(I.klatsch(), z(b, i), .26, 0, .3); spiel(I.trommel(), z(b, i), .45, 0, 0);
      }
      spiel(I.glocke(96, 1), z(b, 3), .12, .2, .5); spiel(I.marimba(84, 1), z(b, 3), .22, 0, .4);
      return;
    }
    const voll = b >= 2, hoch = b >= 14 && b < 18;
    for (let i = 0; i < 8; i++) {
      if (!(voll && i % 4 === 0)) [...ac, ac[0] + 12].forEach((m, k) => spiel(I.zupf(m < 64 ? m + 12 : m, .24), z(b, i) + (i % 2 ? 3 - k : k) * .007, i % 4 > 1 || i === 5 ? .13 : .075, -.3, .15));
      spiel(I.rassel(), z(b, i), i % 2 ? .034 : .02, .4, .1);
    }
    const fu = r + 7 <= 52 ? r + 7 : r - 5;
    [[0, r], [4, fu], b % 2 ? [6, r] : [7, fu]].forEach(([i, m]) => spiel(I.bass(m >= 38 ? m : m + 12, .3), z(b, i), .42, 0, 0));
    for (const i of [0, 4]) spiel(I.trommel(), z(b, i), .48, 0, 0);
    if (voll) spiel(I.trommel(), z(b, 3), .25, 0, 0);
    for (const i of [2, 6]) spiel(I.klatsch(), z(b, i), voll ? .24 : .15, .08, .25);
    if (b % 4 === 1 && voll) for (const i of [6, 7]) spiel(I.schnips(), z(b, i), .2, -.2, .2);
    for (const n of (MUSIK_MEL[b - 2] || '').match(/.{4}/g) || []) {
      const i = +n[0], m = +n.slice(1, 3), d = +n[3], t = z(b, i);
      if (!hoch) { spiel(I.pfiff(m, d * A * .92), t, .13, .1, .35); spiel(I.glocke(m + 12, .5), t, .045, .3, .3); }
      spiel(I.marimba(m, .5), t, hoch ? .26 : .12, .2, .2);
      if (hoch) spiel(I.marimba(m - ([72, 76, 79, 84].includes(m) ? 3 : 4), .5), t, .1, -.2, .2);
    }
  };
  // Kleiner kuenstlicher Raum
  const hr = c.sampleRate, hb = c.createBuffer(2, Math.floor(1.1 * hr), hr);   // Der Hall braucht die Rate des Geraets
  for (let k = 0; k < 2; k++) { const x = hb.getChannelData(k); for (let i = 0; i < x.length; i++) x[i] = (Math.random() * 2 - 1) * E(-i / hr * 5.5); }
  hall.buffer = hb; nass.gain.value = .55; aus.gain.value = .8;
  hall.connect(nass); nass.connect(druck); druck.connect(aus); aus.connect(ziel);
  let nr = 0;
  // Alle Takte einplanen, die vor der Zeit "bis" beginnen
  const weiter = bis => { if (t0 === null) t0 = c.currentTime + .1; while (nr < 30 && t0 + nr * T < bis) takt(nr++); };
  return { c, aus, weiter };
}

// Beim ersten Status nach dem Oeffnen, nur wenn die Anlage nichts tut
function introAuto(d) {
  if (_introAuto !== null) return;
  _introAuto = false;
  let aus = false;
  try { aus = localStorage.getItem('introAus') === '1'; } catch (e) {}
  if (!aus && !_mitNfc && (d.state === 1 || d.state === 2)) introStart(false);
}

// ==================== Modell-Liste ====================

function showProfileSelect() { showView('list'); renderList(); }

function renderList() {
  $('profileList').innerHTML = profiles.map((p, i) => `
    <div class="profile-item${i === currentProfileIdx ? ' active' : ''}">
      <button type="button" class="pi-main" onclick="selectProfile(${i})">
        <span class="pi-bild" data-bild="${i}">${bildHtml(lookOf(i))}</span>
        <span><b>${esc(p.name || t('unnamed'))}</b><small>${esc([getTankKurz(p.tankType === 0), p.tankType === 0 ? tf('vollBei', fmtNum(p.maxPLine || 0, 0)) : fmtNum(p.fillMl || 0, 0) + ' ml', getMediumType(p.mediumType)].join(', '))}</small>${p.desc ? '<small>' + esc(p.desc) + '</small>' : ''}${i === currentProfileIdx ? '<em>✓ ' + t('gewaehlt') + '</em>' : ''}</span>
      </button>
      <div class="reihe"><button type="button" class="btn" onclick="editProfile(${i})">${t('edit')}</button><button type="button" class="btn" onclick="deleteProfile(${i})">${t('del')}</button></div>
    </div>`).join('');
  profiles.forEach((p, i) => loadLook(i));
}

// ==================== Foliensensor ====================

function showTeach() { showView('teach'); renderTeach(); }

function renderTeach() {
  if (_view !== 'teach') return;
  const p = profiles[currentProfileIdx] || {}, raw = (_last && _last.foilRaw) || 0, k = Math.min(1, raw / 4095), ry = 26 + k * 16;
  setT('ftMod', tf('ftMod', p.name || '---'));
  setA('ftBag', 'd', `M60 ${120 - ry} C60 ${120 - ry * 2.2} 290 ${120 - ry * 2.2} 290 ${120 - ry} C290 ${120 + ry * .3} 60 ${120 + ry * .3} 60 ${120 - ry}Z`);
  setA('ftPad', 'transform', `translate(0 ${(120 - ry * 1.9 - 16).toFixed(1)})`);
  setA('ftBar', 'width', (342 * k).toFixed(0));
  setT('ftWert', tf('ftVon', raw));
  setT('ftGel', tf('fFoilV', p.foilTeach > 0 ? p.foilTeach : t('fFoil0')));
  show('ftAus', !p.foilEn);
}

// Aktuellen Rohwert als "Beutel voll" speichern (gewaehltes Profil)
function foilTeach() {
  sendCmd('foilTeach');
  setTimeout(() => loadProfiles().then(renderTeach), 1500);
}

function showLang() { renderLang(); openModal('modalLang'); }
function renderLang() {
  $('langBtns').innerHTML = LANG_NAMES.map((n, i) => `<button type="button" class="btn${i === currentLang ? ' an' : ''}" aria-pressed="${i === currentLang}" lang="${LANGS[i]}" onclick="changeLanguage(${i})">${n}</button>`).join('');
}

function geraetAus() { frage(t('ausFrage'), () => sendCmd('shutdown')); }
