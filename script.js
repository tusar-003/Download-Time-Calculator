// ============================================================
// Download Time Calculator — Premium UI logic
// ============================================================

"use strict";

const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// ============================================================
// DOM refs (existing IDs preserved)
// ============================================================

const fileSizeInput = document.getElementById("fileSize");
const fileUnit = document.getElementById("fileUnit");

const speedInput = document.getElementById("internetSpeed");
const speedUnit = document.getElementById("speedUnit");

const efficiencySlider = document.getElementById("efficiency");
const efficiencyValue = document.getElementById("efficiencyValue");

const result = document.getElementById("result");
const effectiveSpeed = document.getElementById("effectiveSpeed");
const downloadRate = document.getElementById("downloadRate");
const totalSize = document.getElementById("totalSize");

const resultCard = document.querySelector(".result-card");
const resultStatus = document.getElementById("resultStatus");

const presetButtons = document.querySelectorAll(".preset");

// New UI refs
const ringFg = document.getElementById("ringProgress");
const ringPercent = document.getElementById("ringPercent");
const secondsCounter = document.getElementById("secondsCounter");
const finishTime = document.getElementById("finishTime");

const chooseFileBtn = document.getElementById("chooseFile");
const filePicker = document.getElementById("filePicker");
const fileNameEl = document.getElementById("fileName");

const simBar = document.querySelector(".sim-bar");
const simFill = document.getElementById("simFill");
const simStatus = document.getElementById("simStatus");
const simRemaining = document.getElementById("simRemaining");
const simStart = document.getElementById("simStart");
const simPause = document.getElementById("simPause");
const simResume = document.getElementById("simResume");
const simReset = document.getElementById("simReset");

const comparisonList = document.getElementById("comparisonList");
const copyBtn = document.getElementById("copyResult");
const shareBtn = document.getElementById("shareResult");

// ============================================================
// Unit multipliers
// ============================================================

const FILE_UNITS = {
    "Bytes": 1,
    "KB": 1024,
    "MB": 1024 ** 2,
    "GB": 1024 ** 3,
    "TB": 1024 ** 4
};

const SPEED_UNITS = {
    "Kbps": 1000,
    "Mbps": 1000 ** 2,
    "Gbps": 1000 ** 3,

    "KB/s": 1024 * 8,
    "MB/s": 1024 ** 2 * 8,
    "GB/s": 1024 ** 3 * 8
};

// ============================================================
// Formatting helpers
// ============================================================

function formatTime(seconds) {

    if (!isFinite(seconds) || seconds <= 0) {
        return "--";
    }

    const s = Math.floor(seconds);

    const days = Math.floor(s / 86400);
    const hours = Math.floor((s % 86400) / 3600);
    const minutes = Math.floor((s % 3600) / 60);
    const secs = s % 60;

    if (days) return `${days}d ${hours}h ${minutes}m`;
    if (hours) return `${hours}h ${minutes}m`;
    if (minutes) return `${minutes}m ${secs}s`;
    return `${secs}s`;
}

function formatBytes(bytes) {

    if (bytes >= 1024 ** 4)
        return (bytes / 1024 ** 4).toFixed(2) + " TB";

    if (bytes >= 1024 ** 3)
        return (bytes / 1024 ** 3).toFixed(2) + " GB";

    if (bytes >= 1024 ** 2)
        return (bytes / 1024 ** 2).toFixed(2) + " MB";

    if (bytes >= 1024)
        return (bytes / 1024).toFixed(2) + " KB";

    return bytes.toFixed(2) + " Bytes";
}

function formatRate(bytesPerSecond) {

    if (bytesPerSecond >= 1024 ** 3)
        return (bytesPerSecond / 1024 ** 3).toFixed(2) + " GB/s";

    if (bytesPerSecond >= 1024 ** 2)
        return (bytesPerSecond / 1024 ** 2).toFixed(2) + " MB/s";

    if (bytesPerSecond >= 1024)
        return (bytesPerSecond / 1024).toFixed(2) + " KB/s";

    return bytesPerSecond.toFixed(2) + " B/s";
}

