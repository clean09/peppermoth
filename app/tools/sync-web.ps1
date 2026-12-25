# Erzeugt web\ aus den Quelldateien im Projektordner (statt Handkopie).
# Liste = Content-Liste in desktop\DotLab.csproj.
$root = Split-Path -Parent $PSScriptRoot
$web = Join-Path $root 'web'
[xml]$proj = Get-Content (Join-Path $root 'desktop\DotLab.csproj')
$inc = ($proj.Project.ItemGroup.Content | Where-Object { $_.Include }).Include
# Stufe 15 A: Pfad unterhalb des Projektordners bleibt erhalten (lang\en.js), sonst nur der Dateiname
$files = $inc -split ';' | ForEach-Object { $_ -replace '^\.\.\\', '' }
New-Item -ItemType Directory -Force $web | Out-Null
foreach ($f in $files) {
  $dst = Join-Path $web $f
  New-Item -ItemType Directory -Force (Split-Path -Parent $dst) | Out-Null
  Copy-Item (Join-Path $root $f) $dst -Force
}
Write-Host ("web\ aktualisiert: " + $files.Count + " Dateien")
