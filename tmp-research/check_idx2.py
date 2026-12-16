import json
with open(r'C:/Users/MSI GF63/Downloads/Top-up-Site/cloudinary-resources.json', encoding='utf-8') as f:
    data = json.load(f)
# index 149 tail: c8d4f17a7b7d6814 vs sheet label at 149 = 17954482?? check labels around 148-151
for i in range(144, 156):
    print(i, data[i]['public_id'])
