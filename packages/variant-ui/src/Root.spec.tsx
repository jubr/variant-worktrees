import { afterEach, describe, expect, it } from "bun:test";
import { act, cleanup, render, screen } from "@testing-library/react";
import { createMemoryTransport } from "./memory-transport.js";
import { chooseTransport, Root } from "./Root.js";

afterEach(cleanup);

describe("transport choice", () => {
  it("uses the editor's message channel inside a webview", () => {
    const posted: unknown[] = [];

    const transport = chooseTransport(
      { postMessage: (message) => posted.push(message) },
      () => () => {},
      () => {},
    );

    expect(transport.origin).toBe("editor");
    expect(posted).toEqual([{ type: "ready" }]);
  });

  it("uses the server's HTTP API in a browser", () => {
    const transport = chooseTransport(
      undefined,
      () => () => {},
      () => {},
    );

    expect(transport.origin).toBe("server");
    (transport as { close?: () => void }).close?.();
  });
});

describe("output", () => {
  it("does not open a dialog for a reported tail", () => {
    let report: (slug: string, text: string) => void = () => {};
    render(
      <Root
        build={(onOutput) => {
          report = onOutput;
          return createMemoryTransport([{ slug: "demo" }]);
        }}
      />,
    );

    act(() => report("demo", "listening on 3000"));

    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
