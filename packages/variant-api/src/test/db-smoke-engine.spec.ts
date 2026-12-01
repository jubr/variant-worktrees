/**
 * Specification: openspec/specs/meta/local-checks/spec.md (Database smoke tests run on request)
 */
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { dockerContextEndpoint, engineEnvironment, NO_ENGINE, smokeImage } from "./db-smoke.js";

const COLIMA = "unix:///home/dev/.colima/arm/docker.sock";

describe("engineEnvironment", () => {
  it("keeps an engine the environment already names", () => {
    const endpoint = () => {
      throw new Error("the Docker context must not be read");
    };
    expect(engineEnvironment({ DOCKER_HOST: "tcp://10.0.0.5:2375" }, endpoint)).toEqual({});
  });

  it("takes the endpoint of the Docker context when DOCKER_HOST is unset", () => {
    expect(engineEnvironment({}, () => "unix:///var/run/docker.sock")).toEqual({
      DOCKER_HOST: "unix:///var/run/docker.sock",
    });
  });

  it("points the reaper at the socket inside a VM for a non-default socket", () => {
    expect(engineEnvironment({}, () => COLIMA)).toEqual({
      DOCKER_HOST: COLIMA,
      TESTCONTAINERS_DOCKER_SOCKET_OVERRIDE: "/var/run/docker.sock",
    });
  });

  it("keeps a socket override the environment already names", () => {
    expect(
      engineEnvironment({ TESTCONTAINERS_DOCKER_SOCKET_OVERRIDE: "/run/user/1000/docker.sock" }, () => COLIMA),
    ).toEqual({ DOCKER_HOST: COLIMA });
  });

  it("fails naming the engine when nothing answers", () => {
    expect(() => engineEnvironment({}, () => undefined)).toThrow(NO_ENGINE);
    expect(NO_ENGINE).toContain("DOCKER_HOST");
  });
});

describe("dockerContextEndpoint", () => {
  let bin: string;

  beforeEach(() => {
    bin = mkdtempSync(join(tmpdir(), "docker-context-"));
  });

  afterEach(() => {
    rmSync(bin, { recursive: true, force: true });
  });

  const fakeDocker = (script: string): NodeJS.ProcessEnv => {
    writeFileSync(join(bin, "docker"), `#!/bin/sh\n${script}\n`);
    chmodSync(join(bin, "docker"), 0o755);
    return { PATH: bin };
  };

  it("reads the endpoint of the current context", () => {
    const env = fakeDocker(`[ "$*" = "context inspect --format {{.Endpoints.docker.Host}}" ] && echo '${COLIMA}'`);
    expect(dockerContextEndpoint(env)).toBe(COLIMA);
  });

  it("is undefined when docker fails", () => {
    expect(dockerContextEndpoint(fakeDocker("exit 1"))).toBeUndefined();
  });

  it("is undefined when docker is not installed", () => {
    expect(dockerContextEndpoint({ PATH: bin })).toBeUndefined();
  });
});

describe("smokeImage", () => {
  it("defaults to small images", () => {
    expect(smokeImage("postgres", {})).toBe("postgres:17-alpine");
    expect(smokeImage("mariadb", {})).toBe("mariadb:11");
  });

  it("takes the image from the environment", () => {
    expect(smokeImage("mariadb", { VARIANT_DB_TEST_MARIADB_IMAGE: "mariadb:lts" })).toBe("mariadb:lts");
    expect(smokeImage("postgres", { VARIANT_DB_TEST_POSTGRES_IMAGE: "postgres:16-alpine" })).toBe("postgres:16-alpine");
  });
});
