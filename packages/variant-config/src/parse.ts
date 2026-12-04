import { z } from "zod/v4";

/**
 * Specification: openspec/specs/variant-config/core/spec.md (variants.yaml schema)
 */

export interface ParsedConfig<T> {
  data: T;
  /** One `<file>: unknown key <path>` per key the schema does not define; those keys are not in `data`. */
  warnings: string[];
}

type UnrecognizedKeysIssue = z.core.$ZodIssueUnrecognizedKeys;

const isUnrecognized = (issue: z.core.$ZodIssue): issue is UnrecognizedKeysIssue => issue.code === "unrecognized_keys";

const keyPath = (path: readonly PropertyKey[], key: string): string => [...path, key].map(String).join(".");

const container = (root: unknown, path: readonly PropertyKey[]): Record<PropertyKey, unknown> | undefined => {
  let current: unknown = root;
  for (const segment of path) {
    if (typeof current !== "object" || current === null) {
      return undefined;
    }
    current = (current as Record<PropertyKey, unknown>)[segment];
  }
  return typeof current === "object" && current !== null ? (current as Record<PropertyKey, unknown>) : undefined;
};

const withWarnings = (error: z.ZodError, warnings: readonly string[]): z.ZodError => {
  if (warnings.length === 0) {
    return error;
  }
  const merged = new z.ZodError(error.issues);
  Object.defineProperty(merged, "message", { value: `${error.message}\n${warnings.join("\n")}` });
  return merged;
};

/**
 * Parses `data` with a strict schema and turns the one tolerated violation, a key the schema does not define, into a
 * warning: the key is dropped from a copy of `data` and reported with the file and its path. Any other violation throws
 * the `ZodError`, with the warnings found so far appended to its message. The loop ends because every pass deletes
 * exactly the keys it reported.
 */
export const parseConfig = <S extends z.ZodType>(schema: S, data: unknown, file: string): ParsedConfig<z.output<S>> => {
  const working = structuredClone(data);
  const warnings: string[] = [];
  for (;;) {
    const result = schema.safeParse(working);
    if (result.success) {
      return { data: result.data, warnings };
    }
    const unknownKeys = result.error.issues.filter(isUnrecognized);
    for (const issue of unknownKeys) {
      for (const key of issue.keys) {
        warnings.push(`${file}: unknown key ${keyPath(issue.path, key)}`);
      }
    }
    if (unknownKeys.length !== result.error.issues.length) {
      throw withWarnings(result.error, warnings);
    }
    let deleted = 0;
    for (const issue of unknownKeys) {
      const target = container(working, issue.path);
      for (const key of issue.keys) {
        if (target && key in target) {
          delete target[key];
          deleted += 1;
        }
      }
    }
    if (deleted === 0) {
      throw withWarnings(result.error, warnings);
    }
  }
};

export interface OperationalParse<T> {
  data?: T;
  warnings: string[];
}

const issuePath = (path: readonly PropertyKey[]): string => path.map(String).join(".");

const isPlain = (value: unknown): value is Record<PropertyKey, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** Deletes the value at `path`. A missing leaf drops its parent, so a required field that was removed does not stick. */
const removeAt = (root: Record<PropertyKey, unknown>, path: readonly PropertyKey[]): "leaf" | "parent" | "none" => {
  if (path.length === 0) {
    return "none";
  }
  const parentPath = path.slice(0, -1);
  const leaf = path[path.length - 1] as PropertyKey;
  const parent = parentPath.length === 0 ? root : container(root, parentPath);
  if (Array.isArray(parent) && typeof leaf === "number" && leaf >= 0 && leaf < parent.length) {
    parent.splice(leaf, 1);
    return "leaf";
  }
  if (isPlain(parent) && leaf in parent) {
    delete parent[leaf];
    return "leaf";
  }
  if (parentPath.length === 0) {
    return "none";
  }
  return removeAt(root, parentPath) === "none" ? "none" : "parent";
};

/**
 * Parses an operational file. Unknown keys and invalid values are dropped, each with one warning, and the rest is
 * returned. A value that is not an object, or a document no pass can repair, contributes no data and one warning that
 * names the file. `variants.yaml` stays on `parseConfig`, which still throws.
 * Specification: openspec/specs/variant-config/core/spec.md
 */
export const parseOperational = <S extends z.ZodType>(
  schema: S,
  data: unknown,
  file: string,
): OperationalParse<z.output<S>> => {
  if (!isPlain(data)) {
    return { warnings: [`${file}: unreadable`] };
  }
  const working = structuredClone(data);
  const warnings: string[] = [];
  for (let pass = 0; pass < 64; pass += 1) {
    const result = schema.safeParse(working);
    if (result.success) {
      return { data: result.data, warnings };
    }
    let deleted = 0;
    for (const issue of result.error.issues) {
      if (isUnrecognized(issue)) {
        const target = container(working, issue.path);
        for (const key of issue.keys) {
          if (!isPlain(target) || !(key in target)) {
            continue;
          }
          delete target[key];
          deleted += 1;
          const warning = `${file}: unknown key ${keyPath(issue.path, key)}`;
          if (!warnings.includes(warning)) {
            warnings.push(warning);
          }
        }
        continue;
      }
      const removed = removeAt(working, issue.path);
      if (removed === "none") {
        continue;
      }
      deleted += 1;
      const warning = `${file}: invalid ${issuePath(issue.path)}`;
      if (!warnings.includes(warning)) {
        warnings.push(warning);
      }
    }
    if (deleted === 0) {
      return { warnings: [`${file}: unreadable`] };
    }
  }
  return { warnings: [`${file}: unreadable`] };
};
