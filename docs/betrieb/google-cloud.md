# Betrieb auf Google Cloud

Ziel: Die App läuft als Container auf **Cloud Run** (Region `europe-west3`, Frankfurt), wird bei jedem Merge auf `main` automatisch aus GitHub Actions ausgerollt und ist so gebaut, dass später **Konten** (Anmeldung, gespeicherter Fortschritt, Bezahlung) ohne Umbau dazukommen.

## Aufbau

```
GitHub Actions ──(OIDC, kein Schlüssel)──▶ Workload Identity Federation ──▶ Dienstkonto „deploy“
      │ docker build/push                                                   │ gcloud run deploy
      ▼                                                                     ▼
Artifact Registry (europe-west3/hafentraining) ──────────────────▶ Cloud Run „hafentraining“
                                                                    läuft als Dienstkonto „run“
                                                                    ├─ /            App (dist/, statisch, lange gecacht)
                                                                    └─ /api/…       Server (server/server.mjs)
```

- **Keine Schlüssel**: GitHub weist sich per OIDC-Token aus; Google lässt nur Workflows aus `Flori0815/Hafentraining-` als „deploy“ handeln.
- **Zwei Dienstkonten**: „deploy“ darf ausrollen, „run“ ist die Identität des laufenden Dienstes. Für Konten bekommt nur „run“ später Rechte auf Datenbank/Secrets.
- **Kosten**: Cloud Run skaliert auf 0 (`min-instances=0`) – ohne Besucher fallen fast keine Kosten an; Artifact Registry kostet ein paar Cent pro GB.

## Einrichtung (einmalig, durch dich)

1. **Projekt und Abrechnung**: In der [Cloud Console](https://console.cloud.google.com) ein Abrechnungskonto anlegen (falls noch keins), die ID notieren (`XXXXXX-XXXXXX-XXXXXX`, unter *Abrechnung*).
2. **Skript in der Cloud Shell** ausführen (Symbol `>_` oben rechts in der Console):
   ```bash
   git clone https://github.com/Flori0815/Hafentraining-.git && cd Hafentraining-
   PROJECT_ID=hafentraining-prod BILLING_ACCOUNT=XXXXXX-XXXXXX-XXXXXX bash infra/gcp/setup.sh
   ```
   Die Projekt-ID muss weltweit eindeutig sein – ist `hafentraining-prod` vergeben, eine andere wählen. Ist das Repo schon privat, klappt `git clone` in der Cloud Shell nur mit Anmeldung; dann die Datei `infra/gcp/setup.sh` über *Hochladen* in die Cloud Shell legen.
3. **GitHub-Variablen**: Die Ausgabe des Skripts unter *GitHub → Settings → Secrets and variables → Actions → Variables* als **Repository variables** eintragen (`GCP_PROJECT_ID`, `GCP_REGION`, `GCP_WIF_PROVIDER`, `GCP_DEPLOY_SA`, `GCP_RUN_SA`, `GCP_SERVICE`, `GCP_AR_REPO`). Es sind keine Geheimnisse.
4. **Ersten Deploy auslösen**: *Actions → Test & Deploy → Run workflow* (Branch `main`). Der Job `cloud-run` schreibt die URL des Dienstes in die Zusammenfassung.
5. **Repository privat stellen**: *GitHub → Settings → General → Danger Zone → Change visibility → Make private*. Danach überspringt der Workflow GitHub Pages automatisch (Pages für private Repos braucht einen bezahlten Plan); die alte Pages-Seite unter *Settings → Pages* abschalten.
6. Optional **eigene Domain**: *Cloud Run → Dienst → Benutzerdefinierte Domains* (oder später ein Load Balancer mit CDN).

## Lokal

```bash
npm run build && node server/server.mjs   # http://localhost:8080, /api/health
docker build -t hafentraining . && docker run -p 8080:8080 hafentraining
```

## Später: Konten

Vorbereitet in `server/server.mjs`: `authenticate(req)` liefert heute immer `null`, `requireUser` schützt Endpunkte (`/api/account` antwortet 401). Schritte:

1. **Identity Platform** (bzw. Firebase Authentication) im Projekt aktivieren – Anmeldung per E-Mail/Google; im Browser liefert das Firebase-SDK ein ID-Token.
2. In `authenticate` das Token aus `Authorization: Bearer …` prüfen (Firebase Admin SDK `verifyIdToken`; das Dienstkonto „run“ braucht dafür keine Extra-Rolle).
3. **Firestore** (Native Mode, `europe-west3`) für Fortschritt, eigene Fahrten und Freischaltungen; „run“ bekommt `roles/datastore.user`.
4. **Bezahlung**: Stripe-Checkout über `/api/checkout`, Webhook `/api/stripe` schreibt die Freischaltung nach Firestore; der Stripe-Schlüssel kommt in den **Secret Manager** und wird mit `--set-secrets` in Cloud Run eingebunden – nie ins Repository.
5. Musterlösungen und bezahlte Aufgaben dann über `/api/…` nur an berechtigte Konten ausliefern statt als statische Dateien.
