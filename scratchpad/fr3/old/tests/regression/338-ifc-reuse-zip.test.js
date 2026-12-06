// IFC export: repeated products share one representation map (IFCMAPPEDITEM) and the .ifczip archive is a valid zip
setTimeout(async () => {
  try {
    sample('house');
    documentState.docVer++;
    const { text, stats } = writeIFC();
    if (!(stats.reused > 0)) throw new Error('no reused representations');
    if (!/IFCMAPPEDITEM\(/.test(text) || !/IFCREPRESENTATIONMAP\(/.test(text)) throw new Error('no mapped items');
    // dangling references must not appear
    const ids = new Set();
    for (const l of text.split('\n')) {
      const m = /^#(\d+)=/.exec(l);
      if (m) ids.add(+m[1]);
    }
    for (const l of text.split('\n')) {
      if (l[0] !== '#') continue;
      const body = l.replace(/'(?:[^']|'')*'/g, "''");
      for (const r of body.matchAll(/#(\d+)/g)) if (r.index > 0 && !ids.has(+r[1])) throw new Error('dangling #' + r[1]);
    }
    const zip = await zipIFC('t.ifc', text);
    const dv = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
    if (dv.getUint32(0, true) !== 0x04034b50) throw new Error('local header');
    if (dv.getUint32(zip.length - 22, true) !== 0x06054b50) throw new Error('EOCD');
    const method = dv.getUint16(8, true),
      crc = dv.getUint32(14, true),
      csz = dv.getUint32(18, true),
      usz = dv.getUint32(22, true),
      nl = dv.getUint16(26, true);
    const raw = new TextEncoder().encode(text);
    if (usz !== raw.length) throw new Error('size ' + usz + ' vs ' + raw.length);
    if (crc !== crc32(raw)) throw new Error('crc');
    const body = zip.subarray(30 + nl, 30 + nl + csz);
    let back = body;
    if (method === 8) back = new Uint8Array(await new Response(new Blob([body]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
    if (back.length !== raw.length || crc32(back) !== crc) throw new Error('round trip');
    if (method === 8 && zip.length > raw.length / 3) throw new Error('weak compression ' + zip.length);
    if ((await unzipIFC(zip.buffer.slice(zip.byteOffset, zip.byteOffset + zip.byteLength))) !== text) throw new Error('unzipIFC');
    try {
      await unzipIFC(new ArrayBuffer(64));
      throw new Error('not a zip must fail');
    } catch (e) {
      if (!/ifczip/.test(e.message)) throw e;
    }
    console.log('ifc', raw.length, 'zip', zip.length, 'reused', stats.reused);
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
}, 120);
