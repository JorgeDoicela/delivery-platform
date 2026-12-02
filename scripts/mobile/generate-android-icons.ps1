param(
    [Parameter(Mandatory = $true)]
    [string]$SourceImagePath,

    [Parameter(Mandatory = $true)]
    [string]$AndroidResDir,

    [Parameter(Mandatory = $false)]
    [string]$BackgroundHex = "#FFFFFF"
)

$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Drawing

if (-not (Test-Path $SourceImagePath)) {
    throw "No se encontro el logotipo fuente en: $SourceImagePath"
}

$bgColor = [System.Drawing.ColorTranslator]::FromHtml($BackgroundHex)
$sourceBitmap = [System.Drawing.Image]::FromFile((Resolve-Path $SourceImagePath).Path)

function Save-CenteredAsset {
    param(
        [System.Drawing.Image]$Src,
        [int]$Width,
        [int]$Height,
        [double]$PaddingRatio,
        [System.Drawing.Color]$BgColor,
        [bool]$TransparentBg,
        [string]$OutputPath
    )

    $dir = Split-Path -Parent $OutputPath
    if (-not (Test-Path $dir)) {
        New-Item -ItemType Directory -Force -Path $dir | Out-Null
    }

    $bmp = New-Object System.Drawing.Bitmap($Width, $Height, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
    $gfx = [System.Drawing.Graphics]::FromImage($bmp)
    try {
        $gfx.CompositingQuality = [System.Drawing.Drawing2D.CompositingQuality]::HighQuality
        $gfx.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
        $gfx.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
        $gfx.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality

        if ($TransparentBg) {
            $gfx.Clear([System.Drawing.Color]::Transparent)
        } else {
            $gfx.Clear($BgColor)
        }

        $maxW = [int]($Width * (1.0 - 2.0 * $PaddingRatio))
        $maxH = [int]($Height * (1.0 - 2.0 * $PaddingRatio))
        $scale = [Math]::Min($maxW / [double]$Src.Width, $maxH / [double]$Src.Height)
        $drawW = [int][Math]::Round($Src.Width * $scale)
        $drawH = [int][Math]::Round($Src.Height * $scale)
        $offsetX = [int][Math]::Floor(($Width - $drawW) / 2.0)
        $offsetY = [int][Math]::Floor(($Height - $drawH) / 2.0)

        $gfx.DrawImage($Src, $offsetX, $offsetY, $drawW, $drawH)
        $bmp.Save($OutputPath, [System.Drawing.Imaging.ImageFormat]::Png)
    } finally {
        $gfx.Dispose()
        $bmp.Dispose()
    }
}

try {
    $launcherSizes = @{
        "mipmap-mdpi"    = 48
        "mipmap-hdpi"    = 72
        "mipmap-xhdpi"   = 96
        "mipmap-xxhdpi"  = 144
        "mipmap-xxxhdpi" = 192
    }

    $foregroundSizes = @{
        "mipmap-mdpi"    = 108
        "mipmap-hdpi"    = 162
        "mipmap-xhdpi"   = 216
        "mipmap-xxhdpi"  = 324
        "mipmap-xxxhdpi" = 432
    }

    foreach ($bucket in $launcherSizes.Keys) {
        $size = $launcherSizes[$bucket]
        $bucketDir = Join-Path $AndroidResDir $bucket
        Save-CenteredAsset -Src $sourceBitmap -Width $size -Height $size -PaddingRatio 0.12 -BgColor $bgColor -TransparentBg $false -OutputPath (Join-Path $bucketDir "ic_launcher.png")
        Save-CenteredAsset -Src $sourceBitmap -Width $size -Height $size -PaddingRatio 0.14 -BgColor $bgColor -TransparentBg $false -OutputPath (Join-Path $bucketDir "ic_launcher_round.png")
    }

    # Adaptive icon foreground (zona segura oficial 66% -> padding ~19% por lado)
    foreach ($bucket in $foregroundSizes.Keys) {
        $size = $foregroundSizes[$bucket]
        $bucketDir = Join-Path $AndroidResDir $bucket
        Save-CenteredAsset -Src $sourceBitmap -Width $size -Height $size -PaddingRatio 0.20 -BgColor $bgColor -TransparentBg $true -OutputPath (Join-Path $bucketDir "ic_launcher_foreground.png")
    }

    # Color de fondo adaptativo oficial
    $bgXmlPath = Join-Path $AndroidResDir "values\ic_launcher_background.xml"
    $bgXmlDir = Split-Path -Parent $bgXmlPath
    if (-not (Test-Path $bgXmlDir)) {
        New-Item -ItemType Directory -Force -Path $bgXmlDir | Out-Null
    }
    $bgXml = @"
<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="ic_launcher_background">$BackgroundHex</color>
</resources>
"@
    $utf8NoBom = New-Object System.Text.UTF8Encoding($false)
    [System.IO.File]::WriteAllText($bgXmlPath, $bgXml, $utf8NoBom)

    # Splash screens (portrait, landscape y fallback)
    $splashTargets = @(
        @{ Folder = "drawable"; Width = 720; Height = 1280; Pad = 0.26 },
        @{ Folder = "drawable-port-mdpi"; Width = 320; Height = 480; Pad = 0.25 },
        @{ Folder = "drawable-port-hdpi"; Width = 480; Height = 800; Pad = 0.25 },
        @{ Folder = "drawable-port-xhdpi"; Width = 720; Height = 1280; Pad = 0.26 },
        @{ Folder = "drawable-port-xxhdpi"; Width = 960; Height = 1600; Pad = 0.26 },
        @{ Folder = "drawable-port-xxxhdpi"; Width = 1280; Height = 1920; Pad = 0.26 },
        @{ Folder = "drawable-land-mdpi"; Width = 480; Height = 320; Pad = 0.25 },
        @{ Folder = "drawable-land-hdpi"; Width = 800; Height = 480; Pad = 0.25 },
        @{ Folder = "drawable-land-xhdpi"; Width = 1280; Height = 720; Pad = 0.26 },
        @{ Folder = "drawable-land-xxhdpi"; Width = 1600; Height = 960; Pad = 0.26 },
        @{ Folder = "drawable-land-xxxhdpi"; Width = 1920; Height = 1280; Pad = 0.26 }
    )

    foreach ($t in $splashTargets) {
        $outFile = Join-Path (Join-Path $AndroidResDir $t.Folder) "splash.png"
        Save-CenteredAsset -Src $sourceBitmap -Width $t.Width -Height $t.Height -PaddingRatio $t.Pad -BgColor $bgColor -TransparentBg $false -OutputPath $outFile
    }

    Write-Host "[Mesafy Mobile] Iconos adaptativos y splash screens generados desde $SourceImagePath" -ForegroundColor Green
} finally {
    $sourceBitmap.Dispose()
}
