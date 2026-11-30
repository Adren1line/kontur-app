setTimeout(() => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const saved = {
      vent: S.vent,
      elec: S.elec,
      wtypes: S.wtypes,
      curWt: S.curWt,
      ceil: S.ceil,
      profiles: S.profiles,
      x: S.x
    };
    try {
      // hvac: S.vent
      const v = { systems: [{ id: 'П1' }], cur: 'П1', off: { a: true } };
      ventSet(v);
      ok(S.vent === v, 'ventSet: the same object');
      ventCurSet('В1');
      ok(S.vent.cur === 'В1' && S.vent === v, 'ventCurSet: in place');
      ok(ventSystemsPush({ id: 'П2' }) === 2 && v.systems.length === 2, 'ventSystemsPush: in place, returns length');
      const gone = ventSystemsSplice(0, 1);
      ok(
        gone.length === 1 && gone[0].id === 'П1' && v.systems.length === 1 && v.systems[0].id === 'П2',
        'ventSystemsSplice'
      );
      const off = { b: 1 };
      ventOffSet(off);
      ok(v.off === off, 'ventOffSet: the same object');
      ventOffPut('k', true);
      ok(off.k === true && v.off === off, 'ventOffPut: in place');
      ok(ventOffDel('k') === true && !('k' in off) && v.off === off, 'ventOffDel: in place, returns boolean');
      ventFlexMaxSet(1234);
      ventVmaxSet(2.5);
      ok(v.flexMax === 1234 && v.vmax === 2.5, 'ventFlexMaxSet, ventVmaxSet');

      // electrical: S.elec
      const el = { groups: [{ n: 1 }], cur: 1 };
      elecSet(el);
      ok(S.elec === el, 'elecSet: the same object');
      const gr = [{ n: 2 }, { n: 3 }];
      elecGroupsSet(gr);
      ok(el.groups === gr && S.elec === el, 'elecGroupsSet: the same array, S.elec stays');
      elecCurSet(3);
      elecReserveSet(15);
      elecJointsSet('box');
      elecColorBySet('group');
      elecDefMethodSet('wall');
      elecCoverSet(30);
      elecSockMethodSet('floor');
      ok(
        el.cur === 3 &&
          el.reserve === 15 &&
          el.joints === 'box' &&
          el.colorBy === 'group' &&
          el.defMethod === 'wall' &&
          el.cover === 30 &&
          el.sockMethod === 'floor',
        'elec setters write their own fields'
      );

      // building: S.wtypes, S.curWt, S.ceil, S.x.screed
      const wt = [{ id: 'a' }];
      wtypesSet(wt);
      ok(S.wtypes === wt, 'wtypesSet: the same array');
      ok(wtypesPush({ id: 'b' }) === 2 && wt.length === 2 && S.wtypes === wt, 'wtypesPush: in place, returns length');
      curWtSet('b');
      ceilSet(2800);
      ok(S.curWt === 'b' && S.ceil === 2800, 'curWtSet, ceilSet');
      S.x = {};
      screedSet(70);
      ok(S.x.screed === 70, 'screedSet');

      // finishes: S.profiles
      const pr = [{ id: 'p1' }];
      profilesSet(pr);
      ok(S.profiles === pr, 'profilesSet: the same array');
      ok(profilesPush({ id: 'p2' }) === 2 && pr.length === 2, 'profilesPush: in place, returns length');

      // views: S.x.ascale
      ascaleSet(100);
      ok(S.x.ascale === 100 && S.x.screed === 70, 'ascaleSet writes only its own key');

      // sample() still goes through the API and fills all of them
      sample('flat');
      ok(
        S.wtypes.length > 0 &&
          S.curWt === 'wt_gb' &&
          S.ceil === 2700 &&
          S.elec.groups &&
          S.vent.systems &&
          S.profiles.length > 0,
        'sample() via the owner APIs'
      );

      // each module belongs to its owner block and is in modules.json
      const fs = require('fs'),
        path = require('path');
      const root = path.resolve(__dirname, '..', '..');
      const mods = JSON.parse(fs.readFileSync(path.join(root, 'src', 'modules.json'), 'utf8'));
      for (const [b, f] of [
        ['hvac', 'vent-api'],
        ['electrical', 'elec-api'],
        ['building', 'doc-api'],
        ['finishes', 'profiles-api'],
        ['views', 'views-api']
      ]) {
        const m = JSON.parse(fs.readFileSync(path.join(root, 'src', 'blocks', b, 'block.json'), 'utf8'));
        ok(m.files.includes(`src/blocks/${b}/${f}.js`), `${f} is a file of the ${b} block`);
        ok(mods.includes(`blocks/${b}/${f}`), `${f} in modules.json`);
      }
    } finally {
      Object.assign(S, saved);
    }
    console.log('ALL OK');
  } catch (e) {
    console.error('TEST ERR', e);
  }
}, 300);
