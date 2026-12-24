"""Данные записей BTicino Living Now: артикулы, размеры, части. Источники — База знаний, «BTicino — Living Now и подрозетники».
back — «Built-in depth» с карточки изделия bticino.com; w — модулей; cover — клавиша (• — цвет W / G / M); extra — что ещё нужно на механизм."""
COLS = {'белый': ('W', '#f2f2ef'), 'чёрный': ('G', '#343537'), 'песочный': ('M', '#cbc3b5')}
HALF = [['K4949', 2, 'Заглушка 1/2 модуля Living Now']]


def pair(mod, art, name, back, cov, m2=None, parts=(), one=True, **o):
    """Варианты механизма: 1 модуль и 2 модуля (своим артикулом m2 или обычный с двумя заглушками K4949)."""
    L = [dict(k=art, mod=mod, w=1, art=art, name=name, back=back, cover='K•' + cov, parts=['cover1', *parts], **o)] if one else []
    L.append(dict(k=(m2 or art) + ('' if m2 else '-2'), mod=mod, w=2, art=m2 or art, name=name, back=back, cover='K•' + cov + 'M2', parts=['cover2', 'half', *parts], **({} if m2 else {'extra': HALF}), **o))
    return L


def one(mod, art, name, back, cov, w=1, parts=(), **o):
    return [dict(k=art, mod=mod, w=w, art=art, name=name, back=back, cover='K•' + cov, parts=list(parts), **o)]


SW, SWP, BTN = 'Выключатель 1-клавишный 10 AX', 'Переключатель проходной 10 AX', 'Кнопка 10 А, 1 НО'
def glass(edge, mid, key, n=9):
    """Цвета лица термостата: стекло, n полос подсветки от края к середине, кнопки, датчик."""
    a, b = ([int(c[i:i + 2], 16) for i in (1, 3, 5)] for c in (edge, mid))
    q = lambda t: '#' + ''.join('%02x' % round(x + (y - x) * t) for x, y in zip(a, b))
    return {'glass': edge, **{'band%d' % (i + 1): q((i + 1) / n) for i in range(n)}, 'key': key, 'dim': q(.3)}


