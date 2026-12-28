/** How a stage output is presented: wrapped prose, or the monospace code block. */
export type OutputKind = 'text' | 'code';

/**
 * Agents whose output is prose or Markdown-like text (diagnosis, user stories, Gherkin).
 * Every other agent (code, tests, fix, review, unknown) keeps the code presentation.
 */
export const OUTPUT_KIND_BY_AGENT: Readonly<Record<string, OutputKind>> = {
  'bug-diagnoser': 'text',
  'story-writer': 'text',
  'gherkin-writer': 'text',
  'code-generator': 'code',
  'test-generator': 'code',
  'bug-fixer': 'code',
  'code-reviewer': 'code',
};

/** Presentation of a stage by its agent id; unknown agents default to `code`. */
export function outputKind(agentId: string): OutputKind {
  return Object.hasOwn(OUTPUT_KIND_BY_AGENT, agentId) ? OUTPUT_KIND_BY_AGENT[agentId] : 'code';
}
