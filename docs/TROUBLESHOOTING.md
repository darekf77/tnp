# Troubleshooting

## 1. Syncing project build fails
```bash
taon cloud --restart
```

## 2. UI changes not reflected
Restart ng build 
```bash
taon app:normal 
```
or any `taon app:(normal|cloudflare|electron)`

## 3. Mobile development commands fails
Check your environment
```bash
taon check
```

## 4. I want to clear whole db on cloudflare worker with my new deploy
This will do clear deployment. Task name `cloudflare:prod` may be
different.
```bash
taon ar cloudflare:prod --release.clearDb
```

