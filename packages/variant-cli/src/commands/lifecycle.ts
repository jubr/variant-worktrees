import { command } from "cleye";
import {
  type BootstrapProgress,
  createVariantClient,
  logW,
  primaryWorktree,
  type WatchResult,
  type WorktreeInfo,
} from "variant-api";
import type { CommandDefinition } from "variant-api/commands";
import type { SpecPhase } from "variant-config";
import { renderHelp } from "../help.js";
import { migrateConfigFiles } from "../migration.js";
import { type OutputFormat, renderOutput, stdoutColor } from "../output.js";
import { renderBootstrapProgress } from "../text.js";
import { printWarnings } from "../warnings.js";
import { collectArgs } from "./args.js";
import { reportChatPhase } from "./chat.js";
import { flagSpecsFor } from "./flags.js";

/** The commands that make or reuse a worktree: `--chat-phase` reports from their `onWorktree` hook, the rest before they run. */
const REPORTS_ON_WORKTREE: ReadonlySet<string> = new Set(["create", "provision", "up", "watch"]);

/** The commands whose text names the main checkout under `worktree:`. */
const SHOWS_MAINTREE: ReadonlySet<string> = new Set(["create", "up", "watch"]);

/** The primary checkout of the repository of the working directory; `undefined` outside a git repository. */
const mainTree = (): string | undefined => {
  try {
    return primaryWorktree(process.cwd());
  } catch {
    return undefined;
  }
};

const flagTypes = { string: String, number: Number, boolean: Boolean } as const;

/** The flags of a command. The slug is a global option, so it is not one of them. */
const flagsFor = (definition: CommandDefinition) =>
  Object.fromEntries(
    flagSpecsFor(definition)
      .filter((flag) => flag.name !== "slug")
      .map((flag) => [
        flag.name,
        {
          type: flagTypes[flag.type],
          ...(flag.short ? { alias: flag.short } : {}),
          description: flag.description,
        },
      ]),
  );

/**
 * One cleye command for a library command definition: it runs `execute()` in-process and prints the rendered result.
 * `slug` is the global `-s`/`--slug`, already taken out of the arguments. A positional argument is an error, so a slug
 * typed without `-s` never leaves the command acting on the variant of the current branch.
 */
export const lifecycleCommand = (
  definition: CommandDefinition,
  format: OutputFormat,
  slug?: string,
  chatPhase?: SpecPhase,
) =>
  command(
    {
      name: String(definition.name),
      help: { description: definition.description, render: renderHelp },
      flags: flagsFor(definition),
    },
    async (argv) => {
      const [stray] = argv._ as unknown as string[];
      if (stray !== undefined) {
        throw new Error(
          `Unexpected argument: ${stray}.${definition.args.some((arg) => arg.name === "slug") ? " Name a variant with -s <slug>." : ""}`,
        );
      }
      const flags = argv.flags as Record<string, unknown>;
      const args = collectArgs(definition, flags, slug);
      const client = createVariantClient({ worktree: process.env.VARIANT_WORKTREE !== "0" });
      printWarnings(client.config().warnings);
      migrateConfigFiles(client.config());
      const maintree = format === "text" && SHOWS_MAINTREE.has(String(definition.name)) ? mainTree() : undefined;
      const rendered = {
        format,
        variantRoot: client.config().variant.root,
        verbose: flags.verbose === true,
        color: stdoutColor(process.stdout, process.env),
        ...(maintree === undefined ? {} : { maintree }),
      };
      // AIDEV-NOTE: the global --chat-phase report never fails or stops the command; `--json`/`--yaml` get no extra line
      const report = async (variant: string | undefined): Promise<void> => {
        if (chatPhase === undefined) {
          return;
        }
        try {
          const result = await reportChatPhase(client, {
            ...(variant === undefined ? {} : { slug: variant }),
            phase: chatPhase,
          });
          if (format === "text") {
            console.log(renderOutput("chat", result, rendered));
          }
        } catch (error) {
          logW(`chat phase ${chatPhase} not reported: ${error instanceof Error ? error.message : String(error)}`, {
            step: "chat",
            ...(variant === undefined ? {} : { slug: variant }),
          });
        }
      };
      if (REPORTS_ON_WORKTREE.has(String(definition.name))) {
        args.onWorktree = (info: WorktreeInfo) => report(info.slug);
      } else {
        await report(slug);
      }
      let printedStart = false;
      if (definition.name === "watch" && format === "text" && args.detach !== true) {
        args.onStarted = (started: WatchResult) => {
          printedStart = true;
          console.log(renderOutput("watch", started, rendered));
        };
      }
      // AIDEV-NOTE: bootstrap prints each step as it starts, so the text result has nothing left to print at the end
      let printedProgress = false;
      if (definition.name === "bootstrap" && format === "text") {
        let directory = process.cwd();
        args.onProgress = (event: BootstrapProgress) => {
          printedProgress = true;
          if (event.step === "start") {
            directory = event.directory;
          }
          for (const line of renderBootstrapProgress(event, directory)) {
            console.log(line);
          }
        };
      }
      const result = await definition.execute(client, args);
      printWarnings(client.config().warnings);
      if (!printedProgress && printedStart) {
        const exitCode = (result as { exitCode?: unknown } | undefined)?.exitCode;
        if (typeof exitCode === "number" && exitCode !== 0) {
          console.log(`exit code:  ${exitCode}`);
        }
      } else if (!printedProgress) {
        console.log(renderOutput(String(definition.name), result, rendered));
      }
      const exitCode = (result as { exitCode?: unknown } | undefined)?.exitCode;
      if (typeof exitCode === "number" && exitCode !== 0) {
        process.exitCode = exitCode;
      }
    },
  );
