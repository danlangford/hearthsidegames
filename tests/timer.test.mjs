import test from 'node:test';
import assert from 'node:assert/strict';
import {
    parseDuration, formatTime, createTimer, remainingTime, timerStatus,
    startTimer, pauseTimer, resetTimer, setDuration, chooseLayout, restoreTimers,
    todayDeadline, setTargetTime, isClockTimer, useDuration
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


test('staggered starts begin at the next whole second and tick together', () => {
    const first = createTimer(1, 'Pokémon', 6000);
    const second = createTimer(2, 'MTG', 9000);
    startTimer(first, 100);
    startTimer(second, 1600);

    const readout = now => [first, second].map(timer => formatTime(remainingTime(timer, now)));
    assert.equal(first.deadline, 7000);
    assert.equal(second.deadline, 11000);
    assert.equal(formatTime(remainingTime(first, 100)), '00:06');
    assert.deepEqual(readout(1999), ['00:06', '00:09']);
    assert.deepEqual(readout(2000), ['00:05', '00:09']);
    assert.deepEqual(readout(2999), ['00:05', '00:09']);
    assert.deepEqual(readout(3000), ['00:04', '00:08']);
    assert.deepEqual(readout(3999), ['00:04', '00:08']);
    assert.deepEqual(readout(4000), ['00:03', '00:07']);
});

test('pause retains the displayed seconds; resume and duration edits align to the next second', () => {
    const timer = createTimer(1, 'Round', 5000);
    startTimer(timer, 350);
    pauseTimer(timer, 2400);
    assert.equal(timer.remainingMs, 4000);
    assert.equal(formatTime(remainingTime(timer, 3000)), '00:04');
    startTimer(timer, 3600);
    assert.equal(timer.deadline, 8000);
    assert.equal(formatTime(remainingTime(timer, 3600)), '00:04');
    assert.equal(formatTime(remainingTime(timer, 4000)), '00:04');
    assert.equal(formatTime(remainingTime(timer, 5000)), '00:03');
    assert.equal(timerStatus(timer, 7999), 'running');
    assert.equal(timerStatus(timer, 8000), 'expired');
    assert.equal(remainingTime(timer, 8000), 0);
    resetTimer(timer);
    startTimer(timer, 8350);
    setDuration(timer, 3000, 9550);
    assert.equal(timer.deadline, 13000);
    assert.equal(remainingTime(timer, 9550), 3000);
    assert.equal(remainingTime(timer, 11000), 2000);
});


test('Until timers count down to today’s local clock time without rounding the target', () => {
    const now = new Date(2027, 0, 2, 10, 35, 0, 400).getTime();
    const registration = createTimer(1, 'Registration due');
    const round = createTimer(2, 'Round one starts');
    setTargetTime(registration, todayDeadline('10:45', now));
    setTargetTime(round, todayDeadline('11:00', now));
    assert.equal(formatTime(remainingTime(registration, now)), '10:00');
    assert.equal(formatTime(remainingTime(round, now)), '25:00');
    assert.equal(timerStatus(registration, now), 'running');
    const deadline = registration.targetTime;
    assert.equal(formatTime(remainingTime(registration, deadline - 1)), '00:01');
    assert.equal(timerStatus(registration, deadline), 'expired');
    assert.equal(remainingTime(registration, deadline + 86400000), 0);
    assert.equal(formatTime(remainingTime(round, deadline)), '15:00');
    for (const str of ['25:00', '10:60', '10:00 AM', '1:00', '']) assert.equal(todayDeadline(str, now), null);
    assert.ok(todayDeadline('08:00', now) < now);
});

test('Until mode survives reload and does not change duration settings', () => {
    const now = new Date(2027, 0, 2, 10, 35, 0).getTime();
    const timer = createTimer(1, 'Round', 50 * 60000);
    const old = createTimer(2, 'Other', 60000);
    startTimer(old, now);
    setTargetTime(timer, todayDeadline('11:00', now));
    pauseTimer(timer, now + 1000);
    resetTimer(timer);
    startTimer(timer, now + 3000);
    setDuration(timer, 60000, now + 4000);
    const [restored, other] = restoreTimers(JSON.stringify([timer, old]));
    assert.equal(isClockTimer(restored), true);
    assert.equal(isClockTimer(other), false);
    assert.equal(remainingTime(restored, now + 10000), 1490000);
    assert.equal(remainingTime(other, now + 10000), 50000);
    useDuration(restored);
    assert.equal(isClockTimer(restored), false);
    assert.equal(timerStatus(restored, now), 'ready');
    assert.equal(remainingTime(restored, now), 3000000);
    assert.equal(restoreTimers(JSON.stringify([{ ...timer, targetTime: '11:00' }])), null);
});
