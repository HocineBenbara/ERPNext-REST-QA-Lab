# Laboratoire ERPNext 16 avec Docker Compose

Cette variante du [modèle de démonstration frappe_docker](https://github.com/frappe/frappe_docker/blob/2555cfab0968e35a770920191ec22b893312d19e/pwd.yml) utilise le projet Compose `erpnextrestlab` et le port local 18086. La [licence MIT du modèle](LICENSE.frappe_docker) est incluse. Le laboratoire est réservé aux tests sur machine locale.

## Première installation sous Windows

Depuis un clone neuf, avec Docker Desktop en mode conteneurs Linux, PowerShell et Node.js 22 ou plus récent, exécuter chaque commande depuis la racine. Vérifier son succès avant de poursuivre.

```powershell
npm.cmd ci
.\docker\manage.ps1 init
.\docker\manage.ps1 up
.\docker\manage.ps1 setup
.\docker\manage.ps1 check
.\docker\manage.ps1 seed
.\docker\manage.ps1 audit
```

- `init` génère les mots de passe de MariaDB et du site dans `docker/.env`. Conserver ce fichier avec les volumes du laboratoire.
- `setup` attend la fin de la création du site, puis initialise QA Lab pour l’année en cours. Prévoir plusieurs minutes.
- `seed` crée le client QA Demo, deux services et les deux comptes API. Il écrit un fichier `.env` à la racine avec les écritures désactivées. Il refuse de remplacer un fichier existant.
- `audit` affiche les rôles effectifs et le jeu de test. Vérifier la société, les permissions et la cible locale avant de passer `ERP_ALLOW_WRITES` à `true` dans le fichier racine.

Les deux fichiers de secrets sont ignorés par Git. Ne pas les partager. La suite comptable nécessite une autorisation distincte, documentée dans le [guide](../docs/guide.md).

```powershell
node --env-file=.env scripts/run.mjs
.\docker\manage.ps1 stop
```

Pour reprendre le laboratoire, exécuter `up` puis `check`. Les volumes persistent. Les étapes init, setup et seed sont réservées au premier provisionnement. Les campagnes réelles enregistrent des documents dans ERPNext.
