// Minimal typing for the one Node API the dark-only spec uses (no @types/node in this project).
declare module 'node:fs' {
  export function readFileSync(path: string, encoding: 'utf8'): string;
}
