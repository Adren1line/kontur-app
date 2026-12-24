// Models of Blum from 3D Warehouse (BlumUSA), batch 1 (task bl1): AVENTOS lift systems (98) and LEGRABOX (2); batch 2 (bl2, bl3): LEGRABOX drawer sets, accessories, a TIP-ON BLUMOTION set;
// batch 4 (bl5): TANDEMBOX, TANDEM, MOVENTO, ORGA-LINE, CLIP top hinges (table B4); batch 3 (bl4): MERIVOBOX, METABOX, TANDEMBOX, LEGRABOX accessories, ORGA-LINE / AMBIA-LINE, EXPANDO / INSERTA hinge and plates (table B3) → models/src/furniture/{lift,liftfix,legrabox,tipon,runner,hinge,plate}/blum-<art>/.
// The source is the folder written by tools/glb-to-obj.js (<art>/{model.obj, model.mtl, NAME.txt}: metres, Y up, colours of the glb materials); the OBJ stays as downloaded,
// the file is packed as model.obj.gz. model.json is written from the geometry (the size, the triangles) and from NAME.txt (the article, the description of Blum, the link);
// the type and the kind of the item come from the description by the rules KINDS below (nothing is guessed from the shape).
// Usage:
//   node tools/gen-blum-aventos.js --import <folder obj1>   copy model.obj.gz + model.mtl + NAME.txt (as source.txt) of every article, then write model.json
//   node tools/gen-blum-aventos.js                          write model.json of the batch from the files in models/src
//   node tools/gen-blum-aventos.js --check                  only compare; exit 1 when out of date
// Frame: the file is metres, Y up, Z to the viewer; axes ["x","z","y"] (X across, Y to the room, Z up). Which side of the cabinet and which side is the front the file does not
// tell: the orientation of the mechanisms is as in the file (meta.note) — check in the program before placing.
'use strict';
const fs = require('fs'),
  path = require('path'),
  zlib = require('zlib');
const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'models', 'src', 'furniture');
const TYPES = ['lift', 'liftfix', 'legrabox', 'tipon', 'runner', 'hinge', 'plate'];

/**
 * Batch 3 (bl4), by the article: [regexp, type, kind, series, Russian title without the numbers]; the numbers of the description are added by b3Title. The type `legrabox` is the type of all
 * parts of the metal drawer systems of Blum (the type `drawer` is searched whole by hwDrawerPick by meta.nl). What the catalogue does not tell stays «уточнить» in the names of the parts.
 */
