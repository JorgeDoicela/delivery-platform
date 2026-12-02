[CmdletBinding()]
param(
    [Parameter(Mandatory = $false)]
    [string]$App = "mesafy-repartidor",

    [Parameter(Mandatory = $false)]
    [string]$ServerBaseUrl = "",

    [Parameter(Mandatory = $false)]
    [ValidateSet("debug", "release")]
    [string]$BuildType = "debug",

    [Parameter(Mandatory = $false)]
    [switch]$Install,

    [Parameter(Mandatory = $false)]
    [switch]$UsbReverse
)

$ErrorActionPreference = "Stop"

$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
$frontendDir = Join-Path $repoRoot "frontend"
$androidDir = Join-Path $frontendDir "android"
$profilePath = Join-Path $PSScriptRoot "apps\$App.json"

if (-not (Test-Path $profilePath)) {
    throw "No se encontro el perfil de aplicacion '$App' en $profilePath"
}

$profile = Get-Content -Raw -Path $profilePath | ConvertFrom-Json
$resolvedBaseUrl = if (-not [string]::IsNullOrWhiteSpace($ServerBaseUrl)) {
    $ServerBaseUrl
} elseif ($profile.PSObject.Properties['serverBaseUrl'] -and -not [string]::IsNullOrWhiteSpace($profile.serverBaseUrl)) {
    $profile.serverBaseUrl
} else {
    "https://mesafy.doicela.dev"
}
$normalizedBase = $resolvedBaseUrl.TrimEnd("/")
$startPath = if ($profile.startPath) { $profile.startPath } else { "/" }
$fullServerUrl = "$normalizedBase$startPath"
$isHttp = $fullServerUrl.StartsWith("http://")

Write-Host "[Mesafy Mobile] Perfil: $($profile.id)" -ForegroundColor Cyan
Write-Host "[Mesafy Mobile] AppId:  $($profile.appId)"
Write-Host "[Mesafy Mobile] Nombre: $($profile.appName)"
Write-Host "[Mesafy Mobile] URL:    $fullServerUrl"
Write-Host "[Mesafy Mobile] Build:  $BuildType"

# Verificar Java y Android SDK antes de compilar
if (-not (Get-Command java -ErrorAction SilentlyContinue)) {
    $adoptiumRoot = "C:\Program Files\Eclipse Adoptium"
    if (Test-Path $adoptiumRoot) {
        $jdkDir = (Get-ChildItem -Path $adoptiumRoot -Directory | Sort-Object Name -Descending | Select-Object -First 1).FullName
        if ($jdkDir -and (Test-Path (Join-Path $jdkDir "bin\java.exe"))) {
            $env:JAVA_HOME = $jdkDir
            $env:PATH = "$(Join-Path $jdkDir 'bin');$env:PATH"
        }
    }
}
if (-not (Get-Command java -ErrorAction SilentlyContinue)) {
    throw "JDK no encontrado en PATH. Instala JDK 21 (ej. Eclipse Temurin 21) y configura JAVA_HOME."
}

$sdkRoot = if ($env:ANDROID_HOME) { $env:ANDROID_HOME } elseif ($env:ANDROID_SDK_ROOT) { $env:ANDROID_SDK_ROOT } else { Join-Path $env:LOCALAPPDATA "Android\Sdk" }
if (-not (Test-Path $sdkRoot)) {
    throw "Android SDK no encontrado en '$sdkRoot'. Instala Android Command-Line Tools / Android Studio y configura ANDROID_HOME."
}
$env:ANDROID_HOME = $sdkRoot
$env:ANDROID_SDK_ROOT = $sdkRoot

# Exportar variables para capacitor.config.ts
$env:CAP_APP_ID = $profile.appId
$env:CAP_APP_NAME = $profile.appName
$env:CAP_SERVER_URL = $fullServerUrl
$env:CAP_ALLOW_CLEARTEXT = if ($isHttp) { "true" } else { "false" }

