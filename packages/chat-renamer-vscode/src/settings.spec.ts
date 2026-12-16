import { afterEach, describe, expect, it, spyOn } from "bun:test";
import * as vscode from "vscode";

import { readProviders, readSettings } from "./settings";

type Inspect = { globalValue?: unknown; workspaceValue?: unknown; workspaceFolderValue?: unknown };

const configure = (inspected: Record<string, Inspect>, effective: Record<string, unknown> = {}) =>
  spyOn(vscode.workspace, "getConfiguration").mockImplementation((() => ({
    get: (key: string) => effective[key],
    inspect: (key: string) => inspected[key],
  })) as unknown as typeof vscode.workspace.getConfiguration);

describe("readSettings", () => {
  afterEach(() => {
    configure({});
  });

  it("falls back to the defaults when nothing is set", () => {
    configure({});

    expect(readSettings("section")).toEqual({
      trigger: "titleEvent",
      hookScope: "workspace",
      activationPatterns: [
        "/[a-z]+-spec-[a-z]+\\s+@\\S+/[A-Za-z0-9_]+-([A-Za-z0-9_-]+)/?(?=\\s|$)",
        "/[a-z]+-spec-[a-z]+\\s+@_work-([A-Za-z0-9_-]+)/?(?=\\s|$)",
        "/[a-z]+-spec-[a-z]+\\s+([A-Za-z0-9_-]+)",
      ],
      worktreePrefixes: [],
      renameExistingDays: 7,
      titleEventPromptLines: 10,
      awakeWhen: "chatsActive",
      awakeCmd: "/usr/bin/caffeinate -disu -w ${extensionHostPid}",
      graceDelaySecs: 180,
      enabled: true,
    });
  });

  it("takes the editor's default when the host supplies nothing and the user set nothing", () => {
    configure({}, { renameExistingDays: 14 });

    expect(readSettings("section").renameExistingDays).toBe(14);
  });

  it("uses the host-supplied value over the editor's default", () => {
    configure({}, { renameExistingDays: 7 });

    expect(readSettings("section", { renameExistingDays: 30 }).renameExistingDays).toBe(30);
  });

  it("lets a value the user set explicitly win over the host-supplied one", () => {
    configure({ renameExistingDays: { globalValue: 0 } }, { renameExistingDays: 0 });

    expect(readSettings("section", { renameExistingDays: 30 }).renameExistingDays).toBe(0);
  });

  it("layers titleEventPromptLines editor over host over default", () => {
    configure({}, { titleEventPromptLines: 10 });
    expect(readSettings("section").titleEventPromptLines).toBe(10);
    expect(readSettings("section", { titleEventPromptLines: 20 }).titleEventPromptLines).toBe(20);

    configure({ titleEventPromptLines: { globalValue: 5 } }, { titleEventPromptLines: 5 });
    expect(readSettings("section", { titleEventPromptLines: 20 }).titleEventPromptLines).toBe(5);
  });

  it("prefers the folder value over the workspace value over the user value", () => {
    configure({ trigger: { globalValue: "titleEvent", workspaceValue: "hook" } });
    expect(readSettings("section", { trigger: "titleEvent" }).trigger).toBe("hook");

    configure({ trigger: { globalValue: "titleEvent", workspaceValue: "titleEvent", workspaceFolderValue: "hook" } });
    expect(readSettings("section").trigger).toBe("hook");
  });

  it("reads host-supplied lists", () => {
    configure({});

    const settings = readSettings("section", { worktreePrefixes: ["_work-"], activationPatterns: [] });

    expect(settings.worktreePrefixes).toEqual(["_work-"]);
    expect(settings.activationPatterns).toEqual([]);
  });

  it("treats enable as on unless it is boolean false", () => {
    configure({});
    expect(readSettings("variant").enabled).toBe(true);

    configure({ enable: { globalValue: false } });
    expect(readSettings("variant").enabled).toBe(false);

    configure({}, { enable: false });
    expect(readSettings("variant").enabled).toBe(false);

    configure({ enable: { globalValue: "no" } });
    expect(readSettings("variant").enabled).toBe(true);
  });

  it("layers awake editor over host over default", () => {
    configure({});
    expect(readSettings("chat-renamer")).toMatchObject({
      awakeWhen: "chatsActive",
      awakeCmd: "/usr/bin/caffeinate -disu -w ${extensionHostPid}",
      graceDelaySecs: 180,
    });

    configure({}, {});
    expect(
      readSettings("chat-renamer", {
        awake: { when: "never", cmd: "/usr/bin/caffeinate -disu -w ${extensionHostPid}", graceDelaySecs: 0 },
      }),
    ).toMatchObject({
      awakeWhen: "never",
      awakeCmd: "/usr/bin/caffeinate -disu -w ${extensionHostPid}",
      graceDelaySecs: 0,
    });

    configure({ "awake.when": { globalValue: "chatsActive" } }, { "awake.when": "chatsActive" });
    expect(readSettings("chat-renamer", { awake: { when: "never" } }).awakeWhen).toBe("chatsActive");
  });

  it("asks the editor for the section it was given", () => {
    const spy = configure({});

    readSettings("variant");

    expect(spy.mock.calls.at(-1)?.[0]).toBe("variant");
  });
});

