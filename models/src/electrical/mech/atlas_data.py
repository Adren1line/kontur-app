"""Данные записей механизмов AtlasDesign: артикулы, варианты лица, размеры, группы и цвета частей. Из них pack_atlas.py пишет model.json.

use   — части общих записей (суппорт, лапки, шасси), без которых механизм не полный;
opt   — части вариантов: рисуются только те, что названы в arts[].parts; drop — части, которые запись не строит;
arts  — изделия: k — окончание артикула ATN00••NN, name — название, sch — схема, noCol — коды цветов, которых нет в каталоге, quick — исполнение S (быстрозажимные);
step  — имя файла STEP; tint — другой цвет части (часть → цвет).
"""
W, GR, DK, MT, GD = '#f4f4f2', '#d3d6d9', '#2f3236', '#b9bfc5', '#c2a765'

# часть: (подпись, цвет, группа)
PART = {
    'support': ('Суппорт механизма', MT, 'plate'), 'supportS': ('Суппорт розетки с USB', MT, 'plate'), 'supportD': ('Суппорт диммера', MT, 'plate'),
    'mscrew': ('Винты крепления к подрозетнику', '#9aa0a6', 'plate'), 'tray': ('Шасси: кольцо', '#c9ccce', 'back'), 'hook': ('Шасси: защёлки', '#d9dbda', 'back'),
    'claw': ('Распорные лапки', '#a4aab0', 'back'), 'cscrew': ('Винты лапок', '#9aa0a6', 'back'), 'clawS': ('Распорные лапки выключателя', '#a4aab0', 'back'), 'cscrewS': ('Винты лапок выключателя', '#9aa0a6', 'back'),
    'cover': ('Накладка', W, 'face'), 'key1': ('Клавиша 1', W, 'face'), 'key2': ('Клавиша 2', W, 'face'), 'key3': ('Клавиша 3', W, 'face'), 'knob': ('Ручка', W, 'face'),
    'led1': ('Окошко подсветки', '#3f8fd0', 'inner'), 'led2': ('Окошко подсветки, правая половина', '#3f8fd0', 'inner'), 'ledA': ('Индикатор состояния', '#6f7478', 'inner'), 'ledB': ('Индикатор нагрева', '#6f7478', 'inner'),
    'arrow1': ('Стрелка вниз', '#6f7478', 'inner'), 'arrow2': ('Стрелка вверх', '#6f7478', 'inner'), 'mark': ('Маркировка', '#5d6267', 'inner'), 'dot': ('Указатель ручки', '#b4b8bb', 'inner'),
    'markAA': ('Маркировка 2,1 A / 1,05 A', '#5d6267', 'inner'), 'markAC': ('Маркировка 1,2 A / 2,4 A', '#5d6267', 'inner'), 'mark45': ('Маркировка 1,5 A / 3 A 45 W', '#5d6267', 'inner'), 'mark65': ('Маркировка 3,25 A', '#5d6267', 'inner'),
    'plate65': ('Плашка 65W', '#1f2123', 'inner'), 'num65': ('Надпись 65W', '#e6e8ea', 'inner'),
    'base': ('Основание под клавишей', '#c9ccce', 'inner'), 'hold': ('Держатель', '#cfd2d3', 'back'), 'body': ('Корпус механизма', '#dfdfda', 'back'), 'lever': ('Клавиши быстрых зажимов', '#b9bcbe', 'back'),
    'slit': ('Щель накладки', '#b9bbb9', 'inner'), 'scale': ('Шкала (рельеф)', '#d9dad8', 'inner'), 'lcd': ('Экран', '#4a9cc6', 'inner'), 'ink': ('Знаки экрана', '#23292e', 'inner'), 'key': ('Сенсорные кнопки', '#a9adaf', 'inner'), 'gap': ('Щели планки', '#8f9497', 'inner'), 'btn': ('Кнопка планки', W, 'face'),
    'glass': ('Стекло лица', '#a9b5bd', 'inner'), 'lit': ('Экран: светящиеся знаки', '#ffffff', 'inner'), 'litG': ('Экран: зелёный значок', '#8fe0a0', 'inner'), 'litY': ('Экран: жёлтый значок', '#f0dc8c', 'inner'),
    'cav': ('Тёмные полости', DK, 'inner'), 'jack': ('Модуль keystone', GR, 'inner'), 'port8': ('Гнездо RJ45', GR, 'inner'), 'cav8': ('Гнездо RJ45: дно', DK, 'inner'), 'pin8': ('Контакты RJ45', GD, 'inner'),
    'port6': ('Гнездо RJ11', GR, 'inner'), 'cav6': ('Гнездо RJ11: дно', DK, 'inner'), 'pin6': ('Контакты RJ11', GD, 'inner'),
    'jackH': ('Модуль HDMI', GR, 'inner'), 'shellH': ('Оболочка HDMI', '#8d949b', 'inner'), 'tongue': ('Язычок HDMI', '#1f2123', 'inner'), 'pinH': ('Контакты HDMI', GD, 'inner'),
    'fun': ('Воронка антенного гнезда', '#8f9599', 'inner'), 'conn': ('Антенное гнездо: кольцо', '#c3c8cd', 'inner'), 'diel': ('Антенное гнездо: диэлектрик', '#3c4246', 'inner'), 'pin': ('Антенное гнездо: контакт', '#c3c8cd', 'inner'),
    'shield': ('Экран', '#aab0b6', 'back'), 'term': ('Зажимы', '#b4b9be', 'back'), 'post': ('Винтовой зажим', '#d9a336', 'inner'), 'ringR': ('Кольцо красное', '#b3262a', 'inner'), 'ringB': ('Кольцо чёрное', '#2a2f36', 'inner'),
    'clamp': ('Прижим кабеля', '#cfd2d3', 'inner'), 'shaft': ('Вал ручки', '#c9ccce', 'inner'),
    'well': ('Гнездо Ø39 (Schuko)', W, 'face'), 'shutter': ('Шторки', '#d3d3cf', 'inner'), 'earth': ('Заземляющие контакты', '#c3c8cd', 'inner'), 'screw': ('Винт накладки', '#b4b9be', 'inner'),
}
for s, n in (('AL', 'A, левый'), ('AR', 'A, правый'), ('CR', 'C, правый')):
    PART.update({'bez' + s: ('USB %s: обойма' % n, '#1f2123' if s == 'CR' else '#6d767c', 'inner'), 'shell' + s: ('USB %s: оболочка' % n, '#c3c8cd', 'inner'),
                 'tongue' + s: ('USB %s: язычок' % n, '#1f2123' if s == 'CR' else '#e6e8ea', 'inner'), 'pin' + s: ('USB %s: контакты' % n, GD, 'inner')})
