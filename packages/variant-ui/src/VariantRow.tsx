import { useState } from "react";
import { abbreviate } from "variant-config/abbreviate";
import { Busy, IconButton, RowError } from "./Controls.js";
import { ImplodeDialog } from "./ImplodeDialog.js";
import type { Variant } from "./model.js";
import { formatUptime, shownUrl, stateOf, type VariantState } from "./state.js";
import { useConnectionState, useTransport } from "./transport-context.js";
import { useAction } from "./use-action.js";

const STATE_ICON: Record<VariantState, string> = {
  watching: "codicon-circle-filled",
  up: "codicon-arrow-up",
  down: "codicon-circle-outline",
};

const StateBadge = ({ variant }: { variant: Variant }) => {
  const { state, stale } = stateOf(variant);
  return (
    <span className={`state state-${state}`}>
      <span className={`codicon ${STATE_ICON[state]}`} aria-hidden="true" />
      <span data-testid="state">{state}</span>
      {stale ? <span className="stale"> (stale record)</span> : null}
      {variant.uptimeSeconds !== undefined ? (
        <span className="uptime">{formatUptime(variant.uptimeSeconds)}</span>
      ) : null}
    </span>
  );
};

const FIGURE_DASH = "\u2012";

export const VariantRow = ({
  variant,
  collapsed,
  onOpen,
  onFollow,
}: {
  variant: Variant;
  collapsed: boolean;
  onOpen: (slug: string, url: string) => void;
  onFollow: (slug: string) => void;
}) => {
  const transport = useTransport();
  const connected = useConnectionState() !== "disconnected";
  const { pending, error, run } = useAction();
  const [confirming, setConfirming] = useState(false);
  const { slug } = variant;
  const { state } = stateOf(variant);
  const idle = connected && !pending;
  const dirty = variant.implodeClean === false;

  const url = shownUrl(variant);
  const opensFrame = collapsed && url !== undefined && (state === "watching" || state === "up");
  return (
    <li
      className={collapsed ? "variant-row collapsed" : "variant-row"}
      data-slug={slug}
      aria-label={slug}
      aria-busy={pending}
      onClick={() => {
        if (opensFrame && url !== undefined) {
          onOpen(slug, url);
        }
      }}
      onKeyDown={(event) => {
        if ((event.key === "Enter" || event.key === " ") && opensFrame && url !== undefined) {
          event.preventDefault();
          onOpen(slug, url);
        }
      }}
      tabIndex={opensFrame ? 0 : undefined}
    >
      <span className="name">
        {variant.phaseEmoji ? (
          <>
            {/* AIDEV-NOTE: hidden from assistive technology; the row is named by aria-label, the slug alone. */}
            <span className="phase" title={variant.phase} aria-hidden="true">
              {variant.phaseEmoji}
            </span>{" "}
          </>
        ) : null}
        <span className="slug" style={opensFrame ? { textDecoration: "underline" } : undefined}>
          {collapsed ? abbreviate(slug) : slug}
        </span>
        {!collapsed && variant.schemas !== undefined && variant.schemas.length > 0 ? (
          <span className="schemas">{variant.schemas.join(", ")}</span>
        ) : null}
      </span>
      {collapsed ? null : <StateBadge variant={variant} />}
      {collapsed ? null : (
        <span className="controls">
          {pending ? <Busy /> : null}
          {state === "down" ? (
            <IconButton
              icon="play"
              label={`variant watch ${slug}`}
              disabled={!idle}
              onClick={() => void run(() => transport.watch(slug))}
            />
          ) : (
            <IconButton
              icon="debug-stop"
              label={`Stop ${slug}`}
              disabled={!idle}
              onClick={() => void run(() => transport.down(slug))}
            />
          )}
          <IconButton
            icon="output"
            label={`Show output of ${slug}`}
            disabled={!idle || variant.log === undefined}
            onClick={() => {
              onFollow(slug);
              void run(() => transport.showOutput(slug));
            }}
          />
          {slug === "main" ? (
            <span className="implode-slot" />
          ) : (
            <IconButton
              className={dirty ? "implode-dirty" : "implode-clean"}
              icon="explode"
              label={dirty ? `Implode ${slug}, implode would fail` : `Implode ${slug}, implode would succeed`}
              disabled={!idle || dirty}
              onClick={() => {
                if (!dirty) {
                  setConfirming(true);
                }
              }}
            />
          )}
        </span>
      )}
      {collapsed ? null : url === undefined ? (
        <span className="url">{FIGURE_DASH}</span>
      ) : (
        <button type="button" className="url" onClick={() => onOpen(slug, url)}>
          {url}
        </button>
      )}
      {error === undefined ? null : <RowError>{error}</RowError>}
      {confirming ? (
        <ImplodeDialog
          slug={slug}
          onCancel={() => setConfirming(false)}
          onAccept={() => {
            setConfirming(false);
            void run(() => transport.implode(slug, true));
          }}
        />
      ) : null}
    </li>
  );
};
