# API Proxy Rate Limiter

NestJS weather proxy with Redis-backed caching and per-user rate limiting.

## Run with Docker for Development

```bash
docker compose up -d
```

The API container runs `pnpm start:dev`, mounts the local source code into the
container and reloads when files change.

Then call:

```bash
curl -H "USER_ID: user-1" "http://localhost:3000/weather?city=London"
```

## Behavior

- `GET /weather?city=London`
- Uses Nominatim to resolve city coordinates.
- Uses Open-Meteo to fetch current weather.
- Caches weather per normalized city for 60 seconds.
- Allows 5 requests per `USER_ID` per 60-second window.
- Returns `429 Too Many Requests` when the user exceeds the quota.

## Local Development

```bash
pnpm install
pnpm test
pnpm build
```

For local app execution outside Docker, run Redis and set:

```bash
REDIS_HOST=localhost pnpm start:dev
```