function formatFinish(seconds) {

    if (!isFinite(seconds) || seconds <= 0) {
        return "--";
    }

    const target = new Date(Date.now() + seconds * 1000);
    const now = new Date();

    const sameDay = target.toDateString() === now.toDateString();
    const time = target.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

    return (sameDay ? "Today" : "Tomorrow") + " · " + time;
}

// ============================================================
// Animation helpers
// ============================================================

function animateNumber(el, target, duration = 700) {

    if (prefersReducedMotion) {
        el.textContent = String(Math.round(target));
        return;
    }

    const from = parseFloat(el.textContent) || 0;

    if (from === target) return;

    const start = performance.now();

    if (el._raf) cancelAnimationFrame(el._raf);

    const step = (now) => {
        const p = Math.min(1, (now - start) / duration);
        const eased = 1 - Math.pow(1 - p, 3);
        el.textContent = String(Math.round(from + (target - from) * eased));
        if (p < 1) {
            el._raf = requestAnimationFrame(step);
        }
    };

    el._raf = requestAnimationFrame(step);
}

function bump(el) {
    if (prefersReducedMotion) return;
    el.classList.remove("bump");
    void el.offsetWidth;
    el.classList.add("bump");
}

// ============================================================
// Progress ring
// ============================================================

const RING_R = 88;
const RING_C = 2 * Math.PI * RING_R;

ringFg.style.strokeDasharray = RING_C;

function setRing(progress) {
    const p = Math.max(0, Math.min(1, progress));
    ringFg.style.strokeDashoffset = RING_C * (1 - p);
    ringPercent.textContent = Math.round(p * 100) + "%";
}

// ============================================================
// Simulation state
// ============================================================

const sim = {
    raf: null,
    running: false,
    paused: false,
    elapsedBytes: 0,
    rateBps: 0,
    totalBytes: 0,
    totalSeconds: 0,
    last: 0
};

function setSimControls() {

    const idle = !sim.running && !sim.paused;

    simStart.disabled = sim.running;
    simStart.textContent = sim.totalBytes && sim.elapsedBytes >= sim.totalBytes ? "Restart" : "Start";

    simPause.disabled = !sim.running;
    simResume.disabled = !sim.paused;
    simReset.disabled = idle;

    simStatus.className = "";

    if (sim.running) simStatus.textContent = "Downloading…";
    else if (sim.paused) {
        simStatus.textContent = "Paused";
        simStatus.classList.add("paused");
    } else if (sim.totalBytes && sim.elapsedBytes >= sim.totalBytes) {
        simStatus.textContent = "Complete 🎉";
        simStatus.classList.add("done");
    } else {
        simStatus.textContent = "Ready";
    }
}

function updateSimMeta() {

    if (!sim.totalBytes) {
        simRemaining.textContent = "--";
        return;
    }

    if (sim.running || sim.paused) {
        const remaining = Math.max(0, sim.totalSeconds * (1 - sim.elapsedBytes / sim.totalBytes));
        simRemaining.textContent = "Remaining " + formatTime(remaining);
        finishTime.textContent = formatFinish(remaining);
        simBar.setAttribute("aria-valuenow", String(Math.round(sim.elapsedBytes / sim.totalBytes * 100)));
    } else if (sim.elapsedBytes >= sim.totalBytes) {
        simRemaining.textContent = "Completed";
        finishTime.textContent = "Now";
        simBar.setAttribute("aria-valuenow", "100");
    } else {
        simRemaining.textContent = "Estimated " + formatTime(sim.totalSeconds);
        simBar.setAttribute("aria-valuenow", "0");
    }
}

