# Mon outil d'organisation

Appli personnelle faite pour le téléphone, en **pôles** séparés (comme les rubriques d'une appli de paris) :
un bandeau en haut passe de l'un à l'autre, et chaque pôle a sa propre barre du bas et son menu « Plus ».

- **Accueil** : les raccourcis **+ Dépense** et **+ Idée**, les rappels, et un résumé de chaque pôle qui mène vers lui.
- **Compta** : remplace l'onglet COMPTA de l'Excel (détail ci-dessous).
- **À faire** : projets, sous-projets, listes et tâches, partagés entre toi et Claude (détail ci-dessous).

## Pôle « À faire »

- **Aujourd'hui** : le **Focus du jour** (3 tâches au plus, choisies par toi, rien d'automatique), la boîte de réception à trier, ce qui concerne Claude, puis **Mes pôles** (ventes, paris, poker, musique…), les **projets ponctuels** et les **listes**. Chaque projet montre sa couleur, son icône, sa jauge d'avancement et sa prochaine action.
- **+ Idée** (sur tous les écrans du pôle, et sur l'accueil) : un champ, Entrée pour valider. Dans un projet, l'idée y est rangée ; sinon elle va dans la boîte de réception. Coller plusieurs lignes crée plusieurs tâches.
- **À trier** : une tâche à la fois, en un tap : *ranger dans un projet*, *confier à Claude*, *un jour*, *supprimer*. « Annuler » après chaque action.
- **Projet** : couleur, icône, objectif, jauge, statut (actif, en pause, idée, terminé), sous-projets (3 niveaux au plus, teinte plus claire que le parent), tâches groupées par statut, faites repliées, « Réordonner » par boutons. Une **liste** (achats, idées cadeaux…) met en avant le coût et le lien, avec le total estimé en bas, sans aucun lien avec la compta.
- **Tâche** : statut, horizon (*maintenant*, *bientôt*, *un jour*), qui s'en occupe (*moi*, *Claude*, *les deux*) et la consigne pour Claude, sous-tâches (un niveau), et en « plus de détails » : note, échéance, coût, lien, durée.
- **Plus → Avec Claude** : retours de Claude à relire, ses propositions à accepter ou refuser, les tâches qui lui sont confiées. Claude n'écrit jamais dans tes tâches : c'est toi qui acceptes, refuses et marques « fait ».
- Au premier passage, **Bien démarrer** propose de créer d'un coup tes pôles et projets ponctuels ; tu décoches ce que tu ne veux pas.
- Pas de retard en rouge, pas de points ni de séries : seulement l'avancement.

## Pôle « Compta »

- **Accueil « Ce mois-ci »** : reste prévu, reste réel, jauges des enveloppes, prochaines échéances, gros bouton « + Dépense ».
- **Saisie en 3 gestes** : montant, poste, Valider. La date est celle du jour, la note est facultative.
- **Mon mois** : prévu, réel et écart de chaque ligne. Le prévu d'un mois se corrige ici sans toucher au modèle. Revenus en haut, clôture du mois et reliquat en bas.
- **Mon prévisionnel** : les postes qui reviennent chaque mois (source unique), les revenus habituels et les pôles du reliquat.
- **Mes dettes** : une carte par créancier, le total, la date de fin estimée et la simulation « si je paie X € de plus ».
- **Mes comptes** : une carte par compte avec son solde estimé, ce qui doit encore en sortir ce mois-ci et sa fin de mois prévue. Bouton **Virement** pour passer de l'argent d'un compte à l'autre (sans toucher au reste du mois).
- **Vue année** : le reste de chaque mois et le cumul.

### Les comptes

- Chaque dépense, poste et revenu est rattaché à un compte. Sans choix, c'est le **compte courant** : la saisie reste en 3 gestes.
- Le compte est **prérempli par le poste** (Mon prévisionnel → « Compte prélevé » ou « Payé en général avec »). À la saisie, « Payé avec : … · changer » permet d'en prendre un autre.
- **Solde estimé** = dernier solde saisi − dépenses + revenus reçus ± virements **notés depuis**. Une dépense du jour même compte si elle a été notée après la mise à jour du solde.
- **Mettre à jour le solde** : touche un compte, tape le solde vu dans ton appli bancaire. Le champ est prérempli avec l'estimation.
- **Revenu marqué « reçu »** : il s'ajoute au solde du compte où il arrive. Si ce solde le contenait déjà (tu l'as mis à jour avant de cocher « reçu »), touche **Déjà dans mon solde** dans le message qui s'affiche.
- **Retirer un compte** : s'il a déjà servi, il est archivé (caché des choix, historique gardé, réactivable en bas de Mes comptes). Ses postes repassent sur le compte courant.
- **Changer de compte courant** : l'historique reste sur l'ancien ; les prélèvements à venir passent sur le nouveau.
- Les rappels de solde valent pour **chaque compte** et le nomment.

