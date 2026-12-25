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
