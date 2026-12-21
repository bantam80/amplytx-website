# Regenerates every icon on the site from the one master logo: brand/amplytx-logo.png (512x512).
# Run from the repo root:  powershell -ExecutionPolicy Bypass -File scripts/make-icons.ps1
# Uses only Windows' built-in System.Drawing, so no extra packages.
Add-Type -AssemblyName System.Drawing
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$src = Join-Path $root 'brand\amplytx-logo.png'
$pub = Join-Path $root 'public'
New-Item -ItemType Directory -Force -Path $pub | Out-Null
$logo = [System.Drawing.Image]::FromFile($src)

function New-Resized([System.Drawing.Image]$img, [int]$size, [int]$pad, $bg) {
  $bmp = New-Object System.Drawing.Bitmap $size, $size, ([System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = 'HighQuality'; $g.InterpolationMode = 'HighQualityBicubic'; $g.PixelOffsetMode = 'HighQuality'
  if ($bg) { $g.Clear($bg) } else { $g.Clear([System.Drawing.Color]::Transparent) }
  $inner = $size - 2 * $pad
  $g.DrawImage($img, $pad, $pad, $inner, $inner)
  $g.Dispose()
  return $bmp
}
function Save-Png($bmp, $path) { $bmp.Save($path, [System.Drawing.Imaging.ImageFormat]::Png); $bmp.Dispose() }

$white = [System.Drawing.Color]::White
Save-Png (New-Resized $logo 512 0 $null)  (Join-Path $pub 'logo.png')
Save-Png (New-Resized $logo 192 0 $null)  (Join-Path $pub 'icon-192.png')
Save-Png (New-Resized $logo 512 0 $null)  (Join-Path $pub 'icon-512.png')
Save-Png (New-Resized $logo 96  0 $null)  (Join-Path $pub 'logo-96.png')
# The header and footer logo is logo-72.webp (2x of 36 px, W10). System.Drawing writes no WebP, so make it from logo.png with sharp:
#   node -e "require('sharp')('public/logo.png').resize(72,72).webp({quality:90,effort:6}).toFile('public/logo-72.webp')"
Save-Png (New-Resized $logo 32  0 $null)  (Join-Path $pub 'favicon-32.png')
Save-Png (New-Resized $logo 16  0 $null)  (Join-Path $pub 'favicon-16.png')
# iOS draws its own rounded corners and wants an opaque square: pad and fill white.
Save-Png (New-Resized $logo 180 18 $white) (Join-Path $pub 'apple-touch-icon.png')

# favicon.ico with 16, 32 and 48 px PNG images inside
$sizes = 16, 32, 48
$blobs = foreach ($s in $sizes) {
  $b = New-Resized $logo $s 0 $null
  $ms = New-Object System.IO.MemoryStream
  $b.Save($ms, [System.Drawing.Imaging.ImageFormat]::Png); $b.Dispose()
  , $ms.ToArray()
}
$out = New-Object System.IO.MemoryStream
$w = New-Object System.IO.BinaryWriter $out
$w.Write([uint16]0); $w.Write([uint16]1); $w.Write([uint16]$sizes.Count)
$offset = 6 + 16 * $sizes.Count
for ($i = 0; $i -lt $sizes.Count; $i++) {
  $s = $sizes[$i]
  $w.Write([byte]$s); $w.Write([byte]$s); $w.Write([byte]0); $w.Write([byte]0)
  $w.Write([uint16]1); $w.Write([uint16]32)
  $w.Write([uint32]$blobs[$i].Length); $w.Write([uint32]$offset)
  $offset += $blobs[$i].Length
}
foreach ($b in $blobs) { $w.Write($b) }
$w.Flush()
[System.IO.File]::WriteAllBytes((Join-Path $pub 'favicon.ico'), $out.ToArray())

# Social share image, 1200x630: logo on the brand background with the name.
$og = New-Object System.Drawing.Bitmap 1200, 630, ([System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
$g = [System.Drawing.Graphics]::FromImage($og)
$g.SmoothingMode = 'HighQuality'; $g.InterpolationMode = 'HighQualityBicubic'; $g.TextRenderingHint = 'AntiAliasGridFit'
$g.Clear([System.Drawing.ColorTranslator]::FromHtml('#0b1220'))
$g.DrawImage($logo, 90, 150, 330, 330)
$f1 = New-Object System.Drawing.Font 'Segoe UI Semibold', 64, ([System.Drawing.FontStyle]::Bold), ([System.Drawing.GraphicsUnit]::Pixel)
$f2 = New-Object System.Drawing.Font 'Segoe UI', 34, ([System.Drawing.FontStyle]::Regular), ([System.Drawing.GraphicsUnit]::Pixel)
$g.DrawString('Amplytx CC Studio', $f1, [System.Drawing.Brushes]::White, 460, 200)
$g.DrawString('Live wallboards and reports for FortiVoice', $f2, (New-Object System.Drawing.SolidBrush ([System.Drawing.ColorTranslator]::FromHtml('#9db2d0'))), 464, 295)
$g.DrawString('amplytx.com', $f2, (New-Object System.Drawing.SolidBrush ([System.Drawing.ColorTranslator]::FromHtml('#ff7a1a'))), 464, 355)
$g.Dispose()
$og.Save((Join-Path $pub 'og-image.png'), [System.Drawing.Imaging.ImageFormat]::Png); $og.Dispose()
$logo.Dispose()
Get-ChildItem $pub -File | Where-Object { $_.Name -match 'icon|logo|og-image' } | Select-Object Name, Length
