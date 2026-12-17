/**
 * The first letter or digit of each word of `name`, lowercased.
 * Words end at characters that are not letters or digits, and before a capital that follows a lowercase letter.
 * A name with no letter or digit is `app`.
 *
 * Specification: openspec/specs/variant-config/cfg-settings/spec.md
 */
export const abbreviate = (name: string): string => {
  const letters = name
    .split(/[^A-Za-z0-9]+|(?<=[a-z])(?=[A-Z])/)
    .filter((word) => word !== "")
    .map((word) => word.charAt(0).toLowerCase())
    .join("");
  return letters === "" ? "app" : letters;
};
