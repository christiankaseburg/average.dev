# Palisade Local Observability Stack (Grafana LGTM)

A self-contained local development stack running **Grafana**, **Prometheus**, **Tempo**, **Loki**, and an **OpenTelemetry Collector** via `grafana/otel-lgtm`.

## Quick Start

1. Start the local stack:

   ```bash
   docker compose -f deploy/observability/docker-compose.yml up -d
   ```

   - **Grafana UI**: http://localhost:3001 (`admin` / `admin`) → **Dashboards → Palisade → Palisade Server Performance**
   - **OTLP HTTP endpoint**: `http://localhost:4318`
   - **OTLP gRPC endpoint**: `http://localhost:4317`

2. Start `palisade-api` with OpenTelemetry enabled (defaults to `false` so normal dev/test runs have zero telemetry overhead):

   ```bash
   OTEL_ENABLED=true \
   OTEL_EXPORTER_OTLP_ENDPOINT=http://localhost:4318 \
   OTEL_SLOW_TICK_MS=20 \
   yarn nx serve palisade-api
   ```

3. (Optional) Generate synthetic 20 Hz Survivor load with wave spawning, ~120 structures, gate toggles, and one intentional slow tick to populate every panel immediately:

   ```bash
   OTEL_ENABLED=true \
   OTEL_EXPORTER_OTLP_ENDPOINT=http://localhost:4318 \
   npx tsx apps/palisade-api/scripts/soak-telemetry.ts
   ```

4. Stop the stack when done:

   ```bash
   docker compose -f deploy/observability/docker-compose.yml down
   ```

## Environment Variables (`palisade-api`)

| Variable | Default | Description |
| --- | --- | --- |
| `OTEL_ENABLED` | `false` | Enables OTLP traces, metrics, logs, and event-loop lag monitoring |
| `OTEL_EXPORTER_OTLP_ENDPOINT` | `http://localhost:4318` | Base OTLP HTTP collector URL (`/v1/{traces,metrics,logs}` appended) |
| `OTEL_SERVICE_NAME` | `palisade-api` | `service.name` resource attribute |
| `OTEL_SLOW_TICK_MS` | `20` | Tick duration threshold above which a `palisade.sim.slow_tick` span + correlated warning log are emitted |
| `OTEL_METRIC_EXPORT_INTERVAL_MS` | `10000` | Metric push interval in milliseconds |
| `LOG_LEVEL` | `info` (`silent` in `test`) | Minimum Pino log level |

## Future Production Forwarding

When deploying `palisade-api`, keep the application code unchanged and point `OTEL_EXPORTER_OTLP_ENDPOINT` at a sidecar collector (e.g., Grafana Alloy) that forwards to Grafana Cloud or a self-hosted LGTM instance (such as a Raspberry Pi tunnel).

> Note: Depending on the `grafana/otel-lgtm` version, if a metric name omits its unit suffix in Prometheus, verify exact series names in Grafana **Explore → Prometheus** (prefix `palisade_`).
