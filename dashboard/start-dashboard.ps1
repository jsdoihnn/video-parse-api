# Start the VideoParse revenue dashboard: local node server + Edge app-mode window (always on top)
$ErrorActionPreference = 'SilentlyContinue'
$root = Split-Path -Parent $PSScriptRoot
$port = 8789
$url = "http://127.0.0.1:$port"

try {
  $r = Invoke-WebRequest -Uri "$url/api/ping" -TimeoutSec 2 -UseBasicParsing
  $up = ($r.StatusCode -eq 200)
} catch { $up = $false }

if (-not $up) {
  $node = (Get-Command node -ErrorAction SilentlyContinue).Source
  if (-not $node) { $node = 'node' }
  Start-Process -FilePath $node -ArgumentList "`"$root\dashboard\server.mjs`"" -WorkingDirectory $root -WindowStyle Hidden
  Start-Sleep -Seconds 2
}

$edge = @(
  "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe",
  "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe"
) | Where-Object { Test-Path $_ } | Select-Object -First 1

if (-not $edge) {
  Start-Process $url
  exit 0
}

Add-Type -AssemblyName System.Windows.Forms
$wa = [System.Windows.Forms.Screen]::PrimaryScreen.WorkingArea
$w = 450; $h = 780
$x = $wa.Right - $w - 16
$y = $wa.Top + 16

Start-Process -FilePath $edge -ArgumentList "--app=$url", "--window-size=$w,$h", "--window-position=$x,$y"
Start-Sleep -Seconds 3

$code = @'
using System;
using System.Runtime.InteropServices;
public class WinTop {
  [DllImport("user32.dll")]
  public static extern bool SetWindowPos(IntPtr hWnd, IntPtr hWndInsertAfter, int X, int Y, int cx, int cy, uint uFlags);
}
'@
Add-Type -TypeDefinition $code

Get-Process msedge -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowTitle -like '*VideoParse*' } | ForEach-Object {
  [WinTop]::SetWindowPos($_.MainWindowHandle, [IntPtr](-1), 0, 0, 0, 0, 0x0003) | Out-Null
}