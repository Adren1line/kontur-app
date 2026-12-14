import os
import dh_post, dh_make
from dh_make import *

# пути: dh_post / dh_make записаны под рабочую папку dh1 — переназначаются на текущий репозиторий (файлы dh_* общие, их не правим)
ROOT_ = os.path.abspath(os.path.join(HERE, '..', '..', '..', '..'))
dh_post.ROOT = ROOT_
dh_make.LIB = os.path.join(ROOT_, 'models/src/building')
dh_make.SHOTS = os.path.join(ROOT_, 'scratchpad/hng2/shots')
dh_make.IN = os.path.join(ROOT_, 'scratchpad/hng2/in')
dh_make.TMP = '/home/claude/sc/hng2/make'
os.makedirs(dh_make.TMP, exist_ok=True)
SRC2 = ('чертёж владельца 2026-12-14 (5-hinge-punto-100.jpg; копия — scratchpad/hng2/in/); модель — SolidCraft (models/src/building/doorhw/build_punto.py, '
        'переделка формы hng2 2026-12-14), сетка из тех же контуров (dhlib.py, Ctx2.slab / lathe_vis)')


def before_after(prefix, caption):
    """«До | после»: сводный лист прежней модели (scratchpad/hng2/in/<prefix>-views.png) над новым (shots/<prefix>-views.png)."""
    from PIL import Image, ImageDraw
    a = Image.open(os.path.join(dh_make.IN, prefix + '-views.png')).convert('RGB')
    b = Image.open(os.path.join(dh_make.SHOTS, prefix + '-views.png')).convert('RGB')
    W = Image.new('RGB', (max(a.size[0], b.size[0]), a.size[1] + b.size[1] + 80), 'white')
    dr = ImageDraw.Draw(W)
    dr.text((10, 6), 'ДО (v59.215): ' + caption, fill=(160, 0, 0), font=font(26))
    W.paste(a, (0, 40))
    dr.text((10, a.size[1] + 44), 'ПОСЛЕ (hng2): ' + caption, fill=(0, 110, 0), font=font(26))
    W.paste(b, (0, a.size[1] + 80))
    W.save(os.path.join(dh_make.SHOTS, prefix + '-before-after.png'))


