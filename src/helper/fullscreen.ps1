# Emits 1 while another application owns a borderless/exclusive fullscreen monitor.
Add-Type -AssemblyName System.Windows.Forms
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public static class FLForeground {
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int Left, Top, Right, Bottom; }
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hWnd, out RECT rect);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint pid);
}
'@
while ($true) {
  try {
    $h = [FLForeground]::GetForegroundWindow(); [uint32]$ownerPid = 0
    [void][FLForeground]::GetWindowThreadProcessId($h, [ref]$ownerPid)
    $r = New-Object FLForeground+RECT
    $full = $false
    if ($h -ne [IntPtr]::Zero -and $ownerPid -ne $PID -and [FLForeground]::GetWindowRect($h, [ref]$r)) {
      foreach ($screen in [System.Windows.Forms.Screen]::AllScreens) {
        $b = $screen.Bounds
        if ([Math]::Abs($r.Left-$b.Left) -le 2 -and [Math]::Abs($r.Top-$b.Top) -le 2 -and [Math]::Abs($r.Right-$b.Right) -le 2 -and [Math]::Abs($r.Bottom-$b.Bottom) -le 2) { $full = $true; break }
      }
    }
    if ($full) { [Console]::WriteLine('1') } else { [Console]::WriteLine('0') }
  } catch { [Console]::WriteLine('0') }
  Start-Sleep -Milliseconds 900
}
