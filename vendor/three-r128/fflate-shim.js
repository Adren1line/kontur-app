/* Kontur: a minimal stand-in for fflate.min.js — only fflate.unzlibSync(u8), the one call FBXLoader r128 makes for
   compressed FBX arrays. Synchronous zlib (RFC 1950) / deflate (RFC 1951) decoder, no dependencies; built into the page
   so that no library comes from a CDN (SEC-10/11). */
(function (g) {
  'use strict';
  var LB = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258];
  var LE = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
  var DB = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577];
  var DE = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];
  var CLO = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];
  function tree(lens, n) {
    var cnt = new Uint16Array(16), sym = new Uint16Array(n), off = new Uint16Array(16), i;
    for (i = 0; i < n; i++) cnt[lens[i]]++;
    cnt[0] = 0;
    for (i = 1; i < 16; i++) off[i] = off[i - 1] + cnt[i - 1];
    for (i = 0; i < n; i++) if (lens[i]) sym[off[lens[i]]++] = i;
    return { cnt: cnt, sym: sym };
  }
  function inflate(src, start) {
    var out = new Uint8Array(Math.max(1024, src.length * 4)), op = 0, pos = start, bit = 0, bits = 0;
    function need(n) {
      while (bits < n) {
        if (pos >= src.length) throw new Error('fflate-shim: unexpected end of data');
        bit |= src[pos++] << bits;
        bits += 8;
      }
    }
    function get(n) {
      if (!n) return 0;
      need(n);
      var v = bit & ((1 << n) - 1);
      bit >>>= n;
      bits -= n;
      return v;
    }
    function dec(t) {
      var code = 0, first = 0, index = 0, len;
      for (len = 1; len < 16; len++) {
        code |= get(1);
        var c = t.cnt[len];
        if (code - c < first) return t.sym[index + (code - first)];
        index += c;
        first += c;
        first <<= 1;
        code <<= 1;
      }
      throw new Error('fflate-shim: bad code');
    }
    function grow(n) {
      if (op + n <= out.length) return;
      var o = new Uint8Array(Math.max(out.length * 2, op + n));
      o.set(out);
      out = o;
    }
    var fl = new Uint8Array(288), i;
    for (i = 0; i < 144; i++) fl[i] = 8;
    for (; i < 256; i++) fl[i] = 9;
    for (; i < 280; i++) fl[i] = 7;
    for (; i < 288; i++) fl[i] = 8;
    var FL = tree(fl, 288), fd = new Uint8Array(30);
    fd.fill(5);
    var FD = tree(fd, 30), last;
    do {
      last = get(1);
      var type = get(2);
      if (type === 0) {
        bit = 0;
        bits = 0;
        if (pos + 4 > src.length) throw new Error('fflate-shim: unexpected end of data');
        var len = src[pos] | (src[pos + 1] << 8);
        pos += 4;
        if (pos + len > src.length) throw new Error('fflate-shim: unexpected end of data');
        grow(len);
        out.set(src.subarray(pos, pos + len), op);
        op += len;
        pos += len;
        continue;
      }
      var lt, dt;
      if (type === 1) {
        lt = FL;
        dt = FD;
      } else if (type === 2) {
        var hl = get(5) + 257, hd = get(5) + 1, hc = get(4) + 4, cl = new Uint8Array(19);
        for (i = 0; i < hc; i++) cl[CLO[i]] = get(3);
        var ct = tree(cl, 19), ll = new Uint8Array(hl + hd);
        for (i = 0; i < hl + hd; ) {
          var s = dec(ct);
          if (s < 16) ll[i++] = s;
          else {
            var r = 0, p = 0;
            if (s === 16) {
              if (!i) throw new Error('fflate-shim: bad lengths');
              p = ll[i - 1];
              r = 3 + get(2);
            } else if (s === 17) r = 3 + get(3);
            else r = 11 + get(7);
            while (r--) ll[i++] = p;
          }
        }
        lt = tree(ll.subarray(0, hl), hl);
        dt = tree(ll.subarray(hl), hd);
      } else throw new Error('fflate-shim: bad block type');
      for (;;) {
        var sy = dec(lt);
        if (sy < 256) {
          grow(1);
          out[op++] = sy;
        } else if (sy === 256) break;
        else {
          sy -= 257;
          if (sy >= 29) throw new Error('fflate-shim: bad length');
          var L = LB[sy] + get(LE[sy]), ds = dec(dt);
          if (ds >= 30) throw new Error('fflate-shim: bad distance');
          var D = DB[ds] + get(DE[ds]);
          if (D > op) throw new Error('fflate-shim: bad distance');
          grow(L);
          for (var k = 0; k < L; k++, op++) out[op] = out[op - D];
        }
      }
    } while (!last);
    return out.subarray(0, op);
  }
  g.fflate = g.fflate || {
    inflateSync: function (u8) {
      return inflate(u8, 0);
    },
    unzlibSync: function (u8) {
      if ((u8[0] & 15) !== 8 || ((u8[0] << 8) | u8[1]) % 31) throw new Error('fflate-shim: not zlib data');
      return inflate(u8, u8[1] & 32 ? 6 : 2);
    }
  };
})(typeof self !== 'undefined' ? self : this);
