param([int]$AppId,[string]$Folder)
$ErrorActionPreference='Stop'
Add-Type -AssemblyName UIAutomationClient
Add-Type -AssemblyName UIAutomationTypes
$ui=[System.Windows.Automation.AutomationElement]
$tree=[System.Windows.Automation.TreeScope]
$byId=[System.Windows.Automation.PropertyCondition]::new($ui::ProcessIdProperty,$AppId)
Add-Type @"
using System;
using System.Runtime.InteropServices;
public class FolderPickerQA {
[DllImport("user32.dll")] public static extern IntPtr GetDlgItem(IntPtr h,int id);
[DllImport("user32.dll",CharSet=CharSet.Unicode)] public static extern IntPtr SendMessage(IntPtr h,int msg,IntPtr w,string value);
[DllImport("user32.dll")] public static extern bool PostMessage(IntPtr h,int msg,IntPtr w,IntPtr l);
}
"@
for($attempt=0;$attempt -lt 80;$attempt++){
 foreach($window in $ui::RootElement.FindAll($tree::Children,$byId)){
 if($window.Current.Name -ne 'Choose a parent folder'){continue}
 $h=[IntPtr]$window.Current.NativeWindowHandle
 $edit=[FolderPickerQA]::GetDlgItem($h,1152)
 $button=[FolderPickerQA]::GetDlgItem($h,1)
 if($edit -eq [IntPtr]::Zero -or $button -eq [IntPtr]::Zero){continue}
 if([FolderPickerQA]::SendMessage($edit,12,[IntPtr]::Zero,$Folder) -eq [IntPtr]::Zero){throw 'Folder name entry failed'}
 Start-Sleep -Milliseconds 250
 if([FolderPickerQA]::PostMessage($button,245,[IntPtr]::Zero,[IntPtr]::Zero)){exit 0}
 }
 Start-Sleep -Milliseconds 200
}
throw 'DevNest folder picker not found'
