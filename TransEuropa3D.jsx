import { useState, useEffect, useRef, useCallback } from "react";

// ══════════════════════════════════════════════════════
//  CONSTANTS
// ══════════════════════════════════════════════════════
const ROAD_W   = 2000;   // world width before wrap
const NUM_LANES = 4;
const LANE_NAMES = ["FAST", "LANE 2", "LANE 3", "TRUCKS"];

// How wide/tall each vehicle is in world units (used for collision)
const V_SIZE = { truck: { w: 110, h: 36 }, car: { w: 72, h: 28 }, emergency: { w: 72, h: 28 }, player: { w: 110, h: 36 } };

const CITIES = [
  { name: "Berlin", x: 120, y: 60, country: "DE" },
  { name: "Paris", x: 280, y: 80, country: "FR" },
  { name: "Amsterdam", x: 190, y: 30, country: "NL" },
  { name: "Warsaw", x: 420, y: 50, country: "PL" },
  { name: "Vienna", x: 380, y: 110, country: "AT" },
  { name: "Milan", x: 310, y: 160, country: "IT" },
  { name: "Madrid", x: 120, y: 200, country: "ES" },
  { name: "Prague", x: 360, y: 70, country: "CZ" },
  { name: "Budapest", x: 420, y: 120, country: "HU" },
  { name: "Bucharest", x: 500, y: 150, country: "RO" },
];

const CARGO_TYPES = [
  { type: "Electronics",      icon: "📦", value: 8500,  weight: 12 },
  { type: "Automotive Parts", icon: "⚙️", value: 12000, weight: 18 },
  { type: "Food & Beverages", icon: "🍎", value: 4200,  weight: 22 },
  { type: "Pharmaceuticals",  icon: "💊", value: 18000, weight: 8  },
  { type: "Machinery",        icon: "🔩", value: 15000, weight: 25 },
  { type: "Textiles",         icon: "🧵", value: 3800,  weight: 14 },
];

const TRUCK_MODELS = [
  { id: 1, name: "Volvo FH16",       hp: 750, range: 1400, cost: 180000, color: "#e63946" },
  { id: 2, name: "Scania R730",      hp: 730, range: 1350, cost: 165000, color: "#457b9d" },
  { id: 3, name: "Mercedes Actros",  hp: 600, range: 1200, cost: 145000, color: "#2a9d8f" },
];

const WEATHERS = ["☀️ Clear", "🌧️ Rain", "❄️ Snow", "🌫️ Fog", "⛈️ Storm"];

// ══════════════════════════════════════════════════════
//  VEHICLE FACTORY  — x is world position (0..ROAD_W)
// ══════════════════════════════════════════════════════
function mkV(id, type, lane, x, baseSpd, color, label) {
  return { id, type, lane, targetLane: lane, x, spd: baseSpd, baseSpd, color, label, brake: false, blink: 0, hp: 100 };
}

function initVehicles() {
  // Spread vehicles well apart so no instant overlap
  return [
    mkV(1,  "player",    2,  300, 0,   "#f4a261", "YOU"),
    mkV(2,  "truck",     0,  650, 1.6, "#457b9d", "SEMI"),
    mkV(3,  "car",       1,  480, 3.2, "#e9c46a", "CAR-A"),
    mkV(4,  "car",       1,  950, 2.8, "#a8dadc", "CAR-B"),
    mkV(5,  "truck",     0,  1100,1.4, "#264653", "TRUCK"),
    mkV(6,  "car",       2,  750, 3.0, "#e76f51", "CAR-C"),
    mkV(7,  "emergency", 3, 1300, 4.8, "#ef233c", "POLICE"),
    mkV(8,  "car",       3,  550, 2.6, "#b5e48c", "CAR-D"),
    mkV(9,  "car",       1, 1500, 3.4, "#c77dff", "CAR-E"),
    mkV(10, "car",       2, 1700, 2.9, "#80cbc4", "CAR-F"),
  ];
}

// ══════════════════════════════════════════════════════
//  RAF HOOK
// ══════════════════════════════════════════════════════
function useRAF(cb) {
  const ref = useRef(cb);
  ref.current = cb;
  useEffect(() => {
    let id, last = 0;
    const loop = ts => {
      const dt = Math.min((ts - last) / 16.67, 3);
      last = ts;
      ref.current(dt);
      id = requestAnimationFrame(loop);
    };
    id = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(id);
  }, []);
}

// ══════════════════════════════════════════════════════
//  DRAW HELPERS
// ══════════════════════════════════════════════════════
function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y); ctx.arcTo(x + w, y, x + w, y + r, r);
  ctx.lineTo(x + w, y + h - r); ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
  ctx.lineTo(x + r, y + h); ctx.arcTo(x, y + h, x, y + h - r, r);
  ctx.lineTo(x, y + r); ctx.arcTo(x, y, x + r, y, r);
  ctx.closePath();
}

function drawVehicle(ctx, v, sx, sy, laneH, isPlayer) {
  const isTruck = v.type === "truck" || v.type === "player";
  const isEmg   = v.type === "emergency";
  const bH = laneH * (isTruck ? 0.50 : 0.40);
  const bW = isTruck ? bH * 3.2 : bH * 2.4;
  const L  = sx - bW / 2, T = sy - bH / 2;
  const wR = bH * 0.17;

  // shadow
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.45)"; ctx.shadowBlur = 10; ctx.shadowOffsetY = 5;
  ctx.fillStyle = v.color;
  rr(ctx, L, T, bW, bH, 4); ctx.fill();
  ctx.restore();

  // cab (trucks)
  if (isTruck) {
    const cW = bH * 0.85, cH = bH * 0.58;
    ctx.fillStyle = "#16202c"; rr(ctx, L - cW + 3, T - cH + 5, cW, cH, 3); ctx.fill();
    ctx.fillStyle = "rgba(150,210,255,0.6)";
    ctx.fillRect(L - cW + 7, T - cH + 9, cW * 0.5, cH - 16);
  }

  // windscreen (cars)
  if (!isTruck && !isEmg) {
    ctx.fillStyle = "rgba(150,210,255,0.55)";
    rr(ctx, L + bW * 0.56, T + 3, bW * 0.26, bH * 0.42, 2); ctx.fill();
    ctx.fillStyle = "#101620"; ctx.fillRect(L, T + 2, bW * 0.12, bH - 4);
  }

  // emergency light bar
  if (isEmg) {
    const blink = Math.floor(Date.now() / 160) % 2;
    ctx.fillStyle = blink ? "#ff1818" : "#1845ff";
    rr(ctx, sx - bW * 0.25, T - bH * 0.22, bW * 0.5, bH * 0.22, 2); ctx.fill();
    ctx.fillStyle = blink ? "rgba(255,30,30,0.18)" : "rgba(20,70,255,0.18)";
    ctx.beginPath(); ctx.ellipse(sx, sy, bW * 0.7, bH * 1.4, 0, 0, Math.PI * 2); ctx.fill();
  }

  // headlights
  ctx.fillStyle = "#ffee88";
  ctx.fillRect(L + bW - 3, T + bH * 0.22, 4, 5);
  ctx.fillRect(L + bW - 3, T + bH * 0.66, 4, 5);
  // brake / rear lights
  ctx.fillStyle = v.brake ? "#ff1800" : "#660000";
  ctx.fillRect(L - 1, T + bH * 0.22, 4, 5);
  ctx.fillRect(L - 1, T + bH * 0.66, 4, 5);

  // 4 wheels
  const wPos = [[L + bW * 0.15, sy - bH * 0.46],[L + bW * 0.85, sy - bH * 0.46],[L + bW * 0.15, sy + bH * 0.46],[L + bW * 0.85, sy + bH * 0.46]];
  wPos.forEach(([wx, wy]) => {
    ctx.fillStyle = "#080808"; ctx.beginPath(); ctx.arc(wx, wy, wR, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#353535"; ctx.beginPath(); ctx.arc(wx, wy, wR * 0.55, 0, Math.PI * 2); ctx.fill();
  });

  // player arrow + YOU label
  if (isPlayer) {
    ctx.fillStyle = "#f4a261";
    ctx.beginPath(); ctx.moveTo(sx, T - 14); ctx.lineTo(sx - 7, T - 3); ctx.lineTo(sx + 7, T - 3); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "rgba(0,0,0,0.72)"; ctx.fillRect(sx - 18, T - 28, 36, 13);
    ctx.fillStyle = "#f4a261"; ctx.font = "bold 9px monospace"; ctx.textAlign = "center";
    ctx.fillText("YOU", sx, T - 18);
  }

  // AI label
  if (!isPlayer) {
    ctx.fillStyle = "rgba(4,11,20,0.78)"; ctx.fillRect(sx - 20, T - 15, 40, 12);
    ctx.fillStyle = isEmg ? "#ff6060" : "#90c4d8"; ctx.font = "8px monospace"; ctx.textAlign = "center";
    ctx.fillText(v.label, sx, T - 6);
  }

  ctx.textAlign = "left";
}

