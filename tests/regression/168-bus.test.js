setTimeout(() => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    ok(typeof bus === 'object', 'bus missing');
    const log = [];
    const a = d => log.push('a' + d),
      b = d => log.push('b' + d);
    const offA = bus.on('t', a);
    bus.on('t', b);
    bus.emit('t', 1);
    ok(log.join() === 'a1,b1', 'order ' + log);
    ok(typeof offA === 'function', 'on returns unsubscribe');
    offA();
    bus.emit('t', 2);
    ok(log.join() === 'a1,b1,b2', 'unsubscribe ' + log);
    bus.off('t', b);
    bus.off('t', b);
    bus.off('none', b);
    bus.emit('t', 3);
    bus.emit('nobody', 1);
    ok(log.length === 3, 'off ' + log);
    // a throwing listener is logged and does not stop the others
    const errs = [];
    const ce = console.error;
    console.error = (...x) => errs.push(x);
    const got = [];
    bus.on('x', () => {
      throw new Error('boom');
    });
    bus.on('x', d => got.push(d));
    bus.emit('x', 7);
    console.error = ce;
    ok(errs.length === 1 && got.join() === '7', 'throwing listener ' + errs.length + got);
    // once fires a single time, can be cancelled, and sync subscribe inside a listener does not run in the same emit
    let n = 0;
    bus.once('o', () => n++);
    bus.emit('o');
    bus.emit('o');
    ok(n === 1, 'once ' + n);
    const off = bus.once('o2', () => n++);
    off();
    bus.emit('o2');
    ok(n === 1, 'once cancel');
    let late = 0;
    bus.on('s', () => bus.on('s', () => late++));
    bus.emit('s');
    ok(late === 0, 'subscribe during emit');
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
}, 150);