const B3 = [
  [/^450\.\d{4}B$|^453\.\d{4}B$/, 'runner', 'cabinet-profile', 'MERIVOBOX', 'Направляющие (корпусные профили) MERIVOBOX, пара'],
  [/^470M\d{4}S$/, 'legrabox', 'side', 'MERIVOBOX', 'Царги (боковины ящика) MERIVOBOX, пара'],
  [/^ZL4\.\d{3}S\.E$/, 'legrabox', 'boxcap', 'MERIVOBOX', 'Накладки BOXCAP на царги MERIVOBOX, пара'],
  [/^ZL4M00808$/, 'legrabox', 'boxcover', 'MERIVOBOX', 'Детали BOXCOVER MERIVOBOX, передние и задние, правые и левые'],
  [/^ZR4\.\d{3}RS\.E$/, 'legrabox', 'gallery-rail', 'MERIVOBOX', 'Продольный релинг MERIVOBOX, пара'],
  [/^ZR4\.1059U$/, 'legrabox', 'cross-rail', 'MERIVOBOX', 'Поперечный релинг MERIVOBOX, под распил'],
  [/^ZV4\.1042M$/, 'legrabox', 'front-piece', 'MERIVOBOX', 'Передняя панель внутреннего ящика MERIVOBOX, без паза, под распил'],
  [/^ZB4[ME]000S$/, 'legrabox', 'back-bracket', 'MERIVOBOX', 'Держатели задней стенки из ДСП MERIVOBOX, пара'],
  [/^ZI4\.0MS1$/, 'legrabox', 'inner-front-bracket', 'MERIVOBOX', 'Держатели передней панели внутреннего ящика MERIVOBOX, комплект'],
  [/^ZI4\.2ES1$/, 'legrabox', 'inner-front-bracket', 'MERIVOBOX', 'Держатели передней панели внутреннего высокого ящика MERIVOBOX, комплект'],
  [/^ZF4\.1002$/, 'legrabox', 'front-fixing', 'MERIVOBOX', 'Крепление фасада MERIVOBOX нижнее, на саморезы, симметричное'],
  [/^ZF4\.10I2$/, 'legrabox', 'front-fixing', 'MERIVOBOX', 'Крепление фасада MERIVOBOX нижнее, INSERTA, симметричное'],
  [/^ZF4\.5002$/, 'legrabox', 'front-fixing', 'MERIVOBOX', 'Крепление фасада MERIVOBOX верхнее, на саморез, симметричное'],
  [/^ZF4\.5012$/, 'legrabox', 'front-fixing', 'MERIVOBOX', 'Крепление фасада MERIVOBOX верхнее, на саморез с потайной головкой, симметричное'],
  [/^T60H\d{4}$/, 'tipon', 'tipon-set', 'TIP-ON BLUMOTION', 'Набор TIP-ON BLUMOTION (блок + толкатель + адаптер) для MERIVOBOX, правый + левый'],
  [/^ZR7\.1080U$/, 'legrabox', 'cross-rail', 'LEGRABOX', 'Поперечный релинг LEGRABOX, под распил'],
  [/^ZI7\.0[MK]S0$/, 'legrabox', 'inner-front-bracket', 'LEGRABOX', 'Держатель передней панели внутреннего ящика LEGRABOX, сталь'],
  [/^ZI7\.0[MK]I0$/, 'legrabox', 'inner-front-bracket', 'LEGRABOX', 'Держатель передней панели внутреннего ящика LEGRABOX, нержавеющая сталь'],
  [/^ZI7\.3CS0$/, 'legrabox', 'inner-front-bracket', 'LEGRABOX', 'Держатель передней панели внутреннего высокого ящика LEGRABOX с релингом, сталь'],
  [/^ZI7\.3CI0$/, 'legrabox', 'inner-front-bracket', 'LEGRABOX', 'Держатель передней панели внутреннего высокого ящика LEGRABOX с релингом, нержавеющая сталь'],
  [/^ZA7\.570[09]\.BT$/, 'legrabox', 'cap', 'LEGRABOX', 'Заглушка LEGRABOX внутренняя, высоты M / K / C / F, прямоугольная, симметричная, с тиснением blum'],
  [/^ZA7\.070[09]$/, 'legrabox', 'cap', 'LEGRABOX', 'Заглушка LEGRABOX наружная, прямоугольная, симметричная'],
  [/^Z96\.10E1$/, 'legrabox', 'front-stabilizer', 'TANDEMBOX / LEGRABOX', 'Стабилизатор фасада / дна TANDEMBOX / LEGRABOX, EXPANDO'],
  [/^Z96\.00T1$/, 'legrabox', 'front-stabilizer', 'LEGRABOX', 'Стабилизатор фасада / дна LEGRABOX, EXPANDO T'],
  [/^ZRM\.0005$/, 'legrabox', 'rail-support', 'METAFILE', 'Опора релинга METAFILE для TANDEMBOX / METABOX'],
  [/^ZRM\.0003$/, 'legrabox', 'cap', 'METAFILE', 'Заглушка релинга METAFILE для TANDEMBOX / METABOX'],
  [/^ZSF\.1610\.04$/, 'legrabox', 'front-fixing', 'METABOX', 'Крепление фасада METABOX стандартное, под запрессовку, правое'],
  [/^ZSF\.1610\.05$/, 'legrabox', 'front-fixing', 'METABOX', 'Крепление фасада METABOX стандартное, под запрессовку, левое'],
  [/^ZSF\.1510\.04$/, 'legrabox', 'front-fixing', 'METABOX', 'Крепление фасада METABOX стандартное, на саморезы, правое'],
  [/^ZSF\.1510\.05$/, 'legrabox', 'front-fixing', 'METABOX', 'Крепление фасада METABOX стандартное, на саморезы, левое'],
  [/^ZSB\.0090\.01$/, 'legrabox', 'front-support', 'METABOX', 'Опорный уголок фасада METABOX для стандартных ящиков'],
  [/^ZSF\.340E\.M1$/, 'legrabox', 'front-fixing', 'TANDEMBOX', 'Крепление фасада TANDEMBOX SPACE CORNER, EXPANDO, комплект'],
  [/^ZSF\.345E\.D1$/, 'legrabox', 'front-fixing', 'TANDEMBOX', 'Крепление фасада TANDEMBOX SPACE CORNER, EXPANDO, комплект'],
  [/^ZSF\.39A2$/, 'legrabox', 'front-fixing', 'TANDEMBOX', 'Крепление фасада TANDEMBOX, INSERTA, симметричное'],
  [/^ZSF\.35A2$/, 'legrabox', 'front-fixing', 'TANDEMBOX', 'Крепление фасада TANDEMBOX, на саморезы, симметричное'],
  [/^ZST\.500BA$/, 'legrabox', 'stabilizer-set', 'TANDEMBOX', 'Боковой стабилизатор TANDEMBOX (крепится сверху), полное выдвижение'],
  [/^ZRG\.1046Z$/, 'legrabox', 'cross-rail', 'TANDEMBOX', 'Поперечный релинг TANDEMBOX для внутреннего выдвижного элемента, под распил'],
  [/^ZRG\.\d{3}RSIC$/, 'legrabox', 'gallery-rail', 'TANDEMBOX', 'Продольный релинг TANDEMBOX верхний, для высокого ящика'],
  [/^ZRF\.2200\.01$/, 'legrabox', 'gallery-connector', 'TANDEMBOX', 'Крепление релинга TANDEMBOX к фасаду в алюминиевой рамке'],
  [/^ZIF\.80M5$/, 'legrabox', 'handle', 'TANDEMBOX', 'Ручка внутреннего ящика TANDEMBOX'],
  [/^ZIF\.80M7$/, 'legrabox', 'handle', 'TANDEMBOX', 'Ручка с фиксатором внутреннего ящика TANDEMBOX'],
  [/^ZIF\.75D0\.US$/, 'legrabox', 'inner-front-bracket', 'TANDEMBOX', 'Держатели передней панели внутреннего высокого ящика TANDEMBOX с двумя продольными релингами, комплект'],
  [/^ZIF\.71M0$/, 'legrabox', 'inner-front-bracket', 'TANDEMBOX', 'Держатель передней панели внутреннего ящика TANDEMBOX'],
  [/^ZAA\.532C\.BT$/, 'legrabox', 'cap', 'TANDEMBOX', 'Заглушка TANDEMBOX прямоугольная, симметричная, с тиснением blum'],
  [/^ZHI\.533[BKMT]I\dA$/, 'legrabox', 'insert', 'ORGA-LINE', 'Набор лотков ORGA-LINE для столовых приборов (частичное заполнение) для деревянного ящика'],
  [/^ZHI\.533FI\dA$/, 'legrabox', 'insert', 'ORGA-LINE', 'Набор рамок ORGA-LINE для кухонных принадлежностей (частичное заполнение) для деревянного ящика'],
  [/^ZFZ\.38G0I$/, 'legrabox', 'spice-holder', 'ORGA-LINE', 'Держатель специй ORGA-LINE'],
  [/^ZC7G0P0I$/, 'legrabox', 'spice-holder', 'AMBIA-LINE', 'Держатель специй AMBIA-LINE'],
  [/^ZSZ\.02M0$/, 'legrabox', 'knife-holder', 'ORGA-LINE', 'Держатель ножей ORGA-LINE, 4 больших и 5 малых'],
  [/^ZC7M0200$/, 'legrabox', 'knife-holder', 'AMBIA-LINE', 'Держатель ножей AMBIA-LINE, 4 больших и 5 малых'],
  [/^ZRG\.1118Q$/, 'legrabox', 'cross-rail', 'ORGA-LINE', 'Поперечный релинг ORGA-LINE, под распил'],
  [/^ZSI\.020Q$/, 'legrabox', 'divider', 'ORGA-LINE', 'Поперечный разделитель ORGA-LINE двойной для ящика TANDEMBOX / TANDEM'],
  [/^ZSI\.010Q$/, 'legrabox', 'divider', 'ORGA-LINE', 'Поперечный разделитель ORGA-LINE одинарный для ящика TANDEMBOX / TANDEM'],
  [/^71M258E$/, 'hinge', 'hinge', 'CLIP', 'Петля CLIP 100°, накладная, чашка EXPANDO'],
  [/^177H3100E$/, 'plate', 'plate', 'Ответные планки', 'Ответная планка CLIP прямая, 0 мм, сталь, EXPANDO, регулировка высоты эксцентриком'],
  [/^174H7100I$/, 'plate', 'plate', 'Ответные планки', 'Ответная планка CLIP крестообразная, 0 мм, сталь, INSERTA, регулировка высоты эксцентриком']
];
/** Batch 4 (bl5): the same columns as B3. The locking devices, sockets and spacers of the runners are `legrabox` too (parts of the drawer systems); the type `runner` holds only the runners. */
const B4 = [
  [/^578\.\d{4}B$/, 'runner', 'cabinet-profile', 'TANDEMBOX', 'Направляющая (корпусный профиль) TANDEMBOX BLUMOTION'],
  [/^554H\d{4}B01$/, 'runner', 'runner', 'TANDEM', 'Направляющая TANDEM BLUMOTION 554H, частичное выдвижение, под замок'],
  [/^563F2290B10$/, 'runner', 'runner', 'TANDEM', 'Направляющая TANDEM plus BLUMOTION 563F, полное выдвижение, под замок, для ящика из плиты 17–19 мм'],
  [/^563[FH]?\.?\d{4}B(10)?$/, 'runner', 'runner', 'TANDEM', 'Направляющая TANDEM plus BLUMOTION #, полное выдвижение, под замок'],
  [/^763H?\.?\d{4}S$/, 'runner', 'runner', 'MOVENTO', 'Направляющая MOVENTO BLUMOTION S #, полное выдвижение, под замок'],
  [/^769\.\d{4}S$/, 'runner', 'runner', 'MOVENTO', 'Направляющая MOVENTO BLUMOTION S #, полное выдвижение, под замок'],
  [/^769R5330S$/, 'runner', 'runner', 'MOVENTO', 'Направляющая MOVENTO BLUMOTION S #, полное выдвижение, с замком, крепление снизу'],
  [/^769R5337SF$/, 'runner', 'runner', 'MOVENTO', 'Пара направляющих MOVENTO BLUMOTION S # с замками, полное выдвижение, крепление снизу'],
  [/^378M\d{4}SA$/, 'legrabox', 'side', 'TANDEMBOX', 'Царга (боковина ящика) TANDEMBOX antaro / intivo'],
  [/^Z31L1036A$/, 'legrabox', 'front-piece', 'TANDEMBOX', 'Передняя панель внутреннего ящика TANDEMBOX с поперечным релингом, без паза, под распил'],
  [/^Z30D000SL$/, 'legrabox', 'back-bracket', 'TANDEMBOX', 'Держатель задней стенки TANDEMBOX'],
  [/^Z30B000S\.04$/, 'legrabox', 'back-bracket', 'TANDEMBOX', 'Держатель задней стенки TANDEMBOX'],
  [/^ZSI\.\d{3}MI3$/, 'legrabox', 'insert', 'ORGA-LINE', 'Набор лотков и рамок ORGA-LINE для мелочей для ящика TANDEMBOX'],
  [/^ZSI\.\d{3}BI1N$/, 'legrabox', 'insert', 'ORGA-LINE', 'Набор лотков ORGA-LINE для мелочей для ящика TANDEMBOX'],
  [/^ZSI\.\d{3}[BK]I\dA$/, 'legrabox', 'insert', 'ORGA-LINE', 'Набор лотков ORGA-LINE для столовых приборов для ящика TANDEMBOX'],
  [/^ZSI\.\d{3}FI\d$/, 'legrabox', 'insert', 'ORGA-LINE', 'Набор рамок ORGA-LINE для кухонных принадлежностей (частичное заполнение) для ящика TANDEMBOX'],
  [/^ZSI\.010SI$/, 'legrabox', 'tray', 'ORGA-LINE', 'Лоток ORGA-LINE одинарный для ящика TANDEMBOX / TANDEM'],
  [/^ZSI\.020SI$/, 'legrabox', 'tray', 'ORGA-LINE', 'Лоток ORGA-LINE двойной для ящика TANDEMBOX / TANDEM'],
  [/^ZSI\.030SI$/, 'legrabox', 'tray', 'ORGA-LINE', 'Лоток ORGA-LINE тройной для ящика TANDEMBOX / TANDEM'],
  [/^ZRU\.01E0$/, 'legrabox', 'gallery-connector', 'ORGA-LINE', 'Соединитель поперечного релинга ORGA-LINE для TANDEMBOX'],
  [/^Z43H100S\.01$/, 'legrabox', 'divider', 'ORGA-LINE', 'Боковой разделитель ORGA-LINE для высокого ящика TANDEMBOX'],
  [/^Z40H1077A$/, 'legrabox', 'divider', 'ORGA-LINE', 'Профиль поперечного разделителя ORGA-LINE для высокого ящика TANDEMBOX, алюминий'],
  [/^Z40H000A$/, 'legrabox', 'divider-connector', 'ORGA-LINE', 'Пружинный соединитель разделителя ORGA-LINE для высокого ящика TANDEMBOX'],
  [/^ZHI\.533SS65$/, 'legrabox', 'divider-rail', 'ORGA-LINE', 'Внутренняя боковая рейка ORGA-LINE под поперечный разделитель для деревянного ящика TANDEM'],
  [/^295H5750$/, 'legrabox', 'shelf-lock', 'TANDEM / MOVENTO', 'Фиксатор выдвижной полки TANDEM / MOVENTO серии H для корпуса с рамой, комплект'],
  [/^T51\.1700\.23$/, 'legrabox', 'lock', 'TANDEM', 'Замки TANDEM, правый + левый'],
  [/^T51\.1700\.04$/, 'legrabox', 'lock', 'TANDEM', 'Замок TANDEM правый'],
  [/^T51\.1801$/, 'legrabox', 'lock', 'TANDEM', 'Замок TANDEM левый'],
  [/^T51\.1801\.20$/, 'legrabox', 'lock', 'TANDEM', 'Замок TANDEM правый, с вертикальным креплением'],
  [/^T51\.1901\.PS$/, 'legrabox', 'lock', 'TANDEM', 'Замок TANDEM с регулировкой по высоте, глубине и ширине'],
  [/^T51\.1901\.20$/, 'legrabox', 'lock', 'TANDEM', 'Замок TANDEM 563 / 569 с регулировкой по ширине, с вертикальным креплением'],
  [/^T51\.0801\.20$/, 'legrabox', 'lock', 'TANDEM', 'Замок TANDEM правый для узких ящиков, утопление дна 1/2 дюйма'],
  [/^T51\.7601$/, 'legrabox', 'lock', 'MOVENTO', 'Замок MOVENTO правый, с регулировкой по ширине'],
  [/^T51\.7601\.20$/, 'legrabox', 'lock', 'MOVENTO', 'Замок MOVENTO 763 / 769 правый, с регулировкой по ширине, с вертикальным креплением'],
  [/^T51\.0501\.20$/, 'legrabox', 'lock', 'MOVENTO', 'Замок MOVENTO 763 / 769 правый для узких ящиков, с вертикальным креплением, утопление дна 1/2 дюйма'],
  [/^298\.7600$/, 'legrabox', 'depth-adjust', 'MOVENTO', 'POSISTOP и регулировка по глубине для замка MOVENTO'],
  [/^T51\.7000\.01$/, 'legrabox', 'rear-block', 'MOVENTO / TANDEM', 'Задний держатель MOVENTO / TANDEM, симметричный'],
  [/^295\.3700\.2[12]$/, 'legrabox', 'rear-socket', 'TANDEM', 'Задний кронштейн направляющей TANDEM 562H / 562F'],
  [/^295\.3550\.01$/, 'legrabox', 'rear-socket', 'TANDEM', 'Задний кронштейн направляющей TANDEM 552H / 562H'],
  [/^T59\.3570$/, 'legrabox', 'spacer', 'TANDEM', 'Проставка под направляющую TANDEM, на саморезы, толщина 25 мм'],
  [/^ZST\.686TU01$/, 'legrabox', 'stabilizer-set', 'TANDEM', 'Набор бокового стабилизатора TANDEM, длина ящика 9–27 дюймов, корпус до 54 1/2 дюйма, под распил'],
  [/^ZS7M686MU$/, 'legrabox', 'stabilizer-set', 'MOVENTO', 'Набор бокового стабилизатора MOVENTO, полное выдвижение, под распил'],
  [/^79T9990B37$/, 'hinge', 'hinge', 'CLIP top', 'Петля CLIP top 95° под фальшпанель, накладная, с пружиной, чашка INSERTA, отступ 37 мм'],
  [/^79T9590B$/, 'hinge', 'hinge', 'CLIP top', 'Петля CLIP top 95° под фальшпанель, вкладная, чашка INSERTA'],
  [/^79T9580$/, 'hinge', 'hinge', 'CLIP top', 'Петля CLIP top 95° под фальшпанель, вкладная, чашка под запрессовку'],
  [/^79T9550$/, 'hinge', 'hinge', 'CLIP top', 'Петля CLIP top 95° под фальшпанель, вкладная, чашка на саморезы'],
  [/^79T8530$/, 'hinge', 'hinge', 'CLIP top', 'Петля CLIP top 60° для складных дверей угловых шкафов, с пружиной, чашка под запрессовку'],
  [/^79T8500$/, 'hinge', 'hinge', 'CLIP top', 'Петля CLIP top 60° для складных дверей угловых шкафов, чашка на саморезы'],
  [/^79T5590B$/, 'hinge', 'hinge', 'CLIP top', 'Петля CLIP top 110° угловая +45°, с пружиной, чашка INSERTA'],
  [/^79T5580$/, 'hinge', 'hinge', 'CLIP top', 'Петля CLIP top 110° угловая +45°, с пружиной, чашка под запрессовку'],
  [/^79T5550$/, 'hinge', 'hinge', 'CLIP top', 'Петля CLIP top 110° угловая +45°, с пружиной, чашка на саморезы'],
  [/^79A9698BT$/, 'hinge', 'hinge', 'CLIP top', 'Петля CLIP top угловая 45° I, полунакладная, чашка INSERTA'],
  [/^79A9596BT1$/, 'hinge', 'hinge', 'CLIP top', 'Петля CLIP top угловая 30° II, накладная, чашка INSERTA'],
  [/^79A9595BT$/, 'hinge', 'hinge', 'CLIP top', 'Петля CLIP top угловая 20° II, накладная, чашка INSERTA'],
  [/^79A9496BT$/, 'hinge', 'hinge', 'CLIP top', 'Петля CLIP top угловая 30° III, максимальное наложение, чашка INSERTA'],
  [/^79A9494BT$/, 'hinge', 'hinge', 'CLIP top', 'Петля CLIP top угловая 15° III, максимальное наложение, чашка INSERTA'],
  [/^79A5493BT$/, 'hinge', 'hinge', 'CLIP top', 'Петля CLIP top угловая −15° III, максимальное наложение, чашка INSERTA'],
  [/^79A5491BT$/, 'hinge', 'hinge', 'CLIP top', 'Петля CLIP top угловая −30° III, максимальное наложение, чашка INSERTA']
];
const b4Of = art => B4.find(r => r[0].test(art));
const b3Of = art => B3.find(r => r[0].test(art)) || b4Of(art);
/**
 * Facts of a CLIP top hinge of batch 4 from the description of Blum: the opening angle, the angle of the front to the side panel (`frontAngle`, «angled hinge -15° III»), the overlay, the
 * fixing of the cup. No `frame`: the program does not choose these hinges for a door by itself.
 * @param {string} d description of Blum
 * @returns {object} meta fields
 */
