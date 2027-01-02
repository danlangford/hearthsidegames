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

// A clock-time timer is independent of the duration timer's pause/reset state.
// Resolve the selected time to today's local calendar date once, so refreshes
// and midnight never silently move an expired deadline to another day.
export function todayDeadline(text, now = Date.now()) {
    const match = /^(\d{2}):(\d{2})$/.exec(text);
    if (!match) return null;
    const [, hour, minute] = match.map(Number);
    if (hour > 23 || minute > 59) return null;
    const date = new Date(now);
    date.setHours(hour, minute, 0, 0);
    // Reject a non-existent local time during a daylight-saving transition.
    return date.getHours() === hour && date.getMinutes() === minute ? date.getTime() : null;
}

export function setTargetTime(timer, targetTime) {
    timer.targetTime = targetTime;
    timer.deadline = null;
    timer.remainingMs = timer.durationMs;
}

export function isClockTimer(timer) {
    return Number.isSafeInteger(timer.targetTime);
}

export function useDuration(timer) {
    delete timer.targetTime;
    resetTimer(timer);
}

export function remainingTime(timer, now = Date.now()) {
    if (isClockTimer(timer)) return Math.max(0, Math.ceil((timer.targetTime - now) / 1000) * 1000);
    if (timer.deadline === null) return timer.remainingMs;
    // A countdown begins at the next whole second, without showing an extra second before then.
    return Math.min(timer.remainingMs, Math.max(0, Math.ceil((timer.deadline - now) / 1000) * 1000));
}

export function timerStatus(timer, now = Date.now()) {
    if (remainingTime(timer, now) === 0) return 'expired';
    if (isClockTimer(timer) || timer.deadline !== null) return 'running';
    return timer.remainingMs === timer.durationMs ? 'ready' : 'paused';
}

// Align new deadlines to the wall clock's next second, including after a pause.
function nextSecond(now) {
    return Math.ceil(now / 1000) * 1000;
}

export function startTimer(timer, now = Date.now()) {
    if (isClockTimer(timer)) return;
    const remaining = remainingTime(timer, now);
    if (timer.deadline === null && remaining > 0) {
        timer.deadline = nextSecond(now) + remaining;
    }
}

export function pauseTimer(timer, now = Date.now()) {
    if (isClockTimer(timer)) return;
    timer.remainingMs = remainingTime(timer, now);
    timer.deadline = null;
}

export function resetTimer(timer) {
    if (isClockTimer(timer)) return;
    timer.remainingMs = timer.durationMs;
    timer.deadline = null;
}

export function setDuration(timer, durationMs, now = Date.now()) {
    if (isClockTimer(timer)) return;
    const running = timerStatus(timer, now) === 'running';
    timer.durationMs = durationMs;
    timer.remainingMs = durationMs;
    timer.deadline = running ? nextSecond(now) + durationMs : null;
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
                && (timer.deadline === null || Number.isFinite(timer.deadline))
                && (timer.targetTime === undefined || (Number.isSafeInteger(timer.targetTime)
                    && Math.abs(timer.targetTime) <= 8640000000000000 && timer.deadline === null));
        })) return null;
        return parsed;
    } catch {
        return null;
    }
}
