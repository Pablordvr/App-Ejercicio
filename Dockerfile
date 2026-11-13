# Entreno: servidor Node sin dependencias (usa node:sqlite) + app web en /app/public
FROM node:24-alpine
WORKDIR /app
COPY server.js ./
COPY public ./public
ENV PORT=80 DATA_DIR=/data
EXPOSE 80
VOLUME ["/data"]
CMD ["node", "server.js"]
