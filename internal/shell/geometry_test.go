package shell

import "testing"

// A 1920 by 1080 screen with a 48 pixel taskbar along the bottom and the tray icons taking
// the last 300 pixels of it.
var (
	taskbar = Rect{Left: 0, Top: 1032, Right: 1920, Bottom: 1080}
	tray    = Rect{Left: 1620, Top: 1032, Right: 1920, Bottom: 1080}
	work    = Rect{Left: 0, Top: 0, Right: 1920, Bottom: 1032}
)

func TestRect(t *testing.T) {
	if taskbar.Width() != 1920 || taskbar.Height() != 48 {
		t.Fatalf("size = %d by %d", taskbar.Width(), taskbar.Height())
	}
	if !taskbar.Horizontal() || (Rect{Right: 48, Bottom: 1080}).Horizontal() {
		t.Fatal("Horizontal is wrong")
	}
	if !(Rect{}).Empty() || !(Rect{Left: 5, Right: 5, Bottom: 9}).Empty() || taskbar.Empty() {
		t.Fatal("Empty is wrong")
	}
}

func TestBarRangeStopsShortOfTheTray(t *testing.T) {
	left, right := BarRange(taskbar, tray, 8)
	if left != 8 || right != 1612 {
		t.Fatalf("range = %d..%d, want 8..1612", left, right)
	}
}

func TestBarRangeWithoutATray(t *testing.T) {
	// No tray area found: a fifth of the taskbar is left clear on the right.
	_, right := BarRange(taskbar, Rect{}, 8)
	if right != 1920-384 {
		t.Fatalf("right = %d, want %d", right, 1920-384)
	}
	// A tray rectangle from some other screen is ignored the same way.
	_, right = BarRange(taskbar, Rect{Left: 5000, Top: 0, Right: 5300, Bottom: 48}, 8)
	if right != 1920-384 {
		t.Fatalf("right with a stray tray = %d, want %d", right, 1920-384)
	}
}

func TestBarRect(t *testing.T) {
	tests := []struct {
		name          string
		width, offset int32
		want          Rect
		wantOffset    int32
	}{
		{"against the tray", 354, 0, Rect{1258, 1032, 1612, 1080}, 0},
		{"moved left", 354, 500, Rect{758, 1032, 1112, 1080}, 500},
		{"dragged past the left end", 354, 99999, Rect{8, 1032, 362, 1080}, 1250},
		{"dragged past the tray", 354, -200, Rect{1258, 1032, 1612, 1080}, 0},
		{"wider than the taskbar", 5000, 0, Rect{8, 1032, 1612, 1080}, 0},
	}
	for _, tt := range tests {
		got, offset := BarRect(taskbar, tray, tt.width, tt.offset, 8)
		if got != tt.want || offset != tt.wantOffset {
			t.Errorf("%s: BarRect = %+v offset %d, want %+v offset %d", tt.name, got, offset, tt.want, tt.wantOffset)
		}
	}
}

func TestPanelPos(t *testing.T) {
	bar := Rect{1258, 1032, 1612, 1080}

	// Above a bottom taskbar, lined up with the bar's left edge.
	if x, y := PanelPos(bar, work, 400, 720, 8); x != 1258 || y != 1032-720-8 {
		t.Errorf("bottom taskbar: %d,%d", x, y)
	}
	// Against the tray icons the panel would hang off the screen, so it is pulled in.
	if x, _ := PanelPos(tray, work, 400, 720, 8); x != 1920-400-8 {
		t.Errorf("at the right edge: x = %d, want %d", x, 1920-400-8)
	}
	// Below a top taskbar.
	topWork := Rect{Left: 0, Top: 48, Right: 1920, Bottom: 1080}
	if _, y := PanelPos(Rect{100, 0, 454, 48}, topWork, 400, 720, 8); y != 48+8 {
		t.Errorf("top taskbar: y = %d, want %d", y, 56)
	}
	// A panel taller than the screen starts at the top rather than above it.
	if _, y := PanelPos(bar, work, 400, 2000, 8); y != 0 {
		t.Errorf("tall panel: y = %d, want 0", y)
	}
	// A second monitor to the left has negative coordinates.
	leftWork := Rect{Left: -1920, Top: 0, Right: 0, Bottom: 1032}
	if x, _ := PanelPos(Rect{-2500, 1032, -2146, 1080}, leftWork, 400, 720, 8); x != -1912 {
		t.Errorf("left monitor: x = %d, want -1912", x)
	}
}

func TestScale(t *testing.T) {
	for _, tt := range []struct {
		v, dpi int
		want   int32
	}{{400, 96, 400}, {400, 120, 500}, {400, 144, 600}, {48, 168, 84}, {8, 0, 8}, {1, 144, 2}} {
		if got := Scale(tt.v, tt.dpi); got != tt.want {
			t.Errorf("Scale(%d, %d) = %d, want %d", tt.v, tt.dpi, got, tt.want)
		}
	}
	// There and back again, at the scales Windows offers.
	for _, dpi := range []int{96, 120, 144, 168, 192, 240} {
		for _, v := range []int{0, 1, 8, 48, 354, 1250} {
			if got := Unscale(Scale(v, dpi), dpi); got != v {
				t.Errorf("Unscale(Scale(%d, %d)) = %d", v, dpi, got)
			}
		}
	}
}
