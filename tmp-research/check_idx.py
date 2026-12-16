import json
with open(r'C:/Users/MSI GF63/Downloads/Top-up-Site/cloudinary-resources.json', encoding='utf-8') as f:
    data = json.load(f)
# sheet says index 150 label = 17954482, index 290 = iemx7ttv, index 267 = b0vbfiaa
for i in (0, 1, 149, 150, 267, 290):
    d = data[i]
    print(i, d['public_id'])