USBA = lambda s: ['bez' + s, 'shell' + s, 'tongue' + s, 'pin' + s]

CH = {'id': 'atlas-chassis', 'parts': ['support', 'mscrew', 'tray', 'claw', 'cscrew']}
CHS = {'id': 'atlas-chassis', 'parts': ['support', 'mscrew', 'clawS', 'cscrewS']}
CHU = {'id': 'atlas-chassis', 'parts': ['support', 'mscrew']}
CHM = {'id': 'atlas-chassis', 'parts': ['mscrew']}
EARS = {'id': 'atlas-ears', 'parts': ['support', 'mscrew', 'tray', 'hook']}
EARP = {'id': 'atlas-ears', 'parts': ['support', 'mscrew', 'tray']}
FEW = [2, 4, 5, 6, 7, 8, 9, 11, 12, 13, 14]
NO = {'38': list(range(2, 15)), '81': [8, 11], '84': [8, 11], '86': [8, 11], '87': [8, 11], '88': [2, 4, 6, 8, 11, 12, 13, 14], '89': [8, 11], '90': [8, 11], '80': FEW, '82': FEW, '21': [13, 14], '08': [4, 5, 6, 7, 8, 9, 11, 12, 13, 14]}
Q = {s: [13, 14] for s in ('11', '13', '15', '51', '53', '61', '65', '71')}
Q['63'] = [12, 13, 14]


# вид поста программы (MODK) по окончанию артикула
KIND = {'11': 'sw1', '13': 'sw1', '21': 'sw1', '61': 'swp', '63': 'swp', '71': 'swx', '15': 'btn', '51': 'sw2', '53': 'sw2', '65': 'swp2', '73': 'swx2', '17': 'btn2', '19': 'shut', '31': 'sw3', '14': 'card',
        '83': 'rj', '86': 'rj', '81': 'tel', '84': 'ks1', '85': 'rj2', '88': 'rj2', '90': 'ks2', '91': 'tv', '92': 'tv', '93': 'tv', '89': 'tvrj', '80': 'hdmi', '82': 'rjh', '33': 'usb', '39': 'usb', '29': 'usb', '27': 'usb',
        '30': 'su', '32': 'su', '23': 'dim', '35': 'therm', '38': 'therm', '87': 'audio', '99': 'cable', '09': 'blank', '08': 'adap'}
