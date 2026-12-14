import os, sys, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import dh_here
from dh_make import *
from dh_here import side_by_side


def make():
    out = TMP + '/morelli'
    subprocess.run(['python3', '-I', '-B', os.path.join(HERE, 'build_morelli.py'), out], check=True)
    # цвета по фото семейства (Morelli HH-4, 21vek.by): корпус — литой цинковый сплав без покрытия, светлый матовый; звенья и крепёж — сталь темнее
    M_, B_, BD, K_, S_, L_ = '#adb0af', '#9da0a0', '#939696', '#878a8c', '#5a5e62', '#7f8387'
    colors = {'plateL': M_, 'plateR': M_, 'bodyLU': B_, 'bodyLD': BD, 'bodyRU': B_, 'bodyRD': BD, 'blockL': K_, 'blockR1': K_, 'blockR2': K_, 'blockD': K_,
              'boltL1': S_, 'boltL2': S_, 'boltR1': S_, 'boltR2': S_, 'boltE': S_, 'boltD': S_, 'link1': L_, 'link2': L_, 'pin1L': S_, 'pin1R': S_, 'pin2L': S_, 'pin2R': S_}
    tag = {'*': 'Петля скрытая Morelli HH-1/HH-2', 'link1': 'Звено петли', 'link2': 'Звено петли'}
    for k in colors:
        if k.startswith('bolt'): tag[k] = 'Винт регулировки'
        if k.startswith('block'): tag[k] = 'Блок регулировки'
        if k.startswith('pin'): tag[k] = 'Ось шарнира звена'
    MOVR = ['plateR', 'bodyRU', 'bodyRD', 'blockR1', 'blockR2', 'blockD', 'boltR1', 'boltR2', 'boltD']
    meta = {
        'kind': 'hidden-hinge', 'door': 'interior',
        'pose': 'как на чертеже: дверь закрыта, карты рядом в одной плоскости (лицевая z = 0, корпуса вниз), звенья над планками',
        'cardW': 24, 'gap': 13, 'cardL': {'left': 110, 'right': 105}, 'holeStep': 92, 'holeD': 5, 'depth': {'left': 26, 'right': 25.5}, 'faceT': 3.7, 'humpH': 9.7,
        'dimsFromDrawing': ['24', '13', '110', '105', '92', 'Ø5', '26', '25,5', 'F Ø3,5 (текст чертежа)'],
        'dimsMeasured': ['промер чертежа 1,25 px/мм, точность ±0,5 мм',
                         'фланец (планка) 3,7; корпус под фланцем 22 на глубину 14, ниже 19 до полной глубины 26 / 25,5 (как в первой версии)',
                         'средний вырез фланца (карман звеньев): по длине ±18,5 от середины, открыт к зазору, перемычка у дальней кромки 2',
                         'левая карта: отверстия A Ø5 с зенковкой Ø10 (конус 90°); болты C в колодцах Ø10,5 — 3,3 от оси карты к наружной кромке, ±30,4; блок эксцентрика E в вырезе, эксцентрик 3,3 от оси, +9,7; окна защёлок накладок 2,4 × 3,2 на ±9,5 от оси, ±37,5',
                         'правая карта: овалы B 4,5 × 7,5 с фаской 1 на оси отверстий (92); окна 9 × 9 с ползуном и отверстием F Ø3,5 на ±27,1; блок болта D в вырезе, болт 3,0 от оси, −10; окна защёлок 1,8 × 5 на ±9,5, ±37,5',
                         'звенья: ширина 16, проушины R2,7 вокруг осей Ø3,5 на z = 1,0; горб над лицевой плоскостью 9,7 (вид сбоку: 9,6–10,4), толщина под площадкой горба 6'],
        'shape': {'note': 'форма не с размерных линий (оценка по схеме петли и фото семейства): фаска фланца 0,5; дно корпуса со скруглением R2, фаска ступени 0,6; головки болтов C, D, E — с внутренним шестигранником (на чертеже HH-4 того же семейства шестигранники видны; на чертеже HH-1/HH-2 — кружки); глубина кармана звеньев 9,5; звенья — литой профиль: проушины, горб с площадкой и выборка снизу, радиусы 1,6–3, фаски торцов 0,6; опорные щёки осей — условные',
                  'flangeChamfer': 0.5, 'bodyBottomFillet': 2.0, 'stepChamfer': 0.6, 'pocketDepth': 9.5, 'linkT': 6.0},
        'notes': ['читаемость чертежа: на размерных линиях длины карт видно «110» и «105» (отношение 1 : 0,956 подтверждено по пикселям); в задании владельца — «110 / 116»: принято 110 и 105, значение 116 не подтверждено — уточнить',
                  'схема петли показывает изделие без декоративных накладок (на общем виде накладки со стрелками закрывают фланцы): модель — без накладок, как схема; надписи и стрелки не смоделированы',
                  'кинематика модели — упрощённый плоский четырёхзвенник (оси звеньев на z = 1,0 над лицевой плоскостью, длины 29,7 и 34,9): у изделия оси звеньев утоплены в корпус и звеньев больше; опорные щёки осей в модели условные (части pin*)',
                  'теги частей прежние: bolt* — «Винт регулировки» (boltL1 / boltL2 — болты C, boltE — эксцентрик E, boltD — болт D, boltR1 / boltR2 — втулки отверстий F Ø3,5 с зенковкой), block* — «Блок регулировки» (blockR1 / blockR2 — ползуны окон F)',
                  'схема врезки (коробка / полотно) на чертеже читается плохо: ширина паза 12 + 12 = 24 (вычислено по двум размерным линиям 12), длины и глубины — по габариту корпусов 110 / 105 и 26 / 25,5; остальные числа схемы — «уточнить»',
                  'фото для сверки формы: Morelli HH-4 (то же семейство: 24 | 13 | 24, 110 / 105 / 92), 21vek.by, карточка hh4b_morelli, фото и чертёж DIMENSIONI (просмотрено 2026-12-14); фото именно HH-1 / HH-2 найти не удалось — уточнить'],
        'mortise': {'width': 24, 'length': {'left': 110, 'right': 105}, 'depth': {'left': 26, 'right': 25.5}, 'note': 'вычислено по габариту корпусов; числа схемы врезки нечитаемы — уточнить'},
        'kin': {'axis': {'p': [12.9, 0, 1.0], 'dir': [0, 1, 0]}, 'fixed': ['plateL', 'bodyLU', 'bodyLD', 'blockL', 'boltL1', 'boltL2', 'boltE', 'link2', 'pin1L', 'pin2L'], 'moving': MOVR + ['pin1R', 'pin2R'], 'rotate': {'about': [4.9, 7.15, 0], 'dir': [0, 1, 0], 'deg': 90, 'shift': [9.81, 0, 4.49]},
                'links': [{'part': 'link1', 'pins': ['pin1L', 'pin1R'], 'a': [-12.0, 0, 1.0], 'b': [17.7, 0, 1.0], 'L': 29.7},
                          {'part': 'link2', 'pins': ['pin2L', 'pin2R'], 'a': [-22.0, 0, 1.0], 'b': [12.9, 0, 1.0], 'L': 34.9}],
                'note': 'открытие 90°: правая карта с корпусом повёрнута на 90° и сдвинута так, что оба звена, повёрнутые вокруг своих осей в левой карте, сходятся на осях правой карты (четырёхзвенник в плоскости XZ, длины между осями 29,7 и 34,9 сохранены; решение вычислено); корпуса стоят под прямым углом'},
        'doorRange': 'межкомнатные двери (не входные)'}
    ports = [{'id': 'cardL', 'p': [-18.5, 0, 0], 'dir': [0, 0, 1], 's': '', 'n': 'лицевая плоскость левой карты (110 × 24), корпус вниз на 26'},
             {'id': 'cardR', 'p': [18.5, 0, 0], 'dir': [0, 0, 1], 's': '', 'n': 'лицевая плоскость правой карты (105 × 24), корпус вниз на 25,5'},
             {'id': 'axis', 'p': [12.9, 0, 1.0], 'dir': [0, 1, 0], 's': '', 'n': 'ось шарнира звена 2 у правой карты (ось поворота двери в модели открытия), вдоль карт'}]
    J = base('morelli-hh', 'doorhinge', 'Morelli', 'HH-1 / HH-2 скрытая петля', 'HH-1/HH-2', 'Петля скрытая Morelli HH-1/HH-2',
             SRC % ('scratchpad/dh1/in/1-morelli-hh.jpg', 'build_morelli.py'), colors, tag, meta, ports)
    folder = place(out + '/morelli.obj', 'doorhinge', 'morelli-hh', J, out + '/morelli', 'morelli')
    po = TMP + '/morelli_open.obj'
    # открытие 90° — замкнутый четырёхзвенник в плоскости XZ: карта двери (звено-шатун) повёрнута на 90° и сдвинута так,
    # что оба звена сохраняют длину между своими осями (29,7 и 34,9)
    TX, TZ = 9.81, 4.49
    CX, CZ = (TX - TZ) / 2, (TX + TZ) / 2
    MOV = MOVR + ['pin1R', 'pin2R']
    pose(out + '/morelli.obj', po, MOV, 'Y', (CX, 0, CZ), 90)
    p1 = (-1.0 + TX, 17.7 + TZ); p2 = (-1.0 + TX, 12.9 + TZ)
    for p, x0, L0 in ((p1, -12.0, 29.7), (p2, -22.0, 34.9)):
        assert abs(math.hypot(p[0] - x0, p[1] - 1.0) - L0) < 0.02, 'длина звена не сохранена'
    f1 = math.degrees(math.atan2(p1[1] - 1.0, p1[0] + 12.0)); f2 = math.degrees(math.atan2(p2[1] - 1.0, p2[0] + 22.0))
    pose(po, po, ['link1'], 'Y', (-12.0, 0, 1.0), f1)
    pose(po, po, ['link2'], 'Y', (-22.0, 0, 1.0), f2)
    install(po, TMP + '/morelli_open', colors)
    od = os.path.join(SHOTS, 'morelli-open90')
    shots(TMP + '/morelli_open/model.obj', od, {'iso': (-0.5, -1, 0.55, 0, 0, 1), 'top': VIEWS['top'], 'front': VIEWS['front'], 'iso2': (0.9, -1, 0.7, 0, 0, 1), 'links': (-0.25, -1, 0.3, 0, 0, 1, 1.6)}, size=700)
    shots(folder + '/model.obj', os.path.join(SHOTS, 'morelli-closed'), {'iso': VIEWS['iso'], 'top': VIEWS['top'], 'front': VIEWS['front']}, size=700)
    contact(folder + '/model.obj', 'morelli', 'Morelli HH-1/HH-2 — закрыта (как на чертеже)')
    d = os.path.join(SHOTS, 'morelli')
    shots(folder + '/model.obj', d, {'photo': (0.75, -1, 0.62, 0, 0, 1, 1.25), 'mid': (0.3, -0.55, 1, 0, 0, 1, 2.6), 'endL': (-0.6, 0.8, 1, 0, 0, 1, 3.0), 'endR': (0.6, 0.8, 1, 0, 0, 1, 3.0), 'under': (0.8, -1, -0.7, 0, 0, 1, 1.2)}, size=900)
    compare('morelli', [('модель: сверху', 'top', 'чертёж: схема петли', '1-morelli-hh.jpg', (355, 5, 525, 175)),
                        ('модель: спереди (вдоль карт)', 'front', 'чертёж: вид сбоку', '1-morelli-hh.jpg', (30, 183, 165, 245))])
    side_by_side(os.path.join(SHOTS, 'morelli-before-after.png'), [('до (v59.215)', os.path.join(IN, 'morelli-views.png')), ('после (fh1)', os.path.join(SHOTS, 'morelli-views.png'))], H=1160,
                 caption='Morelli HH-1/HH-2: до | после (6 видов + изометрия)')
    side_by_side(os.path.join(SHOTS, 'morelli-open90-before-after.png'), [('до (v59.215)', os.path.join(IN, 'morelli-open90-before.png')), ('после (fh1), тот же ракурс', os.path.join(od, 'iso.png')),
                                                                          ('после: с другой стороны', os.path.join(od, 'iso2.png')), ('после: звенья и оси', os.path.join(od, 'links.png'))], H=700,
                 caption='Morelli HH-1/HH-2: открыто на 90° (четырёхзвенник, длины звеньев 29,7 и 34,9 сохранены)')
    from PIL import Image
    web = os.path.join(ROOT, 'scratchpad', dh_here.NAME, 'work', 'web')
    tiles = [('модель (fh1)', os.path.join(d, 'photo.png'))]
    if os.path.exists(os.path.join(web, 'hh4b_morelli_5eba3a492aef9.jpeg')):
        tiles.append(('фото: Morelli HH-4 (то же семейство, с накладками), 21vek.by', os.path.join(web, 'hh4b_morelli_5eba3a492aef9.jpeg')))
    tiles.append(('чертёж: общий вид', Image.open(os.path.join(IN, '1-morelli-hh.jpg')).crop((120, 15, 340, 150))))
    side_by_side(os.path.join(SHOTS, 'morelli-vs-photo.png'), tiles, H=620, caption='Morelli HH-1/HH-2: модель рядом с фото семейства и общим видом чертежа')
    side_by_side(os.path.join(SHOTS, 'morelli-details.png'), [('средняя часть: блоки E и D, звенья, оси', os.path.join(d, 'mid.png')), ('левая карта: A, C, окна защёлок', os.path.join(d, 'endL.png')),
                                                               ('правая карта: B, F', os.path.join(d, 'endR.png')), ('снизу: корпуса', os.path.join(d, 'under.png'))], H=700, caption='Morelli HH-1/HH-2: детали (fh1)')


if __name__ == '__main__':
    make()
