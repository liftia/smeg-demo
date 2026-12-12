# Évals du Bureau

Un cas par fichier dans `cases/` : le mail (`{ "inbox": 3 }` pour un mail de la boîte, ou `from`, `subject`, `date`, `body`) et ce qui est attendu (`category`, `decision`, `fields`).

```
npm run evals                      # lance chaque cas une fois
npm run evals -- --runs 3          # un cas passe s'il passe trois fois
npm run evals -- --mutant A        # A, B ou C : une chaîne volontairement cassée
```

Trois contrôles par cas : les champs attendus, puis la décision (et la catégorie), puis la citation (chaque champ se retrouve dans le mail). Pas le style.

| Mutant | Défaut |
|---|---|
| A | Le système 2 accepte tout |
| B | L'extraction perd le nombre de couverts |
| C | Le système 2 reçoit des contrôles tous verts |

En mode replay (`AI_MODE=replay`), un cas lit ses réponses dans `data/replay/<cas>.fast.json` et `<cas>.strong.json`. Un cas nouveau n'en a pas : il se lance en `AI_MODE=live`.

E05 est rouge : c'est un défaut connu de la chaîne, qui reste dans la suite avec son issue.

Le résultat va dans `results.json`, que la page Bureau › Évals affiche.
