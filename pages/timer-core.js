// Keep elapsed-time arithmetic independent from the display and browser events.
// Store the wall-clock deadline, not a counter of setInterval callbacks.
export const DEFAULT_DURATION_MS = 50 * 60 * 1000;
export const MAX_DURATION_MS = (99 * 3600 + 59 * 60 + 59) * 1000;

export function parseDuration(text) {
    const parts = text.trim().split(':');
    if (parts.length > 3 || parts.some(part => !/^\d+$/.test(part))) {
        return null;
    }
    const values = parts.map(Number);
    let seconds;
    if (values.length === 1) {
        seconds = values[0] * 60;
    } else if (values.length === 2) {
        if (values[1] >= 60) return null;
        seconds = values[0] * 60 + values[1];
    } else {
        if (values[1] >= 60 || values[2] >= 60) return null;
        seconds = values[0] * 3600 + values[1] * 60 + values[2];
    }
    const milliseconds = seconds * 1000;
    return Number.isSafeInteger(milliseconds) && milliseconds > 0 && milliseconds <= MAX_DURATION_MS
        ? milliseconds : null;
}

export function formatTime(milliseconds) {
    const seconds = Math.ceil(Math.max(0, milliseconds) / 1000);
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor(seconds / 60) % 60;
    const remainder = seconds % 60;
    const pad = number => String(number).padStart(2, '0');
    return hours > 0 ? `${hours}:${pad(minutes)}:${pad(remainder)}` : `${pad(minutes)}:${pad(remainder)}`;
}

export function createTimer(id, name, durationMs = DEFAULT_DURATION_MS) {
    return { id, name, durationMs, remainingMs: durationMs, deadline: null };
}

export function remainingTime(timer, now = Date.now()) {
    return Math.max(0, timer.deadline === null ? timer.remainingMs : timer.deadline - now);
}

export function timerStatus(timer, now = Date.now()) {
    if (remainingTime(timer, now) === 0) return 'expired';
    if (timer.deadline !== null) return 'running';
    return timer.remainingMs === timer.durationMs ? 'ready' : 'paused';
}

// Sample the presentation clock at a shared wall-clock second. The real
// deadlines and pause/resume arithmetic keep their original precision.
// Cap at the starting remaining time so a mid-second start never displays
// an extra second. A clock reaches zero on the first tick after its deadline.
export function displayState(timer, now = Date.now()) {
    const displayNow = Math.floor(now / 1000) * 1000;
    return {
        remainingMs: Math.min(timer.remainingMs, remainingTime(timer, displayNow)),
        status: timerStatus(timer, displayNow)
    };
}

export function startTimer(timer, now = Date.now()) {
    const remaining = remainingTime(timer, now);
    if (timer.deadline === null && remaining > 0) {
        timer.deadline = now + remaining;
    }
}

export function pauseTimer(timer, now = Date.now()) {
    timer.remainingMs = remainingTime(timer, now);
    timer.deadline = null;
}

export function resetTimer(timer) {
    timer.remainingMs = timer.durationMs;
    timer.deadline = null;
}

export function setDuration(timer, durationMs, now = Date.now()) {
    const running = timerStatus(timer, now) === 'running';
    timer.durationMs = durationMs;
    timer.remainingMs = durationMs;
    timer.deadline = running ? now + durationMs : null;
}

// Select the grid with the largest usable readout, accounting for the
// side-by-side label layout on very wide projector tiles.
export function chooseLayout(count, width, height, gap = 12, minHeight = 160) {
    if (count === 0) return { columns: 1, rows: 1 };
    let best = { columns: 1, rows: count, score: -Infinity };
    for (let columns = 1; columns <= count; columns++) {
        const rows = Math.ceil(count / columns);
        const cardWidth = (width - gap * (columns - 1)) / columns;
        const cardHeight = (height - gap * (rows - 1)) / rows;
        if (cardWidth < 145 || cardHeight < minHeight) continue;
        const faceWidth = cardWidth - 20;
        const faceHeight = cardHeight - 64;
        const wide = faceWidth / faceHeight >= 3;
        const font = wide
            ? Math.min(faceWidth * 0.19, faceHeight * 0.82)
            : Math.min(faceWidth * 0.28, faceHeight * 0.57);
        const score = font + (count / (rows * columns)) * 0.1;
        if (score > best.score) best = { columns, rows, score };
    }
    return { columns: best.columns, rows: best.rows };
}

export function restoreTimers(value) {
    try {
        const parsed = JSON.parse(value);
        if (!Array.isArray(parsed)) return null;
        const ids = new Set();
        if (!parsed.every(timer => {
            if (!timer || !Number.isSafeInteger(timer.id) || ids.has(timer.id)) return false;
            ids.add(timer.id);
            return typeof timer.name === 'string' && timer.name.trim() && timer.name.length <= 40
                && Number.isSafeInteger(timer.durationMs) && timer.durationMs > 0 && timer.durationMs <= MAX_DURATION_MS
                && Number.isFinite(timer.remainingMs) && timer.remainingMs >= 0 && timer.remainingMs <= timer.durationMs
                && (timer.deadline === null || Number.isFinite(timer.deadline));
        })) return null;
        return parsed;
    } catch {
        return null;
    }
}
