# Gera ícones e prévia social a partir de uma única fonte vetorial.
# O SVG contém somente fundo sólido e caminhos M/L/Z.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$projectPath = Split-Path -Parent $PSScriptRoot
[xml]$source = Get-Content -Raw -LiteralPath (Join-Path $projectPath 'img/prisma-share.svg')
$svg = $source.DocumentElement
$viewBox = @($svg.GetAttribute('viewBox').Split(' ') | ForEach-Object { [float]::Parse($_, [Globalization.CultureInfo]::InvariantCulture) })
$outputs = @(
  @{ Name = 'prisma-share.png'; Size = 1024 },
  @{ Name = 'prisma-512.png'; Size = 512 },
  @{ Name = 'prisma-192.png'; Size = 192 },
  @{ Name = 'apple-touch-icon.png'; Size = 180 },
  @{ Name = 'favicon-32.png'; Size = 32 }
)
foreach ($output in $outputs) {
 $bitmap = New-Object System.Drawing.Bitmap($output.Size, $output.Size)
 $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
 try {
  $graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $background = $svg.SelectSingleNode('*[local-name()="rect"]')
  $graphics.Clear([System.Drawing.ColorTranslator]::FromHtml($background.fill))
  $graphics.ScaleTransform($bitmap.Width / $viewBox[2], $bitmap.Height / $viewBox[3])
  $graphics.TranslateTransform(-$viewBox[0], -$viewBox[1])
  foreach ($shape in $svg.SelectNodes('*[local-name()="path"]')) {
    $pathData = $shape.GetAttribute('d')
    if ($pathData -match '[^MLZ0-9.\s-]') { throw 'Caminho SVG não suportado: use M/L/Z.' }
    $numbers = @([regex]::Matches($pathData, '-?\d+(?:\.\d+)?') | ForEach-Object { [float]::Parse($_.Value, [Globalization.CultureInfo]::InvariantCulture) })
    $points = for ($i = 0; $i -lt $numbers.Count; $i += 2) {
      New-Object System.Drawing.PointF($numbers[$i], $numbers[$i + 1])
    }
    $path = New-Object System.Drawing.Drawing2D.GraphicsPath
    $pen = New-Object System.Drawing.Pen([System.Drawing.ColorTranslator]::FromHtml($shape.stroke), [float]$shape.GetAttribute('stroke-width'))
    try {
      $pen.LineJoin = [System.Drawing.Drawing2D.LineJoin]::Round
      if ($shape.GetAttribute('stroke-linecap') -eq 'round') {
        $pen.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
        $pen.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
      }
      $path.AddLines([System.Drawing.PointF[]]$points)
      if ($pathData.TrimEnd().EndsWith('Z')) { $path.CloseFigure() }
      if ($shape.fill -and $shape.fill -ne 'none') {
        $brush = New-Object System.Drawing.SolidBrush([System.Drawing.ColorTranslator]::FromHtml($shape.fill))
        try { $graphics.FillPath($brush, $path) } finally { $brush.Dispose() }
      }
      $graphics.DrawPath($pen, $path)
    } finally { $path.Dispose(); $pen.Dispose() }
  }
  $bitmap.Save((Join-Path $projectPath "img/$($output.Name)"), [System.Drawing.Imaging.ImageFormat]::Png)
 } finally { $graphics.Dispose(); $bitmap.Dispose() }
}
