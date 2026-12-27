//go:build windows

package shell

import (
	"unsafe"

	"golang.org/x/sys/windows"
	"golang.org/x/sys/windows/registry"
)

var (
	user32   = windows.NewLazySystemDLL("user32.dll")
	shell32  = windows.NewLazySystemDLL("shell32.dll")
	kernel32 = windows.NewLazySystemDLL("kernel32.dll")
	shcore   = windows.NewLazySystemDLL("shcore.dll")

	procFindWindowW         = user32.NewProc("FindWindowW")
	procFindWindowExW       = user32.NewProc("FindWindowExW")
	procGetWindowRect       = user32.NewProc("GetWindowRect")
	procSetWindowPos        = user32.NewProc("SetWindowPos")
	procGetWindowLongPtrW   = user32.NewProc("GetWindowLongPtrW")
	procSetWindowLongPtrW   = user32.NewProc("SetWindowLongPtrW")
	procMonitorFromRect     = user32.NewProc("MonitorFromRect")
	procGetMonitorInfoW     = user32.NewProc("GetMonitorInfoW")
	procGetDpiForWindow     = user32.NewProc("GetDpiForWindow")
	procSetForegroundWindow = user32.NewProc("SetForegroundWindow")
	procGetForegroundWindow = user32.NewProc("GetForegroundWindow")
	procGetCursorPos        = user32.NewProc("GetCursorPos")
	procGetAsyncKeyState    = user32.NewProc("GetAsyncKeyState")
	procAttachThreadInput   = user32.NewProc("AttachThreadInput")
	procGetWindowThreadPID  = user32.NewProc("GetWindowThreadProcessId")
	procGetCurrentThreadID  = kernel32.NewProc("GetCurrentThreadId")
	procAllowSetForeground  = user32.NewProc("AllowSetForegroundWindow")

	procSHQueryUserNotificationState = shell32.NewProc("SHQueryUserNotificationState")
	procGetDpiForMonitor             = shcore.NewProc("GetDpiForMonitor")
)

// Extended window styles used by the app.
const (
	ExToolWindow = 0x00000080 // no taskbar button, not in Alt+Tab
	ExAppWindow  = 0x00040000 // a taskbar button
	ExNoActivate = 0x08000000 // showing or clicking it does not take focus
	ExTopmost    = 0x00000008
	// ExNoRedirectionBitmap is what lets a window with a see-through background be drawn
	// straight onto the desktop by the compositor.
	ExNoRedirectionBitmap = 0x00200000
)

const (
	gwlExStyle = ^uintptr(19) // -20

	swpNoSize       = 0x0001
	swpNoMove       = 0x0002
	swpNoZOrder     = 0x0004
	swpNoActivate   = 0x0010
	swpFrameChanged = 0x0020

	hwndTopmost = ^uintptr(0) // -1

	monitorDefaultToNull    = 0
	monitorDefaultToNearest = 2
)

func utf16(s string) *uint16 {
	p, _ := windows.UTF16PtrFromString(s)
	return p
}

// WindowRect returns a window's rectangle in physical screen pixels.
func WindowRect(hwnd uintptr) (Rect, bool) {
	var r Rect
	if hwnd == 0 {
		return r, false
	}
	ok, _, _ := procGetWindowRect.Call(hwnd, uintptr(unsafe.Pointer(&r)))
	return r, ok != 0
}

// Taskbar finds the primary taskbar. It is looked up afresh on each call because Explorer
// can restart and take the old window with it.
func Taskbar() (hwnd uintptr, rect Rect, ok bool) {
	hwnd, _, _ = procFindWindowW.Call(uintptr(unsafe.Pointer(utf16("Shell_TrayWnd"))), 0)
	if hwnd == 0 {
		return 0, Rect{}, false
	}
	rect, ok = WindowRect(hwnd)
	return hwnd, rect, ok
}

// TrayArea finds the part of the taskbar that holds the tray icons and the clock.
func TrayArea(taskbar uintptr) (Rect, bool) {
	hwnd, _, _ := procFindWindowExW.Call(taskbar, 0, uintptr(unsafe.Pointer(utf16("TrayNotifyWnd"))), 0)
	return WindowRect(hwnd)
}

// Move puts a window's top-left corner at x, y without activating it or changing its size.
func Move(hwnd uintptr, x, y int32) {
	procSetWindowPos.Call(hwnd, 0, uintptr(x), uintptr(y), 0, 0, swpNoSize|swpNoZOrder|swpNoActivate)
}

// SetRect gives a window a position and size without activating it or changing what it is
// above.
func SetRect(hwnd uintptr, r Rect) {
	procSetWindowPos.Call(hwnd, 0, uintptr(r.Left), uintptr(r.Top), uintptr(r.Width()), uintptr(r.Height()), swpNoZOrder|swpNoActivate)
}

// Place gives a window a position and size and keeps it above other topmost windows, all
// without activating it.
func Place(hwnd uintptr, r Rect) {
	procSetWindowPos.Call(hwnd, hwndTopmost, uintptr(r.Left), uintptr(r.Top), uintptr(r.Width()), uintptr(r.Height()), swpNoActivate)
}

// Raise puts a window back on top of the other topmost windows, the taskbar included.
func Raise(hwnd uintptr) {
	procSetWindowPos.Call(hwnd, hwndTopmost, 0, 0, 0, 0, swpNoMove|swpNoSize|swpNoActivate)
}

