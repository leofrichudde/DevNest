param([int]$AppId,[int]$Width,[int]$Height)
$ErrorActionPreference='Stop'
Add-Type @"
using System;
using System.Runtime.InteropServices;
public class DevNestResize {
[DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr h,IntPtr after,int x,int y,int w,int height,uint flags);
[DllImport("user32.dll")] public static extern uint GetDpiForWindow(IntPtr h);
[DllImport("user32.dll")] public static extern IntPtr SetThreadDpiAwarenessContext(IntPtr ctx);
}
"@
$handle=(Get-Process -Id $AppId).MainWindowHandle
if($handle -eq [IntPtr]::Zero){throw 'Main window not found'}
$null=[DevNestResize]::SetThreadDpiAwarenessContext([IntPtr](-4))
$scale=[DevNestResize]::GetDpiForWindow($handle)/96
if(![DevNestResize]::SetWindowPos($handle,[IntPtr]::Zero,0,0,[int]($Width*$scale),[int]($Height*$scale),22)){throw 'Resize failed'}
