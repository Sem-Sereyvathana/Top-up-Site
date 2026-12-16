import json, urllib.request, os
with open(r'C:/Users/MSI GF63/Downloads/Top-up-Site/tmp-research/chest-map.json', encoding='utf-8') as f:
    m = json.load(f)
os.makedirs(r'C:/Users/MSI GF63/Downloads/Top-up-Site/tmp-research/spotcheck', exist_ok=True)
# Download ambiguous/critical chests to verify visually: 568,408,296,240,170,85,59,44,28,19,14,86
for k in ['568','408','296','240','170','85','59','44','28','19','14','86','999','1999','4999','9999']:
    url = m.get(k)
    if not url:
        print(k, 'MISSING'); continue
    fn = rf'C:/Users/MSI GF63/Downloads/Top-up-Site/tmp-research/spotcheck/chest_{k}.png'
    req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'})
    with urllib.request.urlopen(req, timeout=30) as r, open(fn, 'wb') as f:
        f.write(r.read())
    print(k, 'ok')
