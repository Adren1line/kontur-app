// Catalogue of the collector constructor by categories (W12): the groups of MP_CATS in the order of the list, no manufacturer as a category, every kind of the
// constructor in a category, the manufacturer is a mark (mfr) and a filter, the article is not in the label (it is in the title and in the field art, the search
// looks for it), a label of a category is not repeated, the parametric parts stay (no model needed).
setTimeout(() => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const cat = mpCatalog();
    const names = cat.map(g => g.cat);
    ok(names.every(n => MP_CATS.includes(n)), 'only the categories of the list: ' + names);
    ok(names.join('|') === MP_CATS.filter(n => names.includes(n)).join('|'), 'the order of the list: ' + names);
    ok(MP_CATS.length === 13 && MP_CATS.includes('Расширительные баки и гидроаккумуляторы') && MP_CATS[0] === 'Коллекторы и гребёнки' && MP_CATS.includes('Защита от протечек') && MP_CATS.includes('Счётчики') && MP_CATS.includes('Слив'), 'the thirteen categories of the owner (mo1: + the expansion vessels)');
    ok(!names.includes('TECE'), 'the manufacturer is not a category');
    const all = cat.flatMap(g => g.items);
    ok(all.every(i => i.cat && cat.find(g => g.cat === i.cat).items.includes(i)), 'every item knows its category');
    // the kinds of the constructor are all there
    for (const k of ['bar', 'evalve', 'filter', 'meter', 'gauge', 'pump', 'oend', 'pipe'])
      ok(all.some(i => i.kind === k), 'kind in the catalogue: ' + k);
    ok(mpCatOf('evalve') === 'Защита от протечек' && mpCatOf('meter') === 'Счётчики' && mpCatOf('cart') === 'Фильтры и водоподготовка' && mpCatOf('reducer') === 'Редукторы, манометры, термометры' && mpCatOf('pump') === 'Насосы и смесительные узлы' && mpCatOf('pipe') === 'Трубы' && mpCatOf('drain') === 'Слив' && mpCatOf('tee') === 'Фитинги и переходы', 'categories of the kinds');
    ok(mpCatOf('tball') === 'Краны и вентили' && mpCatOf('tcomb') === 'Коллекторы и гребёнки' && mpCatOf('cab') === 'Шкафы и рамы', 'categories of the models');
    // the manufacturer: a mark and a filter
    const mfrs = new Set(all.map(i => i.mfr));
    ok(mfrs.has('Универсальные') && all.filter(i => i.mfr === 'Универсальные').length > 20, 'parametric parts: ' + [...mfrs]);
    const tece = all.filter(i => i.mfr === 'TECE');
    // the article is not in the name: neither a number of 5+ digits nor «арт.» in the label; the full name with the article is in the title
    ok(all.every(i => !/\d{5,}/.test(i.label) && !/арт\./i.test(i.label) && !/TECE/.test(i.label)), 'no article and no manufacturer in the label');
    ok(tece.every(i => i.art && i.title.includes('арт. ' + i.art)), 'the article is in the title and in art');
    ok(all.filter(i => i.mfr === 'Универсальные').every(i => i.art === ''), 'a parametric part has no article');
    // every label is told apart inside its category (the same names with different sizes carry the size)
    for (const g of cat) {
      const seen = new Map();
      for (const i of g.items) seen.set(i.label, (seen.get(i.label) || []).concat(i));
      for (const [l, v] of seen) {
        const arts = new Set(v.map(i => JSON.stringify(i.prm)));
        ok(v.length === arts.size, 'the label «' + l + '» is the same for different models (' + v.length + ')');
      }
    }
    // the groups of the connection (TECE) are in the taps, the cabinets in the cabinets
    ok(all.filter(i => i.kind === 'cab').every(i => i.cat === 'Шкафы и рамы') && all.filter(i => i.kind === 'grp').every(i => i.cat === 'Краны и вентили'), 'models by categories');
    // the series: the sizes are one card, at most eighteen cards in a category (the archive of the owner added many kinds of valves and fittings), the article is not in the position names
    const cards = mpCatalogCards();
    ok(cards.every(g => g.cards.length <= 18), 'cards: ' + cards.map(g => g.cards.length));
    const ek = cards[0].cards.find(c => c.label === 'Коллектор TECE (EK)');
    ok(ek && ek.variants.length === 11 && ek.variants[4].label === '6 вых.' && ek.variants[4].art === '712544', 'the series of the collectors');
    ok(cards.flatMap(g => g.cards).reduce((a, c) => a + c.variants.length, 0) === all.length, 'every item is in a card');
    ok(mpNoArt('Концовка разборная 16×3/4″ EK, арт. TECE 713516') === 'Концовка разборная 16×3/4″ EK' && mpNoArt('Кран шаровой 1″') === 'Кран шаровой 1″', 'no article in the name of a position');
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', err.message.replace(/\n/g, ' ; '), (err.stack || '').split('\n')[1]);
  }
}, 0);
