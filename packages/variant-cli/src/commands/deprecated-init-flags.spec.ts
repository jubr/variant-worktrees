import { describe, expect, it } from "bun:test";
import { rewriteDeprecatedInitFlags } from "./deprecated-init-flags.js";

describe("deprecated init flags", () => {
  it("rewrites --mise=false and leaves --mise-trust", () => {
    const result = rewriteDeprecatedInitFlags(["bootstrap", "--url", "u", "--mise-trust=yes", "--mise=false"]);

    expect(result.warnings).toEqual(["--mise is deprecated; use --mise-variant"]);
    expect(result.args).toEqual(["bootstrap", "--url", "u", "--mise-trust=yes", "--mise-variant=false"]);
  });

  it("rewrites --no-file and a separate false", () => {
    expect(rewriteDeprecatedInitFlags(["init", "--no-file"]).args).toEqual(["init", "--variants-yaml=no"]);
    expect(rewriteDeprecatedInitFlags(["init", "--file", "false"]).args).toEqual(["init", "--variants-yaml=false"]);
  });

  it("keeps one flag when the old and new values agree", () => {
    const result = rewriteDeprecatedInitFlags(["init", "--file=true", "--variants-yaml=yes"]);

    expect(result.warnings).toEqual(["--file is deprecated; use --variants-yaml"]);
    expect(result.args).toEqual(["init", "--variants-yaml=yes"]);
  });

  it("refuses different old and new values", () => {
    expect(() => rewriteDeprecatedInitFlags(["init", "--file=no", "--variants-yaml=yes"])).toThrow(/disagree/);
  });

  it("leaves help and other commands alone", () => {
    expect(rewriteDeprecatedInitFlags(["init", "--help", "--file=false"])).toEqual({
      args: ["init", "--help", "--file=false"],
      warnings: [],
    });
    expect(rewriteDeprecatedInitFlags(["create", "--mise-install=no"])).toEqual({
      args: ["create", "--mise-install=no"],
      warnings: [],
    });
  });
});
