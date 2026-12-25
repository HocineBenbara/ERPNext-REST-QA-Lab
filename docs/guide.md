# Guide depuis la racine du projet

## Démonstration locale

Prérequis : Node.js 22 ou plus récent et npm. Depuis la racine du projet :

```powershell
npm.cmd ci
npm.cmd run demo
npx.cmd playwright install chromium
npm.cmd run evidence
node scripts/verify.mjs (Get-Content Test_Results/ERPNext/latest.txt)
```

Sur Linux, utiliser au besoin `npx playwright install --with-deps chromium`. Si un Chromium compatible est déjà installé, définir `ERP_CHROMIUM_PATH` et installer le composant vidéo avec `npx playwright install ffmpeg`.

Ouvrir `Test_Results/ERPNext/<run>/index.html`. Playwright capture le résumé, les scénarios de vente et les validations. La vidéo WebM parcourt le rapport local. `npm.cmd run evidence -- Test_Results/ERPNext/<run>` cible une exécution précise. Les preuves déjà générées sont accessibles depuis `demo-results/index.html` et `demo-results/evidence/`.

## Exécuter sur ERPNext

1. Préparer une instance de test réinitialisable et utiliser HTTPS pour une instance distante. Relever la version de Frappe et d’ERPNext dans le compte rendu.
2. Préparer une société avec comptes par défaut, devise et liste de prix de vente utilisables, un client actif et deux articles actifs ou plus. Désactiver les quantités nulles à prix unitaire pour le jeu de données. Pour le scénario complet, privilégier un article de service autorisé à la vente. Confirmer qu’une commande et une facture brouillon de ce client peuvent être créées manuellement. Renseigner un entrepôt si le jeu de données choisi le requiert.
3. Créer deux comptes QA avec leurs propres clés API. Le compte d’écriture doit pouvoir lire les référentiels, créer, modifier, supprimer, soumettre et annuler ses commandes, et préparer puis créer une facture de vente. Le compte de lecture doit pouvoir lister les commandes et doit être refusé en création. Utiliser les rôles minimaux sur le site QA. Le compte invité doit être refusé sur la liste des commandes.
4. Sous PowerShell, utiliser `if (!(Test-Path .env)) { Copy-Item .env.example .env }`. Renseigner les identifiants exacts du client, de la société et de l’article, ainsi que les deux utilisateurs retournés par l’API. Utiliser l’origine du site sans slash final. Après validation de la cible, définir `ERP_ALLOW_WRITES=true`.
5. Exécuter Newman puis produire les preuves :

```powershell
node --env-file=.env scripts/run.mjs
npm.cmd run evidence
node scripts/verify.mjs (Get-Content Test_Results/ERPNext/latest.txt)
```

La collection soumet une commande, crée une facture **en brouillon**, annule une autre commande et supprime un troisième brouillon dédié. La commande principale soumise, la facture brouillon et la commande annulée restent dans la base QA. Chaque exécution attribue une référence de commande préfixée par `QA-` avec un UUID. Dans ERPNext, utiliser le champ **Customer's Purchase Order** (`po_no`) pour retrouver les documents de la campagne, puis restaurer l’instantané QA selon le cycle prévu. Exécuter une seule campagne à la fois sur une même base pour stabiliser les vérifications de pagination et les données.

### Depuis Postman

Importer `postman/ERPNext-REST-QA.postman_collection.json` et `postman/ERPNext-QA.postman_environment.json`. Le client léger sans compte permet de tester des requêtes individuelles. Le runner graphique demande une connexion. Utiliser uniquement les valeurs locales et ne pas synchroniser de secrets. Sélectionner l’environnement **ERPNext QA**, renseigner les valeurs locales et activer `allowWrites=true` pour le site de test. Lancer **Run collection** depuis la première requête, une itération, dans l’ordre. Les requêtes utilisent des clés propres à chaque compte et désactivent le cookie jar afin que la vérification « invité » ne réutilise pas une session. Laisser la collection gérer les dépendances. Un échec des prérequis interrompt le parcours. Un échec dans les ventes dirige le runner vers les validations indépendantes. Exporter uniquement le modèle vierge de l’environnement pour partager le projet. Pour le rapport HTML de la même suite, utiliser l’exécution Newman ci-dessus.

## Couverture de la collection principale

| Cas | Vérification principale |
|---|---|
| API-01 | Identifier le compte d’écriture |
| API-02 | Refuser à l’invité l’accès à la liste des commandes |
| API-03 | Refuser une création au compte de lecture et vérifier l’absence d’écriture |
| API-04 | Créer une commande en brouillon |
| API-05 | Relire client, article, quantité, référence et état |
| API-06 | Modifier la quantité et vérifier sa persistance |
| API-07 | Supprimer un brouillon dédié et vérifier le 404 |
| API-08 | Soumettre et relire une commande avec `docstatus=1` |
| API-09 | Créer une facture brouillon et vérifier le lien vers la commande |
| API-10 | Annuler une commande indépendante et vérifier `docstatus=2` |
| API-11 | Rejeter une commande sans client |
| API-12 | Rejeter une quantité nulle |
| API-13 | Obtenir 404 pour une référence inexistante |
| API-14 | Lister uniquement les articles actifs avec `filters` |
| API-15 | Parcourir deux pages avec tri stable et taille d’une ligne |

