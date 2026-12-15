Add-Type -AssemblyName System.Drawing
$ErrorActionPreference = "Stop"
$out = "C:\Users\PC FACTORY\Desktop\Skoun\frontend\assets\images\mapbox-browse"
$S = 3

function New-Canvas([int]$w, [int]$h) {
  $bmp = New-Object System.Drawing.Bitmap $w, $h, ([System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
  $g.CompositingQuality = [System.Drawing.Drawing2D.CompositingQuality]::HighQuality
  $g.Clear([System.Drawing.Color]::FromArgb(0, 0, 0, 0))
  return @{ Bitmap = $bmp; Graphics = $g }
}

function Add-Capsule([System.Drawing.Drawing2D.GraphicsPath]$path, [single]$x, [single]$y, [single]$w, [single]$h) {
  $d = $h
  $path.AddArc($x, $y, $d, $d, 90, 180)
  $path.AddArc(($x + $w - $d), $y, $d, $d, 270, 180)
  $path.CloseFigure()
}

function Save-Capsule([string]$path, [string]$borderHex, [single]$border1x) {
  $bodyW = 36 * $S
  $bodyH = 22 * $S
  $canvas = New-Canvas $bodyW $bodyH
  $g = $canvas.Graphics
  $x = [single]1
  $y = [single]1
  $border = $border1x * $S
  $outer = New-Object System.Drawing.Drawing2D.GraphicsPath
  Add-Capsule $outer $x $y ([single]($bodyW - 2)) ([single]($bodyH - 2))
  $inset = $border
  $inner = New-Object System.Drawing.Drawing2D.GraphicsPath
  Add-Capsule $inner ($x + $inset) ($y + $inset) ([single]($bodyW - 2 - (2 * $inset))) ([single]($bodyH - 2 - (2 * $inset)))
  $edge = [System.Drawing.ColorTranslator]::FromHtml($borderHex)
  $g.FillPath((New-Object System.Drawing.SolidBrush $edge), $outer)
  $g.FillPath((New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::White)), $inner)
  $g.Dispose()
  $canvas.Bitmap.Save($path, [System.Drawing.Imaging.ImageFormat]::Png)
  $canvas.Bitmap.Dispose()
  $outer.Dispose()
  $inner.Dispose()
}

function Save-Distance([string]$path, [string]$borderHex) {
  $bodyW = 28 * $S
  $bodyH = 18 * $S
  $canvas = New-Canvas $bodyW $bodyH
  $g = $canvas.Graphics
  $border = 1.5 * $S
  $outer = New-Object System.Drawing.Drawing2D.GraphicsPath
  Add-Capsule $outer 0.5 0.5 ([single]($bodyW - 1)) ([single]($bodyH - 1))
  $inner = New-Object System.Drawing.Drawing2D.GraphicsPath
  Add-Capsule $inner ([single]$border) ([single]$border) ([single]($bodyW - 1 - (2 * $border))) ([single]($bodyH - 1 - (2 * $border)))
  $g.FillPath((New-Object System.Drawing.SolidBrush ([System.Drawing.ColorTranslator]::FromHtml($borderHex))), $outer)
  $g.FillPath((New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::White)), $inner)
  $g.Dispose()
  $canvas.Bitmap.Save($path, [System.Drawing.Imaging.ImageFormat]::Png)
  $canvas.Bitmap.Dispose()
  $outer.Dispose()
  $inner.Dispose()
}

