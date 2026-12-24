param([Parameter(Mandatory)][string]$Destination)
$ErrorActionPreference = 'Stop'
Set-Location (Split-Path -Parent $PSScriptRoot)
$v = (Get-Content package.json -Raw | ConvertFrom-Json).version
$config = Get-Content src-tauri/tauri.conf.json -Raw | ConvertFrom-Json
if ($v -ne $config.version) {throw 'Version mismatch'}
New-Item -ItemType Directory -Force -Path release | Out-Null
$prefix = "Devroft-$v"
$setup = "$prefix-x64-setup.exe"
$portable = "$prefix-x64-portable.exe"
$source = "src-tauri/target/release/bundle/nsis/Devroft_$($v)_x64-setup.exe"
if (!(Test-Path $source)) {throw 'Run npm run package first.'}
# Keep the original signing identity and asset path for the 1.1.0 updater.
$keys = Join-Path $env:LOCALAPPDATA DevNestSigning/v1
if ((Get-Content "$keys/updater.pub" -Raw).Trim() -cne $config.plugins.updater.pubkey) {throw 'Wrong key'}
Copy-Item $source "release/$setup"
Copy-Item src-tauri/target/release/devroft.exe "release/$portable"
$protected = (Get-Content "$keys/updater.dpapi" -Raw).Trim() | ConvertTo-SecureString
try {
  $env:TAURI_SIGNING_PRIVATE_KEY = [System.Net.NetworkCredential]::new('', $protected).Password
  $pass=(Get-Content "$keys/pass.dpapi" -Raw).Trim() | ConvertTo-SecureString
  $env:TAURI_SIGNING_PRIVATE_KEY_PASSWORD=[System.Net.NetworkCredential]::new('', $pass).Password
  node node_modules/@tauri-apps/cli/tauri.js signer sign "release/$setup" | Out-Null
  if ($LASTEXITCODE) {throw 'Signing failed'}
} finally {
  Remove-Item Env:TAURI_SIGNING_PRIVATE_KEY -ErrorAction SilentlyContinue
  Remove-Item Env:TAURI_SIGNING_PRIVATE_KEY_PASSWORD -ErrorAction SilentlyContinue
  if ($pass) {$pass.Dispose()}
  $protected.Dispose()
}
node scripts/verify-update.cjs "release/$setup"
if ($LASTEXITCODE) {throw 'Verification failed'}
@{
  version=$v
  notes='DevNest is now Devroft. Your workspace and preferences are preserved.'
  pub_date=[datetime]::UtcNow.ToString('yyyy-MM-ddTHH:mm:ssZ')
  platforms=@{'windows-x86_64'=@{
    signature=(Get-Content "release/$setup.sig" -Raw).Trim()
    url="https://github.com/leofrichudde/DevNest/releases/download/v$v/$setup"
  }}
} | ConvertTo-Json -Depth 5 | Set-Content release/latest.json -Encoding utf8NoBOM
$guide = "$prefix-Getting-Started.html"
Copy-Item -LiteralPath "docs/$guide" -Destination "release/$guide"
$files = @($setup,$portable,"$setup.sig","latest.json",$guide)
$files | ForEach-Object { (Get-FileHash "release/$_" -Algorithm SHA256).Hash.ToLowerInvariant()+"  $_" } | Set-Content "release/$prefix-SHA256.txt" -Encoding ascii
New-Item -ItemType Directory -Path $Destination -Force | Out-Null
foreach ($file in ($files + "$prefix-SHA256.txt")) {
  Copy-Item -LiteralPath "release/$file" -Destination $Destination
  if ((Get-FileHash "release/$file").Hash -ne (Get-FileHash (Join-Path $Destination $file)).Hash) {throw 'Copy mismatch'}
}
Write-Output "Verified $prefix files"
