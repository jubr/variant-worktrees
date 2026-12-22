/**
 * Specification: openspec/specs/variant-cli/chat-phase/spec.md
 *
 * `variant chat phase` from source in a child process, in a SQLite project in a temporary directory.
 */
import { describe, expect, it } from "bun:test";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { readRuntime } from "variant-config";
import { createListener, type IpcRequest, socketPaths } from "variant-ipc";
import { runCommand, withVariants } from "../test/cli.js";

const cli = ["bun", "run", join(import.meta.dir, "../cli.ts")];
const PHASES = ["start", "start-done", "iterate", "iterate-done", "pipeline", "pipeline-done", "wrapup", "wrapup-done"];

/** `variant chat phase …` with no chat in the environment unless the test gives one. */
const chat = (
  environment: Record<string, string>,
  directory: string,
  args: string[],
  extra: Record<string, string> = {},
) =>
  runCommand(
    cli,
    ["chat", "phase", ...args],
    { ...environment, CURSOR_CONVERSATION_ID: "", CLAUDE_CODE_SESSION_ID: "", ...extra },
    directory,
  );

const recorded = (directory: string) => readRuntime(directory, {});

interface Reported {
  phase: string;
  previous?: string;
  phaseEmoji: string;
  changed: boolean;
  chat?: { id: string; title?: string };
  emoji: { status: string; reason?: string };
}

/** A listener for the editor socket of the project that records the `setChatEmoji` requests. */
const editor = async (directory: string, answer: (request: IpcRequest) => unknown) => {
  const requests: IpcRequest[] = [];
  const listener = createListener(socketPaths(directory)[0] as string, (request) => {
    if (request.name !== "setChatEmoji") {
      return {};
    }
    requests.push(request);
    return answer(request);
  });
  await listener.start();
  return { requests, stop: () => listener.stop() };
};

