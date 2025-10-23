const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const hud = document.getElementById('hud');
const nameModal = document.getElementById('nameModal');
const nameInput = document.getElementById('nameInput');
const nameButton = document.getElementById('nameButton');

// Network
let ws;
let playerId = null;
let playerName = null;
let seed = null;
let inputLead = 0;

// Deterministic simulation
let localTick = 0;
let inputBuffer = new Map(); // tick -> input
let myInputs = new Map(); // tick -> input
let lastTickTime = 0;

// World
const GRID_W = 80; // 10px per cell @ 800 width
const GRID_H = 60; // 10px per cell @ 600 height
const CELL = 10;

// Deterministic PRNG
function xorshift(seed) {
  let x = seed;
  return () => {
    x ^= x << 13;
    x ^= x >> 17;
    x ^= x << 5;
    return (x >>> 0) / 0x100000000;
  };
}

// Game simulation
class Sim {
  constructor(seed) {
    this.rand = xorshift(seed);
    this.players = new Map(); // playerId -> { body: [ {x,y} ], dir: {x,y}, alive: bool, color, name }
  }

  addPlayer(playerId, playerName, x, y, dir, color) {
    this.players.set(playerId, {
      body: [ {x, y}, {x: x - dir.x, y: y - dir.y}, {x: x - 2*dir.x, y: y - 2*dir.y} ],
      dir: {...dir},
      alive: true,
      color,
      name: playerName || `Player${playerId.slice(0,4)}`,
      grow: 0,
    });
  }

  applyInput(playerId, input) {
    const p = this.players.get(playerId);
    if (!p || !p.alive) return;
    if (input === 'L' && p.dir.x !== 1) p.dir = {x:-1,y:0};
    if (input === 'R' && p.dir.x !== -1) p.dir = {x:1,y:0};
    if (input === 'U' && p.dir.y !== 1) p.dir = {x:0,y:-1};
    if (input === 'D' && p.dir.y !== -1) p.dir = {x:0,y:1};
  }

  tick(inputsByPlayer) {
    // Apply inputs
    for (const [pid, input] of inputsByPlayer) {
      this.applyInput(pid, input);
    }

    // Create players if they don't exist (from playerNames in frame)
    // This will be handled by the frame message processing

    // Move players
    const occupied = new Map();
    for (const [pid, p] of this.players) {
      if (!p.alive) continue;
      
      const head = p.body[0];
      const nx = (head.x + p.dir.x + GRID_W) % GRID_W;
      const ny = (head.y + p.dir.y + GRID_H) % GRID_H;
      p.body.unshift({x: nx, y: ny});
      if (p.grow > 0) { p.grow--; } else { p.body.pop(); }
      occupied.set(`${nx},${ny}`, (occupied.get(`${nx},${ny}`)||0)+1);
    }

    // Collisions (simple): head-on or into body
    for (const [pid, p] of this.players) {
      if (!p.alive) continue;
      const head = p.body[0];
      const key = `${head.x},${head.y}`;
      if ((occupied.get(key)||0) > 1) { p.alive = false; continue; }
      // Into own body
      for (let i = 1; i < p.body.length; i++) {
        const s = p.body[i];
        if (s.x === head.x && s.y === head.y) { p.alive = false; break; }
      }
    }
  }
}

let sim = null;

// Name modal handling
nameButton.addEventListener('click', () => {
  const name = nameInput.value.trim();
  if (name.length === 0) {
    nameInput.value = `Player${Math.floor(Math.random() * 1000)}`;
    return;
  }
  playerName = name;
  nameModal.classList.add('hidden');
  connect();
});

nameInput.addEventListener('keypress', (e) => {
  if (e.key === 'Enter') {
    nameButton.click();
  }
});

// Focus input on load
window.addEventListener('load', () => {
  nameInput.focus();
});