Les valeurs `authDeniedCodes` et `validationCodes` définissent les codes HTTP attendus. Si un site renvoie un statut différent, diagnostiquer d’abord la version, le rôle, le workflow et la configuration. Les requêtes de contrôle vérifient aussi la persistance ou l’absence d’écriture. Les installations personnalisées peuvent imposer des champs ou des transitions supplémentaires. Modifier le générateur de collection, puis lancer `npm.cmd run generate` pour régénérer les deux JSON.

## Rapports et portfolio

- **HTML** : statut, durées individuelles, médiane HTTP et résultat global des assertions par requête.
- **JUnit XML** : import CI, échecs et requêtes non exécutées. Le processus Newman renvoie un code d’échec si la suite est incomplète ou échoue.
- **JSON** : synthèse exploitable sans headers, secrets ni corps de réponse.
- **PNG et WebM** : preuve visuelle du rapport. Les preuves de demo-results utilisent le serveur simulé. Les dossiers portfolio/real-1 et portfolio/real-2 montrent le site réel.
- **GitHub Actions** : le workflow exécute la démonstration et publie les preuves en artefact. Pour une instance privée, exécuter le mode réel depuis un runner qui a accès au site QA et injecter les variables via les secrets de CI.

Pour le portfolio, joindre le rapport, une capture du workflow de vente et la vidéo. Présenter la création, la modification, la soumission et la facturation en brouillon avec leurs assertions. Identifier le type d’environnement dans chaque publication. Les temps proviennent d’appels séquentiels. Un futur test k6 pourra mesurer les latences sous concurrence.

## Campagnes initiales du 24 décembre 2026 (Toronto)

Le dossier des résultats utilise la date UTC du 25 décembre. Les trois campagnes initiales ont chacune réussi 30 requêtes sur 30, sans échec ni omission.

| Mode | Sous-dossier de Test_Results/ERPNext |
|---|---|
| Simulation | 2026-12-25T00-17-40-434Z-02731e5f |
| Réel 1 | 2026-12-25T00-24-52-700Z-d89290ca |
| Réel 2 | 2026-12-25T00-25-16-307Z-c706ac2b |

Chaque dossier contient `index.html`, `summary.json`, `junit.xml` et le répertoire `evidence`. Le test technique supplémentaire du JUnit représente le statut de Newman. La référence QA du rapport permet de retrouver les documents. Les copies historiques dans `demo-results` sont simulées.

### Instance locale utilisée

ERPNext 16.64.1 et Frappe 16.68.0 ont été vérifiés avec bench version. Le site QA Lab utilise CAD, Standard Selling, QA Demo et les services QA-SERVICE et QA-SUPPORT. Le rôle QA Order Reader limite le lecteur à la consultation des commandes. La préparation du site et les commandes de démarrage sont détaillées dans le [guide Docker](../docker/README.md). La variante publique utilise un port et des volumes distincts du site des enregistrements.
## Références

- [API REST Frappe](https://docs.frappe.io/framework/user/en/api/rest)
- [Méthodes Frappe v16](https://github.com/frappe/frappe/blob/version-16/frappe/client.py)
- [Commande de vente ERPNext v16](https://github.com/frappe/erpnext/blob/version-16/erpnext/selling/doctype/sales_order/sales_order.py)
- [Newman](https://learning.postman.com/docs/reference/newman-cli/command-line-integration-with-newman/)
- [Capture vidéo Playwright](https://playwright.dev/docs/videos)




## Linux

```bash
npm ci
npm run demo
npx playwright install --with-deps chromium
npm run evidence
node scripts/verify.mjs "$(cat Test_Results/ERPNext/latest.txt)"
```

## Facturation séparée sur QA Lab

Importer ERPNext-Billing.postman_collection.json avec le même modèle. Pour une campagne comptable uniquement, activer allowWrites et allowPosting. Les deux autorisations sont désactivées dans le modèle. Ce parcours exige les droits de soumission des factures et une tolérance de surfacturation nulle. Il crée une nouvelle commande et comptabilise deux factures. Les écritures sont conservées. La collection principale reste limitée aux factures brouillons.

```powershell
$env:ERP_ALLOW_POSTING = "true"
try {
    node --env-file=.env scripts/run.mjs --billing
} finally {
    Remove-Item Env:ERP_ALLOW_POSTING
}
```

Le fichier Test_Results/ERPNext/billing/latest.txt indique le dernier rapport comptable. La suite s’arrête au premier échec pour ne pas enchaîner des écritures comptables invalides. La campagne validée utilise deux unités de 100 CAD hors taxes, vérifie OverAllowanceError sur la troisième tentative et relit le montant et le nombre de factures.

## Diagnostic

Déplier les lignes HTML pour distinguer le statut HTTP des assertions métier. Les erreurs de client et de quantité sont vérifiées en anglais sur Frappe 16. Une traduction différente peut nécessiter une adaptation des messages. Les taxes attendues sont nulles. Le calcul avec un taux non nul reste hors du jeu de test.

