# Composites package logos from the user's sample chest image.
# The sample's "transparent" background is a PAINTED dark checkerboard (alpha=255),
# so we chroma-key it out per-pixel, crop to the chest, then add the number.
# Number layer comes from _chest-num.ts (resvg, white fill + dark outline).
param(
  [Parameter(Mandatory=$true)][string]$NumPng,
  [Parameter(Mandatory=$true)][string]$Out
)
Add-Type -AssemblyName System.Drawing

$samplePath = "C:\Users\MSI GF63\Downloads\Top-up-Site\image for claude diagnose\image copy 40.png"
$src = [System.Drawing.Bitmap]::new($samplePath)

# --- 1) chroma-key: dark checkerboard shades are all dark navy/gray (max<135, low sat) ---
$keyed = [System.Drawing.Bitmap]::new(135, 181, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
for ($y = 0; $y -lt 181; $y++) {
  for ($x = 0; $x -lt 135; $x++) {
    $c = $src.GetPixel($x, $y)
    $mx = [Math]::Max($c.R, [Math]::Max($c.G, $c.B))
    $rg = [Math]::Abs($c.R - $c.G)
    $br = $c.B - $c.R
    if ($mx -lt 135 -and $rg -lt 28 -and $br -gt -30 -and $br -lt 65) {
      $keyed.SetPixel($x, $y, [System.Drawing.Color]::FromArgb(0, 0, 0, 0))
    } else {
      $keyed.SetPixel($x, $y, $c)
    }
  }
}

# --- 1b) erase the old number + loose diamonds: everything below the chest body ---
# chest bottom edge (wood) ends around y=115 in sample coords; find it: the wood is
# brown (R>G>B, R-B large). Scan rows from bottom: a row whose brown-pixel count
# across x=28..124 is 0 means we're below the chest.
$chestBottom = 0
for ($y = 0; $y -lt 181; $y++) {
  $brown = 0
  for ($x = 20; $x -lt 135; $x++) {
    $c = $src.GetPixel($x, $y)
    if ($c.R -gt 120 -and $c.R -gt $c.G + 25 -and $c.G -gt $c.B) { $brown++ }
  }
  if ($brown -ge 3) { $chestBottom = $y }
}
Write-Output "chest bottom row: $chestBottom"
# erase everything below the chest (old number + diamonds live there)
for ($y = $chestBottom + 1; $y -lt 181; $y++) {
  for ($x = 0; $x -lt 135; $x++) {
    $keyed.SetPixel($x, $y, [System.Drawing.Color]::FromArgb(0, 0, 0, 0))
  }
}
# Halo AA edge pixels are mid-gray (mx 100-150, spread <10); wood/gold have R-B
# spread >60. Erase rows chestBottom-4..+6, any pixel with mx>95 and spread<30.
for ($y = [Math]::Max(0, $chestBottom - 4); $y -le $chestBottom + 6; $y++) {
  for ($x = 0; $x -lt 135; $x++) {
    $c = $keyed.GetPixel($x, $y)
    if ($c.A -gt 0) {
      $mx = [Math]::Max($c.R, [Math]::Max($c.G, $c.B))
      $mn = [Math]::Min($c.R, [Math]::Min($c.G, $c.B))
      if ($mx -gt 95 -and ($mx - $mn) -lt 30) {
        $keyed.SetPixel($x, $y, [System.Drawing.Color]::FromArgb(0,0,0,0))
      }
    }
  }
}

# --- 1c) connected-component cleanup: keep largest opaque blob, drop floating specks ---
$W = 135; $H = 181
$labels = [int[,]]::new($W, $H)   # 0 = unlabeled
$sizes = [System.Collections.Generic.List[int]]::new()
$sizes.Add(0)  # dummy so label ids start at 1
$queue = [System.Collections.Generic.Queue[int]]::new()
for ($y0 = 0; $y0 -lt $H; $y0++) {
  for ($x0 = 0; $x0 -lt $W; $x0++) {
    if ($labels[$x0,$y0] -ne 0) { continue }
    if ($keyed.GetPixel($x0,$y0).A -le 10) { continue }
    $id = $sizes.Count
    $sizes.Add(0)
    $queue.Enqueue($x0); $queue.Enqueue($y0)
    $labels[$x0,$y0] = $id
    while ($queue.Count -gt 0) {
      $qx = $queue.Dequeue(); $qy = $queue.Dequeue()
      $sizes[$id]++
      foreach ($d in @((-1,0),(1,0),(0,-1),(0,1))) {
        $nx = $qx + $d[0]; $ny = $qy + $d[1]
        if ($nx -ge 0 -and $nx -lt $W -and $ny -ge 0 -and $ny -lt $H) {
          if ($labels[$nx,$ny] -eq 0 -and $keyed.GetPixel($nx,$ny).A -gt 10) {
            $labels[$nx,$ny] = $id
            $queue.Enqueue($nx); $queue.Enqueue($ny)
          }
        }
      }
    }
  }
}
# find largest
$bestId = 1; $bestSz = 0
for ($i = 1; $i -lt $sizes.Count; $i++) { if ($sizes[$i] -gt $bestSz) { $bestSz = $sizes[$i]; $bestId = $i } }
Write-Output "components: $($sizes.Count-1), largest id=$bestId size=$bestSz"
# zero out all but largest
for ($y0 = 0; $y0 -lt $H; $y0++) {
  for ($x0 = 0; $x0 -lt $W; $x0++) {
    if ($labels[$x0,$y0] -ne 0 -and $labels[$x0,$y0] -ne $bestId) {
      $keyed.SetPixel($x0, $y0, [System.Drawing.Color]::FromArgb(0,0,0,0))
    }
  }
}

# --- 2) find bounding box of remaining pixels ---
$minX = 135; $minY = 181; $maxX = 0; $maxY = 0
for ($y = 0; $y -lt 181; $y++) {
  for ($x = 0; $x -lt 135; $x++) {
    if ($keyed.GetPixel($x, $y).A -gt 10) {
      if ($x -lt $minX) { $minX = $x }
      if ($x -gt $maxX) { $maxX = $x }
      if ($y -lt $minY) { $minY = $y }
      if ($y -gt $maxY) { $maxY = $y }
    }
  }
}
$cw = $maxX - $minX + 1; $ch = $maxY - $minY + 1
Write-Output "content box: ($minX,$minY) ${cw}x${ch}"

# --- 3) compose 512x512: chest scaled to top area, number below ---
$outImg = [System.Drawing.Bitmap]::new(512, 512, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
$g = [System.Drawing.Graphics]::FromImage($outImg)
$g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
$g.CompositingQuality = [System.Drawing.Drawing2D.CompositingQuality]::HighQuality
$g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality

# chest occupies top ~370px, centered
$chestW = 380
$chestH = [int]($ch * $chestW / $cw)
$chestX = [int]((512 - $chestW) / 2)
$chestY = 10
$srcRect = [System.Drawing.Rectangle]::new($minX, $minY, $cw, $ch)
$dstRect = [System.Drawing.Rectangle]::new($chestX, $chestY, $chestW, $chestH)
$g.DrawImage($keyed, $dstRect, $srcRect, [System.Drawing.GraphicsUnit]::Pixel)

# number layer below chest, scaled to fit 460px wide, centered
$num = [System.Drawing.Bitmap]::new($NumPng)
$numW = 440
$numH = [int]($num.Height * $numW / $num.Width)
if ($chestY + $chestH + $numH -gt 506) { $numH = 506 - $chestY - $chestH; $numW = [int]($num.Width * $numH / $num.Height) }
$numX = [int]((512 - $numW) / 2)
$numY = $chestY + $chestH - 8
$g.DrawImage($num, $numX, $numY, $numW, $numH)
$g.Dispose()

$outImg.Save($Out, [System.Drawing.Imaging.ImageFormat]::Png)
$outImg.Dispose(); $keyed.Dispose(); $num.Dispose(); $src.Dispose()
Write-Output "wrote $Out"
