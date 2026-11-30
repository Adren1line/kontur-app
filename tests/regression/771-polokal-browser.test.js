// Poloplast POLO-KAL NG on sewer pipes of the series «polokal» in a real browser (playwright): every model on a pipe close up (plugs DN90 / DN50, the condensate collector, the
// inspection tee, the long socket, the parallel-inlet tee, the corner cross): the model is requested once (dist/models/poloplast-*.kmb), the socket sits on the pipe, the axes
// coincide, no ends stick out. The range of pk2 (elbows PKB, tees PKEA 87,5°, crosses ×180°, reducers, couplings, pipes with sockets, clamps POLO-CLIP with the plate, ASV): pictures tests/out/pk1-*.png, tests/out/pk2-*.png; the eccentric reducers (bottoms on one line, the pipes behind them on the axis of the port): tests/out/ec1-*.png. @timeout 900
(async () => {
  try {
    const fs = require('fs'),
      path = require('path'),
      http = require('http');
    const { chromium } = require('/opt/node-tools/node_modules/playwright');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const ROOT = path.join(__dirname, '..', '..');
    const DIST = path.join(ROOT, 'dist');
    const OUT = path.join(ROOT, 'tests', 'out');
    fs.mkdirSync(OUT, { recursive: true });
    const THREE_DIR = process.env.THREE_DIR || '/tmp/three';
    const hits = [];
    const srv = http.createServer((q, r) => {
      const f = path.join(DIST, decodeURIComponent(q.url.split('?')[0]));
      if (/\.kmb$/.test(f)) hits.push(path.basename(f));
      if (!f.startsWith(DIST) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) {
        r.statusCode = 404;
        return r.end();
      }
      r.setHeader('content-type', f.endsWith('.html') ? 'text/html' : 'application/octet-stream');
      r.end(fs.readFileSync(f));
    });
    await new Promise(r => srv.listen(0, '127.0.0.1', r));
    const port = srv.address().port;
    const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
    const open = async url => {
      const pg = await (await b.newContext({ viewport: { width: 1300, height: 900 } })).newPage();
      pg.__errs = [];
      pg.__warns = [];
      pg.on('pageerror', e => pg.__errs.push(e.message));
      pg.on('console', m => {
        if (/Model library/.test(m.text())) pg.__warns.push(m.text());
      });
      await pg.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => {
        const m = r
          .request()
          .url()
          .match(/three@0\.128\.0\/(.*)$/);
        if (m && fs.existsSync(path.join(THREE_DIR, m[1])))
          return r.fulfill({
            body: fs.readFileSync(path.join(THREE_DIR, m[1])),
            contentType: 'application/javascript'
          });
        return r.abort();
      });
      await pg.goto(url);
      await pg.waitForFunction(() => window.__kontur && window.__kontur.sample, null, { timeout: 60000 });
      return pg;
    };
    const idle = pg =>
      pg.waitForFunction(
        () => {
          const K = window.__kontur;
          return K.V3.objs && K.V3.objs.size > 0 && !(K.perf.sync3DBusy && K.perf.sync3DBusy());
        },
        null,
        { timeout: 240000 }
      );
    const cam = (pg, x, y, z, dist, az, el) =>
      pg.evaluate(
        ({ x, y, z, dist, az, el }) => {
          const K = window.__kontur,
            V3 = K.V3;
          const t = new THREE.Vector3(x, y, z);
          const dir = new THREE.Vector3(Math.sin(az) * Math.cos(el), -Math.cos(az) * Math.cos(el), Math.sin(el));
          V3.ctl.target.copy(t);
          V3.cam.position.copy(t).addScaledVector(dir, dist);
          V3.cam.lookAt(t);
          V3.ctl.update();
          V3.ctl.dispatchEvent({ type: 'change' });
          K.req3 && K.req3();
        },
        { x, y, z, dist, az, el }
      );
    let PREF = 'pk1-';
    const shot3 = async (pg, name) => {
      await pg.evaluate(() => window.__kontur.setView('3d'));
      await idle(pg);
      await pg.waitForTimeout(900);
      await pg.evaluate(() => window.__kontur.V3.ctl.domElement.setAttribute('data-visual3d', ''));
      await pg.locator('[data-visual3d]').screenshot({ path: path.join(OUT, PREF + name + '.png'), timeout: 180000 });
    };
    const plan = async (pg, name, x, y, k) => {
      await pg.evaluate(
        ({ x, y, k }) => {
          const K = window.__kontur;
          K.setView('2d');
          K.wsView.all = true;
          K.view.k = k;
          K.view.a = 0;
          K.S.sel = new Set();
          K.changed();
          K.view.x = x;
          K.view.y = y;
          K.changed();
        },
        { x, y, k }
      );
      await pg.waitForTimeout(700);
      await pg.screenshot({ path: path.join(OUT, PREF + name + '.png') });
    };
    const scene = (pg, list) =>
      pg.evaluate(list => {
        const K = window.__kontur;
        K.sample('villa');
        K.S.ents.length = 0;
        for (const q of list)
          K.addEnt({
            type: 'pipe',
            sys: 'k',
            mat: 'ПП малошумный',
            sser: 'polokal',
            d: q.d,
            pts: q.pts.map(p => Object.assign(K.P(p[0], p[1]), p[2] != null ? { z: p[2] } : {})),
            z: 300,
            slope: 0,
            layer: 'Канализация',
            ...(q.x || {})
          });
        K.changed();
        K.changed();
        K.setView('3d');
        const rows = [];
        for (const e of K.S.ents) if (e.type === 'pipe') K.XT.pipe.spec(e, (s_, k, init) => rows.push(init.name));
        return rows;
      }, list);
    const shots = [
      // name, pipes, rows regexp, camera [x, y, z, dist, az, el] list
      [
        'cap90',
        [
          {
            d: 90,
            pts: [
              [0, 0],
              [700, 0]
            ]
          }
        ],
        /02327 Заглушка DN90 PKM$/,
        [
          [650, 0, 300, 380, 0.7, 0.35],
          [650, 0, 300, 380, 2.2, 0.2]
        ]
      ],
      [
        'cap50',
        [
          {
            d: 50,
            pts: [
              [0, 0],
              [700, 0]
            ]
          }
        ],
        /02322 Заглушка DN50 PKM$/,
        [[650, 0, 300, 260, 0.7, 0.35]]
      ],
      [
        'cond50',
        [
          {
            d: 50,
            pts: [
              [0, 0],
              [700, 0]
            ],
            x: { endfit: 'cond' }
          }
        ],
        /02358 Конденсатосборник DN50×½″$/,
        [[650, 0, 300, 260, 0.7, 0.35]]
      ],
      [
        'rev110',
        [
          {
            d: 110,
            pts: [
              [0, 0],
              [900, 0]
            ],
            x: { endfit: 'rev' }
          }
        ],
        /02344 Ревизия DN110 PKRE$/,
        [
          [800, 0, 300, 650, 0.6, 0.4],
          [800, 0, 300, 650, 2.4, 0.25]
        ]
      ],
      [
        'rev90',
        [
          {
            d: 90,
            pts: [
              [0, 0],
              [900, 0]
            ],
            x: { endfit: 'rev' }
          }
        ],
        /02347 Ревизия DN90 PKRE$/,
        [[800, 0, 300, 600, 0.6, 0.4]]
      ],
      [
        'rev50',
        [
          {
            d: 50,
            pts: [
              [0, 0],
              [900, 0]
            ],
            x: { endfit: 'rev' }
          }
        ],
        /02342 Ревизия DN50 PKRE$/,
        [[800, 0, 300, 450, 0.6, 0.4]]
      ],
      [
        'comp',
        [
          {
            d: 110,
            pts: [
              [0, 0],
              [4000, 0]
            ],
            x: { comp: '1' }
          }
        ],
        /02334 Компенсационный патрубок DN110 PKL/,
        [
          [2000, 0, 300, 700, 0.6, 0.35],
          [2000, 0, 300, 700, 2.4, 0.2]
        ]
      ],
      [
        'teep',
        [
          {
            d: 90,
            pts: [
              [0, 0],
              [-800, 0]
            ]
          },
          {
            d: 90,
            pts: [
              [800, 0],
              [0, 0]
            ]
          },
          {
            d: 90,
            pts: [
              [800, 117],
              [0, 117]
            ]
          }
        ],
        /02828 Тройник 90×90×45° с параллельными входами PKPA$/,
        [
          [0, 60, 300, 700, 0.7, 0.4],
          [0, 60, 300, 700, 2.4, 0.25],
          [0, 60, 300, 700, 3.14, 1.2]
        ]
      ],
      [
        'cross',
        [
          {
            d: 90,
            pts: [
              [0, 0, 1100],
              [0, 0, 300]
            ]
          },
          {
            d: 90,
            pts: [
              [0, 0, 300],
              [0, 0, -500]
            ]
          },
          {
            d: 90,
            pts: [
              [800, 0, 300],
              [0, 0, 300]
            ]
          },
          {
            d: 50,
            pts: [
              [0, 800, 300],
              [0, 0, 300]
            ]
          }
        ],
        /02826 Угловая крестовина 90×90×50 87,5°×90° PKEDA$/,
        [
          [0, 0, 300, 650, 0.7, 0.35],
          [0, 0, 300, 650, 2.3, 0.3],
          [0, 0, 300, 650, 1.57, 1.3]
        ]
      ]
    ];
    try {
      const pg = await open(`http://127.0.0.1:${port}/kontur.html`);
      for (const [name, list, re, cams] of process.env.PK2_ONLY ? [] : shots) {
        const rows = await scene(pg, list);
        ok(
          rows.some(x => re.test(x)),
          name + ': spec row ' + re + ' in ' + rows.join('|')
        );
        await idle(pg);
        await pg.waitForTimeout(1200);
        let k = 0;
        for (const c of cams) {
          await cam(pg, ...c);
          await shot3(pg, name + '-' + ++k);
        }
        await plan(pg, name + '-plan', 300, 100, 0.5);
      }

      // ---- pk2: the range of the manufacturer
      PREF = 'pk2-';
      const pair = (d, a, y0, x = {}) => [
        {
          d,
          pts: [
            [-700, y0],
            [0, y0]
          ],
          x
        },
        {
          d,
          pts: [
            [0, y0],
            [700 * Math.cos((a * Math.PI) / 180), y0 + 700 * Math.sin((a * Math.PI) / 180)]
          ],
          x
        }
      ];
      const elbows = d => [15, 30, 45, 67.5, 87.5].flatMap((a, i) => pair(d, a, i * 900));
      const shots2 = [
        [
          'elbows110',
          elbows(110),
          /Отвод DN110 15° PKB/,
          [
            [-100, 1800, 300, 2300, 0.9, 0.5],
            [0, 1800, 300, 2600, 0.3, 1.45]
          ]
        ],
        ['elbows50', elbows(50), /Отвод DN50 87,5° PKB/, [[-100, 1800, 300, 2200, 0.9, 0.5]]],
        [
          'elbow87',
          pair(110, 87.5, 0),
          /Отвод DN110 87,5° PKB/,
          [
            [0, 0, 300, 600, 0.8, 0.35],
            [0, 0, 300, 600, 2.4, 0.35]
          ]
        ],
        [
          'tee87',
          [
            {
              d: 110,
              pts: [
                [-1200, 0],
                [1200, 0]
              ]
            },
            {
              d: 110,
              pts: [
                [-Math.cos((87.5 * Math.PI) / 180) * 1000, Math.sin((87.5 * Math.PI) / 180) * 1000],
                [0, 0]
              ]
            }
          ],
          /Тройник 110×110×87,5° PKEA/,
          [
            [0, 100, 300, 700, 0.8, 0.4],
            [0, 100, 300, 700, 2.5, 0.3],
            [0, 100, 300, 700, 3.14, 1.3]
          ]
        ],
        [
          'tee45r',
          [
            {
              d: 110,
              pts: [
                [-1200, 0],
                [1200, 0]
              ]
            },
            {
              d: 50,
              pts: [
                [-Math.cos(Math.PI / 4) * 1000, Math.sin(Math.PI / 4) * 1000],
                [0, 0]
              ]
            }
          ],
          /Тройник 110×50×45° PKEA/,
          [
            [0, 100, 300, 700, 0.8, 0.4],
            [0, 100, 300, 700, 3.14, 1.3]
          ]
        ],
        [
          'cross180',
          [
            {
              d: 110,
              pts: [
                [-1000, 0],
                [0, 0]
              ]
            },
            {
              d: 110,
              pts: [
                [0, 0],
                [1000, 0]
              ]
            },
            {
              d: 110,
              pts: [
                [0, -1000],
                [0, 0]
              ]
            },
            {
              d: 110,
              pts: [
                [0, 1000],
                [0, 0]
              ]
            }
          ],
          /02267 /,
          [
            [0, 0, 300, 800, 0.8, 0.4],
            [0, 0, 300, 800, 2.4, 0.3],
            [0, 0, 300, 800, 0.1, 1.45]
          ]
        ],
        [
          'cross90',
          [
            {
              d: 110,
              pts: [
                [0, 0, 1100],
                [0, 0, 300]
              ]
            },
            {
              d: 110,
              pts: [
                [0, 0, 300],
                [0, 0, -500]
              ]
            },
            {
              d: 110,
              pts: [
                [800, 0, 300],
                [0, 0, 300]
              ]
            },
            {
              d: 110,
              pts: [
                [0, 800, 300],
                [0, 0, 300]
              ]
            }
          ],
          /02275 /,
          [
            [0, 0, 300, 650, 0.7, 0.35],
            [0, 0, 300, 650, 2.3, 0.3]
          ]
        ],
        [
          'red110-50',
          [
            {
              d: 110,
              pts: [
                [-900, 0],
                [0, 0]
              ]
            },
            {
              d: 50,
              pts: [
                [0, 0],
                [900, 0]
              ]
            }
          ],
          /02284 /,
          [
            [0, 0, 300, 600, 0.8, 0.35],
            [0, 0, 300, 600, 3.6, 0.2]
          ]
        ],
        [
          'red110-90',
          [
            {
              d: 110,
              pts: [
                [-900, 0],
                [0, 0]
              ]
            },
            {
              d: 90,
              pts: [
                [0, 0],
                [900, 0]
              ]
            }
          ],
          /02290 /,
          [[0, 0, 300, 500, 0.8, 0.35]]
        ],
        [
          'red90-50',
          [
            {
              d: 90,
              pts: [
                [-900, 0],
                [0, 0]
              ]
            },
            {
              d: 50,
              pts: [
                [0, 0],
                [900, 0]
              ]
            }
          ],
          /02292 /,
          [[0, 0, 300, 500, 0.8, 0.35]]
        ],
        [
          'coupling110',
          [
            {
              d: 110,
              pts: [
                [-900, 0],
                [0, 0]
              ]
            },
            {
              d: 110,
              pts: [
                [0, 0],
                [900, 0]
              ]
            }
          ],
          /02304 /,
          [
            [0, 0, 300, 500, 0.8, 0.35],
            [0, 0, 300, 500, 2.8, 0.2]
          ]
        ],
        [
          'coupling50',
          [
            {
              d: 50,
              pts: [
                [-900, 0],
                [0, 0]
              ]
            },
            {
              d: 50,
              pts: [
                [0, 0],
                [900, 0]
              ]
            }
          ],
          /02302 /,
          [[0, 0, 300, 350, 0.8, 0.35]]
        ],
        [
          'pipes110',
          [
            {
              d: 110,
              pts: [
                [0, 0],
                [9000, 0]
              ]
            }
          ],
          /DN110 × 4000 с раструбом PKEM/,
          [
            [4000, 0, 300, 700, 0.8, 0.3],
            [8000, 0, 300, 900, 2.5, 0.25]
          ]
        ],
        [
          'clip110',
          [
            {
              d: 110,
              pts: [
                [0, 0],
                [3000, 0]
              ]
            }
          ],
          /01812 /,
          [
            [1500, 0, 300, 700, 0.8, 0.3],
            [0, 0, 300, 700, 1.4, 0.2]
          ]
        ],
        [
          'clip50plate',
          [
            {
              d: 50,
              pts: [
                [0, 0],
                [2000, 0]
              ],
              x: { sfix: 'plate', sclip: 'm10' }
            }
          ],
          /01920 /,
          [
            [750, 0, 300, 400, 0.8, 0.3],
            [750, 0, 300, 400, 2.6, 0.35]
          ]
        ],
        [
          'clipv',
          [
            {
              d: 110,
              pts: [
                [0, 0, 2500],
                [0, 0, 0]
              ]
            }
          ],
          /01812 /,
          [[0, 0, 1300, 900, 0.8, 0.2]]
        ],
        [
          'asv110',
          [
            {
              d: 110,
              pts: [
                [0, 0],
                [9000, 0]
              ],
              x: { sasv: '1' }
            }
          ],
          /01755 /,
          [
            [4000, 0, 300, 600, 0.8, 0.3],
            [4000, 0, 300, 600, 2.4, 0.2]
          ]
        ],
        [
          'asv50bend',
          [
            {
              d: 50,
              pts: [
                [0, 0],
                [1000, 0],
                [1000, 1000]
              ],
              x: { sasv: '1' }
            }
          ],
          /01752 /,
          [
            [1000, 40, 300, 450, 0.8, 0.4],
            [1000, 40, 300, 450, 2.4, 0.4]
          ]
        ]
      ];
      for (const [name, list, re, cams] of shots2.filter(
        x => !process.env.PK2_ONLY || process.env.PK2_ONLY.split(',').includes(x[0])
      )) {
        const rows = await scene(pg, list);
        ok(
          rows.some(x => re.test(x)),
          name + ': spec row ' + re + ' in ' + rows.join('|')
        );
        await idle(pg);
        await pg.waitForTimeout(1500);
        let k = 0;
        for (const c of cams) {
          await cam(pg, ...c);
          await shot3(pg, name + '-' + ++k);
        }
      }
      for (const a of [
        '02122',
        '02290',
        '02284',
        '02267',
        '02275',
        '02304',
        '02302',
        '01812',
        '01920',
        '01915',
        '01755',
        '01752',
        '02070',
        '02020'
      ])
        ok(
          hits.includes('poloplast-' + a + '.kmb'),
          'requested ' + a + ': ' + hits.filter(h => /poloplast/.test(h)).join(',')
        );

      // ---- ec1: the reducers are eccentric, as the maker made them: the bottoms (lotok) of the two pipes are one line, the pipe behind the reducer stands on the axis of the port
      PREF = 'ec1-';
      for (const [name, d1, d2, art] of [
        ['110x50', 110, 50, /02284 /],
        ['110x90', 110, 90, /02290 /],
        ['90x50', 90, 50, /02292 /],
        ['50x40', 50, 40, /02282 /]
      ]) {
        const zlo = () =>
          pg.evaluate(() => {
            const K = window.__kontur;
            return K.S.ents
              .filter(e => e.type === 'pipe')
              .map(e => new THREE.Box3().setFromObject(K.V3.objs.get(e.id).obj).min.z);
          });
        // the same small pipe alone (no reducer): its lowest point (the ring of the clamp) is the reference
        await scene(pg, [
          {
            d: d2,
            pts: [
              [0, 0],
              [900, 0]
            ]
          }
        ]);
        await idle(pg);
        await pg.waitForTimeout(1200);
        const lone = (await zlo())[0];
        const rows = await scene(pg, [
          {
            d: d1,
            pts: [
              [-900, 0],
              [0, 0]
            ]
          },
          {
            d: d2,
            pts: [
              [0, 0],
              [900, 0]
            ]
          },
          {
            d: d2,
            pts: [
              [900, 0],
              [900, 900]
            ]
          }
        ]);
        ok(
          rows.some(x => art.test(x)),
          name + ': spec row ' + art + ' in ' + rows.join('|')
        );
        await idle(pg);
        await pg.waitForTimeout(1500);
        // the 3D of the small pipe and of the pipe behind the elbow stands lower than the drawn axis by the offset of the port; the big pipe stays
        const ecc = { '110x50': 30, '110x90': 7.3, '90x50': 17.8, '50x40': 5 }[name];
        const lo = await zlo();
        ok(
          Math.abs(lo[1] - (lone - ecc)) < 0.5 && Math.abs(lo[2] - (lone - ecc)) < 0.5,
          `${name}: the pipes behind the reducer are ${ecc} lower: ${lo.join(', ')} against ${lone}`
        );
        let k = 0;
        // from the side, close up: the line of the bottoms goes straight through the reducer; a little from above; the bend behind
        for (const c of [
          [0, 0, 300, 330, 0, 0.0],
          [0, 0, 300, 330, 0.5, 0.22],
          [450, 0, 300, 900, 0, 0.0]
        ]) {
          await cam(pg, ...c);
          await shot3(pg, name + '-' + ++k);
        }
      }

      PREF = 'pk1-';
      ok(
        hits.some(h => /^poloplast-\d{5}\.kmb$/.test(h)),
        'the models are requested: ' + hits.join(',')
      );
      for (const a of ['02327', '02322', '02358', '02344', '02347', '02342', '02334', '02828', '02826'])
        ok(hits.includes('poloplast-' + a + '.kmb'), 'requested ' + a);
      ok(!pg.__warns.length, 'model library warnings: ' + pg.__warns.join('; '));
      ok(!pg.__errs.length, 'page errors: ' + pg.__errs.join('; '));
      await pg.context().close();
    } finally {
      await b.close();
      srv.close();
    }
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
