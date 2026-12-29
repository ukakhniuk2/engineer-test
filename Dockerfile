# Node 24 executes TypeScript directly by stripping types, so there is no build
# step and no node_modules. The whole supply chain of this image is the base
# image itself — a deliberate choice for a client whose system will be kept
# alive by one engineer (see DECISION.md).
FROM node:24-alpine

WORKDIR /app
USER node

COPY --chown=node:node package.json ./
COPY --chown=node:node src ./src
COPY --chown=node:node public ./public
COPY --chown=node:node fixtures ./fixtures

ENV NODE_ENV=production \
    PORT=8080

EXPOSE 8080

HEALTHCHECK --interval=5s --timeout=3s --start-period=5s --retries=12 \
  CMD node -e "fetch('http://127.0.0.1:8080/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "src/server.ts"]