DATA = {
    'bt-switch': dict(name='Выключатель, переключатель, кнопка Living Now', front=2, back=32, arts=pair('sw1', 'K4001', SW, 32, '01', 'K4001M2A') + one('sw1', 'K4001A', SW + ', автоматические клеммы', 32, '01', parts=['cover1'])
                      + pair('swp', 'K4003', SWP, 32, '01', 'K4003M2A') + one('swp', 'K4003A', SWP + ', автоматические клеммы', 32, '01', parts=['cover1']) + pair('btn', 'K4005', BTN, 30, '01', 'K4005M2A')),
    'bt-switch4': dict(name='Переключатель перекрёстный Living Now', front=2, back=30, arts=pair('swx', 'K4004', 'Переключатель перекрёстный 10 AX', 30, '01')),
    'bt-shutter': dict(name='Выключатель жалюзи Living Now', front=2, back=29, arts=pair('shut', 'K4027', 'Выключатель жалюзи 1-0-2, 10 AX', 29, '06') + pair('shut', 'K4037N', 'Кнопка жалюзи двойная с блокировкой, 10 А', 33, '05')),
    'bt-dimmer': dict(name='Светорегулятор Living Now', front=2, back=35, arts=one('dim', 'K4418', 'Светорегулятор нажимной, 3 провода, LED 150 Вт', 35, '01N', parts=['cover1'])
                      + one('dim', 'K4418M2', 'Светорегулятор нажимной, 3 провода, LED 150 Вт', 35, '01M2N', 2, ['cover2', 'half']) + one('dim', 'K4419M2', 'Светорегулятор нажимной, 2 провода, LED 150 Вт', 35, '01M2P', 2, ['cover2', 'half'])),
    'bt-socket': dict(name='Розетка 2К+З 16 А Living Now', front=10, back=31.5, arts=[dict(k=a + s, mod='s', w=w, art=a, name=n, back=31.5, cover='K•04' + c, parts=p, **x) for a, n in (('K•4141', 'Розетка 2К+З 16 А, немецкий стандарт, винтовые клеммы'), ('K•4141A', 'Розетка 2К+З 16 А, немецкий стандарт, автоматические клеммы'))
                       for s, w, c, p, x in (('', 2, '', ['cover2'], {}), ('-3', 3, 'M3', ['cover3', 'half'], {'extra': HALF}))]),
    'bt-socketusb': dict(name='Розетка 2К+З с USB C Living Now', front=10, back=48, arts=one('su', 'K•4140A16USB', 'Розетка 2К+З 16 А с USB C 18 Вт', 48, '68', 2, ['cover2'])),
    'bt-rj45': dict(name='Розетка RJ45 Living Now', front=10, back=31, arts=pair('rj', 'K•4279C6', 'Розетка RJ45 кат. 6 UTP', 31, '07') + pair('rj', 'K•4279C5E', 'Розетка RJ45 кат. 5e UTP', 31, '07') + one('rj', 'K•4279C6F', 'Розетка RJ45 кат. 6 FTP', 31, '07', parts=['cover1'])
                    + one('rj', 'K•4279C6S', 'Розетка RJ45 кат. 6 STP', 31, '07', parts=['cover1']) + one('rj', 'K•4279C6A', 'Розетка RJ45 кат. 6A UTP', 31, '07', parts=['cover1'])),
    'bt-rj11': dict(name='Розетка RJ11 Living Now', front=10, back=16, arts=pair('tel', 'K•4258RJ11', 'Розетка телефонная RJ11', 16, '07')),
    'bt-tv': dict(name='Розетка ТВ Living Now', front=9.2, back=22, arts=pair('tv', 'K4202D', 'Розетка ТВ прямая, штекер Ø9,5', 22, '08')),
    'bt-tvf': dict(name='Розетка ТВ F Living Now', front=9.2, back=22, arts=pair('tv', 'K4202F', 'Розетка ТВ, разъём F', 22, '08')),
    'bt-tvsat': dict(name='Розетка ТВ + SAT Living Now', front=9.2, back=22, arts=one('tv', 'K4214D', 'Розетка ТВ + SAT', 22, '09', parts=['cover1'])),
    'bt-hdmi': dict(name='Розетка HDMI Living Now', front=6.5, back=40, arts=one('hdmi', 'K4284P', 'Розетка HDMI с кабелем 15 см', 40, '14', parts=['cover1'])),
    'bt-rca': dict(name='Аудиорозетка 2×RCA Living Now', front=9.4, back=21.5, arts=pair('audio', 'K•4269R', 'Аудиорозетка 2×RCA', 21.5, '07')),
    'bt-speaker': dict(name='Розетка для колонки Living Now', front=10.4, back=20, arts=pair('audio', 'K•4294', 'Розетка для колонки, 2 зажима', 20, '07')),
    'bt-usbc': dict(name='Розетка USB C Living Now', front=9.3, back=33, arts=one('usb', 'K4192C', 'Розетка USB C 20 Вт (зарядная)', 33, '11C', parts=['cover1'])),
    'bt-card': dict(name='Выключатель карточный Living Now', front=24.7, back=31.5, arts=one('card', 'K4549', 'Выключатель карточный', 31.5, '22', 3, extra=HALF)),
    'bt-thermo': dict(name='Термостат Living Now', front=9.8, back=40, arts=[dict(k='K•4441', mod='therm', w=2, art='K•4441', name='Термостат комнатный, отопление / охлаждение, 110–240 В, реле 5 (2) А', back=40, parts=[])],
                      skin={'белый': glass('#eceded', '#cbccd0', '#b2b5b6'), 'чёрный': glass('#222325', '#2e2f32', '#8d9092'), 'песочный': glass('#c6bdb0', '#aea599', '#8b908c')}),
    'bt-cable': dict(name='Вывод кабеля Living Now', front=10, back=18, arts=pair('cable', 'K4953', 'Вывод кабеля Ø9', 18, '08')),
    'bt-blank': dict(name='Заглушка Living Now', front=1.5, back=12, arts=pair('blank', 'K4950', 'Заглушка 1 модуль', 12, '00')),
}
# часть: (подпись, цвет, группа)
PART = {
    'cover': ('Клавиша (накладка)', '#f2f2ef', 'face'), 'cover1': ('Клавиша (накладка)', '#f2f2ef', 'face'), 'cover2': ('Клавиша (накладка), 2 модуля', '#f2f2ef', 'face'), 'cover3': ('Клавиша (накладка), 3 модуля', '#f2f2ef', 'face'), 'led': ('Световая черта', '#dfe5e6', 'face'), 'mark': ('Знак', '#8a8d8f', 'face'),
    'glass': ('Стекло лица', '#eceded', 'face'), **{'band%d' % i: ('Экран: подсветка', '#d8d9db', 'face') for i in range(1, 10)}, 'lit': ('Экран: светящиеся знаки', '#ffffff', 'face'), 'key': ('Сенсорные кнопки', '#b4b7b8', 'face'), 'dim': ('Датчик освещённости', '#dfe1e2', 'face'),
    'usb': ('Гнездо USB C', '#2a2c2f', 'inner'), 'cup': ('Розетка: гнездо', '#f2f2ef', 'inner'), 'insert': ('Розетка: вставка', '#f2f2ef', 'inner'), 'label': ('Окно маркировки', '#e9edee', 'inner'), 'cav': ('Полость', '#191b1d', 'inner'),
    'shutter': ('Защитные шторки', '#77747d', 'inner'), 'earth': ('Контакт заземления', '#c7ccd2', 'inner'), 'pin': ('Контакты', '#c9a14a', 'inner'), 'plug': ('Втулка гнезда', '#2f3134', 'inner'), 'ring': ('Экран гнезда', '#c7ccd2', 'inner'), 'white': ('Кольцо RCA белое', '#f0f0ee', 'inner'), 'red': ('Красный контакт', '#c0352b', 'inner'),
    'rock': ('Качалка выключателя', '#4a4d51', 'plate'), 'half': ('Заглушка 1/2 модуля K4949', '#2f3134', 'plate'), 'body': ('Механизм: корпус', '#34373a', 'back'), 'term': ('Клеммы', '#b9bdc1', 'back'), 'black': ('Чёрный зажим', '#26282b', 'inner'), 'cord': ('Кабель и чёрные детали', '#222427', 'back'),
}
TINT = ('cup', 'insert')                                      # части в цвете клавиши (механизм выпускается в трёх цветах)
FIN = [  # отделка рамок: код, название, цвет (по фото каталога), материал
    ('KW', 'белый', '#f2f2ef', 'технополимер'), ('ZW', 'золото', '#cbb892', 'замак'), ('NW', 'луна', '#8b9496', 'замак'), ('DW', 'лёд', '#dcdde0', 'технополимер'), ('DA', 'небо', '#cbd6d2', 'технополимер'), ('MW', 'пиксель', '#e9e9e7', 'технополимер'),
    ('KM', 'песочный', '#cbc3b5', 'технополимер'), ('ZM', 'медь', '#b28e87', 'замак'), ('LM', 'дуб', '#a98863', 'дерево'), ('DM', 'аура', '#b8abb6', 'технополимер'), ('MM', 'оптик', '#bcafa4', 'технополимер'),
    ('KG', 'чёрный', '#343537', 'технополимер'), ('NG', 'космос', '#3c423c', 'замак'), ('ZG', 'сталь', '#9b9c9d', 'замак'), ('LG', 'орех', '#3a2c26', 'дерево'), ('DG', 'ночь', '#1f1b1e', 'технополимер')]
