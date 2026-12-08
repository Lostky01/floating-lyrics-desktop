# Emits foreground-window geometry and maintains Normal-priority overlay ordering.
# Coordinates are physical screen pixels; Electron converts overlay regions with dipToScreenRect.
param([string]$ConfigPath)
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
using System.Text;
public static class FLRegionWatch {
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int Left, Top, Right, Bottom; }
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern bool IsWindow(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr hWnd, IntPtr hWndInsertAfter, int X, int Y, int cx, int cy, uint uFlags);
  [DllImport("user32.dll")] public static extern IntPtr GetWindow(IntPtr hWnd, uint uCmd);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hWnd, out RECT rect);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint pid);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int GetClassName(IntPtr hWnd, StringBuilder name, int max);
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr hWnd);
  [DllImport("dwmapi.dll")] public static extern int DwmGetWindowAttribute(IntPtr hWnd, int attr, out RECT rect, int size);
  [DllImport("shcore.dll")] public static extern int SetProcessDpiAwareness(int awareness);
}
'@
try { [void][FLRegionWatch]::SetProcessDpiAwareness(2) } catch {}
Add-Type -AssemblyName System.Windows.Forms
while ($true) {
  try {
    # In Normal priority, position the transparent overlay directly behind the active
    # foreground application. Merely clearing WS_EX_TOPMOST is insufficient: a newly
    # shown non-activating window can otherwise still cover an already-open maximized app.
    # Do not reorder while the desktop shell is foreground; the overlay then remains
    # visible over wallpaper. Topmost and edit modes deliberately bypass this path.
    if ($ConfigPath -and (Test-Path -LiteralPath $ConfigPath)) {
      try {
        $cfg = Get-Content -LiteralPath $ConfigPath -Raw | ConvertFrom-Json
        if ($cfg.enabled -and $cfg.mode -eq 'normal' -and $cfg.hwnd) {
          $overlayHwnd = [IntPtr]([long]$cfg.hwnd)
          $foregroundHwnd = [FLRegionWatch]::GetForegroundWindow()
          $fgClass = New-Object System.Text.StringBuilder 128
          if ($foregroundHwnd -ne [IntPtr]::Zero) { [void][FLRegionWatch]::GetClassName($foregroundHwnd, $fgClass, $fgClass.Capacity) }
          $shellForeground = @('Progman','WorkerW','Shell_TrayWnd','Shell_SecondaryTrayWnd') -contains $fgClass.ToString()
          if ([FLRegionWatch]::IsWindow($overlayHwnd) -and $foregroundHwnd -ne [IntPtr]::Zero -and $foregroundHwnd -ne $overlayHwnd -and -not $shellForeground) {
            # GW_HWNDPREV (3) is the window immediately above this overlay.
            # Re-check actual native Z-order, not only the foreground HWND: Electron or
            # Windows can raise the overlay without changing the foreground application.
            $immediatelyAbove = [FLRegionWatch]::GetWindow($overlayHwnd, 3)
            if ($immediatelyAbove -ne $foregroundHwnd) {
              # SWP_NOSIZE | SWP_NOMOVE | SWP_NOACTIVATE | SWP_NOOWNERZORDER
              # Insert immediately behind the active application; failed calls retry next poll.
              [void][FLRegionWatch]::SetWindowPos($overlayHwnd, $foregroundHwnd, 0, 0, 0, 0, 0x0213)
            }
          }
        }
      } catch {}
    }
    $h = [FLRegionWatch]::GetForegroundWindow(); [uint32]$owner = 0
    if ($h -eq [IntPtr]::Zero) { [Console]::WriteLine('{"ignore":true,"fullscreen":false,"bounds":null}') }
    else {
      [void][FLRegionWatch]::GetWindowThreadProcessId($h, [ref]$owner)
      $class = New-Object System.Text.StringBuilder 128
      [void][FLRegionWatch]::GetClassName($h, $class, $class.Capacity)
      $className = $class.ToString()
      $ignoredClass = @('Progman','WorkerW','Shell_TrayWnd','Shell_SecondaryTrayWnd') -contains $className
      $minimized = [FLRegionWatch]::IsIconic($h)
      $r = New-Object FLRegionWatch+RECT
      $ok = $false
      if (-not $minimized) {
        # DWM extended frame bounds exclude invisible resize borders; fall back to GetWindowRect.
        $hr = [FLRegionWatch]::DwmGetWindowAttribute($h, 9, [ref]$r, 16)
        if ($hr -eq 0) { $ok = $true } else { $ok = [FLRegionWatch]::GetWindowRect($h, [ref]$r) }
      }
      $ignore = ($ignoredClass -or $minimized -or -not $ok)
      $bounds = $null; $full = $false
      if (-not $ignore) {
        $bounds = @{ x=$r.Left; y=$r.Top; width=($r.Right-$r.Left); height=($r.Bottom-$r.Top) }
        foreach ($scr in [System.Windows.Forms.Screen]::AllScreens) {
          $b=$scr.Bounds
          if ([Math]::Abs($r.Left-$b.Left) -le 3 -and [Math]::Abs($r.Top-$b.Top) -le 3 -and [Math]::Abs($r.Right-$b.Right) -le 3 -and [Math]::Abs($r.Bottom-$b.Bottom) -le 3) { $full=$true; break }
        }
      }
      $payload = @{ ignore=$ignore; pid=$owner; class=$className; fullscreen=$full; bounds=$bounds }
      [Console]::WriteLine(($payload | ConvertTo-Json -Compress -Depth 3))
    }
  } catch { [Console]::WriteLine('{"ignore":true,"fullscreen":false,"bounds":null}') }
  Start-Sleep -Milliseconds 250
}
