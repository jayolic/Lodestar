# Low-level F6-F12 listener. Star Citizen keeps keyboard focus in a way that
# blocks Electron's RegisterHotKey shortcuts, so Lodestar reads these keys here.
$ErrorActionPreference = "Stop"
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false
$OutputEncoding = [Console]::OutputEncoding
Add-Type -AssemblyName System.Windows.Forms
Add-Type -ReferencedAssemblies System.Windows.Forms -TypeDefinition @"
using System;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Windows.Forms;

public class LodestarHotkeyForm : Form {
  public int ParentPid = 0;
  private const int WH_KEYBOARD_LL = 13;
  private const int WM_KEYDOWN = 0x0100;
  private const int WM_SYSKEYDOWN = 0x0104;
  private const int WM_KEYUP = 0x0101;
  private const int WM_SYSKEYUP = 0x0105;
  private const int VK_F6 = 0x75;
  private const int VK_F7 = 0x76;
  private delegate IntPtr HookProc(int nCode, IntPtr wParam, IntPtr lParam);
  private static HookProc _proc = HookCallback;
  private static IntPtr _hook = IntPtr.Zero;
  private static bool _f6Down = false;
  private static bool _f7Down = false;
  private static bool[] _extraDown = new bool[5];
  private Timer _watch;

  [DllImport("user32.dll")] private static extern IntPtr SetWindowsHookEx(int idHook, HookProc lpfn, IntPtr hMod, uint dwThreadId);
  [DllImport("user32.dll")] private static extern bool UnhookWindowsHookEx(IntPtr hhk);
  [DllImport("user32.dll")] private static extern IntPtr CallNextHookEx(IntPtr hhk, int nCode, IntPtr wParam, IntPtr lParam);
  [DllImport("kernel32.dll")] private static extern IntPtr GetModuleHandle(string lpModuleName);

  [StructLayout(LayoutKind.Sequential)]
  private struct KBDLLHOOKSTRUCT {
    public int vkCode;
    public int scanCode;
    public int flags;
    public int time;
    public IntPtr dwExtraInfo;
  }

  public LodestarHotkeyForm() {
    ShowInTaskbar = false;
    FormBorderStyle = FormBorderStyle.None;
    Opacity = 0;
    Width = 0;
    Height = 0;
  }

  public bool InstallHook() {
    using (Process cur = Process.GetCurrentProcess())
    using (ProcessModule mod = cur.MainModule) {
      _hook = SetWindowsHookEx(WH_KEYBOARD_LL, _proc, GetModuleHandle(mod.ModuleName), 0);
    }
    if (_hook == IntPtr.Zero) return false;
    _watch = new Timer();
    _watch.Interval = 1500;
    _watch.Tick += WatchParent;
    _watch.Start();
    return true;
  }

  private void WatchParent(object sender, EventArgs e) {
    if (ParentPid <= 0) return;
    try {
      Process.GetProcessById(ParentPid);
    } catch {
      Close();
    }
  }

  protected override void OnFormClosed(FormClosedEventArgs e) {
    if (_watch != null) _watch.Stop();
    if (_hook != IntPtr.Zero) {
      UnhookWindowsHookEx(_hook);
      _hook = IntPtr.Zero;
    }
    base.OnFormClosed(e);
  }

  private static void Emit(string key) {
    Console.WriteLine(key);
    Console.Out.Flush();
  }

  private static IntPtr HookCallback(int nCode, IntPtr wParam, IntPtr lParam) {
    if (nCode >= 0) {
      int msg = wParam.ToInt32();
      KBDLLHOOKSTRUCT info = (KBDLLHOOKSTRUCT)Marshal.PtrToStructure(lParam, typeof(KBDLLHOOKSTRUCT));
      bool down = msg == WM_KEYDOWN || msg == WM_SYSKEYDOWN;
      bool up = msg == WM_KEYUP || msg == WM_SYSKEYUP;
      if (info.vkCode == VK_F6) {
        if (down && !_f6Down) {
          _f6Down = true;
          Emit("F6");
        } else if (up) {
          _f6Down = false;
        }
      } else if (info.vkCode == VK_F7) {
        if (down && !_f7Down) {
          _f7Down = true;
          Emit("F7");
        } else if (up) {
          _f7Down = false;
        }
      } else if (info.vkCode >= 0x77 && info.vkCode <= 0x7B) {
        int index = info.vkCode - 0x77;
        if (down && !_extraDown[index]) {
          _extraDown[index] = true;
          Emit("F" + (8 + index));
        } else if (up) {
          _extraDown[index] = false;
        }
      }
    }
    return CallNextHookEx(_hook, nCode, wParam, lParam);
  }
}
"@

$form = New-Object LodestarHotkeyForm
if ($env:LODESTAR_PID) { $form.ParentPid = [int]$env:LODESTAR_PID }
if (-not $form.InstallHook()) {
  [Console]::WriteLine("HOOK_FAIL")
  [Console]::Out.Flush()
  exit 1
}
[Console]::WriteLine("HOOK_OK")
[Console]::Out.Flush()
[System.Windows.Forms.Application]::Run($form)