function simTick(now) {

    if (prefersReducedMotion) {
        // Jump straight to completion
        sim.elapsedBytes = sim.totalBytes;
    } else {
        const dt = (now - sim.last) / 1000;
        sim.last = now;
        sim.elapsedBytes += dt * sim.rateBps;
    }

    const progress = Math.min(1, sim.elapsedBytes / sim.totalBytes);

    setRing(progress);
    simFill.style.width = (progress * 100) + "%";
    simFill.classList.toggle("complete", progress >= 1);

    updateSimMeta();

    if (progress >= 1) {
        completeSim();
        return;
    }

    sim.raf = requestAnimationFrame(simTick);
}

function startSim() {

    if (!sim.totalBytes) return;

    if (sim.elapsedBytes >= sim.totalBytes) {
        sim.elapsedBytes = 0;
    }

    sim.running = true;
    sim.paused = false;
    sim.last = performance.now();

    resultStatus.textContent = "Downloading…";
    setSimControls();
    updateSimMeta();

    sim.raf = requestAnimationFrame(simTick);
}

function pauseSim() {

    if (!sim.running) return;

    sim.running = false;
    sim.paused = true;

    if (sim.raf) cancelAnimationFrame(sim.raf);

    resultStatus.textContent = "Paused";
    setSimControls();
}

function resumeSim() {

    if (!sim.paused) return;

    sim.running = true;
    sim.paused = false;
    sim.last = performance.now();

    resultStatus.textContent = "Downloading…";
    setSimControls();

    sim.raf = requestAnimationFrame(simTick);
}

function resetSim(silent = false) {

    sim.running = false;
    sim.paused = false;

    if (sim.raf) cancelAnimationFrame(sim.raf);

    sim.elapsedBytes = 0;

    setRing(0);
    simFill.style.width = "0%";
    simFill.classList.remove("complete");

    if (!silent) {
        resultStatus.textContent = sim.totalBytes ? "Live calculation" : "Waiting for inputs";
    }

    setSimControls();
    updateSimMeta();
}

function completeSim() {

    sim.running = false;
    sim.paused = false;

    if (sim.raf) cancelAnimationFrame(sim.raf);

    setRing(1);
    simFill.style.width = "100%";
    simFill.classList.add("complete");

    resultStatus.textContent = "Download complete";
    setSimControls();
    updateSimMeta();
}

simStart.addEventListener("click", startSim);
simPause.addEventListener("click", pauseSim);
simResume.addEventListener("click", resumeSim);
simReset.addEventListener("click", () => resetSim());

// ============================================================
// Speed comparison
// ============================================================

const COMPARISONS = [
    { name: "Standard", speed: 100, display: "100 Mbps" },
    { name: "Fast", speed: 300, display: "300 Mbps" },
    { name: "Gigabit", speed: 1000, display: "1 Gbps" }
];

const compareTimes = [];

function buildComparison() {

    comparisonList.innerHTML = COMPARISONS.map((c, i) => `
        <div class="compare-row">
            <span class="compare-name">${c.name}</span>
            <span class="compare-speed">${c.display}</span>
            <span class="compare-arrow" aria-hidden="true">→</span>
            <strong class="compare-time" id="compareTime-${i}">--</strong>
        </div>
    `).join("");

    COMPARISONS.forEach((_, i) => {
        compareTimes[i] = document.getElementById("compareTime-" + i);
    });
}

function updateComparison(bytes, efficiency) {

    COMPARISONS.forEach((c, i) => {

        const speedBits = c.speed * 1000 ** 2 * efficiency;

        const seconds = (bytes * 8) / speedBits;

        compareTimes[i].textContent = formatTime(seconds);
    });
}

buildComparison();

// ============================================================
// Main calculator
// ============================================================

const state = {
    valid: false,
    bytes: 0,
    rateBps: 0,
    seconds: 0,
    lastEffective: "",
    lastRate: "",
    lastSize: ""
};

