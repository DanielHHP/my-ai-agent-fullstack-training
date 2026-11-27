export interface AgentConfig {
  host: string;
  port: number;
  gatewayBaseUrl: string;
  gatewayApiKey: string;
  dataDir: string;
  piAgentDir: string;
  piModelsPath: string;
  piModelProvider: string;
  piModelId: string;
  maxConcurrency: number;
  maxQueueSize: number;
  waitTimeoutMaxMs: number;
  runTimeoutMs: number;
  logLevel: string;
}

export class ConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ConfigError";
  }
}

type Environment = Record<string, string | undefined>;

function readString(
  env: Environment,
  name: string,
  defaultValue?: string,
): string {
  const value = env[name]?.trim();
  if (value) {
    return value;
  }
  if (defaultValue !== undefined) {
    return defaultValue;
  }
  throw new ConfigError(`Missing required environment variable: ${name}`);
}

function readInteger(
  env: Environment,
  name: string,
  defaultValue: number,
  minimum: number,
  maximum = Number.MAX_SAFE_INTEGER,
): number {
  const raw = env[name]?.trim();
  const value = raw ? Number(raw) : defaultValue;
  if (
    !Number.isSafeInteger(value) ||
    value < minimum ||
    value > maximum
  ) {
    throw new ConfigError(
      `${name} must be an integer between ${minimum} and ${maximum}`,
    );
  }
  return value;
}

export function loadConfig(env: Environment = process.env): AgentConfig {
  return {
    host: readString(env, "HOST", "0.0.0.0"),
    port: readInteger(env, "PORT", 8080, 1, 65535),
    gatewayBaseUrl: readString(
      env,
      "GATEWAY_BASE_URL",
      "http://gateway:4000",
    ),
    gatewayApiKey: readString(env, "GATEWAY_API_KEY"),
    dataDir: readString(env, "AGENT_DATA_DIR", "/data"),
    piAgentDir: readString(env, "PI_AGENT_DIR", "/data/.pi-agent"),
    piModelsPath: readString(
      env,
      "PI_MODELS_PATH",
      "/app/config/pi/models.json",
    ),
    piModelProvider: readString(env, "PI_MODEL_PROVIDER", "litellm"),
    piModelId: readString(env, "PI_MODEL_ID", "deepseek-flash"),
    maxConcurrency: readInteger(env, "AGENT_MAX_CONCURRENCY", 4, 1),
    maxQueueSize: readInteger(env, "AGENT_MAX_QUEUE_SIZE", 100, 0),
    waitTimeoutMaxMs: readInteger(
      env,
      "AGENT_WAIT_TIMEOUT_MAX_MS",
      120_000,
      1,
    ),
    runTimeoutMs: readInteger(env, "AGENT_RUN_TIMEOUT_MS", 300_000, 1),
    logLevel: readString(env, "LOG_LEVEL", "info"),
  };
}