// ══════════════════════════════════════════════════════
//  EUROPE MAP
// ══════════════════════════════════════════════════════
function EuropeMap({ activeRoute, playerPos }) {
  // Safety check for playerPos
  const safePos = playerPos || { x: 220, y: 120 };
  
  return (
    <svg viewBox="0 0 580 250" style={{ width: "100%", height: "100%" }}>
      <rect width="580" height="250" fill="#060f1e" rx="6" />
      {CITIES.map((c, i) => CITIES.slice(i + 1, i + 3).map((d, j) => (
        <line key={`r${i}${j}`} x1={c.x * 1.05 + 25} y1={c.y * 1.1 + 18} x2={d.x * 1.05 + 25} y2={d.y * 1.1 + 18} stroke="#1a3550" strokeWidth="1.5" />
      )))}
      {activeRoute && activeRoute.to && (
        <line x1={activeRoute.from.x * 1.05 + 25} y1={activeRoute.from.y * 1.1 + 18} x2={activeRoute.to.x * 1.05 + 25} y2={activeRoute.to.y * 1.1 + 18} stroke="#f4a261" strokeWidth="2.5" strokeDasharray="7,4">
          <animate attributeName="stroke-dashoffset" from="0" to="-22" dur="0.9s" repeatCount="indefinite" />
        </line>
      )}
      {CITIES.map(c => (
        <g key={c.name}>
          <circle cx={c.x * 1.05 + 25} cy={c.y * 1.1 + 18} r="5" fill="#0d2236" stroke="#4cc9f0" strokeWidth="1.2" />
          <text x={c.x * 1.05 + 31} y={c.y * 1.1 + 22} fill="#7ecfea" fontSize="8" fontFamily="monospace">{c.name}</text>
        </g>
      ))}
      <circle cx={safePos.x} cy={safePos.y} r="5" fill="#f4a261">
        <animate attributeName="r" values="4;7;4" dur="1s" repeatCount="indefinite" />
      </circle>
      <circle cx={safePos.x} cy={safePos.y} r="10" fill="none" stroke="#f4a261" strokeWidth="1" opacity="0.4">
        <animate attributeName="r" values="8;15;8" dur="1s" repeatCount="indefinite" />
        <animate attributeName="opacity" values="0.4;0;0.4" dur="1s" repeatCount="indefinite" />
      </circle>
    </svg>
  );
}

