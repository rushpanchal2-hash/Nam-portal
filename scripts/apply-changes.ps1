param(
  [string]$ProjectRoot = "D:\Crm-portal\Nam-portal",
  [string]$SourceDir = ""
)

$ErrorActionPreference = "Stop"

if (-not (Test-Path $ProjectRoot)) {
  throw "ProjectRoot not found: $ProjectRoot"
}

# Map downloaded file names to their exact relative paths inside Nam-portal.
$FileMap = @{
  "globals.css"  = "src\app\globals.css"
  "layout.tsx"   = "src\app\layout.tsx"
  "claim-pdf.ts" = "src\server\claim-pdf.ts"
  "credit.tsx"   = "src\components\credit.tsx"
}

$StagingDir = if ($SourceDir) { $SourceDir } else { Join-Path $PSScriptRoot "changes" }
$DownloadsDir = Join-Path $env:USERPROFILE "Downloads"
$BackupRoot = Join-Path $ProjectRoot ".ai-backups\$(Get-Date -Format 'yyyyMMdd-HHmmss')"

$Applied = 0

foreach ($entry in $FileMap.GetEnumerator()) {
  $fileName = $entry.Key
  $relTarget = $entry.Value
  $destPath = Join-Path $ProjectRoot $relTarget

  $candidatePaths = @(
    (Join-Path $StagingDir $fileName),
    (Join-Path $StagingDir $relTarget),
    (Join-Path $DownloadsDir $fileName)
  )

  # Also match browser-deduplicated names like "globals (1).css" or "globals_2.css"
  $baseName = [System.IO.Path]::GetFileNameWithoutExtension($fileName)
  $ext = [System.IO.Path]::GetExtension($fileName)
  if (Test-Path $DownloadsDir) {
    $dupes = Get-ChildItem -Path $DownloadsDir -File -ErrorAction SilentlyContinue |
      Where-Object { $_.Name -match "^$([regex]::Escape($baseName))( \(\d+\)|_\d+)?$([regex]::Escape($ext))$" } |
      Sort-Object LastWriteTime -Descending
    foreach ($d in $dupes) {
      $candidatePaths += $d.FullName
    }
  }

  $found = $candidatePaths | Where-Object { Test-Path $_ } | Select-Object -First 1
  if (-not $found) { continue }

  $destDir = Split-Path -Parent $destPath
  if (-not (Test-Path $destDir)) {
    New-Item -ItemType Directory -Path $destDir -Force | Out-Null
  }

  if (Test-Path $destPath) {
    $backupPath = Join-Path $BackupRoot $relTarget
    New-Item -ItemType Directory -Path (Split-Path -Parent $backupPath) -Force | Out-Null
    Copy-Item -Path $destPath -Destination $backupPath -Force
  }

  Move-Item -Path $found -Destination $destPath -Force
  Write-Host "Applied: $relTarget (from $found)" -ForegroundColor Green
  $Applied++
}

if ($Applied -eq 0) {
  Write-Host "No matching files found in '$StagingDir' or '$DownloadsDir'." -ForegroundColor Yellow
} else {
  Write-Host "`nBackups saved to: $BackupRoot" -ForegroundColor Cyan
  Push-Location $ProjectRoot
  try {
    git status -s
  } finally {
    Pop-Location
  }
}
