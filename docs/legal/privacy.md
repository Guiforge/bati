---
layout: default
prose: true
title: Privacy Policy
head_title: "Privacy policy for Bati"
description: "Bati collects nothing about you. No account, no server of ours, no analytics. Offline first, with three exceptions, all off by default: the map, which tells a tile host roughly where you go, a daily question to GitHub about a newer version, and device sync, which sends your history encrypted to a server you choose."
type: legal
status: active
updated: 2026-12-24
permalink: /privacy/
related: [../planning/roadmap.md]
---

<div lang="de" markdown="1">

**Diese Datenschutzerklärung gibt es nur auf Englisch und Französisch.** Unten steht die englische
Fassung, sie ist maßgeblich. Die App selbst ist auf Deutsch verfügbar, von einer KI übersetzt und
noch nicht von Muttersprachlern geprüft. Fragen beantworte ich gern auf Englisch oder Französisch:
**<contact@getbati.app>**

</div>

<div lang="es" markdown="1">

**Esta política de privacidad solo existe en inglés y en francés.** Debajo figura la versión en
inglés, que es la que hace fe. La app está disponible en español, traducida por una IA y todavía
sin revisar por hablantes nativos. Puede escribirme con cualquier pregunta, en inglés o en
francés: **<contact@getbati.app>**

</div>

<div lang="ru" markdown="1">

**Эта политика конфиденциальности существует только на английском и французском языках.** Ниже
приведена английская версия, она имеет приоритет. Само приложение доступно на русском, переведено
ИИ и пока не проверено носителями языка. С вопросами можно обращаться ко мне на английском или
французском: **<contact@getbati.app>**

</div>

<div lang="zh" markdown="1">

**这份隐私政策只有英文和法文版本。** 下面是英文版，以其为准。应用本身提供中文，由 AI 翻译，
尚未经母语者审校。如有任何问题，欢迎用英文或法文联系我：**<contact@getbati.app>**

</div>

<div lang="en" markdown="1">

# Privacy Policy for Bati

**Last updated: 24 December 2026**

## The short version

Bati is an offline-first training app. It has no account, no server of its own and no analytics.
This page exists because both app stores require a privacy policy URL.

> **Bati collects nothing about you. What you record in the app stays on your phone unless you
> send it yourself.**
>
> There are three exceptions. All three are off by default, and each has its own switch in
> Settings:
>
> 1. **The map behind an outing.** It tells a map host roughly where you go.
> 2. **A daily check for a newer version.** It asks GitHub.
> 3. **Device sync.** It sends your history, encrypted on the phone, to a server you choose. The
>    server cannot read it.

Each of these is explained below, in its own section.

## What is stored, and where

Bati stores everything you record: workouts, sets, reps, hold times, quests, adventures, bosses you
made, village, achievements, flame, oath, avatar and settings. It also stores the photos you give
an exercise, a quest, an adventure or a boss, and the GPS points and air-pressure readings of an
outing. All of it is written to a **SQLite database in the app's private storage on your device**.

- From the GPS points of your runs, the app also works out your best times over 1, 5 and 10 km
  and, only if you count a 12 minute run as a test, an estimated VO2max. It is an estimate of
  fitness, not a medical measure. Both are calculated on the phone, travel in your backups and an
  encrypted sync like the rest, and are never sent to Health Connect.
- It is never sent to us or shared with anyone. It leaves the phone only in a backup you make, a
  sync you switch on, or a quest or adventure file you share, all described below. A sync is
  always encrypted on the phone first.
- We cannot read it. There is no server to read it from.
- A session can record that you stopped it because of pain. That is the reason and nothing more:
  not where, not how much. It stays with the rest of your journal, and Bati never sends it to
  another player.
- **Your phone's own backup can carry it.** Android backs up app data by itself: Google's backup
  on most phones, Seedvault on LineageOS, /e/OS and GrapheneOS, or a cable or wireless transfer to
  a new phone. Bati lets it take this database, so a new phone gets your hero back without you
  doing anything. That copy is made and kept by your phone's system under its own terms, not by
  Bati. Google's copy is end-to-end encrypted with your screen lock on Android 9 and later. You can
  turn it off in your phone's settings, under Backup.
- Deleting the app deletes all of it from the phone. Two things can remain: the system backup, if
  it is on, and any file you exported yourself.

## Backups you make

Settings offers three ways to write that database to a file:

- **Save a file** opens Android's own "Save as" screen. You name the file and pick where it goes
  (this device, Downloads, a cloud app you have installed, a USB stick). A small link next to it,
  **Send to another app**, hands the file to your system's share sheet instead.
- **Automatic backup** writes into a folder you choose once. It then writes again on its own once
  a day and before each app update.

Where any of those files goes from there is your choice. The app sends them nowhere and has no way
to.

- **The file is not encrypted unless you ask.** Without encryption, anyone who opens it can read
  your training history. Keep it the way you would keep a personal photo.
- **Encrypt my backups** seals every backup the app writes from then on (AES-256-GCM). The key
  opens only with a password you choose or with twelve recovery words that the app shows you once.
  The key stays on your phone, inside Android's protected storage, and is left out of your phone's
  own backup. Without the password or the twelve words, nobody can open those files, and nobody can
  recover them for you: no copy of either exists anywhere but with you. On a phone with a
  fingerprint set up, the twelve words are also kept behind it, so they can be shown again.
- **Restoring replaces everything.** Importing a backup swaps the app's contents for the file you
  supply. The database you had is kept on the device as a recovery copy, in the same private
  storage, until the next restore overwrites it.
- **Automatic backup is off until you turn it on.** Turning it on means picking the folder
  yourself: the app cannot write anywhere you have not pointed it at. It writes at most once a day
  when the app opens, and before an update, only into that folder. It keeps the five most recent
  files there and deletes older ones it wrote itself, nothing else. Settings shows which folder it
  uses. Switching it off is one tap, and the files already written stay where they are, because
  they are yours.
