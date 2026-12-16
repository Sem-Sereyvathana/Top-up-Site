from PIL import Image
import sys
im = Image.open(r'C:/Users/MSI GF63/Downloads/Top-up-Site/cloudinary-ml-assets.png')
W, H = im.size
rowh = 178
nrows = (H + rowh - 1)//rowh
print('size', W, H, 'rows:', nrows)
lo, hi = int(sys.argv[1]), int(sys.argv[2])
for r in range(lo, min(hi, nrows)):
    y0 = r*rowh; y1 = min(H, y0+rowh)
    row = im.crop((0, y0, W, y1))
    row = row.resize((W*2, (y1-y0)*2), Image.LANCZOS)
    row.save(rf'C:/Users/MSI GF63/Downloads/Top-up-Site/tmp-research/chest-slices/row{r:02d}.png')
print('done')
