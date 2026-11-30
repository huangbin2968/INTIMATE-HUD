# 打包成一个可直接安装的扩展包（zip 根目录就是 manifest.json）
param([string]$OutDir)

$root = Split-Path $PSScriptRoot -Parent
if (-not $OutDir) { $OutDir = Join-Path $root 'dist' }
$stage = Join-Path $OutDir 'dynamic-status-bar'

if (Test-Path $stage) { Remove-Item $stage -Recurse -Force }
New-Item -ItemType Directory -Force -Path $stage | Out-Null

$items = @('manifest.json', 'index.js', 'style.css', 'settings.html', 'src', 'prompts', 'docs', 'README.md')
foreach ($item in $items) {
    $source = Join-Path $root $item
    if (Test-Path $source) { Copy-Item -LiteralPath $source -Destination $stage -Recurse -Force }
}

$manifest = Get-Content (Join-Path $root 'manifest.json') -Raw -Encoding UTF8 | ConvertFrom-Json
$zip = Join-Path $OutDir ("dynamic-status-bar-{0}.zip" -f $manifest.version)
if (Test-Path $zip) { Remove-Item $zip -Force }

Compress-Archive -Path (Join-Path $stage '*') -DestinationPath $zip -Force
Write-Host ("built {0} ({1:N0} KB)" -f $zip, ((Get-Item $zip).Length / 1KB))
