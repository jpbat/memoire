' Runs a PowerShell script with no window at all: wscript hidden.vbs <script.ps1>
Set sh = CreateObject("WScript.Shell")
sh.Run "powershell.exe -NoProfile -ExecutionPolicy Bypass -File """ & WScript.Arguments(0) & """", 0, True
