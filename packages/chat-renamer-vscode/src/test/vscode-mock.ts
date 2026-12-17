/** Minimal runtime stand-in for the `vscode` module. Tests spy on or replace members as needed. */
type TitleListener = (change: { sessionId: string; title?: string }) => void;

export const vscodeMock = {
  /** Unset outside an editor host. A test sets `appName` to make the extension believe it runs in one. */
  env: { appName: undefined as string | undefined, uriScheme: "cursor" },
  extensions: {
    getExtension: (_id: string): { packageJSON: unknown } | undefined => undefined,
    all: [] as { id: string }[],
  },
  /** Cursor's private API object. A test installs the members it needs. */
  cursor: {} as {
    onDidChangeAgentHostSessionCatalogTitle?: (listener: TitleListener) => { dispose(): void };
    listAgentHostSessionCatalog?: (
      limit?: number,
    ) => Promise<Array<{ sessionId: string; title?: string; updatedAt?: number }>>;
    projectAgentHostSessionTitle?: (sessionId: string, title: string) => Promise<void>;
    createAgentHostTurnWatcher?: () => {
      onDidStartTurn: (listener: (event: { sessionId: string; turnId: string }) => void) => { dispose(): void };
      onDidEndTurn: (listener: (event: { sessionId: string; turnId: string }) => void) => { dispose(): void };
      dispose(): void;
    };
  },
  commands: {
    registerCommand: (_command: string, _callback: (...args: unknown[]) => unknown) => ({ dispose: () => {} }),
    executeCommand: async (..._args: unknown[]): Promise<unknown> => undefined,
    getCommands: async (_filterInternal?: boolean): Promise<string[]> => [],
  },
  window: {
    createOutputChannel: (_name: string, _options?: { log: boolean }) => ({
      appendLine: (_line: string) => {},
      trace: (_message: string) => {},
      debug: (_message: string) => {},
      info: (_message: string) => {},
      warn: (_message: string) => {},
      error: (_message: string) => {},
      dispose: () => {},
    }),
    registerUriHandler: (_handler: unknown) => ({ dispose: () => {} }),
    showErrorMessage: async (..._args: unknown[]) => undefined,
    showInformationMessage: async (..._args: unknown[]) => undefined,
    showWarningMessage: async (..._args: unknown[]) => undefined,
  },
  workspace: {
    getConfiguration: (_section: string) => ({ get: (_key: string): unknown => undefined }),
    onDidChangeConfiguration: (_listener: unknown) => ({ dispose: () => {} }),
    workspaceFolders: undefined as undefined | Array<{ uri: { fsPath: string } }>,
  },
};
