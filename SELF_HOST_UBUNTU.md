# Self-Hosting Vastbound on Ubuntu + Jellyfin (Docker)

Vastbound runs as a single lightweight container with zero external database dependencies—every vault, rubric, Life Era, custom cover, and Scrapbook photo lives as portable JSON inside `./vastbound-data` on your Ubuntu machine.

## 1. Launch on Ubuntu

```bash
docker compose up -d --build
```

Verify the server is healthy:

```bash
curl http://localhost:3000/api/health
```

Open `http://<your-ubuntu-lan-ip>:3000` on any phone, laptop, or TV browser—and click **Install App** in the sidebar to save it as a native-feel PWA.

## 2. Connect Jellyfin (Same Ubuntu Machine)

### Option A — One-Click Library Pull
1. In Jellyfin, go to **Dashboard → API Keys → +** and create a key labeled `Vastbound`.
2. In Vastbound, open **Appearance Studio → Self-Host & Jellyfin Webhook Sync**.
3. Enter your Jellyfin URL (`http://host.docker.internal:8096` if Jellyfin runs directly on your Ubuntu host, or `http://<ubuntu-lan-ip>:8096`) and paste the API key.
4. Click **Pull Jellyfin library** — Vastbound merges Movies and Series cleanly into your active vault with zero duplicates.

### Option B — Real-Time Auto-Sync via Jellyfin Webhook Plugin
1. In Jellyfin, install the official **Webhook** plugin (**Dashboard → Plugins → Catalog → Webhook**) and restart Jellyfin.
2. Add a **Generic Destination** pointing to:
   - `http://<your-ubuntu-lan-ip>:3000/api/integrations/jellyfin`
   - To target a secondary vault profile, append `?vaultId=<vault-id>`.
3. Enable **Playback Stop** and **User Data Saved**.
4. Set Request Content Type to `application/json` and use this template:

```json
{
  "NotificationType": "{{NotificationType}}",
  "Name": "{{Name}}",
  "SeriesName": "{{SeriesName}}",
  "ItemType": "{{ItemType}}",
  "ItemId": "{{ItemId}}",
  "Year": {{Year}},
  "EpisodeNumber": {{EpisodeNumber}},
  "EpisodeTitle": "{{Name}}",
  "RunTimeTicks": {{RunTimeTicks}},
  "PlaybackPositionTicks": {{PlaybackPositionTicks}},
  "PlayedToCompletion": {{PlayedToCompletion}}
}
```

If you set `JELLYFIN_WEBHOOK_SECRET` in `docker-compose.yml`, add header `x-vastbound-secret: <your-secret>` in the Jellyfin Webhook settings.

## 3. Automated Nightly Backups (Optional)

Because all vaults live in `./vastbound-data`, backing up your entire archive is a single file copy or cron job:

```bash
tar -czf ~/vastbound-backup-$(date +%F).tar.gz ./vastbound-data
```