function hingeMeta(d) {
  const front = d.match(/angled hinge (-?\d+)°|\+ (\d+)° diagonal/),
    open = d.match(/CLIP top (\d+)°|(?:corner|bi-fold) hinge (\d+)°/);
  return {
    ...(open ? { angle: +(open[1] || open[2]) } : {}),
    ...(front ? { frontAngle: +(front[1] || front[2]) } : {}),
    ...(/max\. overlay/.test(d) ? { overlay: 'максимальная' } : /half overlay/.test(d) ? { overlay: 'полунакладная' } : /inset/.test(d) ? { overlay: 'вкладная' } : /overlay/.test(d) ? { overlay: 'накладная' } : {}),
    ...(/INSERTA/.test(d) ? { fix: 'inserta' } : /press-in/.test(d) ? { fix: 'press' } : /screw-on/.test(d) ? { fix: 'screw' } : {})
  };
}
/** Facts of the hinge and the plates of batch 3 from the description of Blum (no `frame`: the program does not choose them for a door by itself). */
const B3_META = {
  '71M258E': { angle: 100, overlay: 'накладная', fix: 'expando' },
  '177H3100E': { lift: 0, fix: 'expando' },
  '174H7100I': { lift: 0, fix: 'inserta' },
  T60H4570: { sameFileAs: 'T60H4540' },
  // bl5: the second line of the description of Blum (lines of attributes) gives the angle and the cup
  '79T8530': { angle: 60, fix: 'press' },
  '79T9990B37': { setback: 37 },
  'T59.3570': { thickness: 25 },
  '769R5337SF': { pair: true }
};
/**
 * Title and numbers of a model of batch 3 by the description of Blum: the height (letter, mm), the load, NL or its range, the width, CW, the length, the TIP-ON type, the weight of a drawer.
 * @param {string} base Russian title of the table B3
 * @param {string} desc description of Blum ('MERIVOBOX drawer side, height M (91 mm), NL=600 mm')
 * @returns {{title:string,meta:object}} title with the numbers and meta fields (`heightLetter`, `height`, `load`, `nl` or `nlRange`, `width`, `cw`, `length`, `tipType`, `weight`)
 */
