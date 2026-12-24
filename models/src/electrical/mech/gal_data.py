"""Данные записей ArtGallery: механизмы (GDATA) и рамки (GFRAMES). Каталог 4842955.pdf (с. 42–53, 212), паспорта GAL00.. (api.systeme.ru), каталог серии 4862360.pdf.

Поля — как в atlas_data.py; отличия: ser — серия записи; use[].sink — на сколько мм части AtlasDesign утоплены в стену, use[].z — сдвиг вверх, use[].opt — части, которые рисуются,
только если названы в arts[].parts; art — 'GAL00••NN'. Цвета механизмов — 11: у двух термостатов только белый и карбон.
"""
from atlas_data import D6, J8, METAL, USBA, W

GCOL = {'белый': '01', 'алюминий': '03', 'шампань': '05', 'мокко': '06', 'грифель': '07', 'сталь': '09', 'карбон': '10', 'аквамарин': '11', 'песочный': '12', 'лотос': '13', 'базальт': '14'}
BW = [c for c in GCOL.values() if c not in ('01', '10')]
KIND = {'11': 'sw1', '13': 'sw1', '61': 'swp', '71': 'swx', '15': 'btn', '16': 'btn', '51': 'sw2', '53': 'sw2', '65': 'swp2', '73': 'swx2', '17': 'btn2', '19': 'shut', '14': 'card',
        '83': 'rj', '86': 'rj', '84': 'ks1', '85': 'rj2', '88': 'rj2', '90': 'ks2', '91': 'tv', '92': 'tv', '93': 'tv', '89': 'tvrj', '80': 'hdmi', '29': 'usb', '27': 'usb', '32': 'su', '23': 'dim',
        '35': 'therm', '38': 'therm', '99': 'cable', '09': 'blank', '46': 'sc'}
QUICK = {'11', '13', '51', '53', '19', '15', '17', '61', '65', '71', '46'}


def G(s, n, parts=(), **k):
    r = {'k': s, 'art': 'GAL00••' + s, 'name': n, 'mod': KIND[s]}
    if parts:
        r['parts'] = list(parts)
    if s in QUICK:
        r['quick'] = {'art': r['art'] + 'S'}
    r.update(k)
    return r