// ExStyle reads a window's extended style.
func ExStyle(hwnd uintptr) uintptr {
	v, _, _ := procGetWindowLongPtrW.Call(hwnd, gwlExStyle)
	return v
}

// SetExStyle replaces a window's extended style and tells Windows the frame changed.
func SetExStyle(hwnd uintptr, style uintptr) {
	procSetWindowLongPtrW.Call(hwnd, gwlExStyle, style)
	procSetWindowPos.Call(hwnd, 0, 0, 0, 0, 0, swpNoMove|swpNoSize|swpNoZOrder|swpNoActivate|swpFrameChanged)
}

type monitorInfo struct {
	size    uint32
	monitor Rect
	work    Rect
	flags   uint32
}

// Monitor returns the whole rectangle and the work area (the screen less the taskbar) of the
// monitor nearest to r.
func Monitor(r Rect) (whole, work Rect, ok bool) {
	mon, _, _ := procMonitorFromRect.Call(uintptr(unsafe.Pointer(&r)), monitorDefaultToNearest)
	if mon == 0 {
		return Rect{}, Rect{}, false
	}
	info := monitorInfo{size: uint32(unsafe.Sizeof(monitorInfo{}))}
	res, _, _ := procGetMonitorInfoW.Call(mon, uintptr(unsafe.Pointer(&info)))
	return info.monitor, info.work, res != 0
}

// OnScreen reports whether any part of r is on a monitor.
func OnScreen(r Rect) bool {
	mon, _, _ := procMonitorFromRect.Call(uintptr(unsafe.Pointer(&r)), monitorDefaultToNull)
	return mon != 0
}

// DPI returns the dots per inch a window is drawn at. 96 is 100% scaling.
func DPI(hwnd uintptr) int {
	if hwnd == 0 || procGetDpiForWindow.Find() != nil {
		return 96
	}
	v, _, _ := procGetDpiForWindow.Call(hwnd)
	if v == 0 {
		return 96
	}
	return int(v)
}

// MonitorDPI returns the dots per inch of the monitor nearest to r, which is the scale a
// window will be drawn at once it is moved there.
func MonitorDPI(r Rect) int {
	mon, _, _ := procMonitorFromRect.Call(uintptr(unsafe.Pointer(&r)), monitorDefaultToNearest)
	if mon == 0 || procGetDpiForMonitor.Find() != nil {
		return 96
	}
	var x, y uint32
	if hr, _, _ := procGetDpiForMonitor.Call(mon, 0, uintptr(unsafe.Pointer(&x)), uintptr(unsafe.Pointer(&y))); hr != 0 || x == 0 {
		return 96
	}
	return int(x)
}

// Activate brings a window to the foreground. Windows refuses that to a process the user is
// not working in, which is where a tray app usually finds itself, so this first joins its
// input to the foreground window's, the one case Windows always allows. Call it on the
// thread that owns the window.
func Activate(hwnd uintptr) {
	fg := Foreground()
	if fg != 0 && fg != hwnd {
		other, _, _ := procGetWindowThreadPID.Call(fg, 0)
		self, _, _ := procGetCurrentThreadID.Call()
		if other != 0 && other != self {
			procAttachThreadInput.Call(self, other, 1)
			procSetForegroundWindow.Call(hwnd)
			procAttachThreadInput.Call(self, other, 0)
			return
		}
	}
	procSetForegroundWindow.Call(hwnd)
}

// AllowForeground lets any program bring a window forward until the listener next clicks or
// types. A program that has just been started by the listener may grant this; it is how the
// second copy of a single-instance app hands the screen to the first.
func AllowForeground() {
	const asfwAny = ^uintptr(0)
	procAllowSetForeground.Call(asfwAny)
}

// CursorX returns the pointer's horizontal position in physical screen pixels.
func CursorX() (int32, bool) {
	var pt struct{ X, Y int32 }
	ok, _, _ := procGetCursorPos.Call(uintptr(unsafe.Pointer(&pt)))
	return pt.X, ok != 0
}

// LeftButtonDown reports whether the main mouse button is held.
func LeftButtonDown() bool {
	const vkLButton = 0x01
	v, _, _ := procGetAsyncKeyState.Call(vkLButton)
	return v&0x8000 != 0
}

// Foreground returns the window the user is working in.
func Foreground() uintptr {
	h, _, _ := procGetForegroundWindow.Call()
	return h
}

// Busy reports whether a full-screen app or a presentation has the screen, which is when the
// taskbar is out of sight and the bar should be too.
func Busy() bool {
	var state uint32
	hr, _, _ := procSHQueryUserNotificationState.Call(uintptr(unsafe.Pointer(&state)))
	if hr != 0 {
		return false
	}
	// 2: busy (full screen), 3: full-screen Direct3D, 4: presentation mode.
	return state == 2 || state == 3 || state == 4
}

const personalizeKey = `SOFTWARE\Microsoft\Windows\CurrentVersion\Themes\Personalize`

func lightTheme(value string) bool {
	key, err := registry.OpenKey(registry.CURRENT_USER, personalizeKey, registry.QUERY_VALUE)
	if err != nil {
		return true
	}
	defer key.Close()
	v, _, err := key.GetIntegerValue(value)
	return err != nil || v != 0
}

// TaskbarIsLight reports whether Windows draws the taskbar in its light theme.
func TaskbarIsLight() bool { return lightTheme("SystemUsesLightTheme") }

// AppsAreLight reports whether Windows asks apps to use their light theme.
func AppsAreLight() bool { return lightTheme("AppsUseLightTheme") }
