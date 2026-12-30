/* QR Code: texto em UTF-8, correcao de erros M, versoes 1 a 20. Devolve a grade: 1 = modulo escuro. */
(function (root) {
  const EXP = new Uint8Array(512),
    LOG = new Uint8Array(256);
  for (let i = 0, x = 1; i < 255; i++) {
    EXP[i] = EXP[i + 255] = x;
    LOG[x] = i;
    x = (x << 1) ^ (x & 128 ? 0x11d : 0);
  }
  /* correcao M: [bytes de correcao por bloco, blocos do primeiro tipo, dados em cada um, blocos do segundo tipo] */
  const TAB = [[10, 1, 16, 0], [16, 1, 28, 0], [26, 1, 44, 0], [18, 2, 32, 0], [24, 2, 43, 0], [16, 4, 27, 0], [18, 4, 31, 0], [22, 2, 38, 2], [22, 3, 36, 2], [26, 4, 43, 1], [30, 1, 50, 4], [22, 6, 36, 2], [22, 8, 37, 1], [24, 4, 40, 5], [24, 5, 41, 5], [28, 7, 45, 3], [28, 10, 46, 1], [26, 9, 43, 4], [26, 3, 44, 11], [26, 3, 41, 13]];
  const correcao = (dados, n) => {
    let g = [1];
    for (let i = 0; i < n; i++) {
      const q = new Array(g.length + 1).fill(0);
      g.forEach((c, k) => {
        q[k] ^= c;
        if (c) q[k + 1] ^= EXP[LOG[c] + i];
      });
      g = q;
    }
    const r = [...dados, ...new Array(n).fill(0)];
    for (let i = 0; i < dados.length; i++) {
      const c = r[i];
      if (c) g.forEach((v, k) => v && (r[i + k] ^= EXP[LOG[v] + LOG[c]]));
    }
    return r.slice(dados.length);
  };
  const cabe = (v) => {
    const [, a, d, b] = TAB[v - 1];
    return a * d + b * (d + 1);
  };
  const faz = (texto) => {
    const by = [...new TextEncoder().encode(texto)];
    let v = 1;
    while (v <= 20 && by.length + (v < 10 ? 2 : 3) > cabe(v)) v++;
    if (v > 20) return null;
    const [ec, a, dn, b] = TAB[v - 1],
      total = cabe(v),
      bits = [],
      poe = (x, n) => {
        for (let i = n - 1; i >= 0; i--) bits.push((x >> i) & 1);
      };
    poe(4, 4);
    poe(by.length, v < 10 ? 8 : 16);
    by.forEach((x) => poe(x, 8));
    poe(0, Math.min(4, total * 8 - bits.length));
    while (bits.length % 8) bits.push(0);
    for (let k = 0; bits.length < total * 8; k++) poe(k % 2 ? 0x11 : 0xec, 8);
    const cod = [];
    for (let i = 0; i < bits.length; i += 8) cod.push(bits.slice(i, i + 8).reduce((s, x) => 2 * s + x, 0));
    const bl = [];
    for (let i = 0, o = 0; i < a + b; i++) {
      const n = dn + (i >= a ? 1 : 0);
      bl.push(cod.slice(o, (o += n)));
    }
    const co = bl.map((x) => correcao(x, ec)),
      fim = [];
    for (let i = 0; i <= dn; i++) for (const x of bl) if (i < x.length) fim.push(x[i]);
    for (let i = 0; i < ec; i++) for (const x of co) fim.push(x[i]);

    const n = 17 + 4 * v,
      M = new Int8Array(n * n).fill(-1),
      fixo = new Uint8Array(n * n),
      marca = (x, y, k) => {
        if (x < 0 || y < 0 || x >= n || y >= n) return;
        M[y * n + x] = k ? 1 : 0;
        fixo[y * n + x] = 1;
      };
    for (let i = 0; i < n; i++) marca(6, i, i % 2 === 0), marca(i, 6, i % 2 === 0);
    if (v > 1) {
      const q = Math.floor(v / 7) + 2,
        p = v === 32 ? 26 : Math.ceil((n - 13) / (2 * q - 2)) * 2,
        pos = [6];
      for (let i = 0, k = n - 7; i < q - 1; i++, k -= p) pos.splice(1, 0, k);
      for (const x of pos)
        for (const y of pos) {
          if ((x === 6 && y === 6) || (x === 6 && y === n - 7) || (x === n - 7 && y === 6)) continue;
          for (let j = -2; j < 3; j++) for (let i = -2; i < 3; i++) marca(x + i, y + j, Math.max(Math.abs(i), Math.abs(j)) !== 1);
        }
    }
    for (const [cx, cy] of [[3, 3], [n - 4, 3], [3, n - 4]])
      for (let j = -4; j < 5; j++)
        for (let i = -4; i < 5; i++) {
          const d = Math.max(Math.abs(i), Math.abs(j));
          marca(cx + i, cy + j, d !== 2 && d !== 4);
        }
    if (v >= 7) {
      let r = v;
      for (let i = 0; i < 12; i++) r = (r << 1) ^ ((r >> 11) * 0x1f25);
      const t = (v << 12) | r;
      for (let i = 0; i < 18; i++) {
        const k = (t >> i) & 1,
          x = n - 11 + (i % 3),
          y = Math.floor(i / 3);
        marca(x, y, k);
        marca(y, x, k);
      }
    }
    const formato = (A, mk, alvo) => {
      let r = mk; // correcao M = 00
      for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >> 9) * 0x537);
      const t = ((mk << 10) | r) ^ 0x5412,
        k = (i) => (t >> i) & 1,
        s = (x, y, q) => {
          A[y * n + x] = q;
          if (alvo) fixo[y * n + x] = 1;
        };
      for (let i = 0; i < 6; i++) s(8, i, k(i));
      s(8, 7, k(6));
      s(8, 8, k(7));
      s(7, 8, k(8));
      for (let i = 9; i < 15; i++) s(14 - i, 8, k(i));
      for (let i = 0; i < 8; i++) s(n - 1 - i, 8, k(i));
      for (let i = 8; i < 15; i++) s(8, n - 15 + i, k(i));
      s(8, n - 8, 1);
    };
    formato(M, 0, true);
    let i = 0;
    for (let d = n - 1; d >= 1; d -= 2) {
      if (d === 6) d = 5;
      for (let k = 0; k < n; k++)
        for (let j = 0; j < 2; j++) {
          const x = d - j,
            y = ((d + 1) & 2) === 0 ? n - 1 - k : k;
          if (fixo[y * n + x]) continue;
          M[y * n + x] = i < fim.length * 8 ? (fim[i >> 3] >> (7 - (i & 7))) & 1 : 0;
          i++;
        }
    }
    const R = [(x, y) => (x + y) % 2, (x, y) => y % 2, (x) => x % 3, (x, y) => (x + y) % 3, (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2, (x, y) => ((x * y) % 2) + ((x * y) % 3), (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2, (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2];
    const nota = (A) => {
      let s = 0,
        esc = 0;
      for (let e = 0; e < 2; e++)
        for (let y = 0; y < n; y++) {
          let c = -1,
            t = 0;
          const l = [];
          for (let x = 0; x < n; x++) {
            const k = e ? A[x * n + y] : A[y * n + x];
            l.push(k);
            if (k === c) t++;
            else (c = k), (t = 1);
            if (t === 5) s += 3;
            else if (t > 5) s++;
          }
          const z = l.join('');
          for (let x = 0; x + 11 <= n; x++) if (z.startsWith('10111010000', x) || z.startsWith('00001011101', x)) s += 40;
        }
      for (let y = 0; y < n; y++)
        for (let x = 0; x < n; x++) {
          const k = A[y * n + x];
          esc += k;
          if (x < n - 1 && y < n - 1 && k === A[y * n + x + 1] && k === A[y * n + n + x] && k === A[y * n + n + x + 1]) s += 3;
        }
      return s + 10 * Math.floor(Math.abs((20 * esc) / (n * n) - 10));
    };
    let melhor = null,
      m = 1e9;
    for (let k = 0; k < 8; k++) {
      const A = Int8Array.from(M);
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (!fixo[y * n + x] && R[k](x, y) === 0) A[y * n + x] ^= 1;
      formato(A, k);
      const t = nota(A);
      if (t < m) (m = t), (melhor = A);
    }
    return { n, m: melhor, v };
  };
  root.QR = { faz };
})(window);
