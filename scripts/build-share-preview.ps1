# Gera ícones e prévia social a partir do símbolo vetorial fornecido pelo usuário.
# Subconjunto SVG da marca: um grupo translate e caminhos absolutos M/L/H/V/Z.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$projectPath = Split-Path -Parent $PSScriptRoot
[xml]$source = Get-Content -Raw -LiteralPath (Join-Path $projectPath 'img/marca/simbolo.svg')
$group = $source.DocumentElement.SelectSingleNode('*[local-name()="g"]')
$outputSvg = '<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="-32 -28 320 320"><title>Prisma</title><rect x="-32" y="-28" width="320" height="320" fill="#F6EEDC"/>' + $group.OuterXml + '</svg>'
[System.IO.File]::WriteAllText((Join-Path $projectPath 'img/prisma-share.svg'), $outputSvg)

function New-LogoPath([string]$data) {
  if ($data -match '[^MLHVZ0-9.\s,-]') { throw 'Comando SVG não suportado na fonte da marca.' }
  $tokens = [regex]::Matches($data, '[MLHVZ]|-?\d+(?:\.\d+)?')
  $path = New-Object System.Drawing.Drawing2D.GraphicsPath
  $cursor = New-Object System.Drawing.PointF(0, 0)
  $command = ''
  $i = 0
  while ($i -lt $tokens.Count) {
    if ($tokens[$i].Value -match '^[MLHVZ]$') {
      $command = $tokens[$i++].Value
      if ($command -eq 'Z') { $path.CloseFigure(); continue }
    }
    if ($command -eq '') { throw 'Caminho SVG sem comando inicial.' }
    $first = [float]::Parse($tokens[$i++].Value, [Globalization.CultureInfo]::InvariantCulture)
    switch ($command) {
      'H' { $next = New-Object System.Drawing.PointF($first, $cursor.Y) }
      'V' { $next = New-Object System.Drawing.PointF($cursor.X, $first) }
      default {
        $second = [float]::Parse($tokens[$i++].Value, [Globalization.CultureInfo]::InvariantCulture)
        $next = New-Object System.Drawing.PointF($first, $second)
      }
    }
    if ($command -eq 'M') { $path.StartFigure(); $command = 'L' }
    else { $path.AddLine($cursor, $next) }
    $cursor = $next
  }
  return ,$path
}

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
    $graphics.Clear([System.Drawing.ColorTranslator]::FromHtml('#F6EEDC'))
    $graphics.ScaleTransform($output.Size / 320, $output.Size / 320)
    $graphics.TranslateTransform(32, 28)
    if ($group.GetAttribute('transform') -ne 'translate(0 4)') { throw 'Transformação da fonte alterada; revisar enquadramento.' }
    $graphics.TranslateTransform(0, 4)
    foreach ($shape in $group.SelectNodes('*[local-name()="path"]')) {
      $path = New-LogoPath $shape.GetAttribute('d')
      try {
        if ($shape.fill -and $shape.fill -ne 'none') {
          $brush = New-Object System.Drawing.SolidBrush([System.Drawing.ColorTranslator]::FromHtml($shape.fill))
          try { $graphics.FillPath($brush, $path) } finally { $brush.Dispose() }
        }
        if ($shape.stroke -and $shape.stroke -ne 'none') {
          $pen = New-Object System.Drawing.Pen([System.Drawing.ColorTranslator]::FromHtml($shape.stroke), [float]$shape.GetAttribute('stroke-width'))
          try {
            $pen.LineJoin = [System.Drawing.Drawing2D.LineJoin]::Round
            if ($shape.GetAttribute('stroke-linecap') -eq 'round') {
              $pen.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
              $pen.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
            }
            $graphics.DrawPath($pen, $path)
          } finally { $pen.Dispose() }
        }
      } finally { $path.Dispose() }
    }
    $bitmap.Save((Join-Path $projectPath "img/$($output.Name)"), [System.Drawing.Imaging.ImageFormat]::Png)
  } finally { $graphics.Dispose(); $bitmap.Dispose() }
}