PLATES = {'bt': {'2': ['KA4802', 102.5, 10.7], '3': ['KA4803', 125, 9.7], '4': ['KA4804', 147.5, 9.7], '6': ['KA4806', 192.5, 10.7]}, 'round': {'1': ['KA4802', 102.5, 10.7], '2': ['KA4802M2', 173.5, 11.3], '3': ['KA4802M3', 244.5, 11.3], '4': ['KA4802M4', 315.5, 11.3]}}
SUP = {'bt-k4702': dict(art='K4702', n=2, size=[76, 72], front=6.3, back=12), 'bt-k4703': dict(art='K4703', n=3, size=[113, 72], front=2, back=17), 'bt-k4704': dict(art='K4704', n=4, size=[135.5, 72], front=2, back=17), 'bt-k4706': dict(art='K4706', n=6, size=[187, 72], front=3, back=17)}


def kx(n, pitch, d0=20.2, d1=48.6, w=25, extra=()):
    L = [((i - (n - 1) / 2) * pitch, w, d0, d1) for i in range(n)] + list(extra)
    return [('ko%s%d' % ('T' if s > 0 else 'B', i + 1), s, *q) for s in (1, -1) for i, q in enumerate(L)]


def kz(cs, w=20, d0=17, d1=48.6):
    return [('ko%s%d' % ('L' if s > 0 else 'R', i + 1), s, c, w, d0, d1) for s in (1, -1) for i, c in enumerate(cs)]


