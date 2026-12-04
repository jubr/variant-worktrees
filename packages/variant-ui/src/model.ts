/** What the app knows about the watch of a running variant; a subset of the records `variant list` returns. */
export interface WatchFacts {
  port?: number;
  pid?: number;
  url?: string;
  alive?: boolean;
  uptimeSeconds?: number;
}

/** One variant as the app needs it: the fields of a `list` record that the rows show or decide on. */
export interface Variant {
  slug: string;
  mode?: "up" | "watch";
  url?: string;
  watches?: Record<string, WatchFacts>;
  uptimeSeconds?: number;
  log?: string;
  /** Earlier birth time of the variant directory and its `variants.local.yaml`. */
  createdMs?: number;
  /** Later modification time of the variant directory and its `variants.local.yaml`. */
  changedMs?: number;
  /** Whether implode without force would succeed. Absent means the host did not say. */
  implodeClean?: boolean;
  /** Sorted schema names when the variant has `db.multi`. Absent otherwise. */
  schemas?: string[];
  /** The highest spec phase reported for the variant, such as `iterate-done`. Absent until one was. */
  phase?: string;
  /** The emoji of `phase`; the row shows it in front of the slug. */
  phaseEmoji?: string;
}