// ══════════════════════════════════════════════════════
//  ROAD CANVAS
//  — Fixed lane bands, player pinned at screen 28%
//  — AI vehicles placed relative to player world-x
//  — No perspective, no overlap
// ══════════════════════════════════════════════════════
function RoadCanvas({ vehiclesRef, weatherRef, todRef, spdRef, brakingRef }) {
  const cvs  = useRef();
  const dOff = useRef(0);   // dash scroll
  const tOff = useRef(0);   // tree scroll
  const rain = useRef(Array.from({ length: 80 }, () => ({ x: Math.random() * 900, y: Math.random() * 420, l: 8 + Math.random() * 12 })));
  const snow = useRef(Array.from({ length: 65 }, () => ({ x: Math.random() * 900, y: Math.random() * 420, r: 1 + Math.random() * 2.5 })));

  useRAF(useCallback(() => {
    const c = cvs.current; if (!c) return;
    const ctx = c.getContext("2d");
    const W = c.width, H = c.height;

    const spd     = spdRef.current;
    const weather = weatherRef.current;
    const tod     = todRef.current;
    const vlist   = vehiclesRef.current;
    const braking = brakingRef.current;
    const wMul    = weather.includes("Snow") ? 0.5 : weather.includes("Storm") ? 0.6 : weather.includes("Rain") ? 0.75 : 1;
    const scroll  = spd * wMul;

    dOff.current = (dOff.current + scroll * 3.2) % 60;
    tOff.current = (tOff.current + scroll * 2.0) % 200;

    ctx.clearRect(0, 0, W, H);

    // ── SKY ──
    const night = tod < 5.5 || tod > 21.5;
    const dawn  = tod >= 5.5 && tod < 8.5;
    const dusk  = tod >= 19.5 && tod <= 21.5;
    const skyC  = night ? ["#030810","#071528","#0d2040"]
                : dawn  ? ["#1a0a3a","#903a60","#f59030"]
                : dusk  ? ["#0d1e40","#903048","#f09820"]
                :         ["#1260a0","#2882c0","#56b0d6"];
    const SKY_H = H * 0.26;
    const sg = ctx.createLinearGradient(0, 0, 0, SKY_H);
    skyC.forEach((cl, i) => sg.addColorStop(i / (skyC.length - 1), cl));
    ctx.fillStyle = sg; ctx.fillRect(0, 0, W, SKY_H);

    if (night) {
      for (let i = 0; i < 50; i++) {
        const sx = (i * 103 + 11) % W, sy = (i * 67 + 5) % (SKY_H - 4);
        const br = 0.2 + 0.5 * Math.abs(Math.sin(Date.now() * 0.0011 + i));
        ctx.fillStyle = `rgba(255,255,255,${br.toFixed(2)})`; ctx.fillRect(sx, sy, 1.3, 1.3);
      }
    }

    // ── SCENERY STRIP ──
    const SC_Y = SKY_H, SC_H = 48;
    ctx.fillStyle = night ? "#071006" : dawn || dusk ? "#1c4020" : "#287035";
    ctx.fillRect(0, SC_Y, W, SC_H);

    for (let i = 0; i < 10; i++) {
      const tx = ((i * 185 - tOff.current * 2.5) % (W + 120) + W + 120) % (W + 120) - 60;
      const sc = 0.75 + (i % 3) * 0.14;
      const ty = SC_Y + SC_H;
      ctx.fillStyle = night ? "#060e04" : "#1a5820";
      ctx.beginPath(); ctx.moveTo(tx, ty - 38 * sc); ctx.lineTo(tx - 14 * sc, ty); ctx.lineTo(tx + 14 * sc, ty); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(tx, ty - 24 * sc); ctx.lineTo(tx - 10 * sc, ty - 9 * sc); ctx.lineTo(tx + 10 * sc, ty - 9 * sc); ctx.closePath(); ctx.fill();
      ctx.fillStyle = "#251000"; ctx.fillRect(tx - 3, ty, 6, 9);
    }

    // ── ROAD ──
    const RY = SC_Y + SC_H;
    const RH = H - RY;
    const LH = RH / NUM_LANES;  // each lane's pixel height

    ctx.fillStyle = "#1c2028"; ctx.fillRect(0, RY, W, RH);

    // alternating lane tints
    for (let li = 0; li < NUM_LANES; li++) {
      ctx.fillStyle = li % 2 === 0 ? "rgba(255,255,255,0.013)" : "rgba(0,0,0,0.04)";
      ctx.fillRect(0, RY + li * LH, W, LH);
    }

    // dashed lane dividers
    for (let li = 1; li < NUM_LANES; li++) {
      const ly = RY + li * LH;
      ctx.strokeStyle = li === 2 ? "rgba(220,195,50,0.65)" : "rgba(200,210,220,0.28)";
      ctx.lineWidth   = li === 2 ? 2.5 : 1.8;
      ctx.setLineDash([28, 20]);
      ctx.lineDashOffset = -dOff.current;
      ctx.beginPath(); ctx.moveTo(0, ly); ctx.lineTo(W, ly); ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.strokeStyle = "rgba(225,230,235,0.65)"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(0, RY);   ctx.lineTo(W, RY);   ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, H - 1); ctx.lineTo(W, H - 1); ctx.stroke();

    // lane name watermarks
    ctx.font = "10px monospace"; ctx.textAlign = "right"; ctx.fillStyle = "rgba(255,255,255,0.06)";
    for (let li = 0; li < NUM_LANES; li++)
      ctx.fillText(LANE_NAMES[li], W - 10, RY + li * LH + LH * 0.62);

    // ── VEHICLES ──
    const player  = vlist.find(v => v.type === "player");
    const pX      = player ? player.x : 0;
    const PSX     = W * 0.28;   // player's fixed screen-x
    const X_SCALE = W / 600;    // 600 world-units fits the screen

    // Draw AI vehicles
    vlist.filter(v => v.type !== "player").forEach(v => {
      // Smooth lane: interpolate toward targetLane
      const dispLane = v.lane;
      const laneI    = Math.max(0, Math.min(NUM_LANES - 1, dispLane));
      const laneCY   = RY + laneI * LH + LH * 0.5;

      // World-relative X: positive = ahead of player, negative = behind
      let worldDiff = v.x - pX;
      // Wrap to [-ROAD_W/2, +ROAD_W/2]
      if (worldDiff >  ROAD_W / 2) worldDiff -= ROAD_W;
      if (worldDiff < -ROAD_W / 2) worldDiff += ROAD_W;

      const screenX = PSX + worldDiff * X_SCALE;
      if (screenX < -150 || screenX > W + 150) return;
      drawVehicle(ctx, v, screenX, laneCY, LH, false);
    });

    // Draw player
    if (player) {
      const laneI  = Math.max(0, Math.min(NUM_LANES - 1, player.lane));
      const laneCY = RY + laneI * LH + LH * 0.5;
      drawVehicle(ctx, player, PSX, laneCY, LH, true);

      if (braking) {
        ctx.fillStyle = "rgba(255,40,10,0.12)";
        ctx.beginPath(); ctx.ellipse(PSX - 44, laneCY, 55, LH * 0.38, 0, 0, Math.PI * 2); ctx.fill();
      }
      if (spd > 0.3) {
        const ex = PSX - (LH * 0.50 * 3.2) / 2 - 12, ey = laneCY - LH * 0.5 * 0.38;
        ctx.fillStyle = `rgba(150,150,150,${(0.07 + Math.random() * 0.09).toFixed(2)})`;
        ctx.beginPath(); ctx.arc(ex, ey, 4 + Math.random() * 5, 0, Math.PI * 2); ctx.fill();
      }
    }

    // ── LANE CHANGE ARROWS (controls hint) ──
    ctx.fillStyle = "rgba(255,255,255,0.18)";
    ctx.font = "bold 18px monospace"; ctx.textAlign = "center";
    ctx.fillText("◄ A", W * 0.07, H - 10);
    ctx.fillText("D ►", W * 0.93, H - 10);
    ctx.font = "9px monospace"; ctx.fillStyle = "rgba(255,255,255,0.10)";
    ctx.fillText("LANE CHANGE", W * 0.5, H - 10);

    // ── WEATHER FX ──
    if (weather.includes("Rain") || weather.includes("Storm")) {
      ctx.strokeStyle = "rgba(175,210,255,0.38)"; ctx.lineWidth = 1;
      rain.current.forEach(d => {
        d.y += 5.5 + scroll * 0.6; d.x -= 1.2;
        if (d.y > H) { d.y = -5; d.x = Math.random() * W; }
        ctx.beginPath(); ctx.moveTo(d.x, d.y); ctx.lineTo(d.x + 1.5, d.y + d.l); ctx.stroke();
      });
      ctx.fillStyle = "rgba(8,18,44,0.14)"; ctx.fillRect(0, 0, W, H);
    }
    if (weather.includes("Snow")) {
      snow.current.forEach(f => {
        f.y += 1.5 + scroll * 0.22; f.x += Math.sin(Date.now() * 0.0014 + f.y * 0.05) * 0.5;
        if (f.y > H) { f.y = -3; f.x = Math.random() * W; }
        ctx.fillStyle = "rgba(230,242,255,0.82)"; ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2); ctx.fill();
      });
    }
    if (weather.includes("Fog")) {
      const fg = ctx.createLinearGradient(0, 0, W, 0);
      fg.addColorStop(0,   "rgba(190,205,215,0)");
      fg.addColorStop(0.35,"rgba(190,205,215,0.38)");
      fg.addColorStop(0.65,"rgba(190,205,215,0.38)");
      fg.addColorStop(1,   "rgba(190,205,215,0)");
      ctx.fillStyle = fg; ctx.fillRect(0, 0, W, H);
    }

    // ── HUD ──
    const kmh = Math.round(spd * 12);
    const g   = spd === 0 ? "N" : spd < 1.5 ? "1" : spd < 3 ? "2" : spd < 5 ? "3" : spd < 7 ? "4" : "5";
    ctx.fillStyle = "rgba(2,8,18,0.86)"; rr(ctx, 12, 12, 136, 72, 6); ctx.fill();
    ctx.strokeStyle = "#f4a261"; ctx.lineWidth = 1.5; rr(ctx, 12, 12, 136, 72, 6); ctx.stroke();
    ctx.fillStyle = "#f4a261"; ctx.font = "bold 26px monospace"; ctx.textAlign = "left";
    ctx.fillText(`${kmh} km/h`, 22, 46);
    ctx.fillStyle = "#7ecfea"; ctx.font = "11px monospace";
    ctx.fillText(`GEAR ${g}  RPM ${Math.round(1100 + spd * 180)}`, 22, 66);

    // Lane indicator
    if (player) {
      const laneI = Math.max(0, Math.min(NUM_LANES - 1, player.lane));
      ctx.fillStyle = "rgba(2,8,18,0.82)"; rr(ctx, 12, 90, 136, 36, 6); ctx.fill();
      ctx.strokeStyle = "#4cc9f0"; ctx.lineWidth = 1; rr(ctx, 12, 90, 136, 36, 6); ctx.stroke();
      ctx.fillStyle = "#4cc9f0"; ctx.font = "10px monospace"; ctx.textAlign = "left";
      ctx.fillText(`LANE ${laneI + 1}  [${LANE_NAMES[laneI]}]`, 20, 113);
    }

    // weather tag
    ctx.fillStyle = "rgba(2,8,18,0.76)"; rr(ctx, W - 126, 12, 114, 28, 5); ctx.fill();
    ctx.fillStyle = "#90cce6"; ctx.font = "10px monospace"; ctx.textAlign = "left";
    ctx.fillText(weather, W - 119, 30);
    ctx.textAlign = "left";
  }, []));

  return <canvas ref={cvs} width={880} height={380} style={{ width: "100%", display: "block" }} />;
}

