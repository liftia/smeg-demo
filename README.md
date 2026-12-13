# Fourchette & Cie · l'API

L'API de Fourchette & Cie, l'application d'un restaurant fictif : la carte, les tables, les commandes, les envois en cuisine, l'addition. Dans le restaurant, elle sert aussi une caisse, dans `pos/`, et un écran cuisine, dans `kitchen/` (React, Vite). Toutes les données sont fictives.

Hono, `node:sqlite` en mémoire, TypeScript exécuté directement par Node, tests avec `node:test`.

## Prérequis

- Node 24.15 ou plus, et git. Sans Node, Docker suffit : voir « Sans Node : Docker ».

## Installer

Forkez https://github.com/liftia/smeg-demo sur votre compte GitHub, puis clonez votre fork :

```
git clone https://github.com/<votre-compte>/smeg-demo.git
cd smeg-demo
npm run preflight
```

`npm run preflight` contrôle la version de Node, installe les dépendances de l'API, de la caisse et de l'écran cuisine (`npm ci`, puis `npm ci --prefix pos` et `npm ci --prefix kitchen`) et lance `npm run verify`. Tout doit passer.

## Lancer

```
npm run app
```

Démarre tout ensemble : la caisse sur http://localhost:5174, l'écran cuisine sur http://localhost:5173, l'API sur http://localhost:3000. Ctrl+C arrête tout. Pour l'API seule :

```
npm run dev
```

L'API répond sur http://localhost:3000. Ctrl+C l'arrête. `npm run dev` redémarre l'API à chaque modification ; `npm start` la lance sans surveiller les fichiers. `DATA=empty npm start` démarre avec la carte seule (PowerShell : `$env:DATA='empty'; npm start`). La base est en mémoire : redémarrer l'API remet le même service.

## Sans Node : Docker

Si vous avez Docker (Docker Desktop, ou Docker Engine avec Compose) mais pas Node, clonez votre fork comme ci-dessus, puis, à la racine du dépôt :

```
docker compose up
```

Le premier démarrage construit une petite image Node 24 et installe les dépendances : une à deux minutes selon la connexion. Les suivants prennent quelques secondes. Ensuite, comme avec `npm run app` : la caisse sur http://localhost:5174, l'écran cuisine sur http://localhost:5173, l'API sur http://localhost:3000. Ctrl+C arrête tout. `docker compose up -d` lance en arrière-plan, `docker compose down` arrête.

Le dossier du dépôt est monté dans les conteneurs : ce que vous modifiez, vous ou Claude Code, est pris en compte tout de suite. L'API redémarre, la caisse et l'écran cuisine se rechargent. Les `node_modules` des conteneurs sont dans des volumes Docker à part et ne touchent pas à ceux de votre machine ; ils sont réinstallés quand un `package-lock.json` change.

Pour vérifier son travail, ou lancer le preflight :

```
docker compose run --rm api npm run verify
docker compose run --rm api npm run preflight
```

Toute autre commande npm du dépôt se lance de la même façon, par exemple `docker compose run --rm api npm run evals`.

## Vérifier son travail

```
npm run verify
```

Contrôle des types (`tsc --noEmit`), puis les tests, pour l'API, puis la caisse, puis l'écran cuisine. « Terminé » veut dire que `npm run verify` passe.
