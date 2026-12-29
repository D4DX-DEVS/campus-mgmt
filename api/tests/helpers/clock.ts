// Fees and attendance depend on today's date, so tests always run on the same day
jest.useFakeTimers({
  now: new Date('2026-12-29T10:00:00Z'),
  doNotFake: ['hrtime', 'nextTick', 'performance', 'queueMicrotask', 'setImmediate', 'clearImmediate',
    'setInterval', 'clearInterval', 'setTimeout', 'clearTimeout']
});