**Confidentialité** : tout reste sur le téléphone. Il n'y a ni compte, ni serveur, ni statistiques, et rien n'est envoyé en ligne. Le site hébergé ne contient que le code de l'appli, jamais tes chiffres.

---

## 1. Mettre l'appli en ligne (une seule fois, sur l'ordinateur)

L'hébergement est gratuit avec GitHub Pages.

1. Sur github.com, crée un dépôt nommé `outil-orga`.
   - Public : gratuit avec Pages, et il ne contient aucune donnée personnelle.
   - Privé : demande un abonnement payant pour Pages.
   - Ne coche aucune case d'initialisation.
2. Dans un terminal, depuis ce dossier `outil-orga` :
   ```bash
   git init -b main
   git add .
   git commit -m "Compta v1"
   git remote add origin https://github.com/TON-PSEUDO/outil-orga.git
   git push -u origin main
   ```
   Le fichier `.gitignore` exclut `donnees-privees/` et les fichiers Excel : tes données ne partent pas sur GitHub.
3. Sur GitHub, va dans **Settings → Pages → Build and deployment → Source** et choisis **GitHub Actions**.
4. Va dans l'onglet **Actions** et attends que « Publier sur GitHub Pages » passe au vert (environ 1 minute). L'adresse de l'appli est : `https://TON-PSEUDO.github.io/outil-orga/`.

Chaque `git push` suivant republie l'appli automatiquement. Les tests tournent avant : si un calcul est cassé, rien n'est publié.

### Mettre à jour sans perdre les données du téléphone

1. **Avant la mise à jour, sauvegarde** : Plus → Réglages → **Sauvegarder (fichier JSON)**, et range le fichier hors du téléphone.
2. Fais le `git push`. Au prochain lancement, l'appli se met à jour seule.
3. La base du téléphone est migrée automatiquement : les nouvelles tables sont ajoutées, celles de la compta ne sont pas touchées.

Une sauvegarde ne remplace que les pôles qu'elle contient : restaurer une ancienne sauvegarde de la compta ne touche pas à tes projets.

Une sauvegarde faite par une version plus récente de l'appli est refusée par une version plus ancienne, plutôt que de perdre des données : mets d'abord l'appli à jour. Les anciennes sauvegardes, elles, se restaurent toujours.

## 2. Installer l'appli sur le téléphone Android

1. Ouvre l'adresse `https://TON-PSEUDO.github.io/outil-orga/` dans **Chrome**.
2. Ouvre le menu **⋮** et touche **Ajouter à l'écran d'accueil**, puis **Installer**.
3. L'icône « Compta » apparaît. L'appli s'ouvre en plein écran et marche **hors ligne**.

## 3. Importer l'Excel

L'import lit **uniquement l'onglet COMPTA**, sur une copie temporaire. L'original n'est jamais modifié et les autres onglets ne sont jamais lus.

1. Sur l'ordinateur, depuis ce dossier :
   ```bash
   npm install
   npm run import-excel -- "../mon-fichier.xlsx"
   ```
   Tes règles personnelles (crédits, lignes vides, corrections d'octobre, montants incertains) sont dans `donnees-privees/regles-import.json`, qui n'est jamais publié.
2. Deux fichiers sont créés dans `donnees-privees/` :
   - `import-compta.json` : le fichier à ouvrir dans l'appli ;
   - `RAPPORT_IMPORT.md` : chaque décision de l'import (fusions, exceptions, montants incertains, anomalies de l'Excel).
