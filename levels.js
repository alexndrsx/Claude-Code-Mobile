'use strict';
// Level definitions for Tandem Hop.
// Levels are built with a tiny API instead of hand-typed grids so rows always line up.
// Coordinates are in tiles: x = column, y = row (0 = top, 16 = bottom). Ground surface is normally row 13,
// so things that stand on the ground (enemies, springs, flags) go on row 12.
//
// Tile legend in the generated grid:
//   #  ground        =  solid block     -  one-way ledge (jump up through it, down + jump to drop)
//   ^  spikes        o  coin            E  walker enemy     F  flyer enemy
//   B  spring        C  checkpoint      G  goal flag        P  pressure plate   D  gate (opened by nearest plate)
//   1/2 player starts
(function () {
  const ROWS = 17;

  function makeLevel(name, theme, cols, build) {
    const g = Array.from({ length: ROWS }, () => Array(cols).fill('.'));
    const set = (x, y, c) => { if (x >= 0 && x < cols && y >= 0 && y < ROWS) g[y][x] = c; };
    const L = {
      set,
      fill(x0, y0, x1, y1, c) { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) set(x, y, c); },
      ground(x0, x1, top = 13) { L.fill(x0, top, x1, ROWS - 1, '#'); },
      block(x, y, w = 1, h = 1) { L.fill(x, y, x + w - 1, y + h - 1, '='); },
      ledge(x, y, w) { L.fill(x, y, x + w - 1, y, '-'); },
      coins(x, y, n = 1, dx = 1, dy = 0) { for (let i = 0; i < n; i++) set(x + i * dx, y + i * dy, 'o'); },
      spikes(x, y, w) { L.fill(x, y, x + w - 1, y, '^'); },
      walker(x, y = 12) { set(x, y, 'E'); },
      flyer(x, y) { set(x, y, 'F'); },
      spring(x, y = 12) { set(x, y, 'B'); },
      checkpoint(x, y = 12) { set(x, y, 'C'); },
      goal(x, y = 12) { set(x, y, 'G'); },
      plate(x, y = 12) { set(x, y, 'P'); },
      gate(x, y0, y1) { L.fill(x, y0, x, y1, 'D'); },
      start(x1, x2, y = 12) { set(x1, y, '1'); set(x2, y, '2'); },
    };
    build(L);
    return { name, theme, rows: g.map(r => r.join('')) };
  }

  const LEVELS = [
    // 1 — tutorial-ish: running, jumping, stomping, ledges, a spring and a partner-boost bonus.
    makeLevel('Sunny Meadow', 'meadow', 215, L => {
      L.ground(0, 30); L.start(3, 5);
      L.coins(9, 11, 4);
      L.block(14, 10, 4); L.coins(14, 9, 4);
      L.walker(22);
      L.ground(31, 44, 11); L.coins(33, 10, 3); L.walker(40, 10);
      L.coins(45, 9, 3); // arc over the drop
      L.ground(48, 70);
      L.ledge(52, 10, 5); L.coins(53, 9, 3);
      L.ledge(58, 7, 5); L.coins(59, 6, 3);
      L.walker(63); L.walker(67);
      L.ground(71, 100); L.checkpoint(73);
      L.spring(79); L.coins(77, 5, 5); // collect at the top of the bounce
      L.ledge(89, 8, 4); L.coins(89, 7, 4); // too high for one jump: stand on your partner and jump
      L.walker(95);
      L.block(102, 11, 2); L.coins(102, 10, 2); // stepping stone over a pit
      L.ground(105, 140);
      L.spikes(112, 12, 3); L.coins(112, 10, 3);
      L.flyer(120, 9);
      L.ledge(124, 10, 6); L.coins(125, 9, 4);
      L.walker(130); L.walker(135);
      L.ground(141, 170); L.checkpoint(143);
      L.block(148, 11, 3); L.block(152, 9, 3); L.block(156, 7, 3);
      L.coins(152, 8, 3); L.coins(156, 6, 3);
      L.walker(160); L.flyer(165, 8);
      L.coins(171, 10, 3); // pit 171-173
      L.ground(174, 214);
      L.walker(182); L.coins(186, 11, 5);
      L.coins(193, 3, 3); // secret: partner launch (bottom jumps, top jumps at the peak)
      L.goal(205);
    }),

    // 2 — caves: pressure plates that hold gates open, spike floors, flyers.
    makeLevel('Crystal Caves', 'cave', 200, L => {
      L.fill(0, 0, 199, 1, '#'); // ceiling
      L.ground(0, 60); L.start(3, 5);
      L.coins(8, 11, 3);
      L.walker(14);
      L.spikes(18, 12, 3); L.coins(18, 10, 3);
      L.walker(26);
      // gate puzzle 1: step on the plate, the gate stays open a few seconds after you leave it
      L.plate(33);
      L.fill(40, 2, 40, 8, '#'); L.gate(40, 9, 12);
      L.coins(43, 11, 6);
      L.walker(47);
      L.checkpoint(52);
      // spike floor with ledges
      L.ground(61, 100); L.spikes(63, 12, 31);
      L.ledge(64, 11, 3); L.ledge(69, 10, 3); L.ledge(74, 11, 3);
      L.ledge(79, 10, 3); L.ledge(84, 11, 3); L.ledge(89, 10, 3);
      L.coins(69, 9, 3); L.coins(79, 9, 3); L.coins(89, 9, 3);
      L.flyer(77, 6);
      L.ground(94, 139);
      L.walker(100); L.walker(104);
      // gate puzzle 2: plate on a raised block
      L.block(108, 10, 3); L.plate(109, 9);
      L.fill(116, 2, 116, 8, '#'); L.gate(116, 9, 12);
      L.checkpoint(119);
      L.spring(126); L.ledge(129, 7, 6); L.coins(129, 6, 6);
      L.flyer(134, 10);
      L.coins(140, 10, 3); // pit 140-142
      L.ground(143, 199);
      L.checkpoint(146);
      L.walker(152); L.spikes(156, 12, 2); L.walker(162);
      // gate puzzle 3, guarded
      L.plate(166);
      L.fill(172, 2, 172, 8, '#'); L.gate(172, 9, 12);
      L.flyer(169, 9);
      L.coins(176, 11, 5);
      L.walker(183);
      L.goal(190);
    }),

    // 3 — sunset sky: floating blocks over the void, ledge ladders, everything combined.
    makeLevel('Sunset Skyway', 'sky', 210, L => {
      L.ground(0, 14); L.start(3, 5);
      L.coins(8, 11, 4);
      L.block(17, 12, 3); L.block(22, 11, 3); L.block(27, 10, 3); L.block(32, 11, 3);
      L.coins(18, 11, 1); L.coins(23, 10, 1); L.coins(28, 9, 1); L.coins(33, 10, 1);
      L.ground(36, 52); L.checkpoint(38);
      L.walker(44); L.walker(48);
      L.coins(44, 3, 3); // secret: partner launch
      // ledge ladder over the void
      L.ledge(55, 11, 3); L.ledge(59, 9, 3); L.ledge(63, 7, 3); L.ledge(67, 9, 3); L.ledge(71, 11, 3);
      L.coins(63, 6, 3);
      L.flyer(65, 4);
      L.ground(75, 105);
      L.spikes(80, 12, 2); L.walker(86);
      L.plate(90); L.fill(97, 0, 97, 8, '#'); L.gate(97, 9, 12);
      L.spring(101); L.ledge(103, 7, 5); L.coins(103, 6, 5);
      L.coins(106, 10, 3); // pit 106-108
      L.ground(109, 140); L.checkpoint(111);
      L.walker(118); L.walker(122); L.flyer(126, 9);
      L.spikes(130, 12, 3); L.coins(130, 10, 3);
      L.walker(136);
      L.coins(141, 10, 3); // pit 141-143
      L.ground(144, 175);
      L.walker(150); L.walker(156); L.walker(160);
      L.ledge(163, 10, 5); L.coins(163, 9, 5);
      L.flyer(168, 7);
      L.block(178, 12, 2); L.block(182, 11, 2); L.block(186, 10, 2); L.block(190, 11, 2);
      L.coins(178, 11, 2); L.coins(186, 9, 2);
      L.ground(194, 209); L.goal(203);
    }),
  ];

  window.LEVELS = LEVELS;
})();
