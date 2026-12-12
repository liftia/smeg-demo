# Fourchette & Cie · l'API

L'API de Fourchette & Cie, l'application d'un restaurant fictif : la carte, les tables, les commandes, les envois en cuisine, l'addition. Dans le restaurant, elle sert aussi une caisse et un écran cuisine, qui ne font pas partie de ce dépôt. Toutes les données sont fictives.

Hono, `node:sqlite` en mémoire, TypeScript exécuté directement par Node, tests avec `node:test`.

## Prérequis

- Node 24.15 ou plus, et git.

## Installer

```
git clone https://github.com/liftia/smeg-api-demo.git
cd smeg-api-demo
npm run preflight
```

`npm run preflight` contrôle la version de Node, installe les dépendances (`npm ci`) et lance `npm run verify`. Tout doit passer.

## Lancer

```
npm run dev
```

L'API répond sur http://localhost:3000. Ctrl+C l'arrête. `npm run dev` redémarre l'API à chaque modification ; `npm start` la lance sans surveiller les fichiers. `DATA=empty npm start` démarre avec la carte seule (PowerShell : `$env:DATA='empty'; npm start`). La base est en mémoire : redémarrer l'API remet le même service.

## Vérifier son travail

```
npm run verify
```

Contrôle des types (`tsc --noEmit`), puis les tests. « Terminé » veut dire que `npm run verify` passe.