function b3Title(base, desc) {
  const m = re => desc.match(re),
    h = m(/height ([A-Z])\b(?!\/)(?: \((\d+) ?mm\))?/i),
    kg = m(/(?:profile|ext\.|extension for wooden drawer), (\d+) kg/),
    nl = m(/NL=(\d+)(?:-(\d+))?/),
    w = m(/width=([\d.]+)/),
    cw = m(/CW=(\d+)/),
    len = m(/length=([\d.]+)/i),
    tt = m(/Type ([A-Z]\d)/),
    wt = m(/weight of the drawer=(\d+)-(\d+) kg/),
    ru = s => String(s).replace('.', ',');
  return {
    title: [
      base,
      h ? 'высота ' + h[1] + (h[2] ? ' (' + h[2] + ' мм)' : '') : '',
      tt ? 'тип ' + tt[1] : '',
      kg ? kg[1] + ' кг' : '',
      nl ? 'NL ' + (nl[2] ? nl[1] + '–' + nl[2] : nl[1]) + ' мм' : '',
      w ? 'ширина ' + ru(w[1]) + ' мм' : '',
      cw ? 'CW до ' + cw[1] + ' мм' : '',
      len ? 'длина ' + ru(len[1]) + ' мм' : '',
      wt ? 'вес ящика ' + wt[1] + '–' + wt[2] + ' кг' : ''
    ]
      .filter(Boolean)
      .join(', '),
    meta: {
      ...(h ? { heightLetter: h[1] } : {}),
      ...(h && h[2] ? { height: +h[2] } : {}),
      ...(kg ? { load: +kg[1] } : {}),
      ...(nl ? (nl[2] ? { nlRange: [+nl[1], +nl[2]] } : { nl: +nl[1] }) : {}),
      ...(w ? { width: +w[1] } : {}),
      ...(cw ? { cw: +cw[1] } : {}),
      ...(len ? { length: +len[1] } : {}),
      ...(tt ? { tipType: tt[1] } : {}),
      ...(wt ? { weight: [+wt[1], +wt[2]] } : {})
    }
  };
}
/** Rules of the type and the kind by the article / the description of Blum (first match wins): [regexp, type, kind, Russian title]. */
const KINDS = [
  [/^(ZI7|ZS4)/, 'legrabox', null, null], // kind and title by the article, see LEG
  // batch 2, the tail of the list (bl3): accessories of LEGRABOX by the article; the title is the base below + the numbers of the description (accTitle)
  [/^ZA7/, 'legrabox', 'cap', 'Заглушка LEGRABOX внутренняя, высота N, прямоугольная, с углублением'],
  [/^ZV7/, 'legrabox', 'front-piece', 'Передняя панель LEGRABOX для внутреннего ящика / внутреннего выдвижного элемента с поперечным рейлингом, под распил'],
  [/^ZS7/, 'legrabox', 'stabilizer-set', 'Набор бокового стабилизатора LEGRABOX, полное выдвижение, под распил'],
  [/^ZC7U10F0$/, 'legrabox', 'divider', 'Боковой разделитель AMBIA-LINE для поперечного рейлинга LEGRABOX'],
  [/^ZC7U10E0$/, 'legrabox', 'gallery-connector', 'Соединитель поперечного рейлинга AMBIA-LINE для LEGRABOX'],
  [/^ZC7S\d{3}RS1$/, 'legrabox', 'insert', 'Лоток AMBIA-LINE для кухонных принадлежностей (узкий) для ящика LEGRABOX, сталь'],
  [/^ZC7S\d{3}RS2$/, 'legrabox', 'insert', 'Лоток AMBIA-LINE для кухонных принадлежностей (широкий) для ящика LEGRABOX, сталь'],
  [/^ZC7S\d{3}BS3$/, 'legrabox', 'insert', 'Лоток AMBIA-LINE для столовых приборов для ящика LEGRABOX, нейлон / сталь'],
  [/^ZC7Q020SS$/, 'legrabox', 'divider', 'Поперечный разделитель AMBIA-LINE широкий для ящика LEGRABOX'],
  [/^ZC7Q010SS$/, 'legrabox', 'divider', 'Поперечный разделитель AMBIA-LINE узкий для ящика LEGRABOX'],
  [/^ZC7Q0P0FS$/, 'legrabox', 'divider', 'Поперечный разделитель AMBIA-LINE регулируемый для глубокого ящика LEGRABOX (к ZC7F400RSP)'],
  [/^ZC7F\d{3}RSP$/, 'legrabox', 'insert', 'Рамка-разделитель AMBIA-LINE для ящика LEGRABOX, сталь'],
  [/^ZC7A0P0C$/, 'legrabox', 'adapter-plate', 'Адаптерная пластина AMBIA-LINE для глубокого ящика LEGRABOX высоты C, сталь'],
  [/^T60L7340$/, 'tipon', 'tipon-set', 'Набор TIP-ON BLUMOTION (блок + толкатель + адаптер) для LEGRABOX / MOVENTO, тип L1, правый + левый'],
  [/^LEGRABOX pure .*drawer/i, 'legrabox', 'drawer-set', null], // batch 2 (bl2): the hardware set of a drawer, the title is made from the description, see legTitle
  [/SERVO-DRIVE switch/i, 'lift', 'servo-switch', 'Выключатель SERVO-DRIVE'],
  [/SERVO-DRIVE for AVENTOS drive unit/i, 'lift', 'servo-drive', 'Привод SERVO-DRIVE для AVENTOS'],
  [/cover cap/i, 'liftfix', 'cap', 'Заглушка (крышка)'],
  [/angle restriction clip/i, 'liftfix', 'clip', 'Ограничитель угла'],
  [/adapter plate/i, 'liftfix', 'adapter-plate', 'Адаптерная планка'],
  [/narrow aluminum hardware set/i, 'liftfix', 'set', 'Комплект для узких алюминиевых рамок'],
  [/mounting bracket|front fixing bracket/i, 'liftfix', 'bracket', 'Кронштейн'],
  [/mounting plate/i, 'liftfix', 'plate', 'Монтажная планка'],
  [/stabili[sz]er|length adapter|connector set/i, 'lift', 'stabilizer', 'Стабилизатор (деталь)'],
  [/center hinge/i, 'lift', 'hinge', 'Петля CLIP top для AVENTOS'],
  [/lift mechanism/i, 'lift', 'mechanism', 'Подъёмный механизм'],
  [/telescopic arm|arm assembly|lever/i, 'lift', 'arm', 'Рычаг (плечо)']
];
const LEG = {
  'ZI7.0M07': ['latch', 'Фиксатор внутреннего ящика LEGRABOX / MERIVOBOX-45X'],
  'ZS4.400MU': ['stabilizer', 'Боковой стабилизатор LEGRABOX / MERIVOBOX / MOVENTO']
};

