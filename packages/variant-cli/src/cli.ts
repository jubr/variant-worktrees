#!/usr/bin/env node
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { cli } from "cleye";
import {
  LogLevel,
  log,
  platformToken,
  renderVersion,
  repositoryUrl,
  resolveVersionFacts,
  runtimeToken,
  runWatchRelay,
  versionColor,
} from "variant-api";
import { commands, LIFECYCLE_COMMANDS } from "variant-api/commands";
import pkg from "../package.json" with { type: "json" };
import { takeChatPhase } from "./chat-phase-flag.js";
import { takeDirectory } from "./chdir.js";
import { rewriteDeprecatedInitFlags } from "./commands/deprecated-init-flags.js";
import { CLI_ONLY_COMMANDS, cliOnlyCommands } from "./commands/index.js";
import { lifecycleCommand } from "./commands/lifecycle.js";
import { renderHelp, renderTopHelp } from "./help.js";
import { takeLogLevel } from "./ipc-log.js";
import { attachLogLevel, finishCliLog } from "./ipc-vscode.js";
import { GLOBAL_FLAGS, type OutputFormat } from "./output.js";
import { takeSlug } from "./slug-flag.js";

declare const VARIANT_BUILD_DATE: string | undefined;
declare const VARIANT_BUILD_VARIANT: string | undefined;
declare const VARIANT_BUILD_RUNTIME: string | undefined;

/** Stamp captured when this file was bundled. Empty when the CLI runs from source. */
const bakedVersion = (): { date?: string; variant?: string } => ({
  ...(typeof VARIANT_BUILD_DATE === "string" ? { date: VARIANT_BUILD_DATE } : {}),
  ...(typeof VARIANT_BUILD_VARIANT === "string" ? { variant: VARIANT_BUILD_VARIANT } : {}),
});

/** The jubr/bun-slim build number a compile stamped for the runtime it embedded; `undefined` when it named none. */
const bakedRuntimeBuild = (): string | undefined =>
  typeof VARIANT_BUILD_RUNTIME === "string" ? VARIANT_BUILD_RUNTIME : undefined;

const { version } = pkg;

/** Takes the global output flags out of the arguments, wherever they stand, and returns the format they ask for. */
const takeFormat = (argv: string[]): { args: string[]; format: OutputFormat } => {
  const asked = GLOBAL_FLAGS.filter(({ name }) => argv.includes(`--${name}`));
  if (asked.length > 1) {
    throw new Error(`Use either ${asked.map(({ name }) => `--${name}`).join(" or ")}, not both.`);
  }
  const flags = GLOBAL_FLAGS.map(({ name }) => `--${name}`);
  return { args: argv.filter((arg) => !flags.includes(arg)), format: (asked[0]?.name ?? "text") as OutputFormat };
};

if (process.argv.includes("--internal-watch-relay")) {
  await runWatchRelay();
} else {
  let servesMcp = false;
  try {
    const { args: withoutDir } = takeDirectory(process.argv.slice(2));
    const { args: withoutLevel, level } = takeLogLevel(withoutDir);
    const { args: withoutSlug, slug } = takeSlug(withoutLevel);
    const { args: withoutPhase, phase: chatPhase } = takeChatPhase(withoutSlug);
    const { args: parsedArgs, format } = takeFormat(withoutPhase);
    const requested = parsedArgs.find((arg) => !arg.startsWith("-"));
    // AIDEV-NOTE: --file and --mise stay out of the command definition so help and docs omit them
    const rewritten =
      requested === "init" || requested === "bootstrap" ? rewriteDeprecatedInitFlags(parsedArgs) : undefined;
    const args = rewritten?.args ?? parsedArgs;
    for (const warning of rewritten?.warnings ?? []) {
      console.error(`warning: ${warning}`);
    }
    // AIDEV-NOTE: `variant mcp` owns standard output and its own log sink, so the CLI's sink and its end line stay off.
    servesMcp = requested === "mcp" && !args.includes("--help") && !args.includes("-h");
    if (!servesMcp) {
      attachLogLevel(level, { directory: process.cwd(), ...(slug === undefined ? {} : { slug }) });
    }
    const known = (name: string): boolean =>
      commands.some((definition) => definition.name === name) ||
      (CLI_ONLY_COMMANDS as readonly string[]).includes(name);
    if (requested !== undefined && !known(requested)) {
      throw new Error(`Unknown command: ${requested}. Run variant --help for the commands.`);
    }
    /** The text `--version` prints; the top-level help starts with it. */
    const versionText = (): string => {
      const directory = dirname(fileURLToPath(import.meta.url));
      const facts = resolveVersionFacts(directory, new Date(), bakedVersion());
      return renderVersion({
        version,
        platform: platformToken(process.platform, process.arch),
        runtime: runtimeToken(undefined, bakedRuntimeBuild()),
        date: facts.date,
        variant: facts.variant,
        banner: process.stdout.isTTY === true,
        color: versionColor({ isTTY: process.stdout.isTTY === true, NO_COLOR: process.env.NO_COLOR }),
        repository: repositoryUrl(),
      });
    };
    const asksForHelp = args.length === 0 || args.includes("--help") || args.includes("-h");
    if (args.includes("--version") && requested === undefined) {
      process.stdout.write(versionText());
    } else {
      if (!args.includes("--help") && !args.includes("-h")) {
        const name = args.find((arg) => !arg.startsWith("-"));
        if (name !== undefined && name !== "config" && name !== "list" && LIFECYCLE_COMMANDS.has(name)) {
          log(LogLevel.info, args.slice(args.indexOf(name)).join(" "));
        }
      }
      const extended = requested === undefined && asksForHelp;
      if (extended) {
        process.stdout.write(`${versionText()}\n`);
      }
      await cli(
        {
          name: "variant",
          version,
          help: {
            description: "Database variants for git worktrees",
            render: extended ? renderTopHelp : renderHelp,
          },
          strictFlags: true,
          commands: [
            ...commands.map((definition) => lifecycleCommand(definition, format, slug, chatPhase)),
            ...cliOnlyCommands(format, slug),
          ],
        },
        undefined,
        args.length === 0 ? ["--help"] : args,
      );
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  } finally {
    if (!servesMcp) {
      await finishCliLog();
    }
  }
}
