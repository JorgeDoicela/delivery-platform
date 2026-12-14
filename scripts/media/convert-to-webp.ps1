<#
.SYNOPSIS
    Convierte imágenes PNG/JPG/JPEG a formato WebP optimizado usando FFmpeg.
.DESCRIPTION
    Script reutilizable del dominio media para optimizar recursos gráficos de
    tenants, catálogo y banners bajo frontend/public/images.
.EXAMPLE
    .\scripts\media\convert-to-webp.ps1 -InputPath "frontend/public/images/tenants/la-granjita/catalogo" -WhatIf
.EXAMPLE
    .\scripts\media\convert-to-webp.ps1 -InputPath "ruta/a/imagen.png" -Quality 82 -MaxWidth 1200 -RemoveSource
#>

#Requires -Version 5.1

[CmdletBinding(SupportsShouldProcess = $true)]
param(
    [Parameter(Mandatory = $false)]
    [string]$InputPath = "frontend/public/images",

    [Parameter(Mandatory = $false)]
    [ValidateRange(1, 100)]
    [int]$Quality = 82,

    [Parameter(Mandatory = $false)]
    [ValidateRange(0, 8192)]
    [int]$MaxWidth = 1200,

    [Parameter(Mandatory = $false)]
    [switch]$RemoveSource,

    [Parameter(Mandatory = $false)]
    [switch]$Overwrite
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

function Assert-CommandExists {
    param([Parameter(Mandatory = $true)][string]$Name)
    if (-not (Get-Command $Name -ErrorAction SilentlyContinue)) {
        throw "Dependencia requerida no encontrada en PATH: '$Name'. Instala FFmpeg antes de ejecutar este script."
    }
}

Assert-CommandExists -Name "ffmpeg"

$resolvedInput = Resolve-Path -Path $InputPath -ErrorAction Stop
$supportedExtensions = @(".png", ".jpg", ".jpeg")

$files = @()
if (Test-Path -Path $resolvedInput -PathType Leaf) {
    $item = Get-Item -Path $resolvedInput
    if ($supportedExtensions -notcontains $item.Extension.ToLowerInvariant()) {
        throw "Extensión no soportada: '$($item.Extension)'. Se esperaba: $($supportedExtensions -join ', ')."
    }
    $files = @($item)
} else {
    $files = @(Get-ChildItem -Path $resolvedInput -Recurse -File | Where-Object {
        $supportedExtensions -contains $_.Extension.ToLowerInvariant()
    })
}

if ($files.Count -eq 0) {
    Write-Output "No se encontraron archivos PNG/JPG/JPEG en '$resolvedInput'."
    exit 0
}

$converted = 0
$skipped = 0
$totalBeforeBytes = [long]0
$totalAfterBytes = [long]0

foreach ($file in $files) {
    $targetPath = [System.IO.Path]::ChangeExtension($file.FullName, ".webp")

    if ((Test-Path -Path $targetPath) -and (-not $Overwrite)) {
        $skipped++
        continue
    }

    if (-not $PSCmdlet.ShouldProcess($file.FullName, "Convertir a WebP -> $targetPath")) {
        continue
    }

    $ffmpegArgs = @("-y", "-loglevel", "error", "-i", $file.FullName)
    if ($MaxWidth -gt 0) {
        $ffmpegArgs += @("-vf", "scale='min($MaxWidth,iw)':-1")
    }
    $ffmpegArgs += @("-c:v", "libwebp", "-quality", "$Quality", $targetPath)

    & ffmpeg @ffmpegArgs
    if ($LASTEXITCODE -ne 0 -or (-not (Test-Path -Path $targetPath))) {
        throw "FFmpeg falló al convertir '$($file.FullName)' (exit code: $LASTEXITCODE)."
    }

    $beforeBytes = $file.Length
    $afterBytes = (Get-Item -Path $targetPath).Length
    $totalBeforeBytes += $beforeBytes
    $totalAfterBytes += $afterBytes
    $converted++

    $savedPct = if ($beforeBytes -gt 0) { [math]::Round((1 - ($afterBytes / $beforeBytes)) * 100, 1) } else { 0 }
    Write-Output ("OK: {0} -> {1} ({2:N1} KB -> {3:N1} KB, -{4}%)" -f $file.Name, ([System.IO.Path]::GetFileName($targetPath)), ($beforeBytes / 1KB), ($afterBytes / 1KB), $savedPct)

    if ($RemoveSource) {
        Remove-Item -Path $file.FullName -Force
    }
}

Write-Output ("Resumen: {0} convertidas, {1} omitidas. Total: {2:N1} KB -> {3:N1} KB." -f $converted, $skipped, ($totalBeforeBytes / 1KB), ($totalAfterBytes / 1KB))