/**
 * Russian title and numbers of a LEGRABOX drawer set by the description of Blum ('LEGRABOX pure with BLUMOTION/for TIP-ON BLUMOTION, deep drawer, height F (241 mm), 70 kg, NL=650 mm').
 * @param {string} desc description of Blum
 * @returns {{title:string,meta:object}} title and meta fields (`height` letter and mm, `load` kg, `nl` mm, `deep`)
 */
function legTitle(desc) {
  const h = desc.match(/height ([A-Z]) \(([\d.]+) mm\)/),
    kg = desc.match(/(\d+) kg/),
    nl = desc.match(/NL=(\d+)/),
    deep = /deep drawer/i.test(desc);
  return {
    title: `Набор выдвижного ящика LEGRABOX pure BLUMOTION${deep ? ' (глубокий)' : ''}${h ? ', высота ' + h[1] + ' (' + h[2] + ' мм)' : ''}${kg ? ', ' + kg[1] + ' кг' : ''}${nl ? ', NL ' + nl[1] + ' мм' : ''}`,
    meta: { ...(h ? { heightLetter: h[1], height: +h[2] } : {}), ...(kg ? { load: +kg[1] } : {}), ...(nl ? { nl: +nl[1] } : {}), ...(deep ? { deep: true } : {}) }
  };
}
/**
 * Title and numbers of an accessory of LEGRABOX (bl3) by the description of Blum: NL, the range of NL, the width, CW, the compartments of a flatware insert, the weight of a drawer.
 * @param {string} base Russian title of the rule (KINDS)
 * @param {string} desc description of Blum ('AMBIA-LINE utensil insert (narrow) for LEGRABOX drawer, steel, NL=550 mm, width=100 mm')
 * @returns {{title:string,meta:object}} title with the numbers and meta fields (`nl` or `nlRange`, `width`, `cw`, `compartments`, `weight`)
 */
function accTitle(base, desc) {
  const nl = desc.match(/NL=(\d+)(?:-(\d+))?/),
    w = desc.match(/width=(\d+)/),
    cw = desc.match(/CW=(\d+)/),
    cc = desc.match(/(\d+) cutlery compartments/),
    kg = desc.match(/weight of the drawer=(\d+)-(\d+) kg/);
  const meta = {
    ...(nl && !nl[2] ? { nl: +nl[1] } : {}),
    ...(nl && nl[2] ? { nlRange: [+nl[1], +nl[2]] } : {}),
    ...(w ? { width: +w[1] } : {}),
    ...(cw ? { cw: +cw[1] } : {}),
    ...(cc ? { compartments: +cc[1] } : {}),
    ...(kg ? { weight: [+kg[1], +kg[2]] } : {})
  };
  const add = [
    cc ? cc[1] + ' отделений' : '',
    nl ? 'NL ' + (nl[2] ? nl[1] + '–' + nl[2] : nl[1]) + ' мм' : '',
    w ? 'ширина ' + w[1] + ' мм' : '',
    cw ? 'CW ' + cw[1] + ' мм' : '',
    kg ? 'вес ящика ' + kg[1] + '–' + kg[2] + ' кг' : ''
  ].filter(Boolean);
  return { title: base + (add.length ? ', ' + add.join(', ') : ''), meta };
}
/** Articles not taken from the folder of the batch: the file of 3D Warehouse is another item (checked by the geometry, bl3). */
const SKIP = {
  '770K40S0S': 'файл 3D Warehouse — другой набор: боковой профиль 177,7 × 263,5 мм (высота C, NL 270; те же 38 916 треугольников, что у 770C27S0S), а по описанию K (128,5 мм), NL 400',
  // bl4
  'ZHI.533TI5A': 'файл 3D Warehouse побайтно равен ZHI.533TI4A: ширина 420,9 мм, а по описанию 477',
  'ZS4.650MU': 'файл 3D Warehouse побайтно равен ZS4.400MU (уже в библиотеке): зубчатая рейка 410 мм, а по описанию NL 650',
  // bl5
  'ZSI.500FI1': 'файл 3D Warehouse — та же геометрия, что у ZSI.550FI1: длина 524 мм, а у наборов NL 500 — 474',
  'T51.1400': 'на 3D Warehouse только COLLADA (.dae), glb нет',
  '79A9498BT': 'на 3D Warehouse только COLLADA (.dae), glb нет'
};
/** Reads a text file; model.obj may be packed as model.obj.gz. */
const readText = f => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : zlib.gunzipSync(fs.readFileSync(f + '.gz')).toString('utf8'));
/** Id of the model by the article: lower case, dots to dashes (as blum-z10a3000-04). */
const idOf = art => 'blum-' + art.toLowerCase().replace(/[^a-z0-9]+/g, '-');
/** The rule of an article by its description. */
const ruleOf = (art, desc) => {
  const b = b3Of(art);
  return b ? [b[0], b[1], b[2], b[4]] : KINDS.find(r => r[0].test(art) || r[0].test(desc));
};
/** Series from the description ('AVENTOS HL top', 'AVENTOS HS/HL/HK', …). */
function seriesOf(d) {
  if (/^SERVO-DRIVE/i.test(d)) return 'SERVO-DRIVE';
  const m = d.match(/AVENTOS ([A-Za-z/-]+(?: top)?)/);
  return m ? 'AVENTOS ' + m[1] : 'AVENTOS';
}
/** Size (mm, axes of the file) and the number of triangles of an OBJ in metres. */
function geom(txt) {
  const lo = [1e9, 1e9, 1e9],
    hi = [-1e9, -1e9, -1e9];
  let tris = 0;
  for (const l of txt.split('\n')) {
    if (l.startsWith('v ')) {
      const a = l.split(/\s+/).slice(1, 4).map(Number);
      for (let i = 0; i < 3; i++) (lo[i] = Math.min(lo[i], a[i])), (hi[i] = Math.max(hi[i], a[i]));
    } else if (l.startsWith('f ')) tris += l.trim().split(/\s+/).length - 3;
  }
  return { size: hi.map((h, i) => Math.round((h - lo[i]) * 10000) / 10), tris, lo: lo.map(v => v * 1000), hi: hi.map(v => v * 1000) };
}
/**
 * Groups of a model: connected pieces (welded by 0.05 mm) whose boxes are closer than `near` (6 mm) are one group; a set exported as exploded pieces (the HK-S sets, the levers of HL top with
 * their stabilizer parts) falls into one group per piece. Coordinates — the axes of the file, mm (after the units).
 * @returns {{lo:number[],hi:number[],n:number,mats:string[]}[]} groups, sorted by x, then y
 */