- If the folder you chose becomes unavailable (a card removed, a folder deleted, a permission
  withdrawn), Bati stops and the Settings row goes back to **Off**.
- **This is still local.** A folder you pick may belong to a cloud app. Nextcloud appears in
  Android's folder picker, and a folder that Syncthing keeps in sync is an ordinary folder. If you
  pick one, that app syncs the file under its own privacy policy. Bati learns nothing about the
  folder beyond writing to it, and never sends these files anywhere itself. Its only upload is
  device sync, described below, and only of files sealed on the phone.

## What Bati never does

- No user account, no sign-up, no email address needed to use the app.
- No analytics, no telemetry, no crash-reporting SDK, no advertising, no tracking identifiers.
- No third-party SDK that collects data.
- No upload of your data to us, ever, and no upload anyone else can read. The one upload the app
  can make is device sync, sealed on your phone before it leaves, to a server you choose.
- The network requests the app can make are the three described below. Each one waits for its own
  switch in Settings, and each section says what that request reveals.

## The map

**What it is.** An outing (a walk, a run, a ride) records where you went, so the app can tell you
how far you travelled. Those points stay in the database on your phone, like everything else.
Drawing them on a map needs a map.

**Off by default.** A fresh install draws the route as a line on the app's own dark background and
requests nothing. Settings has one switch for the map. Turn it on and Bati asks
**`tiles.openfreemap.org`** for tiles, the square images a map is made of. This is the first of
the app's three network destinations.
[OpenFreeMap](https://openfreemap.org) serves OpenStreetMap data, free, with no key and no
registration.

**When it asks.** The map is drawn under you while an outing is running, under the whole route on
its recap, and once more as a still picture of the route for the journal and the share screen. That
picture is asked for the first time a row needs it, which can be long after the outing (a history
synced from another device, a journal scrolled back a year).

**What the request reveals.** The tiles asked for are the ones around you as you move, then the
ones covering the outing. So the host learns roughly where you are while you move, along with your
device's IP address and the time of day. That is approximate location information leaving your
phone, during the outing and not only after it.

**What it does not reveal.** The route to the metre, your pace, your training, or anything else in
the database. The host learns the area and roughly when you crossed it, never the line you drew
through it. Nothing from the database travels with the request.

**Turning it off.** Switch it off and both maps go back to the plain background. It is one tap
either way. Until you switch the map on, no tile is ever requested and the app does not touch the
network at all, outing or no outing.

**Why the list of hosts stays short.** A lint rule in the repository
([`.biome/plugins/noJsNetwork.grit`](https://github.com/Guiforge/bati/blob/main/.biome/plugins/noJsNetwork.grit))
rejects every network call written in the app's own code (`fetch`, `XMLHttpRequest`, `WebSocket`,
`EventSource`, `sendBeacon`, and the native file transfers). The only exceptions are the two
modules that run the version check and device sync below. The build fails before another
destination can be added quietly. The map library does its fetching natively, below that line.

## The version check

**What it is.** F-Droid and the Play Store notice a new version of an app and tell you about it. A
copy installed by hand from an APK has nobody to tell it, and can sit a year behind without
knowing. For those copies, Settings has a second switch, **Check for updates**.

**Off by default.** Switched on, Bati asks **`api.github.com`** once a day whether a newer version
has been published. It puts a card on the home screen when the answer is yes.

**What the request reveals.** Your device's IP address and the time. That is what GitHub learns
from anyone who opens the release page in a browser. The request carries no account, no
identifier, no device name and nothing from the database.

**What it does not do.** It does not download, install or run anything. The card opens the release
page in your own browser, and everything after that is yours.

**Turning it off.** It stops at once. Left off, the request is never made.

## Syncing your devices

**What it is.** A phone and a tablet, or an old phone and a new one, can share one hero. Settings
has a third switch, **Sync my devices**. It only works with **Encrypt my backups** on, and refuses
to start otherwise.

**Off by default.** Switched on, you choose **a server of your own that speaks WebDAV**.

- With **Nextcloud**, you type its address and sign in on that server's own page, in your browser.
  Bati never sees your Nextcloud password. The server gives the app a separate app password that
  you can revoke there at any time (Nextcloud, Settings, Security).
- With **any other WebDAV server** (kDrive, Koofr, a NAS, or Round Sync serving another cloud from
  your phone), you type its address, a user and an app password.

Then, each time the app opens and whenever you ask, each of your devices sends its whole history to
a `Bati` folder on that server. It also reads the other devices' files, to tell you if one of them
is ahead.

- **What leaves the phone:** one file per device, encrypted on the phone with your backup key
  (AES-256-GCM) before it is sent. The server stores bytes it cannot read. The file's name says
  only that it is a Bati file and which install wrote it, using a random identifier.
- **What the server learns:** your IP address; when each device opens the app and reads the other
  devices' files; how many devices you sync and the size of each file; and, on Nextcloud, a
  connected app named "Bati (Android)". That is what it would learn from any file you put there
  yourself. It learns nothing from inside the files.
- **Where the sign-in lives:** the app password, Nextcloud's or another server's, is kept in
  Android's protected storage on that device only. It is never in the database and never in a
  backup.
- **Who the server is:** yours, or the provider you chose. We run none, and the file goes nowhere
  else.
- **HTTPS, with one exception.** Every server is reached over HTTPS, except one on the phone itself
  (`localhost`), such as Round Sync, where the traffic never leaves the device.
- **No server at all: a folder.** You can instead pick a folder on your phone that Syncthing (or
  another folder-syncing app you chose) keeps in step with your other devices. Bati then makes no
  network request for sync. It writes its encrypted file into that folder and reads the other
  devices' files from it. What carries them between devices is that app, under its own terms.
- **Only on Wi-Fi,** if you switch it on in the sync sheet: the launch sync waits for Wi-Fi instead
  of sending your history over mobile data. "Sync now" always runs.
- **Turning it off** on a device stops it at once and forgets the app password on that device. On
  Nextcloud, Bati also asks the server to revoke it. On any other server the password keeps
  working until you remove it there, and the app says so. The files already on your server are
  yours and stay there until you delete them.

## Permissions, and why

**Location, precise and approximate (optional).** Used for one thing: measuring the ground an
outing covers. The app reads your position while an outing is running and stops when the session
ends. The points are written to the local database. They leave the phone only inside an encrypted
sync or a backup you make. Decline it, or never start an outing, and the rest of the app is
unaffected. Android requires the approximate permission to be requested alongside the precise one.
Only the precise one is actually read, because approximate location cannot measure a run.

**Air pressure (no permission).** During an outing, on a phone that has a barometer, the app reads
the air pressure to measure how much you climbed, more finely than GPS altitude can. The readings
are stored with the outing's points and follow them: into your backups and an encrypted sync,
nowhere else. Android asks no permission for this sensor, so it is written here instead.

**Running with the screen off (Android).** An outing keeps a foreground service and a wake lock
alive so the trace does not stop when your phone sleeps in a pocket. That is what the permanent
notification during an outing is for: an app watching your position should say so, on screen, the
whole time.

**Notifications (optional).** Asked for when you turn the training reminder on, in Settings or from
the card offered after your first sessions. Also used for the outing notification above.

- Reminders are scheduled on your phone by Android itself, on the days and at the hour you chose.
  There are no push notifications, so no server knows your device.
- To show a reminder on time and act on its two buttons, the phone keeps a small journal of the
  last ten days a reminder rang: the day, the time it rang, what it said, and whether you tapped
  it, pushed it back or paused it. It stays in the app's own storage on your phone, is never sent
  anywhere and is not in your backups.
- The one way anything about it leaves the phone is inside a bug report email that you read and
  send yourself: whether the reminder is on, and four counts.

**Starting with your phone (Android).** A restart clears every scheduled alarm. Bati asks to be
told when your phone has started, so it can schedule the next reminder again. Nothing else runs at
that moment, and nothing at all if the reminder is off.

**Internet.** For the map, the version check and device sync, each only while its own switch is on
in Settings. What each request reveals is in its section above.

**Network state.** Whether you are online, and over what kind of connection. The map library asks
so it can stop requesting tiles when there is nothing to request them over. It reports no
identity, no network name and no location, and it only makes sense because of the Internet
permission above. Bati deliberately does *not* take the neighbouring Wi-Fi permission, which would
name the networks around you, and a network name is a location by another route.

**Photos (optional).**

- *Hero avatar.* If you choose a photo as your avatar, the app reads that one image from your
  library and keeps a pointer to it on your device. The image itself is never copied or sent.
- *Exercises, quests, adventures and bosses you made.* If you give one a photo (as its cover or
  its picture), the app shrinks it and stores it in the database like the rest of your data. So it
  travels with your backups and an encrypted sync.
- *Shared files.* A photo also travels in a quest or adventure file when you share one, or in a
  pack of several of the things you made. Such a file holds that quest or adventure (its cover
  photo included), its quests, the exercises you made for them, the boss you made for the
  adventure (its name, its lines and its pictures) and their photos as they are stored. It holds
  nothing else: not your name, not your history. Before an adventure file leaves, Bati says how
  many photos it holds, the boss's included. The editor reminds you not to use a photo of someone
  without their consent. The file goes only where you send it from your phone's share sheet, and
  it is not encrypted.
- *Journal photos.* Photos you add to a session or an outing in the Journal (three at most) are
  shrunk the same way. The re-encoding removes the location and camera data the original carried.
  They leave the phone only in a backup you make, an encrypted sync, or a share you choose.
- *Picker.* Photos are chosen in Android's own photo picker. The app asks for no storage
  permission and sees only the images you pick. Without a photo, the app works normally with the
  built-in images.

**Home-screen widget (Android, optional).** The flame widget reads your flame from the same
on-device database.

**Biometrics (optional).** Used for one thing: showing your twelve backup recovery words again,
behind your fingerprint. Android runs the check. Bati never sees your fingerprint, only whether it
matched. Nothing else in the app asks for it, and every backup opens with its password without it.

**Camera (optional).** Used only when you open the duo challenge's scanner, to read a companion's
code on the screen in front of you. The picture is read on your phone, line by line, and never
kept or sent. Bati asks for it at that moment, not before. A link works without it.

**Health Connect, write exercise sessions, distance and route (optional, off by default).** If you
turn it on in Settings > Devices and health data, Bati writes each session and outing you finish on
this phone to Health Connect, Android's health store on the phone. It writes the quest's name,
when it started and ended, the reps you did and, for an outing (a walk, a run, a ride), its
distance.

- A second switch under it, "With the GPS route", is also off by default. It adds an outing's route
  (where you went, point by point, with the time) to the outings sent from then on. Turning it off
  does not remove routes already sent.
- Sessions from before you turned it on, including those that reached this phone from your other
  devices through sync, are sent only if you ask, from the same screen.
- It happens on the phone, between two apps, and nothing is sent anywhere. The apps you allow in
  Health Connect can read these records. Which ones is your choice, in Health Connect.
- Bati asks for three permissions, all of them to write: exercise sessions and distance when you
  turn the switch on, exercise routes only when you turn the route on.
- Bati reads nothing from Health Connect: no heart rate, no steps, no weight, no calories, no
  elevation, no speed.
- Turning it off stops the writing. What is already written stays in Health Connect, where you can
  delete it.
- On a phone where Health Connect can be installed or updated (Android 9 to 13), the setting is a
  link to its page in the app store. Where it cannot, the setting does not appear.

## Crash reports

If Bati crashes, it writes the error and its stack trace **to your device only**. When a feature
fails without crashing (a backup that could not be written, say), the error message is kept the
same way. That message may include the name of a folder or file you chose, or the address of your
sync server.

Nothing is transmitted automatically. If you want to help fix a crash, Settings has a "Report a
bug" action that opens **your own email app** with the report filled in. You can read it, edit it
or delete it before sending. If you never send it, it never leaves your phone. Reports you do send
are used only to fix the bug and are not shared onward.

## Pictures you share

A recap, an outing card or the year in review can be shared as a picture. Bati draws it on your
phone from your own data (a route map included, with its OpenStreetMap credit) and hands it to
your phone's share sheet. Bati sends it nowhere itself, and it goes only where you choose to send
it. Once it has left, whoever receives it keeps it, and what they do with it is up to them.

## Playing with a companion

The duo challenge uses messages **you send yourself**: a link through your own messaging app, or a
code scanned face to face. There is no server and no account.

- **What a message carries,** for one week: how many counted sessions you did each day, your weekly
  goal, and whether a pause touched the week. It is sealed so that only that one companion can open
  it.
- **What it never carries:** a name, a weight, a heart rate, a trace or any free text. The format
  has no room for them.
- **Who sees it on the way:** whoever carries the message (your messaging app) sees that two links
  concern the same pair and the same week, and nothing of what is in them.
- **What your companion sends you** stays in the on-device database, and in your encrypted sync if
  you use one. A plaintext backup keeps only the weeks the boss fell, without what your companion
  said and without your companions.
- **Unlinking** a companion erases what they sent you and keeps your count.
- **The name you give a companion** is yours, like a contact, and never leaves your phone.

## Children

Bati is for people aged 16 and over and is not directed at anyone younger. It collects no personal
data from anyone, of any age.

## Your rights

Because Bati holds no data about you, there is nothing for us to export, correct or delete on your
behalf. You hold all of it. Either backup row in Settings hands you the whole database as a file,
and uninstalling the app erases every record it made on the phone. Copies you asked for stay where
you put them: your phone's own backup, files you saved, and the sync folder on your server. You
delete each of those where it is.

## Changes

If this policy changes, the updated version is published at this URL with a new date. The change
that would matter most is a new network destination, and it would get its own section. So far:
the map, the version check (added on 20 September 2026) and device sync (added on 25 September
2026).

## Contact

Questions about this policy, and anything else (a bug, an idea, a feature you wish existed):
**<contact@getbati.app>**

</div>

<div lang="fr" markdown="1">

# Politique de confidentialité de Bati

**Dernière mise à jour : 24 décembre 2026**

## En bref

Bati est une application d'entraînement qui fonctionne d'abord hors ligne. Elle n'a ni compte, ni
serveur à nous, ni analytics. Cette page existe parce que les deux stores exigent une URL de
politique de confidentialité.

> **Bati ne collecte rien sur vous. Ce que vous enregistrez dans l'application reste sur votre
> téléphone, sauf si vous l'envoyez vous-même.**
>
> Il y a trois exceptions. Les trois sont désactivées par défaut, et chacune a son propre
> interrupteur dans les réglages :
>
> 1. **La carte derrière une sortie.** Elle dit à un hébergeur de cartes à peu près où vous allez.
> 2. **Une vérification quotidienne d'une version plus récente.** Elle interroge GitHub.
> 3. **La synchronisation des appareils.** Elle envoie votre historique, chiffré sur le téléphone,
>    vers un serveur que vous choisissez. Le serveur ne peut pas le lire.

Chacune est expliquée plus bas, dans sa propre section.

## Ce qui est stocké, et où

Bati stocke tout ce que vous enregistrez : séances, séries, répétitions, temps de gainage, quêtes,
aventures, boss que vous avez créés, village, hauts faits, flamme, serment, avatar et réglages. Il
stocke aussi les photos que vous donnez à un exercice, une quête, une aventure ou un boss, et les
points GPS et relevés de pression d'une sortie. Tout est écrit dans une **base SQLite située dans le
stockage privé de l'application, sur votre appareil**.

- À partir des points GPS de vos courses, l'application calcule aussi vos meilleurs temps sur 1, 5
  et 10 km et, seulement si vous comptez une course de 12 minutes comme test, une VO2max estimée.
  C'est une estimation de forme, pas une mesure médicale. Les deux sont calculés sur le téléphone,
  suivent vos sauvegardes et la synchronisation chiffrée comme le reste, et ne sont jamais envoyés à
  Connexion Santé.
- Rien n'est envoyé chez nous ni partagé avec qui que ce soit. Les données ne quittent le téléphone
  que dans une sauvegarde que vous faites, une synchronisation que vous activez, ou un fichier de
  quête ou d'aventure que vous partagez, décrits plus bas. Une synchronisation est toujours
  chiffrée sur le téléphone avant de partir.
- Nous ne pouvons pas les lire. Il n'existe aucun serveur pour cela.
- Une séance peut noter que vous l'avez arrêtée à cause d'une douleur. Seule la raison est notée :
  ni où, ni combien. Elle reste avec le reste de votre journal, et Bati ne l'envoie jamais à un
  autre joueur.
- **La sauvegarde de votre téléphone peut les emporter.** Android sauvegarde de lui-même les
  données des applications : la sauvegarde Google sur la plupart des téléphones, Seedvault sur
  LineageOS, /e/OS et GrapheneOS, ou un transfert par câble ou sans fil vers un nouveau téléphone.
  Bati laisse le système prendre cette base, si bien qu'un nouveau téléphone retrouve votre héros
  sans que vous ayez rien à faire. Cette copie est faite et gardée par le système de votre
  téléphone, selon ses propres conditions, pas par Bati. Celle de Google est chiffrée de bout en
  bout avec votre verrouillage d'écran depuis Android 9. Vous pouvez la désactiver dans les
  réglages du téléphone, rubrique Sauvegarde.
- Désinstaller l'application supprime tout du téléphone. Deux choses peuvent rester : la
  sauvegarde du système, si elle est activée, et les fichiers que vous avez exportés vous-même.

## Les sauvegardes que vous faites

Les réglages proposent trois façons d'écrire cette base dans un fichier :

- **Enregistrer un fichier** ouvre l'écran « Enregistrer sous » d'Android. Vous nommez le fichier et
  vous choisissez où il va (cet appareil, Téléchargements, une application de nuage installée, une
  clé USB). Un petit lien à côté, **Envoyer à une autre app**, remet plutôt le fichier au partage de
  votre système.
- **Sauvegarde automatique** écrit dans un dossier que vous choisissez une fois. Elle écrit ensuite
  de nouveau toute seule, une fois par jour et avant chaque mise à jour de l'application.

Ce que ces fichiers deviennent ensuite ne dépend que de vous. L'application ne les envoie nulle
part et n'en a aucun moyen.

- **Le fichier n'est pas chiffré, sauf si vous le demandez.** Sans chiffrement, quiconque l'ouvre
  peut lire votre historique d'entraînement. Rangez-le comme une photo personnelle.
- **Chiffrer mes sauvegardes** scelle chaque sauvegarde écrite ensuite par l'application
  (AES-256-GCM). La clé ne s'ouvre qu'avec un mot de passe que vous choisissez ou avec douze mots
  de récupération que l'application vous montre une seule fois. La clé reste sur votre téléphone,
  dans le stockage protégé d'Android, et n'entre pas dans la sauvegarde du téléphone. Sans le mot
  de passe ni les douze mots, personne ne peut ouvrir ces fichiers ni les récupérer pour vous :
  il n'en existe aucune copie ailleurs que chez vous. Sur un téléphone où une empreinte est
  configurée, les douze mots sont aussi gardés derrière elle, pour pouvoir les revoir.
- **Restaurer remplace tout.** Importer une sauvegarde échange le contenu de l'application contre
  le fichier que vous fournissez. La base que vous aviez est conservée sur l'appareil comme copie
  de secours, dans le même stockage privé, jusqu'à la restauration suivante.
- **La sauvegarde automatique est désactivée tant que vous ne l'activez pas.** L'activer, c'est
  choisir le dossier vous-même : l'application ne peut écrire nulle part où vous ne l'avez pas
  envoyée. Elle écrit au plus une fois par jour à l'ouverture, et avant une mise à jour,
  uniquement dans ce dossier. Elle y garde les cinq fichiers les plus récents et supprime les plus
  anciens qu'elle a elle-même écrits, rien d'autre. Les réglages affichent le dossier utilisé. L'arrêter tient en une
  pression, et les fichiers déjà écrits restent où ils sont, car ils sont à vous.
- Si le dossier choisi devient indisponible (carte retirée, dossier supprimé, autorisation
  révoquée), Bati s'arrête et la ligne des réglages repasse sur **Désactivée**.
- **Cela reste local.** Le dossier que vous choisissez peut appartenir à une application de cloud.
  Nextcloud apparaît dans le sélecteur de dossier d'Android, et un dossier que Syncthing garde
  synchronisé est un dossier ordinaire. Si vous en choisissez un, cette application synchronise le
  fichier selon sa propre politique de confidentialité. Bati n'apprend rien du dossier au-delà d'y
  écrire, et n'envoie jamais ces fichiers elle-même. Son seul envoi est la synchronisation des
  appareils, décrite plus bas, et seulement de fichiers scellés sur le téléphone.

## Ce que Bati ne fait jamais

- Aucun compte utilisateur, aucune inscription, aucune adresse e-mail requise.
- Aucune analytics, aucune télémétrie, aucun SDK de rapport de crash, aucune publicité, aucun
  identifiant de suivi.
- Aucun SDK tiers qui collecte des données.
- Aucun envoi de vos données chez nous, jamais, et aucun envoi que quelqu'un d'autre puisse lire.
  Le seul envoi possible est la synchronisation des appareils, scellée sur votre téléphone avant de
  partir, vers un serveur que vous choisissez.
- Les requêtes réseau que l'application peut faire sont les trois décrites plus bas. Chacune
  attend son propre interrupteur dans les réglages, et chaque section dit ce que la requête
  révèle.

## La carte

**Ce que c'est.** Une sortie (marche, course, vélo) enregistre le terrain parcouru, pour que
l'application puisse vous dire la distance. Ces points restent dans la base de votre téléphone,
comme le reste. Les dessiner sur une carte demande une carte.

**Désactivée par défaut.** Une installation neuve dessine le trajet comme un trait sur le fond
sombre de l'application, et ne demande rien. Les réglages ont un interrupteur pour la carte.
Activez-le et Bati demande à **`tiles.openfreemap.org`** des tuiles, les carrés d'image qui
composent une carte. C'est la première des trois destinations réseau de l'application.
[OpenFreeMap](https://openfreemap.org) sert des données OpenStreetMap, gratuitement, sans clé et
sans inscription.

**Quand elle demande.** La carte est dessinée sous vous pendant qu'une sortie est en cours, sous le
trajet entier sur son récap, et une fois de plus en image fixe du trajet pour le journal et l'écran
de partage. Cette image est demandée la première fois qu'une ligne en a besoin, parfois longtemps
après la sortie (un historique synchronisé depuis un autre appareil, un journal remonté d'un an).

**Ce que la demande révèle.** Les tuiles demandées sont celles autour de vous pendant que vous
avancez, puis celles qui couvrent la sortie. L'hébergeur apprend donc à peu près où vous êtes au
fil du trajet, avec l'adresse IP de votre appareil et l'heure. C'est une information de
localisation approximative qui sort de votre téléphone, pendant la sortie et pas seulement après.

**Ce qu'elle ne révèle pas.** Le tracé au mètre près, votre allure, votre entraînement, ni rien
d'autre dans la base. L'hébergeur apprend la zone et à peu près quand vous l'avez traversée, jamais
la ligne que vous y avez tracée. Rien de la base ne part avec la demande.

**La désactiver.** Désactivez-la et les deux cartes reviennent au fond uni. Dans les deux sens,
c'est une pression. Tant que vous n'activez pas la carte, aucune tuile n'est demandée et
l'application ne touche pas du tout au réseau, sortie ou non.

**Pourquoi la liste des hôtes reste courte.** Une règle de lint dans le dépôt
([`.biome/plugins/noJsNetwork.grit`](https://github.com/Guiforge/bati/blob/main/.biome/plugins/noJsNetwork.grit))
rejette tout appel réseau écrit dans le code de l'application (`fetch`, `XMLHttpRequest`,
`WebSocket`, `EventSource`, `sendBeacon`, et les transferts de fichiers natifs). Les seules
exceptions sont les deux modules qui font la vérification de version et la synchronisation décrites
plus bas. La compilation échoue donc avant qu'une autre destination puisse être ajoutée
discrètement. La bibliothèque de carte fait ses requêtes nativement, sous cette ligne.

## La vérification de version

**Ce que c'est.** F-Droid et le Play Store remarquent la sortie d'une nouvelle version et vous le
disent. Une copie installée à la main depuis un APK n'a personne pour l'en informer, et peut rester
un an en arrière sans le savoir. Pour ces copies, les réglages ont un second interrupteur,
**Chercher les mises à jour**.

**Désactivée par défaut.** Activée, Bati demande une fois par jour à **`api.github.com`** si une
version plus récente est parue. Elle pose une carte sur l'accueil quand la réponse est oui.

**Ce que la demande révèle.** L'adresse IP de votre appareil et l'heure. C'est ce que GitHub
apprend de quiconque ouvre la page des versions dans un navigateur. La demande ne porte aucun
compte, aucun identifiant, aucun nom d'appareil, et rien de la base de données.

**Ce qu'elle ne fait pas.** Elle ne télécharge, n'installe et n'exécute rien. La carte ouvre la page
des versions dans votre propre navigateur, et la suite vous appartient.

**La désactiver.** Elle s'arrête aussitôt. Laissée désactivée, aucune requête n'est jamais faite.

## Synchroniser vos appareils

**Ce que c'est.** Un téléphone et une tablette, ou un ancien téléphone et un nouveau, peuvent
partager un même héros. Les réglages ont un troisième interrupteur, **Synchroniser mes appareils**.
Il ne fonctionne qu'avec **Chiffrer mes sauvegardes** activé, et refuse de démarrer sinon.

**Désactivée par défaut.** Une fois activée, vous choisissez **un serveur à vous qui parle
WebDAV**.

- Avec **Nextcloud**, vous saisissez son adresse et vous vous connectez sur la page de ce serveur,
  dans votre navigateur. Bati ne voit jamais votre mot de passe Nextcloud. Le serveur remet à
  l'application un mot de passe d'application distinct, que vous pouvez révoquer à tout moment
  (Nextcloud, Paramètres, Sécurité).
- Avec **tout autre serveur WebDAV** (kDrive, Koofr, un NAS, ou Round Sync qui sert un autre cloud
  depuis votre téléphone), vous saisissez son adresse, un identifiant et un mot de passe
  d'application.

Ensuite, à chaque ouverture de l'application et quand vous le demandez, chacun de vos appareils
envoie son historique complet dans un dossier `Bati` de ce serveur. Il lit aussi les fichiers des
autres appareils, pour vous dire si l'un d'eux est en avance.

- **Ce qui quitte le téléphone :** un fichier par appareil, chiffré sur le téléphone avec votre clé
  de sauvegarde (AES-256-GCM) avant l'envoi. Le serveur stocke des octets qu'il ne peut pas lire.
  Le nom du fichier dit seulement que c'est un fichier Bati et quelle installation l'a écrit, par
  un identifiant aléatoire.
- **Ce que le serveur apprend :** votre adresse IP ; le moment où chaque appareil ouvre
  l'application et lit les fichiers des autres ; combien d'appareils vous synchronisez et la taille
  de chaque fichier ; et, sur Nextcloud, une application connectée nommée « Bati (Android) ». C'est
  ce qu'il apprendrait de n'importe quel fichier que vous y déposeriez vous-même. Il n'apprend rien
  du contenu des fichiers.
- **Où vit la connexion :** le mot de passe d'application, de Nextcloud ou d'un autre serveur, est
  gardé dans le stockage protégé d'Android sur cet appareil seulement. Il n'est jamais dans la base
  ni dans une sauvegarde.
- **Qui est ce serveur :** le vôtre, ou celui du prestataire que vous avez choisi. Nous n'en
  exploitons aucun, et le fichier ne va nulle part ailleurs.
- **HTTPS, sauf une exception.** Tout serveur est joint en HTTPS, sauf un serveur sur le téléphone
  lui-même (`localhost`), comme Round Sync, dont le trafic ne quitte jamais l'appareil.
- **Aucun serveur : un dossier.** Vous pouvez aussi choisir un dossier de votre téléphone que
  Syncthing (ou une autre application de synchronisation de dossiers de votre choix) garde
  d'accord avec vos autres appareils. Bati ne fait alors aucune requête réseau pour la
  synchronisation. Il écrit son fichier chiffré dans ce dossier et lit ceux des autres appareils.
  Ce qui les transporte entre vos appareils est cette application, selon ses propres conditions.
- **Seulement en Wi-Fi,** si vous l'activez dans la fiche de synchronisation : la synchronisation
  au lancement attend le Wi-Fi au lieu d'envoyer votre historique par les données mobiles.
  « Synchroniser maintenant » s'exécute toujours.
- **La désactiver** sur un appareil l'arrête aussitôt et efface le mot de passe d'application sur
  cet appareil. Sur Nextcloud, Bati demande aussi au serveur de le révoquer. Sur tout autre
  serveur, le mot de passe reste valable jusqu'à ce que vous le supprimiez là-bas, et l'application
  le dit. Les fichiers déjà sur votre serveur sont à vous et y restent jusqu'à ce que vous les
  supprimiez.

## Permissions, et pourquoi

**Position, précise et approximative (facultatif).** Utilisée pour une seule chose : mesurer le
terrain parcouru pendant une sortie. L'application lit votre position tant que la sortie dure et
s'arrête à la fin de la séance. Les points sont écrits dans la base locale. Ils ne quittent le
téléphone que dans une synchronisation chiffrée ou une sauvegarde que vous faites. Refusez-la, ou
ne partez jamais en sortie, et le reste de l'application ne change pas. Android exige que la
permission approximative soit demandée avec la précise. Seule la précise est réellement lue, parce
qu'une position approximative ne mesure pas une course.

**Pression de l'air (sans permission).** Pendant une sortie, sur un téléphone équipé d'un
baromètre, l'application lit la pression de l'air pour mesurer le dénivelé gravi, plus finement que
l'altitude GPS. Les relevés sont stockés avec les points de la sortie et les suivent : dans vos
sauvegardes et une synchronisation chiffrée, nulle part ailleurs. Android ne demande aucune
permission pour ce capteur, c'est donc écrit ici.

**Fonctionner écran éteint (Android).** Une sortie maintient un service de premier plan et un wake
lock pour que la trace ne s'arrête pas quand le téléphone s'endort dans une poche. C'est à cela que
sert la notification permanente pendant une sortie : une application qui suit votre position doit
le dire, à l'écran, du début à la fin.

**Notifications (facultatif).** Demandées quand vous activez le rappel d'entraînement, dans les
réglages ou depuis la carte proposée après vos premières séances. Aussi utilisées pour la
notification de sortie ci-dessus.

- Les rappels sont programmés sur votre téléphone par Android lui-même, les jours et à l'heure que
  vous avez choisis. Il n'y a aucune notification push, donc aucun serveur ne connaît votre
  appareil.
- Pour afficher un rappel à l'heure et agir sur ses deux boutons, le téléphone garde un petit
  journal des dix derniers jours où un rappel a sonné : le jour, l'heure, ce qu'il affichait, et si
  vous l'avez touché, repoussé ou mis en pause. Il reste dans le stockage propre de l'application,
  n'est envoyé nulle part et n'entre pas dans vos sauvegardes.
- Rien n'en quitte le téléphone, sauf à l'intérieur d'un e-mail de rapport de bug que vous lisez et
  envoyez vous-même : si le rappel est activé, et quatre nombres.

**Démarrage du téléphone (Android).** Un redémarrage efface toutes les alarmes programmées. Bati
demande donc à être prévenu quand le téléphone a démarré, pour reprogrammer le prochain rappel.
Rien d'autre ne tourne à ce moment-là, et rien du tout si le rappel est désactivé.

**Internet.** Pour la carte, la vérification de version et la synchronisation des appareils,
chacune seulement tant que son interrupteur est activé dans les réglages. Ce que chaque demande
révèle est dans sa section plus haut.

**État du réseau.** Si vous êtes connecté, et par quel type de lien. La bibliothèque de carte le
demande pour cesser de réclamer des tuiles quand il n'y a rien pour les transporter. Elle n'en tire
aucune identité, aucun nom de réseau et aucune position, et cela n'a de sens que grâce à la
permission Internet ci-dessus. Bati refuse délibérément la permission Wi-Fi voisine, qui nommerait
les réseaux autour de vous : un nom de réseau est une position par un autre chemin.

**Photos (facultatif).**

- *Avatar du héros.* Si vous choisissez une photo comme avatar, l'application lit cette image dans
  votre galerie et garde un lien vers elle sur votre appareil. L'image elle-même n'est jamais
  copiée ni envoyée.
- *Exercices, quêtes, aventures et boss que vous avez créés.* Si vous leur donnez une photo (comme
  couverture ou comme image), l'application la réduit et la stocke dans la base comme le reste de
  vos données. Elle voyage donc avec vos sauvegardes et une synchronisation chiffrée.
- *Fichiers partagés.* Une photo voyage aussi dans un fichier de quête ou d'aventure quand vous en
  partagez un, ou dans un lot de plusieurs de ces éléments. Un tel fichier contient cette quête ou
  cette aventure (photo de couverture comprise), ses quêtes, les exercices que vous avez créés pour
  elles, le boss que vous avez créé pour l'aventure (son nom, ses répliques et ses images) et leurs
  photos telles qu'elles sont enregistrées. Il ne contient rien d'autre : ni votre nom, ni votre
  historique. Avant qu'un fichier d'aventure parte, Bati dit combien de photos il contient, celles
  du boss comprises. L'éditeur rappelle de ne pas utiliser la photo de quelqu'un sans son accord.
  Le fichier ne va que là où vous l'envoyez depuis le partage de votre téléphone, et il n'est pas
  chiffré.
- *Photos du Journal.* Les photos que vous ajoutez à une séance ou à une sortie dans le Journal
  (trois au plus) sont réduites de la même façon. Le réencodage retire la position et les données
  de l'appareil photo de l'original. Elles ne quittent le téléphone que dans une sauvegarde que vous
  faites, une synchronisation chiffrée, ou un partage que vous choisissez.
- *Sélecteur.* Les photos se choisissent dans le sélecteur photo d'Android. L'application ne
  demande aucune autorisation de stockage et ne voit que les images que vous choisissez. Sans photo,
  l'application fonctionne normalement avec les images intégrées.

**Widget d'écran d'accueil (Android, facultatif).** Le widget de flamme lit votre flamme dans la
même base locale.

**Biométrie (facultatif).** Pour une seule chose : réafficher vos douze mots de récupération de
sauvegarde, derrière votre empreinte. Android fait la vérification. Bati ne voit jamais votre
empreinte, seulement si elle correspond. Rien d'autre dans l'application ne la demande, et chaque
sauvegarde s'ouvre avec son mot de passe sans elle.

**Caméra (facultatif).** Seulement quand vous ouvrez le scanner du défi à deux, pour lire le code
d'un compagnon sur l'écran devant vous. L'image est lue sur votre téléphone, ligne par ligne, et
n'est jamais gardée ni envoyée. Bati la demande à ce moment-là, pas avant. Un lien marche sans
elle.

**Connexion Santé, écrire des séances d'exercice, la distance et le parcours (facultatif,
désactivé par défaut).** Si vous l'activez dans Réglages > Appareils et données santé, Bati écrit
chaque séance et chaque sortie terminée sur ce téléphone dans Connexion Santé, l'espace santé
d'Android sur le téléphone. Il écrit le nom de la quête, son début et sa fin, les répétitions
faites et, pour une sortie (marche, course, vélo), sa distance.

- Un second interrupteur en dessous, « Avec le parcours GPS », est lui aussi désactivé par défaut.
  Il ajoute le parcours d'une sortie (où vous êtes passé, point par point, avec l'heure) aux
  sorties envoyées à partir de ce moment. Le désactiver ne retire pas les parcours déjà envoyés.
- Les séances antérieures à l'activation, y compris celles arrivées sur ce téléphone depuis vos
  autres appareils par la synchronisation, ne sont envoyées que si vous le demandez, depuis le même
  écran.
- Cela se passe sur le téléphone, entre deux applications, et rien n'est envoyé nulle part. Les
  applications que vous autorisez dans Connexion Santé peuvent lire ces données. Lesquelles, c'est
  vous qui le choisissez, dans Connexion Santé.
- Bati demande trois autorisations, toutes en écriture : les séances d'exercice et la distance
  quand vous activez l'option, les parcours seulement quand vous activez le parcours.
- Bati ne lit rien dans Connexion Santé : ni fréquence cardiaque, ni pas, ni poids, ni calories, ni
  dénivelé, ni vitesse.
- Désactiver l'option arrête l'écriture. Ce qui est déjà écrit reste dans Connexion Santé, où vous
  pouvez le supprimer.
- Sur un téléphone où Connexion Santé peut être installée ou mise à jour (Android 9 à 13), le
  réglage est un lien vers sa page dans la boutique d'applications. Là où elle ne peut pas l'être,
  le réglage n'apparaît pas.

## Rapports de crash

En cas de plantage, Bati écrit l'erreur et sa trace **uniquement sur votre appareil**. Quand une
fonction échoue sans plantage (une sauvegarde impossible à écrire, par exemple), le message d'erreur
est conservé de la même façon. Ce message peut contenir le nom d'un dossier ou d'un fichier que vous
avez choisi, ou l'adresse de votre serveur de synchronisation.

Rien n'est transmis automatiquement. Si vous souhaitez aider à corriger un bug, les réglages
proposent « Signaler un bug », qui ouvre **votre propre application e-mail** avec le rapport
pré-rempli. Vous pouvez le lire, le modifier ou le supprimer avant l'envoi. Si vous ne l'envoyez
jamais, il ne quitte jamais votre téléphone. Les rapports que vous envoyez servent uniquement à
corriger le bug et ne sont transmis à personne.

## Images que vous partagez

Un bilan, une carte de sortie ou le bilan de l'année peuvent se partager sous forme d'image. Bati la
dessine sur votre téléphone à partir de vos propres données (carte du tracé comprise, avec son
crédit OpenStreetMap) et la remet au partage de votre téléphone. Bati ne l'envoie nulle part
lui-même, et elle ne va que là où vous décidez de l'envoyer. Une fois partie, la personne qui la
reçoit la garde, et ce qu'elle en fait ne dépend que d'elle.

## Jouer avec un compagnon

Le défi à deux passe par des messages **que vous envoyez vous-même** : un lien par votre propre
messagerie, ou un code scanné en face à face. Il n'y a ni serveur ni compte.

- **Ce qu'un message porte,** pour une semaine : combien de séances comptées vous avez faites
  chaque jour, votre objectif de la semaine, et si une pause l'a touchée. Il est scellé pour que ce
  seul compagnon puisse l'ouvrir.
- **Ce qu'il ne porte jamais :** un nom, un poids, un pouls, une trace ni aucun texte libre. Le
  format n'a pas de place pour cela.
- **Qui le voit en chemin :** la personne ou l'application qui transporte le message (votre
  messagerie) voit que deux liens concernent la même paire et la même semaine, et rien de ce qu'ils
  contiennent.
- **Ce que votre compagnon vous envoie** reste dans la base de votre téléphone, et dans votre
  synchronisation chiffrée si vous en avez une. Une sauvegarde en clair ne garde que les semaines
  où le boss est tombé, sans ce qu'a dit votre compagnon et sans vos compagnons.
- **Délier** un compagnon efface ce qu'il vous a envoyé et garde votre décompte.
- **Le nom que vous donnez à un compagnon** est à vous, comme un contact, et ne quitte jamais votre
  téléphone.

## Enfants

Bati s'adresse aux personnes de 16 ans et plus et ne vise personne de plus jeune. Elle ne collecte
aucune donnée personnelle, quel que soit l'âge.

## Vos droits

Comme Bati ne détient aucune donnée vous concernant, nous n'avons rien à exporter, corriger ou
supprimer pour vous. Vous détenez tout. L'une ou l'autre ligne de sauvegarde, dans les réglages,
vous remet la base entière sous forme de fichier, et désinstaller l'application efface du téléphone
chaque enregistrement qu'elle a produit. Les copies que vous avez demandées restent où vous les avez
mises : la sauvegarde de votre téléphone, les fichiers enregistrés, et le dossier de synchronisation
sur votre serveur. Vous supprimez chacune là où elle se trouve.

## Modifications

Si cette politique change, la version à jour est publiée à cette URL avec une nouvelle date. Le
changement qui compterait le plus est une nouvelle destination réseau, et elle aurait sa propre
section. À ce jour : la carte, la vérification de version (ajoutée le 20 septembre 2026) et la
synchronisation des appareils (ajoutée le 25 septembre 2026).

## Contact

Questions sur cette politique, et tout le reste (un bug, une idée, une fonctionnalité qui vous
manque) : **<contact@getbati.app>**

</div>