C45 = [(1, 1, 45), (1, -1, -45), (-1, 1, 135), (-1, -1, -135)]


def soft(px, pz, ws, extra=()):
    return [('ko%d' % (i + 1), sx * px, sz * pz, a, ws[i]) for i, (sx, sz, a) in enumerate(C45)] + [('ko%d' % (i + 5), *e) for i, e in enumerate(extra)]


BOX = {
    'bt-502e': dict(art='502E', n=2, wall='solid', A=71, B=70.8, E=52.7, dep=48, kx=kz((-16, 16), 20, 16, 36), kz=[('ko%s%d' % (p, i + 1), s, c, 20, 16, 36) for p, s in (('T', 1), ('B', -1)) for i, c in enumerate((-16, 16))],
                    kbase=[('koD%d' % (i + 1), x, z) for i, (x, z) in enumerate([(a, b) for a in (-14.2, 14.2) for b in (-19.6, 19.6)])], text='70 × 70 × 50 мм'),
    'bt-503e': dict(art='503E', n=3, wall='solid', A=74, B=107, E=51.3, dep=50, collar=(62.2, 97.5), body=(72, 98.8), screws=[(41.75, 0), (-41.75, 0)], kx=kx(3, 25.9), kz=kz((-17.7, 17.7)), kb=[('koD1', 25), ('koD2', -25)], text='108 × 74 × 53,5 мм'),
    'bt-504e': dict(art='504E', n=4, wall='solid', A=74, B=132, E=51.3, dep=50, collar=(62.2, 122.5), body=(72, 123.8), screws=[(54.25, 0), (-54.25, 0)], kx=kx(4, 26), kz=kz((-17.7, 17.7)), kb=[('koD1', 34), ('koD2', -34)], text='133 × 74 × 53,5 мм'),
    'bt-506l': dict(art='506L', n=6, wall='solid', A=90, B=186, E=51.3, dep=50, collar=(61.5, 171), body=(72, 176), ends=(26, 11), screws=[(z, x) for z in (50, -50) for x in (30, -30)],
                    kx=kx(3, 28.7, extra=[(69.5, 20, 20.2, 48.6), (-69.5, 20, 20.2, 48.6)]), kz=kz((-14, 14)), kb=[('koD1', 49), ('koD2', -49)], text='183,5 × 90 × 53,5 мм'),
    'bt-pb502n': dict(art='PB502N', n=1, m=2, wall='hollow', B=71, E=50, dep=48, step=0, screws=[(30, 0), (-30, 0), (0, 30), (0, -30)], claws=[], soft=soft(23.5, 23.5, (25, 20, 25, 20)), text='Ø71 × 50,5 мм'),
    'bt-pb503n': dict(art='PB503N', n=2, m=3, wall='hollow', B=110, E=52, dep=50, step=41, screws=[(41.75, 0), (-41.75, 0)], claws=[(51.5, 0), (-51.5, 0)], soft=soft(24.8, 45.3, (25,) * 4), text='110 × 71 × 52 мм'),
    'bt-pb504n': dict(art='PB504N', n=2, m=4, wall='hollow', B=132, E=52, dep=50, step=63.5, screws=[(54.25, 0), (-54.25, 0)], claws=[(62.8, 0), (-62.8, 0)], soft=soft(24.8, 56.55, (25,) * 4, [(33.4, 17, 0, 20), (-33.4, -17, 180, 20)]), text='132,5 × 71 × 52 мм'),
    'bt-pb506n': dict(art='PB506N', n=3, m=6, wall='hollow', B=183, E=52, dep=50, step=57.5, screws=[(z, x) for z in (50, -50) for x in (30, -30)], claws=[(88.5, 0), (-88.5, 0), (0, 32), (0, -32)], soft=soft(24.8, 82.3, (25,) * 4, [(33.4, 18, 0, 25), (-33.4, -18, 180, 25)]), text='183 × 71 × 52 мм'),
}