function groupsOf(txt, kf, near = 6) {
  const V = [],
    T = [];
  let m = '';
  for (const l of txt.split('\n')) {
    const a = l.trim().split(/\s+/);
    if (a[0] === 'v') V.push([+a[1] * 1000 * kf, +a[2] * 1000 * kf, +a[3] * 1000 * kf]);
    else if (a[0] === 'usemtl') m = a[1];
    else if (a[0] === 'f') {
      const ix = a.slice(1).map(s => parseInt(s, 10) - 1);
      for (let q = 1; q + 1 < ix.length; q++) T.push({ m, v: [ix[0], ix[q], ix[q + 1]] });
    }
  }
  const id = new Map(),
    par = [];
  const vid = i => {
    const k = V[i].map(x => Math.round(x * 20)).join();
    if (!id.has(k)) (id.set(k, par.length), par.push(par.length));
    return id.get(k);
  };
  const find = (P, x) => {
    while (P[x] !== x) x = P[x] = P[P[x]];
    return x;
  };
  const tw = T.map(t => t.v.map(vid));
  for (const w of tw) for (const q of w) par[find(par, q)] = find(par, w[0]);
  const cs = new Map();
  T.forEach((t, i) => {
    const r = find(par, tw[i][0]);
    if (!cs.has(r)) cs.set(r, { lo: [1e9, 1e9, 1e9], hi: [-1e9, -1e9, -1e9], n: 0, mats: new Set() });
    const c = cs.get(r);
    c.n++;
    c.mats.add(t.m);
    for (const vi of t.v)
      for (let a = 0; a < 3; a++) (c.lo[a] = Math.min(c.lo[a], V[vi][a])), (c.hi[a] = Math.max(c.hi[a], V[vi][a]));
  });
  const L = [...cs.values()],
    g = L.map((_, i) => i);
  const gap = (a, b) => Math.max(...[0, 1, 2].map(i => Math.max(a.lo[i] - b.hi[i], b.lo[i] - a.hi[i], 0)));
  for (let i = 0; i < L.length; i++) for (let q = i + 1; q < L.length; q++) if (gap(L[i], L[q]) < near) g[find(g, i)] = find(g, q);
  const G = new Map();
  L.forEach((c, i) => {
    const r = find(g, i);
    if (!G.has(r)) G.set(r, { lo: [1e9, 1e9, 1e9], hi: [-1e9, -1e9, -1e9], n: 0, mats: new Set() });
    const h = G.get(r);
    h.n += c.n;
    c.mats.forEach(x => h.mats.add(x));
    for (let a = 0; a < 3; a++) (h.lo[a] = Math.min(h.lo[a], c.lo[a])), (h.hi[a] = Math.max(h.hi[a], c.hi[a]));
  });
  return [...G.values()]
    .map(h => ({ lo: h.lo, hi: h.hi, n: h.n, mats: [...h.mats].sort() }))
    .sort((a, b) => a.lo[0] - b.lo[0] || a.lo[1] - b.lo[1]);
}
/**
 * Name of a group by the article and the signature of the group (material, faces, size). A name comes from the catalogue (the content of the set: КБ «Blum — подъёмные механизмы AVENTOS») or from a
 * standalone model of the batch whose faces and size equal the group (22Q0002 — 488 faces 17 × 20 × 20); what the catalogue does not tell is «уточнить».
 * @returns {[string,string]|null} [id, tag] or null: the model is one piece
 */