function Save-Crown([string]$path) {
  # Displayed at 16 x 11.5, rotated -23deg around its center. Canvas includes the rotated bounds.
  $dispW = 16.0 * $S
  $dispH = 11.5 * $S
  $pad = 8 * $S
  $bw = [int]($dispW + $pad * 2)
  $bh = [int]($dispH + $pad * 2)
  $canvas = New-Canvas $bw $bh
  $g = $canvas.Graphics
  $sx = $dispW / 22.0
  $sy = $dispH / 16.0
  $g.TranslateTransform(($bw / 2.0), ($bh / 2.0))
  $g.RotateTransform(-23)
  $g.TranslateTransform((-11.0 * $sx), (-8.0 * $sy))
  $g.ScaleTransform($sx, $sy)
  function Fill-Poly([single[]]$pts, [string]$hex) {
    $pointList = New-Object System.Collections.Generic.List[System.Drawing.PointF]
    for ($i = 0; $i -lt $pts.Length; $i += 2) {
      $pointList.Add((New-Object System.Drawing.PointF $pts[$i], $pts[$i + 1]))
    }
    $brush = New-Object System.Drawing.SolidBrush ([System.Drawing.ColorTranslator]::FromHtml($hex))
    $g.FillPolygon($brush, $pointList.ToArray())
    $brush.Dispose()
  }
  Fill-Poly @(2.6,5.4, 7.2,8.7, 11,2.4, 14.8,8.7, 19.4,5.4, 17.6,12.6, 4.4,12.6) "#F6BA24"
  Fill-Poly @(2.6,5.4, 7.2,8.7, 6.2,12.6, 4.4,12.6) "#FFE885"
  Fill-Poly @(11,2.4, 7.2,8.7, 11,12.6) "#FFF09C"
  Fill-Poly @(11,2.4, 14.8,8.7, 11,12.6) "#E3970C"
  Fill-Poly @(19.4,5.4, 14.8,8.7, 15.8,12.6, 17.6,12.6) "#D48204"
  $pen = New-Object System.Drawing.Pen ([System.Drawing.ColorTranslator]::FromHtml("#9C5A00")), (0.9)
  $pen.LineJoin = [System.Drawing.Drawing2D.LineJoin]::Round
  $outline = @(
    (New-Object System.Drawing.PointF 2.6,5.4),
    (New-Object System.Drawing.PointF 7.2,8.7),
    (New-Object System.Drawing.PointF 11,2.4),
    (New-Object System.Drawing.PointF 14.8,8.7),
    (New-Object System.Drawing.PointF 19.4,5.4),
    (New-Object System.Drawing.PointF 17.6,12.6),
    (New-Object System.Drawing.PointF 4.4,12.6)
  )
  $g.DrawPolygon($pen, $outline)
  $pen.Dispose()
  $band = New-Object System.Drawing.SolidBrush ([System.Drawing.ColorTranslator]::FromHtml("#EAA20E"))
  $g.FillRectangle($band, 4.1, 12.1, 13.8, 2.4)
  $band.Dispose()
  $bandPen = New-Object System.Drawing.Pen ([System.Drawing.ColorTranslator]::FromHtml("#9C5A00")), 0.85
  $g.DrawRectangle($bandPen, 4.1, 12.1, 13.8, 2.4)
  $bandPen.Dispose()
  $gems = @(
    @(2.3, 4.7, 1.55, "#FFE885"),
    @(11, 1.95, 1.7, "#FFF2A6"),
    @(19.7, 4.7, 1.55, "#FFC938")
  )
  foreach ($gem in $gems) {
    $b = New-Object System.Drawing.SolidBrush ([System.Drawing.ColorTranslator]::FromHtml($gem[3]))
    $g.FillEllipse($b, ($gem[0] - $gem[2]), ($gem[1] - $gem[2]), ($gem[2] * 2), ($gem[2] * 2))
    $b.Dispose()
    $gp = New-Object System.Drawing.Pen ([System.Drawing.ColorTranslator]::FromHtml("#9C5A00")), 0.8
    $g.DrawEllipse($gp, ($gem[0] - $gem[2]), ($gem[1] - $gem[2]), ($gem[2] * 2), ($gem[2] * 2))
    $gp.Dispose()
  }
  $g.Dispose()
  $canvas.Bitmap.Save($path, [System.Drawing.Imaging.ImageFormat]::Png)
  $canvas.Bitmap.Dispose()
}

function Save-Aura([string]$path) {
  $w = [int](34 * $S)
  $h = [int](13 * $S)
  $canvas = New-Canvas $w $h
  $g = $canvas.Graphics
  $glow = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(70, 245, 180, 0))
  $g.FillEllipse($glow, 1, 1, ($w - 2), ($h - 2))
  $glow.Dispose()
  $fill = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(36, 245, 174, 12))
  $g.FillEllipse($fill, [single](4 * $S), [single](2.2 * $S), [single](26 * $S), [single](8.6 * $S))
  $fill.Dispose()
  $gold = New-Object System.Drawing.Pen ([System.Drawing.Color]::FromArgb(140, 245, 180, 0)), (2.1 * $S)
  $g.DrawEllipse($gold, [single](4.5 * $S), [single](2.5 * $S), [single](25 * $S), [single](8 * $S))
  $gold.Dispose()
  $cream = New-Object System.Drawing.Pen ([System.Drawing.ColorTranslator]::FromHtml("#FFF099")), (1.25 * $S)
  $g.DrawEllipse($cream, [single](4.5 * $S), [single](2.5 * $S), [single](25 * $S), [single](8 * $S))
  $cream.Dispose()
  $g.Dispose()
  $canvas.Bitmap.Save($path, [System.Drawing.Imaging.ImageFormat]::Png)
  $canvas.Bitmap.Dispose()
}

Save-Capsule (Join-Path $out "pill-featured.png") "#DDA124" 1.5
Save-Capsule (Join-Path $out "pill-featured-selected.png") "#B37400" 2
Save-Distance (Join-Path $out "pill-distance.png") "#C23B2E"
Save-Distance (Join-Path $out "pill-distance-featured.png") "#D49B00"
Save-Crown (Join-Path $out "featured-crown.png")
Save-Aura (Join-Path $out "featured-aura.png")

Get-ChildItem $out -Filter "*.png" | ForEach-Object {
  $img = [System.Drawing.Image]::FromFile($_.FullName)
  "{0} {1}x{2}" -f $_.Name, $img.Width, $img.Height
  $img.Dispose()
}
