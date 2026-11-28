import { spawnSync } from "node:child_process";
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadConfig } from "variant-config";
import { createVariantClient } from "../variant-client.js";

/**
 * Helpers of the database smoke tests (`*.db.spec.ts`, `bun run test:db`).
 * Specification: openspec/specs/meta/local-checks/spec.md (Database smoke tests run on request)
 */

export const NO_ENGINE =
  "no container engine answers: start Docker, Colima or Podman, or set DOCKER_HOST (and TESTCONTAINERS_DOCKER_SOCKET_OVERRIDE for a VM socket)";

const DEFAULT_SOCKET = "unix:///var/run/docker.sock";

/** The endpoint of the current Docker context, `undefined` when `docker` is missing or fails. */
export const dockerContextEndpoint = (env: NodeJS.ProcessEnv = process.env): string | undefined => {
  const result = spawnSync("docker", ["context", "inspect", "--format", "{{.Endpoints.docker.Host}}"], {
    env,
    encoding: "utf8",
  });
  const endpoint = result.status === 0 ? result.stdout.trim() : "";
  return endpoint === "" ? undefined : endpoint;
};

/**
 * The variables to add so the container library finds the engine. An engine in `DOCKER_HOST` is kept as it is. Otherwise the
 * Docker context names it; for a socket that is not the default one, the reaper container mounts the default path inside the VM.
 */
export const engineEnvironment = (
  env: NodeJS.ProcessEnv,
  endpoint: () => string | undefined,
): Record<string, string> => {
  if (env.DOCKER_HOST) {
    return {};
  }
  const host = endpoint();
  if (host === undefined) {
    throw new Error(NO_ENGINE);
  }
  return host.startsWith("unix://") && host !== DEFAULT_SOCKET && !env.TESTCONTAINERS_DOCKER_SOCKET_OVERRIDE
    ? { DOCKER_HOST: host, TESTCONTAINERS_DOCKER_SOCKET_OVERRIDE: "/var/run/docker.sock" }
    : { DOCKER_HOST: host };
};

/** Makes the container library find the engine. Call before starting a container. */
export const selectEngine = (): void => {
  Object.assign(
    process.env,
    engineEnvironment(process.env, () => dockerContextEndpoint()),
  );
};

const IMAGES = {
  postgres: { variable: "VARIANT_DB_TEST_POSTGRES_IMAGE", image: "postgres:17-alpine" },
  mariadb: { variable: "VARIANT_DB_TEST_MARIADB_IMAGE", image: "mariadb:11" },
} as const;

/** The image of the smoke test server: small by default, replaceable by an environment variable. */
export const smokeImage = (type: keyof typeof IMAGES, env: NodeJS.ProcessEnv = process.env): string =>
  env[IMAGES[type].variable] || IMAGES[type].image;

export interface SmokeProject {
  /** The temporary project directory that holds `variants.yaml`. */
  directory: string;
  /** Loads the configuration and creates the client; throws when the configuration is refused. */
  client: () => ReturnType<typeof createVariantClient>;
}

/** A temporary project with this `variants.yaml`, with no worktrees and no ambient environment. Removed when `run` ends. */
export const withSmokeProject = async <T>(yaml: string, run: (project: SmokeProject) => Promise<T>): Promise<T> => {
  const directory = realpathSync(mkdtempSync(join(tmpdir(), "variant-db-smoke-")));
  try {
    writeFileSync(join(directory, "variants.yaml"), yaml);
    return await run({
      directory,
      client: () =>
        createVariantClient({
          config: loadConfig({ cwd: directory, env: {}, environment: () => ({}) }),
          cwd: directory,
          stateDir: join(directory, ".cache", "variants"),
          worktree: false,
        }),
    });
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
};
