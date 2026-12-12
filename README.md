# Fourchette & Cie · l'API

L'API de Fourchette & Cie, l'application d'un restaurant fictif : la carte, les tables, les commandes, les envois en cuisine, l'addition. Dans le restaurant, elle sert aussi une caisse, dans `pos/`, et un écran cuisine, dans `kitchen/` (React, Vite). Toutes les données sont fictives.

Hono, `node:sqlite` en mémoire, TypeScript exécuté directement par Node, tests avec `node:test`.

## Prérequis

- Node 24.15 ou plus, et git.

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

## Vérifier son travail

```
npm run verify
```

Contrôle des types (`tsc --noEmit`), puis les tests, pour l'API, puis la caisse, puis l'écran cuisine. « Terminé » veut dire que `npm run verify` passe.