# замена издалека и до загрузки файла: прямоугольники лица [x0, z0, x1, z1, цвет] (вид спереди)
FAR = {'atlas-mono': [[-31.6, -14, 31.6, 32.2, '#4a9cc6'], [-42, -34.9, 42, -34.2, '#8f9497'], [-12, 18, -2, 21, '#23292e', 1], [-4.5, 10, -1.5, 20, '#23292e', 1], [-12, 8.5, -2, 11, '#23292e', 1], [-13, -1, -10, 9, '#23292e', 1], [-12, -1.5, -2, 1, '#23292e', 1], [2, 18, 12, 21, '#23292e', 1], [2, -1, 5, 20, '#23292e', 1], [2, 8.5, 12, 11, '#23292e', 1], [9.5, 0, 12.5, 10, '#23292e', 1], [2, -1.5, 12, 1, '#23292e', 1]],
       'atlas-thermo': [*[[min(s * a, s * b), min(q * c, q * d), max(s * a, s * b), max(q * c, q * d), '#a4a8aa'] for s in (1, -1) for q in (1, -1) for a, b, c, d in ((0, 7.5, 15.4, 16.3), (7, 12.4, 12, 12.9), (15.4, 16.3, 0, 7.5), (11.6, 12.5, 7, 12.9))], [-18, -19.6, -6, -18, '#6f7478'], [6, -19.6, 18, -18, '#6f7478']], 'atlas-switch2': [[-0.4, -27, 0.4, 27, '#9a9c9d']], 'atlas-switch3': [[-9.7, -27, -8.9, 27, '#9a9c9d'], [8.9, -27, 9.7, 27, '#9a9c9d']], 'atlas-card': [[-24, 13, 24, 15, DK]],
       'atlas-net1': [[-8.8, -16.5, 8.8, 3, '#8d9296']], 'atlas-net2': [[-19, -16.5, 19, 3, '#8d9296']], 'atlas-tv': [[-8, -8, 8, 8, '#6f757a']], 'atlas-tvc': [[-8, -8, 8, 8, '#6f757a']],
       'atlas-tvnet': [[-17, -8, -2.2, 8, '#8d9296'], [2.5, -8, 18, 8, '#6f757a']], 'atlas-hdmi': [[-7.4, -8.1, 7.4, 8.1, '#8d9296']], 'atlas-hdminet': [[-18.7, -8.1, -3.9, 8.1, '#8d9296'], [3.9, -8.1, 18.7, 8.1, '#8d9296']],
       'atlas-usb': [[-15.7, -15.4, 15.7, -7.4, '#4a5055']], 'atlas-usbpd': [[-15.7, -15.4, 15.7, -7.4, '#33383c']], 'atlas-socketusb': [[-20, 18, -6.6, 24, '#4a5055'], [6.6, 18, 20, 24, '#4a5055']],
       'atlas-audio': [[-17, -5, -7, 5, '#d9a336'], [7, -5, 17, 5, '#d9a336']], 'atlas-adapter': [[-22.5, -22.5, 22.5, 22.5, '#3a3d40']]}


def A(s, n, parts=(), **k):
    """Изделие: окончание артикула, название, части варианта."""
    r = {'k': s, 'art': 'ATN00••' + s, 'name': n, 'mod': KIND[s]}
    if parts:
        r['parts'] = list(parts)
    if s in NO:
        r['noCol'] = ['%02d' % c for c in NO[s]]
    if s in Q:
        r['quick'] = {'art': r['art'] + 'S', 'noCol': ['%02d' % c for c in Q[s]]}
    r.update(k)
    return r


def ROCK(n, led=()):
    """Клавиши качаются вокруг оси X модели через (0, 9, 0): из положения паспорта (низ выступает) на 8,54° — верх выступает."""
    return [{'parts': ['key%d' % (i + 1)] + [p for p in led if n == 1 or p.endswith(str(i + 1))], 'kind': 'rock', 'axis': [1, 0, 0], 'at': [0, 9, 0], 'deg': [0, 8.54]} for i in range(n)]


