import { type PointerEvent as ReactPointerEvent, useEffect, useRef, useState } from "react";
import pkg from "../package.json" with { type: "json" };
import { type AnsiSpan, parseAnsi, stripAnsi } from "./ansi.js";
import productIcon from "./favicon-32.png";
import { MiniIcon } from "./MiniIcon.js";
import { useConnectionState, useTransport } from "./transport-context.js";
import { VariantList } from "./VariantList.js";

const LEFT_WIDTH = "variant-ui.leftWidth";
const LEFT_COLLAPSED = "variant-ui.leftCollapsed";
const SPLIT = "variant-ui.split";
const DEFAULT_WIDTH = 320;
const DEFAULT_SPLIT = 0.5;
const KEYBOARD_WIDTH = 16;
const KEYBOARD_SPLIT = 0.05;

interface Layout {
  width: number;
  collapsed: boolean;
  split: number;
}

const readLayout = (): Layout => {
  try {
    const width = Number(localStorage.getItem(LEFT_WIDTH));
    const split = Number(localStorage.getItem(SPLIT));
    return {
      width: Number.isFinite(width) && width >= 160 && width <= 800 ? width : DEFAULT_WIDTH,
      collapsed: localStorage.getItem(LEFT_COLLAPSED) === "yes",
      split: Number.isFinite(split) && split > 0 && split < 1 ? split : DEFAULT_SPLIT,
    };
  } catch {
    return { width: DEFAULT_WIDTH, collapsed: false, split: DEFAULT_SPLIT };
  }
};

const writeLayout = (key: string, value: string): void => {
  try {
    localStorage.setItem(key, value);
  } catch {
    // A private window can refuse storage. The page keeps the defaults it already showed.
  }
};

const clamp = (value: number, low: number, high: number): number => Math.min(high, Math.max(low, value));

const keyedLines = (lines: string[]): { line: string; key: string }[] => {
  const seen = new Map<string, number>();
  return lines.map((line) => {
    const plain = stripAnsi(line);
    const count = (seen.get(plain) ?? 0) + 1;
    seen.set(plain, count);
    return { line, key: `${plain}#${count}` };
  });
};

const keyedSpans = (spans: AnsiSpan[]): { span: AnsiSpan; key: string }[] => {
  const seen = new Map<string, number>();
  return spans.map((span) => {
    const id = [
      span.text,
      span.color ?? "",
      span.bold ?? "",
      span.dim ?? "",
      span.italic ?? "",
      span.underline ?? "",
    ].join("|");
    const count = (seen.get(id) ?? 0) + 1;
    seen.set(id, count);
    return { span, key: `${id}#${count}` };
  });
};

const atEnd = (element: HTMLElement): boolean => element.scrollHeight - element.scrollTop - element.clientHeight <= 2;

