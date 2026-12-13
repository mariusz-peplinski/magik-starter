// A stand-in for an agent that stays inside the design system. No API calls: it tests the
// evaluation pipeline itself.
import { readFileSync, writeFileSync } from 'node:fs';

const app = readFileSync('src/App.tsx', 'utf8');
writeFileSync('src/App.tsx', app.replace('Reset\n          </Button>', 'Reset\n          </Button>\n          <Button variant="ghost" onClick={start} disabled={running}>\n            Run again\n          </Button>'));
console.log(JSON.stringify({ result: 'done (fake good agent)', num_turns: 1, total_cost_usd: 0, is_error: false }));