SW = dict(use=[CHS], front=18, back=24, dia=55, total=42)
J8 = ['jack', 'port8', 'cav8', 'pin8']
J6 = ['jack', 'port6', 'cav6', 'pin6']
D6 = ['port6', 'cav6', 'pin6']
METAL = {'jack': MT, 'port8': MT}
TURN = lambda a: {'parts': ['knob', 'dot'], 'kind': 'turn', 'axis': [0, 1, 0], 'at': [0, 0, 0], 'deg': [0, a]}
DATA = {
    'atlas-chassis': dict(name='AtlasDesign: общий суппорт □71 с лапками', type='mech-part', front=5, back=24),
    'atlas-ears': dict(name='AtlasDesign: общий суппорт с четырьмя ушками', type='mech-part', front=4.3, back=10.2),
    'atlas-switch1': dict(SW, name='Выключатель 1-клавишный', opt=['led1'], move=ROCK(1, ['led1']), arts=[
        A('11', 'Выключатель 1-клавишный', sch='1', step='11 Выключатель 1-клавишный'), A('13', 'Выключатель 1-клавишный с подсветкой', ['led1'], sch='1а', step='13 Выключатель 1-клавишный с подсветкой'),
        A('15', 'Выключатель кнопочный 1-клавишный', sch='1', spring=True), A('21', 'Выключатель 2-полюсный 1-клавишный', sch='2'), A('61', 'Переключатель 1-клавишный', sch='6'),
        A('63', 'Переключатель 1-клавишный с подсветкой', ['led1'], sch='6а'), A('71', 'Переключатель перекрёстный 1-клавишный', sch='7')]),
    'atlas-switch2': dict(SW, name='Выключатель 2-клавишный', opt=['led1', 'led2', 'arrow1', 'arrow2'], move=ROCK(2, ['led1', 'led2', 'arrow1', 'arrow2']), arts=[
        A('51', 'Выключатель 2-клавишный', sch='5', step='51 Выключатель 2-клавишный'), A('53', 'Выключатель 2-клавишный с подсветкой', ['led1', 'led2'], sch='5а'),
        A('17', 'Выключатель кнопочный 2-клавишный', sch='5', spring=True), A('19', 'Выключатель жалюзи', ['arrow1', 'arrow2'], step='19 Выключатель жалюзи'),
        A('65', 'Переключатель 2-клавишный', sch='6+6'), A('73', 'Переключатель перекрёстный 2-клавишный', sch='7+7')]),
    'atlas-switch3': dict(SW, name='Выключатель 3-клавишный', drop=['led1', 'led2'], move=ROCK(3), arts=[A('31', 'Выключатель 3-клавишный', sch='1+1+1', step='31 Выключатель 3-клавишный')]),
    'atlas-card': dict(name='Выключатель карточный', use=[CHS], front=17.8, back=22.2, dia=55, total=40, arts=[A('14', 'Выключатель карточный', sch='1', step='14 Выключатель карточный')]),
    'atlas-net1': dict(name='Розетка информационная 1-местная', use=[CH], front=12, back=26, dia=55, total=38, opt=J8 + D6, arts=[
        A('83', 'Розетка RJ45 кат. 5e', J8, step='83 Розетка RJ45'), A('86', 'Розетка RJ45 кат. 6A экранированная', J8, tint=METAL),
        A('81', 'Розетка телефонная RJ11', J6, step='81 Розетка RJ11'), A('84', 'Накладка Keystone 1-местная', back=22, step='84 Накладка Keystone 1')]),
    'atlas-net2': dict(name='Розетка информационная 2-местная', use=[CH], front=12, back=26, dia=55, total=38, opt=J8, drop=D6, arts=[
        A('85', 'Розетка 2×RJ45 кат. 5e', J8, step='85 Розетка 2xRJ45'), A('88', 'Розетка 2×RJ45 кат. 6A экранированная', J8, tint=METAL),
        A('90', 'Накладка Keystone 2-местная', back=22, step='90 Накладка Keystone 2')]),
    'atlas-tv': dict(name='Розетка TV', use=[CH], front=12, back=22, dia=55, total=34, arts=[A('91', 'Розетка TV оконечная 1 дБ', step='91 Розетка TV'), A('92', 'Розетка TV проходная 4 дБ')]),
    'atlas-tvc': dict(name='Розетка TV, коннектор', use=[CH], front=12, back=23, dia=55, total=35, arts=[A('93', 'Розетка TV (коннектор)', step='93 Розетка TV коннектор')]),
    'atlas-tvnet': dict(name='Розетка TV + RJ45', use=[CHU], front=10.6, back=21.3, dia=48.8, total=31.9, drop=D6, arts=[A('89', 'Розетка TV + RJ45 кат. 5e', step='89 Розетка TV+RJ45')]),
    'atlas-hdmi': dict(name='Розетка HDMI', use=[EARS], front=11.5, back=20.5, total=32, arts=[A('80', 'Розетка HDMI', step='80 Розетка HDMI')]),
    'atlas-hdminet': dict(name='Розетка RJ45 + HDMI', use=[EARS], front=12, back=22, total=34, drop=D6, arts=[A('82', 'Розетка RJ45 + HDMI', step='82 Розетка RJ45+HDMI')]),
    'atlas-usb': dict(name='Розетка USB', use=[CHU], front=12.1, back=26.9, total=39, coverW=55.3, box=[34, 40], opt=['markAA', 'markAC'] + USBA('AR') + USBA('CR'), arts=[
        A('33', 'Розетка USB A+A 2,1 A', ['markAA'] + USBA('AR'), step='33 Розетка USB A+A'), A('39', 'Розетка USB A+C 2,4 A', ['markAC'] + USBA('CR'), step='39 Розетка USB A+C')]),
    'atlas-usbpd': dict(name='Розетка USB PD', use=[CHU], front=10.5, back=30.2, total=40.7, coverW=55.3, box=[51, 51], opt=['mark45', 'mark65', 'plate65', 'num65'] + USBA('AL'), arts=[
        A('29', 'Розетка USB A+C 45 Вт', ['mark45'] + USBA('AL'), step='29 Розетка USB A+C 45 Вт'), A('27', 'Розетка USB C 65 Вт', ['mark65', 'plate65', 'num65'], step='27 Розетка USB C 65 Вт')]),
    'atlas-socketusb': dict(name='Розетка 2К+З с USB', use=[CHM], front=11.3, back=27.3, total=38.6, opt=USBA('AR') + USBA('CR'), arts=[
        A('30', 'Розетка с зарядкой USB A+A', USBA('AR'), step='30 Розетка с USB A+A'), A('32', 'Розетка с зарядкой USB A+C', USBA('CR'), step='32 Розетка с USB A+C', tint={'bezCR': '#d9dbdc'})]),
    'atlas-dimmer': dict(name='Светорегулятор поворотно-нажимной', use=[CHM], front=21.5, back=30.5, total=52, move=[TURN(270), {'parts': ['knob', 'dot'], 'kind': 'push', 'axis': [0, -1, 0], 'mm': 1}],
                         arts=[A('23', 'Светорегулятор 400 Вт', step='23 Диммер')]),
    'atlas-thermo': dict(name='Термостат тёплого пола 10 А', use=[EARP], front=17.9, back=33.6, total=51.5, box=[48, 48], move=[TURN(240)], arts=[A('35', 'Термостат электронный для тёплого пола', step='35 Термостат')], shade={'scale': -13, 'dot': -20, 'slit': -22}),
    'atlas-mono': dict(name='Термостат программируемый 16 А', use=[CHU], front=17, back=26, total=43, coverW=86, mono=True, surf={'lit': ['lcd']}, arts=[
        A('38', 'Термостат электронный, программируемый, 16 А', step='38 Термостат программируемый')]),
    'atlas-audio': dict(name='Аудиорозетка', use=[CH], front=29, back=22, dia=55, total=42, arts=[A('87', 'Аудиорозетка', step='87 Аудиорозетка')]),
    'atlas-cable': dict(name='Вывод кабеля', use=[CH], front=27, back=22, dia=55, total=49, arts=[A('99', 'Вывод кабеля', step='99 Вывод кабеля')]),
    'atlas-cap': dict(name='Заглушка без суппорта', front=12, back=0, total=9.1, coverW=56.2, arts=[A('09', 'Заглушка без суппорта', step='09 Заглушка')]),
    'atlas-adapter': dict(name='Адаптер 45 × 45', use=[EARP], front=12, back=0, total=12, hole=45, arts=[A('08', 'Адаптер 45 × 45', step='08 Адаптер 45x45')]),
}
