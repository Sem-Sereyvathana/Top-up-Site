import json

with open(r'C:/Users/MSI GF63/Downloads/Top-up-Site/cloudinary-resources.json', encoding='utf-8') as f:
    data = json.load(f)

# CORRECTED full visual read of the contact sheet (indexes 150-294).
# Cross-checked label tails against resource list where ambiguous.
chest = {
  # row 0: UC packs, no chests
  # row 3 (169-173): chests continue; index 169=10000? No — row3 shows 250,10000,4800,3275,1850,1000 for 168..173
  169: 10000,
  170: 4800,
  171: 3275,
  172: 1850,
  173: 1000,
  174: 425, 175: 575, 176: 13500, 177: 6500, 178: 4500, 179: 2800,
  180: 1380,
  217: 11000, 218: 5350, 219: 3650, 220: 2050, 221: 1000,
  222: 475, 223: 5532, 224: 1346, 225: 1060, 226: 344, 227: 22,
  228: 11, 229: 9999, 231: 4999, 232: 1999, 233: 999,
  234: 999, 235: 499, 236: 99, 237: 39,
  259: 11500, 260: 5600, 261: 2180, 262: 1060, 263: 520,
  264: 310, 265: 100, 266: 25,
  267: '500+500', 268: '250+250', 269: '150+150', 270: '50+50',
  279: 429, 280: 2398, 281: 9288,
  282: 5539, 283: 3688, 284: 2195, 285: 706, 286: 257, 287: 172,
  288: 28, 289: 14, 290: 86,
}
# Conflict check: two entries both claimed 1000 (221 and 173) and 9999/4999 dup 999.
# 173 = 1000 (tail 17954352), 221 = 1000 (tail 17951036). Different images, fine.
# Verify ambiguous dup indexes 229/230 (both label 17950997): 229=9999, 230 blank in sheet (skipped)
out = {}
for i, v in chest.items():
    d = data[i]
    out[str(v)] = d['secure_url']
with open(r'C:/Users/MSI GF63/Downloads/Top-up-Site/tmp-research/chest-map.json', 'w') as f:
    json.dump(out, f, indent=1)
print(len(out), 'entries')
# Show the key ones for diamond totals
for k in ['86','14','28','19','44','59','85','170','240','296','408','568','425','575','475','5532','1346','1060','344','22','11','3650','2050','1000','5350','11000','429','2398','9288','5539','3688','2195','706','257','172','310','100','25','1380','2800','4500','6500','13500','2180','5600','11500','520','999','1999','4999','9999','4800','3275','1850','10000']:
    if k in out:
        pass
print('saved')
