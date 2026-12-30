FROM node:24-slim
WORKDIR /srv
ENV NODE_ENV=production

# Copied before the source, so Docker reuses this layer until a dependency changes.
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY src ./src

# Set by the pipeline, so the running site can say which build it is.
ARG GIT_SHA=local
ARG BUILT_BY=local
ENV GIT_SHA=$GIT_SHA BUILT_BY=$BUILT_BY PORT=3000

USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s \
  CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"
CMD ["node", "src/server.js"]
