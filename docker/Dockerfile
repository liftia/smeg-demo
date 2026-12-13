# Node 24 pour qui n'a que Docker. Le code n'est pas copié dans l'image :
# docker-compose.yml monte le dossier du dépôt dans /app.
FROM node:24-slim

# Les node_modules vivent dans des volumes Docker, à part de ceux de l'hôte
# (binaires Linux d'un côté, macOS ou Windows de l'autre). Les dossiers sont
# créés ici au nom de l'utilisateur node, pour que les volumes en héritent.
RUN mkdir -p /app/node_modules /app/pos/node_modules /app/kitchen/node_modules \
  && chown -R node:node /app

USER node
WORKDIR /app