function calculate() {

    const fileSize = parseFloat(fileSizeInput.value);
    const internetSpeed = parseFloat(speedInput.value);

    const invalid =
        isNaN(fileSize) ||
        isNaN(internetSpeed) ||
        fileSize <= 0 ||
        internetSpeed <= 0;

    if (invalid) {

        state.valid = false;

        resultCard.classList.add("idle");

        result.textContent = "--";
        effectiveSpeed.textContent = "--";
        downloadRate.textContent = "--";
        totalSize.textContent = "--";
        finishTime.textContent = "--";

        setRing(0);
        secondsCounter.textContent = "0";
        ringPercent.textContent = "0%";

        sim.totalBytes = 0;
        sim.totalSeconds = 0;
        sim.rateBps = 0;

        updateComparison(0, 1);

        resetSim(true);

        return;
    }

    // Convert file to bytes
    const bytes = fileSize * FILE_UNITS[fileUnit.value];

    // Convert to bits
    const bits = bytes * 8;

    // Convert speed to bits/sec
    let speedBits = internetSpeed * SPEED_UNITS[speedUnit.value];

    // Apply efficiency
    const efficiency = efficiencySlider.value / 100;
    speedBits *= efficiency;

    const seconds = bits / speedBits;
    const bytesPerSecond = speedBits / 8;

    state.valid = true;
    state.bytes = bytes;
    state.rateBps = bytesPerSecond;
    state.seconds = seconds;

    resultCard.classList.remove("idle");

    // Main time (idle shows full estimate)
    result.textContent = formatTime(seconds);

    // Animated seconds counter
    animateNumber(secondsCounter, Math.round(seconds));

    // Effective speed
    const effective = (internetSpeed * efficiency).toFixed(2) + " " + speedUnit.value;
    if (effective !== state.lastEffective) {
        state.lastEffective = effective;
        effectiveSpeed.textContent = effective;
        bump(effectiveSpeed);
    }

    // Download rate
    const rate = formatRate(bytesPerSecond);
    if (rate !== state.lastRate) {
        state.lastRate = rate;
        downloadRate.textContent = rate;
        bump(downloadRate);
    }

    // Total size
    const size = formatBytes(bytes);
    if (size !== state.lastSize) {
        state.lastSize = size;
        totalSize.textContent = size;
        bump(totalSize);
    }

    // Finish time
    finishTime.textContent = formatFinish(seconds);

    // Comparison
    updateComparison(bytes, efficiency);

    // Inputs changed → reset any running simulation
    if (sim.running || sim.paused || sim.elapsedBytes > 0) {
        resetSim(true);
        resultStatus.textContent = "Live calculation";
    } else {
        sim.totalBytes = bytes;
        sim.rateBps = bytesPerSecond;
        sim.totalSeconds = seconds;
        updateSimMeta();
        setSimControls();
    }

    // Preset active state
    syncPresetState();

    // Slider fill
    efficiencySlider.style.setProperty("--fill", efficiencySlider.value + "%");
}

// ============================================================
// Slider
// ============================================================

efficiencySlider.addEventListener("input", () => {

    const value = efficiencySlider.value + "%";

    efficiencyValue.textContent = value;

    if (value !== efficiencyValue.dataset.last) {
        bump(efficiencyValue);
        efficiencyValue.dataset.last = value;
    }

    efficiencySlider.style.setProperty("--fill", efficiencySlider.value + "%");

    calculate();
});

// ============================================================
// Debounced live calculation
// ============================================================

function debounce(fn, wait = 140) {
    let timer;
    return (...args) => {
        clearTimeout(timer);
        timer = setTimeout(() => fn(...args), wait);
    };
}

const debouncedCalculate = debounce(calculate);

[
    fileSizeInput,
    fileUnit,
    speedInput,
    speedUnit
].forEach(element => {

    element.addEventListener("input", debouncedCalculate);
    element.addEventListener("change", calculate);

});

