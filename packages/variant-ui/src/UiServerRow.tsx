import { Busy, IconButton, RowError } from "./Controls.js";
import type { WatchFacts } from "./model.js";
import { useConnectionState, useTransport } from "./transport-context.js";
import { useAction } from "./use-action.js";

/** The row of the UI server, which records itself as the `variant-ui` watch of `main`. */
export const UiServerRow = ({ watch, onOpen }: { watch: WatchFacts; onOpen: (slug: string, url: string) => void }) => {
  const transport = useTransport();
  const connected = useConnectionState() !== "disconnected";
  const { pending, error, run } = useAction();
  return (
    <li className="variant-row ui-server" aria-label="UI server" aria-busy={pending}>
      <span className="name">
        <span className="slug">UI server</span>
      </span>
      <span className="state" />
      <span className="controls">
        {transport.origin === "editor" ? (
          <>
            {pending ? <Busy /> : null}
            <IconButton
              icon="debug-stop"
              label="Stop UI server"
              disabled={!connected || pending}
              onClick={() => void run(() => transport.down("variant-ui"))}
            />
          </>
        ) : null}
      </span>
      {watch.url ? (
        <button type="button" className="url" onClick={() => onOpen("main", watch.url ?? "")}>
          {watch.url}
        </button>
      ) : (
        <span className="url">‒</span>
      )}
      {error === undefined ? null : <RowError>{error}</RowError>}
    </li>
  );
};
