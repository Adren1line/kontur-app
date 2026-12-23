"""Данные рамок AtlasDesign: габариты и артикулы — каталог 4842955.pdf (с. 65, 73, 74, 76, 77, 79, 83, 213). Из них pack_atlas.py пишет model.json.

posts — сколько постов есть в каталоге; size — габариты A…E, подписанные в таблице с. 213; art — артикул: n — число постов;
cols  — [название, артикул, цвет лица, цвет второй части]; цвет — образец каталога (плашка таблицы) или фото, для вида на экране.
"""
STD = {1: 83, 2: 154, 3: 225, 4: 296, 5: 367}
SW = {'01': ('белый', '#f4f4f2'), '02': ('бежевый', '#d1c1b7'), '03': ('алюминий', '#95999d'), '04': ('жемчуг', '#dcd9d4'), '05': ('шампань', '#766b5b'), '06': ('мокко', '#3a3b3a'), '07': ('грифель', '#566469'),
      '08': ('изумруд', '#2d434b'), '09': ('сталь', '#bbbdbf'), '10': ('карбон', '#34383b'), '11': ('аквамарин', '#0f466e'), '12': ('песочный', '#cec5b9'), '13': ('лотос', '#ecefef'), '14': ('базальт', '#3d454a')}
SMW, SMB = '#dfe3e6', '#3a3d40'                               # дымчатый белый, дымчатый чёрный (подложка Air)
BLK = {'03', '05', '06', '07', '08', '09', '10', '11', '14'}
FDATA = {
    'atlas-frame': dict(key='std', series='AtlasDesign', name='Рамка универсальная AtlasDesign', posts=[1, 2, 3, 4, 5], size=STD, parts=['frame'],
                        cols=[[n, 'ATN00%s0n' % c, h] for c, (n, h) in SW.items()]),
    'atlas-frame-art': dict(key='art', series='AtlasDesign Art', name='Рамка AtlasDesign Art', posts=[1, 2], size={1: 83, 2: 154}, parts=['frame', 'insert'], insert=[77.2, 148.4], cols=[['белый', 'ATN20010n', '#f4f4f2', '#eceeec']]),
    'atlas-frame-aqua': dict(key='aqua', series='AtlasDesign Aqua', name='Рамка AtlasDesign Aqua IP44', posts=[1, 2, 3], size={1: 83, 2: 154, 3: 225}, sizeTable={3: 224}, ip=44,
                             # свои механизмы IP44 (с. 74): вид поста → артикул и цвета; моделей у них нет
                             mech44={'sc': 'ATN44••46', 'swp': 'ATN44••61', 'sw2': 'ATN44••51'}, parts=['frame', 'seal'],
                             cols=[['белый', 'ATN44010n', '#f4f4f2', '#c3c8cb'], ['карбон', 'ATN44100n', '#34383b', '#3a3d40'], ['алюминий', 'ATN44030n', '#95999d', '#a6abaf']]),
    'atlas-frame-nature': dict(key='nature', series='AtlasDesign Nature', name='Рамка AtlasDesign Nature', posts=[1, 2, 3, 4, 5], size={1: 85.4, 2: 156.5, 3: 227.6, 4: 298.7}, parts=['plate', 'base'], cols=[
        ['металл серебро', 'ATN31210n', '#d0d6da', '#232527'], ['металл латунь', 'ATN31220n', '#aaa090', '#232527'], ['металл оникс', 'ATN31230n', '#404347', '#232527'], ['дерево бамбук', 'ATN35320n', '#976a48', '#232527'],
        ['оргстекло белое', 'ATN32010n', '#d8dce1', '#eceff1'], ['оргстекло алюминий', 'ATN32030n', '#bcc5cb', '#232527'], ['оргстекло шампань', 'ATN32050n', '#a9a39d', '#232527'], ['оргстекло мокко', 'ATN32060n', '#565454', '#232527'], ['оргстекло чёрное', 'ATN32100n', '#0d1012', '#232527'],
        ['матовое оргстекло белое', 'ATN33010n', '#cbd1d8', '#eceff1'], ['матовое оргстекло чёрное', 'ATN33100n', '#2c2f31', '#232527'],
        ['стекло белое', 'ATN36010n', '#d5dadf', '#eceff1'], ['стекло грифель', 'ATN36070n', '#3c5769', '#232527'], ['стекло чёрное', 'ATN36100n', '#0b0e12', '#232527']]),
    'atlas-frame-antique': dict(key='antique', series='AtlasDesign Antique', name='Рамка AtlasDesign Antique', posts=[1, 2, 3, 4, 5], size=STD, parts=['frame'],
                                cols=[[n, 'ATN10%s0n' % c, h] for c, (n, h) in SW.items()] + [['золото', 'ATN10160n', '#8f8350']]),
    'atlas-frame-air': dict(key='air', series='AtlasDesign Air', name='Рамка AtlasDesign Air', posts=[1, 2, 3, 4, 5], size=STD, parts=['frame', 'base'],
                            cols=[[n + ' / дымчатый ' + ('чёрный' if c in BLK else 'белый'), 'ATN22%s0n' % c, h, SMB if c in BLK else SMW] for c, (n, h) in SW.items()]
                            + [['белый / дымчатый чёрный', 'ATN22510n', '#f4f4f2', SMB], ['шампань / дымчатый белый', 'ATN22550n', '#766b5b', SMW]]),
}
FPART = {'frame': 'Рамка', 'insert': 'Место под шаблон Art', 'seal': 'Уплотнительная вставка IP44', 'plate': 'Плита из натурального материала', 'base': 'Основание'}
