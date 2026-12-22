(() => {
  "use strict";

  const canvas = document.querySelector("#game");
  const ctx = canvas.getContext("2d");
  const overlay = document.querySelector("#overlay");
  const startButton = document.querySelector("#start-button");
  const scoreElement = document.querySelector("#score");
  const bestElement = document.querySelector("#best");
  const shardsElement = document.querySelector("#shards");
  const hullBar = document.querySelector("#hull-bar");
  const dashBar = document.querySelector("#dash-bar");
  const dashStatus = document.querySelector("#dash-status");
  const levelElement = document.querySelector("#level");
  const runState = document.querySelector("#run-state");
  const dashFlash = document.querySelector("#dash-flash");
  const overlayKicker = document.querySelector("#overlay-kicker");
  const overlayTitle = document.querySelector("#overlay-title");
  const overlayCopy = document.querySelector("#overlay-copy");
  const buttonLabel = document.querySelector("#button-label");
  const keys = new Set();
  const world = { width: 1000, height: 600 };
  const bestKey = "void-run-best";

  let state = "ready";
  let lastFrame = 0;
  let elapsed = 0;
  let spawnClock = 0;
  let shardClock = 0;
  let score = 0;
  let shards = 0;
  let hull = 100;
  let dashCooldown = 0;
  let invulnerable = 0;
  let obstacles = [];
  let pickups = [];
  let particles = [];
  let stars = [];
  let best = readBest();
  let player = { x: world.width / 2, y: world.height * .76, vx: 0, vy: 0, angle: -Math.PI / 2 };

  bestElement.textContent = formatScore(best);

  function readBest() {
    try {
      return Number(localStorage.getItem(bestKey)) || 0;
    } catch (error) {
      console.warn("Best score storage is unavailable.", error);
      return 0;
    }
  }

  function saveBest() {
    try {
      localStorage.setItem(bestKey, String(best));
    } catch (error) {
      console.warn("Best score could not be saved.", error);
    }
  }

  function formatScore(value) {
    return String(Math.floor(value)).padStart(6, "0");
  }

  function resize() {
    const bounds = canvas.getBoundingClientRect();
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.floor(bounds.width * ratio));
    canvas.height = Math.max(1, Math.floor(bounds.height * ratio));
    ctx.setTransform(canvas.width / world.width, 0, 0, canvas.height / world.height, 0, 0);
    stars = Array.from({ length: 95 }, () => ({
      x: Math.random() * world.width,
      y: Math.random() * world.height,
      size: Math.random() * 1.7 + .25,
      phase: Math.random() * Math.PI * 2
    }));
    draw();
  }

  function startRun() {
    state = "running";
    elapsed = 0;
    spawnClock = .5;
    shardClock = 1.2;
    score = 0;
    shards = 0;
    hull = 100;
    dashCooldown = 0;
    invulnerable = 0;
    obstacles = [];
    pickups = [];
    particles = [];
    player = { x: world.width / 2, y: world.height * .76, vx: 0, vy: 0, angle: -Math.PI / 2 };
    keys.clear();
    overlay.classList.add("is-hidden");
    runState.textContent = "IN FLIGHT";
    updateHud();
  }

  function endRun() {
    if (state !== "running") return;
    state = "over";
    keys.clear();
    runState.textContent = "SIGNAL LOST";
    overlayKicker.textContent = "RUN COMPLETE / SIGNAL LOST";
    overlayTitle.innerHTML = `YOU LASTED<br><span>${Math.floor(elapsed)} SEC.</span>`;
    overlayCopy.innerHTML = `Final score: <b>${formatScore(score)}</b> &nbsp;·&nbsp; ${shards} shard${shards === 1 ? "" : "s"} recovered`;
    buttonLabel.textContent = "RUN IT BACK";
    overlay.classList.remove("is-hidden");
    if (score > best) {
      best = score;
      bestElement.textContent = formatScore(best);
      saveBest();
    }
  }

  function dash() {
    if (state !== "running" || dashCooldown > 0) return;
    let dx = Number(keys.has("ArrowRight") || keys.has("d")) - Number(keys.has("ArrowLeft") || keys.has("a"));
    let dy = Number(keys.has("ArrowDown") || keys.has("s")) - Number(keys.has("ArrowUp") || keys.has("w"));
    if (dx === 0 && dy === 0) {
      dx = Math.cos(player.angle);
      dy = Math.sin(player.angle);
    }
    const magnitude = Math.hypot(dx, dy) || 1;
    player.vx += dx / magnitude * 620;
    player.vy += dy / magnitude * 620;
    dashCooldown = 2.4;
    invulnerable = .38;
    dashFlash.classList.remove("active");
    void dashFlash.offsetWidth;
    dashFlash.classList.add("active");
  }

  function spawnObstacle() {
    const radius = 15 + Math.random() * 19;
    obstacles.push({
      x: 25 + Math.random() * (world.width - 50),
      y: -radius - 10,
      radius,
      vx: (Math.random() - .5) * 55,
      vy: 105 + Math.random() * 65 + Math.min(elapsed * 1.5, 135),
      rotation: Math.random() * Math.PI * 2,
      spin: (Math.random() - .5) * 1.5,
      sides: Math.floor(7 + Math.random() * 4),
      seed: Math.random() * 8
    });
  }

  function spawnShard() {
    pickups.push({
      x: 55 + Math.random() * (world.width - 110),
      y: -20,
      radius: 11,
      phase: Math.random() * Math.PI * 2,
      vy: 100 + Math.min(elapsed, 100)
    });
  }

  function burst(x, y, color, count, force = 180) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 35 + Math.random() * force;
      particles.push({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, life: .35 + Math.random() * .55, maxLife: .9, size: 1 + Math.random() * 3, color });
    }
  }

  function update(dt) {
    if (state !== "running") return;
    elapsed += dt;
    dashCooldown = Math.max(0, dashCooldown - dt);
    invulnerable = Math.max(0, invulnerable - dt);
    const acceleration = 1450;
    let inputX = Number(keys.has("ArrowRight") || keys.has("d")) - Number(keys.has("ArrowLeft") || keys.has("a"));
    let inputY = Number(keys.has("ArrowDown") || keys.has("s")) - Number(keys.has("ArrowUp") || keys.has("w"));
    const inputLength = Math.hypot(inputX, inputY);
    if (inputLength > 0) {
      inputX /= inputLength;
      inputY /= inputLength;
      player.vx += inputX * acceleration * dt;
      player.vy += inputY * acceleration * dt;
      player.angle = Math.atan2(inputY, inputX);
    }
    const drag = Math.pow(.001, dt);
    player.vx *= drag;
    player.vy *= drag;
    const maxSpeed = 390;
    const speed = Math.hypot(player.vx, player.vy);
    if (speed > maxSpeed) {
      player.vx = player.vx / speed * maxSpeed;
      player.vy = player.vy / speed * maxSpeed;
    }
    player.x = Math.max(22, Math.min(world.width - 22, player.x + player.vx * dt));
    player.y = Math.max(23, Math.min(world.height - 23, player.y + player.vy * dt));

    spawnClock -= dt;
    if (spawnClock <= 0) {
      spawnObstacle();
      spawnClock = Math.max(.25, .92 - elapsed * .006) * (.65 + Math.random() * .7);
    }
    shardClock -= dt;
    if (shardClock <= 0) {
      spawnShard();
      shardClock = 1.7 + Math.random() * 1.7;
    }

    obstacles = obstacles.filter((rock) => rock.y < world.height + rock.radius);
    for (const rock of obstacles) {
      rock.x += rock.vx * dt;
      rock.y += rock.vy * dt;
      rock.rotation += rock.spin * dt;
      const distance = Math.hypot(player.x - rock.x, player.y - rock.y);
      if (distance < rock.radius + 12 && invulnerable <= 0) {
        hull = Math.max(0, hull - 34);
        invulnerable = .68;
        burst(rock.x, rock.y, "#ff4d9d", 14);
        rock.y = world.height + rock.radius + 1;
        if (hull <= 0) endRun();
      }
    }

    pickups = pickups.filter((shard) => shard.y < world.height + 20);
    for (const shard of pickups) {
      shard.y += shard.vy * dt;
      shard.phase += dt * 3;
      if (Math.hypot(player.x - shard.x, player.y - shard.y) < shard.radius + 16) {
        score += 250;
        shards += 1;
        burst(shard.x, shard.y, "#62f5e5", 12, 130);
        shard.y = world.height + 100;
      }
    }

    particles = particles.filter((particle) => particle.life > 0);
    for (const particle of particles) {
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.vx *= .97;
      particle.vy *= .97;
      particle.life -= dt;
    }
    score += dt * (10 + Math.min(elapsed * .18, 30));
    if (score > best) {
      bestElement.textContent = formatScore(score);
    }
    updateHud();
  }

  function updateHud() {
    scoreElement.textContent = formatScore(score);
    shardsElement.textContent = String(shards).padStart(2, "0");
    hullBar.style.width = `${hull}%`;
    hullBar.style.background = hull < 35 ? "#ff4d9d" : "#62f5e5";
    levelElement.textContent = String(1 + Math.floor(elapsed / 15)).padStart(2, "0");
    dashBar.style.width = `${((2.4 - dashCooldown) / 2.4) * 100}%`;
    dashStatus.textContent = dashCooldown <= 0 ? "READY" : `${dashCooldown.toFixed(1)}s`;
  }

  function drawBackground(time) {
    ctx.fillStyle = "#080b14";
    ctx.fillRect(0, 0, world.width, world.height);
    const glow = ctx.createRadialGradient(world.width / 2, world.height / 2, 15, world.width / 2, world.height / 2, world.width * .68);
    glow.addColorStop(0, "rgba(28, 38, 62, .35)");
    glow.addColorStop(1, "rgba(8, 11, 20, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, world.width, world.height);
    for (const star of stars) {
      const alpha = .22 + (Math.sin(time * .001 + star.phase) + 1) * .22;
      ctx.globalAlpha = alpha;
      ctx.fillStyle = "#b8d8e9";
      ctx.fillRect(star.x, star.y, star.size, star.size);
    }
    ctx.globalAlpha = 1;
    ctx.strokeStyle = "rgba(115, 139, 173, .075)";
    ctx.lineWidth = 1;
    const offset = (time * .025) % 70;
    for (let y = -70 + offset; y < world.height; y += 70) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(world.width, y);
      ctx.stroke();
    }
    for (let x = 0; x < world.width; x += 70) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, world.height);
      ctx.stroke();
    }
    const vignette = ctx.createRadialGradient(world.width / 2, world.height / 2, world.width * .23, world.width / 2, world.height / 2, world.width * .75);
    vignette.addColorStop(0, "rgba(0,0,0,0)");
    vignette.addColorStop(1, "rgba(0,0,0,.52)");
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, world.width, world.height);
  }

  function drawPlayer(time) {
    const flicker = invulnerable > 0 && Math.floor(time / 55) % 2 === 0;
    if (flicker) return;
    ctx.save();
    ctx.translate(player.x, player.y);
    ctx.rotate(player.angle + Math.PI / 2);
    const trail = Math.min(20, Math.hypot(player.vx, player.vy) * .04);
    ctx.fillStyle = "rgba(255, 77, 157, .8)";
    ctx.shadowColor = "#ff4d9d";
    ctx.shadowBlur = 17;
    ctx.beginPath();
    ctx.moveTo(-5, 10);
    ctx.lineTo(0, 18 + trail + Math.random() * 4);
    ctx.lineTo(5, 10);
    ctx.fill();
    ctx.shadowColor = "#62f5e5";
    ctx.shadowBlur = 15;
    ctx.fillStyle = "#d9fff8";
    ctx.strokeStyle = "#62f5e5";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -16);
    ctx.lineTo(12, 12);
    ctx.lineTo(0, 7);
    ctx.lineTo(-12, 12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  function drawObstacle(rock) {
    ctx.save();
    ctx.translate(rock.x, rock.y);
    ctx.rotate(rock.rotation);
    ctx.shadowColor = "rgba(255, 77, 157, .35)";
    ctx.shadowBlur = 16;
    ctx.fillStyle = "#171522";
    ctx.strokeStyle = "rgba(255, 101, 164, .82)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i < rock.sides; i++) {
      const angle = Math.PI * 2 * i / rock.sides;
      const irregular = .78 + .22 * Math.sin(i * 12.31 + rock.seed);
      const x = Math.cos(angle) * rock.radius * irregular;
      const y = Math.sin(angle) * rock.radius * irregular;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = "rgba(255, 150, 193, .25)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-rock.radius * .3, -rock.radius * .2);
    ctx.lineTo(rock.radius * .13, rock.radius * .05);
    ctx.lineTo(rock.radius * .32, -rock.radius * .28);
    ctx.stroke();
    ctx.restore();
  }

  function drawShard(shard) {
    ctx.save();
    ctx.translate(shard.x, shard.y);
    ctx.rotate(shard.phase);
    ctx.shadowColor = "#62f5e5";
    ctx.shadowBlur = 21;
    ctx.fillStyle = "#b5fff6";
    ctx.strokeStyle = "#62f5e5";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -shard.radius);
    ctx.lineTo(shard.radius * .72, 0);
    ctx.lineTo(0, shard.radius);
    ctx.lineTo(-shard.radius * .72, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  function draw() {
    const time = performance.now();
    drawBackground(time);
    for (const shard of pickups) drawShard(shard);
    for (const rock of obstacles) drawObstacle(rock);
    for (const particle of particles) {
      ctx.globalAlpha = Math.max(0, particle.life / particle.maxLife);
      ctx.fillStyle = particle.color;
      ctx.fillRect(particle.x, particle.y, particle.size, particle.size);
    }
    ctx.globalAlpha = 1;
    if (state === "running" || state === "ready") drawPlayer(time);
    if (state === "running") {
      ctx.fillStyle = "rgba(174, 188, 208, .48)";
      ctx.font = "11px monospace";
      ctx.fillText(`X ${Math.round(player.x).toString().padStart(3, "0")}  /  ${Math.round(player.y).toString().padStart(3, "0")}`, 18, world.height - 18);
    }
  }

  function frame(time) {
    const dt = Math.min((time - (lastFrame || time)) / 1000, .04);
    lastFrame = time;
    update(dt);
    draw();
    requestAnimationFrame(frame);
  }

  window.addEventListener("keydown", (event) => {
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", " "].includes(key)) event.preventDefault();
    if (key === "Enter" && state !== "running") {
      startRun();
      return;
    }
    if ((key === " " || key === "Shift") && !event.repeat) dash();
    keys.add(key);
  });

  window.addEventListener("keyup", (event) => {
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    keys.delete(key);
  });

  window.addEventListener("blur", () => keys.clear());
  window.addEventListener("resize", resize);
  startButton.addEventListener("click", startRun);

  document.querySelectorAll("[data-control]").forEach((button) => {
    const control = button.dataset.control;
    const directionKey = { up: "ArrowUp", left: "ArrowLeft", down: "ArrowDown", right: "ArrowRight" }[control];
    button.addEventListener("pointerdown", (event) => {
      event.preventDefault();
      if (control === "dash") dash();
      else keys.add(directionKey);
    });
    for (const eventName of ["pointerup", "pointercancel", "pointerleave"]) {
      button.addEventListener(eventName, () => {
        if (directionKey) keys.delete(directionKey);
      });
    }
  });

  resize();
  requestAnimationFrame(frame);
})();
