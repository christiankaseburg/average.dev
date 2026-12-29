import { monitorEventLoopDelay, type IntervalHistogram } from 'node:perf_hooks';
import { OTLPLogExporter } from '@opentelemetry/exporter-logs-otlp-http';
import { OTLPMetricExporter } from '@opentelemetry/exporter-metrics-otlp-http';
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-http';
import { ExpressInstrumentation } from '@opentelemetry/instrumentation-express';
import { HttpInstrumentation } from '@opentelemetry/instrumentation-http';
import { defaultResource, resourceFromAttributes } from '@opentelemetry/resources';
import { BatchLogRecordProcessor } from '@opentelemetry/sdk-logs';
import { PeriodicExportingMetricReader } from '@opentelemetry/sdk-metrics';
import { NodeSDK } from '@opentelemetry/sdk-node';
import { ATTR_SERVICE_NAME } from '@opentelemetry/semantic-conventions';
import type { TelemetryConfig } from '../config/env';
import { setOtelLogForwarding } from './logger';
import { ensureMetricsInitialized, setEventLoopMonitor } from './metrics';

let sdk: NodeSDK | null = null;
let eventLoopHistogram: IntervalHistogram | null = null;
let enabled = false;

/**
 * Returns whether the OpenTelemetry SDK is currently initialized and exporting.
 */
export function isTelemetryEnabled(): boolean {
  return enabled;
}

/**
 * Initializes OpenTelemetry traces, metrics, logs, and Node event-loop monitoring.
 * Fast no-op when `config.enabled` is false (default for tests and local runs without Grafana).
 */
export async function initTelemetry(config: TelemetryConfig): Promise<void> {
  if (!config.enabled || sdk) {
    return;
  }

  const baseUrl = config.otlpEndpoint.replace(/\/+$/, '');
  const resource = defaultResource().merge(
    resourceFromAttributes({
      [ATTR_SERVICE_NAME]: config.serviceName,
    })
  );

  sdk = new NodeSDK({
    resource,
    traceExporter: new OTLPTraceExporter({
      url: `${baseUrl}/v1/traces`,
    }),
    metricReaders: [
      new PeriodicExportingMetricReader({
        exporter: new OTLPMetricExporter({
          url: `${baseUrl}/v1/metrics`,
        }),
        exportIntervalMillis: config.metricExportIntervalMs,
      }),
    ],
    logRecordProcessors: [
      new BatchLogRecordProcessor({
        exporter: new OTLPLogExporter({
          url: `${baseUrl}/v1/logs`,
        }),
      }),
    ],
    instrumentations: [new HttpInstrumentation(), new ExpressInstrumentation()],
  });

  eventLoopHistogram = monitorEventLoopDelay({ resolution: 20 });
  eventLoopHistogram.enable();
  setEventLoopMonitor(eventLoopHistogram);

  sdk.start();
  ensureMetricsInitialized();
  setOtelLogForwarding(true);
  enabled = true;
}

/**
 * Flushes and shuts down OpenTelemetry exporters and clears event-loop monitoring.
 * Safe to call multiple times or when telemetry was never enabled.
 */
export async function shutdownTelemetry(): Promise<void> {
  setOtelLogForwarding(false);
  enabled = false;

  if (eventLoopHistogram) {
    eventLoopHistogram.disable();
    eventLoopHistogram = null;
  }
  setEventLoopMonitor(null);

  const activeSdk = sdk;
  sdk = null;
  if (activeSdk) {
    await activeSdk.shutdown();
  }
}
