# Ett ord om dagen — un mot suédois par jour

Petit site statique pour apprendre le suédois : chaque jour à **00:00, heure de Stockholm**, un nouveau mot apparaît avec sa traduction française, sa prononciation (transcription + lecture audio) et une phrase d'exemple traduite.

- 365 mots, du **1er décembre 2026** (jour 1) au **30 novembre 2027** (jour 365).
- Avant le lancement : compte à rebours jusqu'au premier mot.
- Après le jour 365 : message de fin et récapitulatif des 365 mots.
- HTML + CSS + JavaScript vanilla, sans framework ni build : fonctionne tel quel sur GitHub Pages.

## Fichiers

| Fichier | Rôle |
| --- | --- |
| `index.html` | La page |
| `style.css` | Le style (mode sombre automatique, mobile d'abord) |
| `app.js` | La logique : lecture du CSV, calcul du jour à Stockholm, compte à rebours, synthèse vocale |
| `data/words.csv` | La « base de données » des 365 mots |
| `scripts/validate_words.py` | Script de vérification du CSV |
| `scripts/generate_audio.py` | Génère les fichiers audio de la voix suédoise (facultatif) |
| `audio/` | Fichiers MP3 générés (facultatif) |
| `.nojekyll` | Demande à GitHub Pages de servir les fichiers tels quels |

## Tester en local

Le site charge `data/words.csv` avec `fetch()`, ce qui ne marche pas en ouvrant `index.html` directement (`file://`). Il faut un petit serveur :

```bash
cd chemin/vers/le/dossier
python3 -m http.server 8000
```

Puis ouvrir <http://localhost:8000/>.

### Simuler une date

Ajoutez `?date=AAAA-MM-JJ` à l'adresse. L'heure actuelle de Stockholm est conservée et l'horloge continue de tourner. Un bandeau jaune rappelle que la date est simulée.

| Adresse | Ce qu'on doit voir |
| --- | --- |
| `http://localhost:8000/?date=2026-11-20` | Avant le lancement : compte à rebours jusqu'au 1er décembre |
| `http://localhost:8000/?date=2026-12-01` | Jour 1 / 365 (*hej*) |
| `http://localhost:8000/?date=2027-03-31` | Jour 121 / 365, 120 mots précédents |
| `http://localhost:8000/?date=2027-11-30` | Jour 365 / 365, « Dernier mot — fin dans » |
| `http://localhost:8000/?date=2027-12-01` | Message de fin + récapitulatif des 365 mots |

On peut aussi préciser l'heure (heure de Stockholm), pratique pour vérifier le passage à minuit ou le changement d'heure :

- `?date=2027-03-27T23:59:50` : le mot change 10 secondes plus tard, sans recharger la page ; la journée du 28 mars ne dure que 23 h (passage à l'heure d'été), donc le compte à rebours repart de `23:00:00`.
- `?date=2027-10-30T23:59:50` : la journée du 31 octobre dure 25 h (retour à l'heure d'hiver), donc le compte à rebours repart de `25:00:00`.

Pour revenir à la vraie date, cliquez sur « Revenir à aujourd'hui » dans le bandeau, ou retirez le paramètre.

## Déployer sur GitHub Pages

1. Créez un dépôt sur GitHub, puis poussez-y le contenu de ce dossier (branche `main`, fichiers à la racine) :
   ```bash
   git add .
   git commit -m "Site Ett ord om dagen"
   git remote add origin https://github.com/<utilisateur>/<depot>.git
   git push -u origin main
   ```
2. Sur GitHub, ouvrez **Settings > Pages**.
3. Dans **Build and deployment**, choisissez **Source : Deploy from a branch**, puis **Branch : `main`** et le dossier **`/ (root)`**. Cliquez sur **Save**.
4. Après une minute environ, le site est en ligne à l'adresse `https://<utilisateur>.github.io/<depot>/`.

Tous les chemins sont relatifs, le site fonctionne donc aussi dans ce sous-dossier `/<depot>/`. Le fichier `.nojekyll` désactive le traitement Jekyll de GitHub : les fichiers sont servis tels quels.

## Modifier un mot

Ouvrez `data/words.csv` dans un éditeur de texte (ou un tableur qui enregistre en **CSV UTF-8**, séparateur virgule). Chaque ligne correspond à un jour :

```
day,swedish,french,pronunciation,type,example_sv,example_fr
2,tack,merci,TAK,interjection,Tack så mycket för hjälpen!,Merci beaucoup pour l'aide !
```

| Colonne | Contenu |
| --- | --- |
| `day` | Numéro du jour, de 1 à 365 (jour 1 = 1er décembre 2026) |
| `swedish` | Le mot : avec l'article pour les noms (`en dag`, `ett år`), avec `att` pour les verbes (`att äta`). Indénombrables : `mat (en)` ; pluriel seul : `pengar (pl.)` |
| `french` | Traduction (sens principal, éventuellement deux sens séparés par une virgule) |
| `pronunciation` | Prononciation approximative pour francophones (voir ci-dessous) |
| `type` | `nom`, `verbe`, `adjectif`, `adverbe`, `pronom`, `préposition`, `conjonction`, `interjection`, `numéral` ou `déterminant` |
| `example_sv` | Phrase d'exemple courte en suédois |
| `example_fr` | Sa traduction |

Règles d'écriture du CSV :

- Si un champ contient une **virgule**, entourez-le de guillemets : `"salut, bonjour"`.
- Si un champ contient un **guillemet**, doublez-le et entourez le champ de guillemets : `"Vad betyder ""fika"" på franska?"`.
- Pour échanger deux mots de jour, échangez les lignes mais gardez la colonne `day` dans l'ordre 1, 2, 3…

Vérifiez ensuite le fichier :

```bash
python3 scripts/validate_words.py
```

Le script vérifie qu'il y a exactement 365 lignes, des jours de 1 à 365 sans trou, aucun doublon, aucun champ vide, un CSV bien formé, un type connu, et la forme `en/ett …` des noms et `att …` des verbes. Il affiche `OK` ou la liste des erreurs avec leur numéro de ligne.

Le CSV est rechargé à chaque visite (`cache: no-cache`) : une modification poussée sur `main` est visible dès que GitHub Pages a redéployé le site.

## Prononciation

La transcription est une approximation lisible par un francophone, pas de l'API :

- **MAJUSCULES** = syllabe accentuée (`at VÂ-ra`) ;
- `â` = a long et sombre, `ô` = å, `è` = ä, `eu` = ö, `ou` = o long, `u` = u / y suédois ;
- `y` = « y » de *yeux* (le j suédois, `hej` → `HÈY`) ;
- `ch` = son chuinté (sj, tj, k ou sk devant voyelle douce : `sju` → `CHU`, `köpa` → `CHEU-pa`).

### Voix suédoise enregistrée (recommandé)

Sur beaucoup de téléphones (notamment Firefox sur Android), la synthèse vocale du navigateur lit le suédois avec une voix anglaise, ou pas du tout. Pour que tout le monde entende la même voix suédoise, le site peut jouer des fichiers MP3 pré-générés, rangés dans `audio/` :

```bash
python3 -m venv .venv-audio
.venv-audio/bin/pip install piper-tts lameenc
.venv-audio/bin/python -m piper.download_voices sv_SE-nst-medium --download-dir voices
.venv-audio/bin/python scripts/generate_audio.py --voice voices/sv_SE-nst-medium.onnx
```

- [Piper](https://github.com/OHF-Voice/piper1-gpl) est un moteur de synthèse vocale libre qui tourne en local. La voix `sv_SE-nst-medium` a été entraînée par KBLab (Bibliothèque nationale de Suède) sur des données CC0.
- Le script crée `audio/NNN-mot.mp3`, `audio/NNN-exemple.mp3` et `audio/manifest.json` (environ 10 Mo pour l'année). Committez le dossier `audio/`, mais pas `.venv-audio/` ni `voices/` (déjà exclus par `.gitignore`).
- Après la modification d'un mot, relancez la même commande : seuls les fichiers modifiés sont régénérés. Tant que ce n'est pas fait, le site n'utilise pas l'ancien audio, et `validate_words.py` le signale.
- Pour essayer sur quelques jours seulement : ajoutez `--only 1-10`.

Si le dossier `audio/` est absent, le site se rabat sur la synthèse vocale de l'appareil (ci-dessous).

### Synthèse vocale de l'appareil (repli)

Le bouton 🔊 utilise la synthèse vocale du navigateur (Web Speech API), uniquement avec une voix suédoise. S'il n'y en a pas sur l'appareil, les boutons sont masqués et seule la transcription écrite reste : le site ne lit jamais avec une voix d'une autre langue. Pour voir quelles voix votre appareil propose, ajoutez `?voix` à l'adresse du site.

**Pas de son sur iPhone ?** Sur iOS, la synthèse vocale est coupée par le mode silencieux, comme une sonnerie, alors que la musique et les vidéos ne le sont pas. Désactivez le mode silencieux (bouton latéral ou bouton Action) et montez le volume. Le site demande à iOS 17 et plus de traiter le son comme un média, mais ça ne suffit pas sur toutes les versions. Les fichiers audio de `audio/`, eux, sonnent même en mode silencieux. Pour avoir une voix suédoise : sur iPhone/Mac, *Réglages > Accessibilité > Contenu énoncé > Voix > Suédois* ; sur Android, installez le suédois dans les paramètres de synthèse vocale de Google ; sur Windows, ajoutez la langue suédoise (avec la voix) dans *Paramètres > Heure et langue*.

## Choix des mots

Les mots sont tirés de la **liste Kelly** pour le suédois (Språkbanken, université de Göteborg), une liste de fréquence où chaque mot a un niveau CECRL. La sélection en reprend les mots de niveau A1, et quelques A2 (vocabulaire du quotidien : *kaffe*, *buss*, *blå*, *gul*…). Elle suit globalement la fréquence, avec des ajustements pédagogiques :

- on commence par les salutations, les pronoms, les verbes et les noms de base, les nombres ;
- les mots plus abstraits ou plus nuancés viennent en fin d'année ;
- les variantes et artefacts de la liste (doublons de lemmes, vocabulaire très politique ou lié aux blogs) ont été écartés ;
- un clin d'œil : *en jul* (Noël) tombe le 24 décembre.

## Comment le jour est calculé

- La date « de Stockholm » vient de `Intl.DateTimeFormat` avec `timeZone: 'Europe/Stockholm'`, jamais de l'heure locale du navigateur : tout le monde voit le même mot au même moment, où qu'il soit.
- Numéro du jour = nombre de jours calendaires écoulés depuis le 01/12/2026 (calendrier de Stockholm) + 1.
- Le compte à rebours vise le prochain minuit à Stockholm, converti en instant UTC en tenant compte du changement d'heure. Il est recalculé à chaque seconde à partir de l'heure absolue, donc il reste juste même après une mise en veille. À zéro, le nouveau mot s'affiche sans recharger la page.
- « Mots précédents » ne liste que les jours déjà passés, jamais les mots futurs.
