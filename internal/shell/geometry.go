// Package shell is the app's dealings with the Windows desktop: where the taskbar is, where
// the bar and the panel go, and which theme the taskbar uses. geometry.go is plain arithmetic;
// the Win32 calls are in shell_windows.go.
package shell

// Rect is a rectangle in physical screen pixels, as Win32 gives it.
type Rect struct {
	Left, Top, Right, Bottom int32
}

// Width of the rectangle.
func (r Rect) Width() int32 { return r.Right - r.Left }

// Height of the rectangle.
func (r Rect) Height() int32 { return r.Bottom - r.Top }

// Empty reports whether the rectangle has no area.
func (r Rect) Empty() bool { return r.Right <= r.Left || r.Bottom <= r.Top }

// Horizontal reports whether a taskbar with this rectangle runs along the top or bottom edge.
func (r Rect) Horizontal() bool { return r.Width() > r.Height() }

// BarRange is the span of the taskbar the bar may occupy: from the taskbar's left edge to
// just short of the tray area. tray may be empty when the tray area could not be found, in
// which case a fifth of the taskbar is left free on the right.
func BarRange(taskbar, tray Rect, gap int32) (left, right int32) {
	left = taskbar.Left + gap
	right = taskbar.Right - taskbar.Width()/5
	if !tray.Empty() && tray.Left > taskbar.Left && tray.Left <= taskbar.Right {
		right = tray.Left - gap
	}
	if right < left {
		right = left
	}
	return left, right
}

// BarRect places a bar of the given width on a horizontal taskbar. offset is how far the
// bar's right edge sits to the left of the end of its range; it is clamped so the bar stays
// on the taskbar. The second result is the offset that was actually used.
func BarRect(taskbar, tray Rect, width, offset, gap int32) (Rect, int32) {
	left, right := BarRange(taskbar, tray, gap)
	if width > right-left {
		width = right - left
	}
	if offset < 0 {
		offset = 0
	}
	if max := right - left - width; offset > max {
		offset = max
	}
	r := Rect{Left: right - offset - width, Top: taskbar.Top, Right: right - offset, Bottom: taskbar.Bottom}
	return r, offset
}

// PanelPos places a panel of the given size next to an anchor (the bar), inside the work
// area. The panel lines up with the anchor's left edge and sits against whichever horizontal
// edge of the work area the anchor is nearer to: above a bottom taskbar, below a top one.
func PanelPos(anchor, work Rect, width, height, gap int32) (x, y int32) {
	x = clamp(anchor.Left, work.Left+gap, work.Right-width-gap)
	if anchor.Top+anchor.Height()/2 >= work.Top+work.Height()/2 {
		y = work.Bottom - height - gap
	} else {
		y = work.Top + gap
	}
	if y < work.Top {
		y = work.Top
	}
	return x, y
}

func clamp(v, lo, hi int32) int32 {
	if hi < lo {
		return lo
	}
	if v < lo {
		return lo
	}
	if v > hi {
		return hi
	}
	return v
}

// Scale converts a length in 96 dpi pixels to physical pixels at the given dpi.
func Scale(v int, dpi int) int32 {
	if dpi <= 0 {
		dpi = 96
	}
	return int32((v*dpi + 48) / 96)
}

// Unscale converts physical pixels at the given dpi back to 96 dpi pixels.
func Unscale(v int32, dpi int) int {
	if dpi <= 0 {
		dpi = 96
	}
	return (int(v)*96 + dpi/2) / dpi
}