def make():
    TMP_ = dh_make.TMP
    out = TMP_ + '/punto'
    subprocess.run(['python3', '-I', os.path.join(HERE, 'build_punto.py'), out], check=True)
    met, brg = '#a3a9af', '#6f757b'
    colors = {'plateA': met, 'plateB': met, 'csA': met, 'csB': met, 'kn0A': met, 'kn1B': met, 'kn2A': met, 'kn3B': met, 'kn4A': met,
              'brg1': brg, 'brg2': brg, 'brg3': brg, 'brg4': brg}
    tag = {'*': 'Петля карточная PUNTO 100×70×2,5', 'brg1': 'Подшипник петли', 'brg2': 'Подшипник петли', 'brg3': 'Подшипник петли', 'brg4': 'Подшипник петли'}
    meta = {
        'kind': 'card-hinge', 'door': 'interior',
        'L': 100, 'H': 105, 'W': 70, 'T': 2.5, 'barrelD': 12, 'holeD': 6, 'bearings': 4, 'bearingRing': {'d': 13, 't': 5, 'note': 'вычислено по промеру чертежа: на 1 мм шире ствола, 5 по высоте; кромки скруглены R0,5 (оценка)'},
        'knuckles': {'pitch': 21, 'count': 5, 'note': 'колена по 21 мм вычислены по ряду колец чертежа (20,8 / 41,3 / 61,8 / 84); торцы ствола — колпачки 2,5 (ствол 105 длиннее карты 100 на 2,5 с каждого торца)'},
        'barrelBelowLeaf': 1.5, 'holes': {'rowsZ': [93.0, 66.0, 39.0, 12.0], 'A_fromOuterEdge': [9, 15, 9, 15], 'B_fromOuterEdge': [15, 9, 15, 9], 'pitch': 27, 'edge': 9.5},
        'countersink': {'d': 8.5, 'angle': 90, 'face': 'лицевая y = −2', 'note': 'промер чертежа: наружная окружность двойного кружка Ø8,4 (4,5 px/мм)'},
        'kin': {'axis': {'p': [0, 0, 0], 'dir': [0, 0, 1]}, 'fixed': ['plateA', 'csA', 'kn0A', 'kn2A', 'kn4A', 'brg1', 'brg2', 'brg3', 'brg4'], 'moving': ['plateB', 'csB', 'kn1B', 'kn3B'],
                'angle': 'модель выгружена раскрытой на 180° (как на чертеже); угол между картами θ = 180° − φ, поворот части moving вокруг оси на φ против часовой (вид с +Z): закрыто θ = 0 (φ = 180°), открытие 90° — φ = 90°'},
        'notes': ['толщина карты 2,5, выступ ствола под плоскостью карты 1,5 — по виду сверху чертежа (размерные линии 2,5 и 1,5); центр ствола над картой — вычислено (6 − 1,5 − 2,5 = 2)',
                  'нижняя плоскость карт — y = −4,5 (прилегает к двери), верхняя (лицевая) y = −2; ось ствола x = y = 0',
                  'зенковки отверстий Ø6 — конус 90° до Ø8,5 на лицевой плоскости y = −2 (части csA / csB — конус зенковки; прежняя модель ставила зенковку на прилегающую сторону — исправлено)',
                  'форма (hng2): углы карт R1, фаски кромок 0,3, колпачки на торцах ствола со скруглением R1 и канавкой стыка, фаски колен 0,4, кольца подшипников со скруглёнными кромками — промер чертежа и фото типовых петель 100×70×2,5 с 4 подшипниками (оценка); клеймо PUNTO не моделировано',
                  'отверстия Ø6: оси от наружной кромки 15 / 9, шаг 27, крайние 9,5 от торца карты; вид спереди чертежа — с лицевой стороны (+Y, зенковки видны; вид в плане над ним — вид снизу по ГОСТ: ствол выступает на лицевую сторону): левая на чертеже карта — B (x > 0): 15, 9, 15, 9 сверху вниз, карта A — 9, 15, 9, 15 (hng2; прежняя модель читала вид со стороны −Y — ряды карт A / B переставлены)'],
        'doorRange': 'межкомнатные двери (не входные)'}
    ports = [{'id': 'axis', 'p': [0, 0, 0], 'dir': [0, 0, 1], 'd': 12, 's': '', 'n': 'ось вращения (ствол Ø12), длина 105'},
             {'id': 'leafA', 'p': [-19.25, -4.5, 52.5], 'dir': [0, -1, 0], 's': '', 'n': 'плоскость карты A (нижняя, к полотну / коробке), карта 31,5 × 100'},
             {'id': 'leafB', 'p': [19.25, -4.5, 52.5], 'dir': [0, -1, 0], 's': '', 'n': 'плоскость карты B (нижняя), движется с осью поворота'}]
    J = base('punto-100x70x25', 'doorhinge', 'Punto', 'Петля карточная 4 подшипника', 'уточнить', 'Петля карточная PUNTO 100×70×2,5 (4 подшипника)',
             SRC2, colors, tag, meta, ports)
    folder = place(out + '/punto.obj', 'doorhinge', 'punto-100x70x25', J, out + '/punto', 'punto')
    for nm, deg in (('closed', 180), ('open90', 90)):
        po = TMP_ + '/punto_' + nm + '.obj'
        pose(out + '/punto.obj', po, ['plateB', 'csB', 'kn1B', 'kn3B'], 'Z', (0, 0, 0), deg)
        install(po, TMP_ + '/punto_' + nm, {k: c for k, c in colors.items()})
        shots(TMP_ + '/punto_' + nm + '/model.obj', os.path.join(dh_make.SHOTS, 'punto-' + nm), {'iso': VIEWS['iso'], 'top': VIEWS['top']}, size=700)
    iso0 = dh_post.VIEWS['iso']
    dh_post.VIEWS['iso'] = (0.9, 1, 0.8, 0, 0, 1)            # изометрия с лицевой стороны (зенковки)
    contact(folder + '/model.obj', 'punto', 'PUNTO 100×70×2,5 — раскрыта на 180° (как на чертеже); изометрия — с лицевой стороны +Y')
    dh_post.VIEWS['iso'] = iso0
    before_after('punto', 'PUNTO 100×70×2,5')
    compare('punto', [('модель: с лицевой стороны (из +Y)', 'back', 'чертёж: вид спереди', '5-hinge-punto-100.jpg', (300, 310, 720, 830)),
                      ('модель: снизу (из −Z), лицевая вверх', 'bottom', 'чертёж: вид в плане (вид снизу)', '5-hinge-punto-100.jpg', (300, 170, 720, 270))])