// ══════════════════════════════════════════════════════
//  MAIN APP
// ══════════════════════════════════════════════════════
export default function TransEuropa() {
  const [tab, setTab] = useState("drive");

  // Refs for game loop (no stale closure issues)
  const vehiclesRef = useRef(initVehicles());
  const weatherRef  = useRef("☀️ Clear");
  const todRef      = useRef(14);
  const spdRef      = useRef(0);
  const brakingRef  = useRef(false);
  const keysRef     = useRef({});
  const frameRef    = useRef(0);
  const laneChangeCooldown = useRef(0); // prevent instant multi-lane jump

  // React state for UI
  const [vehicles,    setVehicles]    = useState(() => vehiclesRef.current);
  const [weather,     setWeatherUI]   = useState("☀️ Clear");
  const [timeOfDay,   setTodUI]       = useState(14);
  const [speed,       setSpeedUI]     = useState(0);
  const [gear,        setGearUI]      = useState("N");
  const [braking,     setBrakingUI]   = useState(false);
  const [fuel,        setFuel]        = useState(85);
  const [money,       setMoney]       = useState(42500);
  const [activeJob,   setActiveJob]   = useState(null);
  const [fleet,       setFleet]       = useState([TRUCK_MODELS[0]]);
  const [deliveries,  setDeliveries]  = useState(7);
  const [rating,      setRating]      = useState(4.7);
  const [activeRoute, setActiveRoute] = useState(null);
  const [mapPos,      setMapPos]      = useState({ x: 220, y: 120 });
  const [log,         setLog]         = useState(["🚛 Engine ready. W/↑=Gas  S/↓=Brake  A/←=Left  D/→=Right", "🌍 Welcome to TransEuropa 3D!"]);
  const [trafficDensity, setTrafficDensity] = useState(65);
  const [fuelCost,    setFuelCost]    = useState(1.82);
  const [collision,   setCollision]   = useState(null); // { msg } when hit

  // Extra refs that game loop needs
  const activeJobRef   = useRef(null);
  const ratingRef      = useRef(4.7);
  const activeRouteRef = useRef(null);
  useEffect(() => { activeJobRef.current   = activeJob;   }, [activeJob]);
  useEffect(() => { ratingRef.current      = rating;      }, [rating]);
  useEffect(() => { activeRouteRef.current = activeRoute; }, [activeRoute]);

  const addLog = useCallback(msg => setLog(p => [msg, ...p].slice(0, 14)), []);

  const setWeather = v => { weatherRef.current = v; setWeatherUI(v); };
  const setTod     = v => { todRef.current    = v; setTodUI(v); };

  // Key listeners
  useEffect(() => {
    const dn = e => { keysRef.current[e.key] = true; e.preventDefault && ["ArrowUp","ArrowDown","ArrowLeft","ArrowRight"].includes(e.key) && e.preventDefault(); };
    const up = e => { keysRef.current[e.key] = false; };
    window.addEventListener("keydown", dn);
    window.addEventListener("keyup",   up);
    return () => { window.removeEventListener("keydown", dn); window.removeEventListener("keyup", up); };
  }, []);

  // ── GAME LOOP ──────────────────────────────────────
  useRAF(useCallback(dt => {
    frameRef.current++;
    const keys = keysRef.current;
    let s = spdRef.current;

    const wPen = weatherRef.current.includes("Snow") ? 0.58 : weatherRef.current.includes("Storm") ? 0.63 : weatherRef.current.includes("Rain") ? 0.78 : 1;
    const maxS = 8.5 * wPen;

    const gas   = keys["ArrowUp"]   || keys["w"] || keys["W"];
    const brake = keys["ArrowDown"] || keys["s"] || keys["S"];
    const goL   = keys["ArrowLeft"] || keys["a"] || keys["A"];
    const goR   = keys["ArrowRight"]|| keys["d"] || keys["D"];

    if (gas)        s = Math.min(s + 0.044 * dt, maxS);
    else if (brake) s = Math.max(s - 0.092 * dt, 0);
    else            s = Math.max(s - 0.016 * dt, 0);
    spdRef.current  = s;
    brakingRef.current = brake && s > 0.05;

    // ── PLAYER LANE CHANGE ──
    laneChangeCooldown.current = Math.max(0, laneChangeCooldown.current - dt);
    let cur = vehiclesRef.current;
    const playerIdx = cur.findIndex(v => v.type === "player");
    if (playerIdx !== -1 && laneChangeCooldown.current === 0) {
      const p = cur[playerIdx];
      let newLane = p.lane;
      if (goL && p.lane > 0)               newLane = p.lane - 1;
      if (goR && p.lane < NUM_LANES - 1)   newLane = p.lane + 1;
      if (newLane !== p.lane) {
        laneChangeCooldown.current = 22; // ~22 frames before next change
        addLog(`↔ Lane change → Lane ${newLane + 1} [${LANE_NAMES[newLane]}]`);
        cur = cur.map((v, i) => i === playerIdx ? { ...v, lane: newLane, targetLane: newLane } : v);
      }
    }

    // ── UPDATE VEHICLES ──
    cur = cur.map(v => {
      if (v.type === "player") return { ...v, x: (v.x + s * dt) % ROAD_W };

      // Find vehicle directly ahead in same lane
      // "ahead" means slightly larger x (wrapping aware)
      const aheadVehicles = cur.filter(o => {
        if (o.id === v.id) return false;
        if (o.lane !== v.lane) return false;
        let diff = o.x - v.x;
        if (diff < 0) diff += ROAD_W;  // wrap
        return diff > 0 && diff < 140;
      });
      const brake  = aheadVehicles.length > 0;
      const target = brake ? Math.min(aheadVehicles[0]?.spd ?? v.baseSpd, v.baseSpd * 0.25) : v.baseSpd;
      const newSpd = v.spd + (target - v.spd) * 0.08;
      const newX   = (v.x + Math.max(0, newSpd) * dt) % ROAD_W;
      return { ...v, x: newX, spd: newSpd, brake, blink: v.blink + dt };
    });

    // ── COLLISION DETECTION — player vs AI ──
    const player = cur.find(v => v.type === "player");
    if (player && s > 0.5) {
      const ps = V_SIZE.player;
      const collided = cur.find(v => {
        if (v.type === "player") return false;
        if (v.lane !== player.lane) return false;
        let diff = v.x - player.x;
        
        // Handle wrapping: normalize diff to [-ROAD_W/2, ROAD_W/2]
        if (diff > ROAD_W / 2) diff -= ROAD_W;
        if (diff < -ROAD_W / 2) diff += ROAD_W;
        
        // Skip if vehicle is behind (negative diff means AI is behind player)
        if (diff < 0) return false;
        
        // overlap if within combined half-widths
        const minDist = (ps.w + (V_SIZE[v.type]?.w ?? 72)) / 2 - 5;
        return diff < minDist;
      });
      if (collided) {
        // Don't kill the game — just slow down, warn, and push AI back
        spdRef.current = Math.max(0, spdRef.current - 3);
        setCollision({ msg: `⚠️ Near-miss with ${collided.label}! Slow down!` });
        setTimeout(() => setCollision(null), 2200);
        addLog(`⚠️ Near-miss: ${collided.label} in Lane ${collided.lane + 1}`);
        // Nudge the AI vehicle forward to prevent stuck overlap
        cur = cur.map(v => v.id === collided.id ? { ...v, x: (v.x + 80) % ROAD_W } : v);
      }
    }

    vehiclesRef.current = cur;

    // Sync UI every 5 frames
    if (frameRef.current % 5 === 0) {
      setVehicles([...cur]);
      setSpeedUI(Math.round(s * 10) / 10);
      setBrakingUI(brakingRef.current && s > 0.05);
      setGearUI(s === 0 ? "N" : s < 1.5 ? "1" : s < 3 ? "2" : s < 5 ? "3" : s < 7 ? "4" : "5");
    }

    // Fuel drain
    if (frameRef.current % 200 === 0 && s > 0) setFuel(f => Math.max(0, +(f - 0.09).toFixed(2)));

    // Time advance
    if (frameRef.current % 700 === 0) { const nt = (todRef.current + 0.5) % 24; todRef.current = nt; setTodUI(nt); }

    // Job progress
    const job = activeJobRef.current;
    if (job && s > 0.2) {
      const prog = Math.min(job.progress + s * 0.00016 * dt, 1);
      if (prog >= 1) {
        const bonus = Math.round(job.value * (1 + ratingRef.current * 0.05));
        setMoney(m => m + bonus);
        setDeliveries(d => d + 1);
        setRating(r => { const nr = Math.min(5, +(r + Math.random() * 0.08 - 0.01).toFixed(2)); ratingRef.current = nr; return nr; });
        addLog(`✅ Delivered ${job.type}! +€${bonus.toLocaleString()}`);
        setActiveJob(null); activeJobRef.current = null;
      } else {
        const upd = { ...job, progress: prog };
        setActiveJob(upd); activeJobRef.current = upd;
      }
    }

    // Map dot
    const route = activeRouteRef.current;
    if (route && s > 0.1) setMapPos(p => ({
      x: p.x + (route.to.x * 1.05 + 25 - p.x) * 0.00016 * s,
      y: p.y + (route.to.y * 1.1  + 18 - p.y) * 0.00016 * s,
    }));
  }, [addLog]));

  // ── ACTIONS ──────────────────────────────────────
  const acceptJob = cargo => {
    const from = CITIES[Math.floor(Math.random() * CITIES.length)];
    const to   = CITIES[Math.floor(Math.random() * CITIES.length)];
    const job  = { ...cargo, from: from.name, to: to.name, progress: 0, id: Date.now() };
    setActiveJob(job); activeJobRef.current = job;
    const route = { from, to }; setActiveRoute(route); activeRouteRef.current = route;
    addLog(`📦 Contract: ${cargo.type} · ${from.name} → ${to.name}`);
  };

  const refuel = () => {
    const cost = Math.round((100 - fuel) * 42 * fuelCost);
    if (money >= cost) { setMoney(m => m - cost); setFuel(100); addLog(`⛽ Refuelled — €${cost.toLocaleString()}`); }
    else addLog("❌ Not enough funds for fuel!");
  };

  const buyTruck = t => {
    if (money >= t.cost) { setMoney(m => m - t.cost); setFleet(f => [...f, t]); addLog(`🚛 Purchased ${t.name}!`); }
    else addLog("❌ Insufficient funds!");
  };

  const TABS = ["drive","map","jobs","fleet","traffic","stats"].map(id => ({
    id, label: { drive:"🚛 DRIVE", map:"🗺️ MAP", jobs:"📦 JOBS", fleet:"🏢 FLEET", traffic:"🚦 TRAFFIC", stats:"📊 STATS" }[id]
  }));

  const playerVehicle = vehicles.find(v => v.type === "player");
  const playerLane    = playerVehicle ? playerVehicle.lane : 2;

  return (
    <div style={{ fontFamily: "'Courier New', monospace", background: "#050d18", minHeight: "100vh", color: "#dde8f0", display: "flex", flexDirection: "column", overflow: "hidden" }}>

      {/* ── HEADER ── */}
      <div style={{ background: "linear-gradient(90deg,#07101e,#0e2540,#07101e)", borderBottom: "2px solid #1b4570", padding: "9px 18px", display: "flex", alignItems: "center", justifyContent: "space-between", flexShrink: 0 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <span style={{ fontSize: 26, filter: "drop-shadow(0 0 10px #f4a261)" }}>🚛</span>
          <div>
            <div style={{ fontSize: 17, fontWeight: "bold", color: "#f4a261", letterSpacing: 3, textShadow: "0 0 14px rgba(244,162,97,.45)" }}>TRANSEUROPA 3D</div>
            <div style={{ fontSize: 8, color: "#4cc9f0", letterSpacing: 4 }}>AI-DRIVEN LOGISTICS SIMULATOR</div>
          </div>
        </div>
        <div style={{ display: "flex", gap: 20, alignItems: "center" }}>
          <Badge icon="💰" label="BALANCE"   value={`€${money.toLocaleString()}`}      color="#2ecc71" />
          <Badge icon="⛽" label="FUEL"      value={`${Math.round(fuel)}%`}             color={fuel < 20 ? "#e74c3c" : "#f4a261"} />
          <Badge icon="⭐" label="RATING"    value={rating.toFixed(1)}                  color="#f1c40f" />
          <Badge icon="📦" label="DELIVERIES" value={deliveries}                        color="#4cc9f0" />
          <div style={{ textAlign: "right", fontSize: 10, color: "#6ab4d8" }}>
            <div>{weather}</div>
            <div>🕐 {String(Math.floor(timeOfDay)).padStart(2,"0")}:{String(Math.floor((timeOfDay%1)*60)).padStart(2,"0")}</div>
          </div>
        </div>
      </div>

      {/* ── TABS ── */}
      <div style={{ display: "flex", background: "#060f1c", borderBottom: "1px solid #183552", flexShrink: 0, overflowX: "auto" }}>
        {TABS.map(t => (
          <button key={t.id} onClick={() => setTab(t.id)} style={{ background: tab === t.id ? "linear-gradient(180deg,#0d2e52,#174977)" : "transparent", color: tab === t.id ? "#f4a261" : "#6ab4d8", border: "none", borderBottom: tab === t.id ? "2px solid #f4a261" : "2px solid transparent", padding: "9px 16px", cursor: "pointer", fontSize: 10, letterSpacing: 1.5, fontFamily: "monospace", whiteSpace: "nowrap" }}>{t.label}</button>
        ))}
        <div style={{ flex: 1 }} />
        {tab === "drive" && <div style={{ padding: "10px 14px", fontSize: 9, color: "#2a4a6a", display: "flex", alignItems: "center" }}>W/↑=GAS · S/↓=BRAKE · A/←=LEFT · D/→=RIGHT</div>}
      </div>

      {/* ── CONTENT ── */}
      <div style={{ flex: 1, overflow: "auto" }}>

        {/* DRIVE */}
        {tab === "drive" && (
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ position: "relative", background: "#000" }}>
              <RoadCanvas vehiclesRef={vehiclesRef} weatherRef={weatherRef} todRef={todRef} spdRef={spdRef} brakingRef={brakingRef} />

              {/* Collision warning */}
              {collision && (
                <div style={{ position: "absolute", top: "50%", left: "50%", transform: "translate(-50%,-50%)", background: "rgba(180,20,20,0.92)", color: "#fff", padding: "12px 24px", borderRadius: 8, fontSize: 14, fontWeight: "bold", textAlign: "center", border: "2px solid #ff4040", zIndex: 10, letterSpacing: 1 }}>
                  {collision.msg}
                </div>
              )}

              {/* Braking badge */}
              {braking && !collision && (
                <div style={{ position: "absolute", top: 10, right: 10, background: "#c0392b", color: "#fff", padding: "3px 10px", borderRadius: 3, fontSize: 10, letterSpacing: 2, fontWeight: "bold" }}>⚠ BRAKING</div>
              )}

              {/* Lane change controls (touch-friendly) */}
              <div style={{ position: "absolute", bottom: 30, left: 0, right: 0, display: "flex", justifyContent: "space-between", padding: "0 14px", pointerEvents: "none" }}>
                <button
                  onMouseDown={() => { keysRef.current["a"] = true; }} onMouseUp={() => { keysRef.current["a"] = false; }}
                  onTouchStart={() => { keysRef.current["a"] = true; }} onTouchEnd={() => { keysRef.current["a"] = false; }}
                  style={{ pointerEvents: "all", background: "rgba(4,20,44,0.75)", color: "#4cc9f0", border: "1px solid #4cc9f060", borderRadius: 6, padding: "8px 16px", fontSize: 16, cursor: "pointer", fontFamily: "monospace" }}>◄ LANE</button>
                <button
                  onMouseDown={() => { keysRef.current["d"] = true; }} onMouseUp={() => { keysRef.current["d"] = false; }}
                  onTouchStart={() => { keysRef.current["d"] = true; }} onTouchEnd={() => { keysRef.current["d"] = false; }}
                  style={{ pointerEvents: "all", background: "rgba(4,20,44,0.75)", color: "#4cc9f0", border: "1px solid #4cc9f060", borderRadius: 6, padding: "8px 16px", fontSize: 16, cursor: "pointer", fontFamily: "monospace" }}>LANE ►</button>
              </div>

              {/* Active job overlay */}
              {activeJob && (
                <div style={{ position: "absolute", bottom: 10, right: 10, background: "rgba(0,0,0,.84)", border: "1px solid #f4a261", padding: "8px 12px", borderRadius: 6, fontSize: 10 }}>
                  <div style={{ color: "#f4a261", fontWeight: "bold", marginBottom: 3 }}>ACTIVE JOB</div>
                  <div style={{ color: "#fff" }}>{activeJob.icon} {activeJob.type}</div>
                  <div style={{ color: "#7ecfea", margin: "2px 0" }}>{activeJob.from} → {activeJob.to}</div>
                  <div style={{ background: "#1a3a5c", height: 5, borderRadius: 3, width: 120, marginTop: 5 }}>
                    <div style={{ background: "#f4a261", height: "100%", width: `${activeJob.progress * 100}%`, borderRadius: 3, transition: "width .4s" }} />
                  </div>
                  <div style={{ color: "#888", marginTop: 2 }}>{Math.round(activeJob.progress * 100)}%</div>
                </div>
              )}
            </div>

            {/* Controls row */}
            <div style={{ display: "flex", background: "#060f1c", borderTop: "1px solid #183552" }}>
              <div style={{ padding: "10px 14px", borderRight: "1px solid #183552", display: "flex", flexDirection: "column", gap: 7 }}>
                <div style={{ fontSize: 9, color: "#4cc9f0", letterSpacing: 2 }}>CONTROLS</div>
                <div style={{ display: "flex", gap: 6 }}>
                  <CBtn label="▲ GAS"   sub="W/↑"   onHold={()=>{ keysRef.current["w"]=true; }}  onRelease={()=>{ keysRef.current["w"]=false; }} color="#2ecc71" />
                  <CBtn label="▼ BRAKE" sub="S/↓"   onHold={()=>{ keysRef.current["s"]=true; }}  onRelease={()=>{ keysRef.current["s"]=false; }} color="#e74c3c" />
                  <CBtn label="◄ LEFT"  sub="A/←"   onHold={()=>{ keysRef.current["a"]=true; }}  onRelease={()=>{ keysRef.current["a"]=false; }} color="#4cc9f0" />
                  <CBtn label="RIGHT ►" sub="D/→"   onHold={()=>{ keysRef.current["d"]=true; }}  onRelease={()=>{ keysRef.current["d"]=false; }} color="#4cc9f0" />
                  <CBtn label="⛽ FUEL" sub={`€${Math.round((100-fuel)*42*fuelCost)}`} onHold={refuel} onRelease={()=>{}} color="#f39c12" />
                </div>
                <div style={{ display: "flex", gap: 10 }}>
                  <MiniGauge label="FUEL" v={fuel}             max={100} color="#f39c12" unit="%" />
                  <MiniGauge label="TEMP" v={70 + speed * 4}   max={110} color="#e74c3c" unit="°C" />
                  <MiniGauge label="OIL"  v={42 + speed * 1.8} max={80}  color="#2ecc71" unit="psi" />
                </div>
              </div>
              <div style={{ padding: "10px 14px", borderRight: "1px solid #183552", minWidth: 170 }}>
                <div style={{ fontSize: 9, color: "#4cc9f0", letterSpacing: 2, marginBottom: 6 }}>ENVIRONMENT</div>
                <select value={weather} onChange={e => setWeather(e.target.value)} style={{ background: "#091828", color: "#dde8f0", border: "1px solid #1b4570", padding: "4px 6px", fontSize: 10, borderRadius: 4, width: "100%", marginBottom: 7, fontFamily: "monospace" }}>
                  {WEATHERS.map(w => <option key={w}>{w}</option>)}
                </select>
                <div style={{ fontSize: 9, color: "#6ab4d8", marginBottom: 3 }}>TIME OF DAY</div>
                <input type="range" min="0" max="23" step="0.5" value={timeOfDay} onChange={e => setTod(+e.target.value)} style={{ width: "100%", accentColor: "#f4a261" }} />
                <div style={{ fontSize: 9, color: "#aaa", textAlign: "center" }}>
                  {timeOfDay < 6 ? "🌙 Night" : timeOfDay < 9 ? "🌅 Dawn" : timeOfDay < 19 ? "☀️ Day" : "🌆 Dusk"}
                </div>
              </div>
              <div style={{ flex: 1, padding: "10px 14px", overflow: "hidden" }}>
                <div style={{ fontSize: 9, color: "#4cc9f0", letterSpacing: 2, marginBottom: 5 }}>DISPATCHER LOG</div>
                <div style={{ maxHeight: 88, overflowY: "auto" }}>
                  {log.map((l, i) => <div key={i} style={{ fontSize: 9, color: i === 0 ? "#f4a261" : "#40606e", padding: "2px 0", borderBottom: "1px solid #0e1e2e" }}>{l}</div>)}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* MAP */}
        {tab === "map" && (
          <div style={{ padding: 16, display: "flex", gap: 14 }}>
            <div style={{ flex: 1, border: "1px solid #1b4570", borderRadius: 8, overflow: "hidden", minHeight: 380 }}>
              <EuropeMap activeRoute={activeRoute} playerPos={mapPos} />
            </div>
            <div style={{ width: 200 }}>
              <div style={{ fontSize: 10, color: "#4cc9f0", letterSpacing: 2, marginBottom: 10 }}>CITY SELECT</div>
              {CITIES.map(city => (
                <div key={city.name} onClick={() => {
                  const r = { from: CITIES[0], to: city };
                  setActiveRoute(r); activeRouteRef.current = r;
                  setMapPos({ x: CITIES[0].x * 1.05 + 25, y: CITIES[0].y * 1.1 + 18 });
                  addLog(`🗺️ Route set → ${city.name}`);
                }} style={{ padding: "6px 10px", marginBottom: 3, background: "#07111e", border: "1px solid #18324e", borderRadius: 4, cursor: "pointer", fontSize: 10, display: "flex", justifyContent: "space-between" }}>
                  <span style={{ color: "#dde8f0" }}>📍 {city.name}</span>
                  <span style={{ color: "#6ab4d8" }}>{city.country}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* JOBS */}
        {tab === "jobs" && (
          <div style={{ padding: 16 }}>
            <div style={{ fontSize: 10, color: "#4cc9f0", letterSpacing: 2, marginBottom: 14 }}>CARGO CONTRACTS</div>
            {activeJob && (
              <div style={{ background: "linear-gradient(90deg,#0e2c4e,#164068)", border: "1px solid #f4a261", borderRadius: 8, padding: "12px 16px", marginBottom: 16 }}>
                <div style={{ color: "#f4a261", fontSize: 11, fontWeight: "bold", marginBottom: 4 }}>⚡ ACTIVE JOB</div>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 10 }}>
                  <span>{activeJob.icon} {activeJob.type}</span>
                  <span style={{ color: "#7ecfea" }}>{activeJob.from} → {activeJob.to}</span>
                  <span style={{ color: "#2ecc71" }}>€{activeJob.value.toLocaleString()}</span>
                  <span>{Math.round(activeJob.progress * 100)}%</span>
                </div>
                <div style={{ marginTop: 6, background: "#091828", height: 7, borderRadius: 4 }}>
                  <div style={{ background: "linear-gradient(90deg,#f39c12,#e74c3c)", height: "100%", width: `${activeJob.progress * 100}%`, borderRadius: 4 }} />
                </div>
              </div>
            )}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(240px,1fr))", gap: 10 }}>
              {CARGO_TYPES.map((cargo, i) => {
                const from = CITIES[i % CITIES.length], to = CITIES[(i + 3) % CITIES.length];
                const val  = Math.round(cargo.value * (0.9 + i * 0.07));
                return (
                  <div key={cargo.type} style={{ background: "#07111e", border: "1px solid #18324e", borderRadius: 8, padding: 14 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 7 }}>
                      <span style={{ fontSize: 22 }}>{cargo.icon}</span>
                      <span style={{ color: "#2ecc71", fontWeight: "bold", fontSize: 12 }}>€{val.toLocaleString()}</span>
                    </div>
                    <div style={{ fontSize: 11, color: "#dde8f0", marginBottom: 3 }}>{cargo.type}</div>
                    <div style={{ fontSize: 9, color: "#6ab4d8", marginBottom: 2 }}>{from.name} → {to.name}</div>
                    <div style={{ fontSize: 9, color: "#3a5870", marginBottom: 11 }}>{cargo.weight}t · {200 + i * 140}km</div>
                    <button onClick={() => acceptJob({ ...cargo, value: val })} disabled={!!activeJob} style={{ width: "100%", background: activeJob ? "#111d2a" : "linear-gradient(90deg,#134d7a,#1a6ba8)", color: activeJob ? "#2a4a5a" : "#fff", border: "none", borderRadius: 4, padding: "6px 0", fontSize: 9, cursor: activeJob ? "not-allowed" : "pointer", fontFamily: "monospace", letterSpacing: 1 }}>
                      {activeJob ? "TRUCK BUSY" : "ACCEPT CONTRACT"}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* FLEET */}
        {tab === "fleet" && (
          <div style={{ padding: 16, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
            <div>
              <div style={{ fontSize: 10, color: "#4cc9f0", letterSpacing: 2, marginBottom: 10 }}>YOUR FLEET</div>
              {fleet.map((t, i) => (
                <div key={i} style={{ background: "#07111e", border: `1px solid ${t.color}55`, borderLeft: `3px solid ${t.color}`, borderRadius: 6, padding: 12, marginBottom: 10 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 7 }}>
                    <span style={{ color: t.color, fontWeight: "bold", fontSize: 11 }}>🚛 {t.name}</span>
                    <span style={{ color: "#2ecc71", fontSize: 10 }}>● ACTIVE</span>
                  </div>
                  <div style={{ display: "flex", gap: 14 }}>
                    <Spec label="HP"     value={t.hp}          color="#e74c3c" />
                    <Spec label="RANGE"  value={`${t.range}km`}  color="#f39c12" />
                    <Spec label="STATUS" value="✓ OK"           color="#2ecc71" />
                  </div>
                </div>
              ))}
            </div>
            <div>
              <div style={{ fontSize: 10, color: "#4cc9f0", letterSpacing: 2, marginBottom: 10 }}>DEALER — NEW TRUCKS</div>
              {TRUCK_MODELS.filter(t => !fleet.find(f => f.id === t.id)).map(truck => (
                <div key={truck.id} style={{ background: "#07111e", border: "1px solid #18324e", borderRadius: 6, padding: 12, marginBottom: 10 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 7 }}>
                    <span style={{ color: truck.color, fontWeight: "bold", fontSize: 11 }}>🚛 {truck.name}</span>
                    <span style={{ color: "#f4a261", fontSize: 11 }}>€{truck.cost.toLocaleString()}</span>
                  </div>
                  <div style={{ display: "flex", gap: 14, marginBottom: 10 }}>
                    <Spec label="HP"    value={truck.hp}           color="#e74c3c" />
                    <Spec label="RANGE" value={`${truck.range}km`}   color="#f39c12" />
                  </div>
                  <button onClick={() => buyTruck(truck)} style={{ width: "100%", background: money >= truck.cost ? "linear-gradient(90deg,#134a22,#1d7a36)" : "#101e10", color: money >= truck.cost ? "#fff" : "#2a4a2a", border: "none", borderRadius: 4, padding: "6px 0", fontSize: 9, cursor: money >= truck.cost ? "pointer" : "not-allowed", fontFamily: "monospace", letterSpacing: 1 }}>
                    {money >= truck.cost ? "PURCHASE" : "INSUFFICIENT FUNDS"}
                  </button>
                </div>
              ))}
              {fleet.length === TRUCK_MODELS.length && <div style={{ color: "#2ecc71", textAlign: "center", marginTop: 16, fontSize: 11 }}>🏆 Full Fleet!</div>}
            </div>
          </div>
        )}

        {/* TRAFFIC */}
        {tab === "traffic" && (
          <div style={{ padding: 16 }}>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 12, marginBottom: 16 }}>
              <TCard icon="🚗" label="CARS"      count={vehicles.filter(v => v.type === "car").length}       status="ADAPTIVE AI"     color="#e9c46a" />
              <TCard icon="🚛" label="TRUCKS"    count={vehicles.filter(v => v.type === "truck").length}     status="LANE DISCIPLINE"  color="#457b9d" />
              <TCard icon="🚨" label="EMERGENCY" count={vehicles.filter(v => v.type === "emergency").length} status="PRIORITY MODE"   color="#ef233c" />
            </div>
            <div style={{ background: "#07111e", border: "1px solid #18324e", borderRadius: 8, padding: 14, marginBottom: 14 }}>
              <div style={{ fontSize: 10, color: "#6ab4d8", marginBottom: 10 }}>LIVE VEHICLE MATRIX</div>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 10 }}>
                <thead>
                  <tr style={{ borderBottom: "1px solid #18324e" }}>
                    {["ID","TYPE","LANE","SPEED","STATUS","AI STATE"].map(h => <th key={h} style={{ padding: "5px 10px", color: "#4cc9f0", textAlign: "left", letterSpacing: 1 }}>{h}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {vehicles.map(v => (
                    <tr key={v.id} style={{ borderBottom: "1px solid #0c1b2a" }}>
                      <td style={{ padding: "5px 10px", color: "#4a6070" }}>V-{String(v.id).padStart(3,"0")}</td>
                      <td style={{ padding: "5px 10px" }}><span style={{ background: v.type==="emergency"?"#6a0f0f":v.type==="truck"?"#0f2a40":v.type==="player"?"#3a2a0f":"#0f2018", color:"#dde8f0", padding:"1px 6px", borderRadius:3, fontSize:9 }}>{v.type.toUpperCase()}</span></td>
                      <td style={{ padding: "5px 10px", color: "#8a9aaa" }}>L{v.lane + 1} [{LANE_NAMES[v.lane]}]</td>
                      <td style={{ padding: "5px 10px", color: "#dde8f0" }}>{Math.round((v.spd ?? v.speed ?? 0) * 12)} km/h</td>
                      <td style={{ padding: "5px 10px", color: v.brake ? "#e74c3c" : "#2ecc71" }}>{v.brake ? "⚠ BRAKING" : "✓ OK"}</td>
                      <td style={{ padding: "5px 10px", color: "#6ab4d8" }}>{v.type === "player" ? "PLAYER" : v.brake ? "FOLLOWING" : "CRUISE"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
              <div style={{ background: "#07111e", border: "1px solid #18324e", borderRadius: 8, padding: 14 }}>
                <div style={{ fontSize: 9, color: "#6ab4d8", marginBottom: 8 }}>TRAFFIC DENSITY</div>
                <input type="range" min="10" max="100" value={trafficDensity} onChange={e => setTrafficDensity(+e.target.value)} style={{ width: "100%", accentColor: "#f4a261", marginBottom: 5 }} />
                <div style={{ fontSize: 10, color: "#f4a261" }}>{trafficDensity}% — {trafficDensity < 30 ? "LIGHT" : trafficDensity < 70 ? "MODERATE" : "HEAVY CONGESTION"}</div>
              </div>
              <div style={{ background: "#07111e", border: "1px solid #18324e", borderRadius: 8, padding: 14 }}>
                <div style={{ fontSize: 9, color: "#6ab4d8", marginBottom: 8 }}>AI BEHAVIOUR TREE</div>
                {["Emergency Avoidance","Obey Traffic Light","Overtake","Follow Vehicle","Cruise"].map((b, i) => (
                  <div key={b} style={{ display: "flex", justifyContent: "space-between", fontSize: 9, padding: "3px 0", borderBottom: "1px solid #0d1c2a" }}>
                    <span style={{ color: "#6a8090" }}>{b}</span>
                    <span style={{ color: ["#e74c3c","#e9c46a","#4cc9f0","#2ecc71","#6ab4d8"][i] }}>● ACTIVE</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* STATS */}
        {tab === "stats" && (
          <div style={{ padding: 16 }}>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 10, marginBottom: 16 }}>
              <SCard icon="📦" label="Deliveries" value={deliveries}                  color="#4cc9f0" />
              <SCard icon="💰" label="Balance"    value={`€${money.toLocaleString()}`}  color="#2ecc71" />
              <SCard icon="⭐" label="Rating"     value={`${rating.toFixed(2)}/5`}    color="#f1c40f" />
              <SCard icon="🚛" label="Fleet"      value={`${fleet.length} trucks`}    color="#f4a261" />
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
              <div style={{ background: "#07111e", border: "1px solid #18324e", borderRadius: 8, padding: 14 }}>
                <div style={{ fontSize: 10, color: "#4cc9f0", marginBottom: 12, letterSpacing: 1 }}>PERFORMANCE</div>
                {[
                  { label: "On-Time Delivery",     pct: 89, color: "#2ecc71" },
                  { label: "Fuel Efficiency",       pct: 74, color: "#f39c12" },
                  { label: "Safety Score",          pct: 92, color: "#4cc9f0" },
                  { label: "Route Optimisation",    pct: 67, color: "#9b59b6" },
                  { label: "Customer Satisfaction", pct: Math.round(rating * 20), color: "#f1c40f" },
                ].map(m => (
                  <div key={m.label} style={{ marginBottom: 9 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: 9, marginBottom: 2 }}>
                      <span style={{ color: "#6a8090" }}>{m.label}</span><span style={{ color: m.color }}>{m.pct}%</span>
                    </div>
                    <div style={{ background: "#0d1c2a", height: 5, borderRadius: 3 }}>
                      <div style={{ background: m.color, height: "100%", width: `${m.pct}%`, borderRadius: 3, boxShadow: `0 0 5px ${m.color}50` }} />
                    </div>
                  </div>
                ))}
              </div>
              <div style={{ background: "#07111e", border: "1px solid #18324e", borderRadius: 8, padding: 14 }}>
                <div style={{ fontSize: 10, color: "#4cc9f0", marginBottom: 12, letterSpacing: 1 }}>ECONOMY</div>
                {[
                  { label: "Fuel per litre",   value: `€${fuelCost.toFixed(2)}`,                   color: "#f39c12" },
                  { label: "Maintenance/Week", value: "€840",                                       color: "#e74c3c" },
                  { label: "Wages/Week",       value: `€${(fleet.length * 1200).toLocaleString()}`, color: "#e9c46a" },
                  { label: "Insurance/Month",  value: `€${(fleet.length * 480).toLocaleString()}`,  color: "#9b59b6" },
                  { label: "Net Margin",       value: "34.2%",                                      color: "#2ecc71" },
                ].map(e => (
                  <div key={e.label} style={{ display: "flex", justifyContent: "space-between", fontSize: 10, padding: "6px 0", borderBottom: "1px solid #0c1b2a" }}>
                    <span style={{ color: "#4a6070" }}>{e.label}</span>
                    <span style={{ color: e.color, fontWeight: "bold" }}>{e.value}</span>
                  </div>
                ))}
                <button onClick={() => { const fc = +(1.4 + Math.random() * 0.9).toFixed(2); setFuelCost(fc); addLog(`⛽ Fuel market: €${fc}/L`); }} style={{ marginTop: 12, background: "linear-gradient(90deg,#122840,#1a4070)", color: "#fff", border: "none", borderRadius: 4, padding: "6px 14px", fontSize: 9, cursor: "pointer", fontFamily: "monospace", letterSpacing: 1 }}>
                  🔄 REFRESH MARKET
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* FOOTER */}
      <div style={{ background: "#060f1c", borderTop: "1px solid #183552", padding: "5px 18px", display: "flex", justifyContent: "space-between", alignItems: "center", flexShrink: 0 }}>
        <div style={{ fontSize: 8, color: "#1e3e58", letterSpacing: 1 }}>TRANSEUROPA 3D v3.0 · 4-LANE AI HIGHWAY · LANE CHANGE SYSTEM · NO COLLISION GAME-OVER</div>
        <div style={{ display: "flex", gap: 14 }}>
          <span style={{ fontSize: 8, color: "#1e3e58" }}>VEHICLES: {vehicles.length}</span>
          <span style={{ fontSize: 8, color: "#1e3e58" }}>SPEED: {Math.round(speed * 12)} km/h  GEAR: {gear}</span>
          <span style={{ fontSize: 8, color: "#1e3e58" }}>LANE: {playerLane + 1} [{LANE_NAMES[playerLane]}]</span>
        </div>
      </div>

      <style>{`
        button:hover:not(:disabled){filter:brightness(1.16)}
        ::-webkit-scrollbar{width:5px;height:5px}
        ::-webkit-scrollbar-track{background:#060f1c}
        ::-webkit-scrollbar-thumb{background:#183552;border-radius:3px}
      `}</style>
    </div>
  );
}

// ── sub-components ──
function Badge({ icon, label, value, color }) {
  return (
    <div style={{ textAlign: "center" }}>
      <div style={{ fontSize: 8, color: "#3a6a8a", letterSpacing: 1 }}>{label}</div>
      <div style={{ fontSize: 12, color, fontWeight: "bold" }}>{icon} {value}</div>
    </div>
  );
}
function CBtn({ label, sub, onHold, onRelease, color }) {
  return (
    <button onMouseDown={onHold} onMouseUp={onRelease} onMouseLeave={onRelease} onTouchStart={onHold} onTouchEnd={onRelease}
      style={{ background: "#07111e", border: `1px solid ${color}55`, color, borderRadius: 5, padding: "7px 9px", cursor: "pointer", fontSize: 9, fontFamily: "monospace", minWidth: 70, textAlign: "center", userSelect: "none" }}>
      <div style={{ fontWeight: "bold" }}>{label}</div>
      <div style={{ fontSize: 8, color: "#6ab4d8", marginTop: 1 }}>{sub}</div>
    </button>
  );
}
function MiniGauge({ label, v, max, color, unit }) {
  return (
    <div style={{ flex: 1 }}>
      <div style={{ fontSize: 8, color: "#6ab4d8", marginBottom: 2 }}>{label}</div>
      <div style={{ background: "#0c1b2a", height: 42, borderRadius: 4, overflow: "hidden", position: "relative" }}>
        <div style={{ position: "absolute", bottom: 0, left: 0, right: 0, background: `${color}88`, height: `${Math.min(v / max * 100, 100)}%`, transition: "height .35s", boxShadow: `0 0 6px ${color}` }} />
      </div>
      <div style={{ fontSize: 8, color, textAlign: "center", marginTop: 1 }}>{Math.round(v)}{unit}</div>
    </div>
  );
}
function TCard({ icon, label, count, status, color }) {
  return (
    <div style={{ background: "#07111e", border: `1px solid ${color}40`, borderRadius: 8, padding: 14, textAlign: "center" }}>
      <div style={{ fontSize: 22, marginBottom: 5 }}>{icon}</div>
      <div style={{ fontSize: 9, color: "#6ab4d8", marginBottom: 3 }}>{label}</div>
      <div style={{ fontSize: 26, color, fontWeight: "bold" }}>{count}</div>
      <div style={{ fontSize: 8, color: "#3a5870", marginTop: 3 }}>{status}</div>
    </div>
  );
}
function SCard({ icon, label, value, color }) {
  return (
    <div style={{ background: "#07111e", border: `1px solid ${color}28`, borderRadius: 8, padding: 14 }}>
      <div style={{ fontSize: 18, marginBottom: 5 }}>{icon}</div>
      <div style={{ fontSize: 8, color: "#6ab4d8", marginBottom: 3 }}>{label}</div>
      <div style={{ fontSize: 16, color, fontWeight: "bold" }}>{value}</div>
    </div>
  );
}
function Spec({ label, value, color }) {
  return (
    <div>
      <div style={{ fontSize: 8, color: "#6ab4d8" }}>{label}</div>
      <div style={{ fontSize: 11, color, fontWeight: "bold" }}>{value}</div>
    </div>
  );
}
