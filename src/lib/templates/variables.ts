function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Extracts {{variable}} placeholders from a string.
 */
export function extractTemplateVariables(content: string): string[] {
  const matches = content.match(/\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g) || [];
  const vars = new Set<string>();
  for (const m of matches) {
    const name = m.replace(/\{\{\s*|\s*\}\}/g, "");
    if (name) vars.add(name);
  }
  return Array.from(vars);
}

/**
 * Renders {{variable}} placeholders in subject, html, and text.
 * HTML values are escaped to prevent injection unless raw is explicitly needed.
 */
export function renderTemplateString(
  template: string,
  variables: Record<string, string | number | boolean | null | undefined>,
  escapeForHtml: boolean = false
): string {
  return template.replace(/\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g, (_match, key: string) => {
    const val = variables[key];
    if (val === undefined || val === null) return "";
    const str = String(val);
    return escapeForHtml ? escapeHtml(str) : str;
  });
}
