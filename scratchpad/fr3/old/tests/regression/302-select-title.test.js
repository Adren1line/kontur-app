// A select of a properties form carries the full text of its value as a hint (the width may cut it)
setTimeout(() => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const h = xRows({ k: 'b' }, [['Тип', 'k', 's', [['a', 'Щит квартирный многомодульный'], ['b', 'Щит этажный распределительный']]]]);
    ok(/<select[^>]*title="Щит этажный распределительный"/.test(h), h);
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
}, 150);