# Generar iconos adaptativos y splash screen aislados en build/brand-res/<id> (nunca mutar src/main/res versionado en Git)
$brandResDir = ""
if ($profile.PSObject.Properties['iconPath'] -and -not [string]::IsNullOrWhiteSpace($profile.iconPath)) {
    $resolvedIconPath = Join-Path $repoRoot $profile.iconPath
    $iconBg = if ($profile.PSObject.Properties['iconBackgroundColor'] -and -not [string]::IsNullOrWhiteSpace($profile.iconBackgroundColor)) {
        $profile.iconBackgroundColor
    } else {
        "#FFFFFF"
    }
    $iconScript = Join-Path $PSScriptRoot "generate-android-icons.ps1"
    $brandResDir = Join-Path $androidDir "app\build\brand-res\$($profile.id)"
    if (Test-Path $brandResDir) {
        Remove-Item -Path $brandResDir -Recurse -Force
    }
    New-Item -ItemType Directory -Force -Path $brandResDir | Out-Null
    Write-Host "[Mesafy Mobile] Generando overlay de iconos y splash de marca en build/brand-res/$($profile.id)..." -ForegroundColor Cyan
    & $iconScript -SourceImagePath $resolvedIconPath -AndroidResDir $brandResDir -BackgroundHex $iconBg
}

Push-Location $frontendDir
try {
    Write-Host "[Mesafy Mobile] Sincronizando Capacitor Android..." -ForegroundColor Cyan
    pnpm exec cap sync android
    if ($LASTEXITCODE -ne 0) { throw "cap sync android fallo con codigo $LASTEXITCODE" }
} finally {
    Pop-Location
}

# Escribir local.properties para Gradle
$escapedSdk = $sdkRoot.Replace("\", "\\")
Set-Content -Path (Join-Path $androidDir "local.properties") -Value "sdk.dir=$escapedSdk" -Encoding ASCII

$gradleTask = if ($BuildType -eq "release") { "assembleRelease" } else { "assembleDebug" }
$cleartextFlag = if ($isHttp) { "true" } else { "false" }

Push-Location $androidDir
try {
    Write-Host "[Mesafy Mobile] Compilando APK ($gradleTask)..." -ForegroundColor Cyan
    $gradleArgs = @(
        $gradleTask,
        "-PcapAppId=$($profile.appId)",
        "-PcapAppName=$($profile.appName)",
        "-PcapVersionCode=$($profile.versionCode)",
        "-PcapVersionName=$($profile.versionName)",
        "-PcapCleartext=$cleartextFlag"
    )
    if (-not [string]::IsNullOrWhiteSpace($brandResDir)) {
        $gradleArgs += "-PcapBrandResDir=$brandResDir"
    }
    & .\gradlew.bat @gradleArgs
    if ($LASTEXITCODE -ne 0) { throw "Gradle $gradleTask fallo con codigo $LASTEXITCODE" }
} finally {
    Pop-Location
}

$apkRelPath = if ($BuildType -eq "release") {
    "app\build\outputs\apk\release\app-release-unsigned.apk"
} else {
    "app\build\outputs\apk\debug\app-debug.apk"
}
$builtApk = Join-Path $androidDir $apkRelPath
if (-not (Test-Path $builtApk)) {
    throw "No se encontro el APK generado en $builtApk"
}

$distDir = Join-Path $repoRoot "dist\mobile"
New-Item -ItemType Directory -Force -Path $distDir | Out-Null
$finalApk = Join-Path $distDir "$($profile.id)-$BuildType.apk"
Copy-Item -Path $builtApk -Destination $finalApk -Force

Write-Host "[Mesafy Mobile] APK generado exitosamente: $finalApk" -ForegroundColor Green

if ($UsbReverse -or $Install) {
    $adb = Get-Command adb -ErrorAction SilentlyContinue
    if (-not $adb) {
        throw "adb no encontrado en PATH."
    }

    if ($UsbReverse) {
        Write-Host "[Mesafy Mobile] Configurando tuneles USB (3005 frontend, 5005 backend)..." -ForegroundColor Cyan
        & $adb.Source reverse tcp:3005 tcp:3005
        & $adb.Source reverse tcp:5005 tcp:5005
    }

    if ($Install) {
        Write-Host "[Mesafy Mobile] Instalando APK en dispositivo conectado por USB..." -ForegroundColor Cyan
        & $adb.Source install -r $finalApk
        if ($LASTEXITCODE -ne 0) { throw "adb install fallo con codigo $LASTEXITCODE" }
        Write-Host "[Mesafy Mobile] APK instalado en el dispositivo." -ForegroundColor Green
    }
}