// ============================================================
// Presets
// ============================================================

function syncPresetState() {

    presetButtons.forEach(button => {

        const active =
            button.dataset.speed === speedInput.value &&
            speedUnit.value === "Mbps";

        button.classList.toggle("active", active);
        button.setAttribute("aria-pressed", String(active));
    });
}

presetButtons.forEach(button => {

    button.addEventListener("click", () => {

        speedInput.value = button.dataset.speed;
        speedUnit.value = "Mbps";

        calculate();
    });
});

// ============================================================
// File picker (local only — never uploaded)
// ============================================================

function bestUnitForBytes(bytes) {

    if (bytes >= 1024 ** 4) return { unit: "TB", value: bytes / 1024 ** 4 };
    if (bytes >= 1024 ** 3) return { unit: "GB", value: bytes / 1024 ** 3 };
    if (bytes >= 1024 ** 2) return { unit: "MB", value: bytes / 1024 ** 2 };
    if (bytes >= 1024) return { unit: "KB", value: bytes / 1024 };
    return { unit: "Bytes", value: bytes };
}

chooseFileBtn.addEventListener("click", () => filePicker.click());

filePicker.addEventListener("change", () => {

    const file = filePicker.files[0];

    if (!file) return;

    const { unit, value } = bestUnitForBytes(file.size);

    fileSizeInput.value = value.toFixed(2);
    fileUnit.value = unit;

    fileNameEl.textContent = `🎬 ${file.name} · ${formatBytes(file.size)}`;
    fileNameEl.hidden = false;

    calculate();
});

// ============================================================
// Mouse-follow lighting (desktop only)
// ============================================================

const mouseLight = document.querySelector(".mouse-light");

if (window.matchMedia("(pointer: fine)").matches && mouseLight) {

    document.addEventListener("pointermove", (e) => {

        document.documentElement.style.setProperty("--mx", e.clientX + "px");
        document.documentElement.style.setProperty("--my", e.clientY + "px");
    }, { passive: true });
}

// ============================================================
// Ripple effect
// ============================================================

document.addEventListener("click", (e) => {

    if (prefersReducedMotion) return;

    const target = e.target.closest(".btn, .preset, .file-btn");

    if (!target) return;

    const rect = target.getBoundingClientRect();
    const size = Math.max(rect.width, rect.height);

    const ripple = document.createElement("span");
    ripple.className = "ripple";
    ripple.style.width = size + "px";
    ripple.style.height = size + "px";
    ripple.style.left = (e.clientX - rect.left - size / 2) + "px";
    ripple.style.top = (e.clientY - rect.top - size / 2) + "px";

    target.appendChild(ripple);

    setTimeout(() => ripple.remove(), 700);
});

// ============================================================
// Dynamic share link (state encoded in URL)
// ============================================================

const URL_PARAM_FILE_SIZE = "s";
const URL_PARAM_FILE_UNIT = "u";
const URL_PARAM_SPEED = "sp";
const URL_PARAM_SPEED_UNIT = "su";
const URL_PARAM_EFFICIENCY = "e";

function buildShareUrl() {

    const params = new URLSearchParams();

    params.set(URL_PARAM_FILE_SIZE, fileSizeInput.value);
    params.set(URL_PARAM_FILE_UNIT, fileUnit.value);
    params.set(URL_PARAM_SPEED, speedInput.value);
    params.set(URL_PARAM_SPEED_UNIT, speedUnit.value);
    params.set(URL_PARAM_EFFICIENCY, efficiencySlider.value);

    const url = new URL(window.location.href);
    url.search = params.toString();

    return url.toString();
}

