# Builds and signs both release APKs (standard + offline), writes SHA256SUMS, and with -Publish makes the GitHub
# Release the in-app updater reads (mobile/src/lib/updates.ts picks the .apk without "offline" in its name).
#
#   $env:MB_KEYSTORE = "D:\keys\medbuddy-release.jks"; $env:MB_KEY_ALIAS = "medbuddy"
#   $env:MB_KS_PASS = "..."                    # set it in this shell only; never write it to a file
#   .\tools\release.ps1                        # build + sign + checksums into C:\mbr\release
#   .\tools\release.ps1 -Publish -Notes "What changed, shown in the update sheet"
#
# Version = mobile/app.json "version"; bump it first. Builds in C:\mbr (the spaced path breaks the NDK build; C:\mb
# stays the dev build). Needs C:\AndroidSdk and Android Studio's JDK, as in CLAUDE.md. About 30 min for both.
param([switch]$Publish, [string]$Notes = "")
$ErrorActionPreference = "Stop"
$repo = Split-Path $PSScriptRoot
$build = "C:\mbr"
$out = "$build\release"

foreach ($v in "MB_KEYSTORE", "MB_KEY_ALIAS", "MB_KS_PASS") {
  if (-not [Environment]::GetEnvironmentVariable($v)) { throw "Set `$env:$v first (see the top of this script)." }
}
if (-not (Test-Path $env:MB_KEYSTORE)) { throw "No keystore at $env:MB_KEYSTORE" }
$version = (Get-Content "$repo\mobile\app.json" -Raw | ConvertFrom-Json).expo.version
$tag = "v$version"
$gh = "C:\Program Files\GitHub CLI\gh.exe"
if ($Publish) {
  if (-not $Notes) { throw "-Publish needs -Notes: they are what the update sheet shows." }
  & $gh release view $tag 2>$null | Out-Null
  if ($LASTEXITCODE -eq 0) { throw "$tag is already released; bump the version in mobile/app.json." }
}

# Release builds ship no synthetic batch alerts (CLAUDE.md).
$synthetic = node --disable-warning=ExperimentalWarning -e "const {DatabaseSync}=require('node:sqlite');console.log(new DatabaseSync(process.argv[1],{readOnly:true}).prepare('SELECT value FROM meta WHERE key=?').get(process.argv[2])?.value)" "$repo\mobile\assets\catalogue.db" synthetic_alerts
if ($synthetic -ne "0") { throw "catalogue.db has synthetic batch alerts (or no meta). Rebuild it without --synthetic." }

$env:ANDROID_HOME = "C:\AndroidSdk"
$env:JAVA_HOME = "C:\Program Files\Android\Android Studio\jbr"
$env:JAVA_TOOL_OPTIONS = "-Djdk.net.unixdomain.tmpdir=C:\tmp\jdk"
$apksigner = (Get-ChildItem "$env:ANDROID_HOME\build-tools" | Sort-Object { [version]$_.Name } | Select-Object -Last 1).FullName + "\apksigner.bat"

robocopy "$repo\mobile" $build /MIR /XD node_modules .expo artifacts android release | Out-Null
if ($LASTEXITCODE -ge 8) { throw "robocopy failed ($LASTEXITCODE)" }
New-Item -ItemType Directory -Force $out | Out-Null
Push-Location $build
try {
  npm ci; if ($LASTEXITCODE) { throw "npm ci failed" }
  foreach ($offline in "0", "1") {
    $env:MEDBUDDY_OFFLINE = $offline
    $name = if ($offline -eq "1") { "medbuddy-$version-offline.apk" } else { "medbuddy-$version.apk" }
    npx expo prebuild -p android --clean --no-install; if ($LASTEXITCODE) { throw "prebuild failed" }
    Push-Location android
    .\gradlew app:assembleRelease; $code = $LASTEXITCODE
    Pop-Location
    if ($code) { throw "gradle failed for $name" }
    # Re-sign with the release key (prebuild's template signs release builds with the debug key).
    & $apksigner sign --ks $env:MB_KEYSTORE --ks-key-alias $env:MB_KEY_ALIAS --ks-pass env:MB_KS_PASS `
      --out "$out\$name" "android\app\build\outputs\apk\release\app-release.apk"
    if ($LASTEXITCODE) { throw "apksigner failed for $name" }
    & $apksigner verify "$out\$name"; if ($LASTEXITCODE) { throw "signature check failed for $name" }
  }
} finally {
  Remove-Item Env:MEDBUDDY_OFFLINE -ErrorAction SilentlyContinue
  Pop-Location
}

$apks = Get-ChildItem "$out\medbuddy-$version*.apk"
$apks | ForEach-Object { "$((Get-FileHash $_.FullName -Algorithm SHA256).Hash.ToLower())  $($_.Name)" } |
  Set-Content "$out\SHA256SUMS" -Encoding ascii
Get-Content "$out\SHA256SUMS"

if ($Publish) {
  & $gh release create $tag @($apks.FullName) "$out\SHA256SUMS" --repo supritborkar16/MedBuddy --title "MedBuddy $version" --notes $Notes
  if ($LASTEXITCODE) { throw "gh release create failed" }
} else {
  Write-Host "Built $tag in $out. Run again with -Publish -Notes '...' to release it."
}
