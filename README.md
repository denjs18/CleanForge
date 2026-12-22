# CleanForge

Entretien de Windows 10 et 11, en français : nettoyage, programmes de démarrage, performances, matériel, sécurité.

<img src="docs/logo.png" alt="" width="220">

## Principes

- **Rien d'irréversible sans le dire.** Un programme de démarrage est désactivé comme le fait le Gestionnaire des tâches, sa commande est conservée. Les doublons vont à la corbeille. Chaque réglage modifié figure dans le journal, avec un bouton « Rétablir ».
- **Des chiffres vrais.** L'espace annoncé après un nettoyage est celui des fichiers réellement supprimés. La note du bilan part de 100 et chaque point retiré est expliqué.
- **Pas de droits inutiles.** L'application tourne sans droits administrateur. Windows demande votre accord seulement pour l'action qui en a besoin.
- **Hors ligne.** Aucune donnée ne quitte le PC.

## Utiliser

| Rubrique | Contenu |
| --- | --- |
| Bilan | Six analyses en parallèle, note expliquée, rapport PDF |
| Nettoyage | Fichiers inutiles, gros dossiers, doublons comparés par contenu |
| Applications | Lancement au démarrage, désinstallation, dernière utilisation |
| Performances | Programmes ouverts, services ajoutés, mode jeu, alimentation |
| Matériel | Pilotes, batterie, températures, écrans, réseau |
| Sécurité et Windows | Antivirus, pare-feu, mises à jour, réparation des fichiers système |
| Entretien | Nettoyage et bilan programmés, journal des actions |

Les tâches programmées sont inscrites dans le Planificateur de Windows, dossier `CleanForge`. Elles fonctionnent application fermée. Si vous déplacez le fichier `CleanForge.exe`, réactivez-les.

## Développer

Node.js 22 et Windows.

```
npm install
npm run dev            # interface rechargée à chaque modification
npm run package        # crée dist-electron/CleanForge x.y.z.exe
npm test               # logique, sur tout système
npm run test:windows   # analyses et actions réelles : crée puis retire des éléments d'essai
npm run build && npm run test:app   # parcourt l'application et enregistre des captures
```

`npm run test:windows` vide la corbeille et le dossier `C:\Windows\Temp` : lancez-le plutôt sur une machine d'essai. La CI le fait à chaque envoi, et met à disposition l'application construite et ses captures.

| Dossier | Rôle |
| --- | --- |
| `core/` | Analyses et actions, sans dépendance à Electron |
| `core/ps/` | Scripts PowerShell 5.1. Ils reçoivent leurs paramètres en données, jamais dans le texte du script |
| `core/admin-actions.js` | Liste fermée des actions possibles avec les droits administrateur |
| `core/data/processes.json` | Fiches des programmes connus |
| `src/` | Interface React |

L'exécutable n'est pas signé : Windows SmartScreen affiche un avertissement au premier lancement. Le supprimer demande un certificat de signature de code.
