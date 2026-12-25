# ERPNext REST QA Lab

J’ai automatisé un parcours de vente sur **ERPNext 16.64.1 et Frappe 16.68.0** avec Postman et Newman. Les tests relisent les documents, vérifient les droits et contrôlent les montants avant et après un refus.

**[Ouvrir les démonstrations et rapports](portfolio/index.html)** · [Guide d’exécution](docs/guide.md) · [Collection principale](postman/ERPNext-REST-QA.postman_collection.json)

## Voir Postman en action

**[Vidéo du Collection Runner dans Postman Desktop](portfolio/postman/runner.webm)** · [Capture des résultats](portfolio/postman/runner.png)

La collection principale a aussi été exécutée depuis le Runner local de Postman Desktop, sur ERPNext réel. Les 30 requêtes ont donné 63 tests réussis, sans erreur ni test ignoré. Pour cette capture, un relais temporaire sur la machine a ajouté les clés API aux appels sortants. Les réponses proviennent du site QA. Le relais a été arrêté après la campagne. Pour rejouer directement, renseigner les valeurs locales selon le guide.

[![Tests Postman du refus d’accès invité](portfolio/postman/guest.png)](portfolio/postman/guest.webm)

- [Vidéo 1 · Écrire deux assertions et vérifier le ping](portfolio/postman/ok.webm)
- [Vidéo 2 · Vérifier un refus 403 et sa cause](portfolio/postman/guest.webm)
- [Vidéo 3 · Parcourir le rapport commande → facture](portfolio/real-2/evidence/demonstration.webm)
- [Vidéo 4 · Facturation à 50 %, à 100 % et refus du dépassement](portfolio/billing/demonstration.webm)

Les vidéos 1 et 2 montrent le client léger de Postman Desktop piloté avec Playwright. Newman automatise les deux collections. Pour lire les vidéos ensemble, ouvrir `portfolio/index.html` localement après téléchargement du projet.

## Résultats sur le site réel de test

| Rapport | Requêtes | Assertions | Contrôles |
|---|---:|---:|---|
| [Vente 1](portfolio/real-1/index.html) | 30/30 | 63/63 | Permissions, CRUD, soumission, facture brouillon, annulation, erreurs et pagination |
| [Vente 2](portfolio/real-2/index.html) | 30/30 | 63/63 | Rejeu sur la même base avec une référence unique |
| [Facturation](portfolio/billing/index.html) | 15/15 | 36/36 | 50 %, 100 %, puis refus de surfacturation et contrôle du solde |

Chaque ligne du rapport se déplie pour afficher ses assertions. Les tests distinguent le client manquant et la quantité nulle même si ERPNext renvoie 417 dans les deux cas. Les montants sont vérifiés en CAD avec des taxes nulles sur ce jeu de services.

## Installer ERPNext en local

Le [guide Docker Compose](docker/README.md) permet de préparer une instance ERPNext 16 isolée, ses données de démonstration et deux comptes API. Les mots de passe et les clés sont générés localement.

## Reproduire la démonstration

```powershell
npm.cmd ci
npm.cmd run demo
npx.cmd playwright install chromium
npm.cmd run evidence
```

**GitHub Actions exécute uniquement le simulateur.** Le workflow vérifie les preuves et archive les résultats. Les rapports réels de `portfolio/` proviennent de campagnes locales. Les sorties brutes et les secrets restent exclus de Git.

Voir le [guide](docs/guide.md) pour Linux, l’import Postman, le site Docker et la [collection comptable séparée](postman/ERPNext-Billing.postman_collection.json).