SUP = {'id': 'atlas-chassis', 'parts': ['support', 'mscrew']}
CH = {'id': 'atlas-chassis', 'parts': ['support', 'mscrew', 'tray', 'claw', 'cscrew']}
CHS = {'id': 'atlas-chassis', 'parts': ['support', 'mscrew', 'clawS', 'cscrewS']}
SWB = {'id': 'atlas-switch1', 'parts': ['base', 'cav', 'body', 'lever']}
SW = dict(use=[SWB, CHS], front=15.6, back=23, total=38, dia=55)
SOCK = {'id': 'atlas-socket', 'parts': ['support', 'mscrew', 'body', 'term', 'claw', 'cscrew']}
IN = lambda i, parts, sink, **k: {'id': i, 'parts': parts, 'sink': sink, **k}
ROCK = lambda n, led: [{'parts': ['key%d' % (i + 1)] + [p for p in led if n == 1 or p.endswith(str(i + 1))], 'kind': 'rock', 'axis': [1, 0, 0], 'at': [0, 6, 0], 'deg': [0, 7.2]} for i in range(n)]
TVI = ['fun', 'conn', 'diel', 'pin', 'hold', 'shield', 'term']
# лицо термостатов: стекло и свечение знаков по цвету механизма — белый по каталогу (с. 46), карбон по фото GAL001038
SCR = lambda lit: dict(surf={'glass': ['glass'], 'lit': ['lit', 'litG', 'litY', 'key']}, skin={'белый': {'glass': '#a9b5bd', 'lit': lit, 'key': '#e6edf1'}, 'карбон': {'glass': '#191a1c', 'lit': '#f6f6f8', 'key': '#dcdee2'}})
GDATA = {
    'gal-socket': dict(name='Розетка 2К+З', use=[IN('atlas-socketusb', ['well', 'shutter', 'earth'], 1.2, z=3.2, opt=['shutter']), IN('atlas-socketusb', ['screw'], .7, z=3.2), IN('atlas-socket', ['cav', 'sleeve'], 1.6, opt=['cav', 'sleeve']), SOCK], front=10.4, back=30, dia=55, mods=['s', 's32'], arts=[
        {'k': '43', 'label': 'винтовые клеммы, без шторок', 'art': 'GAL00••43', 'back': 32, 'parts': ['cav', 'sleeve']}, {'k': '43S', 'label': 'быстрозажимные клеммы, без шторок', 'art': 'GAL00••43S', 'parts': ['cav', 'sleeve']},
        {'k': '45', 'label': 'винтовые клеммы, со шторками', 'art': 'GAL00••45', 'back': 32, 'parts': ['shutter'], 'step': '45 Розетка'}, {'k': '45S', 'label': 'быстрозажимные клеммы, со шторками', 'art': 'GAL00••45S', 'parts': ['shutter']}]),
    'gal-lid': dict(name='Розетка 2К+З с крышкой', use=[SOCK], opt=['ip44'], front=17, back=30, total=47, dia=55, arts=[G('46', 'Розетка с заземлением, со шторками, с крышкой', step='46 Розетка с крышкой')]),
    'gal-switch1': dict(SW, name='Выключатель 1-клавишный', opt=['led1', 'ip44'], move=ROCK(1, ['led1']), arts=[
        G('11', 'Выключатель 1-клавишный', sch='1', step='11 Выключатель 1-клавишный'), G('13', 'Выключатель 1-клавишный с подсветкой', ['led1'], sch='1а', step='13 Выключатель 1-клавишный с подсветкой'),
        G('15', 'Выключатель кнопочный 1-клавишный', sch='1', spring=True), G('16', 'Выключатель кнопочный 1-клавишный с подсветкой', ['led1'], sch='6а', spring=True),
        G('61', 'Переключатель 1-клавишный', sch='6'), G('71', 'Переключатель перекрёстный 1-клавишный', sch='7')]),
    'gal-switch2': dict(SW, name='Выключатель 2-клавишный', opt=['led1', 'led2', 'arrow1', 'arrow2'], move=ROCK(2, ['led1', 'led2', 'arrow1', 'arrow2']), arts=[
        G('51', 'Выключатель 2-клавишный', sch='5', step='51 Выключатель 2-клавишный'), G('53', 'Выключатель 2-клавишный с подсветкой', ['led1', 'led2'], sch='5а'),
        G('17', 'Выключатель кнопочный 2-клавишный', sch='5', spring=True), G('19', 'Выключатель жалюзи', ['arrow1', 'arrow2'], sch='4', step='19 Выключатель жалюзи'),
        G('65', 'Переключатель 2-клавишный', sch='6+6'), G('73', 'Переключатель перекрёстный 2-клавишный', sch='7+7')]),
    'gal-card': dict(name='Выключатель карточный', use=[{**SWB, 'parts': ['cav', 'body', 'lever']}, CHS], front=15.7, back=23, total=38, dia=55, arts=[
        G('14', 'Выключатель карточный', sch='1', art='GAL00••14S', step='14 Выключатель карточный')]),
    'gal-net1': dict(name='Розетка информационная 1-местная', use=[IN('atlas-net1', J8 + ['hold'], 1.6, opt=J8), CH], front=10.4, back=28, dia=55, drop=D6, arts=[
        G('83', 'Розетка RJ45 кат. 5e', J8, step='83 Розетка RJ45'), G('86', 'Розетка RJ45 кат. 6A экранированная', J8, tint=METAL), G('84', 'Накладка Keystone 1-местная', back=22)]),
    'gal-net2': dict(name='Розетка информационная 2-местная', use=[IN('atlas-net2', J8 + ['hold'], 1.6, opt=J8), CH], front=10.4, back=28, dia=55, drop=D6, arts=[
        G('85', 'Розетка 2×RJ45 кат. 5e', J8, step='85 Розетка 2xRJ45'), G('88', 'Розетка 2×RJ45 кат. 6A экранированная', J8, tint=METAL), G('90', 'Накладка Keystone 2-местная', back=22)]),
    'gal-tv': dict(name='Розетка TV', use=[IN('atlas-tv', TVI, 1.6), CH], front=10.4, back=23.6, dia=55, arts=[
        G('91', 'Розетка TV оконечная 1 дБ', step='91 Розетка TV'), G('92', 'Розетка TV проходная 4 дБ'), G('93', 'Розетка TV (коннектор)', back=24.6)]),
    'gal-tvnet': dict(name='Розетка TV + RJ45', use=[IN('atlas-tvnet', J8 + TVI, .2), SUP], front=10.4, back=21.5, total=33, dia=55, drop=D6, arts=[G('89', 'Розетка TV + RJ45 кат. 5e', step='89 Розетка TV+RJ45')]),
    'gal-hdmi': dict(name='Розетка HDMI', use=[CH], front=10.4, back=22, dia=55, arts=[G('80', 'Розетка HDMI', step='80 Розетка HDMI')]),
    'gal-usbpd': dict(name='Розетка USB PD', use=[IN('atlas-usbpd', ['mark', 'mark45', 'mark65', 'plate65', 'num65', 'hold', 'body', 'term'] + USBA('CR') + USBA('AL'), .1, opt=['mark45', 'mark65', 'plate65', 'num65'] + USBA('AL')), SUP],
                      front=10.4, back=30.3, box=[51, 51], arts=[
        G('29', 'Розетка USB A+C 45 Вт', ['mark45'] + USBA('AL'), step='29 Розетка USB A+C 45 Вт'), G('27', 'Розетка USB C 65 Вт', ['mark65', 'plate65', 'num65'], step='27 Розетка USB C 65 Вт')]),
    'gal-socketusb': dict(name='Розетка 2К+З с USB', use=[IN('atlas-socketusb', ['well', 'shutter', 'earth', 'screw', 'hold', 'body', 'cav'] + USBA('AL') + USBA('CR'), .6), IN('atlas-socketusb', ['supportS'], 0), {'id': 'atlas-chassis', 'parts': ['mscrew']}],
                          front=10.7, back=32.8, total=43.5, drop=USBA('AR'), arts=[G('32', 'Розетка с зарядкой USB A+C', step='32 Розетка с USB A+C', tint={'bezCR': '#d9dbdc'})]),
    'gal-dimmer': dict(name='Светорегулятор поворотно-нажимной', use=[IN('atlas-dimmer', ['supportD', 'body', 'term'], 0), {'id': 'atlas-chassis', 'parts': ['mscrew']}], front=16, back=30.5, total=46.5,
                       move=[{'parts': ['knob'], 'kind': 'turn', 'axis': [0, 1, 0], 'at': [0, 0, 0], 'deg': [0, 270]}], arts=[G('23', 'Светорегулятор 400 Вт', step='23 Диммер')]),
    'gal-thermo': dict(name='Термостат рамочный с Wi-Fi', use=[SUP], front=10.4, back=28.5, arts=[G('35', 'Термостат рамочный с Wi-Fi, 16 А', noCol=BW, step='35 Термостат рамочный')], **SCR('#ffffff')),
    'gal-mono': dict(name='Термостат моноблочный с Wi-Fi', use=[SUP], front=14.5, back=28.5, total=43, coverW=87, mono=True, arts=[G('38', 'Термостат моноблочный с Wi-Fi, 16 А', noCol=BW, step='38 Термостат моноблочный')], **SCR('#fbf2cf')),
    'gal-cable': dict(name='Вывод кабеля', use=[{'id': 'atlas-chassis', 'parts': ['support', 'mscrew', 'tray']}, IN('atlas-cable', ['hold', 'clamp', 'term'], 0)], front=17, back=11, total=28, dia=55, arts=[G('99', 'Вывод кабеля', step='99 Вывод кабеля')]),
    'gal-cap': dict(name='Заглушка с суппортом', use=[SUP], front=10.4, back=0, arts=[G('09', 'Заглушка с суппортом', step='09 Заглушка')]),
    'gal-adapter': dict(name='Адаптер для механизмов AtlasDesign', type='mech-part', front=11.8, back=0, total=9.5, art='GAL00••08'),
}
# подпись, цвет, группа — только части, которых нет в atlas_data.PART
GPART = {'lid': ('Крышка', W, 'face'), 'ip44': ('Маркировка IP44', '#6f7478', 'inner'), 'adapter': ('Адаптер', W, 'face')}
def BIG(x, z, w, h, t, three=False):
    """Крупная цифра 2 или 3 для вида издали: пять полос цвета свечения."""
    a, b = w / 2, h / 2
    L = [[-a, b - t, a, b], [-a, -t / 2, a, t / 2], [-a, -b, a, -b + t], [a - t, 0, a, b], [a - t, -b, a, 0] if three else [-a, -b, -a + t, 0]]
    return [[round(x + p[0], 2), round(z + p[1], 2), round(x + p[2], 2), round(z + p[3], 2), 'lit', 1] for p in L]