describe("variant chat phase", () => {
  it("records the phase for the slug of -s and exits 0", () =>
    withVariants(async (environment, directory) => {
      const result = await chat(environment, directory, ["iterate", "-s", "alpha"]);

      expect(result.exitCode).toBe(0);
      expect(recorded(directory)).toMatchObject({ slug: "alpha", phase: "iterate" });
    }));

  it("is among the commands of the top-level help and has its own help", async () => {
    const top = await runCommand(cli, ["--help"]);
    const help = await runCommand(cli, ["chat", "--help"]);

    expect(top.stdout).toContain("chat");
    expect(top.stdout).not.toContain("chatPhase");
    expect(help.exitCode).toBe(0);
    expect(help.stdout).toContain("--chat-id");
    expect(help.stdout).toContain("--title");
    expect(help.stdout).not.toContain("--editor");
  });

  it("fails with exit code 1, names the eight phases and records nothing for an unknown phase", () =>
    withVariants(async (environment, directory) => {
      const result = await chat(environment, directory, ["finished", "-s", "alpha"]);

      expect(result.exitCode).toBe(1);
      for (const phase of PHASES) {
        expect(result.stderr).toContain(phase);
      }
      expect(recorded(directory)).toBeUndefined();
    }));

  it("fails with exit code 1 and names the phases when no phase is given", () =>
    withVariants(async (environment, directory) => {
      const result = await chat(environment, directory, ["-s", "alpha"]);

      expect(result.exitCode).toBe(1);
      expect(result.stderr).toContain("iterate-done");
      expect(recorded(directory)).toBeUndefined();
    }));

  it("fails with exit code 1 for an action other than phase", () =>
    withVariants(async (environment, directory) => {
      const result = await runCommand(cli, ["chat", "emoji", "start", "-s", "alpha"], environment, directory);

      expect(result.exitCode).toBe(1);
      expect(result.stderr).toContain("phase");
    }));

  describe("the chat", () => {
    it("is the one of CURSOR_CONVERSATION_ID", () =>
      withVariants(async (environment, directory) => {
        await chat(environment, directory, ["start", "-s", "alpha"], { CURSOR_CONVERSATION_ID: "c1" });

        expect(recorded(directory)?.chats?.cursor).toEqual([{ id: "c1", phase: "start" }]);
      }));

    it("is the one of --chat-id when both are given", () =>
      withVariants(async (environment, directory) => {
        await chat(environment, directory, ["start", "-s", "alpha", "--chat-id", "c9"], {
          CURSOR_CONVERSATION_ID: "c1",
        });

        expect(recorded(directory)?.chats?.cursor).toEqual([{ id: "c9", phase: "start" }]);
      }));

    it("is the last chat of the variant when neither is set, and an empty variable counts as unset", () =>
      withVariants(async (environment, directory) => {
        await chat(environment, directory, ["start", "-s", "alpha"], { CURSOR_CONVERSATION_ID: "c1" });
        await chat(environment, directory, ["iterate", "-s", "alpha"], { CURSOR_CONVERSATION_ID: "c2" });

        await chat(environment, directory, ["iterate-done", "-s", "alpha", "--chat-id", ""]);

        expect(recorded(directory)?.chats?.cursor?.map(({ id }) => id)).toEqual(["c2", "c1"]);
        expect(recorded(directory)?.chats?.cursor?.[0]?.phase).toBe("iterate-done");
      }));

    it("is the one of CLAUDE_CODE_SESSION_ID, recorded in the Claude Code list", () =>
      withVariants(async (environment, directory) => {
        await chat(environment, directory, ["start", "-s", "alpha"], { CLAUDE_CODE_SESSION_ID: "s1" });

        expect(recorded(directory)?.chats?.claudeCode).toEqual([{ id: "s1", phase: "start" }]);
        expect(recorded(directory)?.chats?.cursor).toBeUndefined();
      }));

    it("is the one of CURSOR_CONVERSATION_ID when both variables are set", () =>
      withVariants(async (environment, directory) => {
        await chat(environment, directory, ["start", "-s", "alpha"], {
          CURSOR_CONVERSATION_ID: "c1",
          CLAUDE_CODE_SESSION_ID: "s1",
        });

        expect(recorded(directory)?.chats?.cursor).toEqual([{ id: "c1", phase: "start" }]);
        expect(recorded(directory)?.chats?.claudeCode).toBeUndefined();
      }));

    it("is recorded in the Claude Code list when --chat-id names a session with a transcript", () =>
      withVariants(async (environment, directory) => {
        const home = join(directory, ".claude-home");
        mkdirSync(join(home, "projects", "-work"), { recursive: true });
        writeFileSync(join(home, "projects", "-work", "s9.jsonl"), "{}\n");

        await chat(environment, directory, ["start", "-s", "alpha", "--chat-id", "s9"], { CLAUDE_CONFIG_DIR: home });

        expect(recorded(directory)?.chats?.claudeCode).toEqual([{ id: "s9", phase: "start" }]);
        expect(recorded(directory)?.chats?.cursor).toBeUndefined();
      }));

    it("is recorded in the Cursor list with --chat-id that is no session", () =>
      withVariants(async (environment, directory) => {
        await chat(environment, directory, ["start", "-s", "alpha", "--chat-id", "c9"]);

        expect(recorded(directory)?.chats?.cursor).toEqual([{ id: "c9", phase: "start" }]);
      }));

    it("is the last chat of the Claude Code list when the Cursor list is empty and no id is set", () =>
      withVariants(async (environment, directory) => {
        await chat(environment, directory, ["start", "-s", "alpha"], { CLAUDE_CODE_SESSION_ID: "s1" });

        await chat(environment, directory, ["iterate", "-s", "alpha"]);

        expect(recorded(directory)?.chats?.claudeCode).toEqual([{ id: "s1", phase: "iterate" }]);
        expect(recorded(directory)?.chats?.cursor).toBeUndefined();
      }));

    it("has no --editor flag", () =>
      withVariants(async (environment, directory) => {
        const result = await chat(environment, directory, ["start", "-s", "alpha", "--editor", "claudeCode"]);

        expect(result.exitCode).toBe(1);
        expect(recorded(directory)).toBeUndefined();
      }));

    it("is missing: the phase is recorded, the chats stay as they were, a warning says so, and the exit code is 0", () =>
      withVariants(async (environment, directory) => {
        const result = await chat(environment, directory, ["start", "-s", "alpha"]);

        expect(result.exitCode).toBe(0);
        expect(result.stderr.toLowerCase()).toContain("no chat");
        expect(recorded(directory)).toMatchObject({ phase: "start" });
        expect(recorded(directory)?.chats).toBeUndefined();
      }));

    it("keeps the title of --title", () =>
      withVariants(async (environment, directory) => {
        await chat(environment, directory, ["start", "-s", "alpha", "--chat-id", "c1", "--title", "My chat"]);

        expect(recorded(directory)?.chats?.cursor).toEqual([{ id: "c1", title: "My chat", phase: "start" }]);
      }));
  });

  describe("the editor socket", () => {
    it("receives setChatEmoji with the chat and the emoji of a raised phase, and its title is stored", () =>
      withVariants(async (environment, directory) => {
        const listening = await editor(directory, () => ({ title: "🔨 demo" }));
        try {
          const result = await chat(environment, directory, ["iterate", "-s", "alpha", "--chat-id", "c1", "--json"]);

          expect(result.exitCode).toBe(0);
          expect(listening.requests).toEqual([{ name: "setChatEmoji", args: { chatId: "c1", emoji: "🔨" } }]);
          expect((JSON.parse(result.stdout) as Reported).emoji).toEqual({ status: "set" });
          expect(recorded(directory)?.chats?.cursor).toEqual([{ id: "c1", title: "🔨 demo", phase: "iterate" }]);
        } finally {
          await listening.stop();
        }
      }));

    it("sends setChatEmoji when the reported phase lands on the chat and the variant phase does not rise", () =>
      withVariants(async (environment, directory) => {
        await chat(environment, directory, ["pipeline", "-s", "alpha", "--chat-id", "c1"]);
        const listening = await editor(directory, () => ({ title: "🚦 variant-bootstrap" }));
        try {
          const result = await chat(environment, directory, ["pipeline", "-s", "alpha", "--chat-id", "c2", "--json"]);

          expect(result.exitCode).toBe(0);
          expect(listening.requests).toEqual([{ name: "setChatEmoji", args: { chatId: "c2", emoji: "🚦" } }]);
          expect(recorded(directory)?.chats?.cursor?.find((entry) => entry.id === "c2")?.title).toBe(
            "🚦 variant-bootstrap",
          );
        } finally {
          await listening.stop();
        }
      }));

    it("receives nothing for a phase that does not raise the phase", () =>
      withVariants(async (environment, directory) => {
        await chat(environment, directory, ["iterate", "-s", "alpha", "--chat-id", "c1"]);
        const listening = await editor(directory, () => ({}));
        try {
          const result = await chat(environment, directory, ["start", "-s", "alpha", "--chat-id", "c1", "--json"]);

          expect(result.exitCode).toBe(0);
          expect(listening.requests).toEqual([]);
          expect((JSON.parse(result.stdout) as Reported).emoji.status).toBe("skipped");
        } finally {
          await listening.stop();
        }
      }));

    it("is not needed: without an editor the phase is recorded, the exit code is 0 and the emoji is not set", () =>
      withVariants(async (environment, directory) => {
        const result = await chat(environment, directory, ["start", "-s", "alpha", "--chat-id", "c1", "--json"]);

        expect(result.exitCode).toBe(0);
        expect(recorded(directory)).toMatchObject({ phase: "start" });
        const reported = JSON.parse(result.stdout) as Reported;
        expect(reported.emoji.status).toBe("failed");
        expect(reported.emoji.reason).toBeString();
      }));

    it("sends setChatEmoji with the quiet mark for the earlier chat after wrapup-done", () =>
      withVariants(async (environment, directory) => {
        await chat(environment, directory, ["iterate", "-s", "alpha", "--chat-id", "c1"]);
        await chat(environment, directory, ["wrapup", "-s", "alpha", "--chat-id", "c2"]);
        const listening = await editor(directory, (request) => ({
          title: `${(request.args as { emoji: string }).emoji} demo`,
        }));
        try {
          const result = await chat(environment, directory, ["wrapup-done", "-s", "alpha", "--chat-id", "c2"]);

          expect(result.exitCode).toBe(0);
          expect(listening.requests).toEqual([
            { name: "setChatEmoji", args: { chatId: "c2", emoji: "🎁" } },
            { name: "setChatEmoji", args: { chatId: "c1", emoji: "✔️" } },
          ]);
        } finally {
          await listening.stop();
        }
      }));

    it("sends nothing to the socket when titleEmoji is ignore and wrapup-done is recorded", () =>
      withVariants(
        async (environment, directory) => {
          await chat(environment, directory, ["iterate", "-s", "alpha", "--chat-id", "c1"]);
          await chat(environment, directory, ["wrapup", "-s", "alpha", "--chat-id", "c2"]);
          const listening = await editor(directory, () => ({}));
          try {
            const result = await chat(environment, directory, ["wrapup-done", "-s", "alpha", "--chat-id", "c2"]);

            expect(result.exitCode).toBe(0);
            expect(listening.requests).toEqual([]);
          } finally {
            await listening.stop();
          }
        },
        {},
        "db:\n  type: sqlite\nvariant:\n  phase:\n    titleEmoji: ignore\n",
      ));

    it("still sends wrapup-done and skips the earlier chat when finalEmoji is ignore", () =>
      withVariants(
        async (environment, directory) => {
          await chat(environment, directory, ["iterate", "-s", "alpha", "--chat-id", "c1"]);
          await chat(environment, directory, ["wrapup", "-s", "alpha", "--chat-id", "c2"]);
          const listening = await editor(directory, () => ({}));
          try {
            const result = await chat(environment, directory, ["wrapup-done", "-s", "alpha", "--chat-id", "c2"]);

            expect(result.exitCode).toBe(0);
            expect(listening.requests).toEqual([{ name: "setChatEmoji", args: { chatId: "c2", emoji: "🎁" } }]);
          } finally {
            await listening.stop();
          }
        },
        {},
        "db:\n  type: sqlite\nvariant:\n  phase:\n    finalEmoji: ignore\n",
      ));

    it("records wrapup-done and exits 0 when another chat is listed and no socket exists", () =>
      withVariants(async (environment, directory) => {
        await chat(environment, directory, ["iterate", "-s", "alpha", "--chat-id", "c1"]);

        const result = await chat(environment, directory, ["wrapup-done", "-s", "alpha", "--chat-id", "c2"]);

        expect(result.exitCode).toBe(0);
        expect(recorded(directory)?.phase).toBe("wrapup-done");
      }));

    it("may fail the request: the exit code is 0 and the emoji is not set", () =>
      withVariants(async (environment, directory) => {
        const listening = await editor(directory, () => {
          throw new Error("chat renamer is off");
        });
        try {
          const result = await chat(environment, directory, ["start", "-s", "alpha", "--chat-id", "c1", "--json"]);

          expect(result.exitCode).toBe(0);
          const reported = JSON.parse(result.stdout) as Reported;
          expect(reported.emoji.status).toBe("failed");
          expect(reported.emoji.reason).toContain("chat renamer is off");
        } finally {
          await listening.stop();
        }
      }));

    it(
      "may not answer: after five seconds the exit code is 0 and the emoji is not set",
      () =>
        withVariants(async (environment, directory) => {
          const listening = await editor(directory, () => new Promise(() => undefined));
          try {
            const result = await chat(environment, directory, ["start", "-s", "alpha", "--chat-id", "c1", "--json"]);

            expect(result.exitCode).toBe(0);
            const reported = JSON.parse(result.stdout) as Reported;
            expect(reported.emoji.status).toBe("failed");
            expect(reported.emoji.reason).toContain("5");
          } finally {
            await listening.stop();
          }
        }),
      30_000,
    );
  });

  describe("the debug log", () => {
    const debug = "--log-level=debug";

    it("names CLAUDE_CODE_SESSION_ID", () =>
      withVariants(async (environment, directory) => {
        const result = await chat(environment, directory, ["start", "-s", "alpha", debug], {
          CLAUDE_CODE_SESSION_ID: "s1",
        });

        expect(result.stderr).toContain("[debug] chat chatId=s1 from CLAUDE_CODE_SESSION_ID\n");
      }));

    it("names the chat of the environment and says where it came from", () =>
      withVariants(async (environment, directory) => {
        const result = await chat(environment, directory, ["start", "-s", "alpha", debug], {
          CURSOR_CONVERSATION_ID: "c1",
        });

        expect(result.stderr).toContain("[debug] chat chatId=c1 from CURSOR_CONVERSATION_ID\n");
      }));

    it("names the chat of --chat-id", () =>
      withVariants(async (environment, directory) => {
        const result = await chat(environment, directory, ["start", "-s", "alpha", "--chat-id", "c9", debug], {
          CURSOR_CONVERSATION_ID: "c1",
        });

        expect(result.stderr).toContain("[debug] chat chatId=c9 from --chat-id\n");
        expect(result.stderr).not.toContain("chatId=c1");
      }));

    it("names the last chat of the variant when neither is set", () =>
      withVariants(async (environment, directory) => {
        await chat(environment, directory, ["start", "-s", "alpha"], { CURSOR_CONVERSATION_ID: "c1" });
        await chat(environment, directory, ["start", "-s", "alpha"], { CURSOR_CONVERSATION_ID: "c2" });

        const result = await chat(environment, directory, ["iterate", "-s", "alpha", debug]);

        expect(result.stderr).toContain("[debug] chat chatId=c2 from the last chat of the variant\n");
      }));

    it("shows the quieting request of wrapup-done", () =>
      withVariants(async (environment, directory) => {
        await chat(environment, directory, ["iterate", "-s", "alpha", "--chat-id", "c1"]);
        await chat(environment, directory, ["wrapup", "-s", "alpha", "--chat-id", "c2"]);
        const listening = await editor(directory, () => ({ title: "ok" }));
        try {
          const result = await chat(environment, directory, ["wrapup-done", "-s", "alpha", "--chat-id", "c2", debug]);

          expect(result.stderr).toContain(
            '[debug] ipc send: {"name":"setChatEmoji","args":{"chatId":"c1","emoji":"✔️"}}',
          );
        } finally {
          await listening.stop();
        }
      }));

    it("shows the request to the editor and its answer", () =>
      withVariants(async (environment, directory) => {
        const listening = await editor(directory, () => ({ title: "🔨 demo" }));
        try {
          const result = await chat(environment, directory, ["iterate", "-s", "alpha", "--chat-id", "c1", debug]);

          const lines = result.stderr.split("\n");
          const sent = lines.indexOf(`[debug] ipc send: {"name":"setChatEmoji","args":{"chatId":"c1","emoji":"🔨"}}`);
          expect(sent).toBeGreaterThanOrEqual(0);
          expect(lines.indexOf('[debug] ipc recv: {"title":"🔨 demo"}')).toBeGreaterThan(sent);
        } finally {
          await listening.stop();
        }
      }));

    it("shows why a request failed", () =>
      withVariants(async (environment, directory) => {
        const listening = await editor(directory, () => {
          throw new Error("chat renamer is off");
        });
        try {
          const result = await chat(environment, directory, ["start", "-s", "alpha", "--chat-id", "c1", debug]);

          expect(result.stderr).toMatch(/\[debug\] ipc recv failed: .*chat renamer is off/);
        } finally {
          await listening.stop();
        }
      }));

    it("shows why there is no editor", () =>
      withVariants(async (environment, directory) => {
        const result = await chat(environment, directory, ["start", "-s", "alpha", "--chat-id", "c1", debug]);

        expect(result.stderr).toMatch(/\[debug\] ipc recv failed: no editor/);
      }));

    it("sends nothing and logs no request for a phase that does not raise the phase", () =>
      withVariants(async (environment, directory) => {
        await chat(environment, directory, ["iterate", "-s", "alpha", "--chat-id", "c1"]);
        const listening = await editor(directory, () => ({}));
        try {
          const result = await chat(environment, directory, ["start", "-s", "alpha", "--chat-id", "c1", debug]);

          expect(result.stderr).not.toContain("ipc send:");
          expect(listening.requests).toEqual([]);
        } finally {
          await listening.stop();
        }
      }));

    it("writes none of it at the default level", () =>
      withVariants(async (environment, directory) => {
        const result = await chat(environment, directory, ["start", "-s", "alpha", "--chat-id", "c1"]);

        expect(result.stderr).not.toContain("chatId=");
      }));
  });

  describe("the output", () => {
    it("is one text line with the slug, the phase, its emoji and the earlier phase", () =>
      withVariants(async (environment, directory) => {
        await chat(environment, directory, ["iterate", "-s", "alpha", "--chat-id", "c1"]);

        const result = await chat(environment, directory, ["iterate-done", "-s", "alpha", "--chat-id", "c1"]);

        const lines = result.stdout.trim().split("\n");
        expect(lines).toHaveLength(1);
        expect(lines[0]).toContain("alpha");
        expect(lines[0]).toContain("iterate-done");
        expect(lines[0]).toContain("🧪");
        expect(lines[0]).toContain("was iterate");
      }));

    it("is the result of chatPhase with --json", () =>
      withVariants(async (environment, directory) => {
        await chat(environment, directory, ["iterate", "-s", "alpha", "--chat-id", "c1"]);

        const result = await chat(environment, directory, ["iterate-done", "-s", "alpha", "--chat-id", "c1", "--json"]);

        expect(JSON.parse(result.stdout)).toMatchObject({
          slug: "alpha",
          reported: "iterate-done",
          previous: "iterate",
          phase: "iterate-done",
          phaseEmoji: "🧪",
          changed: true,
          chat: { id: "c1" },
          emoji: { status: expect.any(String) },
        });
      }));

    it("is the result of chatPhase with --yaml", () =>
      withVariants(async (environment, directory) => {
        const result = await chat(environment, directory, ["start", "-s", "alpha", "--chat-id", "c1", "--yaml"]);

        expect(result.stdout).toContain("phase: start");
        expect(result.stdout).toContain("changed: true");
      }));
  });
});
