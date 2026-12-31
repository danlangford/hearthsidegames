import {
    DEFAULT_DURATION_MS, parseDuration, formatTime, createTimer, remainingTime,
    timerStatus, startTimer, pauseTimer, resetTimer, setDuration, chooseLayout, restoreTimers
} from './timer-core.js';

const STORAGE_KEY = 'hearthside.roundTimers.v1';
const board = document.getElementById('board');
const grid = document.getElementById('grid');
const empty = document.getElementById('empty');
const template = document.getElementById('timer-template');
const hint = document.getElementById('hint');
const fullscreen = document.getElementById('fullscreen');
const helpText = hint.textContent;
const cards = new Map();

let timers = null;
try {
    timers = restoreTimers(sessionStorage.getItem(STORAGE_KEY));
} catch {
    // Timers still work when storage is unavailable.
}
if (timers === null) {
    timers = [createTimer(1, 'Timer 1')];
}
let nextId = Math.max(0, ...timers.map(timer => timer.id)) + 1;

function save() {
    try {
        sessionStorage.setItem(STORAGE_KEY, JSON.stringify(timers));
    } catch {
        // The running display does not depend on storage.
    }
}

function fitLabel(input) {
    input.style.setProperty('--label-length', Math.max(3, input.value.length));
}

function fitClock(input) {
    input.style.setProperty('--clock-length', Math.max(5, input.value.length));
}

function inlineEdit(input, commit, fit) {
    let original = '';
    input.addEventListener('focus', () => {
        original = input.value;
        input.select();
    });
    input.addEventListener('input', () => fit(input));
    input.addEventListener('blur', () => {
        if (input.value !== original) commit(input.value);
        fit(input);
    });
    input.addEventListener('keydown', event => {
        if (event.key === 'Enter') {
            event.preventDefault();
            input.blur();
        } else if (event.key === 'Escape') {
            event.preventDefault();
            input.value = original;
            input.blur();
        }
    });
}

function updateCard(timer, now = Date.now()) {
    const view = cards.get(timer.id);
    if (!view) return;
    const remainingMs = remainingTime(timer, now);
    const status = timerStatus(timer, now);
    // Finish a running timer exactly once, even after sleeping or reloading.
    if (status === 'expired' && timer.deadline !== null) {
        pauseTimer(timer, now);
        save();
    }
    if (document.activeElement !== view.time) {
        const value = formatTime(remainingMs);
        if (view.time.value !== value) {
            view.time.value = value;
            fitClock(view.time);
        }
    }
    if (document.activeElement !== view.name && view.name.value !== timer.name) {
        view.name.value = timer.name;
        fitLabel(view.name);
    }
    if (view.card.dataset.status !== status) {
        view.card.dataset.status = status;
        view.status.textContent = { ready: 'Ready', running: 'Running', paused: 'Paused', expired: 'Time’s up' }[status];
        view.toggle.textContent = status === 'running' ? 'Pause' : status === 'paused' ? 'Resume' : 'Start';
        view.toggle.disabled = status === 'expired';
    }
    view.name.setAttribute('aria-label', 'Name of ' + timer.name);
    view.time.setAttribute('aria-label', 'Set round duration for ' + timer.name);
    view.toggle.setAttribute('aria-label', view.toggle.textContent + ' ' + timer.name);
    view.reset.setAttribute('aria-label', 'Reset ' + timer.name + ' to ' + formatTime(timer.durationMs));
    view.remove.setAttribute('aria-label', 'Remove ' + timer.name);
    view.card.setAttribute('aria-label', timer.name + ' timer');
}

function addCard(timer) {
    const card = template.content.firstElementChild.cloneNode(true);
    const view = {
        card,
        name: card.querySelector('.timer-name'),
        time: card.querySelector('.timer-value'),
        status: card.querySelector('.timer-status'),
        toggle: card.querySelector('.start-pause'),
        reset: card.querySelector('.reset'),
        remove: card.querySelector('.remove')
    };
    cards.set(timer.id, view);
    grid.append(card);

    inlineEdit(view.name, value => {
        timer.name = value.trim() || 'Timer ' + timer.id;
        hint.textContent = helpText;
        save();
        updateCard(timer);
    }, fitLabel);
    inlineEdit(view.time, value => {
        const duration = parseDuration(value);
        if (duration === null) {
            hint.textContent = 'Enter a positive duration such as 50, 45:00 or 1:15:00.';
        } else {
            setDuration(timer, duration);
            hint.textContent = helpText;
            save();
        }
        updateCard(timer);
    }, fitClock);

    view.toggle.addEventListener('click', () => {
        const now = Date.now();
        if (timerStatus(timer, now) === 'running') pauseTimer(timer, now);
        else startTimer(timer, now);
        save();
        updateCard(timer, now);
    });
    view.reset.addEventListener('click', () => {
        resetTimer(timer);
        save();
        updateCard(timer);
    });
    view.remove.addEventListener('click', () => {
        if (timerStatus(timer) === 'running' && !window.confirm('Remove the running ' + timer.name + ' timer?')) return;
        timers = timers.filter(item => item.id !== timer.id);
        cards.delete(timer.id);
        card.remove();
        save();
        layout();
    });
    updateCard(timer);
}

function layout() {
    const count = timers.length;
    grid.hidden = count === 0;
    empty.hidden = count !== 0;
    if (count === 0) return;

    const boardStyle = getComputedStyle(board);
    const gap = parseFloat(boardStyle.paddingLeft) || 12;
    const width = board.clientWidth - 2 * gap;
    const height = board.clientHeight - 2 * gap;
    const { columns, rows } = chooseLayout(count, width, height, gap);
    const lastCount = count % columns || columns;
    // Equal-width cards in every row, with the last row sharing any extra space.
    grid.style.setProperty('--columns', columns * lastCount);
    grid.style.setProperty('--rows', rows);
    grid.style.setProperty('--grid-min-height', (rows * 160 + (rows - 1) * gap) + 'px');
    timers.forEach((timer, index) => {
        cards.get(timer.id).card.style.gridColumn = 'span ' + (index >= count - lastCount ? columns : lastCount);
    });
}

function addTimer() {
    const timer = createTimer(nextId, 'Timer ' + nextId, DEFAULT_DURATION_MS);
    nextId += 1;
    timers.push(timer);
    addCard(timer);
    save();
    layout();
    cards.get(timer.id).name.focus();
}

document.getElementById('add-timer').addEventListener('click', addTimer);
document.getElementById('empty-add').addEventListener('click', addTimer);

fullscreen.hidden = !document.fullscreenEnabled;
fullscreen.addEventListener('click', async () => {
    try {
        if (document.fullscreenElement) await document.exitFullscreen();
        else await document.documentElement.requestFullscreen();
    } catch {
        hint.textContent = 'Full screen is unavailable in this browser.';
    }
});
document.addEventListener('fullscreenchange', () => {
    fullscreen.textContent = document.fullscreenElement ? 'Exit full screen' : 'Full screen';
    layout();
});

for (const timer of timers) addCard(timer);
layout();
new ResizeObserver(layout).observe(board);
window.addEventListener('resize', layout);

function tick() {
    const now = Date.now();
    for (const timer of timers) updateCard(timer, now);
}
let tickTimeout;
function scheduleTick() {
    clearTimeout(tickTimeout);
    tick();
    // One display update for every timer on each whole-second boundary.
    // Recalculate from the clock after delays instead of accumulating drift.
    tickTimeout = setTimeout(scheduleTick, 1000 - Date.now() % 1000);
}
scheduleTick();
document.addEventListener('visibilitychange', scheduleTick);