GFAR = {'gal-switch2': [[-.6, -34.5, .6, 34.5, '#9a9c9d']], 'gal-card': [[-28, 14.6, 28, 15.6, '#2f3236']], 'gal-net1': [[-8.8, -16.5, 8.8, 3, '#8d9296']], 'gal-net2': [[-19, -16.5, 19, 3, '#8d9296']],
        'gal-tv': [[-8, -8, 8, 8, '#6f757a']], 'gal-tvnet': [[-17, -8, -2.2, 8, '#8d9296'], [2.5, -8, 18, 8, '#6f757a']], 'gal-hdmi': [[-7.1, 1.7, 7.1, 6.5, '#3a3d40']], 'gal-usbpd': [[-15.7, -15.4, 15.7, -7.4, '#33383c']],
        'gal-socketusb': [[-20, 18, -6.6, 24, '#4a5055'], [6.6, 18, 20, 24, '#4a5055']], 'gal-dimmer': [[-14, -14, 14, 14, '#c9ccce']],
        'gal-thermo': [[-34.4, -34.4, 34.4, 34.4, 'glass'], *BIG(-7.9, 1, 9.7, 16.7, 1.3), *BIG(4.3, 1, 9.7, 16.7, 1.3, True)],
        'gal-mono': [[-43, -43, 43, 43, 'glass'], *BIG(-11.4, 2, 11.7, 17.9, 1.75), *BIG(3.3, 2, 11.7, 17.9, 1.75, True)]}
