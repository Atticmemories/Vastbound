# Vastbound 0.14 — Discovery Dossier cumulative overlay patch

This is a development patch designed for the **original `Universe-lab` v0.2 folder**. It includes intervening Vastbound changes and replaces matching app files in the original folder; it is not a separate database or app.

1. **Export a verified JSON backup** of your personal collection and make a copy of the original folder. Close other Vastbound tabs before replacing files.
2. Extract this ZIP **inside** your original `Universe-lab` folder; replace matching files, without creating an extra folder level.
3. Open `Universe-Lab-v0.2-Open-Me.html` or `Vastbound-Open-Me.html`. Under **Find Media**, select **Details** on an unsaved title. Public source data is now shown before saving. Use tabs and numbered page arrows instead of scrolling the dossier.
4. Where a provider supplies images, choose a poster/backdrop and enter status, rating and lists before saving. The newly saved record opens in the existing fixed Living Dossier.

**Important:** Backup images are not bundled in JSON, and a browser file path change can create a different storage origin. Do not reset an apparently empty library; import the verified backup. TMDB details require an optional server gateway and are not automatically live in this standalone package.

Verification and remaining production limits: `docs/DISCOVERY_DOSSIER_0.14.md`.

### 0.15 — Connected Worlds cumulative update

This patch contains the previous release source plus the Connected Worlds module and fixed-dossier UI. Back up your library JSON and original folder first; extract the ZIP into your **existing Universe-lab directory**, overwriting matching files. Use the original `Universe-Lab-v0.2-Open-Me.html` launcher. No private tracking data is included in the patch. Relationship links remain in your local collection and backup JSON. For detailed behavior and limitations, see `docs/CONNECTED_WORLDS.md`.

### 0.16 — Personal Atlas statistics enhancement

This is a **cumulative** patch: it includes prior functionality and new `src/insights_engine.mjs`, the updated standalone launchers, screen-size styles, and an allowlist update for offline hosted use. Keep an independently verified JSON export before overlaying any project files. This is not an in-place migration of an existing secure server database. Statistics remain private browser-local calculations, and hosted persistence/sync is not production-certified.