3. Envoie `import-compta.json` sur le téléphone, par exemple par mail à toi-même, par Drive ou par câble.
4. Au premier lancement, touche **Importer mon fichier** et choisis ce fichier. Plus tard, passe par **Plus → Réglages → Restaurer ou importer un fichier**.
5. L'appli affiche le rapport. **Rien n'est enregistré avant que tu touches « Valider et enregistrer ».**

Il te reste ensuite à compléter dans l'appli :
- les montants dus et les taux d'intérêt des dettes (onglet Dettes) ;
- les jours de prélèvement (Plus → Mon prévisionnel) ;
- le créancier des crédits que l'import n'a pas pu rattacher seul (signalés dans le rapport) ;
- les soldes des comptes.

## 4. Sauvegarder et restaurer

Les données vivent dans le téléphone. **Si tu perds le téléphone sans sauvegarde, tu perds tes comptes.**

- **Sauvegarder** : Plus → Réglages → **Sauvegarder (fichier JSON)**. Le fichier contient la compta et les projets. Range-le hors du téléphone (Drive, mail à toi-même, ordinateur).
- **Restaurer** : sur le nouveau téléphone, installe l'appli (section 2), puis touche **Importer mon fichier**, ou passe par Réglages → **Restaurer ou importer un fichier**. Les pôles présents dans le fichier remplacent ceux de l'appli, après confirmation ; un pôle absent du fichier n'est pas touché.
- **Export CSV** : Réglages → **Exporter les opérations (CSV)** et **Exporter les tâches (CSV)**. Les fichiers s'ouvrent directement dans Excel.
- **Rappel** : l'appli te le signale quand la dernière sauvegarde a plus d'un mois, sur l'accueil et par notification si tu les as activées.

## 5. Rappels et verrouillage

- Les notifications s'activent dans **Réglages → Rappels**. Il y a deux rappels seulement :
  - une échéance approche et le compte courant ne suffit pas ;
  - la sauvegarde a plus d'un mois.
- Les rappels s'affichent toujours en haut de l'accueil. Quand l'appli est fermée, Chrome les envoie seulement s'il l'autorise : appli installée et utilisée régulièrement. Ce n'est pas garanti.
- Le **code de verrouillage** est facultatif : **Réglages → Verrouillage**. Seule une empreinte du code est gardée.

---

## Pour le développement

```bash
npm install
npm run dev       # appli sur http://localhost:5173
npm test          # tests des calculs (Vitest)
npm run check     # vérification des types
npm run build     # version de production dans dist/
```

**Organisation en trois couches**, prévue pour accueillir d'autres modules (tâches, routines, emploi du temps) :

| Dossier | Rôle |
| --- | --- |
| `src/core/` | Calculs purs, sans interface ni stockage, testés. Montants en **centimes entiers**. |
| `src/storage/` | Base locale IndexedDB (Dexie), sauvegarde JSON et export CSV. Chaque module déclare ses tables dans `db.ts`. |
| `src/ui/kit/` | Composants communs (Bouton, Carte, Jauge, Pastille, Feuille, Montant…) et thème clair/sombre (`tokens.css`). |
| `src/modules/compta/` | Les écrans et les actions du pôle Compta. |
| `src/modules/projets/` | Les écrans et les actions du pôle À faire ; ses calculs sont dans `src/core/projets/` (avancement, prochaine action, export et retour de Claude). |
| `src/app/` | Le cadre de l'appli : accueil commun, navigation par pôles, réglages, rappels, verrouillage, registre des modules (`modules.ts`). |
| `tools/import-excel/` | L'import de l'onglet COMPTA. |

**Ajouter un module (un pôle)** :
1. Déclarer ses tables dans `SCHEMAS_MODULES` (`src/storage/db.ts`), puis ajouter une version à la fin de `VERSIONS`. Ne jamais modifier une version déjà publiée.
2. Créer `src/modules/<nom>/module.ts`, avec ses écrans, son écran d'entrée, sa tuile pour l'accueil, ses raccourcis, ses onglets (3 au plus) et ses entrées de menu.
3. L'ajouter à la liste `MODULES` dans `src/app/modules.ts`.
