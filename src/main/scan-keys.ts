import { execFile } from 'node:child_process'
import { scanCodeForBind } from '../shared/keybinds'

const HOLD_MS = 70

export function sendScanKey(bind: string): Promise<{ ok: boolean; message: string }> {
  const scan = scanCodeForBind(bind)
  if (scan === null) return Promise.resolve({ ok: false, message: `No scan code for keybind "${bind}".` })
  if (process.platform !== 'win32') {
    return Promise.resolve({ ok: false, message: 'Scan-code keybinds can only be sent on Windows.' })
  }
  const script = `
Add-Type @"
using System;
using System.Runtime.InteropServices;
public static class ScanSend {
  [StructLayout(LayoutKind.Sequential)]
  public struct KEYBDINPUT { public ushort wVk; public ushort wScan; public uint dwFlags; public uint time; public IntPtr dwExtraInfo; }
  [StructLayout(LayoutKind.Sequential)]
  public struct INPUT { public uint type; public KEYBDINPUT ki; public ulong pad; }
  [DllImport("user32.dll")] public static extern uint SendInput(uint n, INPUT[] inputs, int size);
  public static void Tap(ushort scan, int holdMs) {
    var down = new INPUT { type = 1, ki = new KEYBDINPUT { wScan = scan, dwFlags = 0x0008 } };
    var up = new INPUT { type = 1, ki = new KEYBDINPUT { wScan = scan, dwFlags = 0x0008 | 0x0002 } };
    SendInput(1, new[] { down }, Marshal.SizeOf(typeof(INPUT)));
    System.Threading.Thread.Sleep(holdMs);
    SendInput(1, new[] { up }, Marshal.SizeOf(typeof(INPUT)));
  }
}
"@
[ScanSend]::Tap(${scan}, ${HOLD_MS})
`
  return new Promise((resolve) => {
    execFile('powershell.exe', ['-NoProfile', '-Command', script], { windowsHide: true }, (error) => {
      if (error) resolve({ ok: false, message: error.message })
      else resolve({ ok: true, message: `Sent scan code for ${bind}` })
    })
  })
}
