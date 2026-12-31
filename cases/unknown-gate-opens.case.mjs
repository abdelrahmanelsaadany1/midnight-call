export default {
  id: 'unknown-gate-opens', title: 'Please go to gate undefined', category: 'Travel', level: 'easy',
  site: 'Port Alder Airport', symptom: 'Some passengers are sent to a gate that does not exist, and others see no gate at all.',
  says: { who: 'Kofi, help desk', text: 'A man asked me where gate "undefined" is. I think the screens are broken.' },
  family: 'not-found value counts as true', clue: 'position -1 then found', bugName: 'Truthy -1 from indexOf', goal: 'passengers told the right thing',
  meter: { label: 'Sent to a missing gate', max: 5 }, idLike: '\\bT[0-9]{3}\\b',
  start: 28800000, lasts: 60000,
  tools: ['db.find(table, id)', 'gateFor(flight) returns a gate or null', 'show(ticketNo, flight, gate) returns the screen text'],
  files: {
    'gate.js': { fn: 'gateFor', code: `async function gateFor(flight) {
  const board = await db.find("boards", "today");
  const at = board.flights.indexOf(flight);
  log.info(flight + " is at position " + at + " on the board");

  if (at) {
    log.info("gate found for " + flight);
    return board.gates[at];
  }

  log.info("no gate yet for " + flight);
  return null;
}` },
    'screen.js': { fn: 'show', code: `function show(ticketNo, flight, gate) {
  if (gate === null) {
    log.info(ticketNo + " screen: gate not announced yet");
    return "Gate not announced yet";
  }

  log.info(ticketNo + " screen: go to gate " + gate);
  return "Go to gate " + gate;
}` },
    'ticket.js': { fn: 'askGate', code: `async function askGate(ticketNo) {
  const ticket = await db.find("tickets", ticketNo);
  log.info(ticketNo + " is on flight " + ticket.flight);

  const gate = await gateFor(ticket.flight);
  return show(ticketNo, ticket.flight, gate);
}` },
  },
  variants: [
    { seed: 5, listed: ['PA104', 'PA221', 'PA356', 'PA410'], gates: ['B2', 'C7', 'A4', 'D1'], late: ['PA588', 'PA702'], base: 410 },
    { seed: 31, listed: ['PA640', 'PA118', 'PA973'], gates: ['A9', 'D3', 'B5'], late: ['PA255'], base: 230 },
    { seed: 77, listed: ['PA302', 'PA815', 'PA467', 'PA159', 'PA733'], gates: ['C1', 'C2', 'A6', 'B8', 'D4'], late: ['PA920', 'PA081'], base: 650 },
  ],
  sim(kit, app) {
    const { listed, gates, late, base } = kit.variant;
    const flights = [listed[2], late[0], listed[1], listed[0], listed[1], late[late.length - 1], listed[listed.length - 1], listed[0], listed[2]];
    const tickets = flights.map((flight, i) => ({ id: 'T' + (base + i * 3), flight }));
    const db = kit.db({ tables: { tickets, boards: [{ id: 'today', flights: listed, gates }] } });
    const list = tickets.map(t => ({ ...t }));
    const right = v => listed.includes(v.flight) ? 'Go to gate ' + gates[listed.indexOf(v.flight)] : 'Gate not announced yet';
    const lost = () => list.filter(v => typeof v.a?.value === 'string' && v.a.value.includes('undefined')).length;
    return {
      give: { db }, meter: lost,
      good: () => [list.filter(v => v.a?.value === right(v)).length, list.length],
      play() {
        list.forEach((v, i) => { v.a = kit.visit(v.id, i * 800, () => app.askGate(v.id)); });
        list.forEach((v, i) => kit.at(i * 800 + 600, () => {
          if (typeof v.a.value === 'string' && v.a.value.includes('undefined')) kit.say('ERROR', v.id + ' holder at the help desk: there is no gate like that');
        }));
      },
      check() {
        const open = v => listed.includes(v.flight);
        return [
          { kind: 'works', name: 'Flights on the board show their gate', bad: list.filter(v => open(v) && v.a.value !== right(v)).map(v => v.id + ' on ' + v.flight + ' saw: ' + v.a.value) },
          { kind: 'safe', name: 'Other flights say not announced', bad: list.filter(v => !open(v) && v.a.value !== right(v)).map(v => v.id + ' on ' + v.flight + ' saw: ' + v.a.value) },
        ];
      },
    };
  },
  hints: ['Follow one passenger who got a gate that does not exist. Which flight, and what did the gate search say?', 'Look at the position numbers. Which of them lead to "gate found", and which do not?', 'indexOf gives 0 for the first item and -1 for a missing one. In an if, only 0 counts as false.'],
  explain: 'indexOf returns -1 when nothing is found, and -1 counts as true in an if. The first flight has position 0, which counts as false. Compare with -1 instead.',
  fix: { 'gate.js': `async function gateFor(flight) {
  const board = await db.find("boards", "today");
  const at = board.flights.indexOf(flight);
  log.info(flight + " is at position " + at + " on the board");

  if (at !== -1) {
    log.info("gate found for " + flight);
    return board.gates[at];
  }

  log.info("no gate yet for " + flight);
  return null;
}` },
  alsoFixes: [
    { why: 'zero or more', 'gate.js': `async function gateFor(flight) {
  const board = await db.find("boards", "today");
  const at = board.flights.indexOf(flight);
  return at >= 0 ? board.gates[at] : null;
}` },
    { why: 'ask includes', 'gate.js': `async function gateFor(flight) {
  const board = await db.find("boards", "today");
  if (!board.flights.includes(flight)) return null;
  return board.gates[board.flights.indexOf(flight)];
}` },
  ],
  fakes: [
    { why: 'hide it on the screen', 'screen.js': `function show(ticketNo, flight, gate) {
  if (!gate) return "Gate not announced yet";
  return "Go to gate " + gate;
}` },
    { why: 'greater than zero', 'gate.js': `async function gateFor(flight) {
  const board = await db.find("boards", "today");
  const at = board.flights.indexOf(flight);
  return at > 0 ? board.gates[at] : null;
}` },
  ],
};
