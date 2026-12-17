import { mock } from "bun:test";

import { setVariantVersionRunner } from "../variant-version.ts";
import * as vscodeMock from "./mock-vscode.ts";

// The `vscode` module only exists inside an extension host. Unit tests of this package and of the workspace
// packages it embeds get this stand-in instead.
mock.module("vscode", () => vscodeMock);

// Activation checks the `variant` command that Mise provides. Tests never run the real Mise for it.
setVariantVersionRunner(async () => {
  throw new Error("Mise is not run in tests");
});
