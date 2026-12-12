# Fourchette & Cie · la caisse

La caisse de Fourchette & Cie, l'application d'un restaurant fictif : plan de salle, commande, addition, envois en cuisine. Elle parle à l'API, à la racine du dépôt, par le proxy de Vite. Toutes les données sont fictives.

React, Vite, TypeScript, shadcn/ui.

## Installer

Rien à faire ici : `npm run preflight`, à la racine du dépôt, installe aussi ce dossier. Le pas à pas est dans le README racine.

## Lancer

`npm run app`, à la racine du dépôt, démarre l'API, la caisse et l'écran cuisine ensemble. Seul : `npm run dev` dans ce dossier, sur http://localhost:5174. L'API doit tourner sur http://localhost:3000 ; `VITE_API=http://localhost:3001 npm run dev` vise une API sur un autre port (PowerShell : `$env:VITE_API='http://localhost:3001'; npm run dev`).

## Vérifier son travail

```
npm run verify
```

Contrôle des types, puis les tests. Le `npm run verify` de la racine le lance aussi. `npm run build` construit l'application.
