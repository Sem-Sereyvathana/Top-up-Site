import json

with open(r'C:/Users/MSI GF63/Downloads/Top-up-Site/cloudinary-resources.json', encoding='utf-8') as f:
    data = json.load(f)

# Visually read from contact sheet (index -> chest number shown).
# Sheet rows: 6 columns; row r covers indexes 150+6r .. 150+6r+5
# Read values from the row images I viewed:
chest = {
 150: 568, 151: 408, 152: 296, 153: 240,        # row0 of sheet (first row shows 568 408 296 240 + two cut off)
 154: 170, 155: 85, 156: 59, 157: 44, 158: 28, 159: 19,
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
out = {}
for i, v in chest.items():
    d = data[i]
    out[str(v)] = d['secure_url']
with open(r'C:/Users/MSI GF63/Downloads/Top-up-Site/tmp-research/chest-map.json', 'w') as f:
    json.dump(out, f, indent=1)
print(len(out), 'chests mapped')
for k in sorted(out, key=lambda x: (len(x), x)):
    print(k, '->', out[k][-40:])
