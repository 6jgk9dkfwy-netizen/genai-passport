"""PC実践教材の練習データ（すべて架空のダミーデータ）を作る。
使い方: python3 pc/tools/make_data.py  （リポジトリのルートで実行）
乱数の種を固定しているので、何度作っても同じデータになる。
"""
import csv, random, datetime as dt
from openpyxl import Workbook
from openpyxl.styles import Font

random.seed(20261214)
OUT = 'pc/data/'

PRODUCTS = [  # コード, 商品名, カテゴリ, 単価
    ('P001', 'トマト', '野菜', 250), ('P002', 'きゅうり', '野菜', 150),
    ('P003', 'なす', '野菜', 180), ('P004', 'ほうれん草', '野菜', 200),
    ('P005', 'いちご', '果物', 600), ('P006', 'みかん', '果物', 400),
    ('P007', 'りんご', '果物', 300), ('P008', 'コロッケ', '惣菜', 120),
    ('P009', 'おにぎり', '惣菜', 150), ('P010', '煮物', '惣菜', 400),
    ('P011', 'いちごジャム', '加工品', 700), ('P012', '漬物', '加工品', 450),
]
STORES = ['本店', '駅前店']

def bold_header(ws):
    for c in ws[1]:
        c.font = Font(bold=True)

def rand_date(start, end):
    return start + dt.timedelta(days=random.randint(0, (end - start).days))

# --- L00: 小さなCSV（Day2と同じ形） -----------------------------------
rows = []
for _ in range(15):
    d = rand_date(dt.date(2026, 4, 1), dt.date(2026, 5, 31))
    p = random.choice(PRODUCTS)
    rows.append([d, p[2], random.choice(STORES), p[3] * random.randint(10, 60)])
rows.sort()
rows.insert(4, rows[3])  # わざと重複行を1つ入れる
with open(OUT + 'l00_mini.csv', 'w', encoding='utf-8-sig', newline='') as f:
    w = csv.writer(f)
    w.writerow(['日付', '商品カテゴリ', '店舗', '金額'])
    for d, cat, st, amt in rows:
        w.writerow([d.strftime('%Y/%m/%d'), cat, st, amt])

# --- L01: データの種類がまざった表 -------------------------------------
wb = Workbook(); ws = wb.active; ws.title = '売上メモ'
ws.append(['日付', '商品名', '金額', '数量'])
samples = [
    (dt.date(2026, 4, 3), 'トマト', 2500, 10), ('2026/4/5', 'きゅうり', 1500, 10),
    (dt.date(2026, 4, 8), 'いちご', '6000', 10), (dt.date(2026, 4, 10), 'コロッケ', 1200, '10'),
    ('4月12日', 'みかん', 4000, 10), (dt.date(2026, 4, 15), 'なす', '1,800円', 10),
    (dt.date(2026, 4, 18), '煮物', 4000, 10), (dt.date(2026, 4, 20), 'りんご', 3000, 10),
]
for r in samples:
    ws.append(list(r))
for row in ws.iter_rows(min_row=2, max_col=1):
    for c in row:
        if isinstance(c.value, dt.datetime) or isinstance(c.value, dt.date):
            c.number_format = 'yyyy/mm/dd'
bold_header(ws); ws.column_dimensions['A'].width = 14
wb.save(OUT + 'l01_types.xlsx')

# --- L02〜L09: 直売所の売上（2026年1〜6月） -----------------------------
sales = []
for _ in range(180):
    d = rand_date(dt.date(2026, 1, 5), dt.date(2026, 6, 28))
    code, name, cat, price = random.choice(PRODUCTS)
    qty = random.randint(3, 40)
    sales.append([d, random.choice(STORES), cat, name, qty, price, qty * price])
sales.sort(key=lambda r: (r[0], r[1]))
wb = Workbook(); ws = wb.active; ws.title = '売上'
ws.append(['日付', '店舗', '商品カテゴリ', '商品名', '数量', '単価', '金額'])
for r in sales:
    ws.append(r)
for c in ws['A'][1:]:
    c.number_format = 'yyyy/mm/dd'
bold_header(ws); ws.column_dimensions['A'].width = 12; ws.column_dimensions['C'].width = 13
wb.save(OUT + 'sales_2026h1.xlsx')

# --- L06: 商品コードだけの明細と商品マスタ ------------------------------
wb = Workbook(); ws = wb.active; ws.title = '売上明細'
ws.append(['日付', '店舗', '商品コード', '数量'])
detail = []
for _ in range(30):
    d = rand_date(dt.date(2026, 6, 1), dt.date(2026, 6, 30))
    detail.append([d, random.choice(STORES), random.choice(PRODUCTS)[0], random.randint(3, 30)])
detail.sort()
detail[17][2] = 'P099'  # マスタにないコードを1つだけ入れる
for r in detail:
    ws.append(r)
for c in ws['A'][1:]:
    c.number_format = 'yyyy/mm/dd'
bold_header(ws); ws.column_dimensions['A'].width = 12; ws.column_dimensions['C'].width = 12
ms = wb.create_sheet('商品マスタ')
ms.append(['商品コード', '商品名', '商品カテゴリ', '単価'])
for p in PRODUCTS:
    ms.append(list(p))
bold_header(ms); ms.column_dimensions['A'].width = 12; ms.column_dimensions['C'].width = 13
wb.save(OUT + 'l06_lookup.xlsx')

# --- L10: まとめ課題（架空のパン屋・7〜9月、少し乱れたデータ） -----------
BREAD = [('食パン', '食事パン', 380), ('バゲット', '食事パン', 320), ('クロワッサン', '菓子パン', 220),
         ('メロンパン', '菓子パン', 180), ('あんぱん', '菓子パン', 160), ('カレーパン', '惣菜パン', 230),
         ('焼きそばパン', '惣菜パン', 250)]
bread = []
for _ in range(90):
    d = rand_date(dt.date(2026, 7, 1), dt.date(2026, 9, 30))
    name, cat, price = random.choice(BREAD)
    qty = random.randint(2, 25)
    bread.append([d, name, cat, qty, price, qty * price])
bread.sort()
bread.insert(30, list(bread[29]))   # 重複行
bread.insert(61, list(bread[60]))   # 重複行
bread[45][2] = None                  # カテゴリの入力もれ
wb = Workbook(); ws = wb.active; ws.title = '売上'
ws.append(['日付', '商品名', '分類', '個数', '単価', '売上'])
for r in bread:
    ws.append(r)
for c in ws['A'][1:]:
    c.number_format = 'yyyy/mm/dd'
bold_header(ws); ws.column_dimensions['A'].width = 12; ws.column_dimensions['B'].width = 14
wb.save(OUT + 'l10_bakery.xlsx')
print('done')