function nameOf(art, g) {
  const sz = g.hi.map((h, i) => h - g.lo[i]),
    big = Math.max(...sz),
    has = re => g.mats.some(m => re.test(m));
  if (/^20K2[BCE]00/.test(art)) {
    if (has(/zincplated|^_auto_1$/)) return ['mech', 'Силовой механизм'];
    if (has(/DeepGrey/)) return ['cap', 'Заглушка'];
    if (has(/Stainless/)) return ['logo', 'Элемент брендинга Blum'];
    return big > 60 ? ['cap', 'Заглушка (крышка механизма)'] : ['logo', 'Элемент брендинга Blum'];
  }
  if (/^22L3(2|5|8|9)00$/.test(art)) {
    if (has(/ral9005|dunkelgrau/)) return ['lever', 'Рычаг'];
    if (g.n === 488) return ['stabadapt', 'Адаптер стабилизатора (как 22Q0002)'];
    if (g.n === 788) return ['stablen', 'Компенсатор длины стабилизатора (как 22Q0004)'];
    return ['stabpart', 'Деталь стабилизатора, 90 мм (название по каталогу — уточнить)'];
  }
  if (/^77[03][A-Z]\d{2}S0[SI]$/.test(art)) {
    // LEGRABOX drawer set exported as exploded pieces (file axes: X across, Y up, Z depth): 2 side profiles, 2 runners, 2 rear fixings, 2 (or 3) front fixings; names by size
    const [x, y, z] = [0, 1, 2].map(i => g.hi[i] - g.lo[i]);
    if (g.n > 4000 && z > 250) {
      if (y < 55) return ['runner', 'Направляющая (рельс, по геометрии)'];
      // bl3: in 773C50S0S / 773C50S0I the rear fixing touches the runner (their boxes overlap, the 6 mm rule makes one group): the runner (62.4 wide) with the fixing is one part
      if (x < 64) return ['runnerfix', 'Направляющая с задним фиксатором (в файле касаются — одна часть, по геометрии)'];
      return ['side', 'Боковой профиль ящика (по геометрии)'];
    }
    if (x <= 12 && z <= 35) return ['frontfix', 'Передний фиксатор фасада (по геометрии, название по каталогу — уточнить)'];
    if (x <= 20 && z <= 20) return ['rearfix', 'Задний крюк / фиксатор (по геометрии, название по каталогу — уточнить)'];
    return null;
  }
  const b3 = b3Of(art);
  if (b3) {
    const side = ' (правая / левая — уточнить)';
    // bl5
    if (art === '295H5750') return big > 100 ? ['lock', 'Фиксатор полки (правый / левый — уточнить)'] : ['strike', 'Деталь 8 × 16 × 64 мм (название по каталогу — уточнить)'];
    if (art === 'T51.1700.23') return ['lock', 'Замок (правый / левый — уточнить)'];
    if (art === 'ZS7M686MU') return big > 1000 ? ['rod', 'Поперечный вал стабилизатора (по геометрии)'] : ['rack', 'Зубчатая рейка с пластинами (по геометрии)'];
    if (b3[2] === 'cabinet-profile') return ['runner', 'Направляющая' + side];
    if (b3[2] === 'side') return ['side', 'Царга' + side];
    if (b3[2] === 'boxcap') return ['boxcap', 'Накладка BOXCAP' + side];
    if (b3[2] === 'boxcover') return ['cover', `Деталь BOXCOVER высотой ${sz[1] > 102 ? 104 : 101} мм (передний / задний, правый / левый — уточнить)`];
    if (/^ZR4\.\d{3}RS/.test(art)) return ['rail', 'Продольный релинг' + side];
    if (b3[2] === 'back-bracket') return ['backfix', 'Держатель задней стенки (правый / левый — уточнить)'];
    if (b3[2] === 'tipon-set') {
      if (g.n === 380) return ['adapter', 'Адаптер вала синхронизации (как T60.000D)'];
      if (g.n === 572) return ['trigger', 'Толкатель (по составу набора: блок, толкатель, адаптер)'];
      return ['unit', 'Блок TIP-ON BLUMOTION'];
    }
    if (/^ZI4|^ZIF\.75/.test(art)) {
      if (big > 100) return ['holder', 'Держатель передней панели (правый / левый — уточнить)'];
      if (big < 21) return ['latch', 'Фиксатор'];
      return art === 'ZI4.2ES1' ? ['cap', 'Внутренняя заглушка'] : ['clip', 'Деталь 36 × 9 × 12 мм (название по каталогу — уточнить)'];
    }
    if (/^ZSF\.34/.test(art)) {
      if (big > 90 && has(/_auto_[34]/)) return ['corner', 'Угловое крепление фасада'];
      return big > 60 ? ['cover', 'Профиль (название по каталогу — уточнить)'] : ['angle', 'Уголок (название по каталогу — уточнить)'];
    }
    return null;
  }
  if (art === '22Q080Z') {
    if (g.n === 936) return ['connector', 'Соединитель Ø20 (цинк)'];
    if (g.n === 822) return ['holder', 'Держатель стабилизатора (как 22Q0007)'];
    if (g.n === 488) return ['stabadapt', 'Адаптер стабилизатора (как 22Q0002)'];
    return ['stabpart', 'Деталь стабилизатора, 90 мм (название по каталогу — уточнить)'];
  }
  if (art === '22L6001') return ['bracket', 'Кронштейн корпуса'];
  if (art === '24K8000') return g.n > 1000 ? ['cap', 'Заглушка'] : ['logo', 'Элемент брендинга Blum'];
  if (art === '78Z5530T28') {
    if (g.n === 5730) return ['plate', 'Ответная планка 177H3100 (по составу комплекта)'];
    if (g.n === 3411) return ['platem', 'Ответная планка средней петли (по составу комплекта)'];
    if (g.n === 8740) return ['hinge', 'Петля CLIP top 120° (по составу комплекта)'];
    return ['hingem', 'Средняя петля CLIP top (по составу комплекта)'];
  }
  if (art === '78Z550ATA6') return ['item', 'Деталь комплекта (название по каталогу — уточнить)'];
  return null;
}
/** parts[] of model.json for a model exported as several pieces (select.box — the box of a group in the axes of the file, mm); [] for a model of one piece. */
function partsOf(art, txt, kf) {
  // ZI4.0MS1: a small clip lies 4.7 mm from the bracket — with the usual 6 mm they would be one group
  const gs = groupsOf(txt, kf, art === 'ZI4.0MS1' ? 2 : 6),
    named = gs.map(g => ({ g, nm: nameOf(art, g) }));
  if (gs.length < 2 || named.some(x => !x.nm)) return [];
  const cnt = {};
  for (const x of named) cnt[x.nm[0]] = (cnt[x.nm[0]] || 0) + 1;
  const seen = {};
  return named.map(({ g, nm }) => {
    seen[nm[0]] = (seen[nm[0]] || 0) + 1;
    const r = v => Math.round(v * 10) / 10;
    return {
      id: cnt[nm[0]] > 1 ? nm[0] + seen[nm[0]] : nm[0],
      tag: `Blum ${art} ${nm[1]}`,
      select: { box: [r(g.lo[0] - 0.5), r(g.hi[0] + 0.5), r(g.lo[1] - 0.5), r(g.hi[1] + 0.5), r(g.lo[2] - 0.5), r(g.hi[2] + 0.5)] }
    };
  });
}
/** Materials of model.mtl: name → '#rrggbb'. */
function mats(txt) {
  const M = {};
  let cur = null;
  for (const l of txt.split('\n')) {
    const a = l.trim().split(/\s+/);
    if (a[0] === 'newmtl') cur = a[1];
    else if (cur && a[0] === 'Kd') M[cur] = '#' + [1, 2, 3].map(i => Math.round(+a[i] * 255).toString(16).padStart(2, '0')).join('');
  }
  return M;
}
/** model.json of an article from source.txt (NAME.txt of the folder), model.mtl and model.obj.gz. */
function build(dir, art) {
  const lines = fs
    .readFileSync(path.join(dir, 'source.txt'), 'utf8')
    .split('\n')
    .map(s => s.trim())
    .filter(Boolean);
  const desc = lines[1],
    srcLine = lines.find(l => l.startsWith('source:')) || '',
    url = (srcLine.match(/(3dwarehouse\.sketchup\.com\/model\/[0-9a-f-]+)/) || [])[1];
  const attrs = lines.slice(2).filter(l => !l.startsWith('source:'));
  const rule = ruleOf(art, desc);
  if (!rule) throw new Error('no rule for ' + art + ': ' + desc);
  let [, type, kind, title] = rule;
  let legMeta = {};
  const b3 = b3Of(art);
  if (b3) {
    ({ title, meta: legMeta } = b3Title(title.replace('#', art.match(/^\d+[A-Z]?/)?.[0] || ''), desc));
    Object.assign(legMeta, b4Of(art) && type === 'hinge' ? hingeMeta(desc) : {}, B3_META[art] || {});
  } else if (type === 'legrabox' && !kind) [kind, title] = LEG[art];
  else if (kind === 'drawer-set') ({ title, meta: legMeta } = legTitle(desc));
  else if (/^(ZA7|ZC7|ZV7|ZS7|T60)/.test(art)) ({ title, meta: legMeta } = accTitle(title, desc));
  const g0 = geom(readText(path.join(dir, 'model.obj')));
  // the file of 20K5501 is 28 × 47 × 49 «metres»: a plate of the size of a mm drawing (the 20K5101 family is ≈ 30–50 mm) — its numbers are millimetres
  const fix = Math.max(...g0.size) > 5000,
    kf = fix ? 0.001 : 1,
    g = { ...g0, size: g0.size.map(v => Math.round(v * kf * 10) / 10), lo: g0.lo.map(v => v * kf), hi: g0.hi.map(v => v * kf) };
  const M = mats(fs.readFileSync(path.join(dir, 'model.mtl'), 'utf8')),
    fx = liftFixes(art, Object.keys(M), dir),
    parts = [...partsOf(art, readText(path.join(dir, 'model.obj')), kf), ...fx.parts];
  const pf = (desc.match(/PF\s*=\s*([\d-]+)/) || attrs.map(a => a.match(/^PF\s*=\s*([\d-]+)/)).find(Boolean) || [])[1],
    ch = (desc.match(/CH\s*=\s*(\d+)-(\d+)/) || []).slice(1).map(Number);
  // the description names a pair or a set, the file holds one piece of it
  if (b3 && !parts.length && !legMeta.pair && (b4Of(art) ? /right\+left|left\/right/i : /right\+left|\d pcs per set|stabilizer set/i).test(desc)) legMeta.inFile = 'одна деталь (по описанию Blum — пара или комплект)';
  const materials = {};
  for (const m of Object.keys(M)) materials[m] = { tag: `Blum ${art} ${title}`, col: M[m] };
  // a file far from its origin (the KMB1 coordinate is ±1638 mm): the origin goes to the middle of the bbox at the bottom (axes of the file, mm)
  const far = Math.max(...g.lo.map(Math.abs), ...g.hi.map(Math.abs)) > 1000,
    origin = [(g.lo[0] + g.hi[0]) / 2, g.lo[1], (g.lo[2] + g.hi[2]) / 2];
  const meta = {
    size: g.size,
    ...(fix ? { unitFix: 'в файле числа мм под видом метров (28 × 47 × 49 «м»): units mm' } : {}),
    kind,
    ...legMeta,
    descEn: desc,
    tris: g.tris,
    src: 'https://' + url + ' (3D Warehouse, BlumUSA); название и параметры — Blum, как в NAME.txt',
    ...(pf ? { pf } : {}),
    ...(ch.length ? { ch } : {}),
    ...(/\(set\)/i.test(desc) ? { set: true } : {}),
    ...(/SERVO-DRIVE/i.test(desc) && type === 'lift' ? { servo: true } : {}),
    ...(/TIP-ON/i.test(desc) ? { tipOn: true } : {}),
    ...(/non-handed/i.test(desc + attrs.join()) ? { nonHanded: true } : {}),
    ...(attrs.length ? { attrs } : {}),
    ...(far ? { originFile: origin.map(v => Math.round(v * 100) / 100) } : {}),
    ...fx.meta,
    note: b4Of(art) && type === 'hinge'
      ? 'модель из 3D Warehouse (BlumUSA), метры, Y вверх, как в файле; посадка чашки и ответной планки не измерялась — программа сама её не выбирает'
      : b3
      ? 'модель из 3D Warehouse (BlumUSA), метры, Y вверх, как в файле; сторона (правая / левая), перед и место в ящике не проверялись — уточнить'
      : 'модель из 3D Warehouse (BlumUSA), метры, Y вверх, как в файле; сторона шкафа, перед и рабочее положение рычагов не проверялись — уточнить'
  };
  return {
    id: idOf(art),
    section: 'furniture',
    type,
    brand: 'Blum',
    series: b3 ? b3[3] : type === 'tipon' ? 'TIP-ON BLUMOTION' : /^AMBIA-LINE/.test(desc) ? 'AMBIA-LINE' : type === 'legrabox' ? 'LEGRABOX' : seriesOf(desc),
    art,
    name: `${title} ${art}`,
    default: false,
    source: '3D Warehouse BlumUSA (glb → obj, tools/glb-to-obj.js), m, Y up; art = folder name',
    units: fix ? 'mm' : 'm',
    axes: ['x', 'z', 'y'],
    ...(far ? { origin: origin.map(v => Math.round(v * 100) / 100) } : {}),
    materials,
    parts,
    meta,
    ports: [],
    note: desc
  };
}
/**
 * av6: HK top (22K23xx…22K29xx, with T): the file has the fixed lever in the closed pose — the largest connected piece of the only material (a bar 130 mm long hanging along the front
 * of the unit, outside the housing). It is its own part `arm` (select by material + component 0 of the baker) and is NOT drawn in the cabinet (meta.hide): the lever is drawn by
 * the kinematics of the lift (aventos.js avArms), a second fixed one would stand beside it.
 * HK-XS (20K1101 / 1301 / 1501, with T): the file is exported with the body leaning ≈ 21° back. `meta.stand` — the axis of the body (the centres of its two round holes, the lower one
 * is the screw hole of the plate, the upper one is the pivot of the rod; axes of Контур, [y, z], mm, found from the geometry of the file) and `front` — the distance from the front
 * edge of the side panel to the axis of the holes (the plate of the side panel is 37 mm from the front, brochure p. 57, AV_MOUNT.hkxs): hw-models.js hwPutLift turns the model about the lower hole so
 * that the axis stands vertical.
 * @param {string} art article
 * @param {string[]} mats materials of the model (names)
 * @param {string} dir folder of the model (the rod of HK-XS is found by the geometry)
 * @returns {{parts:object[],meta:object}} what is added to parts[] and meta of model.json (empty for other models)
 */