function applyShareParams() {

    const params = new URLSearchParams(window.location.search);

    const size = parseFloat(params.get(URL_PARAM_FILE_SIZE));
    const unit = params.get(URL_PARAM_FILE_UNIT);
    const speed = parseFloat(params.get(URL_PARAM_SPEED));
    const speedUnitParam = params.get(URL_PARAM_SPEED_UNIT);
    const eff = parseInt(params.get(URL_PARAM_EFFICIENCY), 10);

    if (!isNaN(size) && size > 0) {
        fileSizeInput.value = size;
        if (unit && unit in FILE_UNITS) fileUnit.value = unit;
    }

    if (!isNaN(speed) && speed > 0) {
        speedInput.value = speed;
        if (speedUnitParam && speedUnitParam in SPEED_UNITS) speedUnit.value = speedUnitParam;
    }

    if (!isNaN(eff)) {
        const clamped = Math.min(100, Math.max(50, eff));
        efficiencySlider.value = clamped;
        efficiencyValue.textContent = clamped + "%";
        efficiencySlider.style.setProperty("--fill", clamped + "%");
    }
}

// Keep the URL in sync as the user edits (only while valid)
const syncShareUrl = debounce(() => {
    if (!state.valid) return;
    history.replaceState(null, "", buildShareUrl());
}, 400);

[
    fileSizeInput,
    fileUnit,
    speedInput,
    speedUnit,
    efficiencySlider
].forEach(element => {

    element.addEventListener("input", syncShareUrl);
    element.addEventListener("change", syncShareUrl);
});

// ============================================================
// Copy & share
// ============================================================

function buildSummaryText() {

    return [
        "Download Time Calculator",
        `Estimated time: ${result.textContent}`,
        `File: ${totalSize.textContent}`,
        `Speed: ${speedInput.value} ${speedUnit.value} at ${efficiencySlider.value}% efficiency`,
        `Finish: ${finishTime.textContent}`
    ].join("\n");
}

async function copyToClipboard(text) {

    if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        return;
    }

    const area = document.createElement("textarea");
    area.value = text;
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    document.execCommand("copy");
    area.remove();
}

copyBtn.addEventListener("click", async () => {

    if (!state.valid) {
        resultStatus.textContent = "Enter values first";
        return;
    }

    const original = copyBtn.textContent;

    try {
        await copyToClipboard(buildSummaryText());
        copyBtn.textContent = "✓ Copied";
        resultStatus.textContent = "Result copied to clipboard";
    } catch {
        resultStatus.textContent = "Copy failed";
    }

    setTimeout(() => {
        copyBtn.textContent = original;
        if (state.valid) resultStatus.textContent = "Live calculation";
    }, 2000);
});

shareBtn.addEventListener("click", async () => {

    if (!state.valid) {
        resultStatus.textContent = "Enter values first";
        return;
    }

    const shareUrl = buildShareUrl();
    history.replaceState(null, "", shareUrl);

    const shareData = {
        title: "Download Time Calculator",
        text: buildSummaryText(),
        url: shareUrl
    };

    if (navigator.share) {
        try {
            await navigator.share(shareData);
        } catch { /* user cancelled */ }
        return;
    }

    // Fallback: copy the shareable link
    try {
        await copyToClipboard(shareUrl);
        resultStatus.textContent = "Link copied — open it to auto-fill the data";
        setTimeout(() => {
            if (state.valid) resultStatus.textContent = "Live calculation";
        }, 2500);
    } catch {
        resultStatus.textContent = "Share unavailable";
    }
});

// ============================================================
// Service worker (PWA — skips file:// silently)
// ============================================================

if ("serviceWorker" in navigator && /^https?:$/.test(location.protocol)) {
    window.addEventListener("load", () => {
        navigator.serviceWorker.register("sw.js").catch(() => {});
    });
}

// ============================================================
// Init
// ============================================================

fileSizeInput.value = 5;
speedInput.value = 100;
efficiencySlider.value = 95;
efficiencySlider.style.setProperty("--fill", "95%");
efficiencyValue.textContent = "95%";

setRing(0);

// Restore state from a shared link, if present
applyShareParams();

calculate();
