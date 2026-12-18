param(
    [string]$ExePath = "$PSScriptRoot\src-tauri\target\release\workshop-portal.exe",
    [string]$PakPath = "$PSScriptRoot\..\runtime.pak",
    [string]$OutPath = "$PSScriptRoot\..\website\public\downloads\WorkshopPortal.exe"
)

$ErrorActionPreference = "Stop"

if (-not (Test-Path $ExePath)) { throw "Executable not found: $ExePath" }
if (-not (Test-Path $PakPath)) { throw "runtime.pak not found: $PakPath" }

$outDir = Split-Path -Parent $OutPath
if (-not (Test-Path $outDir)) { New-Item -ItemType Directory -Path $outDir -Force | Out-Null }

Copy-Item $ExePath $OutPath -Force
$pakLen = (Get-Item $PakPath).Length

$outStream = [System.IO.File]::Open($OutPath, [System.IO.FileMode]::Append, [System.IO.FileAccess]::Write)
try {
    $pakStream = [System.IO.File]::OpenRead($PakPath)
    try {
        $pakStream.CopyTo($outStream)
    } finally {
        $pakStream.Dispose()
    }
    $lenBytes = [BitConverter]::GetBytes([uint64]$pakLen)
    $magic = [System.Text.Encoding]::ASCII.GetBytes("WPEMBED1")
    $outStream.Write($lenBytes, 0, 8)
    $outStream.Write($magic, 0, 8)
} finally {
    $outStream.Dispose()
}

$finalLen = (Get-Item $OutPath).Length
Write-Host "Embedded $PakPath ($pakLen bytes) -> $OutPath ($finalLen bytes)"
