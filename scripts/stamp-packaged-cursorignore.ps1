param(
  [Parameter(Mandatory = $true)]
  [string]$PackagedDir
)
$PackagedDir = (Resolve-Path -LiteralPath $PackagedDir).Path
$template = Join-Path $PSScriptRoot 'packaged-cursorignore.template'
Copy-Item -LiteralPath $template -Destination (Join-Path $PackagedDir '.cursorignore') -Force
$msg = 'NOT FOR AGENT — packaged game install. Open C:\Users\Jay\Lodestar in Cursor for development.'
Set-Content -LiteralPath (Join-Path $PackagedDir 'OPEN_IN_CURSOR_DEV_REPO.txt') -Value $msg -Encoding UTF8
Write-Host "Stamped Agent guards in $PackagedDir"
