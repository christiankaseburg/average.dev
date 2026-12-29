import { context, trace } from '@opentelemetry/api';
import {
  logs,
  SeverityNumber,
  type AnyValue,
  type AnyValueMap,
} from '@opentelemetry/api-logs';
import pino from 'pino';

const LOGGER_NAME = 'palisade-api';
let otelLogForwardingEnabled = false;

function toOtelSeverity(level: number): { severityNumber: SeverityNumber; severityText: string } {
  if (level >= 60) {
    return { severityNumber: SeverityNumber.FATAL, severityText: 'FATAL' };
  }
  if (level >= 50) {
    return { severityNumber: SeverityNumber.ERROR, severityText: 'ERROR' };
  }
  if (level >= 40) {
    return { severityNumber: SeverityNumber.WARN, severityText: 'WARN' };
  }
  if (level >= 30) {
    return { severityNumber: SeverityNumber.INFO, severityText: 'INFO' };
  }
  if (level >= 20) {
    return { severityNumber: SeverityNumber.DEBUG, severityText: 'DEBUG' };
  }
  return { severityNumber: SeverityNumber.TRACE, severityText: 'TRACE' };
}

function toAnyValue(value: unknown): AnyValue {
  if (
    value === null ||
    value === undefined ||
    typeof value === 'string' ||
    typeof value === 'number' ||
    typeof value === 'boolean'
  ) {
    return value;
  }
  if (value instanceof Error) {
    return `${value.name}: ${value.message}`;
  }
  if (Array.isArray(value)) {
    return value.map((item) => toAnyValue(item));
  }
  if (typeof value === 'object') {
    const out: AnyValueMap = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = toAnyValue(v);
    }
    return out;
  }
  return String(value);
}

function emitOtelLog(level: number, args: unknown[]): void {
  if (!otelLogForwardingEnabled) {
    return;
  }

  let body = '';
  const attributes: AnyValueMap = {};

  if (args.length >= 2 && typeof args[0] === 'object' && args[0] !== null) {
    const obj = args[0] as Record<string, unknown>;
    for (const [key, value] of Object.entries(obj)) {
      attributes[key] = toAnyValue(value);
    }
    body = typeof args[1] === 'string' ? args[1] : String(args[1]);
  } else if (args.length >= 1) {
    if (typeof args[0] === 'string') {
      body = args[0];
    } else if (args[0] instanceof Error) {
      body = args[0].message;
      attributes['error.type'] = args[0].name;
      attributes['error.stack'] = args[0].stack ?? '';
    } else {
      body = String(args[0]);
    }
  }

  const activeContext = context.active();
  const spanContext = trace.getSpan(activeContext)?.spanContext();
  if (spanContext && trace.isSpanContextValid(spanContext)) {
    attributes.trace_id = spanContext.traceId;
    attributes.span_id = spanContext.spanId;
  }

  const { severityNumber, severityText } = toOtelSeverity(level);
  logs.getLogger(LOGGER_NAME).emit({
    severityNumber,
    severityText,
    body,
    attributes,
    context: activeContext,
  });
}

/**
 * Structured JSON logger with automatic OTel trace/span correlation and optional
 * in-process OTLP forwarding to Loki (zero worker-thread transport overhead).
 */
export const logger = pino({
  level: process.env.NODE_ENV === 'test' ? 'silent' : 'info',
  mixin() {
    const spanContext = trace.getSpan(context.active())?.spanContext();
    if (!spanContext || !trace.isSpanContextValid(spanContext)) {
      return {};
    }
    return {
      trace_id: spanContext.traceId,
      span_id: spanContext.spanId,
    };
  },
  hooks: {
    logMethod(args, method, level) {
      emitOtelLog(level, args);
      return method.apply(this, args);
    },
  },
});

/**
 * Updates the active minimum log level on the shared Pino logger.
 */
export function configureLogger(level: string): void {
  logger.level = level;
}

/**
 * Toggles direct OTLP log record emission when the OpenTelemetry SDK is active.
 */
export function setOtelLogForwarding(enabled: boolean): void {
  otelLogForwardingEnabled = enabled;
}