function connect() {
  ws = new WebSocket('ws://localhost:8080/ws');

  ws.onopen = () => { 
    hud.textContent = 'Connected. Sending name...'; 
    // Send join message with player name
    ws.send(JSON.stringify({ type: 'join', name: playerName }));
  };
  ws.onclose = () => { 
    hud.textContent = 'Disconnected'; 
    nameModal.classList.remove('hidden');
  };
  ws.onerror = (error) => { 
    hud.textContent = 'Error'; 
    nameModal.classList.remove('hidden');
  };

  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.type === 'hello') {
      playerId = msg.playerId;
      seed = msg.seed;
      inputLead = msg.inputLead;
      sim = new Sim(seed);
      hud.textContent = `${playerName} (${playerId.slice(0,8)}) | seed ${seed} | lead ${inputLead}`;
    } else if (msg.type === 'frame') {
      // Store inputs for future ticks
      for (const [pid, input] of Object.entries(msg.inputs)) {
        inputBuffer.set(msg.tick, input);
      }
      
      // Create players from playerNames if they don't exist
      for (const [pid, name] of Object.entries(msg.playerNames)) {
        if (!sim.players.has(pid)) {
          // Generate deterministic position
          const rand = xorshift(seed + pid.charCodeAt(0));
          const x = Math.floor(rand() * (GRID_W - 10)) + 5;
          const y = Math.floor(rand() * (GRID_H - 10)) + 5;
          const dirs = [{x:1,y:0}, {x:-1,y:0}, {x:0,y:1}, {x:0,y:-1}];
          const dir = dirs[Math.floor(rand() * 4)];
          const color = `hsl(${Math.floor(rand() * 360)} 80% 60%)`;
          sim.addPlayer(pid, name, x, y, dir, color);
        }
      }
      
      // Sync local tick with server
      if (localTick === 0) {
        localTick = msg.tick;
      }
    }
  };
}

// Input handling
let pendingInput = null; // 'L','R','U','D' or null
window.addEventListener('keydown', (e) => {
  const key = e.key.toLowerCase();
  if (key === 'arrowleft' || key === 'a') pendingInput = 'L';
  if (key === 'arrowright' || key === 'd') pendingInput = 'R';
  if (key === 'arrowup' || key === 'w') pendingInput = 'U';
  if (key === 'arrowdown' || key === 's') pendingInput = 'D';
});

// Client-side simulation loop
function clientLoop(ts) {
  requestAnimationFrame(clientLoop);
  if (!ws || ws.readyState !== 1 || !sim) return;

  const now = ts;
  const tickInterval = 1000 / 20; // 20 TPS
  
  if (now - lastTickTime >= tickInterval) {
    // Send input for future tick
    if (pendingInput && playerId) {
      const futureTick = localTick + inputLead;
      myInputs.set(futureTick, pendingInput);
      
      ws.send(JSON.stringify({
        type: 'input',
        clientTick: futureTick,
        input: pendingInput
      }));
      
      pendingInput = null;
    }
    
    // Simulate tick
    const inputs = new Map();
    
    // Add my input
    if (myInputs.has(localTick)) {
      inputs.set(playerId, myInputs.get(localTick));
      myInputs.delete(localTick);
    }
    
    // Add other players' inputs from buffer
    if (inputBuffer.has(localTick)) {
      const bufferedInput = inputBuffer.get(localTick);
      // Find which player this input belongs to
      for (const [pid, p] of sim.players) {
        if (pid !== playerId && !inputs.has(pid)) {
          // For now, assume it's for the first other player
          // In a real game, you'd need to track which input belongs to which player
          break;
        }
      }
    }
    
    sim.tick(inputs);
    localTick++;
    lastTickTime = now;
  }

  render();
}

function render() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (!sim) return;
  ctx.fillStyle = '#111';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  // grid
  ctx.strokeStyle = '#182028';
  ctx.lineWidth = 1;
  for (let x = 0; x <= GRID_W; x++) { line(x*CELL, 0, x*CELL, GRID_H*CELL); }
  for (let y = 0; y <= GRID_H; y++) { line(0, y*CELL, GRID_W*CELL, y*CELL); }

  for (const [pid, p] of sim.players) {
    ctx.fillStyle = p.color;
    
    // Draw snake segments
    for (const seg of p.body) {
      rect(seg.x*CELL, seg.y*CELL, CELL, CELL);
    }
    
    // Draw player name above head
    if (p.body.length > 0) {
      const head = p.body[0];
      ctx.fillStyle = '#fff';
      ctx.font = '12px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(p.name, head.x*CELL + CELL/2, head.y*CELL - 5);
    }
  }

  // hud text
  hud.textContent = `${playerName || '...'} (${playerId ? playerId.slice(0,8) : '...'}) | tick ${localTick}`;
}

function line(x1,y1,x2,y2) {
  ctx.beginPath();
  ctx.moveTo(x1+0.5, y1+0.5);
  ctx.lineTo(x2+0.5, y2+0.5);
  ctx.stroke();
}
function rect(x,y,w,h) { ctx.fillRect(x, y, w, h); }

// Start the client loop
requestAnimationFrame(clientLoop);