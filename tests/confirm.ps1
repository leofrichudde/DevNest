param([int]$AppId,[string]$Choice,[string]$Dialog='Run trusted project?')
$ErrorActionPreference='Stop'
Add-Type -AssemblyName UIAutomationClient
Add-Type -AssemblyName UIAutomationTypes
Add-Type @"
using System;
using System.Runtime.InteropServices;
public class DevNestTestDialog {
[DllImport("user32.dll")] public static extern IntPtr GetDlgItem(IntPtr h, int id);
[DllImport("user32.dll")] public static extern bool PostMessage(IntPtr h, uint msg, IntPtr w, IntPtr l);
}
"@
$ui=[System.Windows.Automation.AutomationElement]
$tree=[System.Windows.Automation.TreeScope]
$byId=[System.Windows.Automation.PropertyCondition]::new($ui::ProcessIdProperty,$AppId)
$buttonId=if($Choice -eq 'cancel'){'2'}else{'1'}
for($attempt=0;$attempt -lt 50;$attempt++){
 foreach($window in $ui::RootElement.FindAll($tree::Children,$byId)){
 if($window.Current.Name -ne $Dialog){continue}
 $handle=[IntPtr]$window.Current.NativeWindowHandle
 $button=[DevNestTestDialog]::GetDlgItem($handle,[int]$buttonId)
 if($button -ne [IntPtr]::Zero -and [DevNestTestDialog]::PostMessage($button,245,[IntPtr]::Zero,[IntPtr]::Zero)){exit 0}
 }
 Start-Sleep -Milliseconds 150
}
throw 'Expected DevNest confirmation dialog was not found'
