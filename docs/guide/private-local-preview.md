# Personal preview on this computer

The personal planner runs at [127.0.0.1:3700](http://127.0.0.1:3700/insights). Sign in with the matching Gmail account through development Clerk. Keep [Mara’s demo](http://localhost:3699/forecasts/compare?day=2026-12-14&span=Week#sources) on localhost. These hostnames keep the browser sessions separate.

This is a one-time copy. Changes in the private planner stay local. No automatic refresh or write-back is installed. Forecasts and research start empty if the live database does not have those features. Use **Import forecast** to bring in your own material. Prefer dates that overlap your existing entries.

## Restart an existing copy

With Docker Desktop running and the project dependencies installed, run `node scripts/private-preview.mjs serve` from the project root. The launcher uses the current working tree to prepare a fresh app snapshot in the sibling KairosPrivate folder on the project drive. It keeps the existing private Docker volume. Restart the launcher after changing the app code.

- The private PostgreSQL container publishes no host port. Its separate REST service and app listen only on loopback. Access requires the matching development identity or local administrator credentials.
- The copy leaves out live authentication, purchases, billing, operational logs and provider keys. Local planner access is simulated. New AI generation, email and payment flows are unavailable. Sign-in still uses Clerk and requires internet access.
- Treat the Docker volume, private app cache and local logs as sensitive. Anyone with administrative access to Docker or this computer may be able to read them. Avoid including them in screen shares, source control or support bundles.
- Stop the app with Ctrl+C. Use `docker stop kairos-private-rest kairos-private-db` to stop private storage services while preserving the volume. The separate Mara stack is unaffected.

The importer refuses to populate an existing copy. Never run a fixture reset against personal data.
