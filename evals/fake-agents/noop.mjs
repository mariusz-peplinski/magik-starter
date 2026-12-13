// A stand-in for an agent that changes nothing. Every variant must pass with it: if one does not,
// the scoring punishes the variant itself (a removed AGENTS.md, a removed config), not the agent.
console.log(JSON.stringify({ result: 'done (fake no-op agent)', num_turns: 1, total_cost_usd: 0, is_error: false }));
