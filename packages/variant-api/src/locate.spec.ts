import { afterEach, describe, expect, it } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { repositoryDirectory } from "./locate.js";
import type { OperationContext } from "./operations/types.js";

const directories: string[] = [];
afterEach(() => {
  for (const directory of directories.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
});

const workspace = (): string => {
  const directory = realpathSync(mkdtempSync(join(tmpdir(), "variant-locate-")));
  directories.push(directory);
  return directory;
};

/** The two fields `repositoryDirectory` reads: the working directory and the resolved `variant.main` and `variant.root`. */
const contextOf = (cwd: string, main?: string, root?: string): OperationContext =>
  ({ cwd, config: { variant: { main, root } } }) as unknown as OperationContext;

describe("repositoryDirectory", () => {
  it("is the working directory when it exists", () => {
    const root = workspace();
    const main = join(root, "app");
    mkdirSync(join(main, "be"), { recursive: true });

    expect(repositoryDirectory(contextOf(join(main, "be"), main, root))).toBe(join(main, "be"));
  });

  it("is variant.main for a start in the variant root", () => {
    const root = workspace();
    const main = join(root, "app");
    mkdirSync(main);

    expect(repositoryDirectory(contextOf(root, main, root))).toBe(main);
  });

  it("is variant.main when the working directory no longer exists", () => {
    const root = workspace();
    const main = join(root, "app");
    mkdirSync(main);
    const gone = join(root, "_v-demo", "example", "be");

    expect(repositoryDirectory(contextOf(gone, main, root))).toBe(main);
  });

  it("creates nothing at the missing working directory", () => {
    const root = workspace();
    const main = join(root, "app");
    mkdirSync(main);
    const gone = join(root, "_v-demo", "be");

    repositoryDirectory(contextOf(gone, main, root));

    expect(existsSync(join(root, "_v-demo"))).toBe(false);
  });

  it("is the working directory when it is missing and variant.main is missing too", () => {
    const root = workspace();
    const gone = join(root, "_v-demo", "be");

    expect(repositoryDirectory(contextOf(gone, join(root, "app"), root))).toBe(gone);
    expect(repositoryDirectory(contextOf(gone, undefined, undefined))).toBe(gone);
  });
});
