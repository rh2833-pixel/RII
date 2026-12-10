(() => {
  "use strict";

  const BUILD = document.querySelector('meta[name="build"]')?.content || "0";
  const film = document.getElementById("film");
  const ctx = film.getContext("2d", { alpha: false });
  const overlay = document.getElementById("overlay");
  const choiceLayer = document.getElementById("choice-layer");
  const startButton = document.getElementById("start-button");
  const caption = document.getElementById("caption");
  const waxBar = document.getElementById("wax-bar");
  const waxLabel = document.getElementById("wax-label");
  const choiceTitle = document.getElementById("choice-title");
  const choiceCopy = document.getElementById("choice-copy");
  const choiceKicker = document.getElementById("choice-kicker");
  const countdownBar = document.getElementById("countdown-bar");
  const status = document.getElementById("status");

  const W = film.width, H = film.height;
  let mode = "title", scene = 0, sceneStart = 0, lastFrame = 0;
  let wax = 100, choices = [], choiceIndex = 0, choiceDeadline = 0;
  let flare = 0, shadowLevel = 0, raf = 0, audio = null, audioReady = false;
  let lastChoiceTime = 0;

  // Check the published HTML without relying on cached copies. Checks happen only
  // at page load and immediately before a new run, never during playback.
  async function checkForNewBuild() {
    if (!location.protocol.startsWith("http")) return false;
    try {
      const url = new URL(location.href);
      url.searchParams.set("build_check", String(Date.now()));
      const response = await fetch(url.href, { cache: "no-store", headers: { "Cache-Control": "no-cache" } });
      if (!response.ok) return false;
      const html = await response.text();
      const match = html.match(/<meta\s+name=["']build["']\s+content=["']([^"']+)["']/i);
      const published = match && match[1];
      if (published && published !== BUILD && published.localeCompare(BUILD, undefined, { numeric: true }) > 0) {
        const key = "candlewick-reloaded-" + published;
        if (!sessionStorage.getItem(key)) {
          sessionStorage.setItem(key, "1");
          const fresh = new URL(location.href);
          fresh.searchParams.set("v", published);
          fresh.searchParams.set("refresh", String(Date.now()));
          location.replace(fresh.href);
          return true;
        }
      }
    } catch (error) {
      // Offline or restrictive school network: continue with the locally loaded build.
      status.textContent = "Update check unavailable — continuing with this version.";
    }
    return false;
  }

  function preload() {
    document.getElementById("build-label").textContent = "BUILD " + BUILD;
    checkForNewBuild();
  }

  function startAudio() {
    if (audioReady) return;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return;
      audio = new AudioContext();
      audioReady = true;
    } catch (_) { /* Audio is optional; the film remains fully playable. */ }
  }
  function tone(freq, duration, volume = 0.035, type = "sine") {
    if (!audio || audio.state !== "running") return;
    try {
      const osc = audio.createOscillator(), gain = audio.createGain();
      osc.type = type; osc.frequency.setValueAtTime(freq, audio.currentTime);
      gain.gain.setValueAtTime(volume, audio.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + duration);
      osc.connect(gain); gain.connect(audio.destination);
      osc.start(); osc.stop(audio.currentTime + duration);
    } catch (_) {}
  }

  const scenes = [
    { duration: 30, text: "Midnight settles over the old library.", action: "wake" },
    { duration: 30, text: "Across the room, the fireplace gives one last sigh.", action: "goal" },
    { duration: 30, text: "Something shifts between the shelves.", action: "choice" },
    { duration: 30, text: "The shadows gather where the moonlight cannot reach.", action: "choice" },
    { duration: 30, text: "A narrow passage leads toward the hearth.", action: "choice" },
    { duration: 30, text: "The fireplace waits in the dark.", action: "ending" }
  ];

  async function begin() {
    if (mode === "playing" || mode === "choice") return;
    if (await checkForNewBuild()) return;
    startAudio();
    if (audio && audio.state === "suspended") audio.resume().catch(() => {});
    mode = "playing"; scene = 0; sceneStart = performance.now();
    wax = 100; choices = []; choiceIndex = 0; flare = 0; shadowLevel = 0;
    overlay.hidden = true; choiceLayer.hidden = true; status.textContent = "";
    caption.textContent = scenes[0].text;
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(frame);
  }

  function showChoice() {
    mode = "choice";
    const prompts = [
      ["THE LIBRARY STIRS", "A shape unthreads itself from the shelves.", "A bright flare may drive it back, but costs precious wax."],
      ["A PASSAGE OF DUST", "A long shadow stretches across Wick's path.", "The next step is exposed. Choose how to cross."],
      ["THE LAST CORRIDOR", "The hearth is close. The dark is closer.", "One final choice before the fireplace."]
    ];
    const p = prompts[choiceIndex];
    choiceKicker.textContent = p[0]; choiceTitle.textContent = p[1]; choiceCopy.textContent = p[2];
    choiceLayer.hidden = false;
    choiceDeadline = performance.now() + 6500;
    lastChoiceTime = performance.now();
    tone(190, .5, .025, "triangle");
  }

  function makeChoice(value) {
    if (mode !== "choice") return;
    choices.push(value);
    choiceIndex++;
    if (value === "flare") { wax = Math.max(8, wax - 17); flare = 1.5; shadowLevel = Math.max(0, shadowLevel - 1); tone(520, .25, .04, "sawtooth"); }
    else { wax = Math.max(8, wax - 5); shadowLevel += 1; tone(260, .22, .02); }
    updateWax();
    choiceLayer.hidden = true; mode = "playing";
    scene++; sceneStart = performance.now();
    caption.textContent = value === "flare" ? "Wick's flame leaps. The shadows recoil." : "Wick dims to a golden pinprick and slips by.";
    raf = requestAnimationFrame(frame);
  }

  function updateWax() {
    waxBar.style.width = wax + "%";
    waxLabel.textContent = "WAX " + Math.round(wax) + "%";
  }

  function finish() {
    mode = "ending";
    const bright = choices.filter(c => c === "flare").length;
    const safe = wax >= 47 || bright >= 2;
    overlay.hidden = false;
    document.getElementById("panel-title").textContent = safe ? "A Little More Light" : "The Last Ember";
    document.getElementById("panel-copy").textContent = safe
      ? "Wick reaches the hearth. The old fire catches, and warm light returns to the library. Somewhere in the shelves, the shadows become only shadows."
      : "Wick reaches the fireplace as their flame dwindles. A final spark finds the kindling. The room glows again — and a tiny brass base rests safely beside the fire.";
    startButton.textContent = "Watch again";
    caption.textContent = safe ? "The library remembers the warmth." : "Even a small light can change the dark.";
    tone(safe ? 440 : 330, 1.2, .035);
  }

  function frame(now) {
    if (mode !== "playing") return;
    const elapsed = (now - sceneStart) / 1000;
    draw(now / 1000);
    // Slow, steady wax use between choices.
    wax = Math.max(5, wax - 0.018);
    updateWax();
    if (scene === 2 || scene === 3 || scene === 4) {
      if (elapsed > 18 && !choices[scene - 2] && choiceIndex === scene - 2) {
        showChoice();
        return;
      }
    }
    if (scene === 0 && elapsed > 30) advanceScene();
    else if (scene === 1 && elapsed > 30) advanceScene();
    else if ((scene === 2 || scene === 3 || scene === 4) && choices[scene - 2] && elapsed > 18) advanceScene();
    else if (scene === 5 && elapsed > 30) finish();
    if (mode === "playing") raf = requestAnimationFrame(frame);
  }

  function advanceScene() {
    scene++;
    if (scene >= scenes.length) { finish(); return; }
    sceneStart = performance.now();
    caption.textContent = scenes[scene].text;
    if (scene === 2) choiceIndex = 0;
  }

  function draw(t) {
    const flicker = 0.92 + Math.sin(t * 8) * 0.035 + Math.sin(t * 17) * 0.02;
    ctx.fillStyle = "#11101b"; ctx.fillRect(0,0,W,H);
    // Moonlit stained-glass windows.
    ctx.fillStyle = "#202a3d"; ctx.fillRect(95,62,170,205);
    ctx.strokeStyle = "#64708a"; ctx.lineWidth = 7; ctx.strokeRect(95,62,170,205);
    ctx.beginPath(); ctx.moveTo(180,65); ctx.lineTo(180,264); ctx.moveTo(98,165); ctx.lineTo(262,165); ctx.stroke();
    ctx.fillStyle = "#9ca8bd"; ctx.globalAlpha = .13; ctx.beginPath(); ctx.arc(180,145,100,0,Math.PI*2); ctx.fill(); ctx.globalAlpha = 1;
    // Bookshelves and books.
    for (let row=0; row<3; row++) {
      const y=110+row*125;
      ctx.fillStyle="#302333"; ctx.fillRect(350,y,500,12);
      for(let i=0;i<17;i++){
        const x=360+i*28, h=42+(i*13%34);
        ctx.fillStyle=["#49303a","#344052","#69513b","#343a35"][i%4];
        ctx.fillRect(x,y-h,20,h);
        ctx.fillStyle="#a78a61"; ctx.fillRect(x+4,y-h+8,12,2);
      }
    }
    // Floor perspective.
    ctx.fillStyle="#241b22"; ctx.beginPath(); ctx.moveTo(0,420); ctx.lineTo(960,420); ctx.lineTo(960,540); ctx.lineTo(0,540); ctx.fill();
    for(let i=0;i<9;i++){ctx.strokeStyle="#493342";ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(480,420);ctx.lineTo(i*130-60,540);ctx.stroke();}
    // Fireplace glow in the distance/right.
    const hearthX=770, hearthY=360;
    const glow=ctx.createRadialGradient(hearthX,hearthY,5,hearthX,hearthY,220);
    glow.addColorStop(0,"rgba(255,142,54,"+(0.15+flicker*.12)+")"); glow.addColorStop(1,"rgba(255,110,30,0)");
    ctx.fillStyle=glow;ctx.fillRect(540,150,420,390);
    ctx.fillStyle="#40313a";ctx.fillRect(700,300,150,125);ctx.fillStyle="#16131a";ctx.fillRect(718,318,114,100);
    ctx.fillStyle="#9c4827";ctx.fillRect(735,384,78,27);
    if (scene >= 1) {
      ctx.fillStyle="#ff9d42";ctx.beginPath();ctx.moveTo(775,397);ctx.quadraticCurveTo(744,363,775,338);ctx.quadraticCurveTo(802,367,775,397);ctx.fill();
      ctx.fillStyle="#ffe3a0";ctx.beginPath();ctx.ellipse(775,381,9,18,0,0,Math.PI*2);ctx.fill();
    }
    // Shadow-creatures: abstract, non-graphic silhouettes.
    const darkness = mode==="choice" ? 0.9 : 0.45 + shadowLevel*.12;
    for(let i=0;i<3;i++){
      const x=440+i*125+Math.sin(t*1.3+i)*16, y=310+Math.sin(t*2+i)*8;
      ctx.fillStyle="rgba(5,5,13,"+Math.min(.9,darkness)+")";
      ctx.beginPath();ctx.ellipse(x,y,28,72,Math.sin(t+i)*.12,0,Math.PI*2);ctx.fill();
      ctx.beginPath();ctx.moveTo(x-20,y+30);ctx.quadraticCurveTo(x-70,y+90,x-20,y+112);ctx.lineTo(x+25,y+100);ctx.quadraticCurveTo(x+60,y+65,x+20,y+25);ctx.fill();
      ctx.fillStyle="#b8a17d";ctx.globalAlpha=.55;ctx.fillRect(x-9,y-14,4,3);ctx.fillRect(x+6,y-14,4,3);ctx.globalAlpha=1;
    }
    // Wick: brass base, wax body, tiny flame and matchstick walking staff.
    const wx=250+Math.min(scene,5)*65, wy=405+Math.sin(t*3)*3;
    ctx.strokeStyle="#805b35";ctx.lineWidth=5;ctx.beginPath();ctx.moveTo(wx+40,wy-4);ctx.lineTo(wx+63,wy-62);ctx.stroke();
    ctx.fillStyle="#c08b4b";ctx.fillRect(wx+58,wy-67,9,13);
    ctx.fillStyle="#a77b42";ctx.beginPath();ctx.ellipse(wx,wy+10,35,10,0,0,Math.PI*2);ctx.fill();
    ctx.fillStyle="#e6d4a5";ctx.fillRect(wx-19,wy-54,38,62);
    ctx.fillStyle="#f4e6bd";ctx.beginPath();ctx.ellipse(wx,wy-54,19,7,0,0,Math.PI*2);ctx.fill();
    ctx.fillStyle="#a88b55";ctx.fillRect(wx-24,wy+6,48,7);
    ctx.fillStyle="#f5a34d";ctx.beginPath();ctx.moveTo(wx,wy-57);ctx.quadraticCurveTo(wx-19,wy-83,wx,wy-101*flicker);ctx.quadraticCurveTo(wx+20,wy-82,wx,wy-57);ctx.fill();
    ctx.fillStyle="#fff0b0";ctx.beginPath();ctx.ellipse(wx,wy-69,5,13,0,0,Math.PI*2);ctx.fill();
    // Light pool follows Wick; flare temporarily broadens it.
    const radius=(mode==="choice"?105:80)+(flare>0?85:0);
    const light=ctx.createRadialGradient(wx,wy-55,3,wx,wy-55,radius);
    light.addColorStop(0,"rgba(255,185,94,.28)");light.addColorStop(1,"rgba(255,185,94,0)");
    ctx.fillStyle=light;ctx.fillRect(wx-radius,wy-radius-55,radius*2,radius*2);
    flare=Math.max(0,flare-.016);
    // Film grain specks, deterministic.
    for(let i=0;i<28;i++){const x=(i*173+Math.floor(t*8)*11)%W,y=(i*97+Math.floor(t*5)*7)%H;ctx.fillStyle="rgba(230,210,180,.12)";ctx.fillRect(x,y,1,1);}
  }

  startButton.addEventListener("click", begin);
  choiceLayer.querySelectorAll("button[data-choice]").forEach(button => {
    button.addEventListener("click", () => makeChoice(button.dataset.choice));
  });
  document.addEventListener("keydown", event => {
    if (event.code === "Space" && (mode === "title" || mode === "ending")) { event.preventDefault(); begin(); }
    if (mode === "choice" && event.key.toLowerCase() === "f") makeChoice("flare");
    if (mode === "choice" && event.key.toLowerCase() === "d") makeChoice("dim");
  });

  function choiceTimer(now) {
    if (mode === "choice") {
      const remaining = Math.max(0, choiceDeadline-now);
      countdownBar.style.transform = "scaleX(" + (remaining/6500) + ")";
      if (remaining <= 0) makeChoice("dim");
    }
    requestAnimationFrame(choiceTimer);
  }
  requestAnimationFrame(choiceTimer);

  // Static title illustration while waiting.
  draw(0);
  updateWax();
  preload();
})();
