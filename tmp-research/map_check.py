import json
with open(r'C:/Users/MSI GF63/Downloads/Top-up-Site/cloudinary-resources.json', encoding='utf-8') as f:
    data = json.load(f)

# Sheet label = first 8-10 chars of public_id suffix. Verify: sheet 290 'iemx7ttv' -> data[290]
# sheet 267 'b0vbfiaa' -> data[267]. Both matched. So sheet index == data index, label = public_id prefix.
# But 150: sheet says '17954482', data[150] = 1795444272818-fcd514ab... prefix '17954442'. Hmm sheet showed '17954482'??
# Actually sheet label at 150 read '17954482' which is truncated '1795444272818' -> wait that's '17954442 8'. OK consistent.

# Download-first-chars approach: build map index -> url
# Check a few DB image tails to see which indexes they correspond to
targets = {
 'iemx7ttvioxrbmzkxu1k': 'chest 86 (78+8 KH)',
 'b0vbfiaajkggtxbsiljn': '500+500',
 'brgwnmk5c38ndiokvhws': '250+250',
 'ca044pdfsx4prgwvxwsl': '150+150',
 'f47k63qhgadagvwd7e5i': '50+50',
 'dwyqywxfdxt1vxubajmy': 'chest 429?',
 'nk85qcfwitcincij3erp': 'chest 2398?',
 'kz04zc2om66ppjthcijw': 'chest 9288?',
 'zlyczolcieiqokxneqiq': 'chest 257?',
 'v7v33q2gdmt26qv5jna3': 'chest 172?',
}
for t, desc in targets.items():
    hits = [i for i, d in enumerate(data) if t in d['public_id']]
    print(t, '->', hits, desc)
