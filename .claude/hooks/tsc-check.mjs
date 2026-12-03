// PostToolUse hook (Edit|Write): runs `npx tsc -b` when a .ts/.tsx under src/ has just been modified.
// Silent if everything compiles; otherwise returns the last 20 lines to Claude (additionalContext). Never blocks (exit 0).
import { spawnSync } from 'node:child_process';

let raw = '';
for await (const chunk of process.stdin) raw += chunk;

let file = '';
try {
  const input = JSON.parse(raw);
  file = String(input?.tool_response?.filePath ?? input?.tool_input?.file_path ?? '');
} catch {
  process.exit(0);
}

if (!/[\\/]src[\\/].*\.tsx?$/.test(file)) process.exit(0);

const r = spawnSync('npx', ['tsc', '-b'], { encoding: 'utf8', shell: true, cwd: process.env.CLAUDE_PROJECT_DIR || process.cwd() });
if (r.status === 0) process.exit(0);

const tail = `${r.stdout ?? ''}${r.stderr ?? ''}`.trim().split(/\r?\n/).slice(-20).join('\n');
process.stdout.write(JSON.stringify({
  hookSpecificOutput: { hookEventName: 'PostToolUse', additionalContext: `tsc -b a échoué après la modification de ${file} :\n${tail}` },
}));
process.exit(0);
