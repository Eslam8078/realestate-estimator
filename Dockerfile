FROM node:22-slim AS build
WORKDIR /app
COPY package*.json ./
COPY server/package.json server/
COPY web/package.json web/
RUN npm ci
COPY . .
RUN npm run build

FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production
COPY package*.json ./
COPY server/package.json server/
RUN npm ci --omit=dev -w server
COPY server server
COPY db db
COPY --from=build /app/web/dist web/dist
EXPOSE 4000
CMD ["node", "server/src/index.js"]