export const App = () => {
  const transport = useTransport();
  const connection = useConnectionState();
  const initial = useState(readLayout)[0];
  const [width, setWidth] = useState(initial.width);
  const [collapsed, setCollapsed] = useState(initial.collapsed);
  const [split, setSplit] = useState(initial.split);
  const [selected, setSelected] = useState<{ slug: string; url: string } | undefined>();
  const [logText, setLogText] = useState("");
  const [filter, setFilter] = useState("");
  const stackRef = useRef<HTMLDivElement>(null);
  const logRef = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  const drag = useRef<{ kind: "list" | "split"; start: number; origin: number } | undefined>(undefined);
  const widthRef = useRef(width);
  const collapsedRef = useRef(collapsed);
  const splitRef = useRef(split);
  widthRef.current = width;
  collapsedRef.current = collapsed;
  splitRef.current = split;
  const [dragging, setDragging] = useState<"list" | "split" | undefined>();

  const follow = (slug: string): void => {
    setLogText("");
    transport.followLog(slug, (text) => {
      setLogText((current) => current + text);
    });
  };

  const open = (slug: string, url: string): void => {
    setSelected({ slug, url });
    follow(slug);
  };

  // biome-ignore lint/correctness/useExhaustiveDependencies: the log text is not read, but a new tail must scroll
  useEffect(() => {
    const element = logRef.current;
    if (element && stick.current) {
      element.scrollTop = element.scrollHeight;
    }
  }, [logText]);

  // Pointer moves are listened on the window: the gripper is only a few pixels wide, and once the pointer
  // crosses into the content frame the frame would swallow the gesture.
  useEffect(() => {
    const move = (event: PointerEvent): void => {
      const current = drag.current;
      if (current === undefined) {
        return;
      }
      if (current.kind === "list") {
        if (collapsedRef.current) {
          return;
        }
        const widthNext = clamp(current.origin + event.clientX - current.start, 160, 800);
        setWidth(widthNext);
        writeLayout(LEFT_WIDTH, String(widthNext));
        return;
      }
      const height = stackRef.current?.clientHeight ?? 0;
      if (height <= 0) {
        return;
      }
      const splitNext =
        Math.round(clamp(current.origin + (event.clientY - current.start) / height, 0.1, 0.9) * 1000) / 1000;
      setSplit(splitNext);
      writeLayout(SPLIT, String(splitNext));
    };
    const end = (): void => {
      if (drag.current === undefined) {
        return;
      }
      drag.current = undefined;
      setDragging(undefined);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
    };
  }, []);

  const startDrag = (kind: "list" | "split") => (event: ReactPointerEvent<HTMLElement>) => {
    if (typeof event.currentTarget.setPointerCapture === "function") {
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    drag.current = {
      kind,
      start: kind === "list" ? event.clientX : event.clientY,
      origin: kind === "list" ? widthRef.current : splitRef.current,
    };
    setDragging(kind);
  };

  const frameFilled = selected !== undefined;
  const logFilled = logText.length > 0;
  const contentFraction = frameFilled && !logFilled ? 0.9 : !frameFilled && logFilled ? 0.1 : split;
  const logFraction = frameFilled && !logFilled ? 0.1 : !frameFilled && logFilled ? 0.9 : 1 - split;

  const query = filter.trim().toLowerCase();
  const lines = logText.split("\n").filter((line, index, all) => {
    if (line === "" && index === all.length - 1) {
      return false;
    }
    return query === "" || stripAnsi(line).toLowerCase().includes(query);
  });

  const resizeList = (next: number): void => {
    if (collapsed) {
      return;
    }
    const widthNext = clamp(next, 160, 800);
    setWidth(widthNext);
    writeLayout(LEFT_WIDTH, String(widthNext));
  };

  const resizeSplit = (next: number): void => {
    const splitNext = Math.round(clamp(next, 0.1, 0.9) * 1000) / 1000;
    setSplit(splitNext);
    writeLayout(SPLIT, String(splitNext));
  };

  return (
    <main className="app" data-connection={connection}>
      {connection === "disconnected" ? (
        <p role="alert" className="notice">
          Disconnected. Showing the last known state; actions are off until the connection returns.
        </p>
      ) : null}
      <div className="workspace">
        <section
          className="list-pane"
          aria-label="Variants"
          style={{ width: collapsed ? "min-content" : `${width}px` }}
        >
          <header className="list-header">
            <span className="brand">
              {collapsed ? (
                <MiniIcon />
              ) : (
                <img className="product-icon" src={productIcon} alt="" width={32} height={32} />
              )}
              {collapsed ? null : <span className="version">{pkg.version}</span>}
            </span>
            <button
              type="button"
              onClick={() => {
                setCollapsed((value) => {
                  const next = !value;
                  writeLayout(LEFT_COLLAPSED, next ? "yes" : "no");
                  return next;
                });
              }}
            >
              {collapsed ? "Expand variants" : "Collapse variants"}
            </button>
          </header>
          <VariantList collapsed={collapsed} onOpen={open} onFollow={follow} />
        </section>
        <hr
          className="gripper"
          aria-orientation="vertical"
          aria-label="Resize variants list"
          aria-valuenow={width}
          aria-valuemin={160}
          aria-valuemax={800}
          tabIndex={0}
          onPointerDown={startDrag("list")}
          onKeyDown={(event) => {
            if (event.key === "ArrowRight") {
              resizeList(width + KEYBOARD_WIDTH);
            } else if (event.key === "ArrowLeft") {
              resizeList(width - KEYBOARD_WIDTH);
            }
          }}
        />
        <div className="stack" ref={stackRef}>
          <div className="content" style={{ flexBasis: `${Math.round(contentFraction * 1000) / 10}%` }}>
            {selected ? <iframe title={`Content of ${selected.slug}`} src={selected.url} /> : null}
          </div>
          <hr
            className="gripper"
            aria-orientation="horizontal"
            aria-label="Resize content and log"
            aria-valuenow={Math.round(split * 100)}
            aria-valuemin={10}
            aria-valuemax={90}
            tabIndex={0}
            onPointerDown={startDrag("split")}
            onKeyDown={(event) => {
              if (event.key === "ArrowDown") {
                resizeSplit(split + KEYBOARD_SPLIT);
              } else if (event.key === "ArrowUp") {
                resizeSplit(split - KEYBOARD_SPLIT);
              }
            }}
          />
          <div className="log-pane" style={{ flexBasis: `${Math.round(logFraction * 1000) / 10}%` }}>
            <input aria-label="Filter log" value={filter} onChange={(event) => setFilter(event.target.value)} />
            <div
              className="log"
              role="log"
              ref={logRef}
              onScroll={() => {
                const element = logRef.current;
                if (element) {
                  stick.current = atEnd(element);
                }
              }}
            >
              {keyedLines(lines).map(({ line, key }) => (
                <div key={key}>
                  {keyedSpans(parseAnsi(line)).map(({ span, key: spanKey }) => (
                    <span
                      key={spanKey}
                      style={{
                        color: span.color,
                        fontWeight: span.bold ? "bold" : undefined,
                        opacity: span.dim ? 0.7 : undefined,
                        fontStyle: span.italic ? "italic" : undefined,
                        textDecoration: span.underline ? "underline" : undefined,
                      }}
                    >
                      {span.text}
                    </span>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>
        {dragging ? <div className="drag-cover" data-kind={dragging} /> : null}
      </div>
    </main>
  );
};
