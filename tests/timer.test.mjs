import test from 'node:test';
import assert from 'node:assert/strict';
import {
    parseDuration, formatTime, createTimer, remainingTime, timerStatus, displayState,
    startTimer, pauseTimer, resetTimer, setDuration, chooseLayout, restoreTimers
} from '../pages/timer-core.js';

test('enter minutes, minutes:seconds, or hours:minutes:seconds', () => {
    assert.equal(parseDuration('50'), 3000000);
    assert.equal(parseDuration('45:30'), 2730000);
    assert.equal(parseDuration('1:15:00'), 4500000);
    assert.equal(parseDuration('00:05'), 5000);
    for (const invalid of ['', '0', '-1', '1.5', '1:60', '1:60:00', '0:00', '1::2', '99999', 'abc']) {
        assert.equal(parseDuration(invalid), null, invalid);
    }
    assert.equal(formatTime(3000000), '50:00');
    assert.equal(formatTime(4500000), '1:15:00');
    assert.equal(formatTime(1), '00:01');
    assert.equal(formatTime(-1), '00:00');
});

test('timers use independent deadlines and pause, resume, reset and expire', () => {
    const first = createTimer(1, 'MTG', 60000);
    const second = createTimer(2, 'Lorcana', 90000);
    assert.equal(timerStatus(first, 0), 'ready');
    startTimer(first, 1000);
    startTimer(second, 2000);
    assert.equal(remainingTime(first, 11000), 50000);
    pauseTimer(first, 11000);
    assert.equal(timerStatus(first, 20000), 'paused');
    assert.equal(remainingTime(first, 20000), 50000);
    assert.equal(remainingTime(second, 20000), 72000);
    startTimer(first, 20000);
    assert.equal(remainingTime(first, 25000), 45000);
    assert.equal(timerStatus(first, 71000), 'expired');
    assert.equal(remainingTime(first, 71000), 0);
    resetTimer(first);
    assert.equal(remainingTime(first, 71000), 60000);
    assert.equal(timerStatus(first, 71000), 'ready');
});

test('editing duration changes future resets and preserves running versus paused state', () => {
    const timer = createTimer(1, 'Game', 60000);
    startTimer(timer, 1000);
    setDuration(timer, 90000, 10000);
    assert.equal(timerStatus(timer, 11000), 'running');
    assert.equal(remainingTime(timer, 11000), 89000);
    pauseTimer(timer, 12000);
    setDuration(timer, 20000, 13000);
    assert.equal(timerStatus(timer, 14000), 'ready');
    assert.equal(remainingTime(timer, 14000), 20000);
    startTimer(timer, 15000);
    resetTimer(timer);
    assert.equal(remainingTime(timer, 16000), 20000);
});

test('reload preserves deadline, empty board and separate timers', () => {
    const timer = createTimer(1, 'Pokémon', 60000);
    startTimer(timer, 1000);
    const [restored] = restoreTimers(JSON.stringify([timer]));
    assert.equal(remainingTime(restored, 20000), 41000);
    assert.deepEqual(restoreTimers('[]'), []);
    assert.equal(restoreTimers(null), null);
    assert.equal(restoreTimers('bad json'), null);
    assert.equal(restoreTimers(JSON.stringify([timer, timer])), null);
});

test('layout uses the whole screen and grows a vertical scroll area only when necessary', () => {
    assert.deepEqual(chooseLayout(1, 1900, 960), { columns: 1, rows: 1 });
    for (const count of [2, 3, 4, 6, 8]) {
        for (const [w, h] of [[1900, 960], [3150, 700], [360, 700]]) {
            const result = chooseLayout(count, w, h);
            assert.ok(result.columns <= count && result.rows * result.columns >= count);
            assert.ok(result.rows === Math.ceil(count / result.columns));
        }
    }
    assert.equal(chooseLayout(3, 320, 650).columns, 1);
});


test('offset starts share visible second boundaries without modifying their deadlines', () => {
    const first = createTimer(1, 'Pokémon', 6000);
    const second = createTimer(2, 'MTG', 9000);
    startTimer(first, 100);
    startTimer(second, 600);

    const readout = now => [first, second].map(timer => formatTime(displayState(timer, now).remainingMs));
    // Different sub-second starts must not add a displayed second.
    assert.equal(formatTime(displayState(first, 100).remainingMs), '00:06');
    assert.equal(formatTime(displayState(second, 600).remainingMs), '00:09');
    assert.deepEqual(readout(1999), ['00:06', '00:09']);
    assert.deepEqual(readout(2000), ['00:05', '00:08']);
    assert.deepEqual(readout(2500), ['00:05', '00:08']);
    assert.deepEqual(readout(2999), ['00:05', '00:08']);
    assert.deepEqual(readout(3000), ['00:04', '00:07']);
    assert.equal(first.deadline, 6100);
    assert.equal(second.deadline, 9600);
    assert.equal(remainingTime(first, 2750), 3350);
    assert.equal(remainingTime(second, 2750), 6850);
});

test('a synchronized readout never expires early, and resumes from the exact paused time', () => {
    const timer = createTimer(1, 'Round', 5000);
    startTimer(timer, 350);
    pauseTimer(timer, 2400);
    assert.equal(timer.remainingMs, 2950);
    assert.equal(formatTime(displayState(timer, 3000).remainingMs), '00:03');
    startTimer(timer, 3600);
    assert.equal(timer.deadline, 6550);
    assert.equal(formatTime(displayState(timer, 3600).remainingMs), '00:03');
    assert.equal(timerStatus(timer, 6550), 'expired');
    assert.equal(displayState(timer, 6999).status, 'running');
    assert.equal(formatTime(displayState(timer, 6999).remainingMs), '00:01');
    assert.deepEqual(displayState(timer, 7000), { remainingMs: 0, status: 'expired' });
    resetTimer(timer);
    assert.equal(formatTime(displayState(timer, 7450).remainingMs), '00:05');
});