describe("readProviders", () => {
  afterEach(() => {
    configure({});
  });

  const both = { "Claude Code Extension": true, "Cursor/Grok Build IDE": true };

  it("enables both providers by default", () => {
    configure({});
    expect(readProviders("section")).toEqual(both);
  });

  it("enables a provider that is missing from a saved value", () => {
    configure({ "providers.enabled": { globalValue: { "Cursor/Grok Build IDE": false } } });
    expect(readProviders("section")).toEqual({ "Claude Code Extension": true, "Cursor/Grok Build IDE": false });
  });

  it("reads a value that is not an object as the default", () => {
    configure({ "providers.enabled": { globalValue: "off" } }, { "providers.enabled": ["x"] });
    expect(readProviders("section")).toEqual(both);
  });

  it("ignores an unknown name with a warning that names it", () => {
    const warnings: string[] = [];
    configure({ "providers.enabled": { globalValue: { "Claude Code Extension": true, Vim: false } } });

    expect(readProviders("section", {}, (message) => warnings.push(message))).toEqual(both);
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain("Vim");
  });

  it("reads a value that is not a boolean as enabled with a warning that names the property", () => {
    const warnings: string[] = [];
    configure({ "providers.enabled": { globalValue: { "Claude Code Extension": "off" } } });

    expect(readProviders("section", {}, (message) => warnings.push(message))).toEqual(both);
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain("Claude Code Extension");
  });

  it("allows every provider to be off", () => {
    configure({
      "providers.enabled": { globalValue: { "Claude Code Extension": false, "Cursor/Grok Build IDE": false } },
    });
    expect(readProviders("section")).toEqual({ "Claude Code Extension": false, "Cursor/Grok Build IDE": false });
  });

  it("takes the host value over the default and the editor value over the host value, per name", () => {
    configure({ "providers.enabled": { workspaceValue: { "Claude Code Extension": true } } });
    const host = { providers: { enabled: { "Claude Code Extension": false, "Cursor/Grok Build IDE": false } } };

    expect(readProviders("section", host)).toEqual({ "Claude Code Extension": true, "Cursor/Grok Build IDE": false });
  });

  it("takes the editor's effective value when the user saved nothing and the host supplies nothing", () => {
    configure({}, { "providers.enabled": { "Claude Code Extension": false, "Cursor/Grok Build IDE": true } });
    expect(readProviders("section")).toEqual({ "Claude Code Extension": false, "Cursor/Grok Build IDE": true });
  });

  it("lets a host value win over the editor's default object", () => {
    configure({}, { "providers.enabled": both });
    const host = { providers: { enabled: { "Cursor/Grok Build IDE": false } } };
    expect(readProviders("section", host)).toEqual({ "Claude Code Extension": true, "Cursor/Grok Build IDE": false });
  });
});