SIZE, PURE = {1: 83.5, 2: 154.5, 3: 225.5, 4: 296.5, 5: 367.5}, {1: 90, 2: 161, 3: 232, 4: 303, 5: 374}
# цвета пластика — средние по плашкам каталога серии (с. 4), как в палитре программы (device-series.js, SER_PAL.gal)
HEX = {'белый': '#f6f6f4', 'алюминий': '#c4c5c8', 'шампань': '#b9ab98', 'мокко': '#6f6557', 'грифель': '#566069', 'сталь': '#9097a0', 'карбон': '#2c2d2f', 'аквамарин': '#2c4a68', 'песочный': '#d2bdac', 'лотос': '#efefee',
       'базальт': '#424344'}
BK, WB = '#232527', '#eceff1'
GFRAMES = {
    'gal-frame': dict(key='std', series='ArtGallery', name='Рамка универсальная ArtGallery', posts=[1, 2, 3, 4, 5], size=SIZE, front=12, parts=['frame'],
                      cols=[[n, 'GAL00%s0n' % c, HEX[n]] for n, c in GCOL.items()] + [['золото', 'GAL00160n', '#ab9a63']]),
    'gal-frame-aqua': dict(key='aqua', series='ArtGallery Aqua', name='Рамка ArtGallery Aqua IP44', posts=[1, 2], size={1: 83.5, 2: 154.5}, front=13, ip=44, mech44={'sc': 'GAL44••46', 'swp': 'GAL44••61'}, parts=['frame', 'seal'],
                           cols=[[n, 'GAL44%s0n' % GCOL[n], HEX[n], '#a6abaf'] for n in ('белый', 'алюминий', 'шампань', 'карбон')]),
    'gal-frame-pure': dict(key='pure', series='ArtGallery Pure', name='Рамка ArtGallery Pure', posts=[1, 2, 3, 4, 5], size=PURE, front=12, parts=['plate', 'base'], cols=[
        ['металл алюминий', 'GAL31210n', '#a4a6a8', BK], ['металл латунь', 'GAL31220n', '#a0956c', BK], ['металл оникс', 'GAL31230n', '#454648', BK], ['металл золото', 'GAL31240n', '#b8a665', BK], ['металл медь', 'GAL31250n', '#b08a76', BK],
        ['оргстекло белое', 'GAL32010n', '#e2e5e9', WB], ['оргстекло алюминий', 'GAL32030n', '#c6c8cc', BK], ['оргстекло шампань', 'GAL32050n', '#b3a68f', BK], ['оргстекло мокко', 'GAL32060n', '#817b71', BK], ['оргстекло чёрное', 'GAL32100n', '#141416', BK],
        ['матовое оргстекло белое', 'GAL33010n', '#dadde1', WB], ['матовое оргстекло чёрное', 'GAL33100n', '#222325', BK],
        ['камень графит', 'GAL37310n', '#6c6e73', BK], ['камень оникс', 'GAL37320n', '#47484a', BK], ['камень сланец', 'GAL37330n', '#95927f', BK]]),
}