function liftFixes(art, mats, dir) {
  if (/^22K2[3579]00T?$/.test(art)) {
    // the pieces of the only material, found by their boxes (file axes, mm): the bar of the closed lever `arm`, the link housing — knee `lever` (the holes at its ends are the pivots)
    const { readObj, bakerComps } = require('./gen-blum.js');
    const o0 = readObj(path.join(dir, 'model.obj.gz')),
      o = { V: o0.V.map(v => v.map(x => x * 1000)), F: o0.F.filter(f => f.m === mats[0]) },
      cs = bakerComps(o),
      find = (lo, hi) => {
        const k = cs.findIndex(c => [0, 1, 2].every(i => Math.abs(c.lo[i] - lo[i]) < 0.3 && Math.abs(c.hi[i] - hi[i]) < 0.3));
        if (k < 0) throw new Error(art + ': piece ' + lo + ' not found');
        return k;
      };
    return {
      parts: [
        {
          id: 'arm',
          tag: `Blum ${art} Рычаг в закрытом положении (неподвижный, в шкафу не рисуется: рычаг рисует кинематика)`,
          select: { mat: mats[0], comp: find([-21, -129.6, 11.2], [-3.8, 3.8, 34.9]) }
        },
        {
          id: 'lever',
          tag: `Blum ${art} Звено рычага (корпус — колено): ставится по кинематике, в корпусе не рисуется`,
          select: { mat: mats[0], comp: find([-19, -97.6, -51.4], [-6, -26.1, 25.1]) }
        }
      ],
      // centres of the two holes of the link, [y, z] of the model in the axes of Контур (= the file z, y): a — on the housing, b — on the knee (the distance 89.96)
      meta: { hide: ['arm', 'lever'], pivots: { lever: { a: [-45.92, -92.15], b: [20.12, -31.07] } } }
    };
  }
  if (/^20K1[135]01T?$/.test(art)) {
    // the rod with the hook (the smaller of the two bodies of the file, it turns on the upper pin of the body) is the lever of the kinematics: a part `rod`, not drawn (meta.hide) —
    // in the closed pose its hook would stand in the front panel; the body (the other piece) is stood upright. The rod is in every material that has its faces: per-material pieces by the baker's numbering
    const { readObj, bakerComps } = require('./gen-blum.js');
    const o0 = readObj(path.join(dir, 'model.obj.gz')),
      o = { V: o0.V.map(v => v.map(x => x * 1000)), F: o0.F }, // mm, as the baker sees the file
      rod = new Set(bakerComps(o)[1].fi),
      parts = [];
    for (const mt of mats) {
      const idx = o.F.map((f, i) => i).filter(i => o.F[i].m === mt),
        cs = bakerComps({ V: o.V, F: idx.map(i => o.F[i]) });
      cs.forEach((c, k) => {
        if (c.fi.every(j => rod.has(idx[j])))
          parts.push({ id: 'rod', tag: `Blum ${art} Шток с крючком (рычаг рисует кинематика, в шкафу не рисуется)`, select: { mat: mt, comp: k } });
      });
    }
    return { parts, meta: { hide: ['rod'], stand: { a: [0, -48], b: [-55.85, 99.25], front: 37 } } };
  }
  return { parts: [], meta: {} };
}
const J = o => JSON.stringify(o, null, 2) + '\n';
/** Folders of the batch in models/src (those with source.txt). */
function batch() {
  const out = [];
  for (const t of TYPES) {
    const d = path.join(OUT, t);
    if (!fs.existsSync(d)) continue;
    for (const n of fs.readdirSync(d)) {
      const p = path.join(d, n);
      if (fs.existsSync(path.join(p, 'source.txt'))) out.push(p);
    }
  }
  return out;
}
/** Copies the folders of obj1 into models/src (type by the rules) with model.obj.gz. */
function doImport(src) {
  let n = 0;
  for (const art of fs.readdirSync(src).sort()) {
    const s = path.join(src, art);
    if (!fs.existsSync(path.join(s, 'NAME.txt'))) continue;
    if (SKIP[art]) {
      console.log('skip', art + ':', SKIP[art]);
      continue;
    }
    const name = fs.readFileSync(path.join(s, 'NAME.txt'), 'utf8');
    const rule = ruleOf(art, name.split('\n')[0] === art ? name.split('\n')[1] : name.split('\n')[0]);
    if (!rule) throw new Error('no rule for ' + art);
    const d = path.join(OUT, rule[1], idOf(art));
    if (fs.existsSync(path.join(d, 'model.obj.gz'))) continue; // «не заменяй, а добавь»: a model already in the library is not touched
    fs.mkdirSync(d, { recursive: true });
    fs.writeFileSync(path.join(d, 'source.txt'), name);
    fs.writeFileSync(path.join(d, 'model.mtl'), fs.readFileSync(path.join(s, 'model.mtl')));
    fs.writeFileSync(path.join(d, 'model.obj.gz'), zlib.gzipSync(fs.readFileSync(path.join(s, 'model.obj')), { level: 9 }));
    n++;
  }
  console.log('imported', n);
}
const args = process.argv.slice(2),
  check = args.includes('--check');
if (args[0] === '--import') doImport(args[1]);
let stale = 0,
  n = 0;
for (const d of batch()) {
  const art = fs.readFileSync(path.join(d, 'source.txt'), 'utf8').split('\n')[0].trim();
  const txt = J(build(d, art)),
    f = path.join(d, 'model.json');
  n++;
  if (!fs.existsSync(f) || fs.readFileSync(f, 'utf8') !== txt) {
    stale++;
    if (!check) fs.writeFileSync(f, txt);
  }
}
console.log(check ? (stale ? stale + ' of ' + n + ' model.json out of date' : 'gen-blum-aventos: ok (' + n + ')') : 'written ' + stale + ' of ' + n);
process.exit(check && stale ? 1 : 0);
