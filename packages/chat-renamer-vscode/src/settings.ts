import {
  CHAT_PROVIDERS,
  type ChatProvider,
  isChatProvider,
  readTriggerSettings,
  type TriggerSettings,
} from "chat-renamer-api";
import * as vscode from "vscode";

/** `awake` object from `variants.yaml`. Editor keys stay dotted (`awake.when`). */
export type HostAwake = { when?: unknown; cmd?: unknown; graceDelaySecs?: unknown };

/** Options a host extension supplies, such as the `chatRenamer` section of `variants.yaml`. */
export type HostSettings = Partial<TriggerSettings> & { awake?: HostAwake; providers?: { enabled?: unknown } };

/** Trigger settings plus `enable`, which is an editor setting and not a `variants.yaml` field. */
export type RenamerSettings = TriggerSettings & { enabled: boolean };

type Inspected = {
  workspaceFolderValue?: unknown;
  workspaceValue?: unknown;
  globalValue?: unknown;
};

type ConfigReader = {
  get: (key: string) => unknown;
  inspect?: (key: string) => Inspected | undefined;
};

const explicitValue = (config: ConfigReader, key: string): unknown => {
  const inspected = config.inspect?.(key);
  return inspected?.workspaceFolderValue ?? inspected?.workspaceValue ?? inspected?.globalValue;
};

const hostValue = (host: HostSettings, key: string): unknown => {
  if (key === "awake.when") {
    return host.awake?.when;
  }
  if (key === "awake.cmd") {
    return host.awake?.cmd;
  }
  if (key === "awake.graceDelaySecs") {
    return host.awake?.graceDelaySecs;
  }
  return host[key as keyof TriggerSettings];
};

/** `enable` defaults to on. Only a boolean the editor returns counts; anything else stays on. */
const readEnabled = (config: ConfigReader): boolean => {
  const explicit = explicitValue(config, "enable");
  const value = explicit !== undefined ? explicit : config.get("enable");
  return typeof value === "boolean" ? value : true;
};

/**
 * The renamer's effective settings. Per option, a value the user set explicitly in the editor (folder, then workspace,
 * then user settings) wins; then the host-supplied value; then the editor's default, which equals the shared default.
 * `enable` is not taken from the host.
 */
export const readSettings = (section: string, host: HostSettings = {}): RenamerSettings => {
  const config = vscode.workspace.getConfiguration(section);
  return {
    ...readTriggerSettings((key) => {
      const explicit = explicitValue(config, key);
      if (explicit !== undefined) {
        return explicit;
      }
      const supplied = hostValue(host, key);
      return supplied !== undefined ? supplied : config.get(key);
    }),
    enabled: readEnabled(config),
  };
};

/** Whether each provider (a source of chat events) runs. */
export type ProviderSwitches = Record<ChatProvider, boolean>;

const asObject = (value: unknown): Record<string, unknown> | undefined =>
  typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : undefined;

/**
 * The providers that run. Per provider name, a value the user set explicitly in the editor wins over the host-supplied
 * value (`chatRenamer.providers.enabled` of `variants.yaml`), which wins over the editor's default. A provider is
 * enabled unless its value is `false`, so a name that is missing, such as a provider added by a later version, is on.
 * A value that is not an object is the default; an unknown name is ignored and a value that is not a boolean reads
 * as `true`, each reported through `warn`.
 */
export const readProviders = (
  section: string,
  host: HostSettings = {},
  warn: (message: string) => void = () => {},
): ProviderSwitches => {
  const config = vscode.workspace.getConfiguration(section);
  const layers = [
    asObject(explicitValue(config, "providers.enabled")),
    asObject(host.providers?.enabled),
    asObject(config.get("providers.enabled")),
  ];
  const reported = new Set<string>();
  const seen = (message: string): void => {
    if (!reported.has(message)) {
      reported.add(message);
      warn(message);
    }
  };
  for (const layer of layers) {
    for (const [name, value] of Object.entries(layer ?? {})) {
      if (!isChatProvider(name)) {
        seen(`providers.enabled: ignoring unknown provider ${JSON.stringify(name)}`);
      } else if (typeof value !== "boolean") {
        seen(`providers.enabled: ${JSON.stringify(name)} is not true or false, so it stays enabled`);
      }
    }
  }
  return Object.fromEntries(
    CHAT_PROVIDERS.map((name) => {
      for (const layer of layers) {
        const value = layer?.[name];
        if (value !== undefined) {
          return [name, value !== false];
        }
      }
      return [name, true];
    }),
  ) as ProviderSwitches;
};
