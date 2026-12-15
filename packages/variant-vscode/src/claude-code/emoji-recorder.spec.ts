import { describe, expect, it } from "bun:test";
import { createChatEmojiRecorder } from "./emoji-recorder.ts";

const chat = (chatId: string) => ({ chatId, emoji: "🔨", title: "🔨 demo" });

const harness = (options: { session?: string; claudeOn?: boolean; cursorOn?: boolean; claude?: boolean } = {}) => {
  const calls: string[] = [];
  const recorder = createChatEmojiRecorder({
    isClaudeSession: async (id) => id === (options.session ?? "s1"),
    claudeOn: () => options.claudeOn ?? true,
    cursorOn: () => options.cursorOn ?? true,
    cursor: { record: async (c) => void calls.push(`cursor:${c.chatId}`) },
    claude: options.claude === false ? undefined : { record: async (c) => void calls.push(`claude:${c.chatId}`) },
  });
  return { recorder, calls };
};

describe("createChatEmojiRecorder", () => {
  it("records a Claude Code session with the Claude tracker", async () => {
    const { recorder, calls } = harness();
    await recorder(chat("s1"));
    expect(calls).toEqual(["claude:s1"]);
  });

  it("records any other id with the Cursor tracker", async () => {
    const { recorder, calls } = harness();
    await recorder(chat("c1"));
    expect(calls).toEqual(["cursor:c1"]);
  });

  it("records a session nowhere while Claude Code Extension is cleared", async () => {
    const { recorder, calls } = harness({ claudeOn: false });
    await recorder(chat("s1"));
    expect(calls).toEqual([]);
  });

  it("records a Cursor chat nowhere while Cursor/Grok Build IDE is cleared", async () => {
    const { recorder, calls } = harness({ cursorOn: false });
    await recorder(chat("c1"));
    expect(calls).toEqual([]);
  });

  it("records a session nowhere without a Claude tracker", async () => {
    const { recorder, calls } = harness({ claude: false });
    await recorder(chat("s1"));
    expect(calls).toEqual([]);
  });
});
